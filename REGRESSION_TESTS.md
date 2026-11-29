# ØL.dk – regressionskontrol

Oprettet 2026-11-29. Dette er en testplan, ikke en rapport om gennemførte tests. Baseline refererer til REQUIREMENTS.md. Eksisterende automatiske tests er omtalt i GitHub-commits (bl.a. 175fb8d3, 88e6d32a, b9e5d8c8, 3a25c950); deres aktuelle filer, CI-status og dækning skal verificeres før brug. Nye fejlrettelser skal have automatiske regressionstests, hvor muligt.

| Test-ID | Krav | Scenarie og forventning |
|---|---|---|
| T01 | UI-02 | På desktop og mobil: klik/tap hver menuknap/kategori/kilde/person, bekræft valgets visuelle tilstand og at feedet matcher; nulstil filtre, brug tilbage, genindlæs. Ingen døde knapper. Test Berlingske alene, AI/Tech alene, begge sammen, flere medier + flere emner, nulstilling af én gruppe, samt valg før fuldt feed er hentet. Test hele arkivet: Berlingske + AI/Tech, flere medier og emner, artikler efter position 500/1000, 40 ad gangen, samlet arkivtal adskilt fra viste artikler, vis hele den hentede portion, alle portioner automatisk uden scroll/klik, herunder tomme sider efter kvalitetskontrol og mere end 500 fund; afbryd ved filterskift og genoptag ved fejl (`node --experimental-strip-types --test tests/automatic-archive.test.mjs`), total uændret ved samme asOf på næste side (`tests/archive-total-smoke.sql`), hurtige skift uden gamle resultater, fejl/retry, korrekt dato og archiveOnly uden AI-resumé. SQL read-only: `tests/filtered-archive-smoke.sql`. Test roligere kombinationer i begrænset feed: `node --experimental-strip-types --test tests/combined-filter-coverage.test.mjs` (Node 22+). |
| T02 | UI-01, UI-04 | Bekræft kronologisk sortering, tid, kilde, overskrift, LÆS MERE, nyt vindue, betalingsmurindikator, kompakt layout, ingen RSS/WEB/læsetid. |
| T03 | SUMMARY-01/02 | Langt resumé: omtrent 35 ord mobil, 65 desktop, klik/keyboard udfolder; komplet og faktuelt tekstgrundlag, ingen halvt afbrudte sætninger. |
| T04 | SUMMARY-01/03 | Manglende eller fejlramt AI: ikke opfundet resumé; tydeligt markeret fallback eller skjult AI-tekst. Paywall: ingen omgåelse. |
| T05 | PHOTO-01 | Gyldigt, manglende og ødelagt foto: kamera kun ved indlæst relevant billede; længere tekst kan udfoldes uden billede. |
| T06 | DUP-01 | Samme URL, ændret overskrift, Politiken artikel-ID-varianter, to artikler fra samme kilde/minut; ingen duplikatkort, ingen utilsigtet sletning af rådata. |
| T07 | DUP-02 | Samme hændelse i to medier (inkl. historisk Megan-case): ét kort med alternative kilder. To forskellige hændelser med lignende titel: behold begge. |
| T08 | FILTER-01 | Ishockey og sponsorartikler skjules; andre sports-/erhvervsnyheder og ord med lignende betydning beholdes. Test både frisk import og cachevisning. |
| T09 | TOPIC-01 | Anders W. nævnt direkte, relevant borgmesterreference, irrelevant navnelighed, gammel artikel, efterfølgende RSS-refresh: korrekt inklusion/eksklusion, tæller svarer til arkiv. |
| T10 | FEED-01 | Mål faktiske unikke nye artikler sidste 24 timer; rapportér hvis <200. Adskil ingest-mængde, AI-klare nyheder og synlige kort. Kontroller kildedækning og feedgrænse. |
| T11 | FEED-02, UI-03 | Nyhed ældre end 7 dage, historisk publiceringsdato, paginering, sitemap og links; tæller matcher faktisk defineret arkivpopulation. |
| T12 | SOURCE-01/02 | Kildeinventar og unikke mediefiltre, Børsen/Altinget synlige, TV2 uden UI-støj, Berlingske fallback ved 403/429, JP RSS, TechSavvy billeder. Test også fejl fra én kilde. |
| T13 | OPS-01/02 | Timeout eller begrænset database: seneste brugbare feed vises; collector og AI-forberedelse kan fortsætte uden at blokere brugerens side. Verificér faktisk Railway-miljø. |
| T14 | OPS-03 | Build/lint og eksisterende tests; ingen eksponerede tokens eller databasehemmeligheder; beskyttede endpoints afviser uautoriseret adgang. |
| T15 | DOC-01 | Dokumentation opdateret; changelog peger på ændring og tests; eventuelle afløste krav markeres. |

## Fast færdigmeldingsskabelon
- Ændring/PR/commit:
- Berørte krav/test-ID'er:
- Automatiske tests (kommando, udfald):
- Manuel desktop/mobil/live-kontrol (udfald):
- Deploystatus:
- Begrænsninger / udestående fejl:

Brug eksplicit **bestået**, **fejlet**, **ikke kørt** eller **ikke relevant**. Ingen bestået-markering uden evidens. Menufejlen rapporteret 29. november er åben i denne baseline; T01 prioriteres ved rettelse.
