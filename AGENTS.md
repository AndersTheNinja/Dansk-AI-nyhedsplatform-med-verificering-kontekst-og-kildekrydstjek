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
