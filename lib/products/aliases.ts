/**
 * 제품 별칭표 (product_aliases) · 순수 함수, DB 접근 없음.
 *
 * 같은 제품이 자료마다 다른 이름·품번으로 들어온다. "이 이름·품번은 이 제품이다"를 별칭표에 적어 두고,
 * 제품을 찾는 곳이 별칭표를 먼저 본다. 별칭표에 없으면 지금까지의 방법을 그대로 쓴다.
 *
 * 기존 정규화 함수를 쓰지 않는 이유
 *  - lib/excel/common.ts normalizeName: 제품 코드 RP-… 해시(productCodeFor)가 이 함수에 묶여 있어 바꿀 수 없다.
 *    또 NFC 라 전각/반각을 같게 보지 않고, 낱말 사이 공백을 남긴다.
 *  - lib/purchase-request/normalize.ts 의 normalize: 열 제목 매칭용이고 밖으로 내보내지 않는다.
 *    '-'·'_'·괄호까지 지워서, 제품 이름에서는 서로 다른 제품이 같아질 수 있다.
 */

/**
 * 별칭 비교 키: NFKC(전각/반각·호환 문자 통일) → 소문자 → 모든 공백 제거.
 * 기호('-', '_', '#', 괄호 등)는 남긴다. 빈 값이면 "".
 */
export function aliasKey(raw: string | null | undefined): string {
  return (raw ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export interface ProductAlias {
  productId: string;
  alias: string;
}

/** 별칭 목록 → 키별 제품 id. 같은 키가 여러 번 나오면(DB 에서는 막히지만) 처음 것만 쓴다 */
export function buildAliasIndex(aliases: ProductAlias[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const a of aliases) {
    const key = aliasKey(a.alias);
    if (key && !index.has(key)) index.set(key, a.productId);
  }
  return index;
}

/**
 * 이름·품번 후보들로 별칭표에서 제품을 찾는다. 앞에 준 값부터 본다(보통 품번 → 이름).
 * 별칭이 가리키는 제품이 지금 목록(knownIds)에 없으면 무시한다. 못 찾으면 null.
 */
export function findProductByAlias(
  values: (string | null | undefined)[],
  index: Map<string, string>,
  knownIds?: Set<string>,
): string | null {
  for (const v of values) {
    const key = aliasKey(v);
    if (!key) continue;
    const id = index.get(key);
    if (id && (!knownIds || knownIds.has(id))) return id;
  }
  return null;
}

export type AliasCheck =
  | { ok: true; key: string }
  | { ok: false; reason: "blank" }
  | { ok: false; reason: "same-product"; productId: string }
  | { ok: false; reason: "other-product"; productId: string };

/** 새 별칭을 넣어도 되는지. 이미 다른(또는 같은) 제품에 쓰였으면 그 제품 id 를 알려준다 */
export function checkNewAlias(alias: string, productId: string, index: Map<string, string>): AliasCheck {
  const key = aliasKey(alias);
  if (!key) return { ok: false, reason: "blank" };
  const owner = index.get(key);
  if (owner === productId) return { ok: false, reason: "same-product", productId: owner };
  if (owner) return { ok: false, reason: "other-product", productId: owner };
  return { ok: true, key };
}
