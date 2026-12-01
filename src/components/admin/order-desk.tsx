import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MapPin, Minus, Phone, Plus, Trash2, UserRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ProductPickerDialog } from "@/components/admin/product-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { lineAmountAfterDiscount } from "@/domain/calc";
import { vnYmd } from "@/domain/calc";
import { applyPickerSelectionToLines, normalizeDeskDiscount, normalizeDeskLines, skuTitle } from "@/domain/desk-lines";
import { minTotalForChannel, retargetLinesForChannel } from "@/domain/desk-pricing";
import { skuSoldOn } from "@/domain/mohome";
import { depositMethodLabel, isMarketplace, PAYMENT_METHODS, RETAIL_PAYMENT_METHODS, type PaymentMethod } from "@/domain/order-desk";
import { CHANNEL_LABEL, type Channel } from "@/domain/types";
import { getCustomers } from "@/lib/admin.functions";
import { formatMaybe, formatVnd } from "@/lib/brand";
import { freeshipRemain, shipEstimate, type ShipPolicy } from "@/lib/ship-estimate";

const control = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm";
const card = "space-y-3 rounded-2xl border border-border/70 bg-card p-4 shadow-sm";

export type DeskSku = {
  id: string;
  code: string;
  name: string;
  groupName: string;
  label: string;
  size?: string;
  widthCm?: number | null;
  heightCm?: number | null;
  prices?: Partial<Record<Channel, number | null>>;
  minTotals?: Partial<Record<Channel, number | null>>;
  soldOn?: Channel[];
};

function skuSize(sku: DeskSku | undefined): { width: number | null; height: number | null } {
  if (!sku) return { width: null, height: null };
  if (sku.widthCm != null || sku.heightCm != null) return { width: sku.widthCm ?? null, height: sku.heightCm ?? null };
  const match = sku.size?.match(/(\d+)\s*[x×]\s*(\d+)/i);
  return match ? { width: Number(match[1]), height: Number(match[2]) } : { width: null, height: null };
}

type Line = {
  key: string;
  skuId: string;
  query: string;
  quantity: number;
  unitPrice: string;
  priceTouched: boolean;
  variant: string;
  discount: string;
};

export type DeskSave = {
  channel: Channel;
  fullName: string;
  phone: string;
  address: string;
  fulfillment: "pickup" | "delivery";
  note: string;
  dueDate: string | null;
  marketplaceCode: string;
  /** Tạo đơn: số thu lần đầu (cộng ví ngay). */
  depositPaid: number;
  depositMethod: string;
  /** Sửa đơn: số thu thêm lần này (ghi ví sau khi cập nhật). */
  collectAmount?: number;
  discount?: number | null;
  customerShip: number | null;
  shipBy?: string | null;
  autoCancelAt?: string | null;
  paymentMethod?: PaymentMethod;
  netAmount?: number | null;
  designFileUrl?: string | null;
  albumId?: string | null;
  items?: { skuId: string; quantity: number; variant?: string; unitPrice?: number; discount?: number; priceReason?: string }[];
};

function blankLine(): Line {
  return { key: crypto.randomUUID(), skuId: "", query: "", quantity: 1, unitPrice: "", priceTouched: false, variant: "", discount: "" };
}

function localIso(value: string): string | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

function digits(value: string): number {
  const clean = value.replace(/[^\d]/g, "");
  return clean ? Number(clean) : Number.NaN;
}

