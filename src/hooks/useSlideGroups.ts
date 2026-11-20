import { useLayoutEffect, type RefObject } from "react"
// @ts-ignore Framer code-file import.
import { slideBoxes, slideRect } from "../carousel/snapGeometry.ts"

export type SlideBy = number | "auto"

export interface SlideRect {
  left: number
  width: number
}

export interface SlideGroup {
  start: number
  end: number
  width: number
}

export interface ResolvedSlideGroup extends SlideGroup {
  index: number
  snapAligned: number
  snapBounded: number
}

/**
 * Embla-inspired SlidesToScroll + ScrollSnaps size measurement.
 * Groups consecutive slide rects in content order using their actual rendered span.
 */
export function groupSlideRects(
  rects: SlideRect[],
  available: number,
  by: SlideBy,
  tolerance = 0.5,
): SlideGroup[] {
  const groups: SlideGroup[] = []
  if (!rects.length) return groups
  const count = by === "auto" ? Infinity : Math.max(1, Math.floor(Number(by) || 1))
  const span = (start: number, last: number) =>
    Math.max(0, rects[last]!.left + rects[last]!.width - rects[start]!.left)

  for (let start = 0; start < rects.length;) {
    let end = start + 1
    while (end < rects.length && end - start < count) {
      if (by === "auto" && span(start, end) > available + tolerance) break
      end++
    }
    groups.push({ start, end, width: span(start, end - 1) })
    start = end
  }
  return groups
}

/** Groups are fixed in content order, not relative to the current scroll position. */
export function groupSlideRanges(
  widths: number[],
  gap: number,
  available: number,
  by: SlideBy,
  tolerance = 0.5,
): SlideGroup[] {
  let left = 0
  const rects: SlideRect[] = widths.map((width) => {
    const rect = { left, width }
    left += width + gap
    return rect
  })
  return groupSlideRects(rects, available, by, tolerance)
}

/**
 * Embla-inspired ScrollSnaps + ScrollContain (trimSnaps).
 * When contain is true (!loop && !edgeSpace), clamps snaps to [0, maxScroll]
 * and trims redundant leading/trailing snaps that clamp to the same boundary.
 */
export function resolveSlideGroups(
  rects: SlideRect[],
  available: number,
  maxScroll: number,
  by: SlideBy,
  align: "start" | "center" | "end",
  contain: boolean,
  tolerance = 1,
): ResolvedSlideGroup[] {
  const rawGroups = groupSlideRects(rects, available, by)
  if (!rawGroups.length) return []
  const factor = align === "start" ? 0 : align === "end" ? 1 : 0.5
  const max = Math.max(0, maxScroll)
  const measured = rawGroups.map((group) => {
    const first = rects[group.start]!
    const snapAligned = first.left - (available - group.width) * factor
    const clamped = Math.max(0, Math.min(max, snapAligned))
    const snapBounded = clamped <= tolerance ? 0 : max - clamped <= tolerance ? max : clamped
    return { ...group, snapAligned, snapBounded }
  })

  if (!contain) {
    return measured.map((group, index) => ({ ...group, index }))
  }

  if (max <= tolerance) {
    return [{ ...measured[0]!, index: 0 }]
  }

  const startSnap = measured[0]!.snapBounded
  const endSnap = measured[measured.length - 1]!.snapBounded
  let min = 0
  while (
    min + 1 < measured.length &&
    Math.abs(measured[min + 1]!.snapBounded - startSnap) <= tolerance
  ) {
    min++
  }
  let maxIndex = measured.length - 1
  while (maxIndex > min && Math.abs(measured[maxIndex - 1]!.snapBounded - endSnap) <= tolerance) {
    maxIndex--
  }

  const contained: typeof measured = []
  for (let i = min; i <= maxIndex; i++) {
    const candidate = measured[i]!
    const prev = contained[contained.length - 1]
    if (!prev || Math.abs(candidate.snapBounded - prev.snapBounded) > tolerance) {
      contained.push(candidate)
    }
  }
  return contained.map((group, index) => ({ ...group, index }))
}

