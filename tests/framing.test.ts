/**
 * `framingForFace`: where a detected face puts a card's framing.
 *
 * The positions are checked by drawing the framing back out — the same offset
 * arithmetic the card uses — and asking where the face's middle ends up in the
 * well, rather than by pinning the focus numbers, which only mean something
 * through that arithmetic.
 */

import { describe, expect, test } from "bun:test";
import { CARD_ZOOM, DEFAULT_CARD_FRAMING } from "../src/lib/cards.ts";
import {
  AUTO_ZOOM_MAX,
  type FaceBox,
  framingForFace,
  TARGET_FACE_HEIGHT,
} from "../src/lib/framing.ts";

/** Where picture point `u` (0–1) is drawn, in well units, under a framing's axis. */
function drawnAt(u: number, drawn: number, focus: number, zoom: number): number {
  const length = drawn * zoom;
  return length * u - (focus / 100) * (length - 1);
}

/** The face's middle as drawn in the well, and its drawn height. */
function placed(face: FaceBox, image: { width: number; height: number }) {
  const framing = framingForFace(face, image);
  const shorter = Math.min(image.width, image.height);
  const dw = image.width / shorter;
  const dh = image.height / shorter;
  return {
    framing,
    x: drawnAt(face.x + face.width / 2, dw, framing.x, framing.zoom),
    y: drawnAt(face.y + face.height / 2, dh, framing.y, framing.zoom),
    height: face.height * dh * framing.zoom,
  };
}

const SQUARE = { width: 1000, height: 1000 };
const TALL = { width: 800, height: 1200 };
const WIDE = { width: 1600, height: 900 };

describe("framingForFace", () => {
  test("a small face in the middle is zoomed to size and centred across", () => {
    const result = placed({ x: 0.45, y: 0.4, width: 0.1, height: 0.1 }, SQUARE);
    // 0.1 would need 3.2× to reach the target, past the cap.
    expect(result.framing.zoom).toBe(AUTO_ZOOM_MAX);
    expect(result.x).toBeCloseTo(0.5, 1);
    expect(result.y).toBeCloseTo(0.38, 1);
  });

  test("a medium face is drawn at the target height", () => {
    const result = placed({ x: 0.4, y: 0.3, width: 0.2, height: 0.2 }, SQUARE);
    expect(result.height).toBeCloseTo(TARGET_FACE_HEIGHT, 2);
    expect(result.framing.zoom).toBeGreaterThan(1);
  });

  test("a face already large enough is not zoomed", () => {
    const result = placed({ x: 0.2, y: 0.1, width: 0.6, height: 0.6 }, SQUARE);
    expect(result.framing.zoom).toBe(1);
  });

  test("a face at the top of a tall picture anchors it at the top", () => {
    const result = placed({ x: 0.3, y: 0.02, width: 0.4, height: 0.25 }, TALL);
    // Drawn 1.5 tall, so the face is big enough already; the focus can only
    // go as far as the picture's top edge.
    expect(result.framing.zoom).toBe(1);
    expect(result.framing.y).toBe(0);
  });

  test("a face low in a tall picture is brought up toward the target", () => {
    const result = placed({ x: 0.35, y: 0.55, width: 0.3, height: 0.2 }, TALL);
    expect(result.y).toBeCloseTo(0.38, 1);
  });

  test("a face at the picture's edge is clamped rather than leaving the well bare", () => {
    const result = placed({ x: 0.9, y: 0.4, width: 0.1, height: 0.1 }, SQUARE);
    expect(result.framing.x).toBe(100);
    for (const value of [result.framing.x, result.framing.y]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });

  test("at zoom 1 a wide picture has nothing to move vertically", () => {
    const result = placed({ x: 0.3, y: 0.1, width: 0.3, height: 0.5 }, WIDE);
    expect(result.framing.zoom).toBe(1);
    expect(result.framing.y).toBe(50);
    expect(result.x).toBeCloseTo(0.5, 1);
  });

  test("the zoom stays within the editor's range", () => {
    const tiny = framingForFace({ x: 0.5, y: 0.5, width: 0.001, height: 0.001 }, SQUARE);
    expect(tiny.zoom).toBeLessThanOrEqual(CARD_ZOOM.max);
    expect(tiny.zoom).toBeGreaterThanOrEqual(CARD_ZOOM.min);
  });

  test("a degenerate face or picture gives the default framing", () => {
    expect(framingForFace({ x: 0, y: 0, width: 0, height: 0 }, SQUARE)).toEqual(
      DEFAULT_CARD_FRAMING,
    );
    expect(framingForFace({ x: 0, y: 0, width: 0.2, height: 0.2 }, { width: 0, height: 10 }))
      .toEqual(DEFAULT_CARD_FRAMING);
  });
});
