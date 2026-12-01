import { ensureChecklistTasks } from "./checklists.ts";
import { ensureMoHome } from "./mohome.ts";
import { ensureWaste } from "./waste.ts";
import { applyDeskSheetCosts, applyDeskSupplies } from "./desk-supply.ts";
import { ensureGroupSupplies, ensureInkExpenseModel, ensureInkMillilitres } from "./group-supply.ts";
import { ensureOrgCollections } from "./org-desk.ts";
import {
  applyApprovedHr,
  applyFeeSettings,
  channelPriceFor,
  confirmedComboNote,
  DESK_PRODUCT_DESCRIPTION,
  DESK_PRODUCT_NAME,
  masterByCode,
  MIN_STOCK_20261022,
} from "./price-import.ts";
import { repairMojibake } from "./text-repair.ts";
import { applyOrderDesk } from "./order-desk.ts";
import { tiktokPriceFor } from "./tiktok-price.ts";
import type { BomLine, ChannelPrice, Material, NotifyPrefs, Order, Role, RoleModules, SePayConfig, ServicePackage, Settings, Sku } from "./types.ts";

const LEGACY_ANH_THO = "Miễn phí khôi phục, thay áo, đổi nền. Không giới hạn số lần sửa.";
const NEXT_ANH_THO = "Hỗ trợ chỉnh sửa ảnh cơ bản.";
const GLOSS_NAME = DESK_PRODUCT_NAME;
const PREVIOUS_GLOSS_NAME = "Ảnh ép gỗ tráng gương bo viền";
const WOOD_NAME = "Ảnh ép gỗ tráng gương";
const LEGACY_GLOSS_NAMES = ["Ảnh tráng gương bo viền", "Ảnh tráng gương", PREVIOUS_GLOSS_NAME, WOOD_NAME] as const;
const LEGACY_SMALLER_SIZES = "nằm ở ảnh tráng gương";
const NEXT_SMALLER_SIZES = "nằm ở ảnh ép gỗ tráng gương để bàn";
const OLD_GLOSS_DESCRIPTION = "Để bàn với khổ từ 20×30 trở xuống có chân dựng. Từ 30×45 có móc treo tường.";
const PREVIOUS_GLOSS_DESCRIPTION =
  "Khổ 13×18 đến 60×90. Để bàn với khổ từ 20×30 trở xuống có chân dựng. Từ 30×45 có móc treo tường.";
const NEXT_GLOSS_DESCRIPTION = DESK_PRODUCT_DESCRIPTION;
const PROMISED_TURNAROUND = "1–2 ngày";
const TEST_ORDER_CODES = new Set(["TT261022-001", "TT261018-001", "TT261017-001"]);
const MERGED_GROUP = "trang_guong";
const LEGACY_GROUP = "ep_go";

type ShopGroup = {
  id: string;
  name?: string;
  description: string;
  turnaround: string;
  category?: string;
  sort?: number;
};

type Migratable = {
  settings: Settings | {
    showZalo?: boolean;
    zaloPhone?: string;
    zaloDefaultMigrated?: boolean;
    zaloHidden20261113?: boolean;
    zaloShown20261114?: boolean;
    zaloPhone20261120?: boolean;
    groupListed?: Record<string, boolean>;
    sepay?: SePayConfig;
    notifyPrefs?: NotifyPrefs;
    catalogImport20261022?: boolean;
    deskBom20261023?: boolean;
    groupSupply20261024?: boolean;
    fixedCosts?: Settings["fixedCosts"];
    publicHours?: string;
  };
  groups?: ShopGroup[];
  skus?: (Sku | { id: string; code: string; groupId: string; sheetCost?: number | null })[];
  prices?: ChannelPrice[];
  materials?: Material[];
  boms?: BomLine[];
  groupSupplies?: import("./types.ts").GroupSupply[];
  sizeOverrides?: import("./types.ts").GroupSizeOverride[];
  orders?: (Order | { code?: string; isTest?: boolean; customerId?: string; items: { name: string }[]; history?: { note: string }[]; customerNote?: string; internalNote?: string; stockWarning?: string })[];
  customers?: { id: string; name: string; phone: string }[];
  staff?: { id: string; email: string; name: string; role: Role | string }[];
  movements?: { reason: string; note: string }[];
  roleModules?: RoleModules[];
  packages?: ServicePackage[];
  sepaySeen?: string[];
  tasks?: { id: string; status: "chua_lam" | "dang_lam" | "xong"; note: string; updatedAt: string | null; updatedBy: string | null; files: [] }[];
  taskChecks?: [];
};

