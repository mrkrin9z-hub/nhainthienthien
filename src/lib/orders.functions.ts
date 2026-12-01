import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const createOrderSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(8).max(20),
  note: z.string().trim().max(1000).optional().default(""),
  fulfillment: z.enum(["pickup", "delivery"]),
  address: z.string().trim().max(300).optional().default(""),
  customerShip: z.number().int().min(0).max(100_000_000).nullable().optional(),
  idempotencyKey: z.string().min(8).max(80),
  items: z
    .array(z.object({ variantId: z.string().min(2).max(40), quantity: z.number().int().min(1).max(500) }))
    .min(1)
    .max(20),
});

const inquirySchema = z.object({
  name: z.string().trim().min(2).max(80),
  message: z.string().trim().min(5).max(2000),
  orderCode: z.string().trim().max(40).optional().default(""),
  phone: z.string().trim().max(20).optional().default(""),
});

export const submitInquiry = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inquirySchema.parse(data))
  .handler(async ({ data }) => {
    const { submitInquiry: save } = await import("@/server/service");
    return save(data);
  });

export const createOrder = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => createOrderSchema.parse(data))
  .handler(async ({ data }) => {
    const { createWebOrder } = await import("@/server/service");
    return createWebOrder({
      fullName: data.fullName,
      phone: data.phone,
      note: data.note,
      fulfillment: data.fulfillment,
      address: data.address,
      customerShip: data.fulfillment === "pickup" ? null : (data.customerShip ?? null),
      idempotencyKey: data.idempotencyKey,
      items: data.items.map((item) => ({ skuId: item.variantId, quantity: item.quantity })),
    });
  });

const uploadKey = z.string().regex(/^(?:[a-f0-9]{32}|[0-9A-Za-z]{6,8})$/);

const uploadTicketSchema = z.object({
  orderId: z.string().uuid(),
  accessToken: uploadKey,
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(3).max(100),
  sizeBytes: z.number().int().min(1),
  comment: z.string().trim().max(500).optional().default(""),
});

export const createUploadTicket = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => uploadTicketSchema.parse(data))
  .handler(async ({ data }) => {
    const { createUploadTicket: ticket } = await import("@/server/service");
    return ticket(data);
  });

const uploadTicketsSchema = z.object({
  orderId: z.string().uuid(),
  accessToken: uploadKey,
  files: z
    .array(
      z.object({
        fileName: z.string().min(1).max(200),
        mimeType: z.string().min(3).max(100),
        sizeBytes: z.number().int().min(1),
        comment: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(200),
});

export const createUploadTickets = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => uploadTicketsSchema.parse(data))
  .handler(async ({ data }) => {
    const { createUploadTickets: tickets } = await import("@/server/service");
    return tickets(data);
  });

const markFileSchema = z.object({
  orderId: z.string().uuid(),
  accessToken: uploadKey,
  fileId: z.string().uuid(),
  status: z.enum(["complete", "error"]),
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
});

export const markFileStatus = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => markFileSchema.parse(data))
  .handler(async ({ data }) => {
    const { markFileStatus: mark } = await import("@/server/service");
    return mark(data);
  });

const submitSchema = z.object({
  orderId: z.string().uuid(),
  accessToken: uploadKey,
  sendLater: z.boolean().optional(),
});

export const submitOrder = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => submitSchema.parse(data))
  .handler(async ({ data }) => {
    const { submitWebOrder } = await import("@/server/service");
    return submitWebOrder(data);
  });

const lookupSchema = z.object({
  code: z.string().trim().max(30).refine((value) => value === "" || value.length >= 4, "Mã đơn chưa đúng."),
  phone: z.string().trim().min(8).max(20),
});

export type OrderLookupResult = {
  customerName: string;
  focus: string;
  orders: {
    code: string;
    status: string;
    createdAt: string;
    total: number | null;
    depositPaid: number;
    remain: number | null;
    fulfillment: string;
    address: string | null;
    note: string | null;
    channel: string | null;
    customerName: string;
    items: { name: string; variant: string; quantity: number; lineTotal: number | null }[];
    fileCount: number;
    photoToken: string | null;
    photos: { id: string; name: string; createdAt: string; print: boolean; comment: string }[];
    shipping: { carrier: string; tracking: string; carrierStatus: string } | null;
    history: { to: string; at: string; note: string }[];
  }[];
};

const albumTicketSchema = z.object({
  phone: z.string().trim().min(8).max(20),
  customerName: z.string().trim().max(80).optional().default(""),
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(3).max(100),
  sizeBytes: z.number().int().min(1),
});

export const createAlbumTicket = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => albumTicketSchema.parse(data))
  .handler(async ({ data }) => {
    const { createAlbumTicket: ticket } = await import("@/server/service");
    return ticket(data);
  });

const albumTicketsSchema = z.object({
  phone: z.string().trim().min(8).max(20),
  customerName: z.string().trim().max(80).optional().default(""),
  files: z
    .array(z.object({ fileName: z.string().min(1).max(200), mimeType: z.string().min(3).max(100), sizeBytes: z.number().int().min(1) }))
    .min(1)
    .max(200),
});

