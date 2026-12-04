# ØL.dk – regressionskontrol

Oprettet 2026-11-29. Dette er en testplan, ikke en rapport om gennemførte tests. Baseline refererer til REQUIREMENTS.md. Eksisterende automatiske tests er omtalt i GitHub-commits (bl.a. 175fb8d3, 88e6d32a, b9e5d8c8, 3a25c950); deres aktuelle filer, CI-status og dækning skal verificeres før brug. Nye fejlrettelser skal have automatiske regressionstests, hvor muligt.

| Test-ID | Krav | Scenarie og forventning |
|---|---|---|
| T01 | UI-02 | På desktop og mobil: klik/tap hver menuknap/kategori/kilde/person, bekræft valgets visuelle tilstand og at feedet matcher; nulstil filtre, brug tilbage, genindlæs. Ingen døde knapper. Test Berlingske alene, AI/Tech alene, begge sammen, flere medier + flere emner, nulstilling af én gruppe, samt valg før fuldt feed er hentet. Test hele arkivet: Berlingske + AI/Tech, flere medier og emner, artikler efter position 500/1000, 40 ad gangen, samlet arkivtal adskilt fra viste artikler, vis hele den hentede portion, ingen efterfølgende portion uden reel scroll nær slutningen eller klik; øjeblikkelig lokal visning mens første arkivsvar er blokeret, eksakt cachegenbrug uden ekstra HTTP-kald, TTL/LRU, også tomme portionsresultater og >500 fund, stop ved filterskift, retry; status skal vise '45 fundet.' før og efter næste portion uden progressbar, procent eller antal indlæst; Vis flere-knappen findes før næste portion og forsvinder ved terminal cursor, behold fejl/retry og faktisk indlæsningsstatus, cachegenbrug uden ekstra kald på desktop og mobil (2. dec.: afløser tidligere procentkrav); tests/filter-archive-cache.test.mjs, cursor-invariants i tests/automatic-archive.test.mjs og scripts/browser-regression.cjs; tests/archive-speed.test.mjs kontrollerer ens filtercache, snapshot/offset-isolation, TTL, hukommelsesgrænse, fejl, maksimalt to samtidige arkivopslag og terminal cursor, total uændret ved samme asOf på næste side (`tests/archive-total-smoke.sql`), hurtige skift uden gamle resultater, fejl/retry, korrekt dato og archiveOnly uden AI-resumé. Applikationsindeks: `tests/archive-index.test.mjs` kontrollerer omklassificering på tværs af lagrede kategorier, OR/AND, quizfravalg, personbegrænsning, total/cursor, afbrudte og ændrede scans samt hukommelsesgrænse. Inkrementel regression i samme fil: begrænsede opslag, ny og ændret artikel, gammel ændring i auditvinduet, uændret objektgenbrug, tidligere snapshot uændret, ekskluderet artikel ændrer status, sletning/afvigelse giver fuld afstemning, periodisk fuldkontrol uden omklassificering af uændrede. Live-log: mode, read, reclassified, reused, elapsedMs ved mindst to opdateringer. Live: databaseMode=application efter komplet opbygning, classificationPending=false, snapshotpagination og restart ved udløb. SQL read-only: `tests/filtered-archive-smoke.sql` og `tests/archive-native-smoke.sql`: nøjagtig JSONB-lighed mellem v2/40 og v3/40, v1-sammensætning/200 og v3/200 ved flere filtre, dybe offsets, slutning og batchgrænse. PostgreSQL 16 CI med isoleret fixture, aldrig produktionsdata. Test roligere kombinationer i begrænset feed: `node --experimental-strip-types --test tests/combined-filter-coverage.test.mjs` (Node 22+). |
| T02 | UI-01, UI-04 | Bekræft kronologisk sortering, tid, kilde, overskrift, LÆS MERE, nyt vindue, betalingsmurindikator, kompakt layout, ingen RSS/WEB/læsetid. |
| T03 | SUMMARY-01/02 | Langt resumé: omtrent 35 ord mobil, 65 desktop, klik/keyboard udfolder; komplet og faktuelt tekstgrundlag, ingen halvt afbrudte sætninger. |
| T04 | SUMMARY-01/03 | Manglende eller fejlramt AI: ikke opfundet resumé; tydeligt markeret fallback eller skjult AI-tekst. Paywall: ingen omgåelse. |
| T05 | PHOTO-01 | Gyldigt, manglende og ødelagt foto: kamera kun ved indlæst relevant billede; længere tekst kan udfoldes uden billede. |
| T06 | DUP-01 | Samme URL, ændret overskrift, Politiken artikel-ID-varianter, to artikler fra samme kilde/minut; ingen duplikatkort, ingen utilsigtet sletning af rådata. Tilføj Berlingske-fixture: 30. nov. 12.29/12.43, næsten ens datacenter/elnet-overskrifter, forskellig URL/tid, kun ét synligt kort; 09.47 CO2-fangst beholdes. Test begge rækkefølger, 14 min og længere tidsafstande, separate hændelser og tværgående arkivportioner. Status 2. dec.: implementeret i tests/news-quality.test.mjs og tests/archive-index.test.mjs; CI 154/154 bestået i run 46801801843; #80 installeret 2. dec. 19.43 CET. Live #81 bestod direkte mod ØL.dk uden registreret GitHub Actions-kørsel: snapshot 19:44:02 UTC, 19.393 rækker kontrolleret, 862 versioner skjult; én elnetartikel og uændret CO₂-artikel på tværs af tre Berlingske-portioner. Se CHANGELOG.md. Tjek application-mode audit-headerne for hele snapshot, bevar rå cursor og person-synlighed. |
| T07 | DUP-02 | Samme hændelse i to medier (inkl. historisk Megan-case): ét kort med alternative kilder. To forskellige hændelser med lignende titel: behold begge. |
| T08 | FILTER-01 | Quizzer, præmiekonkurrencer, ishockey og sponsorartikler skjules; andre sports-/erhvervsnyheder og ord med lignende betydning beholdes. Test både frisk import og cachevisning. |
| T17 | CATEGORY-01/FILTER-01 | Alle 15 godkendte medier, kendte Berlingske-quizzer (Royal Arena, designerlamper, Brasilien), business-URL med forkert Danmark-label, titler/uddrag, AI/Tech, Aarhus, normale konkurrencehistorier, bevaret rådata. `tests/editorial-classification.test.mjs`, `tests/editorial-sql-integration.mjs`: TypeScript/SQL-paritet, korrekt filtre og total før paginering, scoped webrolle, migrationsrollback. `npm run db:editorial:audit` læser historikken read-only via godkendt migrationsforbindelse og rapporterer antal før/efter pr. medie. Produktion afventer særskilt autoriseret adgang. |
| T09 | TOPIC-01 | Anders W. nævnt direkte, relevant borgmesterreference, irrelevant navnelighed, gammel artikel, efterfølgende RSS-refresh: korrekt inklusion/eksklusion, tæller svarer til arkiv. |
| T10 | FEED-01 | Mål faktiske unikke nye artikler sidste 24 timer; rapportér hvis <200. Adskil ingest-mængde, AI-klare nyheder og synlige kort. Kontroller kildedækning og feedgrænse. |
| T11 | FEED-02, UI-03 | Nyhed ældre end 7 dage, historisk publiceringsdato, paginering, sitemap og links; tæller matcher faktisk defineret arkivpopulation. |
| T12 | SOURCE-01/02 | Kildeinventar og unikke mediefiltre, Børsen/Altinget synlige, TV2 uden UI-støj, Berlingske fallback ved 403/429, JP RSS, TechSavvy billeder. Test også fejl fra én kilde. |
| T13 | OPS-01/02 | Timeout eller begrænset database: seneste brugbare feed vises; collector og AI-forberedelse kan fortsætte uden at blokere brugerens side. Verificér faktisk Railway-miljø. |
| T14 | OPS-03 | Build/lint og eksisterende tests; ingen eksponerede tokens eller databasehemmeligheder; beskyttede endpoints afviser uautoriseret adgang. |
| T16 | OPS-04 | PostgreSQL 16 CI: `tests/migrations-integration.mjs` kontrollerer dry-run uden ledger, atomisk rollback, samtidighedslås, baseline-adoption, første installering, gentagelse uden ændring, checksumfejl og webrollens manglende ledgeradgang. Efter deployment: `npm run db:migrate:check`, API databaseMode og live cursor/total. |
| T15 | DOC-01 | Dokumentation opdateret; changelog peger på ændring og tests; eventuelle afløste krav markeres. Fejl, begrænsninger og næste konkrete skridt er dokumenteret og kommunikeret. |