/** Đổi tên cũ đúng nguyên văn. Tên chủ đã sửa thì giữ. */
function renameGlossLabel(value: string): string | null {
  if (value === GLOSS_NAME || value.startsWith(`${GLOSS_NAME} — `) || value.startsWith(`${GLOSS_NAME} - `)) return null;
  for (const legacy of LEGACY_GLOSS_NAMES) {
    if (value === legacy) return GLOSS_NAME;
    for (const separator of [" — ", " - "]) {
      if (value.startsWith(`${legacy}${separator}`)) return GLOSS_NAME + value.slice(legacy.length);
    }
  }
  return null;
}

function repair(value: string): string | null {
  const next = repairMojibake(value);
  return next === value ? null : next;
}

/**
 * Sổ seed lúc Zalo mặc định bật thì tắt một lần.
 * Khi `zaloDefaultMigrated` đã có, ô Cài đặt của chủ được giữ.
 * Câu tặng trên ảnh thờ cũ được đổi nếu còn nguyên câu đó.
 * Ảnh ép gỗ và ảnh ép gỗ tráng gương bo viền là một sản phẩm. Mã EG chuyển sang nhóm đó.
 * Câu hẹn 1–2 ngày trên thẻ được bỏ.
 */
export function applyStoreMigrations(state: Migratable): boolean {
  let changed = false;
  if (state.settings.zaloDefaultMigrated !== true) {
    state.settings.showZalo = false;
    state.settings.zaloDefaultMigrated = true;
    changed = true;
  }
  if (state.settings.zaloHidden20261113 !== true) {
    state.settings.showZalo = false;
    state.settings.zaloHidden20261113 = true;
    changed = true;
  }
  // Bật lại số Zalo trên web sau khi chủ chốt sim mới 14/11/2026. Chạy sau bước ẩn 13/11.
  if (state.settings.zaloShown20261114 !== true) {
    state.settings.zaloPhone = "0778662227";
    state.settings.showZalo = true;
    state.settings.zaloShown20261114 = true;
    changed = true;
  }
  // Đổi số Zalo/hotline sang 0777468766 một lần ngày 20/11/2026 (chủ chốt sim mới). Không đụng ô Hiện Zalo.
  if (state.settings.zaloPhone20261120 !== true) {
    const digits = String(state.settings.zaloPhone ?? "").replace(/\D/g, "");
    if (digits === "0778662227" || digits === "84778662227") {
      state.settings.zaloPhone = "0777468766";
    }
    state.settings.zaloPhone20261120 = true;
    changed = true;
  }
  const groups = state.groups ?? [];
  for (const group of groups) {
    if (group.description.includes(LEGACY_ANH_THO)) {
      group.description = group.description.replace(LEGACY_ANH_THO, NEXT_ANH_THO);
      changed = true;
    }
    if (group.id === "anh_tho" && group.turnaround === "Có liền") {
      group.turnaround = "Theo đơn";
      changed = true;
    }
    if (group.id === MERGED_GROUP && group.name) {
      const next = renameGlossLabel(group.name);
      if (next) {
        group.name = next;
        changed = true;
      }
    }
    if (group.id === LEGACY_GROUP && group.description.includes(LEGACY_SMALLER_SIZES)) {
      group.description = group.description.replace(LEGACY_SMALLER_SIZES, NEXT_SMALLER_SIZES);
      changed = true;
    }
    if (group.turnaround === PROMISED_TURNAROUND || group.turnaround === "Trong ngày") {
      group.turnaround = "";
      changed = true;
    }
  }
  for (const order of state.orders ?? []) {
    for (const item of order.items) {
      const next = renameGlossLabel(item.name);
      if (next) {
        item.name = next;
        changed = true;
      }
    }
  }
  if (groups.some((group) => group.id === MERGED_GROUP)) {
    for (const sku of state.skus ?? []) {
      if ((sku.groupId === LEGACY_GROUP || sku.code.startsWith("EG-")) && sku.groupId !== MERGED_GROUP) {
        sku.groupId = MERGED_GROUP;
        changed = true;
      }
    }
    const gloss = groups.find((group) => group.id === MERGED_GROUP);
    if (gloss && (gloss.description === OLD_GLOSS_DESCRIPTION || gloss.description === PREVIOUS_GLOSS_DESCRIPTION)) {
      gloss.description = NEXT_GLOSS_DESCRIPTION;
      changed = true;
    }
    if (gloss && gloss.category === "Ảnh trang trí") {
      gloss.category = "Ảnh gỗ";
      changed = true;
    }
    if (gloss && gloss.sort === 6) {
      gloss.sort = 1;
      changed = true;
    }
    const legacyAt = groups.findIndex((group) => group.id === LEGACY_GROUP);
    if (legacyAt >= 0) {
      groups.splice(legacyAt, 1);
      changed = true;
    }
    const listed = state.settings.groupListed ?? (state.settings.groupListed = {});
    if (listed.ep_go !== false && listed.trang_guong === false) {
      listed.trang_guong = true;
      changed = true;
    }
    if (listed.ep_go !== false) {
      listed.ep_go = false;
      changed = true;
    }
  }
  if (repairStoredText(state)) changed = true;
  if (markKnownTestOrders(state)) changed = true;
  if (importCatalogOnce(state)) changed = true;
  if (approveHrOnce(state)) changed = true;
  if (confirmDeskCombos(state)) changed = true;
  if (renameDeskStaff(state)) changed = true;
  if (grantDeskLinks(state)) changed = true;
  if (grantTaskMenu(state)) changed = true;
  if (applyDeskSupplies(state as unknown as Parameters<typeof applyDeskSupplies>[0])) changed = true;
  if (ensureGroupSupplies(state as unknown as Parameters<typeof ensureGroupSupplies>[0])) changed = true;
  if (ensureInkMillilitres(state as unknown as Parameters<typeof ensureInkMillilitres>[0])) changed = true;
  if (ensureInkExpenseModel(state as unknown as Parameters<typeof ensureInkExpenseModel>[0])) changed = true;
  if (ensureChecklistTasks(state)) changed = true;
  if (ensureOrgCollections(state)) changed = true;
  // Media menu cần roleModules — gắn sau khi đảm bảo bộ sưu tập tổ chức đã có.
  if (grantMediaMenu(state)) changed = true;
  if (grantHomepageMenu(state)) changed = true;
  if (grantMoneyMenu(state)) changed = true;
  if (ensureMoHome(state)) changed = true;
  if (ensureWaste(state as Parameters<typeof ensureWaste>[0])) changed = true;
  if (applyTiktokPrices(state)) changed = true;
  if (applyOrderDesk(state)) changed = true;
  return changed;
}

