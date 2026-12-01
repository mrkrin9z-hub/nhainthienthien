import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { OrderCommercePanel } from "@/components/admin/order-commerce";
import { OrderDesk, type DeskSku } from "@/components/admin/order-desk";
import { OrderQrDialog, OrderUploadCard } from "@/components/admin/order-qr-dialog";
import { WaybillBox } from "@/components/admin/waybill-box";
import { canPreviewPhoto, PhotoViewer, saveStaffFile, saveStaffFiles, staffThumb } from "@/components/photo-thumb";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { formatMaybe } from "@/lib/brand";
import { DeleteOrderDialog } from "@/components/admin/delete-order-dialog";
import { changeStatus, deleteDeposit, getMe, getOrderDetail, getSkuOptions, loadSettings, markApproval, orderUploadLink, recordDeposit, reviseOrder, saveNote, savePackCheck, saveReprint, setPrintChoice, storeShipping, updateDeposit } from "@/lib/admin.functions";
import { publicConfigQueryOptions } from "@/lib/catalog.functions";
import { isMergedWoodAlias } from "@/domain/calc";
import { isMarketplace, listStatusChoices, type PaymentMethod } from "@/domain/order-desk";
import { marketplaceEditLocked } from "@/domain/order-edit";
import { JT_CARRIER, jtOrder } from "@/domain/jt";
import { CHANNEL_LABEL, STATUS_LABEL, type OrderStatus } from "@/domain/types";
import { channelLabelOf } from "@/lib/display-labels";

function localDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

export const Route = createFileRoute("/admin/don-hang/$code")({
  component: OrderDetailPage,
});

const FILE_KIND: Record<string, string> = {
  original: "Ảnh gốc",
  design: "Thiết kế",
  approval: "Duyệt",
  packing_video: "Video đóng gói",
  packing_photo: "Ảnh gói hàng",
};

function statusOptionLabel(shipMode: string | undefined, status: OrderStatus): string {
  if (status === "xong") return shipMode === "pickup" ? "Khách đã nhận" : "Đã giao";
  return STATUS_LABEL[status];
}

