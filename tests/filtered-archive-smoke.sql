-- Run as the scoped web role after scripts/railway/filtered-archive.sql.
-- Read-only regression checks; each boolean must be true.
begin read only;
set local role oeldk_web;
with pages as (
 select public.oeldk_filtered_archive_v1('["AI/Tech"]','["Berlingske","DR"]',0,now()) as mixed,
 public.oeldk_filtered_archive_v1('[]','[]',0,now()) as first_page,
 public.oeldk_filtered_archive_v1('[]','[]',1000,now()) as older
)
select jsonb_array_length(mixed) <= 41 as page_bound,
 not exists (select 1 from jsonb_array_elements(mixed) x where x->>'media' not in ('Berlingske','DR') or not coalesce((x->>'tech_match')::boolean,false)) as combined_filters,
 not exists (select 1 from jsonb_array_elements(first_page) x join jsonb_array_elements(older) y on x->>'id'=y->>'id') as distinct_pages,
 jsonb_array_length(older)>0 as access_beyond_old_limit
from pages;
rollback;
