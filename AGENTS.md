# ØL.dk – faste arbejdsinstruktioner

Gælder hele repositoryet. Indført 2026-11-29 efter ejerens godkendelse af central projekthukommelse.

## Før enhver ændring
- Læs REQUIREMENTS.md, CHANGELOG.md og REGRESSION_TESTS.md; læs relevante kode- og testfiler. Brug de seneste udtrykkelige ejerbeslutninger ved konflikt. Undlad at genindføre afløste løsninger.
- Identificér berørte krav-ID'er, eksisterende funktioner og tests. Bevar andre funktioner, udseende og filtre medmindre en ændring er nødvendig og godkendt.
- Dokumentér uklare krav som uafklarede; gæt ikke på godkendelser eller fungerende produktion.
- Brug små, reversible ændringer, passende tests og helst en særskilt branch/PR. Undgå utilsigtet ændring af live-konfiguration og data.

## Før færdigmelding
- Kør relevante eksisterende tests, nye regressionstests og projektets build/lint, når miljøet tillader det. Kontrollér både mobil og desktop ved UI-ændring.
- Opdater REQUIREMENTS.md ved ændrede krav, REGRESSION_TESTS.md ved ændret/ny funktion og CHANGELOG.md ved hver ændring. Dokumentér dato, årsag, løsning, berørte krav, commit/PR, testresultater og eventuel deploymentstatus. Bevar historik; markér afløste krav frem for at slette dem.
- Rapportér særskilt: kode gemt, test bestået/ikke kørt, deploy gennemført/ikke kontrolleret, live verificeret/ikke verificeret. Et commit er ikke bevis på live funktion.
- Tilføj en regressionstest for en rettet fejl, når muligt. Blokér ikke nyhedsfeedet på baggrund af fejl i enkelte kilder; behold seneste brugbare data og tydelig status.
- Brug kun godkendte nyhedskilder og lovlig adgang til offentligt materiale; omgå ikke betalingsmure. Beskyt hemmeligheder, adgangsnøgler og databaseoplysninger. Ingen hemmeligheder i dokumentation, tests eller logs.

## Central hukommelse
GitHub er projektets primære, versionsstyrede hukommelse; chatbeskeder er ikke en erstatning. De tre dokumenter nedenfor holdes i sync med ændringer. Automatiser regressionstests i CI hvor praktisk; en manuel liste er ikke en automatisk kontrol.

## Automatiske regressionstests
- Kør `npm test`, `npm run check` og relevante browserregressioner. Se GitHub Actions-jobbene Unit regressions and typecheck og Desktop and mobile interaction regressions før merge; ved rødt eller ukendt resultat skal årsagen dokumenteres, og almindelige kodeændringer må ikke flettes som godkendte. Tilføj testcases til eksisterende tests eller `scripts/browser-regression.cjs` og opdater dækningsoversigten. Den daglige kørsel bruger simulerede data og erstatter ikke live-kontrol. Teknisk branch protection er separat.

## Databasemigreringer
- Følg `scripts/railway/MIGRATIONS.md`. Append nye, særskilt testede migrationer; ændr ikke allerede registrerede SQL-filer. Brug kun godkendt migrationsrolle med eksplicit credential og kontroller ledger, rollback og produktionens faktiske version. CI benytter isoleret fixture.

## Ejerens faste opfølgningsregel (2026-12-02)
- Afslut hver ØL.dk-status, undersøgelse og rettelse med et konkret anbefalet næste skridt; hvis intet udestår, foreslå relevant kontrol eller vedligeholdelse. Angiv tydeligt, om næste skridt er udført eller blot foreslået.
- Registrér løbende alle ændringer, beslutninger, fejlårsager, testresultater, fejlslagne forsøg og udestående opgaver i den fælles GitHub-projekthukommelse. Ingen færdigmelding uden opdateret dokumentation; ingen gæt om live-status. Læs historikken ved nye chats og opgaver.

## Permanent produktionskontrol (2. december 2026)
- Kør den særskilte `ØL.dk production audit` fra GitHub Actions ved ændringer i dubletfilteret, eller direkte med `node --test scripts/live/publisher-dedup.test.mjs` mod den offentlige Railway-webadresse. Dagligt kl. 05.35 UTC kontrolleres hele snapshot-tælleren og aktuel Berlingske-paginering; manuel kørsel med historical_case=true kontrollerer også den præcise 30. november-case (maks. 35 portioner). Gem faktiske logtal; manglende workflow-resultat eller udløbet snapshot er ikke bevis på en produktionsfejl. Netværkstesten skal ikke indgå i npm test. Ingen databasecredentials eller produktionsskrivninger.
