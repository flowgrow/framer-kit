// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/carousel/buttonOverrides.tsx — follow AGENTS.md and verify both copies before publishing.
import * as React from "react"
import { RenderTarget } from "framer"
// @ts-ignore Framer cannot resolve local code-file imports.
import { CarouselContext } from "./carouselContext.tsx"
// @ts-ignore Framer cannot resolve local code-file imports.
import { moveOverflowViewport } from "./snapNavigation.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { observeNavigation } from "../hooks/useOverflowNavigation.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { activateCarousel } from "./snapGeometry.ts"

function navigationOverride<P extends object>(
  Component: React.ComponentType<P>,
  direction: -1 | 1,
): React.ComponentType<P> {
  const Override = React.forwardRef<unknown, P>((props, forwardedRef) => {
    const viewport = (React.useContext(CarouselContext) as any)?.viewport
    const buttonRef = React.useRef<HTMLElement | null>(null)
    const forwardedRefCurrent = React.useRef(forwardedRef)
    forwardedRefCurrent.current = forwardedRef
    const rebindRef = React.useRef<(() => void) | null>(null)
    const [available, setAvailable] = React.useState<number | null>(null)
    const ref = React.useCallback((node: unknown) => {
      const next = node instanceof HTMLElement ? node : null
      const changed = buttonRef.current !== next
      buttonRef.current = next
      const fwd = forwardedRefCurrent.current
      if (typeof fwd === "function") fwd(node)
      else if (fwd) fwd.current = node
      if (changed) rebindRef.current?.()
    }, [])
    const disabled = !viewport || (available !== null && !(available & (direction === 1 ? 2 : 1)))
    React.useEffect(() => {
      React.startTransition(() => setAvailable((prev) => (prev === null ? prev : null)))
      if (viewport) {
        return observeNavigation(viewport, (next) => {
          React.startTransition(() => setAvailable((prev) => (prev === next ? prev : next)))
        })
      }
    }, [viewport])
    React.useEffect(() => {
      let cleanup: (() => void) | undefined
      const bind = () => {
        cleanup?.()
        cleanup = undefined
        const button = buttonRef.current
        if (!button || !viewport) return
        const initialize = () => activateCarousel(viewport)
        const captureClick = (event: MouseEvent) => {
          initialize()
          if (!disabled) return
          event.preventDefault()
          event.stopImmediatePropagation()
        }
        const activate = (event: MouseEvent) => {
          if (!disabled && !event.defaultPrevented) moveOverflowViewport(viewport, direction)
        }
        const keyDown = (event: KeyboardEvent) => {
          if (
            disabled ||
            event.defaultPrevented ||
            event.target !== button ||
            button.matches("button,input,a[href]")
          )
            return
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            if (!event.repeat) button.click()
          }
        }
        button.addEventListener("pointerdown", initialize, true)
        button.addEventListener("focusin", initialize, true)
        button.addEventListener("click", captureClick, true)
        if (!disabled) {
          button.addEventListener("click", activate)
          button.addEventListener("keydown", keyDown)
        }
        cleanup = () => {
          button.removeEventListener("pointerdown", initialize, true)
          button.removeEventListener("focusin", initialize, true)
          button.removeEventListener("click", captureClick, true)
          button.removeEventListener("click", activate)
          button.removeEventListener("keydown", keyDown)
        }
      }
      rebindRef.current = bind
      bind()
      return () => {
        rebindRef.current = null
        cleanup?.()
      }
    }, [viewport, disabled])
    if (RenderTarget.current() === RenderTarget.canvas)
      return React.createElement(Component, { ...props, ref: forwardedRef } as P)
    const original = props as React.HTMLAttributes<HTMLElement>
    return React.createElement(Component, {
      ...props,
      ref,
      ...(disabled ? { variant: "Disabled" } : {}),
      role: original.role ?? "button",
      tabIndex: disabled ? -1 : original.tabIndex ?? 0,
      "aria-label": original["aria-label"] ?? (direction === 1 ? "Next slide" : "Previous slide"),
      "aria-disabled": disabled,
    } as P)
  })
  return Override as unknown as React.ComponentType<P>
}
function withKniffCarouselPreviousButton<P extends object>(
  Component: React.ComponentType<P>,
  _internal?: undefined,
): React.ComponentType<P> {
  return navigationOverride(Component, -1)
}
function withKniffCarouselNextButton<P extends object>(
  Component: React.ComponentType<P>,
  _internal?: undefined,
): React.ComponentType<P> {
  return navigationOverride(Component, 1)
}

function withKniffCarouselHideNavigation(Component: React.ComponentType<any>): React.ComponentType<any> {
  return React.forwardRef<HTMLElement, any>((props, ref) => {
    const scope = React.useContext(CarouselContext) as unknown as { viewport: HTMLElement | null } | null
    const viewport = scope?.viewport
    const [available, setAvailable] = React.useState(0)
    React.useEffect(() => {
      React.startTransition(() => setAvailable((prev) => (prev === 0 ? prev : 0)))
      if (viewport) {
        return observeNavigation(viewport, (next) => {
          React.startTransition(() => setAvailable((prev) => (prev === next ? prev : next)))
        })
      }
    }, [viewport])
    if (RenderTarget.current() === RenderTarget.canvas) return <Component {...props} ref={ref} />
    return <Component {...props} ref={ref}
      style={{ ...props.style, ...(!viewport || available === 0 ? { display: "none" } : {}) }} />
  })
}

