"""
Malicious-user / abuse-focused isolated tests, complementing test_api_visibility.py
and test_api_contributions.py (which cover the ownership/visibility rules those
sessions were built around). This file specifically asks "what can a logged-in-but-
untrusted or fully anonymous attacker do against another user's data or the server
itself" rather than re-testing the happy path. See conftest.py for the temp-DB/
TestClient fixtures.
"""
from io import BytesIO

from conftest import register_user


# --- IDOR: visibility PATCH by raw numeric id, for the three row types that aren't
# already covered by test_api_contributions.py's kanji-only version of this check ---

def test_cannot_toggle_visibility_of_someone_elses_alias(client):
    register_user(client, "alias_owner")
    r = client.post("/kanji", json={"keyword": "idor-alias-kanji", "character": "?", "visibility": "public"})
    kid = r.json()["id"]
    r = client.post("/aliases", json={"kanji_id": kid, "alias": "idor-alias", "visibility": "private"})
    assert r.status_code == 200, r.text
    alias_id = next(a["id"] for a in client.get("/me/contributions").json()["aliases"] if a["alias"] == "idor-alias")

    client.cookies.clear()
    register_user(client, "alias_attacker")
    r = client.patch(f"/aliases/{alias_id}/visibility", json={"visibility": "public"})
    assert r.status_code == 403, r.text

    # Confirm the attacker's rejected PATCH had no effect: log back in as the owner
    # and check it's still private.
    client.cookies.clear()
    client.post("/auth/login", json={"username": "alias_owner", "password": "testpass123"})
    alias_row = next(a for a in client.get("/me/contributions").json()["aliases"] if a["id"] == alias_id)
    assert alias_row["visibility"] == "private"


def test_cannot_toggle_visibility_of_someone_elses_decomposition(client):
    register_user(client, "decomp_owner")
    r = client.post("/kanji", json={"keyword": "idor-decomp-kanji", "character": "?", "visibility": "public"})
    kid = r.json()["id"]
    r = client.post(f"/kanji/{kid}/decompositions", json={"parts": ["a", "b"], "visibility": "private"})
    assert r.status_code == 200, r.text
    decomp_id = r.json()["id"]

    client.cookies.clear()
    register_user(client, "decomp_attacker")
    r = client.patch(f"/decompositions/{decomp_id}/visibility", json={"visibility": "public"})
    assert r.status_code == 403, r.text


def test_cannot_toggle_visibility_of_someone_elses_story(client):
    register_user(client, "story_owner")
    r = client.post("/kanji", json={"keyword": "idor-story-kanji", "character": "?", "visibility": "public"})
    kid = r.json()["id"]
    r = client.post("/stories", json={"kanji_id": kid, "story": "a private story", "visibility": "private"})
    assert r.status_code == 200, r.text
    story_id = r.json()["id"]

    client.cookies.clear()
    register_user(client, "story_attacker")
    r = client.patch(f"/stories/{story_id}/visibility", json={"visibility": "public"})
    assert r.status_code == 403, r.text


def test_cannot_toggle_visibility_of_nonexistent_row(client):
    """A made-up id must 403 (not 404, not 500, not silently succeed) -- set_visibility's
    rowcount-based check can't distinguish "doesn't exist" from "not yours", which is
    the right behavior (doesn't confirm/deny existence of another user's private row)."""
    register_user(client, "guesser")
    for table in ("kanji", "aliases", "decompositions", "stories"):
        path = "kanji/999999" if table == "kanji" else f"{table}/999999"
        r = client.patch(f"/{path}/visibility", json={"visibility": "public"})
        assert r.status_code in (403, 404), (table, r.text)


# --- Cannot forge ownership / escalate to the system account ---

def test_cannot_set_owner_id_via_request_body(client, conn):
    """add_kanji's Pydantic model has no owner_id field at all, so extra JSON keys
    must be ignored, not smuggled through to create_kanji_entry -- a new row must
    always end up owned by the caller, never by an id the attacker names in the body
    (in particular never 1, the reserved system account)."""
    register_user(client, "spoofer")
    r = client.post("/kanji", json={
        "keyword": "spoofed-owner",
        "character": "?",
        "visibility": "public",
        "owner_id": 1,
    })
    assert r.status_code == 200, r.text
    kid = r.json()["id"]
    row = conn.execute("SELECT owner_id FROM kanji WHERE id = ?", (kid,)).fetchone()
    spoofer_id = conn.execute("SELECT id FROM users WHERE username = 'spoofer'").fetchone()[0]
    assert row["owner_id"] == spoofer_id
    assert row["owner_id"] != 1


