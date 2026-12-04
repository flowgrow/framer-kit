// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/hooks/useSlideGroups.ts — follow AGENTS.md and verify both copies before publishing.
import { useLayoutEffect, type RefObject } from "react"
// @ts-ignore Framer code-file import.
import { slideBoxes, slideRect, whenCarouselNear } from "../carousel/snapGeometry.ts"

export type SlideBy = number | "auto"

/** Groups are fixed in content order, not relative to the current scroll position. */
export function groupSlideRanges(widths: number[], gap: number, available: number, by: SlideBy) {
  const groups: { start: number; end: number; width: number }[] = []
  const count = by === "auto" ? Infinity : Math.max(1, Math.floor(Number(by) || 1))
  for (let start = 0; start < widths.length;) {
    let end = start + 1
    let width = widths[start]!
    while (end < widths.length && end - start < count) {
      const next = width + gap + widths[end]!
      if (by === "auto" && next > available + 0.5) break
      width = next
      end++
    }
    groups.push({ start, end, width })
    start = end
  }
  return groups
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
    const refresh = () => {
      frame = 0
      if (!discoveredSlides) {
        slideCandidates.clear()
        discoveredSlides = slideBoxes(viewport, (child) => slideCandidates.add(child))
      }
      const all = discoveredSlides.filter((el) => !el.hasAttribute("data-kniff"))
      const originals = all.filter((el) => !el.closest("[data-kniff-loop-copy]"))
      const single = by === 1
      const needsGeometry = originals.length > 0 && (!single || !loop)
      const css = needsGeometry ? getComputedStyle(viewport) : null
      const left = css ? parseFloat(css.scrollPaddingLeft) || 0 : 0
      const right = css ? parseFloat(css.scrollPaddingRight) || 0 : 0
      const width = needsGeometry ? viewport.clientWidth : 0
      const available = width - left - right
      const rects = new Map<HTMLElement, ReturnType<typeof slideRect>>()
      const measure = (slide: HTMLElement) => {
        const previous = rects.get(slide)
        if (previous) return previous
        const rect = slideRect(viewport, slide)
        rects.set(slide, rect)
        return rect
      }
      const groups = single
        ? []
        : groupSlideRanges(originals.map((slide) => measure(slide).width),
            css ? parseFloat(css.columnGap) || 0 : 0, available, by)
      const starts = new Map(groups.map((group, index) => [group.start, { ...group, index }]))
      const first = originals[0]
      const last = originals[originals.length - 1]
      const lastGroup = groups[groups.length - 1]
      const firstWidth = !loop && edgeSpace && first
        ? single ? measure(first).width : groups[0]!.width
        : null
      const lastWidth = !loop && last
        ? single ? measure(last).width : lastGroup!.width
        : null
      const assignments = single ? [] : all.map((slide, index) => {
        const group = starts.get(index % originals.length)
        const extra = group && group.end - group.start > 1
          ? Math.max(0, group.width - measure(slide).width)
          : 0
        return { slide, group, extra }
      })

      let endStopPosition: number | null = null
      if (!loop && last && lastWidth !== null) {
        const firstOfLast = single ? last : originals[lastGroup!.start]!
        const box = viewport.getBoundingClientRect()
        const loader = viewport.querySelector<HTMLElement>("[data-kniff-ignore-slide]")
        const lastRect = measure(last)
        const lastRight = Math.max(lastRect.left + lastRect.width,
          loader?.getBoundingClientRect().right ?? -Infinity)
        const offset = viewport.scrollLeft - box.left - viewport.clientLeft
        const end = lastRight + offset
        const max = Math.max(0, viewport.scrollWidth - width)
        const factor = align === "start" ? 0 : align === "end" ? 1 : 0.5
        const anchor = measure(firstOfLast).left + offset - left - (available - lastWidth) * factor
        const tail = Math.max(0, Math.min(max, end - width + right))
        if (tail > Math.max(0, Math.min(max, anchor)) + 1) endStopPosition = end - 1
      }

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

      if (!originals.length) return
      for (const { slide, group, extra } of assignments) {
        if (!saved.has(slide)) saved.set(slide, slide.getAttribute("style") ?? "")
        write(slide, "scroll-snap-align", group ? align : "none")
        if (extra > 0) write(slide, "scroll-margin-right", `${extra}px`)
        else slide.style.removeProperty("scroll-margin-right")
        if (group) slide.setAttribute("data-kniff-group", String(group.index))
        else slide.removeAttribute("data-kniff-group")
      }
      if (firstWidth !== null && lastWidth !== null) {
        write(viewport, "--kniff-first-slide-width", `${firstWidth}px`)
        write(viewport, "--kniff-last-slide-width", `${lastWidth}px`)
      }
      if (endStopPosition !== null) {
        if (!endStop) {
          endStop = document.createElement("span")
          endStop.setAttribute("data-kniff", "")
          endStop.setAttribute("data-kniff-end-stop", "")
          endStop.setAttribute("aria-hidden", "true")
          endStop.style.cssText =
            "position:absolute;width:1px;height:1px;top:0;pointer-events:none;scroll-snap-align:end;"
          viewport.append(endStop)
        }
        write(endStop, "left", `${endStopPosition}px`)
        endStop.setAttribute("data-kniff-group", String(single ? originals.length : groups.length))
      } else {
        endStop?.remove()
        endStop = undefined
      }
      viewport.setAttribute("data-kniff-slide-by", String(by))
      const measured = single
        ? loop
          ? []
          : [originals[0]!, originals[originals.length - 1]!]
        : originals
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
    const stopWaiting = whenCarouselNear(viewport, () => {
      window.addEventListener("resize", invalidateDiscovery)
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
    })
    return () => {
      stopWaiting()
      cancelAnimationFrame(frame)
      resize.disconnect()
      mutations.disconnect()
      window.removeEventListener("resize", invalidateDiscovery)
      for (const slide of markedSlides) slide.removeAttribute("data-kniff-carousel-slide")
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
      endStop?.remove()
      viewport.removeAttribute("data-kniff-slide-by")
      viewport.style.removeProperty("--kniff-first-slide-width")
      viewport.style.removeProperty("--kniff-last-slide-width")
    }
  }, [marker, selector, registered, by, align, loop, edgeSpace])
}
