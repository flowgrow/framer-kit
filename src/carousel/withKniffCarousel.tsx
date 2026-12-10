// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/carousel/withKniffCarousel.tsx — follow AGENTS.md and verify both copies before publishing.
// @ts-ignore Framer cannot resolve local code-file imports.
import { CarouselContext } from "./carouselContext.tsx"
import { RenderTarget } from "framer"
import * as React from "react"
import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react"
// @ts-ignore Framer cannot resolve local code-file imports.
import { RamkaLoopScope } from "../lightbox/galleryOverride.tsx"
// @ts-ignore Framer cannot resolve local code-file imports.
import { inlineAuthoredVariables } from "./authoredStyles.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { useAuthoredStyles, useGroupedAuthoredStyles } from "../hooks/useAuthoredStyles.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { slideBoxes, snapPosition, whenCarouselNear } from "./snapGeometry.ts"

interface LayerProps {
  children?: ReactNode
  className?: string
  style?: React.CSSProperties
}

function isSsrVariantElement(element: ReactElement<Record<string, unknown>>): boolean {
  return (
    typeof element.props.className === "string" && /\bssr-variant\b/.test(element.props.className)
  )
}

function isSlideTargetElement(element: ReactElement<Record<string, unknown>>): boolean {
  if (isSsrVariantElement(element)) return false
  const p = element.props
  return (
    typeof element.type === "string" || typeof p.className === "string" || "data-framer-name" in p
  )
}

function isIgnoredSlideElement(node: ReactNode, depth = 0): boolean {
  if (!isValidElement(node) || depth > 4) return false
  const el = node as ReactElement<Record<string, unknown>>
  const p = el.props
  if (
    "data-kniff-ignore-slide" in p ||
    "data-kniff-carousel-settings" in p ||
    "data-kniff-ramka-settings" in p ||
    "data-kniff-preview-settings" in p
  ) {
    return true
  }
  if (p.children !== undefined) {
    for (const child of Children.toArray(p.children as ReactNode)) {
      if (isIgnoredSlideElement(child, depth + 1)) return true
    }
  }
  return false
}

function collectSlideClassNames(
  node: ReactNode,
  found: Set<string>,
  styleOut?: { style?: React.CSSProperties },
  depth = 0,
): void {
  if (!isValidElement(node) || depth > 4) return
  const el = node as ReactElement<Record<string, unknown>>
  const p = el.props
  if (typeof p.className === "string") {
    for (const token of p.className.split(/\s+/)) {
      if (token && token !== "ssr-variant") found.add(token)
    }
  }
  if (p.overrides && typeof p.overrides === "object") {
    for (const override of Object.values(p.overrides as Record<string, unknown>)) {
      if (
        override &&
        typeof override === "object" &&
        typeof (override as any).className === "string"
      ) {
        for (const token of (override as any).className.split(/\s+/)) {
          if (token && token !== "ssr-variant") found.add(token)
        }
      }
    }
  }
  if (
    styleOut &&
    !styleOut.style &&
    p.style &&
    typeof p.style === "object" &&
    !isSsrVariantElement(el)
  ) {
    styleOut.style = p.style as React.CSSProperties
  }
  if (isSlideTargetElement(el)) return
  if (p.children !== undefined) {
    for (const child of Children.toArray(p.children as ReactNode)) {
      collectSlideClassNames(child, found, styleOut, depth + 1)
    }
  }
}

function applyLazyLoading(node: ReactNode, depth = 0): ReactNode {
  if (!isValidElement(node) || depth > 5) return node
  const el = node as ReactElement<Record<string, unknown>>
  const p = el.props
  let nextProps: Record<string, unknown> | null = null
  if (el.type === "img" && p.loading !== "lazy") {
    nextProps = { loading: "lazy" }
  } else if (
    p.background &&
    typeof p.background === "object" &&
    "src" in (p.background as Record<string, unknown>) &&
    (p.background as Record<string, unknown>).loading !== "lazy"
  ) {
    nextProps = {
      background: {
        ...(p.background as Record<string, unknown>),
        loading: "lazy",
        fetchPriority: undefined,
      },
    }
  }
  if (p.overrides && typeof p.overrides === "object") {
    let overridesChanged = false
    const nextOverrides: Record<string, unknown> = {}
    for (const [k, ov] of Object.entries(p.overrides as Record<string, unknown>)) {
      const ovObj = ov && typeof ov === "object" ? (ov as Record<string, unknown>) : null
      const ovBg =
        ovObj?.background && typeof ovObj.background === "object"
          ? (ovObj.background as Record<string, unknown>)
          : null
      if (ovObj && ovBg && "src" in ovBg && ovBg.loading !== "lazy") {
        overridesChanged = true
        nextOverrides[k] = {
          ...ovObj,
          background: {
            ...ovBg,
            loading: "lazy",
            fetchPriority: undefined,
          },
        }
      } else {
        nextOverrides[k] = ov
      }
    }
    if (overridesChanged) {
      nextProps = { ...(nextProps ?? {}), overrides: nextOverrides }
    }
  }
  const children = p.children as ReactNode
  if (isValidElement(children)) {
    const updated = applyLazyLoading(children, depth + 1)
    if (updated !== children) {
      return cloneElement(el, nextProps ?? undefined, updated)
    }
  } else if (Array.isArray(children)) {
    let childrenChanged = false
    const mapped = children.map((child) => {
      const updated = applyLazyLoading(child, depth + 1)
      if (updated !== child) childrenChanged = true
      return updated
    })
    if (childrenChanged) {
      return cloneElement(el, nextProps ?? undefined, ...mapped)
    }
  }
  return nextProps ? cloneElement(el, nextProps) : el
}