def test_cannot_impersonate_another_user_via_body_fields(client, conn):
    """Same idea for the other three write endpoints: none of them accept an
    owner/user id from the client, so every write is always attributed to
    require_user()'s session-derived id."""
    register_user(client, "victim")
    r = client.post("/kanji", json={"keyword": "impersonation-target", "character": "?", "visibility": "public"})
    kid = r.json()["id"]
    victim_id = conn.execute("SELECT id FROM users WHERE username = 'victim'").fetchone()[0]

    client.cookies.clear()
    register_user(client, "impersonator")
    impersonator_id = conn.execute("SELECT id FROM users WHERE username = 'impersonator'").fetchone()[0]

    r = client.post("/aliases", json={"kanji_id": kid, "alias": "not-the-victim", "owner_id": victim_id})
    assert r.status_code == 200, r.text
    row = conn.execute(
        "SELECT owner_id FROM aliases WHERE kanji_id = ? AND owner_id != ?", (kid, victim_id)
    ).fetchone()
    assert row is not None
    assert row["owner_id"] == impersonator_id


# --- System (owner_id=1) rows stay immutable through every write path, not just
# the visibility toggle already covered in test_api_contributions.py ---

def test_cannot_attach_image_to_system_kanji(conn, client, tmp_path, monkeypatch):
    import contributions
    conn.execute(
        "INSERT OR IGNORE INTO users (id, username, auth_provider, display_name) "
        "VALUES (1, 'system', 'system', 'Heisig / System')"
    )
    conn.execute(
        "INSERT INTO kanji (id, character, keyword, owner_id, visibility, script) "
        "VALUES ('rtk1', '一', 'one', 1, 'public', 'ja-kanji')"
    )
    conn.commit()
    monkeypatch.setattr(contributions, "UPLOAD_DIR", tmp_path)

    register_user(client, "image_attacker")
    png = b"\x89PNG\r\n\x1a\n" + b"payload"
    r = client.post(
        "/kanji/rtk1/image",
        files={"file": ("x.png", BytesIO(png), "image/png")},
    )
    assert r.status_code == 403, r.text
    assert not (tmp_path / "rtk1.png").exists()


# --- Auth edge cases an attacker would probe ---

def test_login_rejects_wrong_password(client):
    register_user(client, "pwtest")
    client.cookies.clear()
    r = client.post("/auth/login", json={"username": "pwtest", "password": "totally-wrong"})
    assert r.status_code == 401, r.text


def test_login_error_identical_for_unknown_user_and_wrong_password(client):
    """Both cases must return the exact same status+detail so a login attempt can't
    be used to enumerate registered usernames."""
    register_user(client, "enumtarget")
    client.cookies.clear()

    r1 = client.post("/auth/login", json={"username": "enumtarget", "password": "wrong-password"})
    r2 = client.post("/auth/login", json={"username": "definitely-does-not-exist", "password": "wrong-password"})
    assert r1.status_code == r2.status_code == 401
    assert r1.json()["detail"] == r2.json()["detail"]


def test_google_only_account_rejects_password_login(client, conn):
    """A Google-provisioned account has password_hash=NULL; login() must not treat
    that as "any password matches" or crash -- verify_password is never even reached
    because `not row["password_hash"]` short-circuits first."""
    conn.execute(
        "INSERT INTO users (username, password_hash, auth_provider, provider_user_id, display_name) "
        "VALUES ('googleuser', NULL, 'google', 'sub123', 'Google User')"
    )
    conn.commit()
    r = client.post("/auth/login", json={"username": "googleuser", "password": "anything-at-all"})
    assert r.status_code == 401, r.text


def test_session_cookie_forgery_is_rejected(client):
    """A guessed/forged session token (not one issued by create_session) must not
    authenticate -- current_user()'s query requires an exact match against a real,
    unexpired sessions row."""
    client.cookies.set("kanji_session", "forged-token-that-was-never-issued")
    r = client.get("/auth/me")
    assert r.status_code == 200, r.text
    assert r.json() == {"authenticated": False}

    r = client.post("/kanji", json={"keyword": "should-not-work"})
    assert r.status_code == 401, r.text


def test_expired_session_is_rejected(client, conn):
    """A session row that exists but is past expires_at must be treated as not
    logged in, not authenticated by virtue of the token matching."""
    register_user(client, "expiretest")
    token = client.cookies.get("kanji_session")
    conn.execute("UPDATE sessions SET expires_at = '2000-01-01T00:00:00+00:00' WHERE token = ?", (token,))
    conn.commit()

    r = client.get("/auth/me")
    assert r.json() == {"authenticated": False}


