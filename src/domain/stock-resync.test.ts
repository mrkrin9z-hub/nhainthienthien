import assert from "node:assert/strict";
import test from "node:test";

import { resyncOrderStockForItems, syncOrderStock } from "./stock.ts";
import type { Order, ShopState } from "./types.ts";

test("resyncOrderStockForItems hoàn theo dòng cũ rồi trừ theo dòng mới", () => {
  const state = {
    materials: [
      { id: "tui", name: "Túi", unit: "cái", packSize: 1, packPrice: 500, stock: 20 },
      { id: "tem", name: "Tem", unit: "cái", packSize: 1, packPrice: 100, stock: 50 },
    ],
    boms: [
      { id: "b1", skuId: "TG", materialId: "tui", phase: "print", scope: "sheet", qty: 1, formula: "manual" },
      { id: "b2", skuId: "TG", materialId: "tem", phase: "pack", scope: "order", qty: 1, formula: "manual" },
      { id: "b3", skuId: "NX", materialId: "tui", phase: "print", scope: "sheet", qty: 2, formula: "manual" },
    ],
    skus: [
      { id: "TG", code: "TG", sheets: 1, widthCm: 13, heightCm: 18 },
      { id: "NX", code: "NX", sheets: 1, widthCm: 12, heightCm: 25 },
    ],
    movements: [],
    groups: [],
  } as unknown as ShopState;

  const order = {
    id: "o1",
    code: "DH0001",
    channel: "facebook",
    fulfillment: "delivery",
    items: [{ skuId: "TG", quantity: 2, skuCode: "TG", name: "TG", unitPrice: 1, lineTotal: 2 }],
    printDeducted: false,
    packDeducted: false,
    stockWarning: "",
    status: "in",
  } as Order;

  syncOrderStock(state, order, "in", "sx");
  assert.equal(order.printDeducted, true);
  assert.equal(state.materials[0]?.stock, 18); // 20 - 2

  // Đổi sang NX ×1: hoàn 2 túi TG, trừ 2 túi NX (qty 1 × 2)
  order.items = [{ skuId: "NX", quantity: 1, skuCode: "NX", name: "NX", unitPrice: 1, lineTotal: 1 } as Order["items"][number]];
  resyncOrderStockForItems(state, order, "sx");
  assert.equal(order.printDeducted, true);
  assert.equal(state.materials[0]?.stock, 18); // 18 + 2 - 2 = 18
  assert.ok(state.movements.some((move) => move.reason === "Hoàn kho khi lùi khỏi bước in" && move.qty === 2));
  assert.ok(state.movements.some((move) => move.reason === "Trừ kho khi vào bước in" && move.qty === -2 && move.materialId === "tui"));
});

test("resync tăng số lượng trên đơn đã in: hoàn rồi trừ đúng chênh", () => {
  const state = {
    materials: [{ id: "tui", name: "Túi", unit: "cái", packSize: 1, packPrice: 500, stock: 10 }],
    boms: [{ id: "b1", skuId: "TG", materialId: "tui", phase: "print", scope: "sheet", qty: 1, formula: "manual" }],
    skus: [{ id: "TG", code: "TG", sheets: 1, widthCm: 13, heightCm: 18 }],
    movements: [],
    groups: [],
  } as unknown as ShopState;

  const order = {
    id: "o2",
    code: "DH0002",
    channel: "facebook",
    fulfillment: "delivery",
    items: [{ skuId: "TG", quantity: 1, skuCode: "TG", name: "TG", unitPrice: 1, lineTotal: 1 }],
    printDeducted: false,
    packDeducted: false,
    stockWarning: "",
    status: "dong_goi",
  } as Order;

  syncOrderStock(state, order, "dong_goi", "sx");
  assert.equal(order.printDeducted, true);
  assert.equal(state.materials[0]?.stock, 9);

  order.items = [{ skuId: "TG", quantity: 3, skuCode: "TG", name: "TG", unitPrice: 1, lineTotal: 3 } as Order["items"][number]];
  resyncOrderStockForItems(state, order, "sx");
  assert.equal(order.printDeducted, true);
  assert.equal(state.materials[0]?.stock, 7); // hoàn 1 rồi trừ 3
});

test("resync đổi giao ↔ lấy tại tiệm: tem pack chỉ trừ khi giao", () => {
  const state = {
    materials: [
      { id: "tui", name: "Túi", unit: "cái", packSize: 1, packPrice: 500, stock: 10 },
      { id: "tem", name: "Tem", unit: "cái", packSize: 1, packPrice: 100, stock: 10 },
    ],
    boms: [
      { id: "b1", skuId: "TG", materialId: "tui", phase: "print", scope: "sheet", qty: 1, formula: "manual" },
      { id: "b2", skuId: "TG", materialId: "tem", phase: "pack", scope: "parcel", qty: 1, formula: "manual" },
    ],
    skus: [{ id: "TG", code: "TG", sheets: 1, widthCm: 13, heightCm: 18 }],
    movements: [],
    groups: [],
  } as unknown as ShopState;

  const order = {
    id: "o3",
    code: "DH0003",
    channel: "tai_tiem",
    fulfillment: "delivery",
    items: [{ skuId: "TG", quantity: 1, skuCode: "TG", name: "TG", unitPrice: 1, lineTotal: 1 }],
    printDeducted: false,
    packDeducted: false,
    stockWarning: "",
    status: "giao",
  } as Order;

  syncOrderStock(state, order, "giao", "sx");
  assert.equal(order.printDeducted, true);
  assert.equal(order.packDeducted, true);
  assert.equal(state.materials.find((row) => row.id === "tem")?.stock, 9);

  order.fulfillment = "pickup";
  resyncOrderStockForItems(state, order, "sx");
  assert.equal(state.materials.find((row) => row.id === "tem")?.stock, 10);
  assert.equal(order.packDeducted, true);
});
