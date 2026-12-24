/// <reference types="vite/client" />
/** Cloudflare Worker entry point for the Foco web application. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  API_ORIGIN?: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const isLocalRequest = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      const apiOrigin = env.API_ORIGIN || import.meta.env.VITE_API_ORIGIN ||
        (isLocalRequest ? "http://127.0.0.1:8000" : null);

      if (!apiOrigin) {
        return Response.json(
          { detail: "API origin is not configured." },
          { status: 503 },
        );
      }

      const targetUrl = new URL(apiOrigin);
      if (!isLocalRequest && targetUrl.protocol !== "https:") {
        return Response.json({ detail: "HTTPS required." }, { status: 503 });
      }
      // Assign the path separately so /api//host cannot change the upstream.
      targetUrl.pathname = url.pathname.slice(4) || "/";
      targetUrl.search = url.search;
      const headers = new Headers(request.headers);
      headers.set("x-forwarded-host", url.host);
      headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
      try {
        return await fetch(new Request(targetUrl, { method: request.method, headers, body: request.body, redirect: "manual" }));
      } catch {
        return Response.json({ detail: "API unavailable." }, { status: 503 });
      }
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;
