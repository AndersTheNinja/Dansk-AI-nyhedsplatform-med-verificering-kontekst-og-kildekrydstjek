import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { auditNewsStories, deduplicateNewsStories } from "@/lib/news-quality";
import { auditCurrentImageLinks } from "@/lib/image-health";
import { getLiveStories, cleanNewsStories, loadPublisherArticleEnricher } from "@/lib/live-news";
import { getNewsSnapshot, getRecentStoredNewsCandidates, combineNewsCandidates, getVisibleArchiveCount } from "@/lib/news-store";
import { getSummaryStates, onlyCompletedStories } from "@/lib/ready-summaries";
import { selectAcrossPublishers } from "@/lib/media-publishers";

export const revalidate = 60;

const getCachedStories = unstable_cache(
  async () => getLiveStories(),
  ["oel-live-news-v4"],
  { revalidate: 60 }
);

const getFastStories = unstable_cache(
  async () => getLiveStories({ fast: true, limit: 20 }),
  ["oel-live-news-fast-v1"],
  { revalidate: 60 }
);

// If the shared database is temporarily restricted, keep a wider feed of
// verified publisher teasers available. This is NOT an AI summary cache.
const getFallbackStories = unstable_cache(
  async () => getLiveStories({ fast: true, limit: 120 }),
  ["oel-live-news-fallback-v1"],
  { revalidate: 120 }
);

