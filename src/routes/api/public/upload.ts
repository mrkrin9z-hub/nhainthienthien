import { createFileRoute } from "@tanstack/react-router";

import { guessImageMime } from "@/domain/upload-pool";

export const Route = createFileRoute("/api/public/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData();
        const orderId = String(form.get("orderId") ?? "");
        const accessToken = String(form.get("accessToken") ?? "");
        const fileId = String(form.get("fileId") ?? "");
        const file = form.get("file");
        if (!(file instanceof File) || !orderId || !accessToken || !fileId) {
          return Response.json({ error: "Thiếu ảnh hoặc mã đơn." }, { status: 400 });
        }
        try {
          const { storeOrderBytes } = await import("@/server/service");
          const saved = await storeOrderBytes({
            orderId,
            accessToken,
            fileId,
            bytes: new Uint8Array(await file.arrayBuffer()),
            mime: guessImageMime(file),
          });
          return Response.json({ ok: true, ...saved });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Không lưu được ảnh.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    },
  },
});
