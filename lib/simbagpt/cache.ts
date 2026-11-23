// Tiny in-memory TTL cache. Per server instance only — enough to stop repeat
// provider calls when the page is reloaded; no database needed.
// Failed lookups are not cached, so the next request retries the provider.

type Entry = { at: number; value: unknown }
const store = new Map<string, Entry>()
const inflight = new Map<string, Promise<unknown>>()

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key)
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T
  const running = inflight.get(key)
  if (running) return running as Promise<T>
  const p = load()
    .then((value) => {
      store.set(key, { at: Date.now(), value })
      return value
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

export function cacheGet<T>(key: string, ttlMs: number): T | undefined {
  const hit = store.get(key)
  return hit && Date.now() - hit.at < ttlMs ? (hit.value as T) : undefined
}

export function cacheSet(key: string, value: unknown) {
  store.set(key, { at: Date.now(), value })
  if (store.size > 500) store.delete(store.keys().next().value as string)
}
