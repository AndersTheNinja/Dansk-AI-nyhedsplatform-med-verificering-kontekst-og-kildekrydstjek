/** Bounded in-memory browser cache. Exact filter keys only: a partial broad
 * result cannot prove that a narrower filter has no other matches. */
export class FilterArchiveCache<T extends { stories: unknown[] }> {
  private entries = new Map<string, { value: T; expires: number }>();
  private maxEntries: number;
  private maxStories: number;
  private ttl: number;
  private now: () => number;
  constructor(maxEntries = 12, maxStories = 2400, ttl = 120_000, now = Date.now) {
    this.maxEntries = maxEntries; this.maxStories = maxStories; this.ttl = ttl; this.now = now;
  }
  peek(key: string): T | undefined {
    const entry = this.entries.get(key);
    return entry && entry.expires > this.now() ? entry.value : undefined;
  }
  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry || entry.expires <= this.now()) { this.entries.delete(key); return undefined; }
    this.entries.delete(key); this.entries.set(key, entry);
    return entry.value;
  }
  set(key: string, value: T) {
    this.entries.delete(key);
    if (value.stories.length > this.maxStories) return;
    for (const [k,v] of this.entries) if (v.expires <= this.now()) this.entries.delete(k);
    this.entries.set(key, {value, expires: this.now() + this.ttl});
    while (this.entries.size > this.maxEntries || [...this.entries.values()].reduce((n,e)=>n+e.value.stories.length,0)>this.maxStories) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}
