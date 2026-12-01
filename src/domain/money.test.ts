import assert from "node:assert/strict";
import test from "node:test";

import { appendCollection, buildLedger, expenseReport, expenseStamp, handoverError, holderBalances, inkPurchaseExpense, ordersToCollect, remainOf, removeCollection, SHOP_TILL_ID, updateCollection, walletCards, walletOfMethod, type CashOrder } from "./money.ts";

function order(partial: Partial<CashOrder> & Pick<CashOrder, "id" | "code">): CashOrder {
  return {
    customerName: "An",
    status: "nhan_don",
    total: 100000,
    depositPaid: 0,
    depositMethod: "",
    createdAt: "2026-10-01T05:00:00.000Z",
    ...partial,
  };
}

test("ví đọc hình thức thu", () => {
  assert.equal(walletOfMethod("Tiền mặt"), "tien_mat");
  assert.equal(walletOfMethod("Chuyển khoản"), "chuyen_khoan");
  assert.equal(walletOfMethod("CK"), "chuyen_khoan");
  assert.equal(walletOfMethod(""), "tien_mat");
});

test("cọc cũ là một khoản tại lúc tạo đơn, không cộng đôi khi thu thêm", () => {
  const first = appendCollection(
    { createdAt: "2026-10-01T05:00:00.000Z", depositPaid: 100000, depositMethod: "Tiền mặt", depositBy: "owner", payments: [] },
    { id: "p2", at: "2026-10-18T05:00:00.000Z", amount: 50000, method: "Chuyển khoản", by: "sale" },
    "backfill",
  );
  assert.equal(first.payments.length, 2);
  assert.equal(first.payments[0]?.amount, 100000);
  assert.equal(first.payments[0]?.at, "2026-10-01T05:00:00.000Z");
  assert.equal(first.depositPaid, 150000);

  const second = appendCollection(
    {
      createdAt: "2026-10-01T05:00:00.000Z",
      depositPaid: 150000,
      depositMethod: "Chuyển khoản",
      depositBy: "sale",
      payments: first.payments,
    },
    { id: "p3", at: "2026-10-18T06:00:00.000Z", amount: 20000, method: "Tiền mặt", by: "sale" },
    "ignored",
  );
  assert.equal(second.payments.length, 3);
  assert.equal(second.payments.filter((row) => row.id === "backfill").length, 1);
  assert.equal(second.depositPaid, 170000);
});

test("sửa và xóa lần thu cập nhật tổng và trừ bù ví người thu", () => {
  const base = {
    createdAt: "2026-10-01T05:00:00.000Z",
    depositPaid: 0,
    depositMethod: "",
    depositBy: null as string | null,
    payments: [
      { id: "p1", at: "2026-10-01T05:00:00.000Z", amount: 100000, method: "Tiền mặt", by: "sale" },
      { id: "p2", at: "2026-10-02T05:00:00.000Z", amount: 50000, method: "Chuyển khoản", by: "sale" },
    ],
  };
  const edited = updateCollection(base, "p1", { amount: 80000, method: "Tiền mặt" }, "bf");
  assert.equal(edited.depositPaid, 130000);
  assert.equal(edited.payments.find((row) => row.id === "p1")?.amount, 80000);

  const removed = removeCollection({ ...base, depositPaid: 150000, payments: base.payments }, "p2", "bf");
  assert.equal(removed.depositPaid, 100000);
  assert.equal(removed.payments.length, 1);

  const holders = holderBalances({
    orders: [
      order({
        id: "o1",
        code: "TT1",
        depositPaid: removed.depositPaid,
        depositMethod: removed.depositMethod,
        depositBy: removed.depositBy,
        payments: removed.payments,
      }),
    ],
    expenses: [],
    staff: [{ id: "sale", name: "Sale" }],
  });
  assert.equal(holders.find((row) => row.staffId === "sale")?.tien_mat, 100000);
});

