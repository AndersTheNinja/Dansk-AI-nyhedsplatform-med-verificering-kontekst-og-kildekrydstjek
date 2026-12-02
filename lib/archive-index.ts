import { createHash } from "node:crypto";
import { editorialCategory, isNonEditorial } from "./editorial-classification.ts";
import { auditPublisherVersions } from "./publisher-versions.ts";

export type ArchiveRow = {
  id: string | number; title: string; canonical_url: string; media: string;
  category?: string; teaser?: string; published_at?: string | null;
  source_method?: string; mentions?: string[]; person_match?: boolean; anders_only?: boolean;
};
export type RawArchivePage = { rows: ArchiveRow[]; totalMatches?: number | null };
export type ReadArchivePage = (topics: string[], offset: number, asOf: string, count: boolean, media?: string[]) => Promise<RawArchivePage>;
type IndexedRecord = { id: string; fingerprint: string; row: ArchiveRow | null; bytes: number };
type IndexStats = { read: number; reclassified: number; reused: number; mode: "full" | "incremental"; fullPartitions: number; incrementalPartitions: number; fallback: string };
export type ArchiveIndex = { asOf: string; completedAt: number; rows: ArchiveRow[]; bytes: number;
  publisherVersionHidden: ReadonlySet<string>; streams: IndexedRecord[][]; fullAt: number; auditOffset: number; auditOffsets?: number[]; partitionKeys?: string[]; stats: IndexStats };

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

const fingerprint = (row: ArchiveRow) => createHash("sha256").update(JSON.stringify([
  row.id,row.title,row.canonical_url,row.media,row.category,row.teaser,row.published_at,
  row.source_method,row.mentions,row.person_match,row.anders_only
])).digest("hex");
class RefreshMismatch extends Error {}
type BuildOptions = {
  maxBytes?: number; maxRows?: number; deadlineMs?: number; pageSize?: number;
  pause?: () => Promise<void>; now?: () => number; previous?: ArchiveIndex;
  headRows?: number; maxHeadRows?: number; auditRows?: number; fullIntervalMs?: number; mediaPartitions?: string[];
};

/** Reuse classified objects by content hash. A recent prefix and rotating
 * historical samples are refreshed between complete reconciliations. */
