/** 별칭표를 붙인 곳: 발주서 → 주문 제안, 주문 엑셀 업로드. 별칭이 없으면 예전과 같아야 한다. 이름은 지어낸 것 */
import { describe, expect, it } from "vitest";
import { suggestPurchaseLinks, type PurchaseItemForOrder } from "@/lib/orders/from-purchase";
import { matchOrderProduct } from "@/lib/excel/orders";
import { buildAliasIndex } from "@/lib/products/aliases";

const PRODUCTS = [
  { id: "pa", code: "RP-AAAA0001", name: "시험 병 가 1L" },
  { id: "pb", code: "RP-BBBB0002", name: "시험 병 나 2L" },
];
const item = (line: number, over: Partial<PurchaseItemForOrder> = {}): PurchaseItemForOrder => ({
  line, productCode: "QX-100", productName: "모르는 이름", quantity: 10, requestedDate: null, customer: "", note: "", ...over,
});
const index = buildAliasIndex([
  { productId: "pa", alias: "QX-100" },
  { productId: "pb", alias: "시험병나 2리터" },
  { productId: "gone", alias: "지워진 제품 별칭" },
]);

describe("발주서 → 주문 제품 제안 + 별칭표", () => {
  it("별칭표가 저장된 연결보다 먼저 (품번 공백·대소문자 무시)", () => {
    const s = suggestPurchaseLinks([item(1, { productCode: " qx-100 " })], PRODUCTS, { "QX-100": "pb" }, index);
    expect(s[1]).toEqual({ productId: "pa", source: "alias" });
  });
  it("품번이 별칭에 없으면 품명으로도 찾는다", () => {
    const s = suggestPurchaseLinks([item(1, { productCode: "ZZ", productName: "시험병나2리터" })], PRODUCTS, {}, index);
    expect(s[1]).toEqual({ productId: "pb", source: "alias" });
  });
  it("별칭표에 없으면 예전 순서 그대로 (저장된 연결)", () => {
    const s = suggestPurchaseLinks([item(1, { productCode: "ZZ-9" })], PRODUCTS, { "ZZ-9": "pb" }, index);
    expect(s[1]).toEqual({ productId: "pb", source: "saved" });
  });
  it("별칭이 지금 없는 제품을 가리키면 무시", () => {
    const s = suggestPurchaseLinks([item(1, { productCode: "", productName: "지워진 제품 별칭" })], PRODUCTS, {}, index);
    expect(s[1].source).not.toBe("alias");
  });
  it("별칭표를 주지 않으면 예전과 같다", () => {
    const withEmpty = suggestPurchaseLinks([item(1)], PRODUCTS, { "QX-100": "pb" }, new Map());
    const without = suggestPurchaseLinks([item(1)], PRODUCTS, { "QX-100": "pb" });
    expect(withEmpty).toEqual(without);
    expect(without[1]).toEqual({ productId: "pb", source: "saved" });
  });
});

describe("주문 엑셀 업로드 제품 찾기 + 별칭표", () => {
  it("별칭(품번)으로 찾는다", () => {
    expect(matchOrderProduct({ itemCode: "qx-100", productName: "모르는 이름" }, PRODUCTS, index)).toBe("pa");
  });
  it("별칭(품명)으로 찾는다", () => {
    expect(matchOrderProduct({ itemCode: null, productName: "시험병나 2리터" }, PRODUCTS, index)).toBe("pb");
  });
  it("별칭에 없으면 예전처럼 코드 → 이름", () => {
    expect(matchOrderProduct({ itemCode: "rp-bbbb0002", productName: "x" }, PRODUCTS, index)).toBe("pb");
    expect(matchOrderProduct({ itemCode: null, productName: " 시험 병 가  1L " }, PRODUCTS, index)).toBe("pa");
    expect(matchOrderProduct({ itemCode: "없음", productName: "없음" }, PRODUCTS, index)).toBeNull();
  });
});
