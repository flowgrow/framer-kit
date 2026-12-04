// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/hooks/useAuthoredStyles.ts — follow AGENTS.md and verify both copies before publishing.
import { useEffect, useId, useState, type CSSProperties } from "react"
// @ts-ignore Framer cannot resolve local code-file imports.
import { authoredGroupCSS, authoredVariableCSS, readAuthoredCSS } from "../carousel/authoredStyles.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import type { SlideBy } from "./useSlideGroups.ts"

export function useAuthoredStyles(
  className: string,
  slideClassNames = "",
  firstSlideClassNames = "",
) {
  const id = `kniff-authored-${useId()}`
  const [css, setCSS] = useState(() => {
    // Reuse the exact SSR snapshot: the client collector is empty, and Framer's
    // optimizer may have rewritten the source stylesheet since server rendering.
    const snapshot = typeof document !== "undefined" ? document.getElementById(id) : null
    return (
      snapshot?.textContent ??
      authoredVariableCSS(readAuthoredCSS(), className, slideClassNames, firstSlideClassNames)
    )
  })
  useEffect(() => {
    // Preview/editor styles are inserted before passive effects. Also refresh
    // when a variant changes the received class. No resize/mutation observer.
    const next = authoredVariableCSS(
      readAuthoredCSS(),
      className,
      slideClassNames,
      firstSlideClassNames,
    )
    if (next) setCSS(next)
  }, [className, slideClassNames, firstSlideClassNames])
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
  const [css, setCSS] = useState(() => {
    const snapshot = typeof document !== "undefined" ? document.getElementById(id) : null
    return (
      snapshot?.textContent ??
      authoredGroupCSS(readAuthoredCSS(), {
        viewportSelector,
        viewportClassName,
        viewportInlineStyle,
        slideClasses,
        slideInlineStyles,
        by,
      })
    )
  })
  useEffect(() => {
    const next = authoredGroupCSS(readAuthoredCSS(), {
      viewportSelector,
      viewportClassName,
      viewportInlineStyle,
      slideClasses,
      slideInlineStyles,
      by,
    })
    if (next || by === 1) setCSS(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewportSelector, viewportClassName, slideKey, by])
  return { id, css }
}
