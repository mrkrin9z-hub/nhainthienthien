import { vnMonth } from "./calc.ts";

export const WALLETS = [
  { id: "tien_mat", label: "Tiền mặt" },
  { id: "chuyen_khoan", label: "Chuyển khoản" },
] as const;

export type WalletId = (typeof WALLETS)[number]["id"];

/** Người giữ két sau khi nhân viên nộp tiền mặt. Không phải tài khoản đăng nhập. */
export const SHOP_TILL_ID = "ket";
export const SHOP_TILL_NAME = "Két tiệm";

export const EXPENSE_CATEGORIES = [
  { id: "mat_bang", label: "Mặt bằng" },
  { id: "dien_nuoc", label: "Điện nước" },
  { id: "vat_tu", label: "Vật tư" },
  { id: "muc_in", label: "Mực in" },
  { id: "van_chuyen", label: "Vận chuyển" },
  { id: "nhan_su", label: "Nhân sự" },
  { id: "sua_chua", label: "Sửa chữa" },
  { id: "khac", label: "Khác" },
] as const;

export type ExpenseCategoryId = (typeof EXPENSE_CATEGORIES)[number]["id"];

export function walletLabel(id: string): string {
  return WALLETS.find((item) => item.id === id)?.label ?? "Chưa rõ nguồn";
}

export function categoryLabel(id: string): string {
  return EXPENSE_CATEGORIES.find((item) => item.id === id)?.label ?? (id ? id : "Khác");
}

/** Giá trên phiếu nhập mực là chi phí tháng đó. Không trừ ví — chi tiền mục Mực in mới trừ ví. */
export function inkPurchaseExpense(input: {
  materialName: string;
  packs: number;
  packPrice: number | null;
  at: string;
  by: string;
  note?: string;
}): Omit<CashExpense, "id"> | null {
  if (input.packPrice === null || !(input.packs > 0)) return null;
  const amount = Math.round(input.packs * input.packPrice);
  if (!(amount > 0)) return null;
  return {
    name: `Nhập ${input.materialName}`,
    amount,
    note: input.note?.trim() || `${input.packs} lọ`,
    at: input.at,
    month: vnMonth(input.at),
    category: "muc_in",
    by: input.by,
  };
}

export function walletOfMethod(method: string): WalletId {
  const text = method.trim().toLowerCase();
  if (
    text.includes("chuyển") ||
    text.includes("chuyen") ||
    text.includes("khoản") ||
    text.includes("khoan") ||
    text.includes("ngân") ||
    text.includes("ngan") ||
    text.includes("ví cửa") ||
    text.includes("vi cua") ||
    text.includes("cửa hàng") ||
    text.includes("cua hang") ||
    text === "ck"
  ) {
    return "chuyen_khoan";
  }
  return "tien_mat";
}

export type CashPayment = { at: string; amount: number; method: string; by?: string | null };

export type CashOrder = {
  id: string;
  code: string;
  customerName: string;
  status: string;
  total: number | null;
  depositPaid: number;
  depositMethod: string;
  depositBy?: string | null;
  createdAt: string;
  payments?: CashPayment[];
  isTest?: boolean;
  discount?: number | null;
  shipping?: { customerShip?: number | null; codAmount?: number | null } | null;
};

export type CashExpense = {
  id: string;
  name: string;
  amount: number;
  note: string;
  at: string;
  month: string;
  category?: string;
  wallet?: string;
  by?: string | null;
};

export type CashAdjust = {
  id: string;
  at: string;
  wallet: string;
  amount: number;
  note: string;
};

export type LedgerLine = {
  id: string;
  at: string;
  wallet: WalletId | "";
  amount: number;
  kind: "thu" | "chi" | "dieu_chinh";
  label: string;
  /** Người thu hoặc người ghi chi. Trống là khoản cũ chưa gắn. */
  holder: string;
};

