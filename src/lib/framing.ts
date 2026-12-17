/**
 * A card framing worked out from where a face is in a picture.
 *
 * Pure arithmetic, kept apart from the detector that finds the face
 * (`client/faces.ts`) so it can be tested without one.
 *
 * Everything is measured in *well units*: the card's square picture well is 1
 * across and 1 down. A picture is drawn cover-fit, so its shorter side is 1 and
 * its longer side runs over; `CardFraming`'s zoom then scales it about its focus
 * (see `lib/cards.ts`). On each axis, with focus `p` (0–1), zoom `z` and drawn
 * length `I`, the picture's offset is `-p·(z·I − 1)` — so a point `u` of the
 * picture (0–1) lands at `z·I·u − p·(z·I − 1)`, and putting it at `t` takes
 * `p = (z·I·u − t) / (z·I − 1)`.
 */

import { CARD_ZOOM, type CardFraming, DEFAULT_CARD_FRAMING } from "./cards.ts";

/** A face's box, each value a fraction (0–1) of the picture's own width or height. */
export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The part of the well the frame leaves showing, in well units.
 *
 * `CARD_WINDOW` in `client/components/ui.tsx` is the same measurement as a
 * fraction of the whole 5:7 card: x 3.3% to 97.0%, y 2.9% to 63.9%. The card is
 * 7/5 of the well's width tall, which is where the vertical numbers come from.
 */
const WINDOW = {
  left: 0.033,
  right: 0.970,
  top: 0.029 * 1.4,
  bottom: 0.639 * 1.4,
};

/**
 * How tall the face should be drawn, in well units: about three-eighths of the
 * window. A portrait, rather than a passport photo — room for the hair above
 * and the shoulders below, which on a superhero is half of who they are.
 */
export const TARGET_FACE_HEIGHT = 0.32;

/** The furthest a detected face is zoomed in on, short of the editor's own limit. */
export const AUTO_ZOOM_MAX = 2.5;

/**
 * Where the middle of the face should land: centred across the window, and a
 * little above the middle of it, which leaves headroom over the face and the
 * body below it — where a portrait painter puts the eyes.
 */
const TARGET = {
  x: (WINDOW.left + WINDOW.right) / 2,
  y: 0.38,
};

/** Below this, an axis does not overrun the well enough for its focus to matter. */
const NO_OVERRUN = 1e-6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The focus (0–100) that puts picture point `u` at well point `t`. */
function focus(drawn: number, u: number, t: number): number {
  const overrun = drawn - 1;
  if (overrun < NO_OVERRUN) return 50;
  return round2(clamp((drawn * u - t) / overrun, 0, 1) * 100);
}

/**
 * The framing that puts a face where a portrait wants it.
 *
 * Zoomed until the face is `TARGET_FACE_HEIGHT` tall, never out past the cover
 * fit and never in past `AUTO_ZOOM_MAX`; then focused so the face's middle sits
 * at `TARGET`, as near as the picture's edges allow. The focus is clamped
 * rather than the face being forced there, so a face at the very edge of a
 * picture ends up as close as it can get without the well showing past it.
 */
export function framingForFace(
  face: FaceBox,
  image: { width: number; height: number },
): CardFraming {
  if (!(image.width > 0 && image.height > 0 && face.width > 0 && face.height > 0)) {
    return DEFAULT_CARD_FRAMING;
  }
  const shorter = Math.min(image.width, image.height);
  const drawnWidth = image.width / shorter;
  const drawnHeight = image.height / shorter;

  const zoom = clamp(
    TARGET_FACE_HEIGHT / (face.height * drawnHeight),
    CARD_ZOOM.min,
    Math.min(AUTO_ZOOM_MAX, CARD_ZOOM.max),
  );

  return {
    x: focus(zoom * drawnWidth, face.x + face.width / 2, TARGET.x),
    y: focus(zoom * drawnHeight, face.y + face.height / 2, TARGET.y),
    zoom: round2(zoom),
  };
}
