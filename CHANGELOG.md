# ØL.dk – ændringshistorik

Dette dokument er den centrale, menneskeligt læsbare historik. GitHubs fulde commit-historik er den tekniske kilde. Rekonstruktion foretaget 2026-11-29 fra tilgængelige tidligere samtaler og 100 nyere commits (10.–26. november). Commitbeskrivelser dokumenterer kodeændringer, ikke nødvendigvis live-deploy eller bestået test. Ældre/manglende historik efterregistreres med evidens; ingen falske datoer eller testresultater.

## 2026-12-04 – afgræns progressbar til opstart
- Ejer præciserer at kun arkivets progressbar skal fjernes; progressbar under første sideindlæsning må gerne være der. Genindfør den oprindelige opstartsanimation fra før #85, behold #83, og skeln mellem faser i tests. #86 udvidet til aktive arkivforespørgsler. CI, deployment og live-verifikation endnu ikke gennemført ved denne ændring.

- Yderligere ejerkrav: en lille reduktion af linjeafstand i brødtekst alene (mobil 1,50→1,45, desktop 1,30→1,27), samt frasortering af egentlige nyhedsoverblik. Fælles TypeScript-filter, positiv/negativ regression; ingen sletning eller DB-migration. Rå arkivtotal kan fortsat inkludere frasorterede rækker. Ikke live-verificeret ved oprettelse.

## 2026-12-03 – fjern også første indlæsnings progressbjælke
- Ejer rapporterer fortsat progressbar efter #83. Tidligere live-test undersøgte kun arkivstatus efter indlæsning. Koden bevarer separat animeret bjælke i news-loader.tsx og globals.css, en sandsynlig forklaring (ejerens konkrete visning ikke modtaget). Fjern markup, CSS og keyframes for startbjælken. Bevar logo, halo, indlæsningsbesked, cache, netværkslogik og faktatjek-score. Nye testassertions for kold start (bloker første API-respons) og færdigt feed på mobil/desktop. CI 47002649282: 154/154 unit-tests, 0 fejl; desktop/mobil regression inklusive blokeret første nyhedsforespørgsel bestået, PostgreSQL og build 47002649373 bestået. Merged #85 som 2af5c6d; Railway d1ca2c7f-1648-4c52-bef7-b753b851af66 SUCCESS 3. dec. kl. 01.24.45 CET. #86 isoleret live-browserkontrol 47003033163/job 143900570236 kl. 01.25 CET: 4/4 kontroller bestået (kold start og færdigt feed på desktop/mobil); 0 progressbarer i hver fase, logo synligt under første indlæsning, 19.499 fundet og synlige nyheder/Vis flere-knap efter indlæsning. Reelle netværksforespørgsler forsinket men ikke erstattet. Screenshot-artefakt 15671260488. #86 må ikke merges.
- Næste skridt: mål oplevet første indlæsning på mobil og desktop før ændring af feedstrategi; bevar alle eksisterende funktioner.
- Forbedringsanalyse (forslag, ikke ændrede ejerkrav): mål første overskrift og API-kald før yderligere optimering; fuld feed-hentning efter 1 sekund samt Anders W./statistik/presence i baggrunden kan konkurrere med arkivet; overvej deduplikerede metadataopslag, synlighedsbaseret polling, forsigtig optimering af store feeds. Mobil skjuler Danmark under 560 px; kompakt filtermenu kan genåbne det uden ekstra rod. Bevar flervalg, kilde- og emnefiltre, AI-resuméer, faktatjek, betalingsmur og arkivadgang.

## 2026-12-02 – fjern arkivets progressbar
- UI-02/T01: ejer ønsker at fjerne den vedvarende progressbar. Den viser rå rækker hentet til klienten, ikke søgeindeksets opbygning, og står ofte lavt ved efterspørgselsstyret paginering. Fjern procent, grafisk bar og indlæst/total-tekst. Bevar 'X fundet.', søge-/indlæsningsstatus når relevant, fejl, nulstilling og Vis flere-knappen. Ingen ændring af arkiv-API, database, cursor, cache, filtre eller deduplikering. Indledende logo-loading uændret.
- #83: CI 46958114378: 154/154 bestået, 0 fejl; desktop/mobil, PostgreSQL og build 46958114637 bestået. Build loggede Next.js-advarsel om dynamisk API under statisk rendering, men bestod. Merged a7212f8d, Railway deploy 067b15a6-8171-47d0-a5a2-7be8275a8db0 SUCCESS kl. 21.17 CET, web online uden fejl.
- #84 isoleret live-browserkontrol (må ikke merges), Actions 46961698100/job 143751231796: PASS desktop (1440×900) kl. 21.18.19 og mobil (390×844) kl. 21.18.20 CET mod https://øl.dk. Begge: 19.461 fundet., 0 progressbars, ingen procent/indlæst-tekst, synlig overskrift og Vis flere-knap. Screenshot-artefakt 15649781834. Ingen produktionsdata ændret.
- Næste skridt: kontrollér den daglige produktionsaudit #82 og fortsæt med næste ejerprioritet. Denne UI-ændring er verificeret færdig.

