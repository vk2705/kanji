# KumiJi Glyph Explorer — Read-only Audit Report

Date: 2026-11-30

## Review notes (added 2026-11-30, before committing)

Read these before acting on anything below. The audit was reviewed by two other
sessions; the bundle was trimmed and corrected accordingly.

- **It audited the dev box's database, not prod's.** Its counts (24,533 rows,
  23,889 decompositions, 96,216 parts, 279 legacy `rad*` rows) are the dev copy at
  srv.alteon.help. Prod had 24,249 rows, no `rad*` rows and no same-script
  duplicate glyphs on the same day. Re-check every data finding against prod.
- **Not true on prod:** the 剋/峪 self-references (prod's 剋 is 克 "gram" + 刂, 峪
  is 山 + 谷), and the whole "Duplicate canonical glyph rows" section (prod has 0
  groups); `duplicate-glyph-consolidation.tsv` was dropped for that reason.
- **The 193 Japanese grouped-primary swaps are a policy question, not fixes.** A
  Japanese row's primary decomposition is Heisig's breakdown by design
  (CLAUDE.md). The proposals replace it with cjkvi groupings through characters RTK
  never teaches (厓 勻 宁 咸 袁 哥), which Heisig's components column contradicts
  (歌 is "can; can; yawn"), and which `audit_grouping.py` filters out on purpose.
- **卿:** keep it. Its middle renders identical to the left of 即 and the middle of
  郷, which this project writes as 皀 throughout (cjkvi has the same placeholder `⑤`
  in all three). "Remove 皀" would have left the middle unaccounted for.
- **`question mark`:** inferable. It is Heisig's primitive 乎; his components for
  呼 read "mouth; even; water-lily; lily pad; question mark", the middle names being
  the 平 inside 乎. Fixed: 呼 = 口 + 乎, new row `prim-question-mark` (乎 = 平).
- **Google identity race:** overstated as High. Both concurrent first logins
  derive the same username and `users.username` is UNIQUE, so the loser gets an
  error rather than a second account. Fixed anyway (unique index, race handled).
- **CHISE** (proposed for 20 expanded alternatives) is not in `docs/DATA_SOURCES.md`
  and must be added there before any of its data is used.
- **Still valid on prod, and fixed 2026-11-30:** 亀's hanzi row (false 日), 艘
  (日 → 臼 + ｜), 呼, 上 / 光 / 廣 and the rest of the 64 hanzi rows in
  `deep-audit-recommendations.tsv`'s `fix-hanzi-primary` set plus 戠, and most of
  the code findings.

Trimmed from the original commit as low-value or reproducible: the four
`individual-review-*.tsv` dumps (24,381 automated classifications of the dev DB),
the raw `audit-*.txt` detector output (re-run the `backend/audit_*.py` scripts
against prod instead), the 19,840 `direct-match` rows of
`hanzi-ids-ast-recommendations.tsv`, and `duplicate-glyph-consolidation.tsv`.
Also corrected: empty cells in `hanzi-ids-ast-recommendations.tsv` that a
whitespace cleanup had turned into literal `-`, and two duplicated columns in
`render-audit/render-results.tsv`. The render PNGs were never committed.

## Scope and limitations

This audit did not modify repository files or the live database. It covered:

- all 24,533 `kanji` rows;
- all 23,889 decompositions and 96,216 part relationships;
- all 3,000 source-seeded Japanese RTK rows with the repository's audit tools;
- all 20,987 Chinese-script rows with the Hanzi weak-evidence audit;
- the backend test suite and frontend lint.

Every database row received structural checks. This is not the same as manually
rendering and visually judging every glyph. Findings are therefore separated into:

1. confirmed/high-confidence data bugs;
2. strong candidates requiring a render before changing data;
3. optimization candidates;
4. detector limitations that must not be treated as errors.

The attempted background-agent review failed because child agents became blocked
on unresolved shell-permission requests. Their partial work is excluded.

## Executive summary

### Confirmed or high-confidence data bugs

1. `hanzi-524b` 剋 has a self-referential decomposition term: `overcome`
   resolves back to 剋 itself.
2. `hanzi-5cea` 峪 has a self-referential decomposition term: `valley`
   resolves back to 峪 itself.
3. `hanzi-4e80` 亀 contains a false `日`; use `𠂊 + 电`.
4. `rtk2858` 艘 contains a false `日`; use the grouped right side `叟`
   (whose top is `臼`), rather than treating `日` as a component.