function withKniffCarouselPlayButton(Component: React.ComponentType<any>): React.ComponentType<any> {
  return React.forwardRef<HTMLElement, any>((props, forwardedRef) => {
    const viewport = (React.useContext(CarouselContext) as any)?.viewport as HTMLElement | undefined
    const buttonRef = React.useRef<HTMLElement | null>(null)
    const forwardedRefCurrent = React.useRef(forwardedRef)
    forwardedRefCurrent.current = forwardedRef
    const rebindRef = React.useRef<(() => void) | null>(null)
    const [variant, setVariant] = React.useState("Stopped")
    const ref = React.useCallback((node: HTMLElement | null) => {
      const changed = buttonRef.current !== node
      buttonRef.current = node
      const fwd = forwardedRefCurrent.current
      if (typeof fwd === "function") fwd(node)
      else if (fwd) fwd.current = node
      if (changed) rebindRef.current?.()
    }, [])
    React.useEffect(() => {
      let cleanup: (() => void) | undefined
      const bind = () => {
        cleanup?.()
        cleanup = undefined
        const button = buttonRef.current
        if (!viewport || !button) return
        const update = () => {
          const state = viewport.dataset.kniffAutoMove
          const next =
            state === "running" || state === "waiting"
              ? "Playing"
              : state === "held" || state === "settling"
                ? "Paused"
                : "Stopped"
          React.startTransition(() => setVariant((prev) => (prev === next ? prev : next)))
        }
        update()
        const observer = new MutationObserver(update)
        observer.observe(viewport, { attributes: true, attributeFilter: ["data-kniff-auto-move"] })
        const initialize = () => activateCarousel(viewport)
        const toggle = () => {
          initialize()
          viewport.dispatchEvent(new Event("kniff-toggle-playback"))
        }
        const keyDown = (event: KeyboardEvent) => {
          if (button.matches("button,input,a[href]") || event.target !== button || event.defaultPrevented) return
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            if (!event.repeat) button.click()
          }
        }
        button.addEventListener("pointerdown", initialize, true)
        button.addEventListener("focusin", initialize, true)
        button.addEventListener("click", toggle)
        button.addEventListener("keydown", keyDown)
        cleanup = () => {
          observer.disconnect()
          button.removeEventListener("pointerdown", initialize, true)
          button.removeEventListener("focusin", initialize, true)
          button.removeEventListener("click", toggle)
          button.removeEventListener("keydown", keyDown)
        }
      }
      rebindRef.current = bind
      bind()
      return () => {
        rebindRef.current = null
        cleanup?.()
      }
    }, [viewport])
    if (RenderTarget.current() === RenderTarget.canvas) return <Component {...props} ref={forwardedRef} />
    return <Component {...props} ref={ref} variant={viewport ? variant : "Stopped"}
      role={props.role ?? "button"} tabIndex={props.tabIndex ?? 0}
      aria-label={props["aria-label"] ?? "Auto Move"} aria-pressed={Boolean(viewport && variant === "Playing")} />
  })
}

function withKniffCarouselProgress(Component: React.ComponentType<any>): React.ComponentType<any> {
  return React.forwardRef<HTMLElement, any>((props, forwardedRef) => {
    const viewport = (React.useContext(CarouselContext) as any)?.viewport as HTMLElement | undefined
    const barRef = React.useRef<HTMLElement | null>(null)
    const forwardedRefCurrent = React.useRef(forwardedRef)
    forwardedRefCurrent.current = forwardedRef
    const rebindRef = React.useRef<(() => void) | null>(null)
    const ref = React.useCallback((node: HTMLElement | null) => {
      const changed = barRef.current !== node
      barRef.current = node
      const fwd = forwardedRefCurrent.current
      if (typeof fwd === "function") fwd(node)
      else if (fwd) fwd.current = node
      if (changed) rebindRef.current?.()
    }, [])
    React.useEffect(() => {
      let cleanup: (() => void) | undefined
      const bind = () => {
        cleanup?.()
        cleanup = undefined
        const bar = barRef.current
        if (!viewport || !bar) return
        const authored = bar.style.width
        let frame = 0
        const sync = () => {
          cancelAnimationFrame(frame)
          const clock = viewport.dataset.kniffStepClock
          if (!clock) { bar.style.width = authored; return }
          const [duration, remaining, deadline, currentSlide, direction, outgoing, leaving] = JSON.parse(clock) as
            [number, number, number, number, "left" | "right", number | null, boolean]
          const dot = bar.closest<HTMLElement>("[data-kniff-dot-index]")
          if (dot && currentSlide !== undefined) {
            const index = Number(dot.dataset.kniffDotIndex)
            if (leaving && index === currentSlide) {
              bar.style.width = "100%"
              return
            }
            if (index !== currentSlide) {
              const past = direction === "left" ? index < currentSlide : index > currentSlide
              bar.style.width = past || index === outgoing ? "100%" : "0%"
              return
            }
          }
          const draw = () => {
            const left = deadline ? deadline - performance.now() : remaining
            bar.style.width = Math.max(0, Math.min(100, 100 * (1 - left / duration))) + "%"
            if (deadline && left > 0) frame = requestAnimationFrame(draw)
          }
          draw()
        }
        sync()
        viewport.addEventListener("kniff-step-clock", sync)
        cleanup = () => {
          cancelAnimationFrame(frame)
          viewport.removeEventListener("kniff-step-clock", sync)
          bar.style.width = authored
        }
      }
      rebindRef.current = bind
      bind()
      return () => {
        rebindRef.current = null
        cleanup?.()
      }
    }, [viewport])
    return <Component {...props} ref={ref} />
  })
}

export const carouselButtonOverrides = { withKniffCarouselPreviousButton, withKniffCarouselNextButton, withKniffCarouselHideNavigation, withKniffCarouselPlayButton, withKniffCarouselProgress }
