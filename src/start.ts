import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next, request, handlerType, pathname }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    const accept = request.headers.get("accept") || "";
    const wantsJson =
      handlerType === "serverFn" ||
      pathname.startsWith("/api/") ||
      request.headers.get("x-tsr-serverFn") === "true" ||
      !accept.includes("text/html");
    if (wantsJson) {
      const message = error instanceof Error ? error.message : "Máy chủ gặp lỗi.";
      return Response.json({ error: message }, { status: 500 });
    }
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