export function depositEvents(order: CashOrder): CashPayment[] {
  if (order.payments && order.payments.length > 0) return order.payments.filter((row) => row.amount > 0);
  if (order.depositPaid > 0) {
    return [{ at: order.createdAt, amount: order.depositPaid, method: order.depositMethod || "Tiền mặt", by: order.depositBy ?? null }];
  }
  return [];
}

type DueOrder = Pick<CashOrder, "total" | "depositPaid" | "status"> & {
  isTest?: boolean;
  discount?: number | null;
  shipping?: { customerShip?: number | null; codAmount?: number | null } | null;
};

/** Số còn phải thu. Đơn hủy thì 0. Giảm giá trừ, tiền giao khách trả thì cộng. */
export function remainOf(order: DueOrder): number | null {
  if (order.status === "huy") return 0;
  if (order.total === null) return null;
  const discount = order.discount ?? 0;
  const ship = order.shipping?.customerShip ?? 0;
  return order.total - discount + ship - order.depositPaid;
}

export function amountDue(order: DueOrder): number | null {
  return remainOf(order);
}

/** COD được tính vào công nợ: không quá số còn lại, đơn hủy và đơn thử thì 0. */
export function codExpected(order: DueOrder): number {
  if (order.status === "huy" || order.isTest) return 0;
  const cod = order.shipping?.codAmount ?? 0;
  if (cod <= 0) return 0;
  const due = remainOf(order);
  if (due === null) return cod;
  return Math.min(cod, Math.max(0, due));
}