function markEdgeElement(node: ReactNode, attrs: Record<string, string>, depth = 0): ReactNode {
  if (!isValidElement(node) || depth > 4) return node
  const el = node as ReactElement<Record<string, unknown>>
  if (isSlideTargetElement(el)) return cloneElement(el, attrs)
  const inner = el.props.children as ReactNode
  if (inner === undefined) return el
  if (isValidElement(inner)) {
    return cloneElement(el, undefined, markEdgeElement(inner, attrs, depth + 1))
  }
  return el
}

const useIsomorphicLayoutEffect = typeof document !== "undefined" ? useLayoutEffect : useEffect

/** Apply to the actual overflow viewport. React owns every repeated slide. */
function withKniffCarousel<P extends object>(Component: ComponentType<P>): ComponentType<P> {
  const Runtime = forwardRef<unknown, P>((props, forwardedRef) => {
    const layer = props as P & LayerProps
    const children = Children.toArray(layer.children)
    const firstClassSet = new Set<string>()
    const edgeClassSet = new Set<string>()
    const slideClasses: string[][] = []
    const slideInlineStyles: (React.CSSProperties | undefined)[] = []
    const allSlideClassSet = new Set<string>()
    for (const child of children) {
      if (!isValidElement(child) || isIgnoredSlideElement(child)) continue
      const tokens = new Set<string>()
      const styleBox: { style?: React.CSSProperties } = {}
      collectSlideClassNames(child, tokens, styleBox)
      for (const token of tokens) allSlideClassSet.add(token)
      slideClasses.push([...tokens])
      slideInlineStyles.push(styleBox.style)
    }
    let firstValidIndex = -1
    let lastValidIndex = -1
    for (let i = 0; i < children.length; i++) {
      const child = children[i]
      if (!isValidElement(child) || isIgnoredSlideElement(child)) continue
      if (firstValidIndex < 0) firstValidIndex = i
      lastValidIndex = i
    }
    if (firstValidIndex >= 0) {
      collectSlideClassNames(children[firstValidIndex], firstClassSet)
      for (const token of firstClassSet) edgeClassSet.add(token)
      if (lastValidIndex > firstValidIndex)
        collectSlideClassNames(children[lastValidIndex], edgeClassSet)
    }
    const edgeClasses = [...edgeClassSet].join(" ")
    const firstClasses = [...firstClassSet].join(" ")
    const allSlideClasses = [...allSlideClassSet].join(" ")
    const authored = useAuthoredStyles(
      layer.className ?? "",
      edgeClasses,
      firstClasses,
      allSlideClasses,
    )
    const scope = React.useContext(CarouselContext) as any
    const localId = React.useId()
    const id = scope?.id ?? localId
    const viewportSelector = `[data-kniff-viewport="${id}"]`
    if (scope?.ssrMeta) {
      scope.ssrMeta.viewportClassName = layer.className ?? ""
      scope.ssrMeta.viewportInlineStyle = layer.style
      scope.ssrMeta.slideClasses = slideClasses
      scope.ssrMeta.slideInlineStyles = slideInlineStyles
    }
    const ownsGroups = Boolean(
      scope?.ssrMeta &&
      (scope.ssrMeta.owner === "viewport" ||
        (!scope.ssrMeta.owner && scope.ssrMeta.groupBy !== undefined)),
    )
    if (ownsGroups && scope?.ssrMeta) scope.ssrMeta.owner = "viewport"
    const grouped = useGroupedAuthoredStyles(
      viewportSelector,
      layer.className ?? "",
      ownsGroups ? slideClasses : [],
      ownsGroups ? (scope?.ssrMeta?.groupBy ?? 1) : 1,
      layer.style,
      ownsGroups ? slideInlineStyles : undefined,
    )
    const register = scope?.register
    const [viewport, setViewport] = useState<HTMLElement | null>(null)
    const viewportRef = React.useRef<HTMLElement | null>(null)
    const syncViewportRef = React.useRef<(() => void) | null>(null)
    const forwardedRefCurrent = React.useRef(forwardedRef)
    forwardedRefCurrent.current = forwardedRef
    const [loopCopies, setLoopCopies] = useState<number | null>(null)
    const updateViewportNode = useCallback((element: HTMLElement | null) => {
      if (viewportRef.current === element) return
      viewportRef.current = element
      syncViewportRef.current?.()
    }, [])
    const ref = useCallback(
      (node: unknown) => {
        const element = node instanceof HTMLElement ? node : null
        updateViewportNode(element)
        const fwd = forwardedRefCurrent.current
        if (typeof fwd === "function") fwd(node)
        else if (fwd) fwd.current = node
      },
      [updateViewportNode],
    )
    const probe = useCallback(
      (node: HTMLSpanElement | null) => {
        const element = node?.parentElement
        if (element) updateViewportNode(element)
      },
      [updateViewportNode],
    )
    useEffect(() => {
      let cleanup: (() => void) | undefined
      const sync = () => {
        cleanup?.()
        cleanup = undefined
        const el = viewportRef.current
        if (!el) {
          setViewport((prev) => (prev === null ? prev : null))
          return
        }
        const configure = (event: Event) => {
          const detail = (event as CustomEvent<boolean | number>).detail
          const next = typeof detail === "number" ? detail : detail ? 3 : 0
          setLoopCopies((prev) => (prev === next ? prev : next))
        }
        const marked = el.hasAttribute("data-kniff-react-loop")
        el.setAttribute("data-kniff-react-loop", "")
        el.addEventListener("kniff-loop-render", configure)
        let registered = false
        const stopWaiting = whenCarouselNear(el, () => {
          registered = true
          setViewport((prev) => (prev === el ? prev : el))
          register?.(el)
        })
        cleanup = () => {
          stopWaiting()
          el.removeEventListener("kniff-loop-render", configure)
          if (!marked) el.removeAttribute("data-kniff-react-loop")
          if (registered) {
            register?.((current: HTMLElement | null) => (current === el ? null : current))
          }
        }
      }
      syncViewportRef.current = sync
      sync()
      return () => {
        syncViewportRef.current = null
        cleanup?.()
      }
    }, [register])
    useIsomorphicLayoutEffect(() => {
      const el = viewportRef.current
      if (!el || el.hasAttribute("data-kniff-loop") || el.hasAttribute("data-kniff-has-loop-copies"))
        return
      // If Safari snapped scrollLeft while --kniff-slide-width was still 0px on an
      // SPA mount, reset scrollLeft to 0 synchronously once authored CSS lands.
      if (el.scrollLeft > 0) el.scrollLeft = 0
    }, [authored.css])
    useIsomorphicLayoutEffect(() => {
      const el = viewportRef.current
      if (!el || !loopCopies || loopCopies <= 0 || el.hasAttribute("data-kniff-loop")) return
      // Synchronously align scrollLeft to cycle 0 before the browser paints the
      // newly inserted leading loop copies (prevents a 1-frame snap flash in Safari).
      const original = el.querySelector<HTMLElement>(":scope > [data-kniff-loop-original]")
      const first = original ? slideBoxes(original)[0] : null
      if (!first) return
      el.style.scrollSnapType = "none"
      el.style.scrollBehavior = "auto"
      el.scrollLeft = snapPosition(el, first)
      el.dispatchEvent(new Event("kniff-loop-mounted"))
    }, [loopCopies])
    const styledProps = {
      ...props,
      ref,
      "data-kniff-carousel": "",
      "data-kniff-viewport": id,
      style: { ...layer.style, ...inlineAuthoredVariables(layer.style) },
    } as P
    const authoredStyle = (
      <style
        id={authored.id}
        data-kniff-authored-css=""
        dangerouslySetInnerHTML={{ __html: authored.css }}
      />
    )
    const boundarySelector = scope?.boundarySelector ?? "body"
    const contextValue = React.useMemo(
      () => ({
        id,
        boundarySelector,
        viewportSelector,
        viewport,
      }),
      [id, boundarySelector, viewportSelector, viewport],
    )
    const lazyConfig = scope?.lazyConfig ?? scope?.ssrMeta?.lazyConfig
    const forceLazyLoad = Boolean(lazyConfig?.forceLazyLoad)
    const eagerSlides = lazyConfig?.eagerSlides ?? 0
    const keepLastEager = Boolean(
      forceLazyLoad &&
      eagerSlides > 0 &&
      lazyConfig?.loop !== false &&
      lazyConfig?.align !== "start",
    )
    const validSlideOrder = new Map<number, number>()
    let validCount = 0
    for (let i = 0; i < children.length; i++) {
      const child = children[i]
      if (!isValidElement(child) || isIgnoredSlideElement(child)) continue
      validSlideOrder.set(i, validCount++)
    }
    const hasEdgeMarks = firstValidIndex >= 0 && lastValidIndex > firstValidIndex
    const cycles =
      children.length < 2 || loopCopies === 0
        ? [0]
        : loopCopies && loopCopies > 0
          ? Array.from({ length: loopCopies * 2 + 1 }, (_, i) => i - loopCopies)
          : [-1, 0]
    return (
      <CarouselContext.Provider value={contextValue}>
        {React.createElement(
          Component,
          {
            ...styledProps,
            "data-kniff-react-loop": "",
            ...(hasEdgeMarks ? { "data-kniff-edge-marked": "" } : {}),
            ...(loopCopies && loopCopies > 0 ? { "data-kniff-has-loop-copies": "" } : {}),
          } as P,
          cycles.map((cycle) => {
            const slides = children.map((child, index) => {
              if (!isValidElement(child)) return child
              let next = cloneElement(child as ReactElement<Record<string, unknown>>, {
                key: `${cycle}:${child.key ?? index}`,
                ...(cycle ? { ref: null, id: undefined, tabIndex: -1 } : {}),
              })
              const slideOrd = validSlideOrder.get(index)
              const isPeekingLast =
                keepLastEager && slideOrd !== undefined && slideOrd === validCount - 1
              const shouldLazy =
                cycle !== 0
                  ? !(cycle === -1 && loopCopies === null && isPeekingLast)
                  : forceLazyLoad &&
                    slideOrd !== undefined &&
                    slideOrd >= eagerSlides &&
                    !isPeekingLast
              if (shouldLazy) {
                next = applyLazyLoading(next) as ReactElement<Record<string, unknown>>
              }
              if (cycle === 0 && isIgnoredSlideElement(child)) {
                next = markEdgeElement(next, { "data-kniff-ignore-slide": "" }) as ReactElement<
                  Record<string, unknown>
                >
              } else if (cycle === 0 && firstValidIndex >= 0 && lastValidIndex > firstValidIndex) {
                const edgeAttrs: Record<string, string> = {}
                if (index === firstValidIndex) edgeAttrs["data-kniff-first-slide"] = ""
                if (index === lastValidIndex) edgeAttrs["data-kniff-last-slide"] = ""
                if (
                  edgeAttrs["data-kniff-first-slide"] !== undefined ||
                  edgeAttrs["data-kniff-last-slide"] !== undefined
                ) {
                  next = markEdgeElement(next, edgeAttrs) as ReactElement<Record<string, unknown>>
                }
              }
              return next
            })
            return cycle === 0 ? (
              <span
                key={cycle}
                ref={probe}
                data-kniff-loop-original=""
                style={{ display: "contents" }}
              >
                {slides}
              </span>
            ) : loopCopies === null ? (
              <RamkaLoopScope
                key={cycle}
                data-kniff-ssr-loop-copy=""
                aria-hidden="true"
                style={{ display: "none" }}
              >
                {slides}
              </RamkaLoopScope>
            ) : (
              <RamkaLoopScope
                key={cycle}
                data-kniff-loop-copy=""
                aria-hidden="true"
                style={{ display: "contents" }}
              >
                {slides}
              </RamkaLoopScope>
            )
          }),
        )}
        {authoredStyle}
        {grouped.css ? (
          <style
            id={grouped.id}
            data-kniff-ssr-groups=""
            dangerouslySetInnerHTML={{ __html: grouped.css }}
          />
        ) : null}
      </CarouselContext.Provider>
    )
  })
  const CanvasViewport = forwardRef<unknown, P>((props, ref) => {
    const element = React.useRef<HTMLElement | null>(null)
    const mergedRef = useCallback(
      (node: unknown) => {
        element.current = node instanceof HTMLElement ? node : null
        if (typeof ref === "function") ref(node)
        else if (ref) ref.current = node
      },
      [ref],
    )
    React.useLayoutEffect(() => {
      element.current?.dispatchEvent(new Event("kniff-canvas-slides", { bubbles: true }))
    })
    return React.createElement(Component, { ...props, ref: mergedRef } as P)
  })
  const Override = forwardRef<unknown, P>((props, ref) =>
    RenderTarget.current() === RenderTarget.canvas
      ? React.createElement(CanvasViewport, { ...(props as any), ref })
      : React.createElement(Runtime, { ...(props as any), ref }),
  )
  Override.displayName = `withKniffCarousel(${Component.displayName ?? Component.name ?? "Component"})`
  return Override as unknown as ComponentType<P>
}

export const carouselViewportOverride = { withKniffCarousel }
