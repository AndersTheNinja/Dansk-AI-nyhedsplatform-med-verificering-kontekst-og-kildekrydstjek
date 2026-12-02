import { editorialCategory, isNonEditorial } from "@/lib/editorial-classification";
import { NextRequest, NextResponse } from "next/server";
import { databaseRpc } from "@/lib/database-rpc";
import { getSummaryStates, onlyCompletedStories } from "@/lib/ready-summaries";
import { deduplicateNewsStories, isIceHockeyNews } from "@/lib/news-quality";
import type { Story } from "@/lib/stories";
import { archivePageKey, archiveSnapshotTime, ArchivePageCache, ArchiveReadGate, collectArchivePages } from "@/lib/archive-speed";
import { ArchiveIndexStore, buildArchiveIndex, searchArchiveIndex, type ReadArchivePage } from "@/lib/archive-index";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 40;
const TOPICS = new Set(["AI/Tech", "Erhverv", "Danmark", "Aarhus", "ANDERS W."]);
const MEDIA = new Set(["Altinget", "Berlingske", "Børsen", "Computerworld", "DR", "Ingeniøren", "Journalisten",
  "MigogAarhus", "Politiken", "Stiften.dk", "TechSavvy", "TV2.dk", "Version2", "Y.dk", "Jyllands-Posten"]);
const NO_CACHE = { "Cache-Control": "no-store" };
const pageCache = new ArchivePageCache();
const readGate = new ArchiveReadGate(2);
const archiveIndex = new ArchiveIndexStore({build:(read,asOf,options)=>buildArchiveIndex(read,asOf,{...options,mediaPartitions:[...MEDIA],headRows:80,auditRows:40})});
const readIndexPage: ReadArchivePage = async (topics, offset, asOf, count, media = []) => {
  const response = await readGate.run(() => databaseRpc(count ? "oeldk_filtered_archive_v2" : "oeldk_filtered_archive_v1", {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
    body: JSON.stringify({ p_categories: topics, p_media: media, p_offset: offset, p_as_of: asOf }),
    signal: AbortSignal.timeout(10000)
  }));
  if (!response.ok) throw new Error("Archive index read unavailable");
  const data = await response.json();
  return count ? data : { rows: data };
};
let nativeUnavailableUntil = 0;
let editorialUnavailableUntil = 0;
const timeFormatter = new Intl.DateTimeFormat("da-DK", { timeZone: "Europe/Copenhagen", hour: "2-digit", minute: "2-digit" });
const dateFormatter = new Intl.DateTimeFormat("da-DK", { timeZone: "Europe/Copenhagen", day: "numeric", month: "short", year: "numeric" });

function publishedDate(date?: string) {
  if (!date) return undefined;
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return undefined;
  const time = timeFormatter.format(d);
  const day = dateFormatter.format(d);
  return time + " · " + day;
}

