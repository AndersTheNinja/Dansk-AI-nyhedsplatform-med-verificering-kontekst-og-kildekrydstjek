import { editorialCategory, isNonEditorial } from "./editorial-classification.ts";

export type ArchiveRow = {
  id: string | number; title: string; canonical_url: string; media: string;
  category?: string; teaser?: string; published_at?: string | null;
  source_method?: string; mentions?: string[]; person_match?: boolean; anders_only?: boolean;
};
export type RawArchivePage = { rows: ArchiveRow[]; totalMatches?: number | null };
export type ReadArchivePage = (topics: string[], offset: number, asOf: string, count: boolean) => Promise<RawArchivePage>;
export type ArchiveIndex = { asOf: string; completedAt: number; rows: ArchiveRow[]; bytes: number };

function compare(a: ArchiveRow,b: ArchiveRow) {
  const date = (x: ArchiveRow) => x.published_at ? Date.parse(x.published_at) : -Infinity;
  const da = date(a), db = date(b);
  if (da !== db) return db > da ? 1 : -1;
  // Preserve numeric primary-key ordering without lossy Number conversion.
  const ai = String(a.id), bi = String(b.id);
  if (/^\d+$/.test(ai) && /^\d+$/.test(bi)) {
    const an = BigInt(ai), bn = BigInt(bi);
    return bn > an ? 1 : bn < an ? -1 : 0;
  }
  return bi.localeCompare(ai);
}
function compact(row: ArchiveRow): ArchiveRow | null {
  if (!row || typeof row.title !== "string" || typeof row.canonical_url !== "string" ||
      typeof row.media !== "string" || (typeof row.id !== "string" && typeof row.id !== "number")) throw new Error("Invalid archive row");
  const teaser = typeof row.teaser === "string" ? row.teaser : "";
  if (isNonEditorial(row.title,teaser,row.canonical_url)) return null;
  return { id: row.id, title: row.title, canonical_url: row.canonical_url, media: row.media,
    category: editorialCategory(row.title,teaser,row.canonical_url,row.category),
    teaser: teaser.slice(0,2200), published_at: row.published_at,
    source_method: row.source_method, mentions: row.mentions, person_match: row.person_match, anders_only: row.anders_only };
}

/** Build from the existing public read RPCs, never a direct table query or DDL.
 * A partial or inconsistent scan is never published as a complete index. */
export async function buildArchiveIndex(read: ReadArchivePage, asOf: string, {
  maxBytes = 32 * 1024 * 1024, maxRows = 40000, deadlineMs = 360000,
  pageSize = 40, pause = () => new Promise<void>(resolve => setTimeout(resolve,50)),
  now = Date.now
} = {}): Promise<ArchiveIndex> {
  const start = now(), rows = new Map<string,ArchiveRow>();
  let bytes = 0;
  for (const topics of [[],["ANDERS W."]]) {
    const first = await read(topics,0,asOf,true);
    if (!Number.isSafeInteger(first.totalMatches) || first.totalMatches! < 0 || first.totalMatches! > maxRows) throw new Error("Archive index count unavailable or exceeds memory policy");
    const seen = new Set<string>();
    let offset = 0, page = first;
    for (;;) {
      if (now()-start > deadlineMs) throw new Error("Archive index build exceeded deadline");
      if (!Array.isArray(page.rows) || page.rows.length > pageSize+1) throw new Error("Invalid archive index page");
      for (const raw of page.rows.slice(0,pageSize)) {
        const key = String(raw?.id);
        if (seen.has(key)) throw new Error("Archive changed while indexing");
        seen.add(key);
        // The separate person stream contributes only protected-by-filter rows;
        // ordinary rows already came from the unrestricted legacy archive.
        if (topics.length && !(raw.anders_only && raw.person_match)) continue;
        const row = compact(raw);
        if (!row) continue;
        if (rows.has(key)) throw new Error("Unexpected overlapping archive streams");
        bytes += Buffer.byteLength(JSON.stringify(row),"utf8");
        if (bytes > maxBytes || rows.size >= maxRows) throw new Error("Archive index exceeds memory policy");
        rows.set(key,row);
      }
      offset += Math.min(pageSize,page.rows.length);
      if (page.rows.length <= pageSize) break;
      if (offset >= first.totalMatches!) throw new Error("Archive index count changed");
      await pause();
      page = await read(topics,offset,asOf,false);
    }
    if (offset !== first.totalMatches!) throw new Error("Incomplete archive index");
    // Detect common backfills/deletions during the multi-RPC scan.
    const verify = await read(topics,0,asOf,true);
    if (verify.totalMatches !== first.totalMatches ||
      JSON.stringify(verify.rows.map(r=>r.id)) !== JSON.stringify(first.rows.map(r=>r.id))) throw new Error("Archive changed while indexing");
  }
  return {asOf,completedAt:now(),rows:[...rows.values()].sort(compare),bytes};
}

export function searchArchiveIndex(index: ArchiveIndex, topics: string[], media: string[], offset: number, limit: number) {
  const found = index.rows.filter(row => (!media.length || media.includes(row.media)) &&
    (!row.anders_only || (topics.includes("ANDERS W.") && row.person_match)) &&
    (!topics.length || topics.includes(row.category || "Danmark") || (topics.includes("ANDERS W.") && row.person_match)));
  return { totalMatches: found.length, rows: found.slice(offset,offset+limit+1) };
}

/** One build at a time per long-lived web process; keep at most two snapshots.
 * Existing searches can continue against their original asOf, even after refresh. */
export class ArchiveIndexStore {
  private snapshots: ArchiveIndex[] = [];
  private building: Promise<void> | null = null;
  private retryAfter = 0;
  current(now = Date.now()) {
    const latest = this.snapshots[0];
    return latest && now-latest.completedAt <= 180000 ? latest : undefined;
  }
  get(asOf: string) { return this.snapshots.find(index=>index.asOf===asOf); }
  warm(read: ReadArchivePage, now = Date.now()) {
    if (this.current(now) || this.building || now < this.retryAfter) return;
    // Distinguish this exact snapshot from the legacy 15-second bucket.
    const asOf = new Date(now % 15000 === 0 ? now-1 : now).toISOString();
    this.building = buildArchiveIndex(read,asOf).then(index=>{
      this.snapshots = [index,...this.snapshots.filter(s=>s.asOf!==index.asOf)].slice(0,2);
      console.info("Archive application index ready", { rows: index.rows.length, bytes: index.bytes, elapsedMs: Date.now()-now });
    }).catch(()=>{ this.retryAfter = Date.now()+120000; console.warn("Archive application index unavailable; using database fallback"); })
      .finally(()=>{ this.building=null; });
  }
}