5. `rtk2907` 卿 contains a false `皀`; remove it.
6. `hanzi-4e0a` 上 is incomplete as `一 / one`; the row should also represent
   `卜 / fortune telling`, consistent with the glyph, Japanese 上, and related 下.
7. The component name `question mark`, first used by 呼 (`rtk1597`), resolves
   only to much later 耶 (`rtk2720`). This is a confirmed name-resolution bug;
   the intended primitive still needs rendering/identification before replacement.
8. The script-aware Hanzi IDS pass found 61 high-confidence primary corrections:
   55 are chiefly Traditional rows containing a Simplified/Japanese child, five
   restore omitted `⺌`-family top components, and 鵖 needs `皀 + 鳥`.

### Render verification

The render pass examined 553 queued rows in 29 sheets:

- 409 overlay/enclosure rows were visually compatible with their source;
- 亀 was the one confirmed overlay error;
- 49 missing-decomposition proposals were supported;
- 3 missing-decomposition proposals need redesign rather than direct insertion;
- 16 Japanese phantom findings were detector false positives;
- 艘 and 卿 were confirmed phantom-part errors;
- 73 cases remained visually inconclusive until the independent IDS pass below.

The 49 supported proposals should be added as expanded alternatives unless a
provenance source supports replacing atomic primary rows. For the exceptions:

- 母: revise to `毋 + 丶 + 丶`;
- 瓜: keep atomic pending a complete corroborated expansion (`厶` alone is not enough);
- 豆: revise to `一 + 口 + 丷 + 一`, not `几 + 一 + 口`;
- 辶: inconclusive because `prim130` has no renderable local glyph.

All 53 decisions are in `probable-incomplete-decisions.tsv`.

### Optimization candidates

- 193 of 194 over-flattened Japanese decompositions are recommended as cleaner
  grouped primaries, with the current expanded form retained as an alternative.
- Reject the proposed grouping for `rtk465` 競: one `竞` loses the glyph's
  repeated half.
- 18 rows that name a compound and redundantly repeat one or more children.
- The 73 non-contiguous compound-subsequence findings are resolved below rather
  than left as recommendations.

### Manual-review queues, not confirmed bugs

- 181 Hanzi rows whose direct IDS child is unavailable as a reusable canonical
  component, often because cjkvi uses an entry-local placeholder.
- 631 Hanzi rows whose IDS direct child is itself an unencoded subtree; their
  flattening is often unavoidable rather than erroneous.
- 140 of 149 Japanese CSV findings remain mnemonic-source discrepancies without
  second-source evidence of a structural error; nine are addressed by the
  recommended grouped-primary changes.

## Database integrity

- SQLite `PRAGMA integrity_check`: `ok`
- Foreign-key violations: 0
- Orphan parts: 0
- Orphan decompositions: 0
- Orphan aliases: 0
- Parts attached to the wrong parent decomposition: 0
- Duplicate positions inside a decomposition: 0
- Broken `variant_of` targets: 0
- `variant_of` self-cycles: 0
- Invalid script/visibility values: 0
- Case-folded duplicate aliases for the same owner and row: 0

### Coverage

| Script | Rows | Rows with decomposition |
|---|---:|---:|
| `ja-kanji` | 3,546 | 3,085 |
| `zh-Hani` | 13,735 | 13,540 |
| `zh-Hans` | 2,618 | 2,570 |
| `zh-Hant` | 4,634 | 4,622 |

There are 31 empty decomposition records. They are all public system-owned
Japanese rows such as 十, 日, 月, 木, 心, 言, 虫, 車, and 酉. These represent
deliberately atomic teaching units rather than confirmed corruption.

## Confirmed self-reference bugs

| ID | Glyph | Current problematic term | Problem |
|---|---|---|---|
| `hanzi-524b` | 剋 | `overcome` | Resolves to the host itself |
| `hanzi-5cea` | 峪 | `valley` | Resolves to the host itself |

Recommendation: replace each semantic self-reference with the actual structural
child or children from the source IDS. Do not merely delete the term without
checking the original IDS/provenance.

## Render-resolved source discrepancy

| ID | Glyph | Recommendation |
|---|---|---|
| `rtk1962` | 倫 | Do not add `冂` to the current grouped primary; use a separate expanded alternative if needed |

