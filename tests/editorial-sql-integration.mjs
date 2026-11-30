import assert from "node:assert/strict";
import pg from "pg";
import {readFileSync} from "node:fs";
import {editorialCategory,isNonEditorial} from "../lib/editorial-classification.ts";
if(process.env.PGDATABASE!=="archive_test"||process.env.PGHOST!=="127.0.0.1") throw Error("Fixture only");
const cases=JSON.parse(readFileSync(new URL("./fixtures/editorial-cases.json",import.meta.url),"utf8"));
const client=new pg.Client();
await client.connect();
try {
 await client.query("begin");
 let id=9000;
 const ids=[];
 for(const [title,teaser,url,fallback,excluded,category] of cases) {
   const {rows:[row]}=await client.query("select public.oeldk_editorial_category_v1($1,$2,$3,$4) as category, public.oeldk_non_editorial_v1($1,$2,$3) as excluded",[title,teaser,url,fallback]);
   assert.equal(row.category,category,title); assert.equal(row.excluded,excluded,title);
   assert.equal(row.category,editorialCategory(title,teaser,url,fallback)); assert.equal(row.excluded,isNonEditorial(title,teaser,url));
   ids.push({id:++id,category,excluded});
   await client.query("insert into public.articles(id,title,teaser,canonical_url,category,published_at,source,source_method,raw_metadata) values($1,$2,$3,$4,$5,'2026-11-28T12:00:00Z','fixture','RSS','{}')",[id,title,teaser,url,fallback]);
 }
 for(const category of ["Erhverv","AI/Tech","Aarhus","Danmark"]) {
   const {rows:[{result}]}=await client.query("select public.oeldk_filtered_archive_v4($1::jsonb,'[]',0,'2026-11-29T00:00:00Z',200) as result",[JSON.stringify([category])]);
   const found=result.rows.filter(r=>Number(r.id)>9000).map(r=>Number(r.id)).sort((a,b)=>a-b);
   assert.deepEqual(found,ids.filter(r=>!r.excluded&&r.category===category).map(r=>r.id));
 }
 const {rows:[{result}]}=await client.query("select public.oeldk_filtered_archive_v4('[\"Erhverv\"]','[\"Berlingske\"]',0,'2026-11-29T00:00:00Z',40) as result");
 assert.ok(result.rows.some(r=>r.title==="Novo Nordisk fremlægger nye tal"));
 assert.ok(result.rows.every(r=>!r.title.startsWith("Er du rigtig klog")));
 await client.query("set local role oeldk_web");
 await client.query("select public.oeldk_filtered_archive_v4('[]','[]',0,'2026-11-29T00:00:00Z',40)");
 await client.query("rollback");
 console.log("PASS: TypeScript/SQL editorial parity, archive category membership, Berlingske business and quiz exclusion, scoped web role");
} finally {await client.end();}
