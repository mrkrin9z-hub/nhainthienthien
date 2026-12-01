/** Phí ship dự kiến theo chính sách công khai. Tiệm vẫn xác nhận lại trên đơn. */
export type ShipLine = { width: number | null; height: number | null; amount: number };

export type ShipPolicy = {
  smallFee: number;
  largeFee: number;
  smallFreeFrom: number;
  largeFreeFrom: number;
  largeMinCm: number;
};

/** Chính sách mặc định 13/11/2026 — có thể ghi đè trong Cài đặt vận hành. */
export const DEFAULT_SHIP_POLICY: ShipPolicy = {
  smallFee: 25_000,
  largeFee: 30_000,
  smallFreeFrom: 300_000,
  largeFreeFrom: 450_000,
  largeMinCm: 75,
};

export function resolveShipPolicy(input?: Partial<ShipPolicy> | null): ShipPolicy {
  return {
    smallFee: Number.isFinite(input?.smallFee) ? Math.max(0, Math.round(input!.smallFee!)) : DEFAULT_SHIP_POLICY.smallFee,
    largeFee: Number.isFinite(input?.largeFee) ? Math.max(0, Math.round(input!.largeFee!)) : DEFAULT_SHIP_POLICY.largeFee,
    smallFreeFrom: Number.isFinite(input?.smallFreeFrom) ? Math.max(0, Math.round(input!.smallFreeFrom!)) : DEFAULT_SHIP_POLICY.smallFreeFrom,
    largeFreeFrom: Number.isFinite(input?.largeFreeFrom) ? Math.max(0, Math.round(input!.largeFreeFrom!)) : DEFAULT_SHIP_POLICY.largeFreeFrom,
    largeMinCm: Number.isFinite(input?.largeMinCm) ? Math.max(1, Math.round(input!.largeMinCm!)) : DEFAULT_SHIP_POLICY.largeMinCm,
  };
}

export function isLargeSize(width: number | null, height: number | null, policy: ShipPolicy = DEFAULT_SHIP_POLICY): boolean {
  return Math.max(width ?? 0, height ?? 0) >= policy.largeMinCm;
}

export function needsDeposit(lines: ShipLine[]): boolean {
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  return subtotal >= 300_000 || lines.some((l) => Math.max(l.width ?? 0, l.height ?? 0) >= 60);
}

export function shipEstimate(
  lines: ShipLine[],
  fulfillment: "pickup" | "delivery",
  policyInput?: Partial<ShipPolicy> | null,
): { fee: number; freeFrom: number; base: number } {
  const policy = resolveShipPolicy(policyInput);
  const large = lines.some((l) => isLargeSize(l.width, l.height, policy));
  const base = large ? policy.largeFee : policy.smallFee;
  const freeFrom = large ? policy.largeFreeFrom : policy.smallFreeFrom;
  if (fulfillment === "pickup" || lines.length === 0) return { fee: 0, freeFrom, base };
  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  return { fee: subtotal >= freeFrom ? 0 : base, freeFrom, base };
}

/** Số tiền còn thiếu để đạt mốc freeship (0 = đã đủ). */
export function freeshipRemain(subtotal: number, freeFrom: number): number {
  const gap = Math.round(freeFrom) - Math.round(subtotal);
  return gap > 0 ? gap : 0;
}

export function discountPercent(price: number | null, list: number | null | undefined): number | null {
  if (price == null || list == null || list <= price) return null;
  const pct = Math.round(((list - price) / list) * 100);
  return pct > 0 ? pct : null;
}