function toStory(row: any): Story | null {
  if (!row || typeof row.title !== "string" || row.title.trim().length < 5 || !MEDIA.has(row.media)) return null;
  try {
    const url = new URL(row.canonical_url);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  } catch { return null; }
  const method = row.source_method === "WEB" ? "WEB" : "RSS";
  const category = editorialCategory(row.title, row.teaser || "", row.canonical_url, row.category);
  const teaser = typeof row.teaser === "string" ? row.teaser.slice(0, 2200) : "";
  if (isIceHockeyNews(row.title, teaser, row.canonical_url) || isNonEditorial(row.title, teaser, row.canonical_url)) return null;
  if (/^(?:annonce|advertorial|sponsoreret indhold|annoncørbetalt)\b/i.test(teaser)) return null;
  const mentions = Array.isArray(row.mentions) ? row.mentions.filter((v: unknown): v is string => typeof v === "string") : [];
  if (row.person_match && !mentions.includes("anders-winnerskjold")) mentions.push("anders-winnerskjold");
  const date = typeof row.published_at === "string" ? row.published_at : undefined;
  return {
    id: "archive:" + String(row.id), title: row.title, category, sourceLabel: row.media,
    sourceMethod: method, published: "Arkiv", publishedAt: date, publishedDate: publishedDate(date),
    summary: teaser, mentions, andersOnly: row.anders_only === true,
    why: "Gemt nyhed med link til originaludgiveren.", verification: "unverified",
    verificationText: "Arkivnyhed.", neutrality: { wording: 100, wordingNote: "Ikke vurderet.", wordingExamples: [],
      sources: null, sourcesNote: "Ikke vurderet.", sourcesExamples: [] },
    sources: [{ label: row.media, url: row.canonical_url, title: row.title, method }]
  };
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const topics = [...new Set(params.getAll("topic"))];
  const media = [...new Set(params.getAll("media"))];
  const offset = Number(params.get("offset") || "0");
  const suppliedAsOf = params.get("asOf");
  const now = Date.now();
  const asOfTime = suppliedAsOf ? Date.parse(suppliedAsOf) : archiveSnapshotTime(now);
  if (topics.length > TOPICS.size || media.length > MEDIA.size || topics.some(t => !TOPICS.has(t)) ||
      media.some(m => !MEDIA.has(m)) || !Number.isInteger(offset) || offset < 0 || offset > 2147483600 ||
      !Number.isFinite(asOfTime) || asOfTime > now + 3600000) {
    return NextResponse.json({ error: "Ugyldigt arkivfilter." }, { status: 400, headers: NO_CACHE });
  }
  const requestedAsOf = new Date(asOfTime).toISOString();
  const indexRequested = params.get("snapshotMode") === "application";
  const index = indexRequested ? archiveIndex.get(requestedAsOf)
    : !suppliedAsOf && offset === 0 && (topics.length === 0 || topics.some(t => t !== "ANDERS W.")) ? archiveIndex.current() : undefined;
  if (indexRequested && (!suppliedAsOf || !index)) {
    return NextResponse.json({ error: "Arkivsøgeindekset er opdateret. Start søgningen igen.", restart: true }, { status: 409, headers: NO_CACHE });
  }
  // Keep the last complete snapshot available during incremental refresh, even on cache hits.
  if (index && !suppliedAsOf && offset === 0) archiveIndex.warm(readIndexPage);
  const asOf = index?.asOf ?? requestedAsOf;
  const requestedBatch = Number(params.get("batch") || "1");
  const batch = suppliedAsOf && Number.isSafeInteger(requestedBatch) ? Math.max(1, Math.min(5, requestedBatch)) : 1;
  try {
    const cached = await pageCache.read((index ? "application:" : "database:") + archivePageKey(topics, media, asOf, offset, batch), async () => {
    const request = {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ p_categories: topics, p_media: media, p_offset: offset, p_as_of: asOf }),
      signal: AbortSignal.timeout(10000)
    } as const;
    let totalMatches: number | null = null;
    let nativeRows: any[] | null = null;
    const limit = PAGE_SIZE * batch;
    let databaseMode = "legacy";
    if (index) {
      const result = searchArchiveIndex(index, topics, media, offset, limit);
      nativeRows = result.rows;
      totalMatches = result.totalMatches;
      databaseMode = "application";
    }
    if (nativeRows === null && Date.now() >= editorialUnavailableUntil) {
      try {
        const result = await readGate.run(() => databaseRpc("oeldk_filtered_archive_v4", {
          ...request, body: JSON.stringify({ p_categories: topics, p_media: media, p_offset: offset, p_as_of: asOf, p_limit: limit }),
          signal: AbortSignal.timeout(10000)
        }));
        if (!result.ok) throw new Error("Editorial archive unavailable");
        const data = await result.json();
        if (!Array.isArray(data?.rows) || data.rows.length > limit + 1 || !Number.isSafeInteger(data?.totalMatches) || data.totalMatches < 0) throw new Error("Invalid editorial archive page");
        nativeRows = data.rows;
        totalMatches = data.totalMatches;
        databaseMode = "editorial";
      } catch { editorialUnavailableUntil = Date.now() + 60_000; }
    }
    if (nativeRows === null && Date.now() >= nativeUnavailableUntil) {
      try {
        const result = await readGate.run(() => databaseRpc("oeldk_filtered_archive_v3", {
          ...request, body: JSON.stringify({ p_categories: topics, p_media: media, p_offset: offset, p_as_of: asOf, p_limit: limit }),
          signal: AbortSignal.timeout(10000)
        }));
        if (!result.ok) throw new Error("Native archive unavailable");
        const data = await result.json();
        if (!Array.isArray(data?.rows) || data.rows.length > limit + 1 || !Number.isSafeInteger(data?.totalMatches) || data.totalMatches < 0) {
          throw new Error("Invalid native archive page");
        }
        nativeRows = data.rows;
        totalMatches = data.totalMatches;
        databaseMode = "native";
      } catch {
        // Keep the existing v1/v2 reads available until the migration is installed,
        // or if the new function is temporarily unavailable.
        nativeUnavailableUntil = Date.now() + 60_000;
      }
    }
    let collected: any[], scanned: number, hasMore: boolean;
    if (nativeRows !== null) {
      collected = nativeRows.slice(0, limit);
      scanned = collected.length;
      hasMore = nativeRows.length > limit;
    } else {
      let rows: unknown;
      try {
        const result = await readGate.run(() => databaseRpc("oeldk_filtered_archive_v2", { ...request, signal: AbortSignal.timeout(10000) }));
        if (!result.ok) throw new Error("Archive count unavailable");
        const data = await result.json();
        if (!Array.isArray(data?.rows) || !Number.isSafeInteger(data?.totalMatches) || data.totalMatches < 0) throw new Error("Invalid archive count");
        rows = data.rows;
        totalMatches = data.totalMatches;
      } catch {
        const result = await readGate.run(() => databaseRpc("oeldk_filtered_archive_v1", { ...request, signal: AbortSignal.timeout(10000) }));
        if (!result.ok) throw new Error("Archive RPC unavailable");
        rows = await result.json();
      }
      if (!Array.isArray(rows)) throw new Error("Invalid archive result");
      ({ collected, scanned, hasMore } = await collectArchivePages(rows, offset, batch, async nextOffset => {
        const response = await readGate.run(() => databaseRpc("oeldk_filtered_archive_v1", {
          ...request, body: JSON.stringify({ p_categories: topics, p_media: media, p_offset: nextOffset, p_as_of: asOf }),
          signal: AbortSignal.timeout(10000)
        }));
        if (!response.ok) throw new Error("Archive background page unavailable");
        const nextRows: unknown = await response.json();
        if (!Array.isArray(nextRows)) throw new Error("Invalid archive background page");
        return nextRows;
      }, PAGE_SIZE));
    }
    // Warm at most one shared index on demand, and only if the native editorial
    // function is unavailable. Existing RPC access is read-only; no migration.
    if (!index && databaseMode !== "editorial" && (topics.length === 0 || topics.some(t => t !== "ANDERS W."))) archiveIndex.warm(readIndexPage);
    const candidates = collected.filter(row=>!index?.publisherVersionHidden.has(String(row.id))).map(row => toStory(databaseMode !== "editorial" && databaseMode !== "application" && row && topics.includes("AI/Tech") && row.tech_match && !topics.includes(row.category) ? { ...row, category: "AI/Tech" } : row)).filter((s): s is Story => s !== null).filter(s => topics.length === 0 || topics.includes(s.category) || (topics.includes("ANDERS W.") && s.mentions?.includes("anders-winnerskjold")));
    let ready = new Map<string, Story>();
    let summaryLookupOk = true;
    try {
      ready = new Map(onlyCompletedStories(candidates, await getSummaryStates(candidates)).map(s => [s.id, s]));
    } catch (error) { summaryLookupOk = false; console.warn("Archive summary lookup unavailable", String(error)); }
    const qualityInput = candidates.map(story => ready.get(story.id) || { ...story, archiveOnly: true });
    const stories = deduplicateNewsStories(qualityInput).map(story => {
      if (story.archiveOnly) return { ...story, summary: "", aiSummary: undefined };
      if (story.sourceLabel === "Y.dk") return { ...story, summary: story.summary.split(/\s+/).slice(0, 100).join(" ") };
      return story;
    });
    return { body: JSON.stringify({ stories, asOf, totalMatches, nextOffset: hasMore ? offset + scanned : null, databaseMode, classificationPending: databaseMode !== "editorial" && databaseMode !== "application" && topics.some(topic => topic !== "ANDERS W.") }), cacheable: summaryLookupOk && totalMatches !== null };
    });
    const indexStatus = archiveIndex.diagnostics();
    const metrics = archiveIndex.refreshMetrics();
    return new NextResponse(cached.body, { headers: { ...NO_CACHE, "Content-Type": "application/json; charset=utf-8", "X-Archive-Cache": cached.hit ? "HIT" : "MISS",
      "X-Archive-Index-State": indexStatus.state, "X-Archive-Index-Refresh": indexStatus.mode,
      "X-Archive-Index-Failure": indexStatus.failure, "X-Archive-Index-Read": String(metrics.read),
      "X-Archive-Index-Reclassified": String(metrics.reclassified), "X-Archive-Index-Reused": String(metrics.reused),
      "X-Archive-Index-Full-Partitions": String(metrics.fullPartitions), "X-Archive-Index-Incremental-Partitions": String(metrics.incrementalPartitions),
      "X-Archive-Index-Fallback": metrics.fallback, "X-Archive-Publisher-Versions-Checked": String(index?.rows.length ?? 0), "X-Archive-Publisher-Versions-Hidden": String(index?.publisherVersionHidden.size ?? 0) } });
  } catch (error) {
    console.warn("Filtered archive read failed", String(error));
    return NextResponse.json({ error: "Arkivet kunne ikke hentes." }, { status: 503, headers: NO_CACHE });
  }
}
