// @ts-check
/* Browser-local store for user-created shared entities (negotiation scenarios SCN-n, consulting cases CASE-n, clause
 * verifications, user contracts). Nothing is sent to a server. */
const K = "simba.commerce.v1";
function load() { try { return JSON.parse(localStorage.getItem(K) || "{}"); } catch { return {}; } }
function save(s) { try { localStorage.setItem(K, JSON.stringify(s)); } catch {} }
export function list(kind) { return load()[kind] || []; }
export function get(kind, id) { return list(kind).find((x) => x.id === id) || null; }
export function put(kind, obj) { const s = load(), arr = (s[kind] ||= []); if (!obj.id) { const pre = { scenarios: "SCN", cases: "CASE", contracts: "CT-USER" }[kind] || "X"; obj.id = `${pre}-${(s.seq = (s.seq || 0) + 1)}`; obj.created = new Date().toISOString(); } const i = arr.findIndex((x) => x.id === obj.id); obj.updated = new Date().toISOString(); if (i >= 0) arr[i] = obj; else arr.push(obj); save(s); return obj; }
export function remove(kind, id) { const s = load(); s[kind] = (s[kind] || []).filter((x) => x.id !== id); save(s); }
export function verifications() { return load().verify || {}; }
export function verify(clauseKey, rec) { const s = load(); (s.verify ||= {})[clauseKey] = rec; if (!rec) delete s.verify[clauseKey]; save(s); }
