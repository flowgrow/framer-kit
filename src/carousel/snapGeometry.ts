// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/carousel/snapGeometry.ts — follow AGENTS.md and verify both copies before publishing.
// @ts-ignore Framer cannot resolve local code-file imports.
import type { KniffCarouselSettingsProps, SlideTransform } from "./KniffCarouselSettings.tsx"

export function previousSlideEffect(
  effects: KniffCarouselSettingsProps["slideTransforms"],
): SlideTransform | undefined {
  if (!effects?.previous?.copyNext) return effects?.previous
  const next = effects.next
  if (!effects.previous.invert || !next) return next
  return {
    scale: next.scale,
    opacity: next.opacity,
    x: -(next.x ?? 0),
    y: -(next.y ?? 0),
    z: -(next.z ?? 0),
    rotateX: -(next.rotateX ?? 0),
    rotateY: -(next.rotateY ?? 0),
    rotateZ: -(next.rotateZ ?? 0),
  }
}

export function cssTransform(value: SlideTransform = {}, perspective: number) {
  const transforms: string[] = []
  if (perspective > 0) transforms.push(`perspective(${perspective}px)`)
  if (value.x || value.y || value.z)
    transforms.push(`translate3d(${value.x ?? 0}px,${value.y ?? 0}px,${value.z ?? 0}px)`)
  if (value.rotateX) transforms.push(`rotateX(${value.rotateX}deg)`)
  if (value.rotateY) transforms.push(`rotateY(${value.rotateY}deg)`)
  if (value.rotateZ) transforms.push(`rotateZ(${value.rotateZ}deg)`)
  if (value.scale !== undefined && value.scale !== 1) transforms.push(`scale(${value.scale})`)
  return transforms.join(" ")
}

export function isBoxlessSlideWrapper(child: HTMLElement): boolean {
  return (
    child.style.display === "contents" ||
    child.matches(".ssr-variant, [data-kniff-loop-original], [data-kniff-loop-copy]")
  )
}

interface CarouselActivation {
  activate: () => void
  callbacks: Set<() => void>
  stop: () => void
}

function sharedStore<T>(key: string, create: () => T): T {
  const sym = Symbol.for(key)
  const store = globalThis as Record<symbol, T | undefined>
  if (!store[sym]) store[sym] = create()
  return store[sym]!
}

const activatedCarousels = sharedStore("kniff.activatedCarousels", () => new WeakSet<HTMLElement>())
const pendingCarousels = sharedStore(
  "kniff.pendingCarousels",
  () => new WeakMap<HTMLElement, CarouselActivation>(),
)
const intentEvents = ["pointerdown", "focusin", "click"]

export function activateCarousel(viewport: HTMLElement) {
  const pending = pendingCarousels.get(viewport)
  if (pending) pending.activate()
  else activatedCarousels.add(viewport)
}

export function whenCarouselNear(viewport: HTMLElement, start: () => void): () => void {
  if (activatedCarousels.has(viewport) || typeof IntersectionObserver === "undefined") {
    start()
    return () => {}
  }
  let pending = pendingCarousels.get(viewport)
  if (!pending) {
    const callbacks = new Set<() => void>()
    const activate = () => {
      stop()
      activatedCarousels.add(viewport)
      for (const callback of callbacks) callback()
      callbacks.clear()
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && entry.boundingClientRect.width > 0) activate()
    }, { rootMargin: "600px" })
    const stop = () => {
      observer.disconnect()
      for (const event of intentEvents) viewport.removeEventListener(event, activate, true)
      pendingCarousels.delete(viewport)
    }
    pending = { activate, callbacks, stop }
    pendingCarousels.set(viewport, pending)
    for (const event of intentEvents) viewport.addEventListener(event, activate, true)
    observer.observe(viewport)
  }
  const activation = pending
  activation.callbacks.add(start)
  return () => {
    activation.callbacks.delete(start)
    if (!activation.callbacks.size && pendingCarousels.get(viewport) === activation)
      activation.stop()
  }
}