This was the only result from the missing-child audit across all 3,000 Japanese
rows. The enlarged render changed the disposition: `倫 = 亻 + 侖`, and `冂` is
already visibly internal to `侖`; directly adding it would produce the same
mixed-level redundancy identified elsewhere in this report.

## Completed individual Hanzi review

### `hanzi-4e0a` 上

- Current: `一 / one`
- Classification: confirmed incomplete
- Recommended: `一 / one + 卜 / fortune telling`

Evidence:

- the current row accounts only for the horizontal component;
- Japanese 上 (`rtk50`) contains 一 and 卜;
- related 下 rows also use 一 and 卜;
- the Chinese database already contains 卜 as `hanzi-535c`.

## Phantom-part findings after rendering

The original phantom queue was rendered rather than bulk-edited. Sixteen hosts
were false positives caused by opaque cjkvi placeholders or a detector that
could not see inside a valid intermediate component. Two were real:

| ID | Glyph | Current problem | Recommendation |
|---|---|---|---|
| `rtk2858` | 艘 | false `日` | group the right side as `叟`; its top is `臼` |
| `rtk2907` | 卿 | false `皀` | remove `皀` |

This is why a cjkvi-unreachable term must not be deleted without rendering its
host and shape family.

## Over-flattening

All 194 candidates were rendered. The grouped proposal is visually and
structurally supported for 193 rows. Use the grouped proposal as primary and
retain the current expanded form as a labelled alternative. Examples:

| Glyph | Current | Possible grouping |
|---|---|---|
| 涯 | 水, 厂, 圭 | 水, 厓 |
| 均 | 土, 勹, 二 | 土, 勻 |
| 貯 | 丁, 貝, 宀 | 宁, 貝 |
| 熟 | 丸, 享, 灬 | 孰, 灬 |
| 遠 | 𠮷, 𧘇, 辶 | 袁, 辶 |
| 歌 | 可, 可, 欠 | 哥, 欠 |
| 減 | 水, 戌, 口 | 水, 咸 |
| 園 | 囗, 𠮷, 𧘇 | 囗, 袁 |

The only rejected proposal is `rtk465` 競: a primary containing one `竞` is
incomplete because 競 repeats the structure. The complete decisions and exact
replacement strings are in `deep-audit-recommendations.tsv`.

### Non-contiguous subsequence detector

The separate high-false-positive detector produced 73 candidate pairings across
51 hosts. Sixty-two are superseded by the rendered operator/top-level grouping
for the same host; its crossing subsequence should not also be added. The other
11 are rejected overlaps:

- 瓦 → 丁
- 束 → 中 / 杏 / 本 / 未 / 末 / 呆
- 亜 → 中
- 呉 → 只
- 為 → 勿
- 丹 → 丁

These shapes share strokes or interleave geometry; the named subsequence is not
a coherent visible component. Decisions are in
`subsequence-grouping-decisions.tsv`.

The two older `audit_grouping.py` proposals are also superseded: 叡 should use
`又 + 睿`, not group a crossing `八人` as 火; 蕊 should use `艹 + 惢`, not
group only one 心 with 艹 as 芯.

## Redundant direct references

Eighteen Japanese rows name a compound component while also listing one or more
of that component's children. Seventeen are already covered by the validated
grouped-primary recommendations:

砺, 顎, 専, 南, 埋, 纏, 暑, 亘, 暮, 棟, 欄, 呪, 興, 嗣, 暗, 串, 剪.

The remaining row, 肉, is not actually redundant: `内 + 人` represents the two
interior 人-like shapes, while grouping everything as one 内 would lose one.
Keep it. In general, use one level per primary and preserve expanded mnemonic
views as labelled alternatives.

## CSV concept regressions

The audit found:

- 149 rows where at least one baseline CSV concept is unreachable through the
  current decomposition tree;
- 62 additional rows where the only lost route passes through a deliberately
  atomic component.

Cross-checking them against cjkvi, the missing-child audit, rendering, and the
grouping pass produced:

- 9 rows addressed by a recommended grouped primary;
- 140 rows where only the Heisig mnemonic channel reports a lost concept;
- no basis for calling those 140 structural database errors.

Common causes include:

- a valid compound replacing its expanded children;
- an alias/name collision;
- a genuinely dropped component;
- the source treating a shape as atomic.

For the remaining 140, preserve the current structural primary. If the mnemonic
concept is useful for study/search, add it as an alias or a labelled mnemonic
alternative rather than mixing decomposition levels.