export function ordersToCollect(orders: CashOrder[]): CashOrder[] {
  return orders
    .filter((order) => order.status !== "huy" && order.status !== "draft_upload" && order.status !== "upload_error" && !order.isTest)
    .filter((order) => {
      const remain = remainOf(order);
      return remain === null || remain > 0;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function buildLedger(input: { orders: CashOrder[]; expenses: CashExpense[]; adjusts: CashAdjust[] }): LedgerLine[] {
  const lines: LedgerLine[] = [];
  for (const order of input.orders) {
    depositEvents(order).forEach((payment, index) => {
      lines.push({
        id: `${order.id}:${index}`,
        at: payment.at,
        wallet: walletOfMethod(payment.method),
        amount: payment.amount,
        kind: "thu",
        label: `Thu đơn ${order.code}${order.customerName ? ` · ${order.customerName}` : ""}`,
        holder: payment.by ?? "",
      });
    });
  }
  for (const expense of input.expenses) {
    const wallet = expense.wallet === "tien_mat" || expense.wallet === "chuyen_khoan" ? expense.wallet : "";
    lines.push({
      id: expense.id,
      at: expense.at,
      wallet,
      amount: -Math.abs(expense.amount),
      kind: "chi",
      label: expense.name,
      holder: expense.by ?? "",
    });
  }
  for (const adjust of input.adjusts) {
    const wallet = adjust.wallet === "tien_mat" || adjust.wallet === "chuyen_khoan" ? adjust.wallet : "";
    if (!wallet || !adjust.amount) continue;
    lines.push({
      id: adjust.id,
      at: adjust.at,
      wallet,
      amount: adjust.amount,
      kind: "dieu_chinh",
      label: adjust.note || "Điều chỉnh ví",
      holder: "",
    });
  }
  return lines.sort((a, b) => b.at.localeCompare(a.at));
}

export type StoredPayment = {
  id: string;
  at: string;
  amount: number;
  method: string;
  by: string | null;
};

/** Ghi một lần thu. Khoản cọc cũ chưa có dòng riêng thì chèn một dòng tại lúc tạo đơn, rồi mới cộng khoản mới. */
export function appendCollection(
  order: {
    createdAt: string;
    depositPaid: number;
    depositMethod: string;
    depositBy: string | null;
    payments?: StoredPayment[];
  },
  payment: StoredPayment,
  backfillId: string,
): { payments: StoredPayment[]; depositPaid: number; depositMethod: string; depositBy: string | null } {
  const amount = Math.round(payment.amount);
  const method = payment.method.trim() || "Tiền mặt";
  const payments = materializePayments(order, backfillId);
  payments.push({ ...payment, amount, method });
  return summarizePayments(payments);
}

/** Đưa khoản cọc cũ (chỉ có depositPaid) thành mảng payments có id ổn định. */
export function materializePayments(
  order: {
    createdAt: string;
    depositPaid: number;
    depositMethod: string;
    depositBy: string | null;
    payments?: StoredPayment[];
  },
  backfillId: string,
): StoredPayment[] {
  const existing = order.payments ?? [];
  if (existing.length > 0) return existing.map((row) => ({ ...row }));
  if (order.depositPaid > 0) {
    return [
      {
        id: backfillId,
        at: order.createdAt,
        amount: order.depositPaid,
        method: order.depositMethod || "Tiền mặt",
        by: order.depositBy,
      },
    ];
  }
  return [];
}

export function summarizePayments(payments: StoredPayment[]): {
  payments: StoredPayment[];
  depositPaid: number;
  depositMethod: string;
  depositBy: string | null;
} {
  const rows = payments.map((row) => ({ ...row, amount: Math.round(row.amount), method: row.method.trim() || "Tiền mặt" }));
  const last = rows[rows.length - 1];
  return {
    payments: rows,
    depositPaid: rows.reduce((sum, row) => sum + row.amount, 0),
    depositMethod: last?.method ?? "",
    depositBy: last?.by ?? null,
  };
}

/** Sửa một lần thu. Ví cá nhân theo người thu sẽ đổi theo số mới (holderBalances đọc từ payments). */
export function updateCollection(
  order: {
    createdAt: string;
    depositPaid: number;
    depositMethod: string;
    depositBy: string | null;
    payments?: StoredPayment[];
  },
  paymentId: string,
  patch: { amount: number; method: string },
  backfillId: string,
): { payments: StoredPayment[]; depositPaid: number; depositMethod: string; depositBy: string | null } {
  const amount = Math.round(patch.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Số tiền chưa đúng.");
  const payments = materializePayments(order, backfillId);
  const hit = payments.find((row) => row.id === paymentId);
  if (!hit) throw new Error("Không thấy lần thanh toán.");
  hit.amount = amount;
  hit.method = patch.method.trim() || "Tiền mặt";
  return summarizePayments(payments);
}

/** Xóa một lần thu. Số đã cộng ví người thu sẽ bị trừ bù khi đọc lại holderBalances. */
export function removeCollection(
  order: {
    createdAt: string;
    depositPaid: number;
    depositMethod: string;
    depositBy: string | null;
    payments?: StoredPayment[];
  },
  paymentId: string,
  backfillId: string,
): { payments: StoredPayment[]; depositPaid: number; depositMethod: string; depositBy: string | null } {
  const payments = materializePayments(order, backfillId);
  const next = payments.filter((row) => row.id !== paymentId);
  if (next.length === payments.length) throw new Error("Không thấy lần thanh toán.");
  return summarizePayments(next);
}

/** Ngày chi lưu lúc giữa trưa giờ Việt Nam để tháng báo cáo khớp ngày đã chọn. */
export function expenseStamp(ymd: string): { at: string; month: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) throw new Error("Ngày chi chưa đúng.");
  const at = new Date(`${ymd}T12:00:00+07:00`);
  if (Number.isNaN(at.getTime())) throw new Error("Ngày chi chưa đúng.");
  return { at: at.toISOString(), month: vnMonth(at) };
}

export type HolderBalance = {
  staffId: string;
  name: string;
  tien_mat: number;
  chuyen_khoan: number;
};

/** Tiền thu cộng vào ví người bấm thu. Chi trừ ví người ghi chi. Nộp tiền mặt chuyển từ người thu sang két. */
export function holderBalances(input: {
  orders: CashOrder[];
  expenses: CashExpense[];
  staff: { id: string; name: string }[];
  handovers?: { fromId: string; amount: number }[];
}): HolderBalance[] {
  const totals = new Map<string, { tien_mat: number; chuyen_khoan: number }>();
  const touch = (id: string) => {
    const key = id || "";
    const row = totals.get(key) ?? { tien_mat: 0, chuyen_khoan: 0 };
    totals.set(key, row);
    return row;
  };
  for (const order of input.orders) {
    for (const payment of depositEvents(order)) {
      touch(payment.by ?? "")[walletOfMethod(payment.method)] += payment.amount;
    }
  }
  for (const expense of input.expenses) {
    if (expense.wallet !== "tien_mat" && expense.wallet !== "chuyen_khoan") continue;
    touch(expense.by ?? "")[expense.wallet] -= Math.abs(expense.amount);
  }
  for (const handover of input.handovers ?? []) {
    const amount = Math.round(handover.amount);
    if (!amount) continue;
    touch(handover.fromId ?? "").tien_mat -= amount;
    touch(SHOP_TILL_ID).tien_mat += amount;
  }
  const names = new Map(input.staff.map((person) => [person.id, person.name]));
  return [...totals.entries()]
    .filter(([, amounts]) => amounts.tien_mat !== 0 || amounts.chuyen_khoan !== 0)
    .map(([staffId, amounts]) => ({
      staffId,
      name: staffId === SHOP_TILL_ID ? SHOP_TILL_NAME : staffId ? (names.get(staffId) ?? "Người đã nghỉ") : "Chưa gắn người",
      tien_mat: amounts.tien_mat,
      chuyen_khoan: amounts.chuyen_khoan,
    }))
    .sort((a, b) => {
      if (a.staffId === SHOP_TILL_ID) return -1;
      if (b.staffId === SHOP_TILL_ID) return 1;
      return a.name.localeCompare(b.name, "vi");
    });
}

/** Số nộp phải là tiền mặt đang giữ, từng đồng. */
export function handoverError(input: { held: number; amount: number }): string | null {
  if (!Number.isInteger(input.amount) || input.amount <= 0) return "Số tiền nộp chưa đúng.";
  if (input.amount > input.held) return "Số tiền nộp lớn hơn tiền mặt đang giữ.";
  return null;
}

export function walletCards(lines: LedgerLine[], month: string) {
  return WALLETS.map((wallet) => {
    const rows = lines.filter((line) => line.wallet === wallet.id);
    const monthRows = rows.filter((line) => vnMonth(line.at) === month);
    return {
      id: wallet.id,
      label: wallet.label,
      balance: rows.reduce((sum, line) => sum + line.amount, 0),
      inMonth: monthRows.filter((line) => line.amount > 0).reduce((sum, line) => sum + line.amount, 0),
      outMonth: monthRows.filter((line) => line.amount < 0).reduce((sum, line) => sum + Math.abs(line.amount), 0),
    };
  });
}

export function expenseReport(expenses: CashExpense[], month: string) {
  const rows = expenses.filter((row) => row.month === month);
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const byCategory = EXPENSE_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    amount: rows.filter((row) => row.category === category.id).reduce((sum, row) => sum + row.amount, 0),
  })).filter((row) => row.amount > 0);
  const uncategorized = rows.filter((row) => !row.category).reduce((sum, row) => sum + row.amount, 0);
  if (uncategorized > 0) byCategory.push({ id: "", label: "Chưa phân nhóm", amount: uncategorized });
  const byWallet = WALLETS.map((wallet) => ({
    id: wallet.id,
    label: wallet.label,
    amount: rows.filter((row) => row.wallet === wallet.id).reduce((sum, row) => sum + row.amount, 0),
  }));
  const unknown = rows.filter((row) => row.wallet !== "tien_mat" && row.wallet !== "chuyen_khoan").reduce((sum, row) => sum + row.amount, 0);
  return { total, count: rows.length, byCategory, byWallet, unknown };
}