function applyTiktokPrices(state: Migratable): boolean {
  const settings = state.settings as Settings;
  if (settings.tiktokPrice20261023) return false;
  if (!state.prices?.length) return false;
  const skuById = new Map((state.skus ?? []).map((sku) => [sku.id, sku.code]));
  const rows = masterByCode();
  for (const price of state.prices) {
    if (price.channel === "mo_home") continue;
    const code = skuById.get(price.skuId) ?? price.skuId;
    if (!tiktokPriceFor(code)) continue;
    const next = channelPriceFor({ id: price.skuId, code }, price.channel, rows.get(code));
    price.price = next.price;
    price.status = next.status;
    price.note = next.note;
    if (next.listPrice != null) price.listPrice = next.listPrice;
    else delete price.listPrice;
  }
  settings.tiktokPrice20261023 = true;
  return true;
}

function repairStoredText(state: Migratable): boolean {
  let changed = false;
  const fix = (holder: object, key: string) => {
    const record = holder as Record<string, unknown>;
    const value = record[key];
    if (typeof value !== "string") return;
    const next = repair(value);
    if (!next) return;
    record[key] = next;
    changed = true;
  };
  for (const order of state.orders ?? []) {
    fix(order, "customerNote");
    fix(order, "internalNote");
    fix(order, "stockWarning");
    for (const item of order.items) {
      let next = item.name;
      const repaired = repair(next);
      if (repaired) next = repaired;
      const renamed = renameGlossLabel(next);
      if (renamed) next = renamed;
      if (next !== item.name) {
        item.name = next;
        changed = true;
      }
    }
    for (const row of order.history ?? []) {
      const next = repair(row.note);
      if (next) {
        row.note = next;
        changed = true;
      }
    }
  }
  for (const movement of state.movements ?? []) {
    const reason = repair(movement.reason);
    if (reason) {
      movement.reason = reason;
      changed = true;
    }
    const note = repair(movement.note);
    if (note) {
      movement.note = note;
      changed = true;
    }
  }
  for (const material of state.materials ?? []) {
    const name = repair(material.name);
    if (name) {
      material.name = name;
      changed = true;
    }
  }
  return changed;
}

