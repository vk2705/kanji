import { useEffect, useState } from "react";
import { getKanji, addAlias, addStory, createDecomposition, uploadKanjiImage, reviewDecomposition, getKanjiHistory } from "../api";
import { displayChar } from "../utils";
import { t } from "../i18n";
import AutocompleteInput from "./AutocompleteInput";
import Glyph from "./Glyph";
import ViewNavigation from "./ViewNavigation";

// System alternates carry the fixed backend label "alternative" (database.ALT_DECOMPOSITION_LABEL); translate it.
function decompositionLabel(d, i, lang) {
  if (d.label === "alternative") return t(lang, "altDecompositionLabel");
  return d.label || d.owner || `#${i + 1}`;
}

// DecompositionForm's parts field is a single comma-separated input ("water, fire,
// tree") rather than one box per part, so autocomplete only makes sense against the
// segment currently being typed — the text after the last comma — not the whole
// value. Picking a suggestion replaces just that segment and leaves earlier,
// already-finished parts untouched.
function lastSegment(value) {
  return value.slice(value.lastIndexOf(",") + 1).trim();
}

function replaceLastSegment(value, suggestion) {
  const lastComma = value.lastIndexOf(",");
  const prefix = lastComma === -1 ? "" : value.slice(0, lastComma + 1) + " ";
  return `${prefix}${suggestion}`;
}

// The autocomplete endpoint only accepts the three study-language values; a
// script-neutral (zh-Hani) kanji maps to no filter. Keeps name suggestions on a
// kanji's own detail page inside that kanji's script, matching how the backend
// resolves its decomposition chips (_resolve_parts_detail's _script_group).
function suggestScope(script) {
  return script === "ja-kanji" || script === "zh-Hans" || script === "zh-Hant"
    ? script
    : null;
}

function AliasAdder({ targetId, lang, script = null }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [added, setAdded] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await addAlias(targetId, value.trim(), "private");
      setAdded(res.alias);
      setValue("");
      setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="part-add-btn" onClick={() => setOpen(true)}>
        {added ? `“${added}”` : "+"}
      </button>
    );
  }

  return (
    <form className="part-add-form" onSubmit={handleSubmit}>
      <AutocompleteInput
        className="input part-add-input"
        autoFocus
        value={value}
        onChange={setValue}
        script={suggestScope(script)}
        placeholder={t(lang, "addNamePlaceholder")}
        aria-label={t(lang, "addNamePlaceholder")}
        disabled={busy}
      />
      <button className="btn-primary part-add-submit" type="submit" disabled={busy}>
        {t(lang, "addBtn")}
      </button>
      {error && <span className="part-add-error status error">{t(lang, "errorPrefix", error)}</span>}
    </form>
  );
}

export function ImageUpload({ kanjiId, lang, onUploaded }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await uploadKanjiImage(kanjiId, file);
      onUploaded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="image-upload">
      <input
        type="file"
        accept="image/gif,image/png,image/jpeg,image/webp"
        onChange={handleChange}
        disabled={busy}
        aria-label={t(lang, "uploadImageHeading")}
      />
      {error ? <span className="image-upload-hint status error">{error}</span> : (
        <span className="image-upload-hint">{t(lang, "uploadImageHint")}</span>
      )}
    </div>
  );
}

export function DecompositionForm({ kanjiId, lang, onAdded, script = null }) {
  const [parts, setParts] = useState("");
  const [label, setLabel] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    const partList = parts.split(",").map((p) => p.trim()).filter(Boolean);
    if (!partList.length) return;
    setBusy(true);
    setError(null);
    try {
      await createDecomposition(kanjiId, {
        parts: partList,
        label: label.trim() || null,
        visibility: isPublic ? "public" : "private",
      });
      setParts("");
      setLabel("");
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="story-form" onSubmit={handleSubmit}>
      <AutocompleteInput
        className="input"
        value={parts}
        onChange={setParts}
        getQuery={lastSegment}
        applySuggestion={replaceLastSegment}
        script={suggestScope(script)}
        placeholder={t(lang, "decompositionPartsPlaceholder")}
        aria-label={t(lang, "decompositionPartsPlaceholder")}
      />
      <input
        className="input"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder={t(lang, "decompositionLabelPlaceholder")}
        aria-label={t(lang, "decompositionLabelPlaceholder")}
      />
      <div className="story-form-actions">
        <label className="story-visibility">
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
          {t(lang, "makePublicLabel")}
        </label>
        <button className="btn-primary" type="submit" disabled={busy}>
          {t(lang, "addDecompositionSubmit")}
        </button>
      </div>
      {error && <div className="status error">{error}</div>}
    </form>
  );
}