export function OrderDesk({
  mode,
  owner,
  fieldsLocked,
  itemsLocked,
  lockNote,
  catalog,
  channelOptions,
  retail = false,
  albumId = null,
  initial,
  paidSoFar,
  payments = [],
  transfer = null,
  orderCode = null,
  statusLabel = null,
  shipPolicy = null,
  onSave,
  onUpdatePayment,
  onDeletePayment,
}: {
  mode: "create" | "edit";
  owner: boolean;
  fieldsLocked: boolean;
  itemsLocked: boolean;
  lockNote: string;
  catalog: DeskSku[];
  channelOptions?: { id: Channel; label: string }[];
  /** Khách lẻ: form ngắn. TikTok và Shopee không tạo tay. */
  retail?: boolean;
  /** Album ảnh gắn vào đơn khi lưu (từ quản lý hình ảnh). */
  albumId?: string | null;
  /** Mã đơn hiện trên thẻ khách (chế độ sửa). */
  orderCode?: string | null;
  /** Nhãn trạng thái hiện trên banner (chế độ sửa). */
  statusLabel?: string | null;
  /** Chính sách phí ship từ Cài đặt (tuỳ chọn). */
  shipPolicy?: Partial<ShipPolicy> | null;
  initial: {
    channel: Channel;
    fullName: string;
    phone: string;
    address: string;
    fulfillment: "pickup" | "delivery";
    note: string;
    dueDate: string;
    marketplaceCode: string;
    discount?: number | null;
    customerShip?: number | null;
    shipBy?: string;
    designFileUrl?: string;
    paymentMethod?: PaymentMethod;
    lines: { key: string; skuId: string; quantity: number; unitPrice: string; variant?: string; discount?: number | string | null }[];
  };
  paidSoFar: number;
  payments?: { id: string; at: string; amount: number; method: string; byName: string }[];
  transfer?: { image: string; content: string; token?: string | null; bank: string; holder: string; amount: number } | null;
  onSave: (value: DeskSave) => Promise<void>;
  onUpdatePayment?: (payment: { id: string; amount: number; method: string }) => Promise<void>;
  onDeletePayment?: (paymentId: string) => Promise<void>;
}) {
  const [channel, setChannel] = useState<Channel>(initial.channel);
  const [fullName, setFullName] = useState(initial.fullName);
  const [phone, setPhone] = useState(initial.phone);
  const [address, setAddress] = useState(initial.address);
  const [fulfillment, setFulfillment] = useState(initial.fulfillment);
  const [note, setNote] = useState(initial.note);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [customerShip, setCustomerShip] = useState(initial.customerShip == null ? "" : String(initial.customerShip));
  const [marketplaceCode, setMarketplaceCode] = useState(initial.marketplaceCode);
  const [shipBy, setShipBy] = useState(initial.shipBy ?? "");
  const [commercePay, setCommercePay] = useState<PaymentMethod>(
    initial.paymentMethod || (mode === "create" ? "tien_mat" : ""),
  );
  const [netAmount, setNetAmount] = useState("");
  const [designFileUrl, setDesignFileUrl] = useState(initial.designFileUrl ?? "");
  const [lines, setLines] = useState<Line[]>(
    initial.lines.length
      ? normalizeDeskLines(initial.lines)
      : mode === "create"
        ? []
        : [blankLine()],
  );
  const [deposit, setDeposit] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editMethod, setEditMethod] = useState("Tiền mặt");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const payChoices = retail ? RETAIL_PAYMENT_METHODS : PAYMENT_METHODS;
  const isCodPay = commercePay === "cod";
  const canCollect = mode === "create" || (retail && !fieldsLocked);
  const canEditPayments = mode === "edit" && !fieldsLocked && Boolean(onUpdatePayment || onDeletePayment);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const customers = useQuery({
    queryKey: ["order-customers", fullName],
    queryFn: () => getCustomers({ data: { q: fullName.trim(), includeCancelled: false } }),
    enabled: mode === "create" && fullName.trim().length >= 2,
  });

  /** Form khách lẻ gọn như lúc tạo — ẩn địa chỉ khi lấy tại tiệm, nhãn ngắn. */
  const compact = retail;
  const channelList =
    channelOptions?.length
      ? channelOptions
      : retail && mode === "create"
        ? [
            { id: "tai_tiem" as const, label: "Trực tiếp" },
            { id: "facebook" as const, label: "Facebook" },
          ]
        : (Object.keys(CHANNEL_LABEL) as Channel[]).map((id) => ({ id, label: CHANNEL_LABEL[id] }));
  const safeCatalog = Array.isArray(catalog) ? catalog : [];
  const sellable = useMemo(
    () => safeCatalog.filter((sku) => skuSoldOn(sku, channel)),
    [safeCatalog, channel],
  );

  const priced = useMemo(() => {
    return lines.map((line) => {
      const sku = safeCatalog.find((item) => item.id === line.skuId);
      const listed = sku?.prices?.[channel] ?? null;
      const typed = digits(line.unitPrice);
      const unit = Number.isFinite(typed) ? typed : listed;
      const discountText = normalizeDeskDiscount(line.discount);
      const cut = discountText === "" ? 0 : digits(discountText);
      const lineTotal =
        !sku || unit === null
          ? null
          : lineAmountAfterDiscount(unit, line.quantity, minTotalForChannel(sku, channel), Number.isFinite(cut) ? cut : 0);
      return { ...line, sku, listed, unit, lineTotal };
    });
  }, [safeCatalog, channel, lines]);
  const chosen = priced.filter((line) => line.sku);
  const goods = chosen.length > 0 && chosen.every((line) => line.lineTotal !== null) ? chosen.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0) : null;
  const shipHint = useMemo(() => {
    const lines = chosen
      .filter((line) => line.lineTotal != null)
      .map((line) => {
        const size = skuSize(line.sku);
        return { width: size.width, height: size.height, amount: line.lineTotal ?? 0 };
      });
    return shipEstimate(lines, fulfillment, shipPolicy);
  }, [chosen, fulfillment, shipPolicy]);
  const lastHintFee = useRef<number | null>(null);
  useEffect(() => {
    if (fulfillment !== "delivery" || goods == null) {
      if (fulfillment === "pickup") lastHintFee.current = null;
      return;
    }
    const current = customerShip.trim() === "" ? null : digits(customerShip);
    // Trống hoặc vẫn đúng gợi ý trước → theo gợi ý mới (freeship / đổi hàng).
    const untouched = current === null || (lastHintFee.current != null && current === lastHintFee.current);
    if (untouched) {
      setCustomerShip(String(shipHint.fee));
      lastHintFee.current = shipHint.fee;
    }
  }, [fulfillment, goods, shipHint.fee, customerShip]);
  const shipGap = goods == null ? 0 : freeshipRemain(goods, shipHint.freeFrom);
  const enteredPay = !isCodPay && Number.isFinite(digits(deposit)) ? digits(deposit) : 0;
  const draftPaid = mode === "create" ? enteredPay : 0;
  const collectAmount = mode === "edit" ? enteredPay : 0;
  const paid = mode === "create" ? draftPaid : paidSoFar + collectAmount;
  const lineDiscountSum = chosen.reduce((sum, line) => {
    const cut = normalizeDeskDiscount(line.discount);
    const amount = cut === "" ? 0 : digits(cut);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
  const preservedOrderDiscount = typeof initial.discount === "number" && initial.discount > 0 ? initial.discount : 0;
  const shipAmount = customerShip.trim() === "" ? 0 : digits(customerShip);
  const remain = goods === null || !Number.isFinite(shipAmount) ? null : goods - preservedOrderDiscount + shipAmount - paid;
  const suggestions = (customers.data ?? []).slice(0, 6);

  function patchLine(key: string, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function applyPicker(items: { skuId: string; quantity: number }[]) {
    setLines((current) => applyPickerSelectionToLines(current, items, safeCatalog, channel, () => crypto.randomUUID()) as Line[]);
  }

  function changeChannel(next: Channel) {
    setChannel(next);
    if (isMarketplace(next)) setFulfillment("delivery");
    setLines((current) => retargetLinesForChannel(current, safeCatalog, next));
  }

  async function save() {
    const items = priced
      .filter((line) => line.sku)
      .map((line) => ({
        skuId: line.skuId,
        quantity: line.quantity,
        variant: line.variant.trim(),
        ...(line.unit !== null ? { unitPrice: line.unit } : {}),
        ...(digits(normalizeDeskDiscount(line.discount)) > 0 ? { discount: digits(normalizeDeskDiscount(line.discount)) } : { discount: 0 }),
      }));
    // Cho phép tạo đơn không sản phẩm để lấy mã QR gửi ảnh trước.
    if (mode === "create" && !commercePay) {
      toast.error("Chọn hình thức thanh toán.");
      return;
    }
    const payLabel = depositMethodLabel(commercePay);
    setSaving(true);
    try {
      await onSave({
        channel,
        fullName,
        phone,
        address,
        fulfillment,
        note,
        dueDate: dueDate || null,
        marketplaceCode,
        depositPaid: isCodPay ? 0 : draftPaid,
        depositMethod:
          mode === "create"
            ? isCodPay || draftPaid <= 0
              ? ""
              : payLabel
            : collectAmount > 0
              ? payLabel || "Tiền mặt"
              : "",
        ...(collectAmount > 0 ? { collectAmount } : {}),
        customerShip: fulfillment === "pickup" || customerShip.trim() === "" ? null : digits(customerShip),
        shipBy: localIso(shipBy),
        autoCancelAt: null,
        paymentMethod: commercePay,
        netAmount: netAmount.trim() === "" ? null : digits(netAmount),
        designFileUrl: designFileUrl.trim() || null,
        albumId: albumId || null,
        ...(itemsLocked ? {} : { items }),
      });
      if (collectAmount > 0) setDeposit("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được đơn.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (fieldsLocked) return;
        void save();
      }}
    >
      <div className="space-y-4 xl:col-span-2">
        {lockNote ? <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">{lockNote}</p> : null}
        {statusLabel ? (
          <div className="rounded-xl bg-rose-600 px-4 py-3 text-center text-sm font-bold uppercase tracking-wide text-white shadow-sm">
            {statusLabel}
          </div>
        ) : null}

        <section className={card}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-base font-bold">Thông tin khách hàng</h2>
            {orderCode ? (
              <span className="rounded-full bg-[#2563eb] px-3 py-1 text-xs font-bold tracking-wide text-white">
                {orderCode}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Kênh cửa hàng" required>
              {mode === "create" ? (
                <select className={control} value={channel} disabled={fieldsLocked} onChange={(event) => changeChannel(event.target.value as Channel)}>
                  {channelList.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              ) : (
                <Input className="min-h-11" value={CHANNEL_LABEL[channel]} readOnly />
              )}
            </Field>
            <Field label="Nhận hàng">
              {isMarketplace(channel) ? (
                <Input className="min-h-11" value="Nhãn sàn" readOnly />
              ) : (
                <select
                  className={control}
                  value={fulfillment}
                  disabled={fieldsLocked}
                  onChange={(event) => {
                    const next = event.target.value as "pickup" | "delivery";
                    setFulfillment(next);
                    if (next === "pickup") {
                      setAddress("");
                      setCustomerShip("");
                    } else if (!customerShip.trim() && goods != null) {
                      setCustomerShip(String(shipEstimate(
                        chosen
                          .filter((line) => line.lineTotal != null)
                          .map((line) => {
                            const size = skuSize(line.sku);
                            return { width: size.width, height: size.height, amount: line.lineTotal ?? 0 };
                          }),
                        "delivery",
                        shipPolicy,
                      ).fee));
                    }
                  }}
                >
                  <option value="pickup">Lấy tại tiệm</option>
                  <option value="delivery">{compact ? "Giao" : "Tự giao"}</option>
                </select>
              )}
            </Field>
            <div className="relative md:col-span-2">
              <Field label="Khách hàng" required icon={<UserRound className="size-3.5" />}>
                <Input
                  className="min-h-11"
                  value={fullName}
                  required
                  disabled={fieldsLocked}
                  autoComplete="name"
                  placeholder="Nhập tên hoặc SĐT khách hàng…"
                  onFocus={() => setSuggestOpen(true)}
                  onBlur={() => window.setTimeout(() => setSuggestOpen(false), 150)}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    setSuggestOpen(true);
                  }}
                />
              </Field>
              {mode === "create" && suggestOpen && suggestions.length > 0 ? (
                <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-2xl border border-border bg-card p-1 shadow-lg">
                  {suggestions.map((customer) => (
                    <li key={customer.id}>
                      <button
                        type="button"
                        className="flex min-h-11 w-full flex-col items-start rounded-xl px-3 py-2 text-left hover:bg-muted"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setFullName(customer.name);
                          setPhone(customer.phone);
                          if (customer.address) setAddress(customer.address);
                          setSuggestOpen(false);
                        }}
                      >
                        <span className="font-semibold">{customer.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {customer.phone}
                          {customer.address ? ` · ${customer.address}` : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <Field label="Số điện thoại" required icon={<Phone className="size-3.5" />}>
              <Input className="min-h-11" value={phone} required disabled={fieldsLocked} inputMode="tel" autoComplete="tel" onChange={(event) => setPhone(event.target.value)} />
            </Field>
            {compact && fulfillment !== "delivery" ? null : (
            <div className="md:col-span-2">
              <Field label="Địa chỉ" icon={<MapPin className="size-3.5" />}>
                <Input className="min-h-11" value={address} disabled={fieldsLocked} required={fulfillment === "delivery" && !fieldsLocked} onChange={(event) => setAddress(event.target.value)} />
              </Field>
            </div>
            )}
            {channel === "tiktok" || channel === "shopee" ? (
              <Field label="Mã đơn sàn">
                <Input className="min-h-11" value={marketplaceCode} disabled={mode === "edit" || fieldsLocked} onChange={(event) => setMarketplaceCode(event.target.value)} />
              </Field>
            ) : null}
          </div>
        </section>

        <section className={card}>
          <h2 className="text-base font-bold">Ghi chú</h2>
          <Field label="Ghi chú">
            <Textarea className="min-h-28" value={note} disabled={fieldsLocked} placeholder="Ghi chú cho đơn hàng…" onChange={(event) => setNote(event.target.value)} />
          </Field>
        </section>

        <section className={card}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Danh sách sản phẩm</h2>
            {itemsLocked ? null : (
              <Button type="button" variant="ghost" className="h-9 px-2 text-sm font-semibold text-[#2563eb]" onClick={() => setPickerOpen(true)}>
                <Plus className="mr-1 size-4" />
                Thêm sản phẩm
              </Button>
            )}
          </div>
          {priced.length === 0 ? (
            <div className="rounded-xl border border-dashed px-3 py-10 text-center">
              <p className="text-sm text-muted-foreground">
                {mode === "create"
                  ? "Có thể lưu đơn trống để lấy mã QR gửi ảnh trước, rồi thêm sản phẩm sau."
                  : "Chưa có sản phẩm trong đơn."}
              </p>
              {itemsLocked ? null : (
                <Button type="button" className="mt-3 w-full" onClick={() => setPickerOpen(true)}>
                  <Plus className="mr-1 size-4" />
                  Thêm sản phẩm
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {priced.map((line, index) => (
                <ProductLine
                  key={line.key}
                  index={index}
                  line={line}
                  owner={owner}
                  locked={itemsLocked}
                  canRemove={!itemsLocked}
                  onQty={(quantity) => patchLine(line.key, { quantity })}
                  onVariant={(variant) => patchLine(line.key, { variant })}
                  onDiscount={(discount) => patchLine(line.key, { discount })}
                  onRemove={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                />
              ))}
              {itemsLocked ? null : (
                <Button type="button" variant="outline" className="w-full" onClick={() => setPickerOpen(true)}>
                  <Plus className="mr-1 size-4" />
                  Thêm sản phẩm
                </Button>
              )}
            </div>
          )}
          {itemsLocked ? null : (
            <ProductPickerDialog
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              catalog={sellable}
              channel={channel}
              initialSelected={lines.filter((line) => line.skuId).map((line) => ({ skuId: line.skuId, quantity: line.quantity }))}
              onConfirm={applyPicker}
            />
          )}
          <div className="space-y-2 border-t pt-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Tạm tính</span>
              <span className="font-semibold">{goods === null ? "Chưa đủ giá" : formatVnd(goods + lineDiscountSum)}</span>
            </div>
            {lineDiscountSum > 0 ? (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Giảm giá sản phẩm</span>
                <span className="font-medium">−{formatVnd(lineDiscountSum)}</span>
              </div>
            ) : null}
            {preservedOrderDiscount > 0 ? (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Giảm giá đơn</span>
                <span className="font-medium">−{formatVnd(preservedOrderDiscount)}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between border-t pt-2">
              <span className="font-semibold">Tổng</span>
              <span className="font-semibold">{goods === null ? "—" : formatVnd(Math.max(0, goods - preservedOrderDiscount))}</span>
            </div>
          </div>
        </section>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-4">
        <section className={`${card} min-w-0 max-w-full overflow-hidden`}>
          <h2 className="text-base font-bold">Lịch trình đơn hàng</h2>
          <Field label="Ngày hẹn giao / nhận" required={mode === "create" && !compact}>
            <div className="min-w-0 max-w-full overflow-hidden">
              <Input className="box-border min-h-11 min-w-0 max-w-full" type="date" min={vnYmd()} value={dueDate} disabled={fieldsLocked} onChange={(event) => setDueDate(event.target.value)} />
            </div>
          </Field>
          <p className="text-xs text-muted-foreground">
            {isMarketplace(channel) ? "Đơn sàn in nhãn của TikTok hoặc Shopee." : fulfillment === "delivery" ? "Tự giao — cần địa chỉ khách." : "Khách lấy tại tiệm."}
          </p>
          {fieldsLocked ? null : (
            <div className="min-w-0 max-w-full space-y-3 overflow-hidden">
              <Field label="Hạn gửi">
                <div className="min-w-0 max-w-full overflow-hidden">
                  <Input className="box-border min-h-11 min-w-0 max-w-full" type="datetime-local" value={shipBy} disabled={fieldsLocked} onChange={(event) => setShipBy(event.target.value)} />
                </div>
              </Field>
              {retail ? null : (
                <Field label="Thực nhận ước tính">
                  <MoneyInput className="min-h-11" value={netAmount} disabled={fieldsLocked} placeholder="Để trống thì tự tính" onValueChange={(value) => setNetAmount(value == null ? "" : String(value))} />
                </Field>
              )}
              <Field label="Link ảnh thiết kế">
                <Input className="min-h-11" value={designFileUrl} disabled={fieldsLocked} placeholder="Link Google Drive" onChange={(event) => setDesignFileUrl(event.target.value)} />
              </Field>
            </div>
          )}
        </section>

        <section className={card}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-bold">Tổng thanh toán</h2>
            <p className="text-xl font-extrabold text-[#2563eb]">
              {goods === null
                ? "—"
                : formatVnd(Math.max(0, goods - preservedOrderDiscount + (Number.isFinite(shipAmount) ? shipAmount : 0)))}
            </p>
          </div>
          <div className="space-y-2 text-sm">
            {fulfillment === "delivery" ? (
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Phí giao khách trả</span>
                  <MoneyInput
                    className="h-9 w-32 text-right"
                    value={customerShip}
                    disabled={fieldsLocked}
                    placeholder="0"
                    aria-label="Phí giao khách trả"
                    onValueChange={(value) => setCustomerShip(value == null ? "" : String(value))}
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
                  <span>
                    Gợi ý {formatVnd(shipHint.fee)}
                    {shipGap > 0 ? ` · còn thiếu ${formatVnd(shipGap)} để freeship` : shipHint.fee === 0 && goods != null ? " · đủ freeship" : ""}
                  </span>
                  <button
                    type="button"
                    className="font-semibold text-[#2563eb] hover:underline disabled:opacity-50"
                    disabled={fieldsLocked || goods == null}
                    onClick={() => {
                      setCustomerShip(String(shipHint.fee));
                      lastHintFee.current = shipHint.fee;
                    }}
                  >
                    Áp dụng gợi ý
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-muted-foreground">Lấy tại tiệm — không tính phí ship.</p>
            )}
            {payments.length > 0 ? (
              <ul className="space-y-2 border-t pt-3">
                {payments.map((payment, index) => {
                  const at = new Date(payment.at);
                  const when = Number.isNaN(at.getTime())
                    ? ""
                    : at.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
                  const editing = editingPaymentId === payment.id;
                  return (
                    <li key={payment.id || `${payment.at}-${index}`} className="rounded-xl border bg-slate-50/80 px-3 py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-foreground">Lần {index + 1}</p>
                        <p className="text-sm font-extrabold text-[#2563eb]">{formatVnd(payment.amount)}</p>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Người thu: <span className="font-semibold text-foreground">{payment.byName || "—"}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {when}
                        {payment.method ? ` · ${payment.method}` : ""}
                      </p>
                      {canEditPayments && !editing ? (
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            className="text-xs font-semibold text-[#2563eb] hover:underline"
                            disabled={paymentBusy}
                            onClick={() => {
                              setEditingPaymentId(payment.id);
                              setEditAmount(String(payment.amount));
                              setEditMethod(payment.method || "Tiền mặt");
                            }}
                          >
                            Sửa
                          </button>
                          {onDeletePayment ? (
                            <button
                              type="button"
                              className="text-xs font-semibold text-destructive hover:underline"
                              disabled={paymentBusy}
                              onClick={async () => {
                                if (!window.confirm("Xóa lần thanh toán này? Ví người thu sẽ trừ bù số đã ghi.")) return;
                                setPaymentBusy(true);
                                try {
                                  await onDeletePayment(payment.id);
                                  toast.success("Đã xóa thanh toán và trừ bù ví");
                                } catch (error) {
                                  toast.error(error instanceof Error ? error.message : "Không xóa được");
                                } finally {
                                  setPaymentBusy(false);
                                }
                              }}
                            >
                              Xóa
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                      {canEditPayments && editing && onUpdatePayment ? (
                        <div className="mt-2 space-y-2 rounded-lg border bg-background p-2">
                          <MoneyInput
                            className="h-9"
                            value={editAmount}
                            aria-label="Số tiền thanh toán"
                            onValueChange={(value) => setEditAmount(value == null ? "" : String(value))}
                          />
                          <select className={control} value={editMethod} onChange={(event) => setEditMethod(event.target.value)} aria-label="Hình thức thanh toán">
                            {[
                              ...RETAIL_PAYMENT_METHODS.filter((item) => item.id !== "cod").map((item) => item.label),
                              ...(editMethod && !RETAIL_PAYMENT_METHODS.some((item) => item.label === editMethod) ? [editMethod] : []),
                            ].map((method) => (
                              <option key={method} value={method}>
                                {method}
                              </option>
                            ))}
                          </select>
                          <p className="text-[11px] text-muted-foreground">Sửa/xóa sẽ trừ bù ví cá nhân người thu theo số mới.</p>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={paymentBusy || !Number.isFinite(digits(editAmount)) || digits(editAmount) <= 0}
                              onClick={async () => {
                                setPaymentBusy(true);
                                try {
                                  await onUpdatePayment({ id: payment.id, amount: digits(editAmount), method: editMethod });
                                  setEditingPaymentId(null);
                                  toast.success("Đã sửa thanh toán và cập nhật ví");
                                } catch (error) {
                                  toast.error(error instanceof Error ? error.message : "Không sửa được");
                                } finally {
                                  setPaymentBusy(false);
                                }
                              }}
                            >
                              Lưu
                            </Button>
                            <Button type="button" size="sm" variant="ghost" disabled={paymentBusy} onClick={() => setEditingPaymentId(null)}>
                              Hủy
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="border-t pt-3 text-xs text-muted-foreground">Chưa có lần thu nào.</p>
            )}
            <div className="flex justify-between border-t pt-3 text-sm">
              <span className="font-medium text-emerald-700">Đã thanh toán</span>
              <span className="font-bold text-emerald-700">{formatVnd(isCodPay && mode === "create" ? 0 : paid)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className={`font-medium ${remain !== null && remain <= 0 ? "text-emerald-700" : "text-amber-700"}`}>
                {remain !== null && remain < 0 ? "Dư tiền" : "Còn lại"}
              </span>
              <span className={`font-bold ${remain !== null && remain <= 0 ? "text-emerald-700" : "text-amber-700"}`}>
                {remain === null ? "—" : formatVnd(Math.abs(remain))}
              </span>
            </div>
          </div>
          {canCollect && payOpen ? (
            <div className="space-y-3 rounded-xl border border-[#2563eb]/20 bg-[#2563eb]/5 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#2563eb]">Thanh toán</p>
                <button
                  type="button"
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setPayOpen(false);
                    setDeposit("");
                  }}
                >
                  Đóng
                </button>
              </div>
              <Field label="Hình thức" required={mode === "create"}>
                <select
                  className={control}
                  value={commercePay}
                  disabled={fieldsLocked}
                  onChange={(event) => {
                    const next = event.target.value as PaymentMethod;
                    setCommercePay(next);
                    if (next === "cod") setDeposit("");
                  }}
                >
                  {mode === "edit" && !commercePay ? <option value="">Chưa chọn</option> : null}
                  {payChoices.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              {isCodPay ? (
                <p className="text-[12px] text-muted-foreground">
                  COD không thu ngay. Tiền thu hộ ghi sau khi đối soát vận chuyển tại Đối soát COD — không cộng ví lúc lưu.
                </p>
              ) : (
                <>
                  <Field label={mode === "create" ? "Số tiền thu" : "Thu thêm lần này"}>
                    <MoneyInput
                      placeholder="0"
                      value={deposit}
                      disabled={fieldsLocked}
                      autoFocus
                      onValueChange={(value) => setDeposit(value == null ? "" : String(value))}
                    />
                  </Field>
                  <p className="text-[12px] text-muted-foreground">
                    {mode === "create"
                      ? "Số tiền cộng vào ví khi bấm Lưu đơn. Để trống hoặc 0 nếu chưa thu."
                      : "Nhập số thu thêm rồi bấm Cập nhật — hình thức và tiền ghi cùng lúc."}
                  </p>
                </>
              )}
              {transfer && !isCodPay ? (
                <div className="rounded-lg border bg-background p-3 text-center">
                  <img src={transfer.image} alt={`Mã chuyển khoản ${transfer.content}`} className="mx-auto h-36 w-36" />
                  <p className="mt-2 text-xs text-muted-foreground">
                    {transfer.bank} · {transfer.holder}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Nội dung CK: <strong className="font-mono text-foreground">{transfer.content}</strong>
                    {transfer.token ? (
                      <>
                        {" "}
                        · mã đối soát <strong className="font-mono text-[#2563eb]">{transfer.token}</strong>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Mã QR + SB in trên hóa đơn K80.</p>
                </div>
              ) : null}
            </div>
          ) : null}
          {albumId ? <p className="text-[11px] font-medium text-primary">Ảnh từ album sẽ gắn vào đơn khi lưu.</p> : null}
          <div className="grid gap-2">
            {canCollect && !payOpen ? (
              <Button
                type="button"
                className="min-h-12 w-full bg-[#2563eb] text-base font-bold text-white hover:bg-[#1d4ed8]"
                disabled={fieldsLocked}
                onClick={() => setPayOpen(true)}
              >
                Thanh toán
              </Button>
            ) : null}
            {mode === "edit" && orderCode ? (
              <Button asChild type="button" variant="outline" className="min-h-12 w-full text-base font-bold">
                <Link to="/admin/phieu/$code" params={{ code: orderCode }}>
                  In hóa đơn
                </Link>
              </Button>
            ) : null}
            <Button
              type="submit"
              variant={canCollect && !payOpen ? "outline" : "default"}
              className={`min-h-12 w-full text-base font-bold ${canCollect && payOpen ? "bg-[#2563eb] text-white hover:bg-[#1d4ed8]" : ""}`}
              disabled={saving || fieldsLocked}
            >
              {saving ? "Đang lưu..." : mode === "create" ? "Lưu đơn hàng" : "Cập nhật"}
            </Button>
          </div>
        </section>
      </aside>
    </form>
  );
}

function Field({ label, children, required, icon }: { label: string; children: ReactNode; required?: boolean; icon?: ReactNode }) {
  return (
    <Label className="block space-y-1 text-sm font-semibold">
      <span className="inline-flex items-center gap-1.5">
        {icon ? <span className="text-muted-foreground">{icon}</span> : null}
        {label}
        {required ? <span className="text-destructive">*</span> : null}
      </span>
      {children}
    </Label>
  );
}

function ProductLine({
  index,
  line,
  owner,
  locked,
  canRemove,
  onQty,
  onVariant,
  onDiscount,
  onRemove,
}: {
  index: number;
  line: Line & { sku?: DeskSku; listed: number | null; unit: number | null; lineTotal: number | null };
  owner: boolean;
  locked: boolean;
  canRemove: boolean;
  onQty: (quantity: number) => void;
  onVariant: (variant: string) => void;
  onDiscount: (discount: string) => void;
  onRemove: () => void;
}) {
  const [editVariant, setEditVariant] = useState(Boolean(line.variant.trim()));
  const title = line.sku ? skuTitle(line.sku) : "Chưa chọn sản phẩm";

  return (
    <div className="rounded-2xl border border-border/80 bg-card p-3 shadow-sm">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-snug font-bold text-foreground">{title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {line.sku ? (
              <span className="rounded-full bg-blue-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700">
                {line.sku.code}
              </span>
            ) : null}
            {line.variant.trim() && !editVariant ? (
              <button
                type="button"
                className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                disabled={locked}
                onClick={() => setEditVariant(true)}
              >
                {line.variant}
              </button>
            ) : null}
            {!locked && (editVariant || !line.variant.trim()) ? (
              editVariant ? (
                <Input
                  className="h-7 w-36 rounded-full px-2 text-xs"
                  value={line.variant}
                  disabled={locked}
                  placeholder="Mẫu / phân loại"
                  aria-label={`Mẫu dòng ${index + 1}`}
                  onChange={(event) => onVariant(event.target.value)}
                  onBlur={() => {
                    if (!line.variant.trim()) setEditVariant(false);
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="text-[11px] font-medium text-blue-700"
                  onClick={() => setEditVariant(true)}
                >
                  + Mẫu
                </button>
              )
            ) : null}
          </div>
        </div>
        {canRemove ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8 shrink-0 text-red-500 hover:bg-red-50 hover:text-red-600"
            aria-label="Xóa sản phẩm"
            onClick={onRemove}
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-3 items-end gap-2">
        <label className="min-w-0 space-y-1">
          <span className="block text-[11px] font-semibold text-muted-foreground">Giá:</span>
          <p className="flex h-9 items-center justify-center text-sm font-medium" aria-label={`Đơn giá dòng ${index + 1}`}>
            {line.unit === null ? "Chưa có giá" : formatVnd(line.unit)}
          </p>
        </label>
        <label className="min-w-0 space-y-1">
          <span className="block text-[11px] font-semibold text-muted-foreground">SL:</span>
          <div className="flex h-9 items-center rounded-full border border-input bg-background">
            <button
              type="button"
              className="flex size-8 shrink-0 items-center justify-center text-muted-foreground disabled:opacity-40"
              aria-label={`Giảm số lượng dòng ${index + 1}`}
              disabled={locked || line.quantity <= 1}
              onClick={() => onQty(line.quantity - 1)}
            >
              <Minus className="size-3.5" />
            </button>
            <Input
              className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 text-center shadow-none focus-visible:ring-0"
              inputMode="numeric"
              disabled={locked}
              aria-label={`Số lượng dòng ${index + 1}`}
              value={line.quantity}
              onChange={(event) => onQty(Math.min(500, Math.max(1, Number(event.target.value.replace(/\D/g, "")) || 1)))}
            />
            <button
              type="button"
              className="flex size-8 shrink-0 items-center justify-center text-muted-foreground disabled:opacity-40"
              aria-label={`Tăng số lượng dòng ${index + 1}`}
              disabled={locked || line.quantity >= 500}
              onClick={() => onQty(line.quantity + 1)}
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </label>
        <label className="min-w-0 space-y-1">
          <span className="block text-[11px] font-semibold text-muted-foreground">Giảm:</span>
          <MoneyInput
            className="h-9 rounded-full px-2 text-center text-sm"
            aria-label={`Giảm giá dòng ${index + 1}`}
            placeholder="0"
            value={line.discount}
            disabled={locked}
            onValueChange={(value) => onDiscount(value == null ? "" : String(value))}
          />
        </label>
      </div>

      <p className="mt-2 text-right text-base font-extrabold text-blue-700">
        {line.sku ? formatMaybe(line.lineTotal) : "—"}
      </p>
    </div>
  );
}