## 2026-12-02 – #81 CI verificeret; permanent produktionsprocedure
- GitHub Actions 46946984828, job 143697937881, 19:04:54 UTC: 155/155 tests bestået, 0 fejl; live snapshot 19:01:25 UTC, 19.379 rækker gennemgået, 860 samme-medie-versioner skjult, 19.374 rå offentlige fund; 386 Berlingske-kort over 3 portioner, præcis én elnetartikel (12.43 CET) og CO2-artikel (09.47 CET). Svartider 477/353/330/322 ms. Build 46946984864 også success. Senere direkte måling er registreret nedenfor (19.393/862). Den tidligere manglende workflow-liste var midlertidig; præcis årsag til forsinkelse kan ikke dokumenteres. Ingen fejl i #80 påvist.
- DOC-01/T06/T15: separer live-testen fra npm test. Ny særskilt workflow med daglig schedule 05.35 UTC, workflow_dispatch og automatisk kørsel ved ændringer af selve audit-script/workflow. Daglig kontrol af komplet audit-header og to Berlingske-portioner; manuel historisk test bruger den gennemførte #81-test med afgrænset søgning (35 portioner). Ingen hemmeligheder/skrivninger. Artefaktlog gemmes 30 dage. Forudsætter at GitHub Actions er aktiveret; cron er ikke garanteret præcist på minuttet. Ingen produktionskode ændret.
- PR #82: særskilt workflow 46956771178, job 143733152406, 20.51 CET: PASS. Snapshot 19:47:34.907 UTC, 19.394 rækker gennemgået, 862 versioner skjult, 19.389 rå offentlige fund; 387 Berlingske-kort over 3 portioner, præcis én elnetartikel og uændret CO2-artikel. Svartider 385/321/272/258 ms. Artefakt 15646996682. Build 46956770644 og regression 46956770561 bestået. Merged #82 som 72ae818, så workflow er på main; første planlagte kørsel endnu ikke verificeret. Ved historisk vækst ud over den afgrænsede scanning: rapportér ufuldstændig kontrol, justér metoden; aldrig stiltiende pass.

## 2026-12-02 – #81 består direkte på ØL.dk
- DUP-01/T06: Den isolerede read-only test fra #81 (320ca9b) bestod mod det offentlige ØL.dk-domæne; GitHub Actions registrerede fortsat ingen kørsel for #81, og grenen er ikke flettet. Aktiv Railway-webdeploy f05661b4-9683-4566-8bcd-b296878b62b0 (96dcd93) indeholder #80 og var SUCCESS. Ingen produktionsdata eller appkode ændret ved denne kontrol.
- Komplet application-snapshot 19:44:02 UTC (state=ready): 19.393 arkivrækker undersøgt, 862 samme-medie-versioner skjult, 19.388 rå offentlige fund før filteret. Tallene er øjebliksbilleder og skjulte versioner under filterets regler, ikke slettede rækker eller alle tænkelige semantiske dubletter.
- Berlingske: 387 viste historier over tre arkivportioner uden gentagne ID'er, dækkende 30. november. Én elnetartikel (12.43 CET); separat CO₂-artikel (09.47 CET) stadig synlig. Efterfølgende arkivportioner tog 281 og 329 ms fra testmiljøet; første ufiltrerede og første Berlingske-kald tog henholdsvis 4.047 og 2.806 ms. Berlingske + Erhverv: 693 rå fund, application-mode aktiv.
- SOURCE-01/02/T12: Jyllands-Posten gav nul både som almindeligt mediefilter og sammen med Anders W. Koden omfatter bevidst kun JP-kronikker og debatindlæg om Winnerskjold (49a3c48, ef43dad), ikke almindelige JP-nyheder. Det forklarer den manglende brede dækning; nul i personfilteret fastslår ikke, om RSS-indlæsningen fungerer. Direkte kontrol af kildens RSS blev blokeret af testmiljøet, ikke en bekræftet udgiverfejl.
- Railways historiske fejl under oeldk-archive-migration stammer fra en isoleret Node-livekontrol af indeksopdatering, ikke en bekræftet fejl i webserveren eller en aktiv SQL-migrering. Web og Postgres var online, og seneste databasekopi var lykkedes. Ingen ændring af tjenester eller rettigheder.
- Næste skridt: afklar om JP skal være en almindelig nyhedskilde eller kun dække Anders W.; hold den nuværende synlighedsregel indtil da. Gentag den read-only kontrol ved fremtidige ændringer af dubletfilteret.