function markKnownTestOrders(state: Migratable): boolean {
  let changed = false;
  const customers = new Map((state.customers ?? []).map((customer) => [customer.id, customer]));
  for (const order of state.orders ?? []) {
    if (!order.code || order.isTest) continue;
    const customer = order.customerId ? customers.get(order.customerId) : undefined;
    const namedTest = /^TEST\b/i.test(customer?.name ?? "");
    if (TEST_ORDER_CODES.has(order.code) || customer?.phone === "0900000099" || namedTest) {
      order.isTest = true;
      changed = true;
    }
  }
  return changed;
}

/** Một lần: giá 22/10, phí, định phí 23,9 triệu, mức tồn. Không đụng số lượng tồn và không đụng đơn. */
function importCatalogOnce(state: Migratable): boolean {
  if (state.settings.catalogImport20261022) return false;
  if (!state.prices?.length || !state.settings.fixedCosts) return false;
  applyFeeSettings(state.settings as Settings);
  state.settings.catalogImport20261022 = true;
  const rows = masterByCode();
  const skus = state.skus ?? [];
  for (const sku of skus) {
    const cost = rows.get(sku.code)?.cost;
    if (cost !== undefined && cost !== null) sku.sheetCost = cost;
  }
  const skuById = new Map(skus.map((sku) => [sku.id, sku]));
  for (const price of state.prices) {
    if (price.channel === "mo_home") continue;
    const sku = skuById.get(price.skuId);
    const next = channelPriceFor({ id: price.skuId, code: sku?.code ?? "" }, price.channel, sku ? rows.get(sku.code) : undefined);
    price.price = next.price;
    price.status = next.status;
    price.note = next.note;
    if (next.listPrice != null) price.listPrice = next.listPrice;
    else delete price.listPrice;
  }
  const materials = state.materials ?? [];
  for (const material of materials) {
    const min = MIN_STOCK_20261022[material.id];
    if (min !== undefined) material.minStock = min;
    if (material.id === "tui") {
      material.packSize = 1;
      material.packPrice = 500;
      material.buyLabel = "cái — ước tính 500đ";
    }
    if (material.id === "carton") {
      material.packSize = 1;
      material.packPrice = 0;
      material.buyLabel = "không tính riêng, nằm trong khoán 500.000đ";
    }
    if (material.id === "tem") {
      material.packSize = 1;
      material.packPrice = 0;
      material.buyLabel = "không tính riêng, nằm trong khoán 500.000đ";
    }
  }
  if (state.materials && !materials.some((material) => material.id === "bien-nhan")) {
    materials.push({
      id: "bien-nhan",
      name: "Giấy in biên nhận",
      buyLabel: "xấp/ram — chưa có giá",
      unit: "xấp",
      packSize: 1,
      packPrice: null,
      stock: 0,
      minStock: 1,
      supplier: "",
      pendingPrice: null,
      openingCounted: false,
    });
  }
  if (state.settings.groupListed) {
    state.settings.groupListed.tkb = true;
    state.settings.groupListed.lua = true;
  }
  if ((state.settings as Settings).deskBom20261023 && state.skus && state.materials) {
    applyDeskSheetCosts(state.skus as Sku[], state.materials, state.settings as Settings);
  }
  return true;
}

function approveHrOnce(state: Migratable): boolean {
  const settings = state.settings as Settings;
  if (settings.hrApproved20261022) return false;
  if (!settings.fixedCosts) return false;
  applyApprovedHr(settings);
  return true;
}

function confirmDeskCombos(state: Migratable): boolean {
  if (!state.prices?.length) return false;
  let changed = false;
  for (const price of state.prices) {
    const note = confirmedComboNote(price.skuId);
    if (!note || price.note === note) continue;
    price.note = note;
    changed = true;
  }
  return changed;
}

const DESK_STAFF_NAMES: Record<string, string> = {
  "Chủ tiệm": "Admin",
  "Nhân viên sale": "Sale",
  "Nhân viên sản xuất": "Sản xuất",
};

function renameDeskStaff(state: Migratable): boolean {
  let changed = false;
  for (const person of state.staff ?? []) {
    const next = DESK_STAFF_NAMES[person.name];
    if (!next || next === person.name) continue;
    person.name = next;
    changed = true;
  }
  return changed;
}

