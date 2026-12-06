import { describe, expect, it } from "vitest"
import { MAX_ZOOM, MIN_ZOOM, cameraFromSearch, cameraFromView, sameCamera, viewFromCamera } from "./tree-camera"

describe("tree camera", () => {
  it("holds the point in the middle of the screen", () => {
    const camera = cameraFromView({ x: -100, y: 50, scale: 0.5 }, 800, 600)
    expect(camera).toEqual({ x: 1000, y: 500, zoom: 0.5 })
    expect(viewFromCamera(camera, 800, 600)).toEqual({ x: -100, y: 50, scale: 0.5 })
  })

  it("keeps the same spot in the middle on a smaller screen", () => {
    const view = viewFromCamera({ x: 1000, y: 500, zoom: 0.5 }, 400, 300)
    expect(cameraFromView(view, 400, 300)).toEqual({ x: 1000, y: 500, zoom: 0.5 })
  })

  it("rounds to whole pixels and three decimals of zoom", () => {
    expect(cameraFromView({ x: 0.3, y: 0.7, scale: 0.98765 }, 100, 100)).toEqual({ x: 50, y: 50, zoom: 0.988 })
  })

  it("reads a camera only when every part is a number", () => {
    expect(cameraFromSearch({ x: 10, y: -20, zoom: 1.2 })).toEqual({ x: 10, y: -20, zoom: 1.2 })
    expect(cameraFromSearch({ x: 10, y: -20 })).toBeNull()
    expect(cameraFromSearch({ x: "10", y: -20, zoom: 1 })).toBeNull()
    expect(cameraFromSearch({ x: 10, y: -20, zoom: 0 })).toBeNull()
    expect(cameraFromSearch({ x: Number.NaN, y: 0, zoom: 1 })).toBeNull()
  })

  it("keeps the zoom inside the canvas limits", () => {
    expect(cameraFromSearch({ x: 0, y: 0, zoom: 99 })?.zoom).toBe(MAX_ZOOM)
    expect(cameraFromSearch({ x: 0, y: 0, zoom: 0.01 })?.zoom).toBe(MIN_ZOOM)
  })

  it("compares cameras by value", () => {
    expect(sameCamera({ x: 1, y: 2, zoom: 1 }, { x: 1, y: 2, zoom: 1 })).toBe(true)
    expect(sameCamera({ x: 1, y: 2, zoom: 1 }, null)).toBe(false)
    expect(sameCamera(null, null)).toBe(true)
  })
})