test("đơn cần thu bỏ đơn hủy và đơn đã đủ tiền", () => {
  const rows = ordersToCollect([
    order({ id: "a", code: "A", status: "huy", depositPaid: 0 }),
    order({ id: "b", code: "B", depositPaid: 100000 }),
    order({ id: "c", code: "C", depositPaid: 40000, createdAt: "2026-10-02T05:00:00.000Z" }),
    order({ id: "d", code: "D", total: null, createdAt: "2026-10-03T05:00:00.000Z" }),
    order({ id: "e", code: "E", status: "draft_upload" }),
    order({ id: "f", code: "F", isTest: true, depositPaid: 0 }),
  ]);
  assert.deepEqual(rows.map((row) => row.code), ["D", "C"]);
});

test("remainOf cộng phí giao khách trả và trừ cọc", () => {
  assert.equal(
    remainOf({
      total: 100000,
      depositPaid: 50000,
      status: "nhan_don",
      discount: 0,
      shipping: { customerShip: 25000 },
    }),
    75000,
  );
  assert.equal(remainOf({ total: 100000, depositPaid: 0, status: "huy" }), 0);
});

test("sổ ví cộng thu, trừ chi và giữ điều chỉnh", () => {
  const lines = buildLedger({
    orders: [order({ id: "o1", code: "TT1", depositPaid: 80000, depositMethod: "Chuyển khoản", createdAt: "2026-10-10T05:00:00.000Z" })],
    expenses: [
      { id: "e1", name: "Giấy", amount: 30000, note: "", at: "2026-10-11T05:00:00.000Z", month: "2026-10", category: "vat_tu", wallet: "tien_mat" },
      { id: "e2", name: "Cũ", amount: 5000, note: "", at: "2026-09-11T05:00:00.000Z", month: "2026-09" },
    ],
    adjusts: [{ id: "a1", at: "2026-10-12T05:00:00.000Z", wallet: "tien_mat", amount: 10000, note: "Đếm két" }],
  });
  const cards = walletCards(lines, "2026-10");
  const cash = cards.find((card) => card.id === "tien_mat");
  const bank = cards.find((card) => card.id === "chuyen_khoan");
  assert.equal(cash?.balance, -20000);
  assert.equal(cash?.inMonth, 10000);
  assert.equal(cash?.outMonth, 30000);
  assert.equal(bank?.balance, 80000);
  assert.equal(bank?.inMonth, 80000);
});

test("báo cáo không cộng khoản chưa nhóm vào Khác", () => {
  const report = expenseReport(
    [
      { id: "1", name: "A", amount: 100000, note: "", at: "", month: "2026-10" },
      { id: "2", name: "B", amount: 50000, note: "", at: "", month: "2026-10", category: "khac", wallet: "tien_mat" },
      { id: "3", name: "C", amount: 20000, note: "", at: "", month: "2026-10", category: "vat_tu", wallet: "chuyen_khoan" },
      { id: "4", name: "D", amount: 999, note: "", at: "", month: "2026-09", category: "vat_tu" },
    ],
    "2026-10",
  );
  assert.equal(report.total, 170000);
  assert.equal(report.byCategory.find((row) => row.id === "khac")?.amount, 50000);
  assert.equal(report.byCategory.find((row) => row.label === "Chưa phân nhóm")?.amount, 100000);
  assert.equal(report.byWallet.find((row) => row.id === "tien_mat")?.amount, 50000);
  assert.equal(report.unknown, 100000);
});

test("thu vào ví người thu và chi trừ ví người ghi", () => {
  const rows = holderBalances({
    orders: [
      order({
        id: "o",
        code: "TT",
        depositPaid: 100000,
        depositMethod: "Tiền mặt",
        depositBy: "sale",
        payments: [
          { at: "2026-10-10T05:00:00.000Z", amount: 80000, method: "Tiền mặt", by: "sale" },
          { at: "2026-10-11T05:00:00.000Z", amount: 20000, method: "Chuyển khoản", by: "owner" },
        ],
      }),
    ],
    expenses: [{ id: "e", name: "Giấy", amount: 30000, note: "", at: "", month: "2026-10", category: "vat_tu", wallet: "tien_mat", by: "owner" }],
    staff: [
      { id: "sale", name: "Lan" },
      { id: "owner", name: "Chủ" },
    ],
  });
  assert.equal(rows.find((row) => row.staffId === "sale")?.tien_mat, 80000);
  assert.equal(rows.find((row) => row.staffId === "owner")?.chuyen_khoan, 20000);
  assert.equal(rows.find((row) => row.staffId === "owner")?.tien_mat, -30000);
  const legacy = holderBalances({
    orders: [order({ id: "old", code: "OLD", depositPaid: 15000, depositMethod: "Tiền mặt", depositBy: "sale" })],
    expenses: [],
    staff: [{ id: "sale", name: "Lan" }],
  });
  assert.equal(legacy.find((row) => row.staffId === "sale")?.tien_mat, 15000);
});

