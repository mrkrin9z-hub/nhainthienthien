/** Đơn đổ từ TikTok hoặc Shopee giữ khách, sản phẩm và tiền theo sàn. */
export function marketplaceEditLocked(channel: string): boolean {
  return channel === "tiktok" || channel === "shopee";
}

/**
 * Đơn hủy/xong phải mở lại trước khi sửa.
 * Đã trừ kho vẫn cho đổi sản phẩm: server hoàn kho theo dòng cũ rồi trừ lại theo dòng mới.
 */
export function orderRevisionBlock(
  order: { status: string; printDeducted: boolean; packDeducted: boolean },
  _changingItems: boolean,
): string | null {
  void order.printDeducted;
  void order.packDeducted;
  void _changingItems;
  if (order.status === "huy" || order.status === "xong") return "Mở lại đơn trước khi sửa.";
  return null;
}