## Full operator-preserving Hanzi IDS audit

The final parser examined all regional IDS alternatives, retained the IDS
operator tree, and selected G/T-aware variants instead of flattening the first
field in `/tmp/ids.txt`. It covered 20,733 non-atomic Hanzi:

| Classification | Rows | Disposition |
|---|---:|---|
| Direct match | 19,840 | keep |
| Nested unencoded subtree | 631 | flattening generally unavoidable |
| Direct component unavailable | 181 | do not invent a canonical row from placeholders |
| Grouped-primary candidate | 5 | 4 usable (戠 耄 耈 耋); 倉's candidate is an unencoded IDS expression (⿸⿴尸一口), keep |
| Source mismatch | 76 | 61 fix, 15 keep |

### Source-mismatch decisions

Sixty-one rows have high-confidence primary corrections. The dominant bug class
is a `zh-Hant` host using a Simplified or Japanese child. Representative fixes:

- 儰: `亻 + 蔿` → `亻 + 蒍`
- 噅: `口 + 爲` → `口 + 為`
- 嬾: `女 + 頼` → `女 + 賴`
- 嵼: `山 + 産` → `山 + 產`
- 廣: `广 + 黄` → `广 + 黃`
- 光: `兀` → `⺌ + 兀`
- 尚: `冋` → `⺌ + 冋`
- 当: `彐` → `⺌ + 彐`
- 鵖: `鳥` → `皀 + 鳥`

Fifteen mismatches should keep their current form. These include regional or
pedagogical normalizations such as 亇, 刃, 平, 果, the `木`/`朩` family, 紁,
羋, 樂, and 麥. Appearance and grouping make the current representation more
useful than the selected generic IDS variant.

### Missing component rows

The 181 affected hosts contain 80 distinct unavailable direct-child terms
(218 references because some hosts have more than one). They split into:

| Decision | Terms |
|---|---:|
| Add reusable canonical component row | 16 |
| Consider a single-use encoded component row | 29 |
| Keep flattened unencoded IDS subtree | 27 |
| Never canonicalize entry-local circled placeholder | 8 |

Highest-value missing rows are:

- `⺼` in 38 hosts;
- `⺊` in 16;
- `⺀` in 7;
- `⺄` in 4;
- `𠂆` and `𤇾` in 3 each;
- `㇀`, `㇇`, `䖵`, `艹`, `𢛳`, `𤴔`, `𥁕`, and `賁` in 2 each.

The eight symbols `②`–`⑨` account for many references but are per-entry
placeholders, not stable component identities. Never create rows named after
them. Exact hosts and dispositions are in `missing-component-decisions.tsv`.

### Encoded matches for nested subtrees

Only six direct subtrees among the 631 nested cases exactly match the full IDS
of an encoded character. Rendering resolves them as follows:

- 匓 and 廄: reject the apparent 段 match; it depends on entry-local `⑤` and the
  complete 段 shape is not present;
- 嗇: use grouped `坐 + 回`;
- 竜: use grouped `立 + 电`;
- 龟: use grouped `𠂊 + 电`;
- 電: `雨 + 电` is a valid visible grouped alternative, but making a Simplified
  encoded child the Traditional primary is a policy choice.

The other 625 nested rows have no encoded character matching their direct
subtree and should keep practical flattening. See
`mixed-subtree-exceptions.tsv`.

## Hanzi detector limitations and resolved opaque cases

### Overlay/enclosure structures

410 rows use overlay or enclosure operators. Their children can share strokes or
be hidden, so reading every IDS child as an independent visible part is unsafe.
Rendering accepted 409 and found one error, 亀: remove `日` and use `𠂊 + 电`.

### Opaque intermediates

The 72 opaque hosts collapse to 21 unique missing intermediates. Independent
CHISE IDS data also treats 20 of those 21 as atomic, so 70 hosts are not
demonstrated database errors. Only `𠂒` is expanded by CHISE, as `丿 + 土`, in
先 and 告. Keep the cleaner encoded `𠂒` as primary and offer `丿 + 土` only as
an expanded alternative.

## Machine-readable results

`hanzi-ids-ast-recommendations.tsv` keeps the 893 Hanzi rows that need a decision (the 19,840 direct matches were dropped).
`deep-audit-recommendations.tsv` contains 491 post-render decisions:

