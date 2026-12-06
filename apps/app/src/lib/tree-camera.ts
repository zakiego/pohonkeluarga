// Where the tree canvas is looking, kept in the URL so a reload or a shared
// link opens on the same spot. x and y are the point of the tree at the middle
// of the screen, in the tree's own pixels, so the spot holds on any screen
// size. zoom is the canvas scale.

export type Camera = { x: number; y: number; zoom: number }

// The canvas transform: where the tree's top left corner sits on screen.
export type CanvasView = { x: number; y: number; scale: number }

export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 1.6

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

// Rounded, so the URL stays short: whole pixels and three decimals of zoom.
export function cameraFromView(view: CanvasView, width: number, height: number): Camera {
  return {
    x: Math.round((width / 2 - view.x) / view.scale),
    y: Math.round((height / 2 - view.y) / view.scale),
    zoom: Math.round(view.scale * 1000) / 1000,
  }
}

export function viewFromCamera(camera: Camera, width: number, height: number): CanvasView {
  const scale = clampZoom(camera.zoom)
  return { scale, x: width / 2 - camera.x * scale, y: height / 2 - camera.y * scale }
}

export const sameCamera = (a: Camera | null, b: Camera | null) =>
  a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y && a.zoom === b.zoom)

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)

// The camera a URL holds, or null unless all three parts are there and sane.
export function cameraFromSearch(search: Record<string, unknown>): Camera | null {
  const { x, y, zoom } = search
  if (!isNumber(x) || !isNumber(y) || !isNumber(zoom) || zoom <= 0) return null
  return { x, y, zoom: clampZoom(zoom) }
}
