/**
 * Framing a character's picture inside its card, by hand.
 *
 * A card's well is square and its picture rarely is, so something has to say
 * which part of the picture shows. `DEFAULT_CARD_FRAMING` is the rule that suits
 * most portraits; this is how a game master fixes the ones it frames badly, and
 * how they zoom in on a face that is a small part of a large picture.
 *
 * The preview is the card itself — the well and the frame over it, at a fixed
 * size — so what is framed is what the window shows, not a square that the
 * frame then crops further.
 */

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { CARD_ZOOM, type CardFraming, DEFAULT_CARD_FRAMING } from "../../lib/cards.ts";
import type { CharacterKind } from "../types.ts";
import { autoFraming } from "../faces.ts";
import { Button, CardFrame, framingStyle, TEXT_MUTED } from "./ui.tsx";

/** How far one arrow key moves the focus, in percent; Shift moves five times as far. */
const KEY_STEP = 2;
/** How far one key press or wheel notch zooms. */
const ZOOM_STEP = 0.1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rounded for storage and display: a hundredth of a percent is below a pixel. */
function tidy(framing: CardFraming): CardFraming {
  return {
    x: Math.round(clamp(framing.x, 0, 100) * 100) / 100,
    y: Math.round(clamp(framing.y, 0, 100) * 100) / 100,
    zoom: Math.round(clamp(framing.zoom, CARD_ZOOM.min, CARD_ZOOM.max) * 100) / 100,
  };
}

/**
 * How many pixels the picture overruns the well on each axis, at a zoom.
 *
 * The cover fit scales the shorter side to the well, so the picture's drawn size
 * is its natural size times `box / shorter`; the zoom scales that again. With
 * the focus as both `object-position` and `transform-origin`, the picture's
 * offset on an axis works out to `-focus × overrun` — linear in the focus — so a
 * pointer that moves `d` pixels moves the focus by `-d / overrun` of the range.
 * An axis with no overrun cannot be moved, and reports zero.
 */
function overrun(image: HTMLImageElement, box: number, zoom: number): { x: number; y: number } {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height || !box) return { x: 0, y: 0 };
  const scale = box / Math.min(width, height);
  return {
    x: Math.max(0, width * scale * zoom - box),
    y: Math.max(0, height * scale * zoom - box),
  };
}

