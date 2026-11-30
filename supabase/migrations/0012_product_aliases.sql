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
