import type { Watermark, WatermarkPosition } from "@/shared/types";

type Size = { width: number; height: number };
type Point = { x: number; y: number };

/** Space between a mark and the picture's edge, as a share of its shorter side. */
const MARGIN = 0.035;
/** In a tiled pattern, the space between marks, as multiples of the mark's own size. */
const TILE_GAP_X = 1.2;
const TILE_GAP_Y = 2.5;

/** The mark's height in pixels on a picture this size. */
export function markHeight(picture: Size, size: number): number {
  return Math.max(4, (Math.min(picture.width, picture.height) * size) / 100);
}

/**
 * Where the top-left corner of each copy of a mark goes: one in a corner or the middle, or a
 * grid with every other row shifted half a step, covering the whole picture.
 */
export function watermarkSpots(picture: Size, mark: Size, position: WatermarkPosition): Point[] {
  const margin = Math.min(picture.width, picture.height) * MARGIN;
  const right = picture.width - mark.width - margin;
  const bottom = picture.height - mark.height - margin;
  switch (position) {
    case "top-left":
      return [{ x: margin, y: margin }];
    case "top-right":
      return [{ x: right, y: margin }];
    case "bottom-left":
      return [{ x: margin, y: bottom }];
    case "bottom-right":
      return [{ x: right, y: bottom }];
    case "center":
      return [{ x: (picture.width - mark.width) / 2, y: (picture.height - mark.height) / 2 }];
    case "tiled": {
      const stepX = mark.width * (1 + TILE_GAP_X);
      const stepY = mark.height * (1 + TILE_GAP_Y);
      const spots: Point[] = [];
      for (let row = 0, y = margin; y < picture.height; row++, y += stepY) {
        for (let x = row % 2 ? margin - stepX / 2 : margin; x < picture.width; x += stepX) {
          spots.push({ x, y });
        }
      }
      return spots;
    }
  }
}

const images = new Map<string, Promise<HTMLImageElement>>();

/** The logo, decoded once for every screenshot and frame that draws it. */
export function watermarkImage(dataUrl: string): Promise<HTMLImageElement> {
  let pending = images.get(dataUrl);
  if (!pending) {
    const image = new Image();
    image.src = dataUrl;
    pending = image.decode().then(() => image);
    images.set(dataUrl, pending);
  }
  return pending;
}

/** Whether there's anything to draw. */
export function hasWatermark(mark: Watermark): boolean {
  return mark.kind === "text" ? mark.text.trim() !== "" : mark.kind === "image" && !!mark.image;
}

/** Lays the watermark over what's on `ctx`, which is `picture` big. A logo needs its `image`. */
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  picture: Size,
  mark: Watermark,
  image?: HTMLImageElement | null,
) {
  if (!hasWatermark(mark)) return;
  const height = markHeight(picture, mark.size);
  ctx.save();
  ctx.globalAlpha = mark.opacity / 100;
  if (mark.kind === "image") {
    if (!image?.naturalWidth || !image.naturalHeight) {
      ctx.restore();
      return;
    }
    const width = (height * image.naturalWidth) / image.naturalHeight;
    for (const spot of watermarkSpots(picture, { width, height }, mark.position)) {
      ctx.drawImage(image, spot.x, spot.y, width, height);
    }
  } else {
    const text = mark.text.trim();
    ctx.font = `600 ${height}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = mark.color;
    // A soft shadow keeps light text readable on a light page and dark text on a dark one.
    ctx.shadowColor = isLight(mark.color) ? "rgba(0, 0, 0, 0.35)" : "rgba(255, 255, 255, 0.35)";
    ctx.shadowBlur = height * 0.15;
    const width = ctx.measureText(text).width;
    for (const spot of watermarkSpots(picture, { width, height }, mark.position)) {
      ctx.fillText(text, spot.x, spot.y);
    }
  }
  ctx.restore();
}

function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

/** Longest side a picked logo is kept at; it's stored with the settings. */
const LOGO_SIDE = 512;

/** Reads a picked image file into a small PNG data URL. */
export async function logoDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LOGO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/png");
}