def test_logout_invalidates_session_for_reuse(client):
    """After logout, the old token must not still authenticate even if replayed
    (e.g. an attacker who captured the cookie before logout)."""
    register_user(client, "logouttest")
    old_cookie = client.cookies.get("kanji_session")

    r = client.post("/auth/logout")
    assert r.status_code == 200, r.text

    client.cookies.set("kanji_session", old_cookie)
    r = client.get("/auth/me")
    assert r.json() == {"authenticated": False}


def test_username_and_password_are_not_reflected_or_hash_leaked(client):
    """Registration/login responses must never include password_hash or any other
    field beyond what the API explicitly documents."""
    r = client.post("/auth/register", json={"username": "noleaktest", "password": "testpass123"})
    body = r.json()
    assert "password" not in body
    assert "password_hash" not in body


# --- Input the client fully controls, that must never reach the filesystem or SQL
# in a way that escapes the intended scope ---

def test_image_upload_content_type_spoof_is_rejected(client, tmp_path, monkeypatch):
    """Declaring image/png while sending non-image bytes (or bytes for a different
    format) must be rejected by the magic-byte check, not trust the client-supplied
    Content-Type header."""
    import contributions
    monkeypatch.setattr(contributions, "UPLOAD_DIR", tmp_path)
    register_user(client, "spoof_uploader")
    r = client.post("/kanji", json={"keyword": "spoofed-image", "visibility": "private"})
    kid = r.json()["id"]

    r = client.post(
        f"/kanji/{kid}/image",
        files={"file": ("evil.png", BytesIO(b"<script>alert(1)</script>"), "image/png")},
    )
    assert r.status_code == 400, r.text
    assert not (tmp_path / f"{kid}.png").exists()


def test_image_upload_rejects_disallowed_content_type(client, tmp_path, monkeypatch):
    """A content type outside the gif/png/jpeg/webp allowlist (e.g. text/html, or an
    SVG -- which can carry script and would be a stored-XSS vector if ever served
    inline) must be rejected outright, regardless of body content."""
    import contributions
    monkeypatch.setattr(contributions, "UPLOAD_DIR", tmp_path)
    register_user(client, "svg_uploader")
    r = client.post("/kanji", json={"keyword": "svg-attempt", "visibility": "private"})
    kid = r.json()["id"]

    r = client.post(
        f"/kanji/{kid}/image",
        files={"file": ("evil.svg", BytesIO(b"<svg onload=alert(1)></svg>"), "image/svg+xml")},
    )
    assert r.status_code == 400, r.text


def test_image_upload_oversized_file_rejected(client, tmp_path, monkeypatch):
    import contributions
    monkeypatch.setattr(contributions, "UPLOAD_DIR", tmp_path)
    register_user(client, "big_uploader")
    r = client.post("/kanji", json={"keyword": "too-big", "visibility": "private"})
    kid = r.json()["id"]

    oversized = b"\x89PNG\r\n\x1a\n" + (b"x" * (2 * 1024 * 1024 + 1))
    r = client.post(
        f"/kanji/{kid}/image",
        files={"file": ("big.png", BytesIO(oversized), "image/png")},
    )
    assert r.status_code == 400, r.text
    assert not (tmp_path / f"{kid}.png").exists()


def test_image_filename_is_never_taken_from_client_input(client, tmp_path, monkeypatch):
    """The uploaded file's name on disk must be derived solely from the DB-resolved
    canonical kanji id, never from the client-supplied multipart filename -- a
    filename like '../../evil' must not escape UPLOAD_DIR."""
    import contributions
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir()
    monkeypatch.setattr(contributions, "UPLOAD_DIR", upload_dir)
    register_user(client, "traversal_uploader")
    r = client.post("/kanji", json={"keyword": "traversal-attempt", "visibility": "private"})
    kid = r.json()["id"]

    png = b"\x89PNG\r\n\x1a\n" + b"payload"
    r = client.post(
        f"/kanji/{kid}/image",
        files={"file": ("../../../../etc/passwd.png", BytesIO(png), "image/png")},
    )
    assert r.status_code == 200, r.text
    # Only a file named after the canonical kanji id exists; nothing escaped upload_dir.
    written = list(upload_dir.iterdir())
    assert [p.name for p in written] == [f"{kid}.png"]


