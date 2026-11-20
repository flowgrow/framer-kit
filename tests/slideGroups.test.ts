import { describe, it, expect } from "vitest"
import { groupSlideRanges, groupSlideRects, resolveSlideGroups } from "../src/hooks/useSlideGroups"

describe("slide groups", () => {
  it("keeps fixed groups including an incomplete tail and oversized groups", () => {
    expect(groupSlideRanges([200, 300, 400, 200, 200, 200, 150, 150], 20, 500, 3)).toEqual([
      { start: 0, end: 3, width: 940 },
      { start: 3, end: 6, width: 640 },
      { start: 6, end: 8, width: 320 },
    ])
  })
  it("packs mixed widths including gaps and isolates oversized slides", () => {
    expect(groupSlideRanges([100, 150, 200, 700, 100], 20, 300, "auto")).toEqual([
      { start: 0, end: 2, width: 270 },
      { start: 2, end: 3, width: 200 },
      { start: 3, end: 4, width: 700 },
      { start: 4, end: 5, width: 100 },
    ])
  })
  it("keeps completed groups when CMS items append", () => {
    const before = groupSlideRanges([100, 100, 100, 100], 20, 250, "auto")
    const after = groupSlideRanges([100, 100, 100, 100, 100, 100], 20, 250, "auto")
    expect(after.slice(0, 2)).toEqual(before)
  })
  it("measures actual rendered rect spans when gaps or margins vary", () => {
    const rects = [
      { left: 0, width: 180 },
      { left: 210, width: 190 }, // 30px gap -> span 400
      { left: 450, width: 200 }, // 50px gap
    ]
    expect(groupSlideRects(rects, 420, "auto")).toEqual([
      { start: 0, end: 2, width: 400 },
      { start: 2, end: 3, width: 200 },
    ])
  })
  it("trims redundant leading and trailing clamped snaps when contain (edgeSpace off) is enabled", () => {
    // 5 slides of 200px (no gap) in an 800px viewport -> total 1000px, maxScroll = 200px
    const rects = [0, 200, 400, 600, 800].map((left) => ({ left, width: 200 }))

    // Start align: slides at 200, 400, 600, 800 all clamp to maxScroll = 200; keeps slide 0 (0) and slide 1 (200)
    const startTrimmed = resolveSlideGroups(rects, 800, 200, 1, "start", true)
    expect(
      startTrimmed.map((g) => ({ start: g.start, snapBounded: g.snapBounded, index: g.index })),
    ).toEqual([
      { start: 0, snapBounded: 0, index: 0 },
      { start: 1, snapBounded: 200, index: 1 },
    ])

    // End align: slides 0..3 all clamp to 0; keeps slide 3 (0) and slide 4 (200)
    const endTrimmed = resolveSlideGroups(rects, 800, 200, 1, "end", true)
    expect(
      endTrimmed.map((g) => ({ start: g.start, snapBounded: g.snapBounded, index: g.index })),
    ).toEqual([
      { start: 3, snapBounded: 0, index: 0 },
      { start: 4, snapBounded: 200, index: 1 },
    ])

    // Center align: slides 0..1 clamp to 0 (keeps 1), slide 2 is at 100, slides 3..4 clamp to 200 (keeps 3)
    const centerTrimmed = resolveSlideGroups(rects, 800, 200, 1, "center", true)
    expect(
      centerTrimmed.map((g) => ({ start: g.start, snapBounded: g.snapBounded, index: g.index })),
    ).toEqual([
      { start: 1, snapBounded: 0, index: 0 },
      { start: 2, snapBounded: 100, index: 1 },
      { start: 3, snapBounded: 200, index: 2 },
    ])

    // Edge space on (contain = false): preserves all 5 stops without trimming
    const untrimmed = resolveSlideGroups(rects, 800, 800, 1, "center", false)
    expect(untrimmed).toHaveLength(5)
  })
  it("collapses to a single snap group when content fits inside the viewport with contain enabled", () => {
    const rects = [
      { left: 0, width: 200 },
      { left: 220, width: 200 },
    ]
    const resolved = resolveSlideGroups(rects, 800, 0, 1, "start", true)
    expect(resolved).toHaveLength(1)
    expect(resolved[0]?.start).toBe(0)
    expect(resolved[0]?.snapBounded).toBe(0)
  })
})
