/** Conservative same-publisher version matching. No data deletion.
 * A long, almost identical headline can identify a quick headline edit even
 * with absent excerpts; longer intervals require corroborating editorial text.
 */
const normalize = (s: string) => s.normalize("NFKC").toLocaleLowerCase("da-DK").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const stop = new Set("artiklen nyheden teksten skriver ifølge fortæller handler siger deres denne dette bliver været være også ikke eller mens hvor hvordan efter under over som der det den til for med fra ved har om og på af en et at i er".split(" "));
const words = (s: string) => new Set(normalize(s).split(" ").filter(w => w.length >= 4 && !stop.has(w)));
const tokens = (s: string) => normalize(s).split(" ").filter(Boolean);
const overlap = (a: Set<string>, b: Set<string>) => [...a].filter(w=>b.has(w)).length;
const polarity = (s: string) => tokens(s).filter(w=>["ikke","ingen","intet","aldrig","uden","hverken","nej"].includes(w)).sort().join(" ");
const numbers = (s: string) => tokens(s).filter(w=>/\d/.test(w)).sort().join(" ");
export const PUBLISHER_VERSION_WINDOW_MS = 24 * 60 * 60_000;
export type PublisherVersion = { title: string; time: number; headline: Set<string>; ordered: string[]; polarity: string; numbers: string; texts: Set<string>[] };
export function publisherVersion(title: string, time: number, ...texts: string[]): PublisherVersion {
  return { title: normalize(title), time, headline: words(title), ordered: tokens(title), polarity: polarity(title), numbers: numbers(title), texts: texts.map(words).filter(s=>s.size>=8) };
}
export function isPublisherVersion(a: PublisherVersion, b: PublisherVersion): boolean {
  const elapsed = Math.abs(a.time-b.time);
  if (!Number.isFinite(elapsed) || elapsed>PUBLISHER_VERSION_WINDOW_MS || a.polarity!==b.polarity || a.numbers!==b.numbers) return false;
  const n=overlap(a.headline,b.headline);
  // Identical substantial headlines from the same publisher within 24 hours.
  if (a.title === b.title && a.ordered.length >= 8 && n >= 4) return true;
  if (n<4) return false;
  const containment=n/Math.min(a.headline.size,b.headline.size);
  const jaccard=n/(a.headline.size+b.headline.size-n);
  const [short,long]=a.ordered.length<=b.ordered.length?[a.ordered,b.ordered]:[b.ordered,a.ordered];
  let i=0;
  for (const word of long) if (word===short[i]) i++;
  // Only an insertion/deletion, not a substitution of a fact or subject.
  if(elapsed<=60*60_000 && short.length>=8 && long.length-short.length<=1 && i===short.length && containment===1 && jaccard>=0.75) return true;
  if(containment<0.8 || jaccard<0.6) return false;
  return a.texts.some(x=>b.texts.some(y=>{
    const shared=overlap(x,y);
    return shared>=7 && shared/Math.min(x.size,y.size)>=0.65 && shared/(x.size+y.size-shared)>=0.38;
  }));
}

/** Audit the complete chronological snapshot without extra DB calls.
 * Scope by publisher and visibility/category so a hidden version always has
 * a newer representative available under the same archive filters.
 */
type AuditRow={id:string|number;title:string;media:string;category?:string;published_at?:string|null;teaser?:string;anders_only?:boolean;person_match?:boolean};
export function auditPublisherVersions(rows: readonly AuditRow[]) {
  const buckets=new Map<string,PublisherVersion[]>();
  const hidden=new Set<string>();
  const recurring=new Set<string>();
  for (const row of rows) {
    const time=Date.parse(row.published_at||"");
    if(!Number.isFinite(time))continue;
    const key=JSON.stringify([row.media,row.category||"Danmark",!!row.anders_only,!!row.person_match]);
    const headline=normalize(row.title);
    // Numbered rolling live coverage: retain newest representative per filter.
    if(row.media==='Berlingske' && /(?:følg (?:med|udviklingen) her|få seneste nyt her)$/.test(headline)) {
      const recurringKey=JSON.stringify([key,headline.replace(/følg udviklingen her$/, 'følg med her')]);
      if(recurring.has(recurringKey)){hidden.add(String(row.id));continue;}
      recurring.add(recurringKey);
    }
    const prior=(buckets.get(key)||[]).filter(v=>Math.abs(v.time-time)<=PUBLISHER_VERSION_WINDOW_MS);
    const candidate=publisherVersion(row.title,time,row.teaser||"");
    if(prior.some(v=>isPublisherVersion(candidate,v))) hidden.add(String(row.id));
    else prior.push(candidate);
    buckets.set(key,prior);
  }
  return hidden;
}