export async function buildArchiveIndex(read: ReadArchivePage, asOf: string, {
  maxBytes = 32 * 1024 * 1024, maxRows = 40000, deadlineMs = 360000,
  pageSize = 40, pause = () => new Promise<void>(resolve => setTimeout(resolve,50)),
  now = Date.now, previous, headRows = 160, maxHeadRows = 800, auditRows = 400,
  fullIntervalMs = 6 * 60 * 60 * 1000, mediaPartitions = []
}: BuildOptions = {}): Promise<ArchiveIndex> {
  const start = now();
  const stats: IndexStats = { read: 0, reclassified: 0, reused: 0, mode: "full", fullPartitions: 0, incrementalPartitions: 0, fallback: "none" };
  // The SQL RPCs support a publisher filter. Partition the ordinary stream so
  // a late insertion/deletion can invalidate only the affected publisher.
  // Keep the separate person-only stream and all snapshot guarantees.
  const streams = [...(mediaPartitions.length ? [...new Set(mediaPartitions)].map(media=>({topics: [] as string[], media:[media], person:false})) :
    [{topics: [] as string[], media: [] as string[], person:false}]), {topics:["ANDERS W."],media:[] as string[],person:true}];
  const partitionKeys = streams.map(s=>s.person ? "person" : JSON.stringify(s.media));
  if (previous && JSON.stringify(previous.partitionKeys ?? ["[]","person"]) !== JSON.stringify(partitionKeys)) previous=undefined;
  const oldMaps = streams.map((_,i)=>new Map(previous?.streams[i]?.map(r=>[r.id,r]) || []));
  const record = (raw: ArchiveRow, stream: number): IndexedRecord => {
    if (!raw || typeof raw.title !== "string" || typeof raw.canonical_url !== "string" ||
        typeof raw.media !== "string" || (typeof raw.id !== "string" && typeof raw.id !== "number")) throw new Error("Invalid archive row");
    const id = String(raw.id), hash = fingerprint(raw), old = oldMaps[stream].get(id);
    if (old?.fingerprint === hash) { stats.reused++; return old; }
    stats.reclassified++;
    const row = streams[stream].person && !(raw.anders_only && raw.person_match) ? null : compact(raw);
    return { id, fingerprint: hash, row, bytes: Buffer.byteLength(JSON.stringify(row),"utf8") + 128 };
  };
  async function page(stream: number, offset: number, count: boolean) {
    if (now()-start > deadlineMs) throw new Error("Archive index build exceeded deadline");
    let result: RawArchivePage | undefined;
    for (let attempt=0;attempt<3;attempt++) {
      if (now()-start > deadlineMs) throw new Error("Archive index build exceeded deadline");
      try { result=await read(streams[stream].topics,offset,asOf,count,streams[stream].media);break; }
      catch(error) {
        if(attempt===2) {
          const code = error && typeof error==="object" && "code" in error && typeof error.code==="string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : "unavailable";
          throw new Error("Archive index page read failed: stream="+stream+" offset="+offset+" code="+code);
        }
        await pause();
      }
    }
    if(!result) throw new Error("Archive index page read unavailable");
    if (!Array.isArray(result.rows) || result.rows.length > pageSize+1 || (streams[stream].media.length && result.rows.some(row=>!row || !streams[stream].media.includes(row.media)))) throw new Error("Invalid archive index page");
    stats.read += result.rows.length;
    if (count && (!Number.isSafeInteger(result.totalMatches) || result.totalMatches! < 0 || result.totalMatches! > maxRows))
      throw new Error("Archive index count unavailable or exceeds memory policy");
    return result;
  }
  // Ingestion can update a teaser or metadata during a long scan without
  // changing membership or ordering. Verify identities, then re-read the
  // current head's content rather than rejecting a structurally valid index.
  function reconcileHead(first:RawArchivePage, verified:RawArchivePage, records:IndexedRecord[], stream:number) {
    if(first.totalMatches!==verified.totalMatches || first.rows.length!==verified.rows.length ||
       first.rows.some((r,i)=>String(r.id)!==String(verified.rows[i].id)))
      throw new RefreshMismatch("Archive changed while indexing");
    for(let i=0;i<Math.min(pageSize,verified.rows.length);i++) {
      if(fingerprint(first.rows[i])!==fingerprint(verified.rows[i])) records[i]=record(verified.rows[i],stream);
    }
  }
  function validate(records: IndexedRecord[], total: number) {
    if (records.length!==total) throw new RefreshMismatch("Incomplete archive index");
    if (new Set(records.map(r=>r.id)).size!==records.length) throw new RefreshMismatch("Archive changed while indexing");
    let bytes=0;
    for (const r of records) { bytes+=r.bytes; if (bytes>maxBytes) throw new Error("Archive index exceeds memory policy"); }
  }
  async function full(stream: number): Promise<IndexedRecord[]> {
    const first=await page(stream,0,true), result: IndexedRecord[]=[];
    const seen = new Set<string>();
    let memoryBytes=0;
    let current=first;
    for (;;) {
      for (const raw of current.rows.slice(0,pageSize)) {
        const r=record(raw,stream);
        if(seen.has(r.id)) throw new RefreshMismatch("Archive changed while indexing");
        memoryBytes+=r.bytes;
        if(memoryBytes>maxBytes || result.length>=maxRows) throw new Error("Archive index exceeds memory policy");
        seen.add(r.id);result.push(r);
      }
      if(current.rows.length<=pageSize) break;
      if(result.length>=first.totalMatches!) throw new RefreshMismatch("Archive index count changed");
      await pause();current=await page(stream,result.length,false);
    }
    reconcileHead(first,await page(stream,0,true),result,stream);
    validate(result,first.totalMatches!);
    return result;
  }
  async function refresh(stream: number, old: IndexedRecord[]): Promise<{records:IndexedRecord[];auditOffset:number}> {
    const first=await page(stream,0,true), total=first.totalMatches!;
    const oldPositions=new Map(old.map((r,i)=>[r.id,i]));
    let current=first, prefix:IndexedRecord[]=[];
    const minimum=Math.max(pageSize,headRows);
    let joined=false;
    for (;;) {
      prefix.push(...current.rows.slice(0,pageSize).map(raw=>record(raw,stream)));
      if(current.rows.length<=pageSize) { joined=true;break; }
      const last=prefix[prefix.length-1], pos=oldPositions.get(last.id);
      // Only splice where the known suffix length agrees with the fresh count,
      // and the next database ID exactly matches the old suffix boundary.
      if(prefix.length>=minimum && pos!==undefined && old[pos+1]?.id===String(current.rows[pageSize].id) &&
        prefix.length+old.length-pos-1===total) {
        prefix=prefix.concat(old.slice(pos+1));joined=true;break;
      }
      if(prefix.length>=maxHeadRows || prefix.length>=total) break;
      await pause();current=await page(stream,prefix.length,false);
    }
    if(!joined) throw new RefreshMismatch("Recent prefix could not be reconciled");
    validate(prefix,total);
    // Rotate through historical pages, comparing the complete content of each
    // row. Structural changes away from the head trigger a full reconciliation.
    let audit=Math.max(minimum,previous?.auditOffsets?.[stream]??(stream===0?previous?.auditOffset:undefined)??minimum);
    if(audit>=total) audit=minimum;
    const stop=Math.min(total,audit+auditRows);
    for(;audit<stop;audit+=pageSize) {
      await pause();
      const historical=await page(stream,audit,false), expected=prefix.slice(audit,audit+pageSize+1);
      if(historical.rows.length!==expected.length || historical.rows.some((r,i)=>String(r.id)!==expected[i].id))
        throw new RefreshMismatch("Historical archive structure changed");
      for(let i=0;i<Math.min(pageSize,historical.rows.length);i++) prefix[audit+i]=record(historical.rows[i],stream);
    }
    reconcileHead(first,await page(stream,0,true),prefix,stream);
    validate(prefix,total);
    return {records:prefix,auditOffset:audit>=total?minimum:audit};
  }

  const records: IndexedRecord[][] = [], auditOffsets: number[] = [];
  const periodicFull = !previous || start-previous.fullAt>=fullIntervalMs;
  const fullAt = periodicFull ? start : previous!.fullAt;
  const fallbackReasons=new Set<string>();
  for(let stream=0;stream<streams.length-1;stream++) {
    let partition:IndexedRecord[] | undefined, auditOffset=headRows;
    if(!periodicFull && previous) {
      try {
        const refreshed=await refresh(stream,previous.streams[stream]);
        partition=refreshed.records;auditOffset=refreshed.auditOffset;
        // An empty publisher is not evidence that incremental reuse worked.
        if(previous.streams[stream].length && partition.length) stats.incrementalPartitions++;
      } catch(error) {
        if(!(error instanceof RefreshMismatch)) throw error;
        fallbackReasons.add(/prefix/.test(error.message)?"prefix":/Historical/.test(error.message)?"audit":"validation");
      }
    }
    if(!partition) { partition=await full(stream);stats.fullPartitions++; }
    records.push(partition);auditOffsets.push(auditOffset);
  }
  stats.mode=stats.incrementalPartitions>0?"incremental":"full";
  stats.fallback=[...fallbackReasons].sort().join(",")||"none";
  // A small person stream is always reconciled; ordinary person matches are
  // already present in publisher partitions and remain excluded here.
  const person=await full(streams.length-1);
  records.push(person);
  const rows=new Map<string,ArchiveRow>();
  let bytes=0;
  for(const entry of records.flat()) {
    bytes+=entry.bytes;
    if(bytes>maxBytes || rows.size>=maxRows) throw new Error("Archive index exceeds memory policy");
    if(!entry.row) continue;
    if(rows.has(entry.id)) throw new RefreshMismatch("Unexpected overlapping archive streams");
    rows.set(entry.id,entry.row);
  }
  const ordered=[...rows.values()].sort(compare);
  const publisherVersionHidden=auditPublisherVersions(ordered);
  return {asOf,completedAt:now(),rows:ordered,publisherVersionHidden,bytes,
    streams:records,fullAt,auditOffset:auditOffsets[0]??headRows,auditOffsets,partitionKeys,stats};
}

