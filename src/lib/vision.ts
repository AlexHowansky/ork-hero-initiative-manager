/**
 * Where the browser finds the face detector's files, which the server serves
 * (`server/routes/vision.ts`) and the client loads (`client/faces.ts`). One
 * statement of them, so the two cannot drift apart.
 */
export const VISION_PATHS = {
  bundle: "/vision/vision_bundle.mjs",
  loader: "/vision/wasm/vision_wasm_internal.js",
  binary: "/vision/wasm/vision_wasm_internal.wasm",
  model: "/vision/blaze_face_short_range.tflite",
  /** The deployment's detector settings, as JSON — see `VisionSettings`. */
  settings: "/vision/settings.json",
} as const;

/** What `VISION_PATHS.settings` answers with. */
export interface VisionSettings {
  /** The least confidence a detection needs to count, 0 to 1. */
  minConfidence: number;
}
