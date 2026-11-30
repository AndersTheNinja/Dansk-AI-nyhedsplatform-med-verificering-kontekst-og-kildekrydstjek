import pg from "pg";
import { editorialCategory, isNonEditorial } from "../../lib/editorial-classification.ts";

// Only a separately authorized database connection. Read-only, no raw text in logs.
const url = process.env.OEL_MIGRATION_DATABASE_URL;
if (!url) { console.error("Missing OEL_MIGRATION_DATABASE_URL"); process.exitCode = 1; }
else {
  const client = new pg.Client({connectionString:url,connectionTimeoutMillis:5000,statement_timeout:60000});
  try {
    await client.connect();
    await client.query("begin isolation level repeatable read read only");
    const {rows}=await client.query("select source, canonical_url, title, teaser, category from public.articles");
    const byMedia = new Map();
    for(const row of rows) {
      let media = "unknown";
      try { media = new URL(row.canonical_url).hostname.toLowerCase().replace(/^www\./,""); } catch {}
      const stat = byMedia.get(media) || {media,checked:0,excluded:0,reclassified:0,before:{},after:{}};
      const old=row.category||"Danmark";
      stat.checked++; stat.before[old]=(stat.before[old]||0)+1;
      if(isNonEditorial(row.title||"",row.teaser||"",row.canonical_url||"")) stat.excluded++;
      else {
        const next=editorialCategory(row.title||"",row.teaser||"",row.canonical_url||"",old);
        if(next!==old) stat.reclassified++;
        stat.after[next]=(stat.after[next]||0)+1;
      }
      byMedia.set(media,stat);
    }
    await client.query("commit");
    const media=[...byMedia.values()].sort((a,b)=>b.checked-a.checked);
    console.log(JSON.stringify({checked:rows.length,excluded:media.reduce((n,s)=>n+s.excluded,0),reclassified:media.reduce((n,s)=>n+s.reclassified,0),media},null,2));
  } catch(error) {
    await client.query("rollback").catch(()=>{});
    console.error("Editorial audit failed",error.code||"connection_or_configuration"); process.exitCode=1;
  } finally { await client.end(); }
}