## 2026-12-02 – #80 installeret, #81 live-kontrol blokeret
- DUP-01/T06: CI 46801801843, job 143189837283: 154/154 bestået, 0 fejl; konkret Berlingske-fixture og arkivportioner bestået. Build 46801801795 bestået. PR #80 merged c848b2c7, Railway 61d40cb4-74a0-441b-9815-30b3ee3abda5 SUCCESS 19.43 CET. Ingen rådata slettet.
- Isoleret produktionskontrol #81: head 80aadc25, a8f63d03 (kræver eksplicitte audit-headere, normaliserer CO₂, afgrænser dato, justerer timeout), 320ca9b4 (CI-retry). GitHub returnerer ingen workflows for disse commits. Offentlig webforside kan hentes, men API kunne ikke hentes; container DNS-fejl. Antal gennemgåede/skjulte versioner og konkret live Berlingske-resultat er ukendte. Ikke bevis på en fejl i produktionsfilteret. #81 må ikke merges.
- Næste skridt: udløs regression-workflow manuelt på #81-testbranchen, eller reparér PR-triggeren; kontrollér fulde testlogs, audit-headere, eksakt Berlingske-case og svartid. Undlad at opfinde tællere eller erklære live-test bestået. Dokumentationscommit ændrer ikke applikationskode.

## 2026-12-02 – permanent samme-medie versionstest og arkivaudit
- DUP-01/T06: Ny konservativ 24-timers sammenligning for næsten identiske overskrifter med stærk tekstlig støtte; inden for 60 min accepteres lang ordret overskrift med højst én indsættelse/fjernelse. Beskyt ændret negation og tal. Eksisterende 10-minutters og samme-minut/URL-regler bevares. Nyeste kvalificerede version prioriteres i kronologisk arkiv; ingen rådata slettes.
- Audit af alle rækker i hvert komplet applikationssnapshot, uden yderligere DB-opslag. Kun skjul version, hvis en nyere repræsentant findes i samme medie, kategori og person-synlighed. Rå total/cursor bevares. Nye offentlige header-tællere for gennemgåede/skjulte versioner i application-mode. Historiske råuddrag kan være korte; ikke en garanti for alle semantiske dubletter. Kold/legacy fallback har ikke global audit, men fælles filter og klientens tværsidesammenligning virker fortsat.
- Regression for Berlingske 14 min, begge rækkefølger, manglende uddrag, længere interval, modsat påstand, CO2-fangst og arkivportioner. CI, deploy, audit-tal og live-verifikation afventes. Ingen sletninger eller migrationsrettigheder.
- Næste skridt: grøn CI, merge, Railway-deploy og live-test af tællere, Berlingske og hastighed; registrér faktiske resultater.

## 2026-12-02 – arbejdsregel og åben Berlingske-dublet
- DOC-01/T15: ejer ønsker altid et konkret næste skridt og fælles dokumentation af alle ændringer. Registreret i AGENTS.md og REQUIREMENTS.md.
- DUP-01/T06: ejerens skærmbillede viser to Berlingske-versioner 30. november kl. 12.29 og 12.43 om nye datacentres manglende adgang til elnettet; en separat artikel kl. 09.47 om CO2-fangst skal bevares. I lib/news-quality.ts på 4616cee er fuzzy samme-medie-sammenligning begrænset til 10 min; 14 min overskrider grænsen. Dette er en konkret kodebegrænsning, ikke en verificeret live-reproduktion af de præcise lagrede rækker.
- Næste skridt: styrk samme-medie-match (foreslået op til 24 timer med stærk overskrifts-/indholdslighed), behold bedste version, kontrollér deduplikering på tværs af arkivportioner og gennemgå historikken read-only. Tilføj fixture for det konkrete par og negativ kontrol for CO2-fangst. Bevar rådata. Rettelse ikke implementeret eller testet endnu.
- #77/#78 live ifølge Railway; #79 er isoleret live-test, må ikke merges. GitHub Actions 46722889175, job 142912815538, 1. december: 153/153 bestået, fuld læsning 20.070 rækker, inkrementel 2.360 læst/1.708 genbrugt/4 genklassificeret, 14 inkrementelle og 0 fulde mediepartitioner, ingen fallback, automatisk refresh efter 4 min uden testtrafik. Arkiv 18.901 fund; hele arkivsvaret 208 ms, Jyllands-Posten 0 fund. Dubletcasen var ikke dækket. Tidligere migrationsservice har fortsat fejlmelding. Ingen nye produktionsændringer udført i denne dokumentationsopgave.

