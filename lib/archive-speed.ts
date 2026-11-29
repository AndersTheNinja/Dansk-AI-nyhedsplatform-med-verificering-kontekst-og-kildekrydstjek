/** Bounded, process-local cache for public archive page responses.
 * Cache keys include normalized filters, snapshot, offset and batch size.
 * No private/user-specific data may be stored here.
 */
export const ARCHIVE_SNAPSHOT_MS = 15_000;
export function archiveSnapshotTime(now: number): number {
  return Math.floor(now / ARCHIVE_SNAPSHOT_MS) * ARCHIVE_SNAPSHOT_MS;
}
export function archivePageKey(topics: string[], media: string[], asOf: string, offset: number, batch: number) {
  return JSON.stringify([[...topics].sort(), [...media].sort(), asOf, offset, batch]);
}

type Cached = { body: string; expires: number; bytes: number };
type Produced = { body: string; cacheable: boolean };
export class ArchivePageCache {
  private entries = new Map<string, Cached>();
  private inflight = new Map<string, Promise<Produced>>();
  private bytes = 0;
  private maxBytes: number;
  private ttl: number;
  private maxEntries: number;
  private maxInflight: number;
  private now: () => number;
  constructor(maxBytes = 32 * 1024 * 1024, ttl = 120_000, maxEntries = 256, maxInflight = 16, now = Date.now) {
    this.maxBytes = Math.max(1, maxBytes); this.ttl = ttl;
    this.maxEntries = Math.max(1, maxEntries); this.maxInflight = Math.max(1, maxInflight); this.now = now;
  }
  private remove(key: string) {
    const value = this.entries.get(key);
    if (value) { this.bytes -= value.bytes; this.entries.delete(key); }
  }
  async read(key: string, load: () => Promise<Produced>): Promise<{ body: string; hit: boolean }> {
    const saved = this.entries.get(key);
    if (saved && saved.expires > this.now()) {
      this.entries.delete(key); this.entries.set(key, saved);
      return { body: saved.body, hit: true };
    }
    this.remove(key);
    const running = this.inflight.get(key);
    if (running) return { body: (await running).body, hit: true };
    // Under exceptional concurrent load, reject quickly instead of growing
    // an unbounded queue. The archive client already retries 503 responses.
    if (this.inflight.size >= this.maxInflight) throw new Error("Archive busy");
    const promise = Promise.resolve().then(load);
    this.inflight.set(key, promise);
    try {
      const result = await promise;
      if (result.cacheable) {
        const bytes = Buffer.byteLength(result.body, "utf8");
        if (bytes <= this.maxBytes) {
          for (const [k, v] of this.entries) if (v.expires <= this.now()) this.remove(k);
          while (this.entries.size >= this.maxEntries || this.bytes + bytes > this.maxBytes) {
            const oldest = this.entries.keys().next().value;
            if (oldest === undefined) break;
            this.remove(oldest);
          }
          this.entries.set(key, { body: result.body, expires: this.now() + this.ttl, bytes });
          this.bytes += bytes;
        }
      }
      return { body: result.body, hit: false };
    } finally { this.inflight.delete(key); }
  }
}

/** Keep at most two archive SQL reads active globally, leaving capacity for
 * the live feed, collector and summary queries. */
export class ArchiveReadGate {
  private active = 0;
  private queue: (() => void)[] = [];
  private concurrency: number;
  constructor(concurrency = 2) { this.concurrency = Math.max(1, concurrency); }
  async run<T>(load: () => Promise<T>): Promise<T> {
    if (this.active < this.concurrency) this.active++;
    else await new Promise<void>(resolve => this.queue.push(resolve));
    try { return await load(); }
    finally {
      const next = this.queue.shift();
      if (next) next(); else this.active--;
    }
  }
}

/** Combine adjacent 40-row pages in pairs, preserving cursor order and
 * stopping at the first terminal page even if a concurrent page was fetched. */
export async function collectArchivePages<T>(first: T[], offset: number, batch: number,
  read: (offset: number) => Promise<T[]>, pageSize = 40) {
  const collected = first.slice(0, pageSize);
  let hasMore = first.length > pageSize;
  for (let n = 1; n < batch && hasMore; ) {
    const count = Math.min(2, batch - n);
    const start = offset + collected.length;
    const pages = await Promise.allSettled(Array.from({ length: count }, (_, i) => read(start + i * pageSize)));
    for (const page of pages) {
      if (!hasMore) break;
      if (page.status === 'rejected') throw page.reason;
      const rows = page.value;
      collected.push(...rows.slice(0, pageSize));
      hasMore = rows.length > pageSize;
    }
    n += count;
  }
  return { collected, scanned: collected.length, hasMore };
}
