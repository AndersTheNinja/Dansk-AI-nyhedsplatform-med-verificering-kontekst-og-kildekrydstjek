begin read only;
set local role oeldk_web;
with frozen as (select now() as at),
pages as (select
public.oeldk_filtered_archive_v2('[]','[]',0,at) as a,
public.oeldk_filtered_archive_v2('[]','[]',1000,at) as b,
public.oeldk_filtered_archive_v2('["AI/Tech"]','["Berlingske"]',0,at) as c
from frozen)
select (a->>'totalMatches')::int > 500 as full_archive_count,
a->>'totalMatches' = b->>'totalMatches' as same_count_across_pages,
jsonb_array_length(a->'rows') <= 41 as bounded_page,
(c->>'totalMatches')::int >= jsonb_array_length(c->'rows') as count_not_page_length
from pages;
rollback;