## 2026-11-30 – inkrementelt applikationsindeks
- UI-02/T01/T13: PR #72/0253ea01 live (Railway f03938c3); 18.163 indekserede rækker, 17.077.265 kompakte JSON-bytes, 209.392 ms første opbygning. Offentlig API application mode: Berlingske+Erhverv 653 fund mod legacy 13, emnesvar 117–137 ms, side 2 uden ID-overlap, udløbet snapshot 409. Redaktionel relevans ikke manuelt valideret.
- Erstat hyppig fuld gennemlæsning med inkrementel opdatering: SHA-256 af relevante rå felter inkl. kategori, titel, teaser, kilde, dato og personmarkører. Behold fingeraftryk også for ekskluderede rækker. Genbrug uændrede klassificerede objekter, klassificér kun nye/ændrede. Nyeste 160 rækker (maks. 800 for at finde verificeret overlap), roterende historisk 400-rækkers kontrol og separat fuld personstream. Kontroller total, lookahead, duplikater og head-fingeraftryk; strukturel afvigelse giver fuld afstemning. Periodisk fuld afstemning efter 6 timer ved efterspørgsel; genbrug også her uændrede fingeraftryk.
- Behold sidste komplette snapshot under refresh, max 15 min siden gennemført kontrol. Refresh efter 3 min ved ny emnesøgning, også cachehit; samme cursor-snapshot som før. Ingen DDL/privilegier/produktionsdataændring. Legacy-RPC har ingen ændringslog: historiske ændringer uden for det læste udsnit er ikke straks synlige. Kold start kræver fortsat fuld opbygning; proceslokalt og afgrænset hukommelse.
- Ny regression i tests/archive-index.test.mjs; log statistik read/reclassified/reused og mode. CI og live-test af inkrementel opdatering udestår ved dokumentation.

## 2026-11-30 – arkivindeks uden migrationsrettigheder
- UI-02/CATEGORY-01/T01/T13: alternativ til v3/v4, som ikke er aktive live. Bruger kun eksisterende v1/v2 læse-RPC'er i webrollen; ingen DDL, nye roller, credentials, grants eller produktionsdataændringer. Ét delt indeks pr. webproces, opbygget ved behov i baggrunden; gamle filtre virker som hidtil, markeret classificationPending under kold opbygning. Kun fuldt scannede og validerede snapshots publiceres. Behold separat personstream med anders_only-regel.
- Kategorisér fra original titel/teaser/URL med eksisterende TS-regler før total og emnefiltre. Fjern ikke-redaktionelt indhold; øvrig kvalitetskontrol og resuméopslag som før. Brug applikationsmode for komplette indekser ved emneforespørgsler, pin asOf/snapshotMode ved pagination; restart ved 409 frem for at blande cursorer.
- Maks. to indekssnapshots, 32 MiB kompakte JSON-bytes/40.000 rækker pr. indeks, 6 min byggefrist, 3 min friskhedsperiode efter opbygning, 2 min fejlbackoff; én bygning pr. proces med eksisterende global læsebegrænsning. Snapshot er proceslokalt, kan være flere minutter bag nyhederne; eksisterende livepreview bevares. Ikke et transaktionelt database-snapshot; count/head/ID-kontrol opdager typiske ændringer. Fallback hvis størrelsesgrænse nås. Ingen fjernelse af den underliggende fulde arkivadgang.
- Ny regression: tests/archive-index.test.mjs. Build/CI og live opbygning, hastighed og korrekthed udestår ved dokumentation.

## 2026-11-30 – kategorisering og redaktionelle eksklusioner
- CATEGORY-01/FILTER-01/T08/T17: ejer viste Berlingske+Erhverv (12 fund) med quizzer. RSS-standardkategori var ikke dækkende for blandede feeds; klassificér nu efter artikelens sektion, titel og uddrag, med eksisterende kategori som fallback. Samme regler for alle medier; ekskludér quizzer og præmiekonkurrencer, ikke ordinære historier om konkurrence.
- TypeScript-regler i indsamling, gemte kandidater, oprydning og arkiv-API. Ny versionsstyret SQL v4 beregner effektiv kategori og eksklusion for alle arkivrækker før filtre, optælling og paginering; ingen rådata slettes eller overskrives. Legacy fallback markerer kategorisering som afventende ved emnefiltre.
- Read-only audit af historiske kategorier pr. medie, 24 fixturecases i TypeScript og SQL, scoped webrolle og CI. Produktion kræver særskilt autoriseret OEL_MIGRATION_DATABASE_URL; ikke konfigureret ved ændringen. CI-resultater og live verifikation afventes.

