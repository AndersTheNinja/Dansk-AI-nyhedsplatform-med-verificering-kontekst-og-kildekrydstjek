-- Read-only regression comparing native rows byte-for-byte as JSONB with legacy pages.
begin read only;
set local role oeldk_web;
do $test$
declare
  topics jsonb; media jsonb; start_at integer; idx integer;
  frozen timestamptz := now();
  old_page jsonb; new_page jsonb; expected jsonb; actual jsonb;
begin
  for topics,media in select * from (values
    ('[]'::jsonb,'[]'::jsonb),
    ('["AI/Tech"]'::jsonb,'["Berlingske"]'::jsonb),
    ('["AI/Tech","Erhverv"]'::jsonb,'["Berlingske","Børsen"]'::jsonb),
    ('["ANDERS W."]'::jsonb,'[]'::jsonb),
    ('["Aarhus"]'::jsonb,'["Y.dk"]'::jsonb)
  ) as f(t,m) loop
    foreach start_at in array array[0,40,400,1000,100000] loop
      old_page := public.oeldk_filtered_archive_v2(topics,media,start_at,frozen);
      new_page := public.oeldk_filtered_archive_v3(topics,media,start_at,frozen,40);
      if old_page is distinct from new_page then raise exception '40-row mismatch: %, %, %',topics,media,start_at; end if;
      expected := '[]'::jsonb;
      for idx in 0..4 loop
        actual := public.oeldk_filtered_archive_v1(topics,media,start_at+idx*40,frozen);
        expected := expected || (select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) from jsonb_array_elements(actual) with ordinality as x(value,ord) where ord<=40);
      end loop;
      actual := public.oeldk_filtered_archive_v1(topics,media,start_at+200,frozen);
      if jsonb_array_length(actual)>0 then expected := expected || jsonb_build_array(actual->0); end if;
      new_page := public.oeldk_filtered_archive_v3(topics,media,start_at,frozen,200);
      if new_page->'rows' is distinct from expected or new_page->'totalMatches' is distinct from old_page->'totalMatches' then
        raise exception '200-row mismatch: %, %, %',topics,media,start_at;
      end if;
      if public.oeldk_filtered_archive_v3(topics,media,start_at,frozen,10000) is distinct from new_page then
        raise exception 'batch cap failed';
      end if;
    end loop;
  end loop;
  raise notice 'Native archive SQL regression passed';
end
$test$;
rollback;
