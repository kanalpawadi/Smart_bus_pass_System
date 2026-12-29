/** Where a picture sits in the square frame. Zoom 1 just fills the frame; x and y move its centre, in frame widths. */
export type Fit = { zoom: number; x: number; y: number };
type Size = { width: number; height: number };

export const MAX_ZOOM = 4;
export const fill: Fit = { zoom: 1, x: 0, y: 0 };
/** The zoom at which the whole picture is inside the square. */
export const wholeZoom = ({ width, height }: Size) => Math.min(width, height) / Math.max(width, height);
/** Small enough for the corners to clear the round frame too. */
export const minZoom = (picture: Size) => wholeZoom(picture) * 0.7;

/** Keeps the zoom in range and the picture in the frame. */
export function clampFit(fit: Fit, picture: Size): Fit {
  const zoom = Math.min(MAX_ZOOM, Math.max(minZoom(picture), fit.zoom));
  const side = Math.min(picture.width, picture.height);
  const within = (offset: number, length: number) => {
    const room = Math.abs((length / side) * zoom - 1) / 2;
    return Math.min(room, Math.max(-room, offset));
  };
  return { zoom, x: within(fit.x, picture.width), y: within(fit.y, picture.height) };
}

/** Zooms about the middle of the frame, so what is centred stays centred. */
export const zoomTo = (fit: Fit, zoom: number, picture: Size) => {
  const next = Math.min(MAX_ZOOM, Math.max(minZoom(picture), zoom));
  return clampFit({ zoom: next, x: (fit.x * next) / fit.zoom, y: (fit.y * next) / fit.zoom }, picture);
};

/** Draws the preview and the saved photo alike. Empty space is white. */
export function drawFit(canvas: HTMLCanvasElement, picture: ImageBitmap, fit: Fit) {
  const size = canvas.width, scale = (size / Math.min(picture.width, picture.height)) * fit.zoom;
  const width = picture.width * scale, height = picture.height * scale;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, size, size);
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, (size - width) / 2 + fit.x * size, (size - height) / 2 + fit.y * size, width, height);
}

export async function openPicture(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file).catch(() => { throw new Error("That file is not a picture this browser can open"); });
}

/** A small JPEG data URL, as stored on the profile. */
export function toPassPhoto(picture: ImageBitmap, fit: Fit): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 320;
  drawFit(canvas, picture, fit);
  return canvas.toDataURL("image/jpeg", 0.85);
}
