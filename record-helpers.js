/*
 * Pure helpers for record mode's Versions and References views (no DOM, no network), so they
 * can be unit tested: versions.js and references.js import the SDK from da.live.
 */

/** DA's version list as rows, newest first: saved versions (with a copy) and plain edits. */
export function versionRows(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .filter((v) => Number.isFinite(v?.timestamp))
    .filter((v) => !v.url || (!seen.has(v.url) && seen.add(v.url)))
    .sort((a, b) => b.timestamp - a.timestamp)
    .map((v) => ({
      at: v.timestamp,
      by: (v.users ?? []).map((u) => u.email).filter(Boolean).join(', '),
      label: v.label ?? '',
      url: v.url ?? '',
    }));
}

/** The top-level fields that differ between two records' data: key, then, now. */
export function changedFields(then, now) {
  const keys = [...new Set([...Object.keys(then ?? {}), ...Object.keys(now ?? {})])];
  const show = (v) => {
    if (v === undefined) return '';
    return typeof v === 'string' ? v : JSON.stringify(v);
  };
  return keys
    .filter((k) => JSON.stringify(then?.[k]) !== JSON.stringify(now?.[k]))
    .map((k) => ({ key: k, then: show(then?.[k]), now: show(now?.[k]) }));
}

/** Every string in a value (a record's data), however deep. */
function strings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

/** A record's name: its title, name or headline, else its file name. */
const nameOf = (r) => ['title', 'name', 'headline'].map((k) => r?.data?.[k])
  .find((v) => typeof v === 'string' && v.trim())?.trim() || String(r?.path ?? '').split('/').pop();

/**
 * Records that use `path` and records `data` uses, from index entries (records only: each
 * has metadata.schemaName). One entry per path, the first tier's copy winning.
 */
export function references(entries, path, data) {
  const records = new Map();
  entries.filter((e) => e?.metadata?.schemaName && typeof e.path === 'string' && !e.path.startsWith('/.'))
    .forEach((e) => { if (!records.has(e.path)) records.set(e.path, e); });
  const usedBy = [...records.values()].filter((r) => r.path !== path && strings(r.data).includes(path));
  const mine = new Set(strings(data));
  const uses = [...records.values()].filter((r) => r.path !== path && mine.has(r.path));
  const row = (r) => ({ path: r.path, name: nameOf(r), model: r.metadata.schemaName });
  return { usedBy: usedBy.map(row), uses: uses.map(row) };
}
