/**
 * 0012 마이그레이션과 시험 스크립트(scripts/sql/0012_selftest.sql)가 어긋나지 않는지, 권한·유일 조건이 들어 있는지.
 * SQL 자체는 여기서 실행하지 않는다 (시험 스크립트를 Supabase SQL Editor 에서 돌린다).
 */
import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/0012_product_aliases.sql", "utf8").replace(/\r\n/g, "\n");
const selftest = readFileSync("scripts/sql/0012_selftest.sql", "utf8").replace(/\r\n/g, "\n");

describe("0012 시험 스크립트", () => {
  it("시험 스크립트 안의 0012 본문이 마이그레이션 파일과 똑같다", () => {
    const body = selftest.split("-- >>> 0012 시작")[1]?.split("-- <<< 0012 끝")[0];
    expect(body).toBeDefined();
    const inner = body!.slice(body!.indexOf("\n") + 1).trimEnd();
    expect(inner).toBe(migration.trimEnd());
  });

  it("begin 으로 시작해 rollback 으로 끝나고, 마이그레이션 폴더 밖에 있다", () => {
    const sqlLines = selftest.split("\n").filter((l) => l.trim() && !l.trim().startsWith("--"));
    expect(sqlLines[0].trim()).toBe("begin;");
    expect(sqlLines[sqlLines.length - 1].trim()).toBe("rollback;");
    expect(selftest).toContain("마이그레이션 아님");
    expect(existsSync("supabase/migrations/0012_selftest.sql")).toBe(false);
    expect(selftest).not.toMatch(/^\s*commit\s*;/im);
  });

  it("viewer·planner 쓰기 거부, admin 쓰기, 중복 거부를 시험한다", () => {
    for (const t of ["PASS T2 viewer 쓰기 거부", "PASS T3 planner 쓰기 거부", "PASS T4 admin 쓰기", "PASS T5 중복 별칭 거부"]) expect(selftest).toContain(t);
  });
});

describe("0012 마이그레이션", () => {
  it("다시 실행해도 되게 쓰였다", () => {
    expect(migration).toContain("create table if not exists product_aliases");
    expect(migration).toContain("create unique index if not exists product_aliases_alias_key_idx on product_aliases (alias_key)");
    expect(migration).toContain("drop policy if exists product_aliases_admin_write on product_aliases;");
    expect(migration).toContain("drop trigger if exists audit_product_aliases on product_aliases;");
  });
  it("읽기는 로그인 사용자, 쓰기는 admin 만, 감사 기록", () => {
    expect(migration).toMatch(/for select using \(auth\.uid\(\) is not null\)/);
    expect(migration).toMatch(/for all using \(app_is_admin\(\)\) with check \(app_is_admin\(\)\)/);
    expect(migration).not.toMatch(/app_can_write/);
    expect(migration).toContain("execute function audit_row()");
  });
  it("실제 데이터를 넣지 않는다", () => {
    expect(migration).not.toMatch(/insert\s+into/i);
  });
});

describe("0012 시험 스크립트 준비 단계", () => {
  it("시험 사용자에 email 을 넣는다 (handle_new_user 트리거가 display_name 을 email 로 만든다)", () => {
    expect(selftest).toMatch(/insert into auth\.users \(id, email\) values/);
    expect(selftest).not.toMatch(/insert into auth\.users \(id\) values/);
  });
});