## 2026-11-30 – øjeblikkelige filtre og arkiv efter behov
- UI-02/T01/T11/T13: ejer oplever at hvert medievalg gennemlæser hele databasen; tidligere krav om automatisk fuld indlæsning uden scroll afløses af efterspørgselsstyret indlæsning. Bevar hele arkivet, OR/AND-filtre, tæller, fremdrift, kvalitets- og dubletkontrol og historiske links.
- Vis straks lokalt match ved cachemiss; genbrug eksakt filterresultat i browser (120 s TTL, maks. 12 filtre/2.400 cachede kort; ingen persistent lagring). Første portion hentes i baggrunden; senere portioner ved fremadscroll nær slutningen eller Vis flere. Bevar snapshot og cursor, afbryd gamle opslag, retry, coalesce dobbelt trigger. Ingen database-/schemaændring.
- Ejer præciserer statusformat: X fundet. [indikator] Y%. Z af X indlæst. Vis rå arkivtal, ikke antal synlige kort.
- Nye cache-/cursor-tests og desktop/mobilbrowserregression for forsinket første arkivsvar, ingen automatisk dræning, paginering og cachegenbrug. CI og live afventes.

## 2026-11-29 – permanent migrationsproces
- OPS-04/T16: eksplicit migrationskommando, SQL-manifest med SHA-256 og privat ledger, transaktion og advisory lock, read-only status. Adopter eksisterende v1/v2 uden definitionserstatning ved verificerede rettigheder; installer manglende v3. Adopterede definitioner er ikke verificeret identiske med Git.
- Railway-runbook beskriver særskilt godkendt migrationsadgang og pre-deploy på autoriseret service; ingen produktionskonfiguration, worker eller data ændret. CI bruger lokal PostgreSQL fixture og ingen produktionsadgang.
- PR #67/1b34225 er live (Railway a5b77aca), SQL og øvrige CI bestået. Offentlig API returnerede legacy: 137 fund Berlingske+AI, 40+87 artikler, dybt offset 1000 til 1200. V3 er endnu ikke aktiv. PR #66 fulde browsertest nåede 18.094/18.094 fund, 14.109 kort, 179,8 sekunder, ingen JS-fejl eller scroll. Nye migrationstests afventes.

## 2026-11-29 – native PostgreSQL-arkivportioner
- PR #66/24fd847, Railway c6afe3c2: cache live-test Berlingske + AI/Tech, 645 ms MISS → 128 ms HIT og 779 ms MISS → 127 ms HIT. Hele arkivet havde senest verificeret 11.840/18.094 rå fund ved 120,9 sekunder; ingen fuld slutmåling på dette tidspunkt.
- UI-02/OPS-02/T01/T13: v3 read-only RPC bruger én SQL-forespørgsel for op til 200 fund + lookahead, samme filtre og sortering som v2. Kun ID og dato i den materialiserede filtermængde; de fulde artikeldata hentes først for den aktuelle portion. Intet rådataindhold ændres. v1/v2 fallback og 60 sekunders pause ved manglende v3. API databaseMode viser native/legacy.
- Normal worker-installationssti registreret, men Railways direkte databaseværktøjer er ikke aktiveret på kontoen. Produktionens v3-installation og indeksstatus er derfor ikke verificeret. Ingen indeksændring foretaget.
- Ny PostgreSQL 16 CI-test sammenligner eksakt JSONB-resultat mod v1/v2 i isoleret fixture; SQL-regression, build og browser-CI afventes. Live-benchmark på native mode udestår.

## 2026-11-29 – hurtigere arkivsøgning
- Tidligere live-test af hele arkivet nåede 15.840 af 18.085 rå fund før testens 240 sekunders timeout; fuld gennemførsel ikke verificeret. Progressversion PR #65/3817783, Railway 52a05f2b: kombineret Berlingske + AI/Tech nåede 137/137 (127 kort) på både mobil og desktop uden JS- eller HTTP-fejl.
- UI-02/OPS-02/T01/T13: del offentlig arkivrespons i proceslokal LRU-cache (32 MiB responsbytes, 256 entries, 120 s TTL, højst 16 unikke samtidige cachemisses). Normaliserede filtre, snapshot, offset og batch adskiller søgeresultater. Snapshot for nye søgninger afrundes til 15 sekunder; genbrug giver højst 15 sekunders ekstra publikationsdato-lag, cache kan afspejle seneste læsning i op til TTL. Ingen brugerdata. Identiske samtidige opslag deler producer; degraderede resuméer og manglende total caches ikke.
- Læs efterfølgende eksisterende databaseportioner to ad gangen med globalt maks. to arkiv-RPC'er; bevar rækkefølge og stop ved første terminale portion. Genbrug Intl datoformattere frem for at oprette dem for hver artikel. Ingen schema-/databaseændring. 40 første fund og 200 efterfølgende som hidtil. Behold no-store i browser og mål HIT/MISS i responsheader.
- Regression: tests/archive-speed.test.mjs. CI, ny live-performance og cache-hit endnu ikke verificeret ved dokumentation. Processcache deles ikke på tværs af instanser og forsvinder ved restart.