test("nộp tiền mặt chuyển từ người thu sang két, ví cửa hàng không thêm dòng", () => {
  const orders = [
    order({
      id: "o",
      code: "TT",
      depositPaid: 80000,
      depositMethod: "Tiền mặt",
      depositBy: "sale",
      payments: [{ at: "2026-10-10T05:00:00.000Z", amount: 80000, method: "Tiền mặt", by: "sale" }],
    }),
  ];
  const staff = [{ id: "sale", name: "Lan" }];
  const before = holderBalances({ orders, expenses: [], staff });
  assert.equal(before.find((row) => row.staffId === "sale")?.tien_mat, 80000);
  assert.equal(handoverError({ held: 80000, amount: 30000 }), null);
  assert.match(handoverError({ held: 80000, amount: 90000 }) ?? "", /lớn hơn/);
  assert.match(handoverError({ held: 80000, amount: 0 }) ?? "", /chưa đúng/);
  const after = holderBalances({
    orders,
    expenses: [],
    staff,
    handovers: [{ fromId: "sale", amount: 30000 }],
  });
  assert.equal(after.find((row) => row.staffId === "sale")?.tien_mat, 50000);
  assert.equal(after.find((row) => row.staffId === SHOP_TILL_ID)?.tien_mat, 30000);
  assert.equal(after[0]?.staffId, SHOP_TILL_ID);
  const lines = buildLedger({ orders, expenses: [], adjusts: [] });
  assert.equal(walletCards(lines, "2026-10").find((card) => card.id === "tien_mat")?.balance, 80000);
});

test("nhập mực theo lọ vào chi phí tháng, không trừ ví", () => {
  const bought = inkPurchaseExpense({
    materialName: "Mực màu 1",
    packs: 2,
    packPrice: 5000,
    at: "2026-10-24T10:00:00.000Z",
    by: "owner",
    note: "",
  });
  assert.ok(bought);
  assert.equal(bought.name, "Nhập Mực màu 1");
  assert.equal(bought.amount, 10000);
  assert.equal(bought.category, "muc_in");
  assert.equal(bought.month, "2026-10");
  assert.equal(bought.note, "2 lọ");
  assert.equal("wallet" in bought && bought.wallet, false);
  assert.equal(inkPurchaseExpense({ materialName: "Mực màu 1", packs: 1, packPrice: null, at: "2026-10-24T10:00:00.000Z", by: "owner" }), null);
  assert.equal(inkPurchaseExpense({ materialName: "Mực màu 1", packs: 1, packPrice: 0, at: "2026-10-24T10:00:00.000Z", by: "owner" }), null);
  const report = expenseReport(
    [
      { id: "e1", ...bought },
      { id: "e2", name: "Mực in tháng", amount: 1000, note: "", at: "2026-10-24T11:00:00.000Z", month: "2026-10", category: "muc_in", wallet: "tien_mat", by: "owner" },
    ],
    "2026-10",
  );
  assert.equal(report.total, 11000);
  assert.equal(report.byCategory.find((row) => row.id === "muc_in")?.label, "Mực in");
  assert.equal(report.byCategory.find((row) => row.id === "muc_in")?.amount, 11000);
  assert.equal(report.byWallet.find((row) => row.id === "tien_mat")?.amount, 1000);
  assert.equal(report.unknown, 10000);
});

test("ngày chi giữa trưa giờ Việt Nam", () => {
  const stamp = expenseStamp("2026-10-18");
  assert.equal(stamp.month, "2026-10");
  assert.equal(stamp.at, "2026-10-18T05:00:00.000Z");
  assert.throws(() => expenseStamp("18/10/2026"), /Ngày chi chưa đúng/);
});
