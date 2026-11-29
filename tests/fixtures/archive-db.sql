-- Isolated CI database only. Never apply this fixture to production.
create role oeldk_web nologin;
create table public.articles (
  id bigint primary key, canonical_url text not null, title text not null,
  source text, source_method text, category text, published_at timestamptz,
  story_group text, teaser text, raw_metadata jsonb
);
insert into public.articles
select i, 'https://' || (array['borsen.dk','berlingske.dk','dr.dk','politiken.dk','unknown.example'])[1+(i%5)] || '/news/' || i,
  case when i%31=0 then 'annonce: test' when i%11=0 then 'ChatGPT nyhed ' || i when i%17=0 then 'Aarhus borgmester nyhed ' || i else 'Nyhed nummer ' || i end,
  'fixture', 'RSS', (array['AI/Tech','Erhverv','Danmark','Aarhus',null::text])[1+(i%5)],
  case when i%43=0 then null else '2026-11-01T12:00:00Z'::timestamptz + (i/2) * interval '1 minute' end,
  null, 'Eksempeltekst', case when i%19=0 then '{"andersOnly":true,"mentions":["anders-winnerskjold"]}'::jsonb else '{}'::jsonb end
from generate_series(1,1400) i;