// Responsive Framer variants use boxless wrappers; measure their rendered slide.
export function slideBoxes(parent: Element, visit?: (child: HTMLElement) => void): HTMLElement[] {
  return Array.from(parent.children).flatMap((child) => {
    if (!(child instanceof HTMLElement) || ["STYLE", "SCRIPT"].includes(child.tagName)) return []
    if (child.hasAttribute("data-kniff-snap-marker")) return []
    visit?.(child)
    if (child.hasAttribute("data-kniff-ssr-loop-copy")) return []
    if (isBoxlessSlideWrapper(child)) return slideBoxes(child, visit)
    if (
      child.matches(
        "[data-kniff-ramka-settings], [data-kniff-preview-settings], [data-kniff-carousel-settings]",
      ) ||
      child.querySelector(
        "[data-kniff-ramka-settings], [data-kniff-preview-settings], [data-kniff-carousel-settings]",
      )
    )
      return []
    if (
      child.matches("[data-kniff-ignore-slide]") ||
      child.querySelector("[data-kniff-ignore-slide]")
    )
      return []
    return child.getClientRects().length ? [child] : []
  })
}
export function overflowSnapPoints(viewport: HTMLElement) {
  return dotSlides(viewport)
    .map((slide) => snapPosition(viewport, slide))
    .sort((a, b) => a - b)
}
export function slideRect(viewport: HTMLElement, slide: HTMLElement) {
  if (
    (slide.hasAttribute("data-kniff-slide-position") ||
      getComputedStyle(slide).transform !== "none") &&
    slide.offsetParent === viewport
  ) {
    return {
      left:
        viewport.getBoundingClientRect().left +
        viewport.clientLeft +
        slide.offsetLeft -
        viewport.scrollLeft,
      width: slide.offsetWidth,
    }
  }
  return slide.getBoundingClientRect()
}

export function snapPosition(viewport: HTMLElement, slide: HTMLElement): number {
  const box = viewport.getBoundingClientRect()
  const css = getComputedStyle(viewport)
  const left = parseFloat(css.scrollPaddingLeft) || 0
  const right = parseFloat(css.scrollPaddingRight) || 0
  const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
  const rect = slideRect(viewport, slide)
  const slideCSS = getComputedStyle(slide)
  const marginLeft = parseFloat(slideCSS.scrollMarginLeft) || 0
  const marginRight = parseFloat(slideCSS.scrollMarginRight) || 0
  const width = rect.width + marginLeft + marginRight
  // Effects move snapping to untransformed markers; the slide keeps the logical alignment.
  const align = slide.dataset.kniffSnapAlign || slideCSS.scrollSnapAlign
  const offset = align.includes("center")
    ? (viewport.clientWidth - left - right - width) / 2
    : align.includes("end")
      ? viewport.clientWidth - left - right - width
      : 0
  return Math.max(
    0,
    Math.min(
      max,
      rect.left - marginLeft - box.left - viewport.clientLeft + viewport.scrollLeft - left - offset,
    ),
  )
}

// Loop copies share the same logical terminal slide in each cycle.
export function atTerminalSlide(viewport: HTMLElement, forward: boolean, position: number) {
  const slides = dotSlides(viewport)
  const originals = slides.filter((slide) => !slide.closest("[data-kniff-loop-copy]"))
  const terminal = forward ? originals[originals.length - 1] : originals[0]
  if (!terminal) return false
  const point = snapPosition(viewport, terminal)
  const following = slides[slides.indexOf(originals[originals.length - 1]!) + 1]
  if (following && viewport.hasAttribute("data-kniff-loop")) {
    const cycle = slideRect(viewport, following).left - slideRect(viewport, originals[0]!).left
    if (cycle > 0)
      return Math.abs(position - point - Math.round((position - point) / cycle) * cycle) <= 2
  }
  return forward ? position >= point - 2 : position <= point + 2
}

export function dotSlides(viewport: HTMLElement): HTMLElement[] {
  const grouped =
    viewport.hasAttribute("data-kniff-slide-by") &&
    viewport.getAttribute("data-kniff-slide-by") !== "1"
  const slides = slideBoxes(viewport).filter(
    (slide) =>
      (!slide.hasAttribute("data-kniff") || slide.hasAttribute("data-kniff-end-stop")) &&
      (!grouped || slide.hasAttribute("data-kniff-group")),
  )
  if (viewport.hasAttribute("data-kniff-loop")) return slides
  return slides.filter(
    (slide, index) =>
      index === 0 ||
      Math.abs(snapPosition(viewport, slide) - snapPosition(viewport, slides[index - 1]!)) > 1,
  )
}

export function isOriginalSlide(viewport: HTMLElement, slide: HTMLElement) {
  return slide.closest("[data-kniff-loop-copy]")?.parentElement !== viewport
}
