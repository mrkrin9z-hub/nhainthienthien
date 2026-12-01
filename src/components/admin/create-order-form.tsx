import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { OrderDesk, type DeskSku } from "@/components/admin/order-desk";
import { isMergedWoodAlias } from "@/domain/calc";
import { normalizeShopChannels } from "@/domain/org-desk";
import type { Channel } from "@/domain/types";
import { createDeskOrder, getMe, getSkuOptions, loadSettings } from "@/lib/admin.functions";
import { publicConfigQueryOptions } from "@/lib/catalog.functions";

export function CreateOrderForm({
  onCreated,
  initialPhone = "",
  initialName = "",
  albumId = null,
}: {
  onCreated: (code: string) => void;
  initialPhone?: string;
  initialName?: string;
  albumId?: string | null;
}) {
  const me = useQuery({ queryKey: ["me"], queryFn: () => getMe() });
  const skus = useQuery({ queryKey: ["sku-options"], queryFn: () => getSkuOptions() });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => loadSettings(), enabled: me.data?.role === "owner" });
  const publicCfg = useQuery(publicConfigQueryOptions);
  const catalog = ((skus.data ?? []) as DeskSku[]).filter((sku) => !isMergedWoodAlias(sku));
  const channels = normalizeShopChannels(settings.data?.settings.shopChannels)
    .filter((row) => row.enabled)
    .filter((row) => me.data?.role === "owner" || row.id !== "mo_home");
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

  return (
    <OrderDesk
      mode="create"
      retail
      albumId={albumId}
      owner={me.data?.role === "owner"}
      fieldsLocked={false}
      itemsLocked={false}
      lockNote={albumId ? "Ảnh từ album sẽ gắn vào mục Hình ảnh của đơn khi lưu." : ""}
      catalog={catalog}
      shipPolicy={shipPolicy}
      channelOptions={channels.length ? channels : undefined}
      paidSoFar={0}
      initial={{
        channel: (channels[0]?.id ?? "tai_tiem") as Channel,
        fullName: initialName,
        phone: initialPhone,
        address: "",
        fulfillment: "pickup",
        note: "",
        dueDate: "",
        marketplaceCode: "",
        lines: [],
      }}
      onSave={async (value) => {
        const result = await createDeskOrder({
          data: {
            channel: value.channel,
            fullName: value.fullName,
            phone: value.phone,
            address: value.address,
            fulfillment: value.fulfillment,
            note: value.note,
            dueDate: value.dueDate,
            marketplaceCode: value.marketplaceCode,
            depositPaid: value.depositPaid,
            depositMethod: value.depositMethod,
            discount: value.discount,
            customerShip: value.customerShip,
            shipBy: value.shipBy,
            autoCancelAt: value.autoCancelAt,
            paymentMethod: value.paymentMethod,
            netAmount: value.netAmount,
            designFileUrl: value.designFileUrl,
            albumId: value.albumId ?? albumId,
            items: (value.items ?? []).map((item) => ({ ...item, variant: item.variant ?? "" })),
          },
        });
        const attached = "albumFiles" in result ? Number(result.albumFiles ?? 0) : 0;
        toast.success(attached > 0 ? `Đã tạo ${result.code} và gắn ${attached} ảnh` : `Đã tạo ${result.code}`);
        onCreated(result.code);
      }}
    />
  );
}
