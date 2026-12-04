// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/hooks/useAutoMove.ts — follow AGENTS.md and verify both copies before publishing.
// @ts-ignore Framer cannot resolve local code-file imports.
import { installAutoMove } from "../carousel/autoMove.tsx"
// @ts-ignore Framer cannot resolve local code-file imports.
import { installAutoStep } from "../carousel/autoStep.tsx"
import { useEffect, type RefObject } from "react"
// @ts-ignore Framer cannot resolve local code-file imports.
import { whenCarouselNear } from "../carousel/snapGeometry.ts"

interface AutoMoveOptions {
  styleRef: RefObject<HTMLStyleElement>
  registeredViewport: HTMLElement | null
  viewportSelector: string
  loop: boolean
  align: "start" | "center" | "end"
  autoMove: "none" | "perSlide" | "scroll"
  autoMoveDelay: number
  autoMoveStartDelay: number
  autoMoveSpeed: number
  autoMoveDirection: "left" | "right"
  autoMoveStopOnInteraction: boolean
  autoMoveStopOnLastSlide: boolean
}

export function useAutoMove({
  styleRef,
  registeredViewport,
  viewportSelector,
  loop,
  align,
  autoMove,
  autoMoveDelay,
  autoMoveStartDelay,
  autoMoveSpeed,
  autoMoveDirection,
  autoMoveStopOnInteraction,
  autoMoveStopOnLastSlide,
}: AutoMoveOptions) {
  useEffect(() => {
    if (autoMove === "none" || !viewportSelector) return
    let frame = 0,
      attempts = 0
    let cancelled = false
    let dispose: (() => void) | undefined
    let loopReadyObserver: MutationObserver | undefined
    const waiting: (() => void)[] = []
    let selected = false
    const watch = () => {
      if (cancelled) return
      const doc = styleRef.current?.ownerDocument ?? document
      const viewports = registeredViewport
        ? [registeredViewport]
        : Array.from(doc.querySelectorAll<HTMLElement>(viewportSelector))
      if (!viewports.length) {
        if (++attempts < 120) frame = requestAnimationFrame(watch)
        return
      }
      for (const viewport of viewports) {
        if (selected) break
        waiting.push(whenCarouselNear(viewport, () => {
          if (selected || cancelled) return
          if (!registeredViewport && !viewport.clientWidth) return
          selected = true
          for (const stop of waiting) stop()
          install(viewport)
        }))
      }
    }
    const install = (viewport: HTMLElement) => {
      if (cancelled) return
      if (loop && !viewport.hasAttribute("data-kniff-loop-ready")) {
        loopReadyObserver = new MutationObserver(() => {
          if (!viewport.hasAttribute("data-kniff-loop-ready")) return
          loopReadyObserver?.disconnect()
          loopReadyObserver = undefined
          frame = requestAnimationFrame(() => install(viewport))
        })
        loopReadyObserver.observe(viewport, {
          attributes: true,
          attributeFilter: ["data-kniff-loop-ready"],
        })
        return
      }
      dispose =
        autoMove === "scroll"
          ? installAutoMove(viewport, {
              startDelay: autoMoveStartDelay,
              stopOnInteraction: autoMoveStopOnInteraction,
              stopOnLastSlide: autoMoveStopOnLastSlide,
              speed: autoMoveSpeed,
              direction: autoMoveDirection,
            })
          : installAutoStep(viewport, {
              delay: autoMoveDelay,
              direction: autoMoveDirection,
              stopOnInteraction: autoMoveStopOnInteraction,
              stopOnLastSlide: autoMoveStopOnLastSlide,
            })
    }
    frame = requestAnimationFrame(watch)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      for (const stop of waiting) stop()
      loopReadyObserver?.disconnect()
      dispose?.()
    }
  }, [
    registeredViewport,
    autoMove,
    autoMoveDelay,
    autoMoveStartDelay,
    autoMoveSpeed,
    autoMoveDirection,
    autoMoveStopOnInteraction,
    autoMoveStopOnLastSlide,
    viewportSelector,
    loop,
    align,
  ])
}
