# Permanente databasemigreringer – ØL.dk

## Formål og afgrænsning
GitHub er kilde til godkendte ændringer; PostgreSQL registrerer installerede versioner i oeldk_migrations.applied. Første manifest omfatter de tre eksisterende arkivfunktioner, ikke hele historiske databasen. Ingen eksisterende artikelrækker ændres. Eksisterende funktioner med forventede rettigheder registreres som adopted uden at erstatte deres definition; dette er ikke bevis for identisk funktionskode. Nye migrationer skal appendes med ny ID og separat SQL-fil, aldrig omskrive en registreret fil. Manifestet er aktuelt afgrænset til SECURITY DEFINER-funktioner med oeldk_web EXECUTE og uden PUBLIC EXECUTE; øvrige migrationstyper kræver særskilt verifier og test.

## Railway – godkendt adgang og opsætning
1. Bekræft korrekt projekt, produktionsmiljø og database samt seneste backup. Afklar med databaseejeren hvilken særskilt migrationsrolle der må eje/ændre de konkrete funktioner og oprette migrationsledgeren. Behold webrollens nuværende begrænsede rettigheder. Ingen adgangsnøgler i GitHub.
2. På en autoriseret migrationsservice, eller en særskilt deployment-job med migrationsadgang, forbind main fra dette repository. Konfigurér udelukkende den godkendte private databaseforbindelse i OEL_MIGRATION_DATABASE_URL. Runneren benytter ikke TARGET_URL eller OEL_DATABASE_URL som fallback. Giv ikke den offentlige webservice øgede databaserettigheder.
3. Railway Pre-Deploy Command kan anvendes på denne autoriserede service, med npm run db:migrate efter build, når repo/dependencies og databaseforbindelsen er verificeret. For webdeploy koordinér rækkefølgen: SQL-test → migrationsjob → verificering → webdeploy. En separat services pre-deploy blokerer ikke automatisk webservice-deploy; behold API-fallback og koordinér derfor eksplicit. Ingen produktionskonfiguration ændres af denne GitHub-ændring.
4. Kør npm run db:migrate:check i den autoriserede kontekst før og efter migrationen. Exit 0 = alt registreret/verificeret, 2 = pending/unrecorded, 1 = fejl. Kontrollér logs og API databaseMode=native samt matchende total/cursor på live.
5. Den eksisterende worker har en historisk installationssti. Den er ikke ændret eller opgraderet her; den gamle deploy er ikke automatisk synkroniseret med GitHub. Fjern først parallel legacy-DDL efter verificeret overgang til den nye proces.

## Beskyttelse og fejlhåndtering
- Én transaktion med advisory lock, begrænset låse-/statementtid, checksum pr. fil og atomisk ledger. Fejl ruller hele batchen tilbage; ikke automatisk destruktiv rollback efter commit.
- Check kører read-only. Ledgeren er ikke tilgængelig for webrollen.
- Fejl i checksum eller rettigheder stopper processen; ret med en ny godkendt migration. Ved eksisterende funktioner (adopted) registreres baseline og rettigheder, ikke bevis for definitionens ægthed.
- Regressionstests kører på lokal, isoleret PostgreSQL 16 fixture. GitHub Actions har ingen produktionsdatabaseadgang.
- Produktion: denne opsætning er klargjort, men afventer autoriserede migrationsrettigheder og servicekonfiguration; den nye arkivfunktion er ikke aktiv live endnu.

## Redaktionel klassifikation (004_archive_editorial_v4)
- Ny arkivfunktion og to private, immutable hjælpefunktioner. Ingen ændringer til eksisterende SQL-filer eller artikelrækker. Verificér databaseMode=editorial, Berlingske+Erhverv, ingen quizzer, hele historikken og korrekte totals/cursors.
- Kør `npm run db:editorial:audit` med særskilt autoriseret OEL_MIGRATION_DATABASE_URL (læseadgang til articles). Den rapporterer antal kontrollerede, ekskluderede og ændrede kategorier pr. domæne uden artikeltekst eller credential i logs. Audit er read-only; installér v4 via `npm run db:migrate` efter godkendelse. Ingen direkte webrolle- eller admincredential som fallback.