export function useSlideGroups(
  marker: RefObject<HTMLStyleElement>,
  selector: string,
  registered: HTMLElement | null,
  by: SlideBy,
  align: "start" | "center" | "end",
  loop: boolean,
  edgeSpace: boolean,
) {
  useLayoutEffect(() => {
    if (!selector) return
    const viewport =
      registered ?? marker.current?.ownerDocument.querySelector<HTMLElement>(selector)
    if (!viewport) return
    let endStop: HTMLSpanElement | undefined
    const saved = new Map<HTMLElement, string>()
    let frame = 0
    const markedSlides = new Set<HTMLElement>()
    const observed = new Set<HTMLElement>()
    const slideCandidates = new Set<Element>()
    let discoveredSlides: HTMLElement[] | undefined
    const write = (el: HTMLElement, property: string, value: string) => {
      if (el.style.getPropertyValue(property) !== value) el.style.setProperty(property, value)
    }
    const restoreSavedSlides = () => {
      for (const [slide, style] of saved) {
        const original = document.createElement("div")
        original.setAttribute("style", style)
        for (const property of ["scroll-snap-align", "scroll-margin-right"])
          slide.style.setProperty(
            property,
            original.style.getPropertyValue(property),
            original.style.getPropertyPriority(property),
          )
        slide.removeAttribute("data-kniff-group")
      }
      saved.clear()
    }
    const refresh = () => {
      frame = 0
      if (!discoveredSlides) {
        slideCandidates.clear()
        discoveredSlides = slideBoxes(viewport, (child) => slideCandidates.add(child))
      }
      const all = discoveredSlides.filter((el) => !el.hasAttribute("data-kniff"))
      const currentSlides = new Set(all)
      for (const slide of markedSlides) {
        if (currentSlides.has(slide)) continue
        slide.removeAttribute("data-kniff-carousel-slide")
        markedSlides.delete(slide)
      }
      for (const slide of currentSlides) {
        if (markedSlides.has(slide)) continue
        slide.setAttribute("data-kniff-carousel-slide", "")
        markedSlides.add(slide)
      }
      const originals = all.filter((el) => !el.closest("[data-kniff-loop-copy]"))
      if (!originals.length) return
      const css = getComputedStyle(viewport)
      const left = parseFloat(css.scrollPaddingLeft) || 0
      const right = parseFloat(css.scrollPaddingRight) || 0
      const available = Math.max(0, viewport.clientWidth - left - right)
      let box = viewport.getBoundingClientRect()
      const toSlideRect = (el: HTMLElement): SlideRect => {
        const r = slideRect(viewport, el)
        return {
          left: r.left - box.left - viewport.clientLeft + viewport.scrollLeft - left,
          width: r.width,
        }
      }
      const initialRects = originals.map(toSlideRect)
      const rawGroups = groupSlideRects(initialRects, available, by)
      if (loop || edgeSpace) {
        write(viewport, "--kniff-first-slide-width", `${rawGroups[0]!.width}px`)
        write(viewport, "--kniff-last-slide-width", `${rawGroups[rawGroups.length - 1]!.width}px`)
      } else {
        viewport.style.removeProperty("--kniff-first-slide-width")
        viewport.style.removeProperty("--kniff-last-slide-width")
      }

      box = viewport.getBoundingClientRect()
      const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
      const rects = originals.map(toSlideRect)
      const contain = !loop && !edgeSpace
      const activeGroups = resolveSlideGroups(rects, available, max, by, align, contain)
      const single = by === 1
      const isTrimmedSingle = single && contain && activeGroups.length < originals.length
      const manageSlides = !single || isTrimmedSingle

      if (manageSlides) {
        const starts = new Map(activeGroups.map((g) => [g.start, g]))
        const cycleIndexMap = new Map<HTMLElement, number>()
        originals.forEach((slide, idx) => cycleIndexMap.set(slide, idx))
        for (const copy of viewport.querySelectorAll<HTMLElement>(
          ":scope > [data-kniff-loop-copy]",
        )) {
          const copySlides = slideBoxes(copy).filter((el) => !el.hasAttribute("data-kniff"))
          copySlides.forEach((slide, idx) => cycleIndexMap.set(slide, idx))
        }
        for (const [index, slide] of all.entries()) {
          if (!saved.has(slide)) saved.set(slide, slide.getAttribute("style") ?? "")
          const slideIndex = cycleIndexMap.get(slide) ?? index % originals.length
          const group = starts.get(slideIndex)
          const extra =
            group && group.end - group.start > 1
              ? Math.max(0, group.width - slideRect(viewport, slide).width)
              : 0
          write(slide, "scroll-snap-align", group ? align : "none")
          if (extra > 0) write(slide, "scroll-margin-right", `${extra}px`)
          else slide.style.removeProperty("scroll-margin-right")
          if (!single && group) slide.setAttribute("data-kniff-group", String(group.index))
          else slide.removeAttribute("data-kniff-group")
        }
      } else if (saved.size > 0) {
        restoreSavedSlides()
      }

      if (!loop) {
        // A separate terminal snap area exposes an oversized tail or a CMS loader.
        // It is a stop, not a slide, and disappears once it duplicates a group stop.
        const lastActive = activeGroups[activeGroups.length - 1]
        const last = originals[originals.length - 1]!
        const lastRect = slideRect(viewport, last)
        const loader = viewport.querySelector<HTMLElement>("[data-kniff-ignore-slide]")
        const lastRight = Math.max(
          lastRect.left + lastRect.width,
          loader?.getBoundingClientRect().right ?? -Infinity,
        )
        const end = lastRight - box.left - viewport.clientLeft + viewport.scrollLeft
        const lastSnap = lastActive ? lastActive.snapBounded : 0
        const tail = Math.max(0, Math.min(max, end - viewport.clientWidth + right))
        if (tail > lastSnap + 1) {
          if (!endStop) {
            endStop = document.createElement("span")
            endStop.setAttribute("data-kniff", "")
            endStop.setAttribute("data-kniff-end-stop", "")
            endStop.setAttribute("aria-hidden", "true")
            endStop.style.cssText =
              "position:absolute;width:1px;height:1px;top:0;pointer-events:none;scroll-snap-align:end;"
            viewport.append(endStop)
          }
          write(endStop, "left", `${end - 1}px`)
          endStop.setAttribute("data-kniff-group", String(activeGroups.length))
        } else {
          endStop?.remove()
          endStop = undefined
        }
      } else {
        endStop?.remove()
        endStop = undefined
      }
      viewport.setAttribute("data-kniff-slide-by", String(by))
      const measured =
        single && loop ? [originals[0]!, originals[originals.length - 1]!] : originals
      for (const el of observed)
        if (!measured.includes(el)) {
          resize.unobserve(el)
          observed.delete(el)
        }
      for (const el of measured)
        if (!observed.has(el)) {
          resize.observe(el)
          observed.add(el)
        }
      mutations.takeRecords()
      viewport.dispatchEvent(new Event("kniff-groups-changed"))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(refresh)
    }
    const invalidateDiscovery = () => {
      discoveredSlides = undefined
      schedule()
    }
    const syncLoopReposition = () => {
      cancelAnimationFrame(frame)
      discoveredSlides = undefined
      refresh()
    }
    const resize = new ResizeObserver((entries) => {
      if (entries.some(({ target }) => target === viewport)) invalidateDiscovery()
      else schedule()
    })
    const displayDeclaration = (style: string | null) =>
      style?.match(/(?:^|;)\s*display\s*:[^;]*/gi)?.join(";") ?? ""
    const geometryStyle = (style: string | null) =>
      (style ?? "")
        .split(";")
        .map((declaration) => declaration.trim())
        .filter(
          (declaration) =>
            declaration &&
            !/^(?:transform(?:-origin)?|translate|rotate|scale|opacity|filter|pointer-events|cursor|scroll-snap-type|scroll-behavior)\s*:/i.test(
              declaration,
            ),
        )
        .join(";")
    const mutations = new MutationObserver((records) => {
      const discoveryChanged = records.some(({ type, target, attributeName, oldValue }) => {
        if (
          type === "childList" ||
          (attributeName !== "class" && attributeName !== "style" && attributeName !== "hidden")
        )
          return true
        if (target !== viewport && !slideCandidates.has(target as Element)) return false
        if (attributeName !== "style") return true
        return (
          displayDeclaration(oldValue) !==
          displayDeclaration((target as Element).getAttribute("style"))
        )
      })
      if (discoveryChanged) invalidateDiscovery()
      else if (
        records.some(({ target, attributeName, oldValue }) => {
          const element = target as Element
          if (
            target !== viewport &&
            !slideCandidates.has(element) &&
            !element.closest("[data-kniff-ignore-slide]")
          )
            return false
          return (
            attributeName !== "style" ||
            geometryStyle(oldValue) !== geometryStyle(element.getAttribute("style"))
          )
        })
      )
        schedule()
    })
    window.addEventListener("resize", invalidateDiscovery)
    viewport.addEventListener("kniff-loop-reposition", syncLoopReposition)
    mutations.observe(viewport, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: [
        "class",
        "style",
        "hidden",
        "data-kniff-ignore-slide",
        "data-kniff-ramka-settings",
        "data-kniff-preview-settings",
        "data-kniff-carousel-settings",
      ],
    })
    resize.observe(viewport)
    refresh()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      mutations.disconnect()
      window.removeEventListener("resize", invalidateDiscovery)
      viewport.removeEventListener("kniff-loop-reposition", syncLoopReposition)
      for (const slide of markedSlides) slide.removeAttribute("data-kniff-carousel-slide")
      restoreSavedSlides()
      endStop?.remove()
      viewport.removeAttribute("data-kniff-slide-by")
      viewport.style.removeProperty("--kniff-first-slide-width")
      viewport.style.removeProperty("--kniff-last-slide-width")
    }
  }, [marker, selector, registered, by, align, loop, edgeSpace])
}
