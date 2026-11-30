import assert from "node:assert/strict";
import pg from "pg";
import { loadMigrations, runMigrations } from "../scripts/railway/migrate.mjs";

if (process.env.PGDATABASE !== "archive_test" || process.env.PGHOST !== "127.0.0.1") {
  throw new Error("This integration test is restricted to the disposable CI fixture.");
}
const client = new pg.Client();
const other = new pg.Client();
await client.connect();
await other.connect();
try {
  // CI has installed only the two historical versions.
  const entries = await loadMigrations();
  const silent = { log: () => {} };
  assert.deepEqual((await runMigrations(client, { ...silent, check: true })).map(r => r.status), ["unrecorded","unrecorded","pending","pending"]);
  const noLedger = await client.query("select to_regclass('oeldk_migrations.applied') as ledger");
  assert.equal(noLedger.rows[0].ledger, null);

  // Simulate a failed migration after DDL; both DDL and ledger must roll back.
  const broken = entries.map(e => e.id === "003_archive_v3" ? {...e, body: e.body + "\nselect 1/0;"} : e);
  await assert.rejects(runMigrations(client, {...silent,entries:broken}));
  const afterFailure = await client.query("select to_regclass('oeldk_migrations.applied') as ledger, to_regprocedure($1) as fn", [entries[2].signature]);
  assert.equal(afterFailure.rows[0].ledger,null);
  assert.equal(afterFailure.rows[0].fn,null);

  // A competing migration must not run concurrently.
  await other.query("begin");
  await other.query("select pg_advisory_xact_lock(850542114)");
  await assert.rejects(runMigrations(client,silent), /Another migration is running/);
  await other.query("rollback");

  assert.deepEqual((await runMigrations(client,silent)).map(r=>r.status),["adopted","adopted","installed","installed"]);
  const before = await client.query("select * from oeldk_migrations.applied order by id");
  assert.deepEqual((await runMigrations(client,silent)).map(r=>r.status),["adopted","adopted","applied","applied"]);
  assert.deepEqual((await client.query("select * from oeldk_migrations.applied order by id")).rows,before.rows);
  assert.deepEqual((await runMigrations(client,{...silent,check:true})).map(r=>r.status),["adopted","adopted","applied","applied"]);
  await assert.rejects(runMigrations(client,{...silent,entries:entries.map(e=>e.id===entries[0].id?{...e,checksum:"changed"}:e)}),/checksum mismatch/);
  // Ledger is not readable by the web role.
  await client.query("set role oeldk_web");
  await assert.rejects(client.query("select * from oeldk_migrations.applied"), /permission denied/);
  await client.query("reset role");
  console.log("PASS: transaction rollback, lock, adoption, apply, repeat, read-only check, checksum, ledger isolation");
} finally { await other.end(); await client.end(); }
