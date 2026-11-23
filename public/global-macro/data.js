// @ts-check
/* Browser data access: everything goes through /api/global-macro (server-side cache + CDN cache).
 * One request per indicator/source per page load; nothing polls. */
const mem = new Map();
function api(path) {
  if (!mem.has(path)) {
    mem.set(path, fetch(`/api/global-macro/${path}`).then(async (r) => {
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }).catch((e) => { mem.delete(path); throw e; }));
  }
  return mem.get(path);
}
export const countries = () => api("countries");
export const wb = (ind) => api(`wb?ind=${encodeURIComponent(ind)}`);
export const fred = (ids) => api(`fred?ids=${[...new Set(ids)].sort().join(",")}`);
export const bis = () => api("bis");
export const curve = (m) => api(`curve?m=${m}`);
/** Resolve to {ok} or {err} instead of throwing, so one failed source never blanks a page. */
export async function settle(p) { try { return { ok: await p }; } catch (e) { return { err: String(/** @type {any} */ (e)?.message || e) }; } }
