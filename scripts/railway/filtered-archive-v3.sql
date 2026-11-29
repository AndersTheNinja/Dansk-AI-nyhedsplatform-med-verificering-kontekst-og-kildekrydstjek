-- Native bounded archive batches; keep only IDs and dates in the materialized filtered set.
-- Preserve the v2 filters, ordering, role and raw row contract. No article data is changed.
begin;
create or replace function public.oeldk_filtered_archive_v3(
  p_categories jsonb, p_media jsonb, p_offset integer, p_as_of timestamptz, p_limit integer
) returns jsonb
language sql stable security definer set search_path = pg_catalog as $archive$
  with candidates as not materialized (
    select a.id, a.canonical_url, a.title, a.source, a.source_method, a.category,
      a.published_at, a.story_group, coalesce(a.teaser,'') as teaser,
      coalesce(a.raw_metadata->'mentions','[]'::jsonb) as mentions,
      coalesce(a.raw_metadata->>'andersOnly','false') = 'true' as anders_only,
      case regexp_replace(lower(split_part(a.canonical_url,'/',3)), '^www[.]','')
        when 'dr.dk' then 'DR' when 'tv2.dk' then 'TV2.dk' when 'nyheder.tv2.dk' then 'TV2.dk'
        when 'berlingske.dk' then 'Berlingske' when 'politiken.dk' then 'Politiken'
        when 'borsen.dk' then 'Børsen' when 'altinget.dk' then 'Altinget'
        when 'stiften.dk' then 'Stiften.dk' when 'migogaarhus.dk' then 'MigogAarhus'
        when 'journalisten.dk' then 'Journalisten' when 'computerworld.dk' then 'Computerworld'
        when 'ing.dk' then 'Ingeniøren' when 'version2.dk' then 'Version2'
        when 'techsavvy.media' then 'TechSavvy' when 'y.dk' then 'Y.dk'
        when 'jyllands-posten.dk' then 'Jyllands-Posten'
      end as media,
      (a.category = 'AI/Tech' or concat_ws(' ',a.title,a.teaser) ~* '(^|[^[:alnum:]_])(AI|kunstig intelligens|ChatGPT|OpenAI|generativ AI|sprogmodeller?|machine learning|cybersikkerhed|computerchips?|halvledere|datacentre|kvantecomputer)([^[:alnum:]_]|$)') as tech_match,
      (coalesce(a.raw_metadata->'mentions','[]'::jsonb) ? 'anders-winnerskjold'
        or concat_ws(' ',a.title,a.teaser,a.canonical_url) ~*
        '(winners(kjold|kiold)|aarhus[-_ ]*borgmester|borgmester(en)? (i|for) aarhus|aarhus(s)? borgmester)') as person_match
    from public.articles a
    where a.canonical_url like 'https://%' and length(trim(a.title)) >= 5
      and (a.published_at is null or a.published_at <= least(p_as_of,now() + interval '1 hour'))
  ), filtered as (
    select c.id, c.published_at from candidates c
    where c.media is not null
      and (not c.anders_only or (p_categories ? 'ANDERS W.' and c.person_match))
      and (jsonb_array_length(p_categories)=0 or p_categories ? coalesce(c.category,'Danmark')
        or (p_categories ? 'AI/Tech' and c.tech_match)
        or (p_categories ? 'ANDERS W.' and c.person_match))
      and (jsonb_array_length(p_media)=0 or p_media ? c.media)
      and c.title !~* '^(annonce|advertorial|sponsoreret indhold|annoncørbetalt)([ :–-]|$)'
      and c.canonical_url !~* '/(advertorial|sponsoreret|annoncoerbetalt)(/|$)'
  ), page_ids as materialized (
    select * from filtered order by published_at desc nulls last,id desc
    limit (least(greatest(coalesce(p_limit,40),1),200) + 1) offset greatest(p_offset,0)
  ), page as (
    select c.* from page_ids p join candidates c on c.id=p.id
  )
  select jsonb_build_object('totalMatches',(select count(*) from filtered),
    'rows',coalesce((select jsonb_agg(to_jsonb(page) order by published_at desc nulls last,id desc) from page),'[]'::jsonb))
$archive$;
revoke all on function public.oeldk_filtered_archive_v3(jsonb,jsonb,integer,timestamptz,integer) from public;
grant execute on function public.oeldk_filtered_archive_v3(jsonb,jsonb,integer,timestamptz,integer) to oeldk_web;
commit;