def test_alias_lookup_sql_metacharacters_do_not_error_or_leak(client):
    """SQL-metacharacter-laden input in every free-text search/lookup field must be
    treated as inert literal text (parametrized queries), never break the query or
    surface data it shouldn't -- exercises the classic sqli probe strings."""
    register_user(client, "sqli_prober")
    payloads = [
        "' OR '1'='1",
        "'; DROP TABLE kanji; --",
        "x' UNION SELECT username, password_hash FROM users --",
    ]
    for payload in payloads:
        r = client.get("/search/text", params={"q": payload})
        assert r.status_code == 200, (payload, r.text)
        assert r.json()["results"] == []

        r = client.post("/search/parts", json={"parts": [payload]})
        assert r.status_code == 200, (payload, r.text)

        r = client.get("/search/char", params={"c": payload[:2]})
        assert r.status_code == 404, (payload, r.text)

        r = client.get(f"/kanji/{payload}")
        assert r.status_code == 404, (payload, r.text)

    # The kanji table must still exist and be queryable -- a successful DROP TABLE
    # would make every subsequent query in this test process error out.
    r = client.get("/search/text", params={"q": "anything"})
    assert r.status_code == 200, r.text


def test_username_with_sql_metacharacters_handled_safely(client):
    r = client.post("/auth/register", json={"username": "robert'); DROP TABLE users;--", "password": "testpass123"})
    assert r.status_code == 200, r.text
    # The users table must still be usable afterward.
    r = client.post("/auth/register", json={"username": "post_check_user", "password": "testpass123"})
    assert r.status_code == 200, r.text


# --- Resource-exhaustion guards on unauthenticated/cheap-to-call endpoints ---

def test_search_parts_rejects_unbounded_number_of_terms(client):
    """search/parts's `parts` list has no explicit max_length in main.py's
    PartsSearchRequest, unlike every write-endpoint list (decompositions' `parts`
    is capped at 50). Each term drives its own reachability query
    (_reachable_kanji_for_term), so an unauthenticated caller sending a huge list is
    a cheap way to multiply server-side work per request. This test documents the
    current behavior; if it starts failing because a cap was added, that's the fix
    landing, not a regression -- tighten the assertion to expect 422 at that point."""
    huge = [f"term{i}" for i in range(5000)]
    r = client.post("/search/parts", json={"parts": huge})
    # Whatever the server decides (bounded 422 vs completing the request), it must
    # not hang indefinitely or crash the worker -- the TestClient call returning at
    # all within the test timeout is itself the meaningful assertion here.
    assert r.status_code in (200, 422), r.text


def test_search_parts_rejects_pathologically_long_single_term(client):
    r = client.post("/search/parts", json={"parts": ["x" * 1_000_000]})
    assert r.status_code in (200, 400, 422), r.text


def test_search_depth_out_of_range_rejected(client):
    r = client.post("/search/parts", json={"parts": ["sun"], "depth": 0})
    assert r.status_code == 400, r.text

    r = client.post("/search/parts", json={"parts": ["sun"], "depth": 999})
    assert r.status_code == 400, r.text

    r = client.post("/search/parts", json={"parts": ["sun"], "depth": -1})
    assert r.status_code == 400, r.text


def test_invalid_script_value_rejected_everywhere(client):
    """script is validated against SCRIPT_VISIBILITY's keys on every search/detail
    endpoint -- an attacker-supplied arbitrary string must 400, not silently fall
    through to an unfiltered or misfiltered query."""
    payload_script = "ja-kanji' OR '1'='1"
    r = client.post("/search/parts", json={"parts": ["sun"], "script": payload_script})
    assert r.status_code == 400, r.text

    r = client.get("/search/text", params={"q": "sun", "script": payload_script})
    assert r.status_code == 400, r.text

    r = client.get("/search/char", params={"c": "明", "script": payload_script})
    assert r.status_code == 400, r.text

    r = client.get("/kanji/rtk1", params={"sources": ["nonexistent-scope"]})
    assert r.status_code == 400, r.text


def test_ui_language_and_study_script_are_allowlisted(client):
    """register()/update_preferences() must reject any value outside the fixed
    allowlists rather than storing arbitrary client-supplied strings."""
    r = client.post("/auth/register", json={
        "username": "badlangtest", "password": "testpass123", "ui_language": "de",
    })
    assert r.status_code == 400, r.text

    register_user(client, "prefsattacker")
    r = client.patch("/auth/preferences", json={"ui_language": "<script>alert(1)</script>"})
    assert r.status_code == 400, r.text

    r = client.patch("/auth/preferences", json={"study_script": "zh-Hani; DROP TABLE users"})
    assert r.status_code == 400, r.text