- 61 Hanzi primary fixes;
- 15 Hanzi source mismatches intentionally kept;
- 193 Japanese grouped-primary improvements;
- 1 rejected Japanese grouping;
- 72 opaque-component resolutions;
- 149 CSV-regression dispositions.

Each row includes current and recommended forms, decision, confidence, evidence,
and an implementation note.

## Duplicate canonical glyph rows

*Dev-database artifact: prod has no `rad*` rows and no same-script duplicate
glyphs. Kept for the record; the migration map was dropped from the bundle.*

The database contains exactly 74 same-script duplicate-glyph groups (148 rows).
Every group contains two Japanese system rows, normally a legacy `rad*` row and
a newer `kangxi*` or `prim-*` row. Examples include:

- `rad1.3` and `kangxi3` for 丶
- `rad1001` and `kangxi8` for 亠
- `rad2.3` and `kangxi9` for 亻
- `rad1008` and `kangxi172` for 隹
- `rad1050` and `prim-katakana-no` for ノ

There are no Hanzi same-script duplicate groups. The legacy rows have:

- no unique aliases absent from their canonical partner;
- no inbound `variant_of` references;
- no `parts.part_term` references by legacy id;
- no decompositions of their own.

These are not referential-integrity violations, but they increase ambiguity and
make alias resolution/search explanations harder. Consolidation is therefore
low-risk, provided historical IDs continue to redirect:

1. identify the canonical row for each same-script glyph;
2. migrate aliases and references;
3. retain redirects/mapping for historical IDs;
4. remove duplicate rows only through a reviewed migration.


## Rows without a local decomposition

All 621 rows classified as `no-local-decomposition` were independently resolved:

| Disposition | Rows | Meaning |
|---|---:|---|
| Consolidate legacy duplicate | 279 | legacy `rad*` rows |
| Keep canonical atomic | 137 | `kangxi*` / `prim-*` teaching components |
| Keep Japanese teaching atom | 43 | RTK rows treated as whole units |
| Keep source-atomic Hanzi | 141 | both cjkvi and CHISE are atomic/unavailable |
| Add CHISE expanded alternative | 20 | independent structural decomposition exists |
| User entry incomplete | 1 | `usr3`, not system-source corruption |

The 20 CHISE-backed additions include:

- 发: independent expansion ending in `丶 + 又` (one CHISE child has no Unicode
  character and must not be replaced with a guessed lookalike);
- 齿: `止 + ⿶凵人`;
- the rare U+9FF0–U+9FFF rows, e.g. 鿰 `氵 + 韩`, 鿱 `𤣩 + 巴`,
  鿲 `豆 + 劳`, 鿳 `魚 + 舵`, 鿺 `麦 + 鸟`.

The render supports the visible grouping of all 20. Preserve unresolved CHISE
entity identifiers until their shapes have canonical local rows; do not turn an
entity name into a fake Unicode component. Full decisions are in
`decompositionless-decisions.tsv`.

## Japanese/Chinese counterpart differences

All 874 same-glyph Japanese-versus-Hanzi differences were joined to the
operator-preserving, script-aware Hanzi IDS result:

| Disposition | Rows |
|---|---:|
| Keep script-specific decomposition | 763 |
| Keep practical flattening of unencoded subtree | 66 |
| Keep source-limited representation | 38 |
| Fix Hanzi primary | 6 |
| Use grouped Hanzi primary | 1 |

The seven actionable rows are:

- 尚: `冋` → `⺌ + 冋`
- 当: `彐` → `⺌ + 彐`
- 戠: `戈 + 亠 + 丷 + 日` → `音 + 戈`
- 納: `糹 + 内` → `糹 + 內`
- 肖: `月` → `⺌ + 月`
- 術: `彳 + 术 + 亍` → `彳 + 朮 + 亍`
- 誤: `言 + 吴` → `言 + 吳`

The other 867 are not errors merely because the Japanese teaching decomposition
differs. Per-row evidence is in `counterpart-difference-decisions.tsv`.

## Alias and primitive-name audit

- Undefined Japanese decomposition terms: 0.
- Missing Heisig aliases supported by identical host sets: 0.
- Ambiguous Heisig alias groups from that audit: 0.
- Anachronistic component names: exactly 1 of 1,156 names —
  `question mark` first appears in 呼 at frame 1597 but resolves only to 耶 at
  frame 2720, whose glyph is not present in 呼.

