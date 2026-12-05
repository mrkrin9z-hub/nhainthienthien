const CHUNK = 8 * 1024 * 1024;

export type UploadProgress = (loaded: number, total: number) => void;

/** Gửi nguyên file lên phiên Drive. Mỗi phần trừ phần cuối là bội của 256KB. */
export async function putDriveFile(uploadUrl: string, file: File, mime: string, onProgress?: UploadProgress): Promise<string> {
  let start = 0;
  onProgress?.(0, file.size || 1);
  while (start < file.size) {
    const end = Math.min(file.size, start + CHUNK);
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Range": `bytes ${start}-${end - 1}/${file.size}`,
        "Content-Type": mime || "application/octet-stream",
      },
      body: file.slice(start, end),
    });
    if (res.status === 308) {
      const range = res.headers.get("Range");
      const received = range?.match(/-(\d+)/);
      start = received ? Number(received[1]) + 1 : end;
      onProgress?.(Math.min(start, file.size), file.size || 1);
      continue;
    }
    if (!res.ok) throw new Error("Không tải được ảnh lên Drive.");
    onProgress?.(file.size, file.size || 1);
    const json = (await res.json()) as { id?: string };
    if (!json.id) throw new Error("Drive không trả mã file.");
    return json.id;
  }
  throw new Error("Không tải được ảnh lên Drive.");
}

/** Đọc message lỗi từ response upload — không bao giờ hiện HTML thô cho khách. */
export function uploadFailureMessage(raw: string, status = 500): string {
  const text = (raw || "").trim();
  if (!text) return `Không tải được ảnh (${status}).`;
  if (/^<!doctype|^<html|This page didn't load|Something went wrong on our end/i.test(text)) {
    return "Máy chủ gặp lỗi khi nhận ảnh. Thử gửi lại.";
  }
  try {
    const json = JSON.parse(text) as { error?: unknown; message?: unknown };
    if (typeof json.error === "string" && json.error.trim()) return clipUploadMessage(json.error);
    if (typeof json.message === "string" && json.message.trim()) return clipUploadMessage(json.message);
  } catch {
    /* plain text */
  }
  if (text.includes("<") || text.length > 180) return "Không tải được ảnh. Thử gửi lại.";
  return clipUploadMessage(text);
}

function clipUploadMessage(message: string): string {
  const clean = message.replace(/\s+/g, " ").trim();
  return clean.length > 180 ? `${clean.slice(0, 177)}…` : clean;
}

/** POST multipart với thanh tiến độ (XMLHttpRequest). */
export function postFormWithProgress(url: string, body: FormData, onProgress?: UploadProgress): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    // Mạng đứng (không nhích) quá 60 giây thì báo lỗi để khách bấm gửi lại, không quay mãi.
    let stall = 0;
    const arm = () => {
      window.clearTimeout(stall);
      stall = window.setTimeout(() => xhr.abort(), 60_000);
    };
    const done = () => window.clearTimeout(stall);
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => {
      arm();
      if (!event.lengthComputable) return;
      onProgress?.(event.loaded, event.total || 1);
    };
    xhr.onload = () => {
      done();
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1, 1);
        try {
          resolve(xhr.responseText ? JSON.parse(xhr.responseText) : undefined);
        } catch {
          resolve(undefined);
        }
        return;
      }
      reject(new Error(uploadFailureMessage(xhr.responseText, xhr.status)));
    };
    xhr.onerror = () => {
      done();
      reject(new Error("Mất kết nối mạng khi tải ảnh"));
    };
    xhr.onabort = () => {
      done();
      reject(new Error("Mạng chậm quá, ảnh chưa tải lên được"));
    };
    arm();
    xhr.send(body);
  });
}
