import type { BankTransaction, OrderPaymentQrToken } from "./sepay.ts";
import type { ShopChatMessage, ShopConversation } from "./shop-chat.ts";

export type { ChatChannel, ShopChatMessage, ShopConversation } from "./shop-chat.ts";
export type { BankTransaction, OrderPaymentQrToken } from "./sepay.ts";

export const CHANNELS = ["tai_tiem", "facebook", "tiktok", "shopee", "ctv", "mo_home"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Giá trang khách / API công khai: chỉ giá tại tiệm (bán lẻ B2C). */
export const PUBLIC_PRICE_CHANNEL = "tai_tiem" as const satisfies Channel;

/** Kênh B2B — chỉ dùng trong quản trị (bảng giá, tạo đơn, báo cáo). Không lộ ra trang chủ hay API công khai. */
export const B2B_CHANNELS = ["ctv", "mo_home"] as const satisfies readonly Channel[];

export function isB2BChannel(channel: string): channel is (typeof B2B_CHANNELS)[number] {
  return (B2B_CHANNELS as readonly string[]).includes(channel);
}

/** Kênh bán = “nhánh” vận hành (offline / online / sàn / CTV / nội bộ). */
export const CHANNEL_LABEL: Record<Channel, string> = {
  tai_tiem: "Tại tiệm (offline)",
  facebook: "Online / Facebook",
  tiktok: "TikTok",
  shopee: "Shopee",
  ctv: "CTV",
  mo_home: "Mơ Home (nội bộ)",
};

export const ROLES = ["owner", "sale", "production"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Chủ",
  sale: "Sale",
  production: "Sản xuất",
};

export const ORDER_STATUSES = [
  "draft_upload",
  "upload_error",
  "nhan_don",
  "thiet_ke",
  "cho_duyet",
  "in",
  "dong_goi",
  "giao",
  "xong",
  "huy",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  draft_upload: "Đang gửi ảnh",
  upload_error: "Lỗi tải ảnh",
  nhan_don: "Nhận đơn",
  thiet_ke: "Nhận đơn",
  cho_duyet: "Nhận đơn",
  in: "Đã in",
  dong_goi: "Đã gói",
  giao: "Đã giao",
  xong: "Xong",
  huy: "Hủy",
};

/** Câu sale bấm sao chép khi khách hỏi tình trạng. */
export const STATUS_REPLY: Record<OrderStatus, string> = {
  draft_upload: "Đã nhận đơn, shop đang chuẩn bị hàng, anh/chị chờ chút nhé",
  upload_error: "Ảnh chưa gửi đủ, anh/chị gửi lại giúp shop nhé",
  nhan_don: "Đã nhận đơn, shop đang chuẩn bị hàng, anh/chị chờ chút nhé",
  thiet_ke: "Đã nhận đơn, shop đang chuẩn bị hàng, anh/chị chờ chút nhé",
  cho_duyet: "Đã nhận đơn, shop đang chuẩn bị hàng, anh/chị chờ chút nhé",
  in: "Đơn đang in, anh/chị chờ chút nhé",
  dong_goi: "Đơn đang đóng gói, anh/chị chờ chút nhé",
  giao: "Đơn đang trên đường giao, anh/chị chú ý điện thoại giúp shop nhé",
  xong: "Đơn đã hoàn tất. Cảm ơn anh/chị đã ủng hộ Nhà In Thiên Thiên.",
  huy: "Đơn đã hủy.",
};

export const PRICE_STATUSES = ["dang_ban", "nhap", "cho_duyet"] as const;
export type PriceStatus = (typeof PRICE_STATUSES)[number];

export const PRICE_STATUS_LABEL: Record<PriceStatus, string> = {
  dang_ban: "Đang bán",
  nhap: "Chưa có giá",
  cho_duyet: "Chờ duyệt",
};

export type Settings = {
  inkPercent: number;
  tiktokFeePercent: number;
  tiktokExtraPercent: number;
  tiktokFixed: number;
  tiktokTaxPercent: number;
  tiktokCommissionPercent: number;
  tiktokAffiliatePercent: number;
  shopeeFeePercent: number;
  shopeeExtraPercent: number;
  shopeeInfra: number;
  shopeePiship: number;
  shopeeTaxPercent: number;
  shopeeCommissionPercent: number;
  shopeeAffiliatePercent: number;
  fbTaxPercent: number;
  fbCommissionPercent: number;
  fbAdsPercent: number;
  fbCodPercent: number;
  fbShipping: number | null;
  /** Đóng gói Facebook, đồng/đơn. Thiếu thì chưa tính vào lãi. */
  fbPackFixed?: number | null;
  /** Phí ship khách lẻ / web — hàng nhỏ (đồng). Thiếu thì dùng mặc định 25.000. */
  shipSmallFee?: number;
  /** Phí ship hàng lớn (đồng). Thiếu thì 30.000. */
  shipLargeFee?: number;
  /** Mốc freeship hàng nhỏ (đồng). Thiếu thì 300.000. */
  shipSmallFreeFrom?: number;
  /** Mốc freeship hàng lớn (đồng). Thiếu thì 450.000. */
  shipLargeFreeFrom?: number;
  /** Cạnh dài ≥ số này (cm) thì tính phí/mốc hàng lớn. Thiếu thì 75. */
  shipLargeMinCm?: number;
  walkinCommissionPercent: number;
  marginYellowPercent: number;
  marginRedPercent: number;
  wasteRate: number;
  /** Cảnh báo khi hao hụt vượt % doanh thu. Trống = không cảnh báo. */
  wasteAlertPercent?: number | null;
  tapeOrdersPerRoll: number;
  magnetPiecesPerSheet: number;
  ppRollWidthCm: number;
  filmRollWidthCm: number;
  foamRollWidthCm: number;
  foamRollLengthM: number;
  depositMinTotal: number;
  depositPercent: number;
  breakevenMonth: number;
  breakevenDay: number;
  /** Số ngày làm việc để chia hòa vốn ngày. Thiếu thì 26. */
  workingDays?: number;
  workStart: string;
  workEnd: string;
  /** 0 = Chủ nhật … 6 = Thứ bảy. Trống = làm cả tuần (hợp đồng ghi 8:00–18:00 hằng ngày). */
  weeklyOff: number[];
  lateGraceMinutes: number;
  lateDeductionPerMinute: number | null;
  absenceDeductionPerDay: number | null;
  saleBase: number;
  saleProbationPercent: number;
  productionBase: number;
  /** Phần trăm lương sản xuất tính cho kênh Mơ Home. Thiếu = 50. Phần còn lại thuộc Nhà In. */
  moHomeLaborPercent?: number;
  kpiTargets: number[];
  commissionTiers: { upto: number | null; percent: number }[];
  /** shop = doanh thu cả tiệm. handled = đơn người đó xử lý. Thiếu thì toàn tiệm. */
  commissionBasis?: "shop" | "handled";
  shopOpenDate: string;
  fileRetentionDays: number;
  videoRetentionDays: number;
  zaloPhone: string;
  /** Chỉ `true` mới hiện số trên web. Thiếu field hoặc false thì ẩn. */
  showZalo?: boolean;
  /** Đã tắt Zalo một lần trên sổ seed cũ. Sau mốc này, ô trong Cài đặt được giữ nguyên. */
  zaloDefaultMigrated?: boolean;
  /** Đã ẩn số Zalo cũ trên web một lần ngày 13/11/2026 (chủ đang đổi sim). Sau mốc này, ô trong Cài đặt được giữ nguyên. */
  zaloHidden20261113?: boolean;
  /** Đã bật lại số Zalo trên web một lần ngày 14/11/2026. Sau mốc này, ô trong Cài đặt được giữ nguyên. */
  zaloShown20261114?: boolean;
  /** Đã đổi số Zalo/hotline sang 0777468766 một lần ngày 20/11/2026. Sau mốc này, ô trong Cài đặt được giữ nguyên. */
  zaloPhone20261120?: boolean;
  publicHours: string;
  /** Đã nhập bảng giá 22/10 một lần. Không chạy lại. */
  catalogImport20261022?: boolean;
  /** Đã ghi giá khách trả theo bảng TikTok 23/10 một lần. Không chạy lại. */
  tiktokPrice20261023?: boolean;
  /** Đã gắn cách giao và mã đơn kênh cho sổ cũ. Không chạy lại. */
  orderDesk20261024?: boolean;
  /** Đề xuất lương, KPI, hoa hồng. Khi pendingOwnerApproval = false thì số đã vào kpiTargets / lương / hoa hồng. */
  hrDraft?: HrDraft;
  /** Đã chép đề xuất nhân sự vào số đang dùng. Không chạy lại. */
  hrApproved20261022?: boolean;
  /** Đã thêm Lên đơn, COD, Nhập đơn vào menu một lần. */
  menuLinks20261022?: boolean;
  /** Đã thêm việc hằng ngày (in đơn, chuyển nộp, duyệt chi, thưởng) vào menu một lần. */
  taskMenu20261023?: boolean;
  /** Đã thêm Media (kho source + feedback) vào menu một lần. */
  mediaMenu20261117?: boolean;
  /** Đã thêm Quản lý trang chủ + Ảnh sản phẩm vào menu một lần. */
  homepageMenu20261124?: boolean;
  /** Đã thêm Ví / Nhập chi / Chuyển nộp vào menu một lần. */
  moneyMenu20261201?: boolean;
  /** Nội dung trang chủ (hero, liên hệ, cam kết). Sửa trong /admin/trang-chu, áp dụng ngay. */
  siteContent?: SiteContent;
  /** Đã gắn gỗ cho ảnh TG, định mức nam châm theo khổ, và 9 lọ mực. Không chạy lại. */
  deskBom20261023?: boolean;
  /** Đã đổ checklist sheet vào sổ việc. */
  checklist20261023?: boolean;
  /** Đã gắn định mức theo nhóm sản phẩm. Sửa nhóm sau mốc này không bị ghi đè. */
  groupSupply20261024?: boolean;
  /** Mực tồn theo ml. Lọ chưa có số ml thì không trừ kho. */
  inkMl20261024?: boolean;
  /** Mực là chi phí tháng, tồn theo lọ, không trừ theo bản in. */
  inkExpense20261024?: boolean;
  checklistGuides20261024?: boolean;
  /** SHA-256 của mã PIN 4 số. Không gửi ra trình duyệt. */
  staffPinHash?: string;
  /** Phí sàn để đối chiếu. Không thay mức 27% + 11.000đ. */
  platformFeeNote?: string;
  showAnhThe: boolean;
  showAlbum: boolean;
  groupListed: Record<string, boolean>;
  /** slug → mime khi đã tải ảnh thật lên KV. Thiếu thì web dùng ảnh mẫu. */
  productPhotos?: Record<string, string>;
  /** Thư viện ảnh thêm (không phải ảnh bìa), hiện trên trang chi tiết mà không cần deploy lại. */
  productGalleries?: Record<string, { id: string; mime: string }[]>;
  marketplaceCutoff: string;
  marketplaceHandover: string;
  /** Số đơn để gắn khách quay lại. Thiếu thì 2. */
  repeatCustomerOrders?: number;
  /** Nhắc khi đơn cuối cách đây ít nhất bấy nhiêu ngày. Thiếu thì 60. */
  remindAfterDays?: number;
  /** Mẫu tin nhắn chép tay. {ten} {so_don} {ngay} {dip} {so_dt}. */
  remindMessage?: string;
  fixedCosts: { key: string; name: string; amount: number; note: string }[];
  rentFromJune2027: number;
  /** Tài khoản nhận chuyển khoản. Thiếu thì đơn không hiện mã QR. */
  bank?: { id: string; account: string; holder: string; autoOrderPaymentEnabled?: boolean };
  /** Địa chỉ lấy hàng cho GHN, GHTK, J&T. Không phải khóa. */
  carrierPickup?: {
    name: string;
    phone: string;
    address: string;
    province: string;
    district: string;
    ward: string;
  };
  /** SePay — biến động số dư → ví cửa hàng (cấu hình local). */
  sepay?: SePayConfig;
  /** Cảnh báo trong app (không phải Web Push). */
  notifyPrefs?: NotifyPrefs;
  /**
   * Kênh cửa hàng — bật/tắt + tên hiển thị.
   * Thiếu một kênh thì kênh đó được bật với CHANNEL_LABEL.
   */
  shopChannels?: { id: Channel; enabled: boolean; label: string }[];
  /**
   * Danh mục nhóm sản phẩm do chủ tạo (vd Tráng gương, Ép gỗ).
   * Hợp với category trên từng sản phẩm; thiếu thì lấy từ sản phẩm hiện có.
   */
  productCategories?: string[];
  /** Bộ đếm mã đơn DH#### đã cấp (tránh tái sử dụng khi xóa đơn). */
  orderSeq?: number;
};

/** Bản sao công khai của trang chủ. Không chứa giá CTV/Mơ Home. */
export type SiteContent = {
  heroTitle?: string;
  heroSubtitle?: string;
  banner?: string;
  address?: string;
  hours?: string;
  facebookUrl?: string;
  tiktokUrl?: string;
  tiktokHandle?: string;
  shopeeUrl?: string;
  /** Link Google Maps của tiệm (rút gọn hoặc full). */
  mapsUrl?: string;
  commitments?: string[];
};

/** Đề xuất nhân sự. pendingOwnerApproval false = chủ đã duyệt, số đang dùng. */
export type HrDraft = {
  pendingOwnerApproval: boolean;
  note: string;
  saleBase: number;
  probationPercent: number;
  productionBase: number;
  olderJdMonth1: number | null;
  kpiMonth2: number;
  kpiMonth3: number;
  kpiFromMonth4: number;
  commissionTiers: { upto: number | null; percent: number }[];
};

export type Staff = {
  id: string;
  email: string;
  name: string;
  role: Role;
  passwordHash: string;
  active: boolean;
  mustChangePassword: boolean;
  probation: boolean;
  hiredAt: string | null;
  /** Chi nhánh / cửa hàng gán cho NV. Thiếu = chưa gán. */
  branchId?: string | null;
  /** Bộ phận (Sale / In ấn / Giao…). Thiếu = chưa gán. */
  departmentId?: string | null;
  /** Bật thì lần đăng nhập sau bắt mã 6 số. Chủ cũng vậy, không ngoại lệ. */
  totpEnabled?: boolean;
  totpSecret?: string | null;
  totpPendingSecret?: string | null;
};

/** Cửa hàng / cơ sở in — filter đơn/ví theo chi nhánh (local). */
export type Branch = {
  id: string;
  name: string;
  address: string;
  phone: string;
  active: boolean;
  sort: number;
};

/** Bộ phận vận hành (Sale / In ấn / Giao nhận…). */
export type Department = {
  id: string;
  name: string;
  note: string;
  active: boolean;
  sort: number;
};

/** Dòng ma trận quyền module (nhóm quyền). `modules` = path `/admin/...`. */
export type RoleModules = {
  role: Role;
  modules: string[];
};

/** Thông báo nội bộ cho nhân viên. */
export type Announcement = {
  id: string;
  title: string;
  body: string;
  at: string;
  by: string | null;
  pinned?: boolean;
};

/** Tài liệu nội bộ (link hoặc ghi chú). */
export type ShopDocument = {
  id: string;
  title: string;
  body: string;
  url: string;
  at: string;
  by: string | null;
};

/** Cấu hình SePay — webhook tiền vào → check tiền / tự thu theo mã SB. */
export type SePayConfig = {
  enabled: boolean;
  /** API Key / Bearer SePay gửi kèm (xác thực webhook) */
  apiKey: string;
  /** Ghi chú / số TK trên SePay */
  accountHint: string;
  /** Path webhook công khai */
  webhookPath: string;
  note: string;
  /** Health — lần ping GET/POST hợp lệ gần nhất */
  lastPingAt?: string | null;
  /** Lần nhận giao dịch thật gần nhất */
  lastReceivedAt?: string | null;
  pingCount?: number;
};

/** Gói dịch vụ bán tại xưởng (không phải subscription StudioBase). */
export type ServicePackage = {
  id: string;
  name: string;
  price: number;
  description: string;
  includes: string;
  active: boolean;
  sort: number;
};

/** Nguồn / chiến dịch ads (local — gắn đơn hoặc khách). */
export type Campaign = {
  id: string;
  name: string;
  note: string;
  active: boolean;
  sort: number;
  createdAt: string;
};

export const MESSAGE_TEMPLATE_KINDS = ["remind", "status", "chat", "other"] as const;
export type MessageTemplateKind = (typeof MESSAGE_TEMPLATE_KINDS)[number];

/** Tin mẫu chép tay trong app Thiên Thiên. */
export type MessageTemplate = {
  id: string;
  title: string;
  body: string;
  kind: MessageTemplateKind;
  updatedAt: string;
};

/** Tuỳ chọn cảnh báo trong app (PC / PWA). */
export type NotifyPrefs = {
  lateOrders: boolean;
  marketplaceNew: boolean;
  feedbackReprint: boolean;
  cashHandover: boolean;
  browserPrompted?: boolean;
};

export type Group = {
  id: string;
  name: string;
  slug: string;
  /** Slug trang storefront khi tách mỗi mã thành một sản phẩm. Trống = dùng slug. */
  familySlug?: string | null;
  category: string;
  description: string;
  turnaround: string;
  sort: number;
  /** Ảnh thẻ / album chỉ hiện khi cài đặt bật. */
  gate: "anh_the" | "album" | null;
};

export type Sku = {
  id: string;
  code: string;
  groupId: string;
  name: string;
  size: string | null;
  widthCm: number | null;
  heightCm: number | null;
  sheets: number;
  piecesPerPack: number | null;
  sort: number;
  /** Vốn vật tư + gói trên bảng 22/10. Thiếu thì chưa có. */
  sheetCost?: number | null;
  /** Kênh được bán mã này. Thiếu hoặc rỗng = 4 kênh Nhà In, không gồm Mơ Home. */
  soldOn?: Channel[];
};

export type ChannelPrice = {
  skuId: string;
  channel: Channel;
  price: number | null;
  status: PriceStatus;
  note: string;
  /** Giá niêm yết sàn trước khi giảm. Thiếu với kênh tại tiệm và Facebook. */
  listPrice?: number | null;
  /** Tổng tối thiểu trên một dòng (vd. ảnh lụa 6×9 lẻ: 1–10 ảnh vẫn tính 30.000đ). */
  minTotal?: number | null;
};

export type Material = {
  id: string;
  name: string;
  buyLabel: string;
  /** Đơn vị đang trừ kho. */
  unit: string;
  /** Số đơn vị trong 1 lần mua (cuộn/thùng/tấm). Null nếu chưa biết quy cách. */
  packSize: number | null;
  packPrice: number | null;
  stock: number;
  minStock: number | null;
  /** Ngày chờ hàng. Dưới số ngày tồn này thì báo đặt lại. Thiếu thì 7. */
  leadTimeDays?: number | null;
  supplier: string;
  pendingPrice: number | null;
  /** Đã có lần đếm tồn đầu. Thiếu hoặc false và tồn 0 thì hiện "Chưa đếm". */
  openingCounted?: boolean;
  /** Mã mực / mã vật tư chủ sửa. Thiếu thì để trống. */
  code?: string;
};

export type BomPhase = "print" | "pack";
export type BomScope = "sheet" | "parcel";

export type BomLine = {
  id: string;
  skuId: string;
  materialId: string;
  phase: BomPhase;
  scope: BomScope;
  qty: number | null;
  formula: string;
};

/** Cách số lượng vật tư của nhóm nhân theo khổ sản phẩm. */
export const SUPPLY_SCALES = ["per_sheet", "per_parcel", "size_sheet", "roll_m", "edge_m", "wrap_m2", "area_ml", "magnet", "tape"] as const;
export type SupplyScale = (typeof SUPPLY_SCALES)[number];

/** Vật tư một nhóm tiêu hao. Sản phẩm mới chỉ cần nhóm và khổ, không chép định mức từng mã. */
export type GroupSupply = {
  id: string;
  groupId: string;
  /** Mã vật tư. scale size_sheet thì đây là tiền tố, tấm thật là `{materialId}-{khổ}`. */
  materialId: string;
  phase: BomPhase;
  scale: SupplyScale;
  /** per_sheet / per_parcel: số lượng. area_ml: ml trên mỗi m². Các scale còn lại bỏ qua hoặc để 1. */
  qty: number | null;
  /** Khổ cuộn cm cho roll_m. Trống thì lấy khổ cuộn trong cài đặt. */
  rollWidthCm?: number | null;
};

/** Định mức riêng một khổ, thay số tính từ nhóm. qty 0 = khổ này không dùng vật tư đó. */
export type GroupSizeOverride = {
  id: string;
  groupId: string;
  size: string;
  materialId: string;
  phase: BomPhase;
  qty: number | null;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  phoneNormalized: string;
  address: string;
  note: string;
  createdAt: string;
  tags?: string[];
  /** Ngày lặp lại mỗi năm, ví dụ ngày giỗ. */
  specialDates?: { label: string; month: number; day: number }[];
  /** Địa chỉ đã gặp. Địa chỉ nhập tại tiệm nằm ở `address` và không bị file sàn ghi đè. */
  addresses?: string[];
  /** TikTok Buyer Username hoặc Shopee Người Mua. Chỉ để nhận khách khi số bị che. */
  platformBuyer?: string;
  /** Chiến dịch / nguồn ads gắn khách. */
  campaignId?: string | null;
};

export type OrderFile = {
  id: string;
  name: string;
  mime: string;
  size: number;
  status: "uploading" | "complete" | "error";
  kind: "original" | "design" | "approval" | "packing_video" | "packing_photo" | "task";
  storage: "supabase" | "drive" | "local" | "r2" | "kv";
  path: string;
  driveFileId: string | null;
  createdAt: string;
  deletedAt: string | null;
  /** Ảnh gốc khách hoặc sale đánh dấu để in. Thiếu nghĩa là chưa chọn. */
  print?: boolean;
  /** Ghi chú chỉnh sửa / mong muốn của khách trên ảnh này. */
  comment?: string;
};

export type OrderShipping = {
  carrier: string;
  tracking: string;
  shipFee: number | null;
  codAmount: number | null;
  codReceivedAt: string | null;
  /** Trạng thái đọc từ hãng. Không tạo vận đơn. */
  carrierStatus?: string;
  /** Tiền khách trả thêm cho giao hàng, cộng vào số phải thu. */
  customerShip?: number | null;
  /** Dòng ví đã ghi khi nhận COD. Có rồi thì không ghi lần hai. */
  codWalletId?: string | null;
};

export type SkuMap = {
  channel: "tiktok" | "shopee";
  externalSku: string;
  skuId: string;
};

export type OrderItem = {
  id: string;
  skuId: string;
  name: string;
  skuCode: string;
  /** SKU người bán trên sàn, ví dụ NCX-LM11-1225. Khác mã nội bộ. */
  sellerSku?: string;
  /** Phân loại trên sàn (khổ, combo). */
  variant?: string;
  quantity: number;
  unitPrice: number | null;
  /** Giảm giá trên dòng. Thiếu hoặc 0 thì không giảm. */
  discount?: number | null;
  lineTotal: number | null;
  /** Giá niêm yết của tiệm lúc nhập đơn sàn. Giá bán trên đơn là tiền sàn. */
  listUnitPrice?: number | null;
};

export type Order = {
  id: string;
  code: string;
  channel: Channel;
  source: "web" | "manual";
  customerId: string;
  status: OrderStatus;
  fulfillment: "pickup" | "delivery";
  address: string;
  customerNote: string;
  internalNote: string;
  dueDate: string | null;
  /** Chiến dịch / nguồn ads gắn đơn. */
  campaignId?: string | null;
  marketplaceCode: string;
  /** Mã đơn trên TikTok hoặc Shopee. Đơn bán lẻ và Facebook để trống. */
  channelOrderId?: string;
  /** Hạn phải bàn giao cho hãng hoặc cho khách. */
  shipBy?: string | null;
  /** Mốc sàn tự hủy nếu chưa gửi. */
  autoCancelAt?: string | null;
  /** pickup = lấy tại xưởng, tu_giao = shop tự giao, san = nhãn TikTok/Shopee. */
  shipMode?: "pickup" | "tu_giao" | "san";
  paymentMethod?: "" | "cod" | "chuyen_khoan" | "tien_mat" | "vi_san" | "vi_cua_hang";
  /** Thực nhận ước tính sau phí. Thiếu thì trang đơn tự tính từ phí kênh. */
  netAmount?: number | null;
  /** Link Drive của file thiết kế. */
  designFileUrl?: string | null;
  /** Ghi đè tab khi giao lỗi hoặc khách trả hàng. Không đổi bước xưởng. */
  deskIssue?: "giao_that_bai" | "tra_hang" | null;
  /** Lần in phiếu sản xuất gần nhất. */
  labelPrintedAt?: string | null;
  /** Tên người nhận trên sàn. Không ghi đè tên khách đã nhập tại tiệm. */
  recipientName?: string;
  shipping?: OrderShipping;
  items: OrderItem[];
  subtotal: number | null;
  total: number | null;
  depositRequired: number | null;
  depositPaid: number;
  /** Giảm giá trên tổng đơn. Thiếu thì không giảm. */
  discount?: number | null;
  depositMethod: string;
  depositBy: string | null;
  /** Từng lần thu. Đơn cũ chỉ có depositPaid thì ví đọc một khoản tại lúc tạo đơn. */
  payments?: OrderPayment[];
  printDeducted: boolean;
  packDeducted: boolean;
  stockWarning: string;
  accessTokenHash: string;
  accessToken: string;
  /** Mã ngắn trên link /u và mã QR. Mã hex cũ vẫn mở được và chuyển sang link này. */
  uploadSlug?: string;
  idempotencyKey: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  files: OrderFile[];
  history: { at: string; from: OrderStatus | null; to: OrderStatus; by: string | null; note: string }[];
  /** Ba việc xưởng đánh dấu trước khi giao. Ảnh gói là file kind packing_photo. */
  packCheck?: { ep: boolean; bo: boolean; tem: boolean };
  /** Một câu khách trả sau khi giao. */
  feedback?: { at: string; answer: "dung_y" | "sai_mau" | "sai_kho" | "khac"; note: string } | null;
  /** Mỗi lần đổi khổ hoặc số lượng. */
  itemChanges?: {
    at: string;
    by: string | null;
    before: { name: string; quantity: number; unitPrice: number | null }[];
    after: { name: string; quantity: number; unitPrice: number | null }[];
  }[];
  /** Hội thoại chat local gắn đơn (nếu tạo từ Chat). */
  chatConversationId?: string | null;
  /** Đơn thử. Không tính doanh thu, công nợ, COD, tỉ lệ hủy. */
  isTest?: boolean;
};

export type Reprint = {
  id: string;
  orderId: string;
  reportedAt: string;
  reason: string;
  decision: "reprint" | "reject" | null;
  extraCost: number | null;
  materialNote: string;
  overdue: boolean;
  by: string | null;
  uses: { materialId: string; qty: number }[];
};

export type Movement = {
  id: string;
  at: string;
  materialId: string;
  qty: number;
  reason: string;
  orderId: string | null;
  by: string | null;
  note: string;
  /** Kênh của đơn khi trừ hoặc hoàn. Thiếu với phiếu cũ và phiếu nhập kho. */
  channel?: Channel;
  /** Phiếu hao hụt gắn với dòng trừ này. */
  wasteId?: string;
};

export type WasteReason = "in_loi" | "lech_vien" | "bong_mang" | "rach" | "roi_vo" | "khac" | "chua_ro";
export type WasteStatus = "pending" | "confirmed" | "approved" | "void";

export type WasteReport = {
  id: string;
  at: string;
  /** Ngày lịch Việt Nam yyyy-mm-dd. */
  day: string;
  materialId: string;
  /** Số dương đã trừ. */
  qty: number;
  reason: WasteReason;
  orderId: string | null;
  channel?: Channel;
  by: string | null;
  note: string;
  photoId: string | null;
  movementId: string;
  status: WasteStatus;
  confirmedAt?: string | null;
  confirmedBy?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
};

export type StockCount = {
  id: string;
  at: string;
  materialId: string;
  systemQty: number;
  actualQty: number;
  by: string | null;
  note: string;
};

export type Punch = {
  id: string;
  staffId: string;
  inAt: string;
  outAt: string | null;
  lateMinutes: number;
  earlyMinutes: number;
  note: string;
  editedBy: string | null;
};

export type Leave = {
  id: string;
  staffId: string;
  date: string;
  paid: boolean;
  note: string;
};

export type OrderPayment = {
  id: string;
  at: string;
  amount: number;
  method: string;
  by: string | null;
};

export type Expense = {
  id: string;
  month: string;
  name: string;
  amount: number;
  note: string;
  at: string;
  by: string | null;
  category?: string;
  wallet?: string;
  /** Thiếu = khoản cũ, coi như đã duyệt. null = chờ duyệt. Chuỗi = thời điểm chủ duyệt. */
  approvedAt?: string | null;
};

export type WalletAdjust = {
  id: string;
  at: string;
  wallet: "tien_mat" | "chuyen_khoan";
  amount: number;
  note: string;
  by: string | null;
};

/** Nhân viên nộp tiền mặt đang giữ vào két tiệm. Không tạo thêm dòng thu trên sổ ví cửa hàng. */
export type CashHandover = {
  id: string;
  at: string;
  fromId: string;
  amount: number;
  wallet: "tien_mat";
  note: string;
  by: string | null;
};

export type PayrollLock = { month: string; at: string; by: string };

export type Audit = {
  id: string;
  at: string;
  actorId: string | null;
  action: string;
  entity: string;
  before: unknown;
  after: unknown;
};

export type PhotoAlbum = {
  id: string;
  phone: string;
  /** Tên khách khi gửi ảnh qua mã QR chung. Thiếu trên album cũ. */
  customerName?: string;
  createdAt: string;
  updatedAt: string;
  orderId: string | null;
  files: OrderFile[];
};

export type ShopState = {
  version: number;
  settings: Settings;
  staff: Staff[];
  groups: Group[];
  skus: Sku[];
  prices: ChannelPrice[];
  materials: Material[];
  boms: BomLine[];
  /** Định mức theo nhóm. Thiếu trên sổ cũ cho đến khi migration gắn. */
  groupSupplies?: GroupSupply[];
  /** Ngoại lệ theo khổ trong nhóm. */
  sizeOverrides?: GroupSizeOverride[];
  customers: Customer[];
  orders: Order[];
  albums?: PhotoAlbum[];
  reprints: Reprint[];
  movements: Movement[];
  counts: StockCount[];
  /** Phiếu báo hỏng / hao hụt. Thiếu trên sổ cũ. */
  wasteReports?: WasteReport[];
  /** Ảnh đính kèm phiếu hỏng. */
  wastePhotos?: OrderFile[];
  punches: Punch[];
  leaves: Leave[];
  expenses: Expense[];
  walletAdjusts?: WalletAdjust[];
  handovers?: CashHandover[];
  monthlyFixed: { month: string; key: string; amount: number }[];
  payrollLocks: PayrollLock[];
  audits: Audit[];
  skuMaps?: SkuMap[];
  /** Chi nhánh / cửa hàng (optional — migrate seed nếu thiếu). */
  branches?: Branch[];
  /** Bộ phận (optional). */
  departments?: Department[];
  /** Ma trận module theo role — thiếu = dùng mặc định từ menu. */
  roleModules?: RoleModules[];
  /** Thông báo nội bộ. */
  announcements?: Announcement[];
  /** Kho tài liệu nội bộ. */
  documents?: ShopDocument[];
  /** Chiến dịch / nguồn ads (legacy — không còn menu). */
  campaigns?: Campaign[];
  /** Tin mẫu local. */
  messageTemplates?: MessageTemplate[];
  /** Hội thoại chat Thiên Thiên (độc lập StudioBase). */
  chatConversations?: ShopConversation[];
  /** Tin nhắn chat Thiên Thiên. */
  chatMessages?: ShopChatMessage[];
  /** Gói dịch vụ bán tại xưởng. */
  packages?: ServicePackage[];
  /** Id giao dịch SePay đã xử lý (idempotent). Legacy — ưu tiên bankTransactions. */
  sepaySeen?: string[];
  /** Sổ phụ biến động số dư từ SePay. */
  bankTransactions?: BankTransaction[];
  /** Mã đối soát SB****** gắn đơn + số tiền + ví. */
  paymentQrTokens?: OrderPaymentQrToken[];
  /** Tin khách gửi từ trang liên hệ. */
  inquiries?: Inquiry[];
  /** Việc một lần (setup, khai trương, ảnh, đào tạo). */
  tasks?: ShopTaskRecord[];
  /** Việc lặp theo ngày hoặc tuần. */
  taskChecks?: ShopTaskCheck[];
};

export type ShopTaskRecord = {
  id: string;
  status: "chua_lam" | "dang_lam" | "xong";
  note: string;
  updatedAt: string | null;
  updatedBy: string | null;
  files: OrderFile[];
};

export type ShopTaskCheck = {
  id: string;
  taskId: string;
  period: string;
  status: "chua_lam" | "dang_lam" | "xong";
  note: string;
  updatedAt: string;
  updatedBy: string | null;
  files: OrderFile[];
};

export type Inquiry = {
  id: string;
  at: string;
  name: string;
  message: string;
  orderCode: string;
  phone: string;
};