## 2026-11-29 – kompakt fremdrift ved arkivsøgning
- UI-02/T01: lille statuslinje med procent og gennemgåede fund af den valgte søgnings total; beregnet fra serverens cursor, ikke antallet af deduplikerede kort. Ukendt total vises uden procent, fejl stopper fremdrift, terminal cursor giver 100 %. Ingen ny databaseforespørgsel.
- Desktop/mobil-regression kontrollerer 40/45 (88 %) og 45/45 (100 %) uden scroll. CI og live endnu ikke verificeret ved dokumentation.

## 2026-11-29 – automatisk samlet arkivfeed (PR 63 efterfulgt af ny branch)
- Ejer ønsker hele søgeresultatet automatisk uden scroll eller klik. Første 40 rå fund vises hurtigt; efterfølgende batches på op til 200, samme asOf, indtil nextOffset er null. Filterskift afbryder hentning; dubletkontrol og lazy rendering bevares.
- Eksisterende v1/v2 database-RPC genbruges. Ny v3 migration blev ikke gennemført. Kode genanvendt på aktuel main efter mergekonflikt i PR 63; eksisterende CI-dokumentation og tests bevaret.
- Tilføjet unit regression for cursor, tomme sider og afbrydelse, samt desktop/mobil-browserregression for automatisk indlæsning uden scroll. CI og live er ikke verificeret på tidspunktet for denne dokumentation.

