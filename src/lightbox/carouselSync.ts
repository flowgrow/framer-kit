// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/lightbox/carouselSync.ts — follow AGENTS.md and verify both copies before publishing.
// @ts-ignore Framer cannot resolve local code-file imports.
import { overflowSnapPoints, slideBoxes, snapPosition } from "../carousel/snapGeometry.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { cancelOverflowMove } from "../carousel/snapNavigation.ts"

const pendingHandoffs = new WeakMap<HTMLElement, () => void>()

// Native snap carousels have no Auto Move controller to manage the first
// gesture after dismissal. Keep snapping suspended through input and momentum.
function nativeWheelHandoff(viewport: HTMLElement, restore: () => void) {
  const doc = viewport.ownerDocument
  const win = doc.defaultView!
  let released = false
  let scrolling = false
  let settling = false
  let timer = 0
  const finish = () => {
    win.clearTimeout(timer)
    doc.removeEventListener("wheel", closingWheel, true)
    viewport.removeEventListener("wheel", wheel, true)
    viewport.removeEventListener("scroll", scroll)
    pendingHandoffs.delete(viewport)
    if (!released || scrolling) restore()
  }
  const quiet = () => {
    win.clearTimeout(timer)
    timer = win.setTimeout(() => {
      if (!settling) {
        const left = viewport.scrollLeft
        const nearest = overflowSnapPoints(viewport).reduce<number | undefined>(
          (best, x) => best === undefined || Math.abs(x - left) < Math.abs(best - left) ? x : best,
          undefined,
        )
        if (nearest !== undefined && Math.abs(nearest - left) > 1) {
          settling = true
          viewport.scrollTo({ left: nearest, behavior: win.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })
          quiet()
          return
        }
      }
      finish()
    }, 350)
  }
  const horizontal = (event: WheelEvent) =>
    !event.ctrlKey && (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))
  const closingWheel = (event: WheelEvent) => {
    if (!horizontal(event) || doc.documentElement.dataset.ramkaViewTransition !== "closing") return
    const box = viewport.getBoundingClientRect()
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) return
    if (event.cancelable) event.preventDefault()
    scrolling = true
  }
  const wheel = (event: WheelEvent) => {
    if (!released || !horizontal(event)) return
    if (settling) viewport.scrollTo({ left: viewport.scrollLeft, behavior: "instant" })
    settling = false
    scrolling = true
    viewport.style.scrollSnapType = "none"
    viewport.style.scrollBehavior = "auto"
    quiet()
  }
  const scroll = () => { if (released && scrolling) quiet() }
  doc.addEventListener("wheel", closingWheel, { passive: false, capture: true })
  pendingHandoffs.set(viewport, finish)
  return () => {
    released = true
    doc.removeEventListener("wheel", closingWheel, true)
    viewport.addEventListener("wheel", wheel, { passive: false, capture: true })
    viewport.addEventListener("scroll", scroll, { passive: true })
    if (scrolling) quiet()
    else {
      restore()
      // The first wheel event can arrive well after WebKit releases its snapshot.
      timer = win.setTimeout(finish, 2000)
    }
  }
}

/** Stop both automatic motion and native/smooth scrolling before morph capture. */
export function freezeSnapViewport(viewport: HTMLElement): () => void {
  pendingHandoffs.get(viewport)?.()
  const snap = viewport.style.scrollSnapType
  const behavior = viewport.style.scrollBehavior
  const attributes = ["data-kniff-lightbox-open", "data-kniff-auto-move-paused"]
  const previous = attributes.map((name) => ({ name, value: viewport.getAttribute(name) }))
  previous.forEach(({ name }) => viewport.setAttribute(name, ""))
  cancelOverflowMove(viewport)
  const position = viewport.scrollLeft
  viewport.style.scrollSnapType = "none"
  viewport.style.scrollBehavior = "auto"
  viewport.scrollTo({ left: position, behavior: "instant" })
  const restore = () => {
    viewport.style.scrollSnapType = snap
    viewport.style.scrollBehavior = behavior
  }
  const release = viewport.hasAttribute("data-kniff-auto-move") ? restore : nativeWheelHandoff(viewport, restore)
  return () => {
    release()
    previous.forEach(({ name, value }) =>
      value === null ? viewport.removeAttribute(name) : viewport.setAttribute(name, value),
    )
  }
}

/** The same snap coordinate calculation used by the carousel arrows. */
export function syncSnapToElement(viewport: HTMLElement, element: HTMLElement): void {
  const marked = element.closest<HTMLElement>("[data-kniff-carousel-slide]")
  const slide =
    marked && viewport.contains(marked)
      ? marked
      : slideBoxes(viewport).find((slide: HTMLElement) => slide.contains(element))
  if (!slide) return
  const left = snapPosition(viewport, slide)
  cancelOverflowMove(viewport)
  viewport.scrollTo({ left, behavior: "instant" })
}