## Automatiske kørsler (29. november 2026)
GitHub Actions: `.github/workflows/oel-regression.yml`. Kører på PR mod main, push til main, dagligt 05:15 UTC og manuelt. Node 22, npm ci, npm test, TypeScript-check og build. Separat browserjob med Chromium på lokal Next.js-server, mobil- og desktopviewport, faste simulerede API-svar; ingen produktionsdata, API-nøgler eller AI-kald. Browserdiagnostik gemmes ved fejl.

| ID | Automatisk dækning | Udestår |
|---|---|---|
| T01 | Browser: kategorier, medier, Anders W., kombinerede filtre (inkl. Berlingske/AI og flere medier/emner), tomt resultat, nulstilling, reload, aria-pressed og simuleret arkivsøgning, øjeblikkelig preview, efterspørgselsstyret indlæsning og cachegenbrug | Alle øvrige browsere, historik/back-knap og live; Danmark skjules på mobil <=560px efter eksisterende design |
| T02 | Browser: sortering af fixture og originalt link i nyt vindue | Betalingsmur, layout, metadata fuldt ud |
| T03 | Browser: 35/65 ord, klik og tastaturudfoldning | Redaktionel faktakvalitet og komplette sætninger |
| T04–05 | Eksisterende kvalitets- og indlæsningstests dækker dele | Fuld AI/foto-browserdækning |
| T06–07 | Eksisterende news-quality.test.mjs | Live-data og rådata |
| T08 | Ishockey i news-quality.test.mjs | Sponsoreret indhold og live |
| T09 | anders-topic.test.mjs samt browserfixture for historisk personarkiv | Database/metadata ved RSS-refresh |
| T10–12 | Browsertest af efterspørgselsstyret arkivpaginering og indlæst/total-tæller med simulerede data | Live-mængder, arkiv, kilder og databasetællere |
| T13 | Eksisterende first-news-load.test.mjs (cache og mock af API) | Reelle Railway-fejl og collector; live benchmark for første svar og cachegenbrug |
| T14 | npm ci, test, check, build | Sikkerhedsaudit/autorisation og lint separat |
| T15 | Arbejdsregel i AGENTS.md | Teknisk blokering af manglende dokumentation |

