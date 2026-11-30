/** 제품 별칭표 순수 함수. 이름은 모두 지어낸 것이다 */
import { describe, expect, it } from "vitest";
import { aliasKey, buildAliasIndex, checkNewAlias, findProductByAlias } from "@/lib/products/aliases";

describe("aliasKey", () => {
  it("공백·대소문자·전각/반각을 같게 본다", () => {
    expect(aliasKey("  Ab 12  가나 ")).toBe("ab12가나");
    expect(aliasKey("ＡＢ１２　가나")).toBe("ab12가나");
    expect(aliasKey("ab\t12\n가나")).toBe("ab12가나");
  });
  it("기호는 남긴다 (다른 제품이 같아지지 않게)", () => {
    expect(aliasKey("X-1")).not.toBe(aliasKey("X1"));
    expect(aliasKey("(Y)")).toBe("(y)");
  });
  it("빈 값", () => {
    expect(aliasKey("")).toBe("");
    expect(aliasKey("   ")).toBe("");
    expect(aliasKey(null)).toBe("");
    expect(aliasKey(undefined)).toBe("");
  });
});

describe("findProductByAlias", () => {
  const index = buildAliasIndex([
    { productId: "p1", alias: "ZZ-001" },
    { productId: "p2", alias: "시험 제품 둘" },
    { productId: "p1", alias: "zz-001" }, // 같은 키 두 번: 처음 것만
  ]);

  it("앞에 준 값(품번)부터 찾는다", () => {
    expect(findProductByAlias(["zz-001", "시험 제품 둘"], index)).toBe("p1");
    expect(findProductByAlias(["없는 품번", "시험제품둘"], index)).toBe("p2");
  });
  it("없으면 null, 빈 값은 건너뛴다", () => {
    expect(findProductByAlias(["", null, "모르는 이름"], index)).toBeNull();
    expect(findProductByAlias([], index)).toBeNull();
  });
  it("지금 제품 목록에 없는 제품을 가리키면 무시한다", () => {
    expect(findProductByAlias(["ZZ-001"], index, new Set(["p2"]))).toBeNull();
    expect(findProductByAlias(["ZZ-001", "시험 제품 둘"], index, new Set(["p2"]))).toBe("p2");
  });
});

describe("checkNewAlias", () => {
  const index = buildAliasIndex([{ productId: "p1", alias: "가나 다" }]);
  it("새 별칭이면 키를 준다", () => {
    expect(checkNewAlias(" 라마 ", "p1", index)).toEqual({ ok: true, key: "라마" });
  });
  it("이미 다른 제품에 있으면 그 제품을 알려준다", () => {
    expect(checkNewAlias("가나다", "p2", index)).toEqual({ ok: false, reason: "other-product", productId: "p1" });
  });
  it("같은 제품에 이미 있으면 막는다", () => {
    expect(checkNewAlias("가 나다", "p1", index)).toEqual({ ok: false, reason: "same-product", productId: "p1" });
  });
  it("빈 별칭은 막는다", () => {
    expect(checkNewAlias("  ", "p1", index)).toEqual({ ok: false, reason: "blank" });
  });
});