function OrderDetailPage() {
  const { code } = Route.useParams();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: () => getMe() });
  const order = useQuery({ queryKey: ["order", code], queryFn: () => getOrderDetail({ data: { code } }) });
  const [note, setNote] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [tab, setTab] = useState("thong-tin");
  const [override, setOverride] = useState(false);
  const [reason, setReason] = useState("");
  const [statusBusy, setStatusBusy] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null);
  const [statusReason, setStatusReason] = useState("");
  const [openFile, setOpenFile] = useState<string | null>(null);
  const [savingFiles, setSavingFiles] = useState(false);
  const skus = useQuery({ queryKey: ["sku-options"], queryFn: () => getSkuOptions(), enabled: me.data?.role !== "production" });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => loadSettings(), enabled: me.data?.role === "owner" });
  const publicCfg = useQuery(publicConfigQueryOptions);
  const data = order.data;
  const role = me.data?.role;
  const closed = data?.status === "huy" || data?.status === "xong";
  const shipSettings = settings.data?.settings;
  const shipPolicy = shipSettings
    ? {
        ...(shipSettings.shipSmallFee != null ? { smallFee: shipSettings.shipSmallFee } : {}),
        ...(shipSettings.shipLargeFee != null ? { largeFee: shipSettings.shipLargeFee } : {}),
        ...(shipSettings.shipSmallFreeFrom != null ? { smallFreeFrom: shipSettings.shipSmallFreeFrom } : {}),
        ...(shipSettings.shipLargeFreeFrom != null ? { largeFreeFrom: shipSettings.shipLargeFreeFrom } : {}),
        ...(shipSettings.shipLargeMinCm != null ? { largeMinCm: shipSettings.shipLargeMinCm } : {}),
      }
    : publicCfg.data?.ship ?? null;

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["order", code] });
  }

  async function applyStatus(status: OrderStatus, noteText: string) {
    if (!data) return;
    setStatusBusy(true);
    try {
      await changeStatus({
        data: { orderId: data.id, status, note: noteText, ownerOverride: override },
      });
      toast.success(statusOptionLabel(data.shipMode, status));
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không đổi được trạng thái.");
    } finally {
      setStatusBusy(false);
    }
  }

  function requestStatus(status: OrderStatus) {
    if (!data || status === data.status) return;
    if (status === "huy" || data.status === "xong" || data.status === "huy") {
      setStatusReason("");
      setPendingStatus(status);
      return;
    }
    void applyStatus(status, "");
  }

  if (!data) return <p className="text-muted-foreground">{order.isError ? (order.error as Error).message : "Đang tải đơn…"}</p>;

  const statusRole = role === "production" ? "production" : role === "sale" ? "sale" : "owner";
  const statusChoices = listStatusChoices({ status: data.status, role: statusRole, channel: data.channel });
  const currentStatus = (data.status in STATUS_LABEL ? data.status : "nhan_don") as OrderStatus;
  const retail = !isMarketplace(data.channel);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Chỉnh sửa đơn hàng</h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{data.code}</span>
            {" · "}
            <span className="font-medium text-foreground">{data.customerName}</span>
            {" · "}
            {data.phone}
            {" · "}
            {channelLabelOf(data.channel, data.channelLabel)}
            {data.late ? <strong className="text-destructive"> · Trễ mốc</strong> : null}
            {data.stockWarning ? <span className="text-amber-700"> · {data.stockWarning}</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="h-11 min-w-[10rem] rounded-md border bg-background px-2 text-sm font-semibold"
            aria-label={`Trạng thái ${data.code}`}
            value={currentStatus}
            disabled={statusBusy || statusChoices.length === 0}
            onChange={(event) => requestStatus(event.target.value as OrderStatus)}
          >
            <option value={currentStatus}>{statusOptionLabel(data.shipMode, currentStatus)}</option>
            {statusChoices
              .filter((status) => status !== currentStatus)
              .map((status) => (
                <option key={status} value={status}>
                  {statusOptionLabel(data.shipMode, status)}
                </option>
              ))}
          </select>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/admin/phieu/$code" params={{ code: data.code }}>In hóa đơn</Link>
          </Button>
          {role === "owner" ? <DeleteOrderDialog orderId={data.id} orderCode={data.code} /> : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="inline-flex size-9 items-center justify-center rounded-md border" aria-label={`Thao tác ${data.code}`}>
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {role !== "production" && (data.channel === "tai_tiem" || data.channel === "facebook") ? (
                <DropdownMenuItem asChild>
                  <Link to="/admin/tem/$code" params={{ code: data.code }}>In tem 100×150</Link>
                </DropdownMenuItem>
              ) : null}
              {role !== "production" ? (
                <DropdownMenuItem asChild>
                  <Link to="/admin/khach/$id" params={{ id: data.customerId }}>Hồ sơ khách</Link>
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {role === "owner" ? (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
          Bỏ qua cọc / checklist khi đổi trạng thái
        </label>
      ) : null}
      <div className="flex gap-1 overflow-x-auto rounded-xl border bg-card px-1 pt-1 shadow-sm">
        {(
          [
            ["thong-tin", "Thông tin"],
            ["anh", "Hình ảnh"],
            ["giao", "Lịch trình"],
            ["lich-su", "Lịch sử"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold ${tab === id ? "bg-[#2563eb] text-white" : "text-muted-foreground hover:bg-muted"}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "thong-tin" ? (
        <>
        {role === "production" ? (
          <section className="rounded-md border bg-card p-4">
            <h2 className="font-semibold text-primary">Sản phẩm</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {data.items.map((item) => (
                <li key={item.id}>
                  {item.quantity}× {item.name}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <OrderDesk
            key={data.id}
            mode="edit"
            retail={retail}
            owner={role === "owner"}
            orderCode={data.code}
            statusLabel={statusOptionLabel(data.shipMode, currentStatus)}
            fieldsLocked={marketplaceEditLocked(data.channel) || closed}
            itemsLocked={marketplaceEditLocked(data.channel) || closed}
            lockNote={
              marketplaceEditLocked(data.channel)
                ? "Đơn TikTok hoặc Shopee lấy từ sàn. Khách, sản phẩm, giá và thu tiền bị khóa."
                : closed
                  ? "Đơn đã hủy hoặc đã xong. Đổi trạng thái ở select phía trên rồi mới sửa."
                  : data.printDeducted || data.packDeducted
                    ? "Đơn đã trừ kho — thêm/sửa sản phẩm sẽ hoàn kho dòng cũ rồi trừ lại theo dòng mới."
                    : ""
            }
            catalog={((skus.data ?? []) as DeskSku[]).filter((sku) => !isMergedWoodAlias(sku) || data.items.some((item) => item.skuId === sku.id))}
            shipPolicy={shipPolicy}
            paidSoFar={data.depositPaid ?? 0}
            payments={data.payments ?? []}
            transfer={data.transfer?.image ? data.transfer : null}
            onUpdatePayment={async (payment) => {
              await updateDeposit({
                data: { orderId: data.id, paymentId: payment.id, amount: payment.amount, method: payment.method },
              });
              await refresh();
            }}
            onDeletePayment={async (paymentId) => {
              await deleteDeposit({ data: { orderId: data.id, paymentId } });
              await refresh();
            }}
            initial={{
              channel: data.channel,
              fullName: data.customerName,
              phone: data.phone,
              address: data.address,
              fulfillment: data.fulfillment,
              note: data.customerNote,
              dueDate: data.dueDate ? data.dueDate.slice(0, 10) : "",
              marketplaceCode: data.marketplaceCode,
              discount: data.discount,
              customerShip: data.shipping?.customerShip ?? null,
              shipBy: localDateTime(data.shipBy),
              designFileUrl: data.designFileUrl || "",
              paymentMethod: (data.paymentMethod as PaymentMethod) || "",
              lines: data.items.map((item) => ({
                key: item.id,
                skuId: item.skuId,
                quantity: item.quantity,
                variant: item.variant || "",
                unitPrice: item.unitPrice === null ? "" : String(item.unitPrice),
                discount: item.discount ?? 0,
              })),
            }}
            onSave={async (value) => {
              await reviseOrder({
                data: {
                  orderId: data.id,
                  fullName: value.fullName,
                  phone: value.phone,
                  address: value.address,
                  fulfillment: value.fulfillment,
                  note: value.note,
                  dueDate: value.dueDate,
                  discount: value.discount,
                  customerShip: value.customerShip,
                  shipBy: value.shipBy ?? null,
                  paymentMethod: value.paymentMethod,
                  designFileUrl: value.designFileUrl ?? null,
                  ...(value.items ? { items: value.items } : {}),
                },
              });
              if (value.collectAmount && value.collectAmount > 0) {
                await recordDeposit({
                  data: {
                    orderId: data.id,
                    amount: value.collectAmount,
                    method: value.depositMethod || "Tiền mặt",
                  },
                });
                toast.success("Đã cập nhật đơn và ghi tiền vào ví");
              } else {
                toast.success("Đã cập nhật đơn");
              }
              await refresh();
            }}
          />
        )}
        {!retail && role !== "production" ? (
          <details className="rounded-md border bg-card p-4">
            <summary className="cursor-pointer text-sm font-semibold text-primary">Thông tin sàn</summary>
            <div className="mt-3">
              <OrderCommercePanel order={data} money={role !== "production"} />
            </div>
          </details>
        ) : null}
        <details className="rounded-md border bg-card p-4">
          <summary className="cursor-pointer text-sm font-semibold text-primary">Thêm · QR ảnh · trả lời · ghi chú</summary>
          <div className="mt-3 space-y-4">
            <OrderUploadCard orderId={data.id} code={data.code} cancelled={data.status === "huy"} />
            <div>
              <p className="text-sm">{data.reply}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  className="min-h-10"
                  onClick={() => {
                    void navigator.clipboard.writeText(data.reply);
                    toast.success("Đã chép câu trả lời");
                  }}
                >
                  Chép câu trả lời
                </Button>
                {role !== "production" && (data.status === "giao" || data.status === "xong") ? (
                  <Button
                    variant="outline"
                    className="min-h-10"
                    onClick={() => {
                      void orderUploadLink({ data: { orderId: data.id, rotate: false } })
                        .then(async (result) => {
                          const link = `${window.location.origin}/danh-gia/${result.token}`;
                          await navigator.clipboard.writeText(link);
                          toast.success("Đã chép câu hỏi cho khách");
                        })
                        .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Không tạo được link."));
                    }}
                  >
                    Chép câu hỏi đánh giá
                  </Button>
                ) : null}
              </div>
            </div>
            {role !== "production" ? (
              <div>
                <p className="text-sm font-semibold">Ghi chú nội bộ</p>
                <Textarea className="mt-2" value={note ?? data.internalNote} onChange={(e) => setNote(e.target.value)} />
                <Button
                  className="mt-2 min-h-10"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await saveNote({ data: { orderId: data.id, note: note ?? data.internalNote } });
                      toast.success("Đã lưu ghi chú");
                      await refresh();
                    } catch (error) {
                      toast.error((error as Error).message);
                    }
                  }}
                >
                  Lưu ghi chú
                </Button>
              </div>
            ) : null}
            {role !== "production" ? (
              <div>
                <p className="text-sm font-semibold">In lại</p>
                <p className="text-xs text-muted-foreground">Trong 3 ngày sau giao, in lại nếu lỗi xưởng.</p>
                <Textarea className="mt-2" placeholder="Lý do khách báo" value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="mt-2 flex gap-2">
                  <Button
                    className="min-h-10"
                    onClick={async () => {
                      await saveReprint({ data: { orderId: data.id, reason, decision: "reprint", extraCost: null, uses: [] } });
                      toast.success("Đã ghi in lại");
                      setReason("");
                      await refresh();
                    }}
                  >
                    In lại
                  </Button>
                  <Button
                    variant="outline"
                    className="min-h-10"
                    onClick={async () => {
                      await saveReprint({ data: { orderId: data.id, reason, decision: "reject", extraCost: null, uses: [] } });
                      toast.success("Đã từ chối");
                      await refresh();
                    }}
                  >
                    Từ chối
                  </Button>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {data.reprints.map((item) => (
                    <li key={item.id}>
                      {item.decision === "reprint" ? "In lại" : item.decision === "reject" ? "Từ chối" : "Chờ"} · {item.reason}
                      {item.overdue ? <strong className="text-destructive"> · Quá hạn</strong> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {role === "owner" && data.quote ? (
              <div>
                <p className="text-sm font-semibold">Lãi gộp (định mức hiện tại)</p>
                <ul className="mt-1 space-y-1 text-sm">
                  {data.quote.map((quote, index) =>
                    quote ? (
                      <li key={index}>
                        {quote.profit === null ? "Chưa đủ số" : `${formatMaybe(quote.profit)} (${quote.marginPercent}%)`}
                        {quote.tone === "red" ? " · LỖ" : quote.tone === "yellow" ? " · dưới ngưỡng" : ""}
                      </li>
                    ) : null,
                  )}
                </ul>
              </div>
            ) : null}
          </div>
        </details>
        </>
      ) : null}

      {tab === "giao" ? (
        <div className="space-y-4">
          <PackBox
            orderId={data.id}
            check={data.packCheck}
            hasPhoto={data.hasPackingPhoto}
            photoId={data.files.find((file) => file.kind === "packing_photo")?.id ?? null}
            closed={closed}
            onDone={refresh}
          />
          {role !== "production" ? (
            <ShippingForm
              orderId={data.id}
              shipping={data.shipping}
              channel={data.channel}
              source={data.source}
              fulfillment={data.fulfillment}
              status={data.status}
              address={data.address}
              onDone={refresh}
            />
          ) : (
            <p className="text-sm">
              Hãng: {data.shipping?.carrier || "chưa ghi"} · Vận đơn: {data.shipping?.tracking || "chưa có"}
              {data.shipping?.carrierStatus ? ` · ${data.shipping.carrierStatus}` : ""}
            </p>
          )}
        </div>
      ) : null}

      {tab === "anh" ? (
      <>
      <section className="rounded-md border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-primary">Hình ảnh</h2>
          <div className="flex flex-wrap gap-2">
            {data.files.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={savingFiles}
                onClick={() => {
                  setSavingFiles(true);
                  void saveStaffFiles(
                    data.files.map((file) => ({ id: file.id, name: file.name })),
                    `${data.code}-anh.zip`,
                  )
                    .then(() => toast.success(data.files.length > 1 ? "Đã tải một file zip về máy." : "Đã tải file về máy."))
                    .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Không tải được file."))
                    .finally(() => setSavingFiles(false));
                }}
              >
                {savingFiles ? "Đang tải…" : "Tải tất cả về máy"}
              </Button>
            ) : null}
            {role !== "production" && data.status !== "huy" ? (
              <Button type="button" variant="outline" className="min-h-11" onClick={() => setQrOpen(true)}>
                Mã QR ảnh
              </Button>
            ) : null}
          </div>
        </div>
        {data.files.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Chưa có file.</p> : null}
        {data.files.some((file) => file.kind === "original") ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {data.files.filter((file) => file.kind === "original" && file.print).length > 0
              ? `Khách chọn ${data.files.filter((file) => file.kind === "original" && file.print).length} ảnh để in.`
              : "Chưa chọn ảnh. Xưởng in mọi ảnh gốc cho đến khi có ảnh được đánh dấu."}
          </p>
        ) : null}
        <ul className="mt-3 grid grid-cols-3 gap-2">
          {data.files.filter((file) => canPreviewPhoto(file)).map((file) => (
            <li key={file.id}>
              <button type="button" className="block w-full overflow-hidden rounded-2xl border border-border bg-muted text-left" onClick={() => setOpenFile(file.id)}>
                <img src={staffThumb(file.id)} alt={file.name} className="aspect-square w-full object-cover" />
                <span className="block truncate px-2 pt-1 text-xs font-semibold">{file.name}</span>
                <span className="block truncate px-2 text-[11px] text-muted-foreground">{FILE_KIND[file.kind] ?? file.kind}</span>
                {"comment" in file && typeof file.comment === "string" && file.comment.trim() ? (
                  <span className="block px-2 pb-1 text-[11px] text-foreground/80">{file.comment}</span>
                ) : null}
              </button>
              {file.kind === "original" || file.kind === "design" || file.kind === "approval" ? (
                <div className="flex flex-col">
                  {file.kind === "original" ? (
                    <button
                      type="button"
                      className={`w-full px-2 py-1 text-left text-[11px] font-semibold ${file.print ? "text-primary" : "text-muted-foreground"}`}
                      onClick={() => {
                        void setPrintChoice({ data: { orderId: data.id, fileId: file.id, print: !file.print } })
                          .then(() => refresh())
                          .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Không lưu được lựa chọn."));
                      }}
                    >
                      {file.print ? "Bỏ chọn in" : "In ảnh này"}
                    </button>
                  ) : null}
                  {role !== "production" && file.kind !== "approval" ? (
                    <button
                      type="button"
                      className="w-full px-2 py-1 text-left text-[11px] font-semibold text-primary"
                      onClick={() => {
                        void markApproval({ data: { orderId: data.id, fileId: file.id } })
                          .then(() => {
                            toast.success("Đã đánh dấu khách duyệt ảnh này");
                            return refresh();
                          })
                          .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Không lưu được ảnh duyệt."));
                      }}
                    >
                      Khách đã duyệt ảnh này
                    </button>
                  ) : (
                    <span className="block px-2 pb-2 text-[11px] font-semibold text-primary">Ảnh khách đã duyệt</span>
                  )}
                </div>
              ) : (
                <span className="block px-2 pb-2" />
              )}
            </li>
          ))}
        </ul>
        <ul className="mt-2 space-y-2 text-sm">
          {data.files.filter((file) => !canPreviewPhoto(file)).map((file) => (
            <li key={file.id}>
              <button type="button" className="font-semibold text-primary" onClick={() => void saveStaffFile(file.id, file.name).catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Không tải được file."))}>
                {file.name}
              </button>
              <span className="text-muted-foreground"> · {FILE_KIND[file.kind] ?? file.kind}</span>
            </li>
          ))}
        </ul>
      </section>
      {openFile ? (
        <PhotoViewer
          src={staffThumb(openFile, true)}
          name={data.files.find((file) => file.id === openFile)?.name ?? "Ảnh"}
          downloadHref={`/api/staff/file/${openFile}`}
          onClose={() => setOpenFile(null)}
        />
      ) : null}
      {qrOpen ? <OrderQrDialog open={qrOpen} onOpenChange={setQrOpen} orderId={data.id} code={data.code} /> : null}
      </>
      ) : null}

      {tab === "lich-su" ? (
      <section className="rounded-md border bg-card p-4">
        <h2 className="font-bold text-primary">Lịch sử</h2>
        {(data.itemChanges ?? []).length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm">
            {data.itemChanges.map((item, index) => (
              <li key={`item-${index}`}>
                {new Date(item.at).toLocaleString("vi-VN")} · Đổi sản phẩm · {item.byName || "Hệ thống"} · {item.note}
              </li>
            ))}
          </ul>
        ) : null}
        <ul className="mt-2 space-y-1 text-sm">
          {data.history.map((item, index) => (
            <li key={index}>
              {new Date(item.at).toLocaleString("vi-VN")} · {item.toLabel} · {item.byName}
              {item.note ? ` · ${item.note}` : ""}
            </li>
          ))}
        </ul>
      </section>
      ) : null}

      <Dialog
        open={pendingStatus != null}
        onOpenChange={(open) => {
          if (!open) setPendingStatus(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingStatus ? `${data.code} · ${statusOptionLabel(data.shipMode, pendingStatus)}` : "Đổi trạng thái"}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {pendingStatus === "huy" ? "Hủy đơn cần ghi lý do." : "Mở lại đơn cần ghi lý do."}
          </p>
          <Input
            value={statusReason}
            placeholder="Lý do"
            aria-label="Lý do đổi trạng thái"
            onChange={(event) => setStatusReason(event.target.value)}
          />
          <Button
            type="button"
            disabled={!statusReason.trim() || !pendingStatus || statusBusy}
            onClick={() => {
              if (!pendingStatus) return;
              const next = pendingStatus;
              setPendingStatus(null);
              void applyStatus(next, statusReason.trim());
            }}
          >
            Xác nhận
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PackBox({
  orderId,
  check,
  hasPhoto,
  photoId,
  closed,
  onDone,
}: {
  orderId: string;
  check: { ep: boolean; bo: boolean; tem: boolean };
  hasPhoto: boolean;
  photoId: string | null;
  closed: boolean;
  onDone: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const rows = [
    ["ep", "Đã ép"],
    ["bo", "Đã bo viền"],
    ["tem", "Đã dán tem"],
  ] as const;

  async function toggle(key: "ep" | "bo" | "tem") {
    try {
      await savePackCheck({ data: { orderId, ...check, [key]: !check[key] } });
      await onDone();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được.");
    }
  }

  return (
    <section className="rounded-md border bg-card p-4">
      <h2 className="font-bold text-primary">Trước khi giao</h2>
      <p className="mt-1 text-sm text-muted-foreground">Ba việc này và một ảnh gói phải xong rồi mới chuyển sang Giao.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {rows.map(([key, label]) => (
          <label key={key} className="flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm font-semibold">
            <input type="checkbox" checked={check[key]} disabled={closed || busy} onChange={() => void toggle(key)} />
            {label}
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {photoId ? <img src={staffThumb(photoId)} alt="Ảnh gói hàng" className="size-16 rounded-xl object-cover" /> : null}
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold">
          {hasPhoto ? "Đổi ảnh gói" : "Chụp ảnh gói"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={closed || busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setBusy(true);
              const body = new FormData();
              body.set("orderId", orderId);
              body.set("file", file);
              void fetch("/api/staff/packing-photo", { method: "POST", body })
                .then(async (response) => {
                  if (!response.ok) throw new Error(await response.text());
                  toast.success("Đã lưu ảnh gói");
                  await onDone();
                })
                .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Không lưu được ảnh gói."))
                .finally(() => setBusy(false));
            }}
          />
        </label>
        {hasPhoto ? <span className="text-sm text-muted-foreground">Đã có ảnh gói.</span> : <span className="text-sm text-muted-foreground">Chưa có ảnh gói.</span>}
      </div>
    </section>
  );
}

function ShippingForm({
  orderId,
  shipping,
  channel,
  source,
  fulfillment,
  status,
  address,
  onDone,
}: {
  orderId: string;
  shipping?: { carrier: string; tracking: string; shipFee: number | null; codAmount: number | null; customerShip?: number | null; carrierStatus?: string };
  channel: string;
  source: string;
  fulfillment: string;
  status: string;
  address: string;
  onDone: () => Promise<void>;
}) {
  const jt = jtOrder({ channel, source, fulfillment });
  const [carrier, setCarrier] = useState(shipping?.carrier || (jt ? JT_CARRIER : ""));
  const [tracking, setTracking] = useState(shipping?.tracking ?? "");
  const [shipFee, setShipFee] = useState(shipping?.shipFee === null || shipping?.shipFee === undefined ? "" : String(shipping.shipFee));
  const [customerShip, setCustomerShip] = useState(shipping?.customerShip === null || shipping?.customerShip === undefined ? "" : String(shipping.customerShip));
  const [codAmount, setCodAmount] = useState(shipping?.codAmount === null || shipping?.codAmount === undefined ? "" : String(shipping.codAmount));
  return (
    <section className="glass-card space-y-2 rounded-3xl p-4">
      <h2 className="font-bold text-primary">Giao hàng</h2>
      {jt ? (
        <p className="text-xs text-muted-foreground">
          Đơn web giao tận nơi và đơn Facebook mặc định J&T Express. Có khóa thì bấm Tạo vận đơn. Chưa có khóa thì ghi mã và phí bằng tay. Tem in khổ 100×150.
        </p>
      ) : null}
      <Input className="min-h-12" placeholder="Hãng vận chuyển" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
      <Input className="min-h-12" placeholder="Mã vận đơn" value={tracking} onChange={(e) => setTracking(e.target.value)} />
      <MoneyInput className="min-h-12" placeholder="Phí hãng (nội bộ)" value={shipFee} onValueChange={(value) => setShipFee(value == null ? "" : String(value))} />
      <MoneyInput className="min-h-12" placeholder="Phí giao khách trả" value={customerShip} onValueChange={(value) => setCustomerShip(value == null ? "" : String(value))} />
      <MoneyInput className="min-h-12" placeholder="Tiền thu hộ COD" value={codAmount} onValueChange={(value) => setCodAmount(value == null ? "" : String(value))} />
      <Button
        className="min-h-11"
        onClick={async () => {
          try {
            await storeShipping({
              data: {
                orderId,
                carrier,
                tracking,
                shipFee: shipFee === "" ? null : Number(shipFee),
                customerShip: customerShip === "" ? null : Number(customerShip),
                codAmount: codAmount === "" ? null : Number(codAmount),
              },
            });
            toast.success("Đã lưu giao hàng");
            await onDone();
          } catch (error) {
            toast.error((error as Error).message);
          }
        }}
      >
        Lưu giao hàng
      </Button>
      <WaybillBox
        orderId={orderId}
        channel={channel}
        status={status}
        fulfillment={fulfillment}
        address={address}
        carrier={carrier}
        tracking={tracking}
        carrierStatus={shipping?.carrierStatus ?? ""}
        codAmount={codAmount === "" ? null : Number(codAmount)}
        onDone={onDone}
      />
    </section>
  );
}