export const createAlbumTickets = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => albumTicketsSchema.parse(data))
  .handler(async ({ data }) => {
    const { createAlbumTickets: tickets } = await import("@/server/service");
    return tickets(data);
  });

const finishedUploadSchema = z.object({
  fileId: z.string().uuid(),
  driveFileId: z.string().regex(/^[A-Za-z0-9_-]{8,200}$/).optional(),
  size: z.number().int().positive().optional(),
  storage: z.string().max(20).optional(),
  path: z.string().max(300).optional(),
});

export const finalizeAlbumUploads = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ albumId: z.string().uuid(), phone: z.string().trim().min(8).max(20), files: z.array(finishedUploadSchema).min(1).max(200) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { finalizeAlbumUploads: finish } = await import("@/server/service");
    return finish(data);
  });

export const finalizeOrderUploads = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ orderId: z.string().uuid(), accessToken: uploadKey, files: z.array(finishedUploadSchema).min(1).max(200) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { finalizeOrderUploads: finish } = await import("@/server/service");
    return finish(data);
  });

const driveFileSchema = z.object({
  fileId: z.string().uuid(),
  driveFileId: z.string().regex(/^[A-Za-z0-9_-]{8,200}$/),
});

export const prepareOrderDriveUpload = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ orderId: z.string().uuid(), accessToken: uploadKey, fileId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { prepareOrderDriveUpload: open } = await import("@/server/service");
    return open(data);
  });

export const finishOrderDriveUpload = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => driveFileSchema.extend({ orderId: z.string().uuid(), accessToken: uploadKey }).parse(data))
  .handler(async ({ data }) => {
    const { finishOrderDriveUpload: finish } = await import("@/server/service");
    return finish(data);
  });

export const prepareAlbumDriveUpload = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ albumId: z.string().uuid(), phone: z.string().trim().min(8).max(20), fileId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { prepareAlbumDriveUpload: open } = await import("@/server/service");
    return open(data);
  });

export const finishAlbumDriveUpload = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => driveFileSchema.extend({ albumId: z.string().uuid(), phone: z.string().trim().min(8).max(20) }).parse(data))
  .handler(async ({ data }) => {
    const { finishAlbumDriveUpload: finish } = await import("@/server/service");
    return finish(data);
  });

const uploadTargetSchema = z.object({
  token: uploadKey,
});

export const setCustomerPrint = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ token: uploadKey, fileId: z.string().uuid(), print: z.boolean() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { setCustomerFilePrint } = await import("@/server/service");
    await setCustomerFilePrint(data.token, data.fileId, data.print);
    return { ok: true };
  });

export const setCustomerComment = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        token: uploadKey,
        fileId: z.string().uuid(),
        comment: z.string().max(500),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { setCustomerFileComment } = await import("@/server/service");
    await setCustomerFileComment(data.token, data.fileId, data.comment);
    return { ok: true };
  });

export const getFeedbackCard = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ token: z.string().regex(/^[a-f0-9]{32}$/) }).parse(data))
  .handler(async ({ data }) => {
    const { publicFeedbackCard } = await import("@/server/service");
    return publicFeedbackCard(data.token);
  });

export const sendFeedback = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        token: z.string().regex(/^[a-f0-9]{32}$/),
        answer: z.enum(["dung_y", "sai_mau", "sai_kho", "khac"]),
        note: z.string().max(300).optional().default(""),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { submitOrderFeedback } = await import("@/server/service");
    return submitOrderFeedback(data.token, data.answer, data.note);
  });

export const getUploadTarget = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => uploadTargetSchema.parse(data))
  .handler(async ({ data }) => {
    const { publicUploadTarget } = await import("@/server/service");
    return publicUploadTarget(data.token);
  });

export const acknowledgeCustomerPhotos = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => submitSchema.parse(data))
  .handler(async ({ data }) => {
    const { acknowledgeCustomerPhotos: acknowledge } = await import("@/server/service");
    return acknowledge(data);
  });

export const lookupOrder = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => lookupSchema.parse(data))
  .handler(async ({ data }): Promise<OrderLookupResult> => {
    const { lookupOrder: lookup } = await import("@/server/service");
    return lookup(data.code, data.phone);
  });

export const preparePublicMediaUpload = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        fileName: z.string().min(1).max(200),
        mimeType: z.string().min(3).max(120),
        sizeBytes: z.number().int().min(1),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { prepareMediaUpload } = await import("@/server/media-library");
    return prepareMediaUpload(null, data);
  });

export const finishPublicMediaUpload = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ driveFileId: z.string().regex(/^[A-Za-z0-9_-]{8,200}$/) }).parse(data),
  )
  .handler(async ({ data }) => {
    const { finishMediaDriveUpload } = await import("@/server/media-library");
    return finishMediaDriveUpload(null, data);
  });

export const getAlbumReceipt = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => z.object({ albumId: z.string().uuid(), phone: z.string().trim().min(8).max(20) }).parse(data))
  .handler(async ({ data }) => {
    const { publicAlbumReceipt } = await import("@/server/service");
    return publicAlbumReceipt(data.albumId, data.phone);
  });

export const finishAlbumDriveUploads = finalizeAlbumUploads;
export const finishOrderDriveUploads = finalizeOrderUploads;
