/**
 * The face detector the browser frames card pictures with.
 *
 * MediaPipe's face detector runs in the browser, as WebAssembly, and needs four
 * files to do it: its JavaScript, the wasm loader and binary, and the model.
 * MediaPipe's own examples fetch all of them from a CDN. They are served from
 * here instead, so framing a picture makes no request to anybody but this app —
 * a game master's portraits are nobody else's business, and a table playing
 * offline should still get its cards framed.
 *
 * Four fixed routes rather than one that takes a file name: there is nothing to
 * resolve, so there is no path to traverse out of.
 *
 * The JavaScript is not part of the client bundle. The bundle has no code
 * splitting (`client.ts`), so importing it there would add it to every page for
 * the benefit of one dialog; `client/faces.ts` imports it from here at runtime,
 * the first time a face is looked for.
 *
 * Read on first request and kept, unlike the frames, which are read at startup:
 * the wasm binary is about 15MB, and most servers will run for a long time
 * before anybody frames a picture. It is also why these are gzipped for a
 * browser that accepts it — the binary compresses to about a third — computed
 * once, on that same first request.
 */

import { join } from "node:path";
import { handler } from "../http.ts";
import { config } from "../../lib/config.ts";
import { VISION_PATHS, type VisionSettings } from "../../lib/vision.ts";

const ROOT = join(import.meta.dir, "..", "..", "..");
const PACKAGE = join(ROOT, "node_modules", "@mediapipe", "tasks-vision");

interface Asset {
  bytes: Uint8Array<ArrayBuffer>;
  gzipped: Uint8Array<ArrayBuffer>;
  etag: string;
  type: string;
}

/** Loads a file once, on first use, with its ETag and a gzipped copy. */
function lazy(path: string, type: string): () => Promise<Asset> {
  let loading: Promise<Asset> | null = null;
  return () => {
    loading ??= (async () => {
      const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
      const digest = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
      const gzipped = new Uint8Array(Bun.gzipSync(bytes));
      return { bytes, gzipped, etag: `"${digest.slice(0, 16)}"`, type };
    })();
    return loading;
  };
}

const assets = {
  bundle: lazy(join(PACKAGE, "vision_bundle.mjs"), "text/javascript; charset=utf-8"),
  loader: lazy(join(PACKAGE, "wasm", "vision_wasm_internal.js"), "text/javascript; charset=utf-8"),
  binary: lazy(join(PACKAGE, "wasm", "vision_wasm_internal.wasm"), "application/wasm"),
  model: lazy(
    join(ROOT, "assets", "models", "blaze_face_short_range.tflite"),
    "application/octet-stream",
  ),
};

async function serve(load: () => Promise<Asset>, request: Request): Promise<Response> {
  const asset = await load();
  const headers: Record<string, string> = {
    "Content-Type": asset.type,
    ETag: asset.etag,
    "Cache-Control": "public, max-age=86400",
    "X-Content-Type-Options": "nosniff",
    Vary: "Accept-Encoding",
  };
  if (request.headers.get("if-none-match") === asset.etag) {
    return new Response(null, { status: 304, headers });
  }
  const gzip = /\bgzip\b/.test(request.headers.get("accept-encoding") ?? "");
  if (gzip) headers["Content-Encoding"] = "gzip";
  return new Response(gzip ? asset.gzipped : asset.bytes, { headers });
}

/**
 * The deployment's own settings for the detector. Not cached by the browser
 * beyond a revalidation, so a changed setting reaches the next page that loads
 * the detector rather than the next one after the cache expires.
 */
const settings: VisionSettings = { minConfidence: config.faceDetectionConfidence };

export const visionRoutes = {
  [VISION_PATHS.settings]: {
    GET: handler(async () =>
      Response.json(settings, {
        headers: { "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" },
      })
    ),
  },
  [VISION_PATHS.bundle]: {
    GET: handler(async (request: Request) => serve(assets.bundle, request)),
  },
  [VISION_PATHS.loader]: {
    GET: handler(async (request: Request) => serve(assets.loader, request)),
  },
  [VISION_PATHS.binary]: {
    GET: handler(async (request: Request) => serve(assets.binary, request)),
  },
  [VISION_PATHS.model]: {
    GET: handler(async (request: Request) => serve(assets.model, request)),
  },
};
