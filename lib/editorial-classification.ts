import type { Story } from "./stories";

type Category = Story["category"];
// Deliberately narrow, deterministic editorial rules. Keep SQL v4 in parity.
const boundary = (terms: string) => new RegExp("(^|[^\\p{L}\\p{N}_])(?:" + terms + ")([^\\p{L}\\p{N}_]|$)", "iu");
const tech = boundary("AI|kunstig intelligens|ChatGPT|OpenAI|generativ AI|sprogmodeller?|machine learning|cybersikkerhed|computerchips?|halvledere|datacentre|kvantecomputer[\\p{L}]*");
const business = boundary("erhverv[\\p{L}]*|virksomhed[\\p{L}]*|regnskab[\\p{L}]*|konkurs[\\p{L}]*|aktie[\\p{L}]*|børs[\\p{L}]*|investering[\\p{L}]*|investor[\\p{L}]*|omsætning[\\p{L}]*|opkøb[\\p{L}]*|fusion[\\p{L}]*|eksport[\\p{L}]*|bank[\\p{L}]*|rente[\\p{L}]*|centralbank[\\p{L}]*|finansmarked[\\p{L}]*|erhvervsliv[\\p{L}]*|bundlinje[\\p{L}]*|årsresultat[\\p{L}]*");
const local = boundary("Aarhus|Århus|aarhusiansk[\\p{L}]*|århusiansk[\\p{L}]*");
const quizTitle = /^\s*(?:er du rigtig klog|(?:dagens |ugens |den store )?quiz(?:zen)?|test din viden|prøv vores quiz|hvor meget ved du om|hvad ved du om|deltag i (?:vores |dagens |ugens )?konkurrence|vind en præmie)(?:[\s:!?.–-]|$)/iu;
const promotion = /(?:deltag|vær med|svar på spørgsmål|besvar spørgsmål)[\s\S]{0,160}(?:lodtrækning|vinde en præmie|vind en præmie|gavekort)/iu;
const quizUrl = /\/(?:quiz|quizzer|konkurrencer|praemiekonkurrence|præmiekonkurrence)(?:\/|$)/iu;
const sponsorTitle = /^\s*(?:annonce|advertorial|sponsoreret indhold|annoncørbetalt)(?:[\s:–-]|$)/iu;
const sponsorUrl = /\/(?:advertorial|sponsoreret|annoncoerbetalt)(?:\/|$)/iu;
// Exclude explicit roundup formats, not ordinary reporting about news overviews.
const roundupTitle = /^\s*(?:(?:dagens|ugens|morgendagens|morgenens|aftenens|dit|dette er dagens|her er dagens)\s+)?(?:nyhedsoverblik(?:ket)?|nyhedsoversigt(?:en)?|morgenoverblik(?:ket)?|aftenoverblik(?:ket)?|morgenbriefing(?:en)?|aftenbriefing(?:en)?|(?:dagens|ugens)\s+(?:vigtigste\s+)?nyheder)(?:\s*$|\s*[:–—-]|\s+\d|\s*[.!?]\s*$)/iu;
function pathname(url: string) {
  try { return new URL(url).pathname; } catch { return ""; }
}
export function isNonEditorial(title: string, summary = "", url = ""): boolean {
  const path = pathname(url);
  return /(?:^|[:–—]\s*)her (?:er|får du) (?:mandagens|tirsdagens|onsdagens|torsdagens|fredagens|lørdagens|søndagens|dagens|ugens) nyhedsoverblik(?:ket)?[.!]?\s*$/iu.test(title) || /(?:^|[.!?:–—]\s*)test din viden(?:\s|$)|^kan du svare rigtigt på alle\?/iu.test(title) || roundupTitle.test(title) || quizTitle.test(title) || quizUrl.test(path) || promotion.test(title) ||
    (boundary("quiz|quizzen|konkurrence|konkurrencen|præmiekonkurrence").test(title) && promotion.test(summary)) ||
    sponsorTitle.test(title) || sponsorTitle.test(summary) || sponsorUrl.test(path);
}
export function editorialCategory(title: string, summary = "", url = "", fallback?: string): Category {
  const path = pathname(url);
  if (/\/(?:ai|tech|teknologi|it|digital|digitalisering|cybersikkerhed)(?:\/|$)/i.test(path) || tech.test(title)) return "AI/Tech";
  if (/\/(?:business|erhverv|virksomheder|oekonomi|okonomi|økonomi|penge|finans|investor|aktier|investering)(?:\/|$)/i.test(path) || business.test(title)) return "Erhverv";
  if (/\/(?:aarhus|århus)(?:\/|$)/iu.test(path) || local.test(title)) return "Aarhus";
  if (fallback === "AI/Tech" || fallback === "Erhverv" || fallback === "Aarhus") return fallback;
  if (tech.test(summary)) return "AI/Tech";
  if (business.test(summary)) return "Erhverv";
  return "Danmark";
}
export function classifyEditorialStory<T extends Story>(story: T): T | null {
  const url = story.sources?.[0]?.url || "";
  if (isNonEditorial(story.title, story.summary, url) || isNonEditorial(story.title, story.aiSummary, url)) return null;
  const category = editorialCategory(story.title, story.summary, url, story.category);
  return category === story.category ? story : { ...story, category };
}
