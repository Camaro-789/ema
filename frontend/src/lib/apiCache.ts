/**
 * Caché ligera en memoria con TTL y deduplicación de peticiones en vuelo.
 *
 * Sin DOM ni dependencias externas: apta para `node --test`.
 */
interface CacheEntry {
  value: unknown
  expiresAt: number
}

export class ApiRequestCache {
  private readonly defaultTtlMs: number
  private readonly nowFn: () => number
  private readonly entries = new Map<string, CacheEntry>()
  private readonly inflight = new Map<string, Promise<unknown>>()

  constructor(defaultTtlMs = 15_000, nowFn: () => number = () => Date.now()) {
    this.defaultTtlMs = defaultTtlMs
    this.nowFn = nowFn
  }

  getOrLoad<T>(key: string, loader: () => Promise<T>, ttlMs?: number): Promise<T> {
    const now = this.nowFn()
    const cached = this.entries.get(key)
    if (cached && cached.expiresAt > now) {
      return Promise.resolve(cached.value as T)
    }

    const pending = this.inflight.get(key)
    if (pending) {
      return pending as Promise<T>
    }

    const ttl = ttlMs ?? this.defaultTtlMs
    const promise = loader()
      .then((value) => {
        if (ttl > 0 && this.inflight.get(key) === promise) {
          this.entries.set(key, { value, expiresAt: this.nowFn() + ttl })
        }
        return value
      })
      .finally(() => {
        if (this.inflight.get(key) === promise) {
          this.inflight.delete(key)
        }
      })

    this.inflight.set(key, promise)
    return promise
  }

  invalidate(key: string): void {
    this.entries.delete(key)
    this.inflight.delete(key)
  }

  invalidatePrefix(prefix: string): void {
    for (const key of Array.from(this.entries.keys())) {
      if (key.startsWith(prefix)) this.entries.delete(key)
    }
    for (const key of Array.from(this.inflight.keys())) {
      if (key.startsWith(prefix)) this.inflight.delete(key)
    }
  }

  clear(): void {
    this.entries.clear()
    this.inflight.clear()
  }
}

export const apiCache = new ApiRequestCache()
