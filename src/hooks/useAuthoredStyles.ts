// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/hooks/useAuthoredStyles.ts — follow AGENTS.md and verify both copies before publishing.
import { startTransition, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
// @ts-ignore Framer cannot resolve local code-file imports.
import { authoredGroupCSS, authoredVariableCSS, readAuthoredCSS } from "../carousel/authoredStyles.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import type { SlideBy } from "./useSlideGroups.ts"

const useIsomorphicLayoutEffect = typeof document !== "undefined" ? useLayoutEffect : useEffect

export function useAuthoredStyles(
  className: string,
  slideClassNames = "",
  firstSlideClassNames = "",
  allSlideClassNames?: string,
) {
  const id = `kniff-authored-${useId()}`
  const key = `${className}|${slideClassNames}|${firstSlideClassNames}|${allSlideClassNames ?? ""}`
  const hydratedKeyRef = useRef<string | null>(null)
  const [css, setCSS] = useState(() => {
    if (!className) return ""
    // Reuse the exact SSR snapshot: the client collector is empty, and Framer's
    // optimizer may have rewritten the source stylesheet since server rendering.
    const snapshot = typeof document !== "undefined" ? document.getElementById(id) : null
    if (snapshot?.textContent != null) {
      hydratedKeyRef.current = key
      return snapshot.textContent
    }
    return authoredVariableCSS(
      readAuthoredCSS(),
      className,
      slideClassNames,
      firstSlideClassNames,
      allSlideClassNames,
    )
  })
  useIsomorphicLayoutEffect(() => {
    // Skip redundant recomputation on initial hydration when SSR already emitted
    // the exact stylesheet for these classes.
    if (hydratedKeyRef.current === key) {
      hydratedKeyRef.current = null
      return
    }
    hydratedKeyRef.current = null
    if (!className) return
    // On SPA navigations, Framer inserts the new route's <style> before layout
    // effects; computing authored vars before paint prevents a 1-frame snap shift.
    const next = authoredVariableCSS(
      readAuthoredCSS(),
      className,
      slideClassNames,
      firstSlideClassNames,
      allSlideClassNames,
    )
    if (next) setCSS((prev) => (prev === next ? prev : next))
  }, [key, className, slideClassNames, firstSlideClassNames, allSlideClassNames])
  return { id, css }
}

export function useGroupedAuthoredStyles(
  viewportSelector: string,
  viewportClassName: string,
  slideClasses: string[][],
  by: SlideBy,
  viewportInlineStyle?: CSSProperties,
  slideInlineStyles?: (CSSProperties | undefined)[],
) {
  const id = `kniff-groups-${useId()}`
  const slideKey = slideClasses.map((tokens) => tokens.join(" ")).join("|")
  const key = `${viewportSelector}|${viewportClassName}|${slideKey}|${by}`
  const hydratedKeyRef = useRef<string | null>(null)
  const active = by !== 1 && Boolean(viewportClassName) && slideClasses.length > 0
  const [css, setCSS] = useState(() => {
    if (!active) return ""
    const snapshot = typeof document !== "undefined" ? document.getElementById(id) : null
    if (snapshot?.textContent != null) {
      hydratedKeyRef.current = key
      return snapshot.textContent
    }
    return authoredGroupCSS(readAuthoredCSS(), {
      viewportSelector,
      viewportClassName,
      viewportInlineStyle,
      slideClasses,
      slideInlineStyles,
      by,
    })
  })
  useEffect(() => {
    if (hydratedKeyRef.current === key) {
      hydratedKeyRef.current = null
      return
    }
    hydratedKeyRef.current = null
    if (!active) {
      startTransition(() => setCSS((prev) => (prev === "" ? prev : "")))
      return
    }
    const next = authoredGroupCSS(readAuthoredCSS(), {
      viewportSelector,
      viewportClassName,
      viewportInlineStyle,
      slideClasses,
      slideInlineStyles,
      by,
    })
    if (next || by === 1) startTransition(() => setCSS((prev) => (prev === next ? prev : next)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key, viewportSelector, viewportClassName, slideKey, by])
  return { id, css }
}