## Code audit findings

The active FastAPI/database/auth/analytics paths, React API/state paths, MCP
surface, Android shell, and critical maintenance paths were reviewed directly.
The test and lint results remain listed below. Confirmed findings:

### High — duplicate Google identity race

`users.provider_user_id` has no unique constraint. Google first-login does a
`SELECT`, then an `INSERT`; two concurrent first requests for the same Google
`sub` can both see no row and create separate accounts. Later login selects one
without an ordering guarantee, splitting the user's private data.

Recommendation: add a migration that deduplicates existing provider identities,
then creates a unique `(auth_provider, provider_user_id)` constraint/index.
Implement first login as insert-or-select and handle the uniqueness race.

### Medium — analytics roll-up loses daily accuracy

`prune_page_views.py` cuts at an exact timestamp, so a UTC date can be divided
between a summary row and still-live rows, and can be summarized again later.
The roll-up combines repeated `distinct_visitor_count` chunks with `MAX`, which
is not the distinct union. The public stats endpoint also overwrites the summary
for an overlapping date with its raw chunk instead of merging it.

Recommendation: prune only complete UTC dates at midnight so each date is
rolled once. Prevent summary/raw overlap. Sum view chunks if historical overlap
must be supported; exact distinct visitors require retaining a deduplication key
or rebuilding from available raw data.

### Medium — anonymous source cleanup effect does not rerun

The React effect that removes the `mine` source after authentication resolution
reads `authResolved` but depends only on `user`. On an anonymous response,
`user` remains `null`; only `authResolved` changes, so the effect does not rerun.
A stale mine-only selection can therefore make searches appear empty.

Recommendation: include `authResolved` in the dependency array and test the
`null/unresolved → null/resolved` transition.

### Lower-severity UX/measurement findings

- account preference-save failures are swallowed after the UI changes, so users
  can believe a language/script preference was persisted when it was not;
- decomposition-history request failures are swallowed and rendered exactly
  like “history unavailable”;
- `recordEvent` marks analytics as sent before the request succeeds and never
  retries, undercounting engagement after a transient failure;
- Android keeps any same-host scheme inside the WebView and dispatches every
  other scheme through `ACTION_VIEW`; require HTTPS for in-app navigation and
  allow-list external schemes;
- MCP `get_decomposition` has no script/meaning selector, so a shared glyph such
  as 一 resolves to Japanese unless the caller already knows the Hanzi id.

Exact locations and fixes are in `code-audit-findings.tsv`.

## Code and validation status

- Backend: 108 tests passed.
- Frontend lint passed.
- Frontend production build could not run on this host because Node 18.20.8 is
  installed while the current Vite requires Node 20.19+ or 22.12+.
- The failed build generated no new Git status changes.

The passing tests do not prove the absence of code bugs. The code findings above
come from a direct review that replaced the failed background-agent attempt.

## Suggested priorities

### P0 — fix confirmed data and identity bugs

1. Fix 剋 and 峪 self-referential terms.
2. Apply the 61 script-aware Hanzi primary corrections, plus 亀, 艘, 卿, and 上.
3. Identify the intended `question mark` primitive used by 呼.
4. Add a unique Google provider identity constraint and make first-login
   insert-or-select race-safe.
5. Change analytics pruning to complete UTC dates so a date is rolled up once.

### P1 — apply validated decomposition improvements

1. Apply the 193 validated Japanese grouped primaries and preserve their old
   expanded forms as labelled alternatives.
2. Add the 49 render-supported missing decompositions as expanded alternatives.
3. Apply the revised alternatives for 母 and 豆; keep 瓜 atomic pending source
   evidence and 辶 inconclusive.
4. Apply grouped 嗇, 竜, and 龟; add grouped 電 only as an explicit alternative.

### P2 — improve component identity

1. Add the 16 reusable canonical component rows headed by `⺼`, `⺊`, `⺀`,
   and `⺄`.
2. Evaluate the 29 single-use encoded direct children.
3. Never canonicalize the entry-local circled IDS placeholders.
4. Add the 20 CHISE-backed expanded alternatives for decompositionless Hanzi.

### P3 — reduce ambiguity

1. Consolidate the 74 duplicate legacy radical pairs.
2. Preserve historical-ID redirects.
3. Add regression tests for every accepted data correction.
4. Expose script/meaning disambiguation through MCP.

## Validation rule for every proposed edit

