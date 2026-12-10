// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/lightbox/triggerOverride.tsx — follow AGENTS.md and verify both copies before publishing.
// @ts-ignore Framer cannot resolve local code-file imports.
import { CarouselContext } from "../carousel/carouselContext.tsx"
// @ts-ignore Framer cannot resolve local code-file imports.
import { whenCarouselNear } from "../carousel/snapGeometry.ts"
// @ts-ignore Remote ESM module has no Framer TypeScript declarations.
import * as Lightbox from "https://cdn.jsdelivr.net/gh/flowgrow/ramka@1fc1f3f47fec00aff45e721f7627a20b1efdfccd/companion-dist/lightbox.mjs"
import * as React from "react"
import {
  forwardRef,
  type ComponentType,
  type RefAttributes,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react"

// @ts-ignore Framer cannot resolve local code-file imports.
import { RamkaGalleryContext } from "./context.ts"

interface FramerLayerProps {
  children?: React.ReactNode
}

function assignRef(ref: React.ForwardedRef<unknown>, value: unknown): void {
  if (typeof ref === "function") ref(value)
  else if (ref) ref.current = value
}

function renderComponent<P extends object>(
  Component: ComponentType<P>,
  props: P,
  ref: React.ForwardedRef<unknown>,
) {
  return React.createElement(Component, {
    ...props,
    style: { ...(props as { style?: React.CSSProperties }).style, cursor: "pointer" },
    ref,
  } as P & RefAttributes<unknown>)
}

function createTriggerOverride<P extends object>(
  Component: ComponentType<P>,
  _internal?: undefined,
): ComponentType<P> {
  const displayName = Component.displayName ?? Component.name ?? "Component"

  // Framer layers can retain the first callback ref across renders. Relay
  // the mounted node when Ramka supplies a new index-specific trigger ref.
  const TriggerLayer = forwardRef<unknown, P & {
    kitLayerRef: React.ForwardedRef<unknown>
  }>((props, ramkaRef) => {
    const { kitLayerRef, ...layerProps } = props
    const nodeRef = useRef<unknown>(null)
    const ramkaRefCurrent = useRef(ramkaRef)
    ramkaRefCurrent.current = ramkaRef
    const layerRefCurrent = useRef(kitLayerRef)
    layerRefCurrent.current = kitLayerRef
    const combinedRef = useCallback((node: unknown) => {
      nodeRef.current = node
      assignRef(layerRefCurrent.current, node)
      assignRef(ramkaRefCurrent.current, node)
    }, [])
    useLayoutEffect(() => {
      if (nodeRef.current != null) assignRef(ramkaRef, nodeRef.current)
      return () => assignRef(ramkaRef, null)
    }, [ramkaRef])
    return renderComponent(Component, layerProps as unknown as P, combinedRef)
  })

  const Override = forwardRef<unknown, P>((props, forwardedRef) => {
    const viewport = (useContext(CarouselContext) as any)?.viewport ?? null
    const gallery = useContext(RamkaGalleryContext) as any
    const claimTriggerIndex = gallery?.claimTriggerIndex
    const registerTrigger = gallery?.registerTrigger
    const refreshTrigger = gallery?.refreshTrigger
    const triggerId = useId()
    const elementRef = useRef<HTMLElement | null>(null)
    const forwardedRefCurrent = useRef(forwardedRef)
    forwardedRefCurrent.current = forwardedRef
    const syncRef = useRef<(() => void) | null>(null)
    const triggerStateRef = useRef<{
      imageRef: (node: HTMLImageElement | null) => void
      morphRef: (node: HTMLElement | null) => void
    } | null>(null)
    const layerProps = props as P & FramerLayerProps

    // Registration order survives remounts and can contain gaps. Ramka's
    // public slide indices are positions in the currently rendered items array.
    const registrationIndex = claimTriggerIndex?.(triggerId) ?? 0
    const position = gallery?.items.findIndex((entry: { id: string }) => entry.id === triggerId) ?? -1
    const item = gallery?.items[position]
    const index = position >= 0 ? position : -1 - registrationIndex

    const mergedRef = useCallback((node: unknown) => {
      const nextElement = node instanceof HTMLElement ? node : null
      const changed = elementRef.current !== nextElement
      elementRef.current = nextElement
      assignRef(forwardedRefCurrent.current, node)
      if (changed) syncRef.current?.()
    }, [])

    useEffect(() => {
      if (!registerTrigger || !refreshTrigger) return
      let cleanup: (() => void) | undefined
      const sync = () => {
        cleanup?.()
        cleanup = undefined
        const element = elementRef.current
        if (!element) return
        // Hidden SSR loop copies are never interactive; skip registration and observers.
        if (element.closest("[data-kniff-ssr-loop-copy]")) return

        let stopRegistration: (() => void) | undefined
        const attach = () => {
          const unregister = registerTrigger(triggerId, registrationIndex, element, viewport)
          const refresh = () => refreshTrigger(triggerId, registrationIndex, element, viewport)
          const observer = typeof MutationObserver !== "undefined" ? new MutationObserver(refresh) : null
          observer?.observe(element, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
            attributeFilter: [
              "src",
              "srcset",
              "sizes",
              "alt",
              "style",
              "class",
              "data-kniff-lightbox-caption",
            ],
          })
          element.addEventListener("load", refresh, true)
          element.addEventListener("kniff-lightbox-content-change", refresh)
          stopRegistration = () => {
            observer?.disconnect()
            element.removeEventListener("load", refresh, true)
            element.removeEventListener("kniff-lightbox-content-change", refresh)
            unregister?.()
          }
        }

        const carouselTarget = viewport ?? element.closest<HTMLElement>("[data-kniff-viewport]")
        if (carouselTarget) {
          const stopWaiting = whenCarouselNear(carouselTarget, attach)
          cleanup = () => {
            stopWaiting()
            stopRegistration?.()
          }
        } else {
          attach()
          cleanup = () => {
            stopRegistration?.()
          }
        }
      }
      syncRef.current = sync
      sync()
      return () => {
        syncRef.current = null
        cleanup?.()
      }
    }, [registrationIndex, registerTrigger, refreshTrigger, triggerId, viewport])

    useLayoutEffect(() => {
      const triggerState = triggerStateRef.current
      if (!triggerState) return
      triggerState.imageRef(item?.slots?.content ? null : (item?.imageElement ?? null))
      triggerState.morphRef(item?.slots?.content ? null : (item?.morphElement ?? elementRef.current))

      return () => {
        triggerState.imageRef(null)
        triggerState.morphRef(null)
      }
    }, [item, index])

    if (!gallery) {
      return renderComponent(Component, props as unknown as P, forwardedRef)
    }

    return (
      <Lightbox.Trigger
        id={`kniff-ramka-trigger-${triggerId.replace(/:/g, "")}`}
        index={index}
        data-kniff-lightbox-trigger=""
        onClickCapture={(event: React.MouseEvent<HTMLElement>) => {
          if (position < 0) {
            event.preventDefault()
            event.stopPropagation()
            return
          }
          gallery.prepareOpen(position, viewport?.contains(event.currentTarget) ? viewport : null)
        }}
        role="button"
        tabIndex={gallery.isLoopCopy ? -1 : 0}
        onKeyDown={(event: React.KeyboardEvent<HTMLElement>) => {
          if (event.key !== "Enter" && event.key !== " ") return
          event.preventDefault()
          event.currentTarget.click()
        }}
        render={React.createElement(TriggerLayer, { ...props, kitLayerRef: mergedRef } as React.ComponentProps<typeof TriggerLayer>)}
      >
        {(state: {
          imageRef: (node: HTMLImageElement | null) => void
          morphRef: (node: HTMLElement | null) => void
        }) => {
          triggerStateRef.current = state
          return layerProps.children
        }}
      </Lightbox.Trigger>
    )
  })

  Override.displayName = `withKniffLightboxTrigger(${displayName})`

  return Override as unknown as ComponentType<P>
}

export const lightboxTriggerOverrides = { createTriggerOverride }
