import { NextRequest, NextResponse } from "next/server";
import { databaseRpc } from "@/lib/database-rpc";
import { getSummaryStates, onlyCompletedStories } from "@/lib/ready-summaries";
import { deduplicateNewsStories, isIceHockeyNews } from "@/lib/news-quality";
import type { Story } from "@/lib/stories";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 40;
const TOPICS = new Set(["AI/Tech", "Erhverv", "Danmark", "Aarhus", "ANDERS W."]);
const MEDIA = new Set(["Altinget", "Berlingske", "Børsen", "Computerworld", "DR", "Ingeniøren", "Journalisten",
  "MigogAarhus", "Politiken", "Stiften.dk", "TechSavvy", "TV2.dk", "Version2", "Y.dk", "Jyllands-Posten"]);
const NO_CACHE = { "Cache-Control": "no-store" };

function publishedDate(date?: string) {
  if (!date) return undefined;
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return undefined;
  const time = d.toLocaleTimeString("da-DK", { timeZone: "Europe/Copenhagen", hour: "2-digit", minute: "2-digit" });
  const day = d.toLocaleDateString("da-DK", { timeZone: "Europe/Copenhagen", day: "numeric", month: "short", year: "numeric" });
  return time + " · " + day;
}

function toStory(row: any): Story | null {
  if (!row || typeof row.title !== "string" || row.title.trim().length < 5 || !MEDIA.has(row.media)) return null;
  try {
    const url = new URL(row.canonical_url);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  } catch { return null; }
  const method = row.source_method === "WEB" ? "WEB" : "RSS";
  const category = TOPICS.has(row.category) && row.category !== "ANDERS W." ? row.category : "Danmark";
  const teaser = typeof row.teaser === "string" ? row.teaser.slice(0, 2200) : "";
  if (isIceHockeyNews(row.title, teaser, row.canonical_url)) return null;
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
  const asOfTime = suppliedAsOf ? Date.parse(suppliedAsOf) : now;
  if (topics.length > TOPICS.size || media.length > MEDIA.size || topics.some(t => !TOPICS.has(t)) ||
      media.some(m => !MEDIA.has(m)) || !Number.isInteger(offset) || offset < 0 || offset > 2147483600 ||
      !Number.isFinite(asOfTime) || asOfTime > now + 3600000) {
    return NextResponse.json({ error: "Ugyldigt arkivfilter." }, { status: 400, headers: NO_CACHE });
  }
  const asOf = new Date(asOfTime).toISOString();
  try {
    const request = {
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
      body: JSON.stringify({ p_categories: topics, p_media: media, p_offset: offset, p_as_of: asOf }),
      signal: AbortSignal.timeout(10000)
    } as const;
    let rows: unknown;
    let totalMatches: number | null = null;
    try {
      const result = await databaseRpc("oeldk_filtered_archive_v2", request);
      if (!result.ok) throw new Error("Archive count unavailable");
      const data = await result.json();
      if (!Array.isArray(data?.rows) || !Number.isSafeInteger(data?.totalMatches) || data.totalMatches < 0) throw new Error("Invalid archive count");
      rows = data.rows;
      totalMatches = data.totalMatches;
    } catch {
      const result = await databaseRpc("oeldk_filtered_archive_v1", request);
      if (!result.ok) throw new Error("Archive RPC unavailable");
      rows = await result.json();
    }
    if (!Array.isArray(rows)) throw new Error("Invalid archive result");
    // Preserve the public 40-row page contract by default. Automatic prefetch
    // can combine up to five existing, bounded database reads in one request.
    const requestedBatch = Number(params.get("batch") || "1");
    const batch = suppliedAsOf && Number.isSafeInteger(requestedBatch) ? Math.max(1, Math.min(5, requestedBatch)) : 1;
    const collected = rows.slice(0, PAGE_SIZE);
    let scanned = collected.length;
    let hasMore = rows.length > PAGE_SIZE;
    for (let page = 1; page < batch && hasMore; page++) {
      if (req.signal.aborted) throw new Error("Archive request cancelled");
      const response = await databaseRpc("oeldk_filtered_archive_v1", {
        ...request, body: JSON.stringify({ p_categories: topics, p_media: media, p_offset: offset + scanned, p_as_of: asOf }),
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error("Archive background page unavailable");
      const nextRows: unknown = await response.json();
      if (!Array.isArray(nextRows)) throw new Error("Invalid archive background page");
      const portion = nextRows.slice(0, PAGE_SIZE);
      collected.push(...portion);
      scanned += portion.length;
      hasMore = nextRows.length > PAGE_SIZE;
    }
    const candidates = collected.map(row => toStory(row && topics.includes("AI/Tech") && row.tech_match && !topics.includes(row.category) ? { ...row, category: "AI/Tech" } : row)).filter((s): s is Story => s !== null);
    let ready = new Map<string, Story>();
    try {
      ready = new Map(onlyCompletedStories(candidates, await getSummaryStates(candidates)).map(s => [s.id, s]));
    } catch (error) { console.warn("Archive summary lookup unavailable", String(error)); }
    const qualityInput = candidates.map(story => ready.get(story.id) || { ...story, archiveOnly: true });
    const stories = deduplicateNewsStories(qualityInput).map(story => {
      if (story.archiveOnly) return { ...story, summary: "", aiSummary: undefined };
      if (story.sourceLabel === "Y.dk") return { ...story, summary: story.summary.split(/\s+/).slice(0, 100).join(" ") };
      return story;
    });
    return NextResponse.json({ stories, asOf, totalMatches, nextOffset: hasMore ? offset + scanned : null }, { headers: NO_CACHE });
  } catch (error) {
    console.warn("Filtered archive read failed", String(error));
    return NextResponse.json({ error: "Arkivet kunne ikke hentes." }, { status: 503, headers: NO_CACHE });
  }
}