const ADDED_MENU_LINKS: Record<string, string[]> = {
  owner: ["/admin/don-moi", "/admin/cod", "/admin/nhap-don"],
  sale: ["/admin/don-moi", "/admin/cod", "/admin/nhap-don"],
};

function grantDeskLinks(state: Migratable): boolean {
  const settings = state.settings as Settings;
  if (settings.menuLinks20261022) return false;
  if (!settings.fixedCosts || !state.roleModules?.length) return false;
  for (const row of state.roleModules) {
    for (const path of ADDED_MENU_LINKS[row.role] ?? []) {
      if (!row.modules.includes(path)) row.modules.push(path);
    }
  }
  settings.menuLinks20261022 = true;
  return true;
}

const TASK_MENU_LINKS: Record<string, string[]> = {
  owner: ["/admin/in-don", "/admin/check-cong", "/admin/thuong", "/admin/chuyen-nop", "/admin/duyet-chi", "/admin/cong-no"],
  sale: ["/admin/in-don", "/admin/check-cong", "/admin/thuong", "/admin/chuyen-nop", "/admin/cong-no", "/admin/chi-phi", "/admin/san-pham"],
  production: ["/admin/in-don", "/admin/check-cong"],
};

function grantTaskMenu(state: Migratable): boolean {
  const settings = state.settings as Settings;
  if (settings.taskMenu20261023) return false;
  if (!settings.fixedCosts || !state.roleModules?.length) return false;
  for (const row of state.roleModules) {
    for (const path of TASK_MENU_LINKS[row.role] ?? []) {
      if (!row.modules.includes(path)) row.modules.push(path);
    }
  }
  settings.taskMenu20261023 = true;
  return true;
}

const MEDIA_MENU_LINKS: Record<string, string[]> = {
  owner: ["/admin/media", "/admin/feedback-gia"],
  sale: ["/admin/media", "/admin/feedback-gia"],
  production: ["/admin/media"],
};

/** Sổ cũ chưa có Media trong roleModules → menu slide ẩn hết nhóm Media. */
function grantMediaMenu(state: Migratable): boolean {
  const settings = state.settings as Settings;
  if (settings.mediaMenu20261117) return false;
  if (!state.roleModules?.length) return false;
  for (const row of state.roleModules) {
    for (const path of MEDIA_MENU_LINKS[row.role] ?? []) {
      if (!row.modules.includes(path)) row.modules.push(path);
    }
  }
  settings.mediaMenu20261117 = true;
  return true;
}

const HOMEPAGE_MENU_LINKS: Record<string, string[]> = {
  owner: ["/admin/trang-chu", "/admin/san-pham", "/admin/gia", "/admin/anh"],
  sale: ["/admin/trang-chu", "/admin/san-pham", "/admin/gia", "/admin/anh"],
};

/** Sổ cũ chưa có Quản lý trang chủ / Ảnh sản phẩm trong roleModules. */
function grantHomepageMenu(state: Migratable): boolean {
  const settings = state.settings as Settings;
  if (settings.homepageMenu20261124) return false;
  if (!state.roleModules?.length) return false;
  for (const row of state.roleModules) {
    for (const path of HOMEPAGE_MENU_LINKS[row.role] ?? []) {
      if (!row.modules.includes(path)) row.modules.push(path);
    }
  }
  settings.homepageMenu20261124 = true;
  return true;
}

const MONEY_MENU_LINKS: Record<string, string[]> = {
  owner: ["/admin/vi", "/admin/chi-phi", "/admin/chuyen-nop", "/admin/duyet-chi", "/admin/cong-no"],
  sale: ["/admin/vi", "/admin/chi-phi", "/admin/chuyen-nop", "/admin/cong-no"],
};

/** Sổ cũ chưa có Ví / Nhập chi / Chuyển nộp trong roleModules → menu ẩn thu chi. */
function grantMoneyMenu(state: Migratable): boolean {
  const settings = state.settings as Settings;
  if (settings.moneyMenu20261201) return false;
  if (!state.roleModules?.length) return false;
  for (const row of state.roleModules) {
    for (const path of MONEY_MENU_LINKS[row.role] ?? []) {
      if (!row.modules.includes(path)) row.modules.push(path);
    }
  }
  settings.moneyMenu20261201 = true;
  return true;
}