Before changing a decomposition:

1. render the host and related shape-family characters;
2. compare with cjkvi IDS while respecting overlay/enclosure operators;
3. compare Japanese rows with Heisig's components column;
4. check whether the component is intentionally atomic;
5. record provenance;
6. add a focused regression test or pin.

## Full appendices

The raw detector output (`audit-overflatten.txt`, `audit-csv-regressions.txt`,
`audit-phantom-parts.txt`, …) was dropped from the bundle: it was computed against
the dev database and is reproducible by running the same `backend/audit_*.py`
scripts against prod.

## Complete per-entry classification

All 24,533 database entries received a structural/source-based classification.
The first 152 were reviewed individually; the remaining 24,381 were classified
in four exhaustive ordered passes.

Automated-pass totals for rows 153–24,533:

| Classification | Count |
|---|---:|
| Source-consistent | 22,009 |
| Confirmed self-reference bugs | 2 |
| Probable missing decomposition | 53 |
| Overlay/manual-render cases | 387 |
| Opaque-intermediate/manual-render cases | 71 |
| Same-glyph Japanese counterpart differences | 874 |
| No local decomposition evidence | 621 |
| Japanese over-flattening candidates | 194 |
| Japanese source-regression primary candidates | 136 |
| Japanese redundant-level primary candidates | 15 |
| Japanese phantom primary candidates | 18 |
| Confirmed Japanese missing child | 1 |
| **Total** | **24,381** |

Some Japanese rows carry more than one audit flag. Independent all-flag totals
remain 149 source-regression candidates, 18 redundant-level cases, 18 phantom
hosts, two grouping suggestions, 194 over-flattening candidates, and one
confirmed missing child.

The per-entry TSV dumps were dropped from the bundle (4.6 MB of automated
classifications of the dev database, with inconsistent schemas and rows 1–152
missing); the queues they fed are resolved in the decision TSVs that remain.

This classification is exhaustive for the local evidence channels. It is not a
claim that every glyph was visually rendered. The explicit overlay, opaque,
phantom, missing-decomposition, over-flattening, source-regression, and
counterpart-difference queues were subsequently resolved by the later passes
documented above; the original classifications are preserved as audit history.

## Render verification results

The explicit render queues were rendered in 29 labelled sheets and visually
reviewed: 482 Hanzi overlay/opaque rows, 53 probable-incomplete rows, and 18
Japanese phantom hosts (553 review rows total). An additional enlarged sheet
compared the highest-priority hosts directly with candidate components.

| Render decision | Count |
|---|---:|
| Overlay/enclosure visually compatible | 409 |
| Confirmed fixes | 3 |
| Probable missing decomposition visually supported | 49 |
| Probable proposal needs revision | 3 |
| Phantom finding rejected; component visibly present | 16 |
| Inconclusive because the intermediate/candidate has no independently renderable glyph | 73 |
| **Total** | **553** |

Confirmed render-derived corrections:

- `hanzi-4e80` 亀: remove `日`; the rendered shape is `𠂊` over the
  overlaid `电` shape, not `𠂊 + 日 + 电`.
- `rtk2858` 艘: remove `日`; the right side is `叟`, whose top is `臼`,
  not `日`.
- `rtk2907` 卿: remove `皀`; the rendered `皀` shape does not occur in 卿.

Probable-incomplete proposals requiring revision:

- `hanzi-6bcd` 母: `毋` alone does not explain the two interior dots.
- `hanzi-74dc` 瓜: `厶` explains only the center, not the enclosing strokes.
- `hanzi-8c46` 豆: the proposed `几` grouping does not match the rendered
  lower structure; use the source IDS grouping.
- `hanzi-8fb6` 辶 remains inconclusive because `prim130` was supplied as an
  identifier without a renderable candidate glyph.

Additional targeted conclusions:

- 上 visibly supports `一 + 卜`.
- 呼 and 率 do not share a rendered component corresponding to `question mark`,
  and 耶 is visibly unrelated; the alias remains confirmed bad but the intended
  replacement cannot be inferred from shape.
- The apparent phantom findings in 掻, 捷, 蘭 and the other 13 retained Japanese
  hosts are detector false positives: the rendered candidate shape is present
  inside a grouped or placeholder-obscured component.

The complete per-row decisions are in `render-audit/render-results.tsv`. The
render sheets and the enlarged comparison were kept outside git.
