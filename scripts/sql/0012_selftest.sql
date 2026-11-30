-- =====================================================================
-- ⚠️ 마이그레이션 아님. 실행해도 남는 것 없음 (마지막 줄이 rollback;).
-- scripts/sql/0012_selftest.sql · 0012_product_aliases.sql 적용 후 되돌리는 시험
--
-- 실행 방법: Supabase 대시보드 → SQL Editor → 이 파일 전체를 붙여 넣고 Run.
--   결과의 Messages(알림)에 「PASS T1 … PASS T7」과 「모든 시험 통과」가 보이면 통과.
--   실패하면 「T? 실패: …」 오류로 멈추고, 트랜잭션은 취소된다.
--   이 파일은 supabase/migrations/ 밖에 있어 npm run db:migrate 가 실행하지 않는다.
--
-- 순서: begin → 0012 본문(아래 「0012 시작」~「0012 끝」, 마이그레이션 파일과 같은 내용 —
--       tests/unit/data/migration-0012-selftest.test.ts 가 같은지 확인한다) → 시험 → rollback
-- 0012 가 이미 적용된 DB 에서도 돌릴 수 있다 (0012 는 여러 번 실행해도 결과가 같다).
--
-- 권한 시험 방법: 트랜잭션 안에서 시험용 사용자 3명(viewer·planner·admin)과 지어낸 제품 2개를 만들고,
--   set local role authenticated + request.jwt.claims 로 각 사용자인 것처럼 RLS 를 거쳐 쓴다.
--   모두 rollback 으로 사라진다. 실제 제품명·품번은 쓰지 않는다.
-- =====================================================================

begin;

-- >>> 0012 시작 -------------------------------------------------------
-- =====================================================================
-- 0012_product_aliases.sql · 제품 별칭표
-- 같은 제품이 자료마다 다른 이름·품번으로 들어온다. "이 이름·품번은 이 제품이다"를 한곳에 적어 둔다.
-- - 한 별칭은 한 제품만 가리킨다(alias_key 유일). alias_key 는 앱의 aliasKey()(lib/products/aliases.ts)로 만든 값이다.
-- - 읽기: 로그인한 사용자. 쓰기: 관리자(admin)만. 바뀐 내용은 audit_row() 로 audit_log 에 남는다.
-- - purchase_product_links(발주서 품번 → 제품, planner 도 씀)는 그대로 둔다. 찾는 순서는 별칭표가 먼저다.
-- - 실제 별칭 데이터는 넣지 않는다. 기준정보 화면에서 입력한다.
-- 여러 번 실행해도 결과가 같다.
--
-- 되돌리기:
--   drop trigger if exists audit_product_aliases on product_aliases;
--   drop table if exists product_aliases;
-- =====================================================================

create table if not exists product_aliases (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  alias text not null,                                   -- 입력한 원문 (화면 표시용)
  alias_key text not null,                               -- 비교용 정규화 값: NFKC · 소문자 · 공백 제거
  note text,                                             -- 출처 메모 (예: 발주서 품번, 수불표 품명)
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  constraint product_aliases_alias_not_blank check (btrim(alias) <> '' and alias_key <> '')
);
create unique index if not exists product_aliases_alias_key_idx on product_aliases (alias_key);
create index if not exists product_aliases_product_idx on product_aliases (product_id);

alter table product_aliases enable row level security;
drop policy if exists product_aliases_read on product_aliases;
create policy product_aliases_read on product_aliases for select using (auth.uid() is not null);
drop policy if exists product_aliases_admin_write on product_aliases;
create policy product_aliases_admin_write on product_aliases for all using (app_is_admin()) with check (app_is_admin());
revoke all on product_aliases from anon;
grant select, insert, update, delete on product_aliases to authenticated, service_role;

drop trigger if exists audit_product_aliases on product_aliases;
create trigger audit_product_aliases after insert or update or delete on product_aliases
  for each row execute function audit_row();
-- <<< 0012 끝 ---------------------------------------------------------

-- 시험 준비 (postgres 권한): 시험용 사용자 3명, 지어낸 제품 2개
-- email 을 넣어야 0001 handle_new_user 트리거가 profiles.display_name 을 만든다 (없으면 not null 위반)
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'alias-selftest-a1@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a2', 'alias-selftest-a2@example.invalid'),
  ('00000000-0000-4000-8000-0000000000a3', 'alias-selftest-a3@example.invalid')