Kørselsresultater skal ses i GitHub Actions; etablering af workflow er ikke bevis på grøn kørsel. Branch protection/deploy-gate er ikke etableret af denne ændring. Testene simulerer data og beviser ikke live-funktion eller en rettelse af den åbne menufejl.

## Fast færdigmeldingsskabelon
- Ændring/PR/commit:
- Berørte krav/test-ID'er:
- Automatiske tests (kommando, udfald):
- Manuel desktop/mobil/live-kontrol (udfald):
- Deploystatus:
- Begrænsninger / udestående fejl:

Brug eksplicit **bestået**, **fejlet**, **ikke kørt** eller **ikke relevant**. Ingen bestået-markering uden evidens. Menufejlen rapporteret 29. november er åben i denne baseline; T01 prioriteres ved rettelse.

## Produktionsaudit (separat fra regression)
- T06/DOC-01: #81 Actions 46946984828, job 143697937881, 155/155, 19.379 gennemgået/860 skjult, præcis Berlingske-case bestået. Senere direkte snapshot 19.393/862. 
- `.github/workflows/oel-production-audit.yml` → `scripts/live/publisher-dedup.test.mjs`; daglig 05.35 UTC, manual workflow_dispatch (historical_case=true som standard), push/PR når workflow/script ændres. Netværksafhængig read-only kontrol uden npm install eller credentials. Daglig test af snapshot og to aktuelle arkivportioner; manuel historisk kontrol er afgrænset til 35 portioner. Log-artefakt 30 dage. Første særskilte workflowkørsel bestod (46956771178, 20.51 CET: 19.394/862, 387 Berlingske-kort, eksakt case bestået; logartefakt 15646996682); build og regression bestod; #82 merged 72ae818. Første planlagte kørsel afventes. Ved fejl/manglende kørsel kontrolleres Actions-log og kør samme script direkte fra netværksmiljø. Dokumentér målt snapshot, total, skjulte, tidspunkt og fejl; aldrig antag 0 ved manglende header.

## Live-kontrol af forenklet arkivstatus (2. december 2026)
- #83: 154/154 tests og desktop/mobil-regression bestået (46958114378); build 46958114637 success; merged a7212f8d og Railway deploy 067b15a6 SUCCESS. #84 isoleret browserkontrol af den faktiske offentlige side, run 46961698100/job 143751231796, bestået begge visninger kl. 21.18 CET: 19.461 fundet., ingen progressbar eller procent/indlæst-tekst, nyhedsoverskrift og Vis flere-knap synlige. Skærmbilleder i artefakt 15649781834. #84 må ikke merges. Ingen ændring af arkiv-API eller database. 

## 3. december – kold start uden progressbjælke
- T01/T13: #83 kontrollerede kun arkivstatus efter indlæsning. Ejer rapporterer stadig en progressbar. Koden havde en særskilt newsLoadingProgressTrack/Bar ved første indlæsning; fjern også disse. Unit-test kontrollerer fravær af markup/CSS; browserfixture blokerer første /api/news og kontrollerer både mobil og desktop før og efter frigivelse, med logo og status bevaret. CI/deploy/live afventes ved oprettelse.

- #85/#86 resultat 3. dec.: unit 154/154, browser og build bestået; Railway 2af5c6d SUCCESS. Live run 47003033163/job 143900570236: kold start og færdigt feed bestået på desktop og mobil, 0 progressbarer i alle fire kontroller, 19.499 fundet efter indlæsning. Screenshot-artefakt 15671260488. #86 må ikke merges. Fremover test både kold start og indlæst tilstand ved ændringer af loader og arkivstatus; ingen konklusion ud fra færdigt feed alene.

## 4. december – præciseret ejerkrav
- Opstart må vise den oprindelige animation; arkivet må ikke vise progressbar, procent eller indlæst-tæller under eller efter forespørgsler. Regression kontrollerer opstart og færdigt feed separat; #86 udvidet med aktive arkivforespørgsler. CI/deploy afventes.

- Brødtekst: kontrollér kun resuméets linjehøjde på mobil/desktop, ikke overskrifter eller metadata. Nyhedsoverblik: test positive roundup-titler og negative almindelige artikler via fælles klassifikation, repair og deduplikering. CI afventes.
