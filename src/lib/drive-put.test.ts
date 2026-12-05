import assert from "node:assert/strict";
import test from "node:test";

import { uploadFailureMessage } from "./drive-put.ts";

test("uploadFailureMessage không lộ HTML lỗi máy chủ", () => {
  const html = `<!doctype html>
<html lang="en">
  <head><title>This page didn't load</title></head>
  <body><h1>This page didn't load</h1><p>Something went wrong on our end.</p></body>
</html>`;
  assert.equal(uploadFailureMessage(html, 500), "Máy chủ gặp lỗi khi nhận ảnh. Thử gửi lại.");
});

test("uploadFailureMessage đọc JSON error", () => {
  assert.equal(uploadFailureMessage(JSON.stringify({ error: "Mỗi ảnh tối đa 10MB." }), 400), "Mỗi ảnh tối đa 10MB.");
  assert.equal(uploadFailureMessage(JSON.stringify({ message: "Thiếu ảnh." }), 400), "Thiếu ảnh.");
});

test("uploadFailureMessage giữ câu tiếng Việt ngắn", () => {
  assert.equal(uploadFailureMessage("Không tải được ảnh lên Drive."), "Không tải được ảnh lên Drive.");
});
