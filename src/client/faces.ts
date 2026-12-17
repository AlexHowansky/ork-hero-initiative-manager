/**
 * Finding the face in a card picture, so the card can be framed on it.
 *
 * MediaPipe's face detector, run in the browser. Its files come from this app
 * (`server/routes/vision.ts`), never a CDN, and its JavaScript is imported at
 * runtime rather than bundled, so a page that never frames a picture never
 * downloads it. The first detection pays for loading it — the wasm binary is
 * the bulk of that — and every later one reuses the same detector.
 *
 * Nothing here is load-bearing, which is the stance `images.ts` takes for the
 * same reason. A picture with no face found keeps the default framing, and so
 * does one where anything went wrong: no WebAssembly, a picture that will not
 * decode, a detector that fails to load. Detection is a convenience, and must
 * never be the reason a picture cannot be saved — so every failure here is a
 * `null`, never a throw.
 *
 * BlazeFace's short-range model, which is made for faces that fill a good part
 * of the picture — which is what a portrait is. It is trained on photographs,
 * so a painted or inked face is found less reliably; the editor's own controls
 * are there for those.
 */

import type { FaceDetector } from "@mediapipe/tasks-vision";
import type { CardFraming } from "../lib/cards.ts";
import { type FaceBox, framingForFace } from "../lib/framing.ts";
import { VISION_PATHS, type VisionSettings } from "../lib/vision.ts";

let detector: Promise<FaceDetector | null> | null = null;

/**
 * The detector, created on first use.
 *
 * The bundle's address is made absolute at runtime, so the bundler sees an
 * expression rather than a path and leaves the import alone: it is fetched from
 * the server when this runs, not folded into the client bundle. A detector that
 * fails to load is remembered as failed for this page, rather than retried and
 * failed again on every picture.
 */
function loadDetector(): Promise<FaceDetector | null> {
  detector ??= (async () => {
    try {
      const url = new URL(VISION_PATHS.bundle, window.location.origin).href;
      // The deployment's confidence threshold (`FACE_DETECTION_CONFIDENCE`),
      // fetched alongside the detector itself.
      const [vision, settings]: [typeof import("@mediapipe/tasks-vision"), VisionSettings] =
        await Promise.all([
          import(url),
          fetch(VISION_PATHS.settings).then((response) => response.json()),
        ]);
      return await vision.FaceDetector.createFromOptions(
        { wasmLoaderPath: VISION_PATHS.loader, wasmBinaryPath: VISION_PATHS.binary },
        {
          // The CPU, rather than the GPU MediaPipe's examples use: one still
          // picture is quick either way, and the CPU path behaves the same on
          // every machine.
          baseOptions: { modelAssetPath: VISION_PATHS.model, delegate: "CPU" },
          runningMode: "IMAGE",
          minDetectionConfidence: settings.minConfidence,
        },
      );
    } catch {
      return null;
    }
  })();
  return detector;
}

/** A picture as something the detector can read. */
async function decode(source: Blob | string): Promise<ImageBitmap> {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  return await createImageBitmap(blob);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * The face in a picture the detector is surest of, with the picture's own size.
 *
 * The surest rather than the largest. On drawn art the detector also reports
 * weaker boxes on things that are not faces at all, and some of those are big:
 * the largest box can be a false one while the real face sits beside it with a
 * far higher score.
 */
export async function detectFace(
  source: Blob | string,
): Promise<{ face: FaceBox; width: number; height: number } | null> {
  let bitmap: ImageBitmap | null = null;
  try {
    const found = await loadDetector();
    if (!found) return null;
    bitmap = await decode(source);
    const { width, height } = bitmap;
    const best = found.detect(bitmap).detections
      .map((detection) => ({
        box: detection.boundingBox,
        score: detection.categories[0]?.score ?? 0,
      }))
      .filter(({ box }) => box !== undefined && box.width > 0 && box.height > 0)
      .sort((a, b) => b.score - a.score)[0];
    const box = best?.box;
    if (!box || !width || !height) return null;

    const x = clamp01(box.originX / width);
    const y = clamp01(box.originY / height);
    return {
      face: {
        x,
        y,
        width: clamp01(box.width / width + x) - x,
        height: clamp01(box.height / height + y) - y,
      },
      width,
      height,
    };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

/** The framing that puts a picture's face where a portrait wants it, if it has one. */
export async function autoFraming(source: Blob | string): Promise<CardFraming | null> {
  const found = await detectFace(source);
  return found ? framingForFace(found.face, found) : null;
}

/**
 * Adds the framing a picture's face calls for to a form that is about to send
 * that picture. Nothing is added when no face is found, and the server then
 * gives the new picture the default framing, as it would have anyway.
 */
export async function setDetectedFraming(form: FormData, source: Blob): Promise<void> {
  const framing = await autoFraming(source);
  if (!framing) return;
  form.set("cardFocusX", String(framing.x));
  form.set("cardFocusY", String(framing.y));
  form.set("cardZoom", String(framing.zoom));
}
