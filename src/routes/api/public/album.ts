import { createFileRoute } from "@tanstack/react-router";

import { guessImageMime } from "@/domain/upload-pool";

export const Route = createFileRoute("/api/public/album")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData();
        const albumId = String(form.get("albumId") ?? "");
        const phone = String(form.get("phone") ?? "");
        const fileId = String(form.get("fileId") ?? "");
        const file = form.get("file");
        if (!(file instanceof File) || !albumId || !phone || !fileId) {
          return Response.json({ error: "Thiếu ảnh hoặc số điện thoại." }, { status: 400 });
        }
        try {
          const { storeAlbumBytes } = await import("@/server/service");
          const saved = await storeAlbumBytes({
            albumId,
            phone,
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