function limitPublicYExcerpt(story: Awaited<ReturnType<typeof getLiveStories>>[number]) {
  const url = story.sources?.[0]?.url || "";
  if (!/^https:\/\/(?:www\.)?y\.dk\//i.test(url)) return story;

  const words = story.summary.trim().split(/\s+/);
  if (words.length <= 100) return story;

  return { ...story, summary: words.slice(0, 100).join(" ") + " …" };
}

// Share completed public feed preparation across concurrent visitors. The
// collector never uses this cache, and errors/degraded publisher feeds are not cached.
async function preparePublishedFeed(isFirstBatch: boolean) {
  // Preserve first-paint concurrency: metadata and snapshot start together.
  const firstBatchEnricher = isFirstBatch ? loadPublisherArticleEnricher() : null;
  const snapshot = await getNewsSnapshot();
  if (!snapshot) return null;
  const [readyStories, enrich, archiveCount] = await Promise.all([
    (async () => {
      const storedStories = isFirstBatch ? [] : await getRecentStoredNewsCandidates(500);
      const cleanedStories = cleanNewsStories(combineNewsCandidates(snapshot.stories, storedStories, 500));
      return deduplicateNewsStories(onlyCompletedStories(cleanedStories, await getSummaryStates(cleanedStories)));
    })(),
    firstBatchEnricher ?? loadPublisherArticleEnricher(),
    getVisibleArchiveCount()
  ]);
  const displayCandidates = isFirstBatch ? readyStories.slice(0, 20) : selectAcrossPublishers(readyStories, 500, 2);
  const visibleStories = deduplicateNewsStories(cleanNewsStories(enrich(displayCandidates))).filter(story =>
    typeof (story as {aiSummary?: string}).aiSummary === "string"
  ).sort((a, b) => {
    const at = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const bt = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    return (Number.isFinite(bt) ? bt : 0) - (Number.isFinite(at) ? at : 0);
  });
  if (!visibleStories.length) throw new Error("Snapshot has no publication-ready stories");
  return { ...snapshot, stories: visibleStories, availableStories: Math.min(500, visibleStories.length),
    totalCount: Math.max(archiveCount, visibleStories.length) };
}
type PublishedFeed = NonNullable<Awaited<ReturnType<typeof preparePublishedFeed>>>;
const publishedFeeds = new Map<boolean, { value: PublishedFeed; expires: number }>();
const publishedInFlight = new Map<boolean, Promise<PublishedFeed | null>>();
async function readPublishedFeed(firstBatch: boolean) {
  const cached = publishedFeeds.get(firstBatch);
  if (cached && Date.now() < cached.expires && Date.now() - Date.parse(cached.value.generatedAt) <= 20 * 60_000) return cached.value;
  const running = publishedInFlight.get(firstBatch);
  if (running) return running;
  const request = preparePublishedFeed(firstBatch).then(value => {
    if (value) publishedFeeds.set(firstBatch, { value, expires: Date.now() + 15_000 });
    return value;
  }).finally(() => publishedInFlight.delete(firstBatch));
  publishedInFlight.set(firstBatch, request);
  return request;
}

export async function GET(req: NextRequest) {
  try {
    const requestedLimit = Number(req.nextUrl.searchParams.get("limit"));
    const wantsFast = req.nextUrl.searchParams.get("fast") === "1";
    // The scheduled collector must still fetch publishers and build a new feed.
    // Visitors read the precomputed snapshot instead of waiting for publishers.
    const collectorMode = req.nextUrl.searchParams.get("collector");
    const isFastCollector = collectorMode === "fast";
    const isCollector = collectorMode === "scheduled" || isFastCollector;
    if (!isCollector) {
      const isFirstBatch = wantsFast && requestedLimit > 0 && requestedLimit <= 20;
      try {
        const feed = await readPublishedFeed(isFirstBatch);
        if (feed) {
          const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
            ? Math.min(Math.floor(requestedLimit), 500, feed.stories.length)
            : Math.min(500, feed.stories.length);
          return NextResponse.json({ ...feed, stories: feed.stories.slice(0, limit).map(limitPublicYExcerpt) },
            { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
        }
      } catch (error) { console.warn("Snapshot summary lookup unavailable; using publisher feed fallback", error); }
    }
    // Degraded mode: Supabase may time out even while Railway is healthy.
    // Never block the entire homepage on a failed database lookup. Use short,
    // attributed publisher excerpts, NOT fabricated AI summaries.
    if (!isCollector) {
      const live = wantsFast ? await getFastStories() : await getFallbackStories();
      const fallbackStories = deduplicateNewsStories(cleanNewsStories(live))
        .filter(story => typeof story.summary === "string" && story.summary.trim().length >= 40 && story.sources[0]?.url)
        .slice(0, wantsFast ? 5 : 120)
        .map(story => {
          const excerpt = story.summary.replace(/\s+/g, " ").trim().slice(0, 260);
          const sentenceEnd = Math.max(excerpt.lastIndexOf(". "), excerpt.lastIndexOf("! "), excerpt.lastIndexOf("? "));
          const shortText = sentenceEnd >= 60 ? excerpt.slice(0, sentenceEnd + 1) : excerpt.replace(/\\s+\\S*$/, "").trim() + "…";
          return { ...story, aiSummary: shortText, publisherExcerptFallback: true };
        });
      if (fallbackStories.length) return NextResponse.json({
        stories: fallbackStories.map(limitPublicYExcerpt), availableStories: fallbackStories.length,
        totalCount: fallbackStories.length, generatedAt: new Date().toISOString(),
        degraded: true
      }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
    }
    // Scheduled fast collection only reads fresh RSS metadata; it must never
    // trigger the 1,500-article enrichment job on the visitor-facing service.
    const liveStories = isFastCollector ? await getLiveStories({ fast: true, limit: 500, topicEnrichment: true }) : wantsFast ? await getFastStories() : await getCachedStories();
    let stories = cleanNewsStories(liveStories).sort((a, b) =>
      (b.publishedAt ? Date.parse(b.publishedAt) || 0 : 0) -
      (a.publishedAt ? Date.parse(a.publishedAt) || 0 : 0)
    );
    // Image health checks belong to scheduled ingestion, never public requests.
    // Only confirmed invalid links are removed; CDN blocks/timeouts remain unknown.
    if (isCollector && !isFastCollector) {
      try {
        const imageHealth = await auditCurrentImageLinks(stories, 24);
        stories = imageHealth.stories;
        console.info("ØL.dk image health", JSON.stringify({
          checked: imageHealth.checked, invalid: imageHealth.invalid, uncertain: imageHealth.uncertain
        }));
      } catch (error) { console.warn("ØL.dk image health failed", String(error)); }
      console.info("ØL.dk quality audit", JSON.stringify(auditNewsStories(stories)));
    }
    // Collectors keep returning their raw snapshot to the scheduled database
    // refresh. All public fallback responses are strictly ready-only.
    if (!isCollector) {
      const states = await getSummaryStates(stories);
      stories = deduplicateNewsStories(onlyCompletedStories(stories, states));
    }
    const totalCount = stories.length;
    const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
      ? Math.min(Math.floor(requestedLimit), stories.length)
      : stories.length;
    const responseStories = stories.slice(0, limit);
    return NextResponse.json(
      { stories: isCollector ? responseStories : responseStories.map(limitPublicYExcerpt), totalCount: Math.max(totalCount, stories.length), generatedAt: new Date().toISOString(), availableStories: stories.length, ...(isCollector ? { collectorSnapshot: true } : {}) },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } }
    );
  } catch (error) {
    console.error("News API failed", error);
    return NextResponse.json(
      { stories: [], error: "Nyhederne kunne ikke hentes." },
      { status: 500 }
    );
  }
}
