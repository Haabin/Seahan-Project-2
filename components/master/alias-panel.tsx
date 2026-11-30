"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { addProductAlias, deleteProductAlias } from "@/lib/actions/master";
import { ProductCombobox } from "@/components/product-combobox";
import { Button, cx, inputSmClass } from "@/components/ui";
import { aliasKey, buildAliasIndex, checkNewAlias } from "@/lib/products/aliases";
import { fmtDateTime } from "@/lib/format";

export interface AliasRow {
  id: string;
  productId: string;
  alias: string;
  note: string | null;
  updatedAt: string;
}

/**
 * 기준정보 「제품 별칭」 탭. "이 이름·품번은 이 제품이다"를 적어 둔다.
 * 발주서 → 주문 보내기, 주문 엑셀 업로드가 이 표를 먼저 본다.
 * 쓰기는 관리자(admin)만 (DB RLS 도 같다). canEdit 이 false 면 읽기만.
 */
export function AliasPanel({
  products,
  aliases,
  missing,
  canEdit,
}: {
  products: { id: string; code: string; name: string }[];
  aliases: AliasRow[];
  /** product_aliases 표가 없음 (0012 적용 전) */
  missing: boolean;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [productId, setProductId] = useState("");
  const [alias, setAlias] = useState("");
  const [note, setNote] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p] as const)), [products]);
  const index = useMemo(() => buildAliasIndex(aliases), [aliases]);

  // 입력하는 동안 미리 알려준다 (최종 확인은 서버와 DB 유일 조건)
  const precheck = productId && alias.trim() ? checkNewAlias(alias, productId, index) : null;
  const precheckText =
    precheck && !precheck.ok && precheck.reason !== "blank"
      ? precheck.reason === "same-product"
        ? "이미 이 제품에 있는 별칭입니다"
        : `이미 「${productById.get(precheck.productId)?.name ?? "다른 제품"}」 제품에 쓰인 별칭입니다`
      : "";

  const shown = useMemo(() => {
    const k = aliasKey(q);
    const rows = aliases.map((a) => ({ ...a, product: productById.get(a.productId) }));
    const filtered = k
      ? rows.filter((r) => aliasKey(r.alias).includes(k) || aliasKey(r.product?.name).includes(k) || aliasKey(r.product?.code).includes(k))
      : rows;
    return filtered.sort((a, b) => (a.product?.name ?? "").localeCompare(b.product?.name ?? "", "ko") || a.alias.localeCompare(b.alias, "ko"));
  }, [aliases, productById, q]);

  async function run(fn: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, okText: string, after?: () => void) {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error });
    if (r.ok) {
      after?.();
      router.refresh();
    }
    setTimeout(() => setMsg(null), 3000);
  }

  if (missing) {
    return (
      <p className="text-xs text-warn" data-testid="alias-missing">
        제품 별칭 표가 아직 없습니다. 마이그레이션 0012(product_aliases)를 적용하면 이 탭을 쓸 수 있습니다. 적용 전에도 다른 화면은 예전처럼 동작합니다.
      </p>
    );
  }

  return (
    <div className="text-xs" data-testid="alias-panel">
      <p className="mb-2 text-text-muted">
        같은 제품이 자료마다 다른 이름·품번으로 들어올 때 「이 이름·품번은 이 제품」이라고 적어 둡니다. 비교할 때 공백·대소문자·전각/반각은 무시합니다. 한 별칭은 한 제품에만 쓸 수 있습니다.
        발주서 「주문으로 보내기」와 주문 엑셀 업로드가 이 표를 먼저 봅니다.
      </p>

      {canEdit ? (
        <div className="mb-3 flex flex-wrap items-end gap-2 rounded-[var(--radius-sm)] border border-border p-2">
          <div className="w-72">
            <ProductCombobox products={products} value={productId} onChange={setProductId} label="제품" />
          </div>
          <label className="flex flex-col gap-0.5">
            <span className="text-text-muted">별칭 (이름 또는 품번)</span>
            <input className={`${inputSmClass} w-56`} value={alias} onChange={(e) => setAlias(e.target.value)} data-testid="alias-input" />
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="text-text-muted">메모 (출처 등, 선택)</span>
            <input className={`${inputSmClass} w-48`} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <Button size="sm" variant="primary"
            disabled={busy || !productId || !alias.trim() || Boolean(precheckText)}
            onClick={() => run(() => addProductAlias({ productId, alias, note }), "별칭 추가됨", () => { setAlias(""); setNote(""); })}
          >
            추가
          </Button>
          {precheckText ? <span className="text-danger" data-testid="alias-conflict">{precheckText}</span> : null}
          {msg ? <span className={cx(msg.ok ? "text-ok" : "text-danger")}>{msg.text}</span> : null}
        </div>
      ) : (
        <p className="mb-2 text-text-muted">관리자만 별칭을 추가·삭제할 수 있습니다.</p>
      )}

      <div className="mb-2 flex items-center gap-2">
        <input className={`${inputSmClass} w-64`} placeholder="별칭·제품명·코드 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="text-text-muted">{shown.length}개</span>
      </div>
      <div className="overflow-auto" style={{ maxHeight: "calc(100vh - 340px)" }}>
        <table className="w-full max-w-4xl">
          <thead className="text-left text-text-muted">
            <tr>
              <th className="border-b border-border px-2 py-1.5 font-semibold">별칭</th>
              <th className="border-b border-border px-2 py-1.5 font-semibold">제품</th>
              <th className="border-b border-border px-2 py-1.5 font-semibold">코드</th>
              <th className="border-b border-border px-2 py-1.5 font-semibold">메모</th>
              <th className="border-b border-border px-2 py-1.5 font-semibold">수정</th>
              {canEdit ? <th className="border-b border-border px-2 py-1.5" /> : null}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={canEdit ? 6 : 5} className="px-2 py-3 text-text-muted">등록된 별칭이 없습니다.</td>
              </tr>
            ) : (
              shown.map((r) => (
                <tr key={r.id} className="hover:bg-bg-muted">
                  <td className="border-b border-border px-2 py-1 font-medium">{r.alias}</td>
                  <td className="border-b border-border px-2 py-1">{r.product?.name ?? "(없는 제품)"}</td>
                  <td className="border-b border-border px-2 py-1 text-text-muted">{r.product?.code ?? ""}</td>
                  <td className="border-b border-border px-2 py-1 text-text-muted">{r.note ?? ""}</td>
                  <td className="border-b border-border px-2 py-1 text-text-muted">{fmtDateTime(r.updatedAt)}</td>
                  {canEdit ? (
                    <td className="border-b border-border px-2 py-1 text-right">
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => deleteProductAlias(r.id), "별칭 삭제됨")}>
                        삭제
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
