import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Append new entries; never edit a released SQL file. Existing v1/v2/v3
// functions may have been installed manually before this ledger existed.
export const migrations = Object.freeze([
  { id: "001_archive_v1", file: "filtered-archive.sql", signature: "public.oeldk_filtered_archive_v1(jsonb,jsonb,integer,timestamptz)", adoptExisting: true },
  { id: "002_archive_v2", file: "filtered-archive-v2.sql", signature: "public.oeldk_filtered_archive_v2(jsonb,jsonb,integer,timestamptz)", adoptExisting: true },
  { id: "003_archive_v3", file: "filtered-archive-v3.sql", signature: "public.oeldk_filtered_archive_v3(jsonb,jsonb,integer,timestamptz,integer)", adoptExisting: true },
  { id: "004_archive_editorial_v4", file: "filtered-archive-v4.sql", signature: "public.oeldk_filtered_archive_v4(jsonb,jsonb,integer,timestamptz,integer)", adoptExisting: false }
]);

// These historic files have an outer BEGIN/COMMIT. The runner owns the
// transaction so SQL and its ledger row are committed atomically.
export function migrationBody(sql) {
  const match = sql.match(/^(?:\s*--[^\n]*\n)*\s*begin\s*;([\s\S]*)\bcommit\s*;\s*$/i);
  if (!match) throw new Error("Expected a single outer BEGIN/COMMIT");
  return match[1];
}

export async function loadMigrations() {
  return Promise.all(migrations.map(async entry => {
    const sql = await readFile(new URL(entry.file, import.meta.url), "utf8");
    return { ...entry, checksum: createHash("sha256").update(sql).digest("hex"), body: migrationBody(sql) };
  }));
}

async function inspect(client, signature) {
  const { rows } = await client.query(`
    select p.oid is not null as present, p.prosecdef as definer,
      case when p.oid is not null then has_function_privilege('oeldk_web',p.oid,'EXECUTE') else false end as web_execute,
      case when p.oid is not null then exists (
        select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x
        where x.grantee=0 and x.privilege_type='EXECUTE'
      ) else false end as public_execute
    from (select to_regprocedure($1) as oid) f
    left join pg_proc p on p.oid=f.oid
  `, [signature]);
  return rows[0];
}
function verified(state) {
  return state.present && state.definer && state.web_execute && !state.public_execute;
}

export async function runMigrations(client, { check = false, entries, log = console.log } = {}) {
  entries ??= await loadMigrations();
  const results = [];
  await client.query(check ? "begin read only" : "begin");
  try {
    await client.query("set local lock_timeout = '5s'");
    await client.query("set local statement_timeout = '30s'");
    if (!check) {
      const { rows } = await client.query("select pg_try_advisory_xact_lock(850542114) as acquired");
      if (!rows[0]?.acquired) throw new Error("Another migration is running");
      await client.query("create schema if not exists oeldk_migrations");
      await client.query("revoke all on schema oeldk_migrations from public, oeldk_web");
      await client.query(`create table if not exists oeldk_migrations.applied (
        id text primary key, checksum text not null, adopted boolean not null,
        applied_at timestamptz not null default now()
      )`);
      await client.query("revoke all on table oeldk_migrations.applied from public, oeldk_web");
    }
    const { rows: ledger } = await client.query("select to_regclass('oeldk_migrations.applied') is not null as present");
    const saved = ledger[0].present ? (await client.query("select id, checksum, adopted from oeldk_migrations.applied")).rows : [];
    const byId = new Map(saved.map(row => [row.id, row]));
    for (const old of saved) if (!entries.some(entry => entry.id === old.id)) throw new Error("Unknown recorded migration: " + old.id);
    for (const entry of entries) {
      const old = byId.get(entry.id);
      if (old && old.checksum !== entry.checksum) throw new Error("Migration checksum mismatch: " + entry.id);
      const state = await inspect(client, entry.signature);
      if (old) {
        if (!verified(state)) throw new Error("Recorded migration no longer passes verification: " + entry.id);
        results.push({ id: entry.id, status: old.adopted ? "adopted" : "applied" });
        continue;
      }
      if (state.present && !verified(state)) throw new Error("Existing function has unexpected privileges: " + entry.id);
      if (check) {
        results.push({ id: entry.id, status: state.present ? "unrecorded" : "pending" });
        continue;
      }
      const adopted = Boolean(state.present && entry.adoptExisting);
      if (!adopted) {
        if (state.present) throw new Error("Unexpected existing migration object: " + entry.id);
        await client.query(entry.body);
      }
      if (!verified(await inspect(client, entry.signature))) throw new Error("Verification failed: " + entry.id);
      await client.query("insert into oeldk_migrations.applied(id,checksum,adopted) values($1,$2,$3)", [entry.id,entry.checksum,adopted]);
      results.push({ id: entry.id, status: adopted ? "adopted" : "installed" });
    }
    await client.query("commit");
    // Only report installation after commit, never on rollback.
    for (const row of results) log(row.id + ": " + row.status);
    return results;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  }
}

async function main() {
  // Explicit migration credential only. Never fall back to web or worker credentials.
  const url = process.env.OEL_MIGRATION_DATABASE_URL;
  if (!url) { console.error("Missing OEL_MIGRATION_DATABASE_URL"); process.exitCode = 1; return; }
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000, statement_timeout: 30000 });
  try {
    await client.connect();
    const check = process.argv.includes("--check");
    const result = await runMigrations(client, { check });
    if (check && result.some(row => ["pending","unrecorded"].includes(row.status))) process.exitCode = 2;
  } catch (error) {
    // PostgreSQL messages can contain sensitive data; log only safe codes.
    console.error("Database migration failed", error.code ?? "verification_or_configuration");
    process.exitCode = 1;
  } finally { await client.end(); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