on conflict (id) do nothing;
insert into profiles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000a1', 'viewer'),
  ('00000000-0000-4000-8000-0000000000a2', 'planner'),
  ('00000000-0000-4000-8000-0000000000a3', 'admin')
on conflict (user_id) do update set role = excluded.role;
insert into products (id, code, name) values
  ('00000000-0000-4000-8000-0000000000b1', 'TEST-ALIAS-A', '시험용 제품 가나다 1L'),
  ('00000000-0000-4000-8000-0000000000b2', 'TEST-ALIAS-B', '시험용 제품 라마바 2L');

do $$
declare n int;
begin
  -- T1 표·유일 조건·RLS·감사 트리거가 있다
  if to_regclass('public.product_aliases') is null then raise exception 'T1 실패: 표 없음'; end if;
  if not exists (select 1 from pg_indexes where indexname = 'product_aliases_alias_key_idx' and indexdef ilike '%unique%') then raise exception 'T1 실패: 유일 인덱스 없음'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.product_aliases'::regclass) then raise exception 'T1 실패: RLS 꺼짐'; end if;
  if not exists (select 1 from pg_trigger where tgname = 'audit_product_aliases') then raise exception 'T1 실패: 감사 트리거 없음'; end if;
  raise notice 'PASS T1 표·유일 조건·RLS·감사 트리거';
end $$;

-- T2 viewer 는 쓸 수 없다
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
do $$
begin
  begin
    insert into product_aliases (product_id, alias, alias_key) values ('00000000-0000-4000-8000-0000000000b1', '시험 별칭 V', '시험별칭v');
    raise exception 'T2 실패: viewer 가 넣었다';
  exception when insufficient_privilege then
    raise notice 'PASS T2 viewer 쓰기 거부';
  end;
end $$;

-- T3 planner 도 쓸 수 없다 (발주서 연결 표와 달리 관리자 전용)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a2', true);
do $$
begin
  begin
    insert into product_aliases (product_id, alias, alias_key) values ('00000000-0000-4000-8000-0000000000b1', '시험 별칭 P', '시험별칭p');
    raise exception 'T3 실패: planner 가 넣었다';
  exception when insufficient_privilege then
    raise notice 'PASS T3 planner 쓰기 거부';
  end;
end $$;

-- T4 admin 은 넣을 수 있고, 읽을 수 있다
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a3","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a3', true);
do $$
declare n int;
begin
  insert into product_aliases (product_id, alias, alias_key, updated_by)
  values ('00000000-0000-4000-8000-0000000000b1', '시험 별칭 A', '시험별칭a', '00000000-0000-4000-8000-0000000000a3');
  select count(*) into n from product_aliases where alias_key = '시험별칭a';
  if n <> 1 then raise exception 'T4 실패: admin 이 넣은 행이 안 보임 (%건)', n; end if;
  raise notice 'PASS T4 admin 쓰기·읽기';
end $$;

-- T5 같은 별칭(정규화 값)을 다른 제품에 넣으면 거부된다
do $$
begin
  begin
    insert into product_aliases (product_id, alias, alias_key) values ('00000000-0000-4000-8000-0000000000b2', '시험별칭A', '시험별칭a');
    raise exception 'T5 실패: 중복 별칭이 들어갔다';
  exception when unique_violation then
    raise notice 'PASS T5 중복 별칭 거부';
  end;
end $$;

-- T6 viewer 는 읽을 수 있다
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
do $$
declare n int;
begin
  select count(*) into n from product_aliases where alias_key = '시험별칭a';
  if n <> 1 then raise exception 'T6 실패: viewer 가 읽지 못함 (%건)', n; end if;
  raise notice 'PASS T6 viewer 읽기';
end $$;

-- T7 감사 기록이 남았다
reset role;
do $$
begin
  if not exists (select 1 from audit_log where table_name = 'product_aliases' and action = 'INSERT' and diff->'new'->>'alias_key' = '시험별칭a') then
    raise exception 'T7 실패: audit_log 에 기록 없음';
  end if;
  raise notice 'PASS T7 감사 기록';
  raise notice '모든 시험 통과';
end $$;

rollback;