export function searchArchiveIndex(index: ArchiveIndex, topics: string[], media: string[], offset: number, limit: number) {
  const found = index.rows.filter(row => (!media.length || media.includes(row.media)) &&
    (!row.anders_only || (topics.includes("ANDERS W.") && row.person_match)) &&
    (!topics.length || topics.includes(row.category || "Danmark") || (topics.includes("ANDERS W.") && row.person_match)));
  return { totalMatches: found.length, rows: found.slice(offset,offset+limit+1) };
}

/** One build at a time per long-lived web process; keep at most two snapshots.
 * Existing searches can continue against their original asOf, even after refresh. */
type StoreOptions = {
  build?: typeof buildArchiveIndex;
  now?: () => number;
  schedule?: (callback: () => void, delayMs: number) => void;
};
const REFRESH_MS = 180000;
const RETRY_MS = 120000;
const MAX_AGE_MS = 15 * 60_000;

export class ArchiveIndexStore {
  private snapshots: ArchiveIndex[] = [];
  private building: Promise<void> | null = null;
  private retryAfter = 0;
  private scheduled = false;
  private lastFailure = "none";
  private readonly build: typeof buildArchiveIndex;
  private readonly clock: () => number;
  private readonly schedule: NonNullable<StoreOptions["schedule"]>;
  constructor({ build = buildArchiveIndex, now = Date.now, schedule = (callback, delayMs) => {
    // Railway uses a long-lived Node process. Do not keep a stopping process alive.
    setTimeout(callback, delayMs).unref();
  } }: StoreOptions = {}) {
    this.build = build;
    this.clock = now;
    this.schedule = schedule;
  }
  current(now = this.clock()) {
    const latest = this.snapshots[0];
    return latest && now-latest.completedAt <= MAX_AGE_MS ? latest : undefined;
  }
  get(asOf: string) { return this.snapshots.find(index=>index.asOf===asOf); }
  diagnostics(now = this.clock()) {
    const latest = this.snapshots[0], usable = this.current(now);
    return {
      state: this.building ? (usable ? "refreshing" : "building") :
        usable ? "ready" : now < this.retryAfter ? "retrying" : latest ? "expired" : "cold",
      failure: this.lastFailure,
      mode: latest?.stats.mode ?? "none"
    };
  }
  refreshMetrics() {
    const stats=this.snapshots[0]?.stats;
    return {read:stats?.read??0,reclassified:stats?.reclassified??0,reused:stats?.reused??0,
      fullPartitions:stats?.fullPartitions??0,incrementalPartitions:stats?.incrementalPartitions??0,fallback:stats?.fallback??"none"};
  }
  private scheduleNext(read: ReadArchivePage, delayMs: number) {
    if (this.scheduled) return;
    this.scheduled = true;
    this.schedule(() => {
      this.scheduled = false;
      this.warm(read);
    }, Math.max(1, delayMs));
  }
  warm(read: ReadArchivePage, now = this.clock()) {
    if (this.building) return this.building;
    const previous = this.snapshots[0];
    const dueAt = Math.max(previous ? previous.completedAt + REFRESH_MS : now, this.retryAfter);
    if (now < dueAt) {
      this.scheduleNext(read, dueAt - now);
      return;
    }
    // Distinguish this exact snapshot from the legacy 15-second bucket.
    const asOf = new Date(now % 15000 === 0 ? now-1 : now).toISOString();
    this.building = this.build(read,asOf,{previous,now:this.clock}).then(index=>{
      this.snapshots = [index,...this.snapshots.filter(s=>s.asOf!==index.asOf)].slice(0,2);
      this.retryAfter = 0;
      this.lastFailure = "none";
      console.info("Archive application index ready", { rows: index.rows.length, bytes: index.bytes, elapsedMs: this.clock()-now, ...index.stats });
    }).catch((error:unknown)=>{
      this.retryAfter = this.clock()+RETRY_MS;
      // Only emit messages generated by this module; avoid leaking query text or credentials.
      const message=error instanceof Error && /^(Archive (index |changed )|Invalid archive |Incomplete archive |Unexpected overlapping archive )/.test(error.message)
        ? error.message : "Unexpected index build failure";
      // Diagnostics exposed through the public route are restricted to fixed categories.
      this.lastFailure = /deadline/.test(message) ? "deadline" :
        /memory policy/.test(message) ? "memory" :
        /page read/.test(message) ? "read" :
        /changed|Incomplete|overlapping|count changed/.test(message) ? "reconciliation" :
        /Invalid|count unavailable/.test(message) ? "invalid" : "other";
      console.warn("Archive application index unavailable; using database fallback", { reason:message, elapsedMs:this.clock()-now, hadSnapshot:Boolean(previous) });
    }).finally(()=>{
      this.building=null;
      // Keep the index refreshed even if no archive requests arrive. One timer
      // and one build per process, with the original retry backoff on failure.
      const finishedAt = this.clock(), latest = this.snapshots[0];
      this.scheduleNext(read, this.retryAfter > finishedAt ? this.retryAfter-finishedAt :
        latest ? latest.completedAt + REFRESH_MS - finishedAt : RETRY_MS);
    });
    return this.building;
  }
}
