-- 리마인드 기기 연동용 테이블, 접근 제한(RLS), 동기화 함수
-- Supabase 대시보드의 SQL Editor에 전체를 붙여 넣고 한 번 실행합니다. 다시 실행해도 데이터는 지워지지 않습니다.

create table if not exists public.remind_records (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text    not null check (kind in ('list', 'item')),
  id         text    not null check (char_length(id) between 1 and 200),
  data       jsonb,                              -- 삭제된 항목은 null
  deleted    boolean not null default false,     -- 삭제 사실도 다른 기기에 전달하기 위해 행을 남김
  updated_ms bigint  not null check (updated_ms between 0 and 9007199254740991),
  seq        bigint  not null,                   -- 사용자별 변경 순번(기기는 마지막으로 받은 순번 이후만 요청)
  primary key (user_id, kind, id),
  check (deleted or jsonb_typeof(data) = 'object')
);

create unique index if not exists remind_records_user_seq on public.remind_records (user_id, seq);

-- 접근 제한: 로그인한 사용자가 자기 데이터만 읽고 쓸 수 있음
alter table public.remind_records enable row level security;

drop policy if exists "remind read own" on public.remind_records;
create policy "remind read own" on public.remind_records
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "remind insert own" on public.remind_records;
create policy "remind insert own" on public.remind_records
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "remind update own" on public.remind_records;
create policy "remind update own" on public.remind_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on table public.remind_records from public, anon, authenticated;
grant select, insert, update on table public.remind_records to authenticated;

-- 변경 내용을 보내고(p_changes), 마지막으로 받은 순번(p_since) 이후의 변경을 돌려받음
-- 같은 항목은 updated_ms가 더 큰 쪽(나중 수정)만 저장됨
create or replace function public.remind_sync(p_since bigint, p_changes jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_seq     bigint;
  v_change  jsonb;
  v_applied int;
  v_losers  jsonb := '[]'::jsonb;
  v_result  jsonb;
begin
  if v_uid is null then
    raise exception 'login required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 500 then
    raise exception 'p_changes must be an array of at most 500 entries' using errcode = '22023';
  end if;

  if jsonb_array_length(p_changes) > 0 then
    -- 같은 사용자의 저장을 한 번에 하나씩 처리해, 순번이 저장 완료 순서와 어긋나지 않게 함
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text, 0));
    select coalesce(max(r.seq), 0) into v_seq from public.remind_records r where r.user_id = v_uid;

    for v_change in select value from pg_catalog.jsonb_array_elements(p_changes) loop
      insert into public.remind_records as r (user_id, kind, id, data, deleted, updated_ms, seq)
      values (
        v_uid, v_change ->> 'kind', v_change ->> 'id',
        case when (v_change ->> 'deleted')::boolean then null else v_change -> 'data' end,
        (v_change ->> 'deleted')::boolean, (v_change ->> 'updated_ms')::bigint, v_seq + 1
      )
      on conflict (user_id, kind, id) do update
        set data = excluded.data, deleted = excluded.deleted, updated_ms = excluded.updated_ms, seq = excluded.seq
        where excluded.updated_ms > r.updated_ms;
      get diagnostics v_applied = row_count;
      if v_applied > 0 then
        v_seq := v_seq + 1;
      else
        -- 서버 쪽이 더 최신이면 그 내용을 돌려주어 기기가 맞추게 함
        select v_losers || jsonb_build_object('kind', r.kind, 'id', r.id, 'data', r.data, 'deleted', r.deleted, 'updated_ms', r.updated_ms)
          into v_losers
          from public.remind_records r
          where r.user_id = v_uid and r.kind = v_change ->> 'kind' and r.id = v_change ->> 'id';
      end if;
    end loop;
  end if;

  with page as (
    select r.kind, r.id, r.data, r.deleted, r.updated_ms, r.seq
    from public.remind_records r
    where r.user_id = v_uid and r.seq > p_since
    order by r.seq
    limit 1000
  )
  select jsonb_build_object(
    'rows', coalesce(jsonb_agg(jsonb_build_object('kind', p.kind, 'id', p.id, 'data', p.data,
              'deleted', p.deleted, 'updated_ms', p.updated_ms) order by p.seq), '[]'::jsonb),
    'cursor', coalesce(max(p.seq), p_since),
    'more', count(*) = 1000,
    'head', (select coalesce(max(r.seq), 0) from public.remind_records r where r.user_id = v_uid),
    'losers', v_losers)
  into v_result from page p;
  return v_result;
end;
$$;

revoke all on function public.remind_sync(bigint, jsonb) from public, anon;
grant execute on function public.remind_sync(bigint, jsonb) to authenticated;