## 2026-11-29 – automatiske regressionstests
- Ny GitHub Actions-kørsel på PR, push til main, dagligt og manuelt. Node 22, eksisterende tests, typecheck og build; separat Chromium-job med mockede API-svar på mobil og desktop.
- Nye browsertests af kategori-, medie- og personfiltre, kombination/nulstilling, resumépreview, tastaturudfoldning, artikellinks og reload. Nye enhedstests af Anders W.-matchning.
- Berører T01–T03, T06–T09, T13–T14 og DOC-01. Dækning og huller dokumenteret i REGRESSION_TESTS.md; ingen produktionskode ændret. Første version (PR #59, Actions 46280537703): 105/105 tests, build, TypeScript og desktop/mobil bestået. Nyere arkivændringer #60/#61 krævede ny branch og udvidet browsertest af arkivtotal og scroll-paginering. Ny CI-kørsel skal verificeres; branch protection, fuld livedækning og den rapporterede menufejl er ikke løst med denne ændring.

## 2026-11-29 – arkivtæller og synlig indlæsning
- Ejer rapporterede for få viste artikler; læst live browsertekst viste 39 indlæste arkivfund, mens kun 20 kort kunne vises inden scroll. Offentlig API på b092b1a testet: Berlingske 35, AI/Tech 31, kombination 40 og næste side 34 uden ID-overlap; offset 1000 gav 32. API returnerede flere sider korrekt.
- UI-02/T01/T11: v2 RPC returnerer totalMatches før sidebegrænsning og før efterfølgende kvalitetskontrol; UI adskiller arkivfund fra faktisk viste kort. Hele den hentede portion vises, næste side har synlig knap og scroll-observer. v1 fallback bevarer paginering ved manglende v2.
- Produktionsdatabase: v2 migration og scoped read smoke-test gennemført. Alle 18.041 fund, Berlingske 4.568, AI/Tech 2.195, kombination 137; samme total ved offset 1000. Tal kan ændres og er ikke antal unikke synlige kort.
- Ny SQL regressionstest tests/archive-total-smoke.sql; web-build og fysisk kliktest af v2 endnu ikke verificeret ved dokumentation.

## 2026-11-29 – hele arkivet i filtreringen
- Ejer godkender hele arkivet som søgegrundlag. UI-02/FEED-02, T01/T11: parameteriseret PostgreSQL RPC filtrerer på emner og medier før paginering, 40 artikler + lookahead; ingen 500-grænse eller 7-dages grænse. Forsiden forbliver hurtigt livefeed, klik på filtre søger arkivet; scroll henter næste side. Genbrug gemte AI-resuméer, ellers markerede arkivlinks; dublet- og ishockeykontrol bevares, tydelige sponsormarkører frasorteres.
- Berlingske havde ingen rækker med den eksisterende AI-kategori i første kombinationstest. Tilføjet eksplicit AI/tech-tekstmatch ved arkivsøgning uden at omskrive historiske kategorier. Databasetest via engangsmigration på Railway bestået: 137 Berlingske-kandidater med AI/tech-ord, 41 rå rækker (40+lookahead) for Berlingske, AI/Tech, begge kombineret samt offset 1000; korrekt OR/AND-valg på kombination af Berlingske/DR verificeret. Ingen rådata ændret.
- Kode: scoped RPC, archive API og UI, SQL regressionstest. Databasefunktion installeret og læserolle verificeret; web-build og manuel browserkliktest endnu ikke kørt ved dokumentation.
- SQL-regressionstest: tests/filtered-archive-smoke.sql. Engangsmigration afsluttet uden kørende instans. Den nye funktion installeres også af nyere worker-kode ved manglende funktion.

## 2026-11-29 – kombinerede emne- og mediefiltre
- Ejer præciserer at flere medier og emner stadig skal kunne kombineres. UI-02/T01: OR inden for grupper, AND mellem grupper; eksisterende logik bevaret.
- Udvælgelse reserverer plads til tilgængelige medie/emne-par, og visning skelner foreløbigt feed fra tomme resultater. Tidligere status/nulstillingsrettelse: 6028caa9.
- Tilføjet regressionstest for medie/emne-dækning. Automatisk test, build og fysisk kliktest ikke verificeret på tidspunktet for denne dokumentation. Feedgrænse og krav om færdige AI-resuméer bevares; arkivbaseret filtrering er ikke implementeret her.
- Kodecommits: ccc70771, 22ca0538, 769810ee.

## 2026-11-29 – projekthukommelse
- Ejer har godkendt central dokumentation: AGENTS.md, REQUIREMENTS.md, REGRESSION_TESTS.md og denne changelog. Ingen ændring af applikationskode tilsigtet. Tests af appen er ikke kørt som led i dokumentationsoprettelsen.
- Åben fejl: menuknapper virker ikke ifølge ejers melding; endnu ikke verificeret rettet. Krav UI-02, test T01.

## 2026-11-26 – Anders W. og arkiv
- Centraliseret personmatchning og bevaret relevante borgmesterreferencer i offentlig artikeltekst, URL og resumé (46d14765, fe10b2ec).
- Genskabt manglende artikler og historik, kombineret arkiv uden at miste resuméer (a2ce2a2c, 11bec3de).
- Planlagt artikelberigelse og hurtig besøgsvisning (1e9c8609, d45434b4).
- Fuld historik via databasefunktion, begrænset web-forbindelse og fallback; metadata bevares ved RSS-refresh (6f54475b, eb4efa46, aca5e350, 658e107d).

## 2026-11-25 – dubletter, filtre og historik
- Politiken titelvarianter deduplikeret via artikel-ID (c59bb413).
- Udvidet planlagt indsamling og arkivtæller (9c8eb6e7).
- Højst ét synligt kort pr. medie/publiceringsminut; opdateret regressionstest (6d1219ee, b9e5d8c8).
- Ishockey udelukket fra visning, cache og import; regressionstilfælde for ikke-relaterede nyheder (61ef1c6e, 12b7381c, 175fb8d3).
- Anders W. dedikeret endpoint, fuldt arkiv og tæller (ee451c92, b861a9db).
- Dubletter på tværs af medier, alternative kilder og bevarelse af forskellige hændelser (27c51659, 3a25c950; PR #54).
- Historiske udgivelsesdatoer bevares (7a8dcaba; PR #55).

## 2026-11-24 – visning og deduplikering
- Samme medie/overskrift og næsten ens titler, herunder Politiken, deduplikeres; regressionstest (bda512a1, f2243903, 88e6d32a).
- Udfoldningspil for længere resumé uanset foto (bfcc12f6).
- Mobil-preview 35 ord; desktop bevarer 65 ord (2e664527).

## 2026-11-23 – feed og desktop
- Politiken billedsøgning ved alternative titler/blokerede probes (6a88355c).
- Desktop-preview 65 ord og tættere linjeafstand (d8e5d170, 3da98e2c, 309e7b4c, 8d2638dd), 12 px luft over Seneste nyheder (e2d1f796).
- Feedgrænse 200 → 500 AI-klare artikler (5aea00aa); særskilt fra målet 200 nye pr. døgn.

## 2026-11-19–20 – resumé, billeder, kilder og arkiv
- Generationsmål 80–100 ord med fulde sætninger, oprindeligt 25 ord preview; JSX og kvalitetskontrol rettet (3eb31183, 35854cd9, 06b216cd).
- Berlingske fallback ved 403/429 og verificeret JP RSS (b45a68ef, 763beea0).
- Pagineret arkiv med 14k+ artikler, dynamisk sitemap, historiske links, mediefilter og klassisk feed-layout (61deec69, e68ae39a, 5d605112, c1282072, 5c5e150d, 15bf2b5a, 63fc0bf4).
- Feed med op til 200 AI-resuméer og fejlrettet collector-tæller (93e4d60c, 52917b5b).
- Klikbar udfoldning, kamera kun for faktisk indlæst foto, billede sammen med resumé (49e777a5, e3977fee, 0acd2c65, 6b6c613a).
- Genoprettet Børsen/Altinget, balanceret kildevalg og AI-generation (fd586ba2, 4684d6fb).

## 2026-11-15–17 – billeder, historik og database
- Railway PostgreSQL-forberedelse (1bf6dc31; PR #45), 45 sekunders snapshot-cache og graceful fallback (0e11214c, 4fbea9e3).
- Billedpil/kamera og placering ved LÆS MERE; flere layoutiterationer (1f3b705c, 7be35492, 18a35a9e, 8dd70615, c480a18d, c53e4f31, 4c6ec24d, 914eb266, 57d44fe6).
- Historiske nyheder uden AI-tekst understøttet (5763710f, b915d57d, fd9e0b2f, e397c7e2).
- Midlertidigt fuldt resumé uden udfoldning (d67550eb, 2d42bb87, 69119494); senere afløst af klik-udfoldning 20. nov.
- Klik på resumé viser foto, tastaturfokus, tidens fontstørrelse (b55db337, c8b367b1, c6cb3749).
- Tidligere generationsmål 50–60 ord og cacheversionering (7b95dbfc, fa0ff2c2, b5cd2232); senere ændret til 80–100 ord.
- Y.dk offentlige uddrag begrænset til 100 ord (69320dbb), TechSavvy billedgenopretning (7b73118a).

## 2026-11-10–12 – stabilitet og AI
- Kvalitetskontrol af komplette, faktuelle AI-sætninger og reparation fra kilde (cf88d3d5).
- RSS/WEB-badges fjernet, loadingtekst justeret (762749cc, 37080e7f, cb153f8f).
- Resuméer mod 100 ord, kildekrav og cachemigration (b53d22d8, 0b8ab92a, 55a8d608, 7911f565).
- Snapshot-timeout fallback, tydelig midlertidig uddragslabel og cachefejlshåndtering (07107030, 2a39aca1, 97b78adc).
- Planlagt let collector, længere baggrundslæsninger uden langsommere besøgsvisning, RPC-diagnostik, AI fallback og mediestatistik-cache (00dac36b, 860f9f63, 492ab525, accb89d7, 7ad64ee9, ed9f87f8).

## 2026-10-04–06 – tidligere aftaler fra samtaler
- Navn ØL.dk, tidligere KONTEKST; tidlig godkendt tagline Øjeblikkelig & Lødig, LIVE-tæller, 18 px overskrifter og robust eller skjult resumé.
- Kronologi, dubletter, filtrering, ca. tre tekstlinjer også for abonnementer når muligt, udfoldning og korrekte kilder/abonnementsmarkører.
- TV2 tilføjet, Nordjyske og Fyens.dk fjernet; forkortede mobilmedienavne og TV2-scraping uden UI-tekst.
- Tidlig deploy via Vercel; senere Railway valgt. Øvrige historiske beslutninger registreret i REQUIREMENTS.md; eksakte tidligere datoer/commits ikke fuldt rekonstrueret.

## Skabelon til næste ændring
- Dato / titel:
- Ejerkrav / årsag:
- Løsning og berørte krav-ID'er:
- PR/commit:
- Tests og resultater:
- Deploy/live-status:
- Udestående punkter og eventuelle afløste krav:

## 2026-12-04 – #87 verificeret i produktion
- CI 47232408894 og 47232408765 bestået, inklusive PostgreSQL, unit/typecheck og browserregression. Merged #87 som 517623b409849acdac320a8502d081df50369721. Railway cccf771e-5bba-4add-b0d0-fdf4508d0e35 SUCCESS. Live run 47232805351/job 144704008528: 10/10 loggede kontroller bestået på mobil og desktop; én opstartsanimation, nul arkivprogressbarer under første/næste arkivforespørgsel og færdigt feed, linjehøjde 1,45 mobil og 1,27 desktop, 19.941 rå fund. Nyhedsoverblik verificeret via automatiske klassifikationsfixtures; ikke særskilt verificeret mod alle historiske produktionsartikler. Ingen DB-sletning. #86 er kun testbranch og må ikke merges.

## 2026-12-04 – arkivkvalitet #88
Read-only audit 47235195900 SUCCESS: 101 pages, 19,882 indexed rows, 19,876 raw matches, 15,577 visible unique IDs, 870 publisher versions already hidden. 16 Stiften weekday roundups, 2 genuine DR quizzes (one sports draw false positive), 0 sponsor candidates, 122 same-publisher identical-title candidates (not all confirmed duplicates). Added weekday roundup and embedded quiz rules, rolling Berlingske coverage suppression and substantial exact-title same-publisher matching within 24h. No UI changes or database deletion. User explicitly requested direct deployment without regression tests. Production effect not yet verified; historical counts are pre-fix. SQL migration not performed.