export function CardFramer({
  src,
  kind,
  framing,
  onChange,
  detection = "idle",
  onAutoFrame,
}: {
  src: string;
  /** Which cut of the frame to preview in. */
  kind: CharacterKind | "campaign";
  framing: CardFraming;
  onChange: (framing: CardFraming) => void;
  /** Where looking for a face has got to — see `useCardFraming`. */
  detection?: Detection;
  /** Looks for the face and frames on it. Without it there is no button. */
  onAutoFrame?: () => void;
}) {
  const well = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; from: CardFraming } | null>(null);
  const [dragging, setDragging] = useState(false);

  // The latest framing and callback, for the wheel listener below, which is
  // attached once rather than on every render.
  const latest = useRef({ framing, onChange });
  latest.current = { framing, onChange };

  // The wheel zooms. Attached by hand because React's own wheel listener is
  // passive, and a wheel over the preview that also scrolled the dialog would
  // move the thing being framed out from under the pointer.
  useEffect(() => {
    const target = well.current;
    if (!target) return;
    const zoom = (event: WheelEvent) => {
      event.preventDefault();
      const { framing: current, onChange: change } = latest.current;
      const step = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      change(tidy({ ...current, zoom: current.zoom + step }));
    };
    target.addEventListener("wheel", zoom, { passive: false });
    return () => target.removeEventListener("wheel", zoom);
  }, []);

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    // A press on the preview is always the start of a pan. Left to its default,
    // it can instead start a text selection or — when the picture is already
    // part of one, after a double-click say — the browser's own drag of that
    // selection, which takes the pointer away and leaves the picture where it
    // was. Cancelling the press cancels both; focus is given back by hand, since
    // that is a default too.
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, from: framing };
    setDragging(true);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held || held.pointer !== event.pointerId || !image.current || !well.current) return;
    const over = overrun(image.current, well.current.clientWidth, held.from.zoom);
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    onChange(tidy({
      zoom: held.from.zoom,
      x: over.x ? held.from.x - (dx / over.x) * 100 : held.from.x,
      y: over.y ? held.from.y - (dy / over.y) * 100 : held.from.y,
    }));
  };

  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  // The keyboard's way to do the same: arrows move the picture the way a drag
  // in that direction would, and + and - zoom.
  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? KEY_STEP * 5 : KEY_STEP;
    const moves: Record<string, Partial<CardFraming>> = {
      ArrowLeft: { x: framing.x + step },
      ArrowRight: { x: framing.x - step },
      ArrowUp: { y: framing.y + step },
      ArrowDown: { y: framing.y - step },
      "+": { zoom: framing.zoom + ZOOM_STEP },
      "=": { zoom: framing.zoom + ZOOM_STEP },
      "-": { zoom: framing.zoom - ZOOM_STEP },
    };
    const change = moves[event.key];
    if (!change) return;
    event.preventDefault();
    onChange(tidy({ ...framing, ...change }));
  };

  const isDefault = framing.x === DEFAULT_CARD_FRAMING.x
    && framing.y === DEFAULT_CARD_FRAMING.y
    && framing.zoom === DEFAULT_CARD_FRAMING.zoom;

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">Card framing</legend>
      <div className="flex items-start gap-4">
        {/* The card, without the name: the strip under the window is the frame's
            own panel, and the picture never reaches it. */}
        <div className="relative flex aspect-[5/7] w-48 shrink-0 flex-col overflow-hidden rounded-box border border-base-300 bg-base-100">
          <div
            ref={well}
            role="application"
            aria-label="Card picture framing. Drag or use the arrow keys to move the picture, scroll or press plus and minus to zoom."
            tabIndex={0}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onLostPointerCapture={end}
            onDragStart={(event) => event.preventDefault()}
            onKeyDown={key}
            className={`relative aspect-square w-full shrink-0 touch-none select-none overflow-hidden bg-base-300 outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              dragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <img
              ref={image}
              src={src}
              alt=""
              draggable={false}
              className="pointer-events-none h-full w-full select-none object-cover"
              style={framingStyle(framing)}
            />
          </div>
          <CardFrame kind={kind} />
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <label className="block space-y-1">
            <span className="text-sm">Zoom</span>
            <input
              type="range"
              className="range range-sm w-full"
              min={CARD_ZOOM.min}
              max={CARD_ZOOM.max}
              step={ZOOM_STEP / 2}
              value={framing.zoom}
              onChange={(event) =>
                onChange(tidy({ ...framing, zoom: Number(event.currentTarget.value) }))}
            />
          </label>
          <p className={`text-xs ${TEXT_MUTED}`}>
            Drag the picture to move it. Scroll or use the slider to zoom.
          </p>
          <div className="flex flex-wrap gap-2">
            {onAutoFrame ? (
              <Button
                type="button"
                size="sm"
                disabled={detection === "detecting"}
                onClick={onAutoFrame}
              >
                {detection === "detecting" ? (
                  <span className="loading loading-spinner loading-xs" aria-hidden />
                ) : null}
                Auto-frame
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              disabled={isDefault}
              onClick={() => onChange(DEFAULT_CARD_FRAMING)}
            >
              Reset
            </Button>
          </div>
          {/* Said out loud as well as shown: a framing that changes on its own
              is otherwise news only to someone looking at the preview. */}
          <p className={`min-h-4 text-xs ${TEXT_MUTED}`} role="status">
            {detection === "detecting"
              ? "Finding a face…"
              : detection === "found"
              ? "Framed on the face."
              : detection === "notFound"
              ? "No face found. Frame it by hand."
              : null}
          </p>
        </div>
      </div>
    </fieldset>
  );
}

/**
 * What an edit dialog's framer previews, and the framing it holds for it.
 *
 * The preview is whatever picture the card will have once the dialog is saved:
 * one chosen here, else the one it already has (unless it is being removed),
 * else `fallbackUrl` — a portrait in a newly chosen character file, which the
 * server only uses when there is no other picture, so neither does this. Chosen
 * files are shown as object URLs, revoked when replaced or when the dialog
 * closes.
 *
 * The framing is the card's own while the preview is its own picture, and the
 * default for any other: a framing belongs to the picture it was made for.
 */
/** Where looking for a face has got to, for the editor to say so. */
export type Detection = "idle" | "detecting" | "found" | "notFound";

export function useCardFraming({
  currentUrl,
  currentFraming,
  fallbackUrl = null,
}: {
  currentUrl: string | null;
  currentFraming: CardFraming | undefined;
  fallbackUrl?: string | null;
}) {
  const [chosenUrl, setChosenUrl] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  useEffect(() => () => {
    if (chosenUrl) URL.revokeObjectURL(chosenUrl);
  }, [chosenUrl]);

  const keptUrl = currentUrl && !removing ? currentUrl : null;
  const previewUrl = chosenUrl ?? keptUrl ?? (currentUrl ? null : fallbackUrl);

  const own = currentFraming ?? DEFAULT_CARD_FRAMING;
  const [framing, setFraming] = useState<CardFraming>(own);
  const [detection, setDetection] = useState<Detection>("idle");
  // React's way of resetting state when an input changes: compared during
  // render, against the value it was last reset for.
  const [framedUrl, setFramedUrl] = useState(previewUrl);
  if (framedUrl !== previewUrl) {
    setFramedUrl(previewUrl);
    setFraming(previewUrl !== null && previewUrl === currentUrl ? own : DEFAULT_CARD_FRAMING);
    setDetection("idle");
  }

  // Which detection is the live one. Bumped by every new detection and by every
  // change the game master makes by hand, so a face found after either — a
  // slow first load of the detector, say — does not overwrite what they have
  // done since, nor frame a picture that is no longer the one on screen.
  const run = useRef(0);

  const detect = async (url: string) => {
    const mine = ++run.current;
    setDetection("detecting");
    const found = await autoFraming(url);
    if (run.current !== mine) return;
    if (found) setFraming(found);
    setDetection(found ? "found" : "notFound");
  };

  // A picture new to this card is framed on its face as soon as it is shown:
  // one chosen in the dialog, or the portrait from a newly chosen character
  // file. The card's own picture keeps the framing it was saved with.
  useEffect(() => {
    if (previewUrl && previewUrl !== currentUrl) void detect(previewUrl);
    // `detect` is the same work every render; only the picture matters here.
  }, [previewUrl, currentUrl]);

  return {
    previewUrl,
    framing,
    /** A framing set by hand, which supersedes any detection still running. */
    setFraming: (next: CardFraming) => {
      run.current += 1;
      setDetection("idle");
      setFraming(next);
    },
    detection,
    /** Looks for the face in the picture on show, for the "Auto-frame" button. */
    autoFrame: () => {
      if (previewUrl) void detect(previewUrl);
    },
    /** A picture has been chosen in the dialog. */
    take: (file: File) => setChosenUrl(URL.createObjectURL(file)),
    /** The "remove the current card image" box has been ticked or cleared. */
    setRemoving,
    /** Adds the framing to the form, when there is a picture to frame. */
    apply: (form: FormData) => {
      if (!previewUrl) return;
      form.set("cardFocusX", String(framing.x));
      form.set("cardFocusY", String(framing.y));
      form.set("cardZoom", String(framing.zoom));
    },
  };
}