function PartChip({ part, lang, user, onSelectPart, kanjiScript = null }) {
  const [expanded, setExpanded] = useState(false);
  // sub_decompositions is a list of alternative decompositions of THIS part (e.g. a
  // system breakdown and a user's own) — usually just one, but every alternative
  // renders as its own line when expanded, same idea as the top-level decompositions
  // list in KanjiDetail below, all the way down the tree.
  const subDecompositions = (part.sub_decompositions ?? []).filter((sd) => sd.parts.length > 0);
  const hasSubParts = subDecompositions.length > 0;

  return (
    <div className="part-chip-wrap">
      <div className="part-chip-row">
        {hasSubParts && (
          <button
            type="button"
            className="part-chip-expand"
            onClick={() => setExpanded((e) => !e)}
            aria-label={t(lang, expanded ? "collapsePart" : "expandPart")}
            aria-expanded={expanded}
            title={t(lang, expanded ? "collapsePart" : "expandPart")}
          >
            {expanded ? "▾" : "▸"}
          </button>
        )}
        <button
          className="part-chip"
          onClick={() => part.id && onSelectPart(part.id)}
          disabled={!part.id}
        >
          <span className="part-chip-char">
            <Glyph character={part.character} imageUrl={part.image_url}
                   keyword={part.keyword} id={part.id} imgClassName="part-chip-img" />
          </span>
          <span className="part-chip-label">{part.keyword || part.id}</span>
          {part.frame && <span className="part-chip-frame">#{part.frame}</span>}
        </button>
        {user && part.id && <AliasAdder targetId={part.id} lang={lang} script={kanjiScript} />}
      </div>
      {hasSubParts && expanded && (
        <div className="sub-decompositions">
          {subDecompositions.map((sd, i) => (
            <div key={sd.id} className="sub-decomposition">
              {subDecompositions.length > 1 && (
                <div className="sub-decomposition-label">{decompositionLabel(sd, i, lang)}</div>
              )}
              <div className="parts-list sub-parts">
                {sd.parts.map((sub, j) => (
                  <PartChip key={j} part={sub} lang={lang} user={user} onSelectPart={onSelectPart} kanjiScript={kanjiScript} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// The audit's standing "actually render and look, don't just reason about it"
// verification method, exposed as something any logged-in user can do straight
// from the page: approve a decomposition as correct, or dispute it as wrong.
// Approvals feed the regression-test pin list; disputes feed the investigation
// queue — see backend/review_queue.py for how a maintainer works through both.
function DecompositionReview({ decompositionId, myReview, lang, onReviewed }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function vote(verdict) {
    if (busy || myReview === verdict) return;
    setBusy(true);
    setError(null);
    try {
      await reviewDecomposition(decompositionId, verdict);
      onReviewed(decompositionId, verdict);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="decomposition-review">
      <button
        type="button"
        className={`decomposition-review-btn decomposition-review-approve ${myReview === "approved" ? "decomposition-review-active" : ""}`}
        onClick={() => vote("approved")}
        disabled={busy}
        title={t(lang, "reviewApproveHint")}
      >
        ✓ {t(lang, "reviewApproveBtn")}
      </button>
      <button
        type="button"
        className={`decomposition-review-btn decomposition-review-dispute ${myReview === "disputed" ? "decomposition-review-active" : ""}`}
        onClick={() => vote("disputed")}
        disabled={busy}
        title={t(lang, "reviewDisputeHint")}
      >
        ✗ {t(lang, "reviewDisputeBtn")}
      </button>
      {error && <span className="decomposition-review-error status error">{t(lang, "errorPrefix", error)}</span>}
    </div>
  );
}

// Every past version of this kanji's system decomposition and its reviews, from
// GET /kanji/{id}/history (built from data.txt's git history; owner request
// 2026-10-21: "has it been reviewed? was it degraded by a review?").
function DecompositionHistory({ kanjiId, lang }) {
  const [history, setHistory] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setHistory(null);
    setFailed(false);
    getKanjiHistory(kanjiId, controller.signal).then(setHistory).catch((err) => {
      if (err.name !== "AbortError") setFailed(true);
    });
    return () => controller.abort();
  }, [kanjiId]);
  // A failed request is not "no history": say so instead of hiding the section.
  if (failed) {
    return (
      <section className="detail-section history-section">
        <h3>{t(lang, "historyHeading")}</h3>
        <p className="login-hint">{t(lang, "historyLoadFailed")}</p>
      </section>
    );
  }
  if (!history || !history.available) return null;
  const versions = [...history.versions].reverse();
  const reviews = [...history.reviews].reverse();
  const fullReview = history.reviews.find((r) => r.source === "full re-review");
  const reviewed = fullReview && fullReview.status && fullReview.status !== "pending";
  return (
    <section className="detail-section history-section">
      <h3>{t(lang, "historyHeading")}</h3>
      <p className={`history-status ${reviewed ? "history-reviewed" : "history-unreviewed"}`}>
        {reviewed
          ? t(lang, "historyReviewed", fullReview.date, fullReview.by, fullReview.status)
          : t(lang, "historyNotReviewed")}
      </p>
      {reviews.filter((r) => r.status && r.status !== "pending").length > 0 && (
        <ul className="history-reviews">
          {reviews.filter((r) => r.status && r.status !== "pending").map((r, i) => (
            <li key={i}>
              <span className="history-date">{r.date}</span> {r.source}: <strong>{r.status}</strong>
              {r.decision && <> → <span className="history-parts">{r.decision.join(", ")}</span></>}
              {r.by && <> · {r.by}</>}
              {r.note && <div className="history-note">{r.note}</div>}
            </li>
          ))}
        </ul>
      )}
      <details className="history-versions">
        <summary>{t(lang, "historyVersions", versions.length)}</summary>
        <ol reversed>
          {versions.map((v, i) => (
            <li key={v.commit + i}>
              <div>
                <span className="history-date">{v.date}</span>{" "}
                <span className="history-parts">{v.parts === null ? t(lang, "historyRemoved") : v.parts || t(lang, "historyAtomic")}</span>
                {i === 0 && <span className="history-current"> · {t(lang, "historyCurrent")}</span>}
              </div>
              <div className="history-meta">
                {v.by} · <a href={v.url} target="_blank" rel="noreferrer">{v.subject}</a>
              </div>
              {v.note && <div className="history-note">{v.note}</div>}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

export default function KanjiDetail({ kanjiId, onSelectPart, onBack, onHome, user, lang = "en", sources = null }) {
  const [kanji, setKanji] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [storyText, setStoryText] = useState("");
  const [storyPublic, setStoryPublic] = useState(false);
  const [savingStory, setSavingStory] = useState(false);

  function load(signal) {
    setLoading(true);
    setError(null);
    return getKanji(kanjiId, sources, signal)
      .then((k) => {
        setKanji(k);
        const mine = k.stories?.find((s) => s.is_mine);
        setStoryText(mine?.story ?? "");
        setStoryPublic(mine?.visibility === "public");
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }

  // sources is a freshly-built array/null each App render, so key on its sorted
  // contents rather than identity to avoid refetching on unrelated re-renders.
  const sourcesKey = sources ? [...sources].sort().join(",") : "";
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [kanjiId, sourcesKey]);

  async function handleSaveStory(e) {
    e.preventDefault();
    if (!storyText.trim()) return;
    setSavingStory(true);
    try {
      await addStory(kanji.id, storyText.trim(), storyPublic ? "public" : "private");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingStory(false);
    }
  }

  if (loading) return <div className="status" role="status" aria-live="polite">{t(lang, "loading")}</div>;
  if (error) return <div className="status error" role="alert">{t(lang, "errorPrefix", error)}</div>;
  if (!kanji) return null;

  const otherStories = kanji.stories?.filter((s) => !s.is_mine) ?? [];
  const decompositions = kanji.decompositions ?? [];
  const nonEmptyDecompositions = decompositions.filter((d) => d.parts_detail.length > 0);
  const char = displayChar(kanji.character);

  function handleReviewed(decompositionId, verdict) {
    setKanji((k) => ({
      ...k,
      decompositions: k.decompositions.map((d) =>
        d.id === decompositionId ? { ...d, my_review: verdict } : d
      ),
    }));
  }

  return (
    <div className="detail-panel">
      <ViewNavigation lang={lang} onBack={onBack} onHome={onHome} />

      <div className="detail-header">
        <span className="detail-char">
          <Glyph character={kanji.character} imageUrl={kanji.image_url}
                 keyword={kanji.keyword} id={kanji.id} imgClassName="detail-char-img" />
        </span>
        <div className="detail-meta">
          <div className="detail-keyword">
            {kanji.keyword || kanji.id}
            {user && <AliasAdder targetId={kanji.id} lang={lang} script={kanji.script} />}
          </div>
          <div className="detail-badges">
            {kanji.frame && <span className="badge badge-frame">{t(lang, "rtkFrame", kanji.frame)}</span>}
            {kanji.jlpt && <span className="badge badge-jlpt">{kanji.jlpt}</span>}
            {kanji.stroke_count && <span className="badge badge-strokes">{t(lang, "strokesLabel", kanji.stroke_count)}</span>}
          </div>
          <div className="detail-id">{kanji.id}</div>
        </div>
      </div>

      {user && kanji.is_mine && !char && (
        <section className="detail-section">
          <h3>{t(lang, "uploadImageHeading")}</h3>
          <ImageUpload kanjiId={kanji.id} lang={lang} onUploaded={() => load()} />
        </section>
      )}

      {kanji.aliases.length > 0 && (
        <section className="detail-section">
          <h3>{t(lang, "aliasesHeading")}</h3>
          <div className="tag-list">
            {kanji.aliases.map((a) => (
              <span key={a.id} className="tag">{a.alias}</span>
            ))}
          </div>
        </section>
      )}

      {(nonEmptyDecompositions.length > 0 || user) && (
        <section className="detail-section">
          <h3>{t(lang, "madeFromHeading")}</h3>

          {/* Every visible decomposition renders as its own line — a kanji taught two
              different ways (e.g. the system breakdown and a user's own alternate)
              shows both at once, not behind a tab you have to click to see. */}
          {nonEmptyDecompositions.map((d, i) => (
            <div key={d.id} className="decomposition-block">
              {nonEmptyDecompositions.length > 1 && (
                <div className="decomposition-label">{decompositionLabel(d, i, lang)}</div>
              )}
              <div className="parts-list">
                {d.parts_detail.map((part, j) => (
                  <PartChip key={j} part={part} lang={lang} user={user} onSelectPart={onSelectPart} kanjiScript={kanji.script} />
                ))}
              </div>
              {user && (
                <DecompositionReview
                  decompositionId={d.id}
                  myReview={d.my_review}
                  lang={lang}
                  onReviewed={handleReviewed}
                />
              )}
            </div>
          ))}

          {user && (
            <details style={{ marginTop: 14 }}>
              <summary className="login-hint" style={{ cursor: "pointer" }}>
                {t(lang, "addDecompositionHeading")}
              </summary>
              <DecompositionForm kanjiId={kanji.id} lang={lang} onAdded={() => load()} script={kanji.script} />
            </details>
          )}
        </section>
      )}

      <section className="detail-section">
        <h3>{t(lang, "yourStoryHeading")}</h3>
        {user ? (
          <form className="story-form" onSubmit={handleSaveStory}>
            <textarea
              className="input story-textarea"
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              placeholder={t(lang, "yourStoryPlaceholder")}
              aria-label={t(lang, "yourStoryPlaceholder")}
              rows={4}
            />
            <div className="story-form-actions">
              <label className="story-visibility">
                <input
                  type="checkbox"
                  checked={storyPublic}
                  onChange={(e) => setStoryPublic(e.target.checked)}
                />
                {t(lang, "makePublicLabel")}
              </label>
              <button className="btn-primary" type="submit" disabled={savingStory}>
                {t(lang, "saveBtn")}
              </button>
            </div>
          </form>
        ) : (
          <p className="login-hint">{t(lang, "loginHintContribute")}</p>
        )}

        {otherStories.length > 0 && (
          <div className="other-stories">
            <h4>{t(lang, "otherStoriesHeading")}</h4>
            {otherStories.map((s) => (
              <div key={s.id} className="other-story">
                <div className="other-story-owner">{s.owner}</div>
                <div className="other-story-text">{s.story}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <DecompositionHistory kanjiId={kanji.id} lang={lang} />

      {(kanji.onyomi || kanji.kunyomi || kanji.pinyin) && (
        <section className="detail-section readings-section">
          <h3>{t(lang, "readingsHeading")}</h3>
          <dl className="readings-list">
            {kanji.onyomi && (
              <div className="reading-row">
                <dt>{t(lang, "onyomiLabel")}</dt>
                <dd className="reading-value reading-ja">{kanji.onyomi}</dd>
              </div>
            )}
            {kanji.kunyomi && (
              <div className="reading-row">
                <dt>{t(lang, "kunyomiLabel")}</dt>
                <dd className="reading-value reading-ja">{kanji.kunyomi}</dd>
              </div>
            )}
            {kanji.pinyin && (
              <div className="reading-row">
                <dt>{t(lang, "pinyinLabel")}</dt>
                <dd className="reading-value">{kanji.pinyin}</dd>
              </div>
            )}
          </dl>
        </section>
      )}
    </div>
  );
}
