// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/hooks/useReactLoop.ts — follow AGENTS.md and verify both copies before publishing.
// @ts-ignore Framer cannot resolve local code-file imports.
import { slideBoxes, slideRect, snapPosition, whenCarouselNear } from "../carousel/snapGeometry.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { getPendingOverflowDestination } from "../carousel/snapNavigation.ts"
import { useLayoutEffect, type RefObject } from "react"

export function useReactLoop(
  styleRef: RefObject<HTMLStyleElement>,
  selector: string,
  align: "start" | "center" | "end",
  loop: boolean,
  registeredViewport: HTMLElement | null,
  waitForRegistered = false,
) {
  useLayoutEffect(() => {
    if (!selector) return
    if (waitForRegistered && !registeredViewport) return
    if (!loop) {
      let frame = 0
      let retry = 0
      let cancelled = false
      const disable = () => {
        if (cancelled) return
        const scroller =
          registeredViewport ??
          (styleRef.current?.ownerDocument ?? document).querySelector<HTMLElement>(selector)
        if (!scroller) return
        if (!scroller.querySelector(":scope > [data-kniff-ssr-loop-copy]")) return
        scroller.dispatchEvent(new CustomEvent("kniff-loop-render", { detail: false }))
        if (++retry < 30 && scroller.querySelector(":scope > [data-kniff-ssr-loop-copy]")) {
          frame = requestAnimationFrame(disable)
        }
      }
      disable()
      return () => {
        cancelled = true
        cancelAnimationFrame(frame)
      }
    }
    const findViewport = () =>
      registeredViewport ??
      (styleRef.current?.ownerDocument ?? document).querySelector<HTMLElement>(selector)

    let dispose: (() => void) | undefined
    let frame = 0
    let retry = 0
    let cancelled = false
    let clearStartup: (() => void) | undefined
    let stopWatching: (() => void) | undefined
    const install = (scroller: HTMLElement) => {
      const originalCycle = scroller.querySelector<HTMLElement>(
        ":scope > [data-kniff-loop-original]",
      )
      if (!originalCycle) return false
      const slides = slideBoxes(originalCycle)
      const first = slides[0]
      if (!first || slides.length < 2) return false
      const last = slides[slides.length - 1]!
      const firstBox = slideRect(scroller, first)
      const lastBox = slideRect(scroller, last)
      const cycleSpan = Math.max(1, lastBox.left + lastBox.width - firstBox.left)
      const copiesPerSide =
        scroller.clientWidth > 0
          ? Math.min(3, Math.max(1, Math.ceil((scroller.clientWidth * 2.5) / cycleSpan)))
          : 2
      if (!clearStartup && !scroller.querySelector(":scope > [data-kniff-loop-copy]")) {
        // Complete the handoff synchronously in the layout effect (or DOM commit)
        // that inserts the leading copies so the browser never paints scrollLeft=0.
        const onMounted = () => {
          if (scroller.querySelector(":scope > [data-kniff-loop-copy]")) {
            cancelAnimationFrame(frame)
            attempt(scroller)
          }
        }
        const observer = new MutationObserver(onMounted)
        observer.observe(scroller, { childList: true })
        scroller.addEventListener("kniff-loop-mounted", onMounted)
        clearStartup = () => {
          observer.disconnect()
          scroller.removeEventListener("kniff-loop-mounted", onMounted)
        }
      }
      scroller.dispatchEvent(new CustomEvent("kniff-loop-render", { detail: copiesPerSide }))
      const copies = scroller.querySelectorAll<HTMLElement>(":scope > [data-kniff-loop-copy]")
      if (!copies.length || scroller.hasAttribute("data-kniff-loop")) return false
      clearStartup?.()
      clearStartup = undefined
      const previousSnap =
        scroller.style.scrollSnapType === "none" ? "" : scroller.style.scrollSnapType
      const previousBehavior =
        scroller.style.scrollBehavior === "auto" ? "" : scroller.style.scrollBehavior
      const previousTransform = scroller.style.transform

      scroller.style.scrollSnapType = "none"
      scroller.style.scrollBehavior = "auto"
      scroller.setAttribute("data-kniff-loop", "")
      let restoreFrame = 0
      let jumping = false
      let pointerDown = false
      let touchDown = false
      let settleTimer = 0
      let wheelTimer = 0
      let wheelActive = false
      const needsScrollEndFallback = !Reflect.has(scroller, "onscrollend")
      const geometry = () => {
        const first = slideBoxes(originalCycle)[0]
        const nextWrapper = scroller.querySelector<HTMLElement>(
          ":scope > [data-kniff-loop-original] ~ [data-kniff-loop-copy]",
        )
        const nextCycle = nextWrapper ? slideBoxes(nextWrapper)[0] : null
        if (!first || !nextCycle) return null
        const firstBox = slideRect(scroller, first)
        const cycle = slideRect(scroller, nextCycle).left - firstBox.left
        if (cycle <= 0 || scroller.clientWidth === 0) return null
        const start = snapPosition(scroller, first)
        return { cycle, start }
      }
      const initial = geometry()
      if (!initial) {
        scroller.removeAttribute("data-kniff-loop")
        scroller.style.scrollSnapType = previousSnap
        scroller.style.scrollBehavior = previousBehavior
        return false
      }
      const jump = (position: number) => {
        jumping = true
        scroller.style.transform = "translateZ(0)"
        scroller.style.scrollSnapType = "none"
        scroller.style.scrollBehavior = "auto"
        const isSafari =
          navigator.vendor === "Apple Computer, Inc." && /Safari/.test(navigator.userAgent)
        if (isSafari && Math.abs(scroller.scrollLeft - position) > 1) {
          // Commit overflow changes to reset Safari's stale scroll layer.
          const overflowX = scroller.style.getPropertyValue("overflow-x")
          const priority = scroller.style.getPropertyPriority("overflow-x")
          scroller.style.setProperty("overflow-x", "hidden", "important")
          void scroller.offsetWidth
          scroller.scrollLeft = position
          void scroller.offsetWidth
          scroller.style.setProperty("overflow-x", overflowX, priority)
          void scroller.offsetWidth
        } else if (Math.abs(scroller.scrollLeft - position) > 0.5) {
          scroller.scrollLeft = position
        }

        scroller.dispatchEvent(new Event("kniff-loop-reposition"))
        cancelAnimationFrame(restoreFrame)
        restoreFrame = requestAnimationFrame(() => {
          scroller.style.scrollSnapType = previousSnap
          scroller.style.scrollBehavior = previousBehavior
          // Reassert the destination after restoring snapping: WebKit can restore its old snap target.
          scroller.scrollTo({ left: position, behavior: "instant" })

          restoreFrame = requestAnimationFrame(() => {
            jumping = false
            scroller.setAttribute("data-kniff-loop-ready", "")
          })
        })
      }
      const normalize = () => {
        if (
          jumping ||
          wheelActive ||
          getPendingOverflowDestination(scroller) !== undefined ||
          pointerDown ||
          touchDown ||
          scroller.hasAttribute("data-kniff-auto-move") ||
          scroller.hasAttribute("data-kniff-lightbox-open")
        ) {
          return
        }
        const g = geometry()
        if (!g) {
          return
        }
        const offset = scroller.scrollLeft - g.start
        const cycles = Math.floor((offset + 0.5) / g.cycle)

        if (cycles !== 0) jump(scroller.scrollLeft - cycles * g.cycle)
      }
      // Older iOS Safari has no scrollend. Wait for momentum/snap scrolling
      // to stop, and never reset while a touch is still held.
      const scheduleSettle = () => {
        if (!needsScrollEndFallback) return
        window.clearTimeout(settleTimer)
        settleTimer = window.setTimeout(() => {
          if (!pointerDown && !touchDown) normalize()
        }, 180)
      }
      // Trackpad wheel bursts can outlive an individual scrollend event.
      // Leave the copies in place until both wheel input and scrolling are quiet.
      const wheelSettled = () => {
        window.clearTimeout(wheelTimer)
        wheelTimer = window.setTimeout(() => {
          wheelActive = false
          normalize()
        }, 180)
      }
      const wheel = (event: WheelEvent) => {
        if (!event.deltaX || event.ctrlKey) return
        wheelActive = true
        wheelSettled()
      }
      const wheelScroll = () => { if (wheelActive) wheelSettled() }
      const touchStart = () => {
        touchDown = true
        window.clearTimeout(settleTimer)
      }
      const touchEnd = (event: TouchEvent) => {
        touchDown = event.touches.length > 0
        scheduleSettle()
      }
      const press = () => {
        pointerDown = true
      }
      const release = () => {
        pointerDown = false
        scheduleSettle()
      }
      let navigationFrame = 0
      const navigationChanged = () => {
        cancelAnimationFrame(navigationFrame)
        if (getPendingOverflowDestination(scroller) === undefined) {
          navigationFrame = requestAnimationFrame(normalize)
        }
      }
      scroller.addEventListener("kniff-scroll-navigation", navigationChanged)
      scroller.addEventListener("scrollend", normalize)
      scroller.addEventListener("wheel", wheel, { passive: true })
      scroller.addEventListener("scroll", wheelScroll, { passive: true })
      if (needsScrollEndFallback) {
        scroller.addEventListener("scroll", scheduleSettle, { passive: true })
        scroller.addEventListener("touchstart", touchStart, { passive: true })
        window.addEventListener("touchend", touchEnd, { passive: true })
        window.addEventListener("touchcancel", touchEnd, { passive: true })
      }
      scroller.addEventListener("pointerdown", press, { passive: true })
      window.addEventListener("pointerup", release)
      window.addEventListener("pointercancel", release)

      jump(initial.start)
      dispose = () => {
        scroller.style.transform = previousTransform
        cancelAnimationFrame(restoreFrame)
        window.clearTimeout(settleTimer)
        window.clearTimeout(wheelTimer)
        scroller.removeEventListener("wheel", wheel)
        scroller.removeEventListener("scroll", wheelScroll)
        scroller.removeEventListener("scroll", scheduleSettle)
        scroller.removeEventListener("touchstart", touchStart)
        window.removeEventListener("touchend", touchEnd)
        window.removeEventListener("touchcancel", touchEnd)
        cancelAnimationFrame(navigationFrame)
        scroller.removeEventListener("kniff-scroll-navigation", navigationChanged)
        scroller.removeEventListener("scrollend", normalize)
        scroller.removeEventListener("pointerdown", press)
        window.removeEventListener("pointerup", release)
        window.removeEventListener("pointercancel", release)
        scroller.dispatchEvent(new CustomEvent("kniff-loop-render", { detail: false }))
        scroller.removeAttribute("data-kniff-loop-ready")
        scroller.removeAttribute("data-kniff-loop")
        scroller.style.scrollSnapType = previousSnap
        scroller.style.scrollBehavior = previousBehavior
      }

      return true
    }
    const attempt = (scroller: HTMLElement) => {
      if (cancelled || dispose) return
      if (install(scroller)) return
      if (++retry < 120) frame = requestAnimationFrame(() => attempt(scroller))
    }
    const watch = () => {
      const scroller = findViewport()
      if (!scroller?.hasAttribute("data-kniff-react-loop")) {
        if (++retry < 120) frame = requestAnimationFrame(watch)
        return
      }
      retry = 0
      stopWatching = whenCarouselNear(scroller, () => {
        if (!cancelled) frame = requestAnimationFrame(() => attempt(scroller))
      })
    }
    frame = requestAnimationFrame(watch)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      stopWatching?.()
      clearStartup?.()
      dispose?.()
    }
  }, [selector, align, loop, registeredViewport, waitForRegistered, styleRef])
}
