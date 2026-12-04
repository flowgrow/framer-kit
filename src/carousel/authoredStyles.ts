// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/carousel/authoredStyles.ts — follow AGENTS.md and verify both copies before publishing.
import * as Framer from "framer"
import type { CSSProperties } from "react"
// @ts-ignore Framer cannot resolve local code-file imports.
import { groupSlideRanges, type SlideBy } from "../hooks/useSlideGroups.ts"

// Framer's private collector is populated during SSR only. Never measure layout.
export function readAuthoredCSS(): string {
  if (typeof document === "undefined") {
    const collector = (Framer as unknown as { cssCollector?: { getStyles(): Iterable<string> } })
      .cssCollector
    return collector ? [...collector.getStyles()].join("\n") : ""
  }
  return [
    ...document.querySelectorAll<HTMLStyleElement>(
      "style[data-framer-css-ssr],style[data-framer-css-ssr-minified],style[data-framer-css]",
    ),
  ]
    .map((style) => {
      try {
        return (
          style.textContent ||
          [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText).join("\n")
        )
      } catch {
        return ""
      }
    })
    .join("\n")
}

// Split only outside strings, comments, brackets and functions. Framer emits flat
// selector rules inside conditional blocks; keep those conditions verbatim.
function split(input: string, separator: (character: string) => boolean): string[] {
  let depth = 0,
    quote = "",
    start = 0
  const parts: string[] = []
  for (let i = 0; i < input.length; i++) {
    const character = input[i]!
    if (character === "\\") {
      i++
      continue
    }
    if (quote) {
      if (character === quote) quote = ""
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      continue
    }
    if (character === "(" || character === "[") depth++
    if (character === ")" || character === "]") depth--
    if (!depth && separator(character)) {
      parts.push(input.slice(start, i).trim())
      start = i + 1
    }
  }
  parts.push(input.slice(start).trim())
  return parts.filter(Boolean)
}

const variable = (side: string) => `--kniff-authored-${side}`
function variables(property: string, raw: string): string {
  const important = /\s*!important\s*$/i.test(raw) ? " !important" : ""
  const value = raw.replace(/\s*!important\s*$/i, "").trim()
  const values = split(value, (character) => /\s/.test(character))
  const emit = (name: string, token: string) =>
    `${variable(name)}:${token === "0" ? "0px" : token}${important};`
  if (property === "padding" && values.length <= 4) {
    const [top = "0px", right = top, , left = right] = values
    return emit("padding-right", right) + emit("padding-left", left)
  }
  if (/^padding-(right|left)$/.test(property)) return emit(property, value)
  // Authored sizing is relative to the viewport's parent content box, not the
  // expanded scrollport. Settings establishes that parent's sizing container.
  if (property === "width" || property === "max-width") {
    const intrinsic =
      /^(none|auto|min-content|max-content|fit-content|stretch|inherit|initial|unset)$/.test(value)
    return emit(property, intrinsic ? "100cqw" : value.replace(/(-?[\d.]+)%/g, "$1cqw"))
  }
  return ""
}

// Framer's Fill sizing emits flex:1 0 0 and width:1px. The pixel is a
// flex-basis placeholder, not the authored content width.
function isFillWidth(width: unknown, flex: unknown, grow?: unknown): boolean {
  const token = String(width)
    .replace(/\s*!important\s*$/i, "")
    .trim()
  const flexToken = String(flex ?? "").trim()
  const growth = grow ?? (flexToken === "auto" ? 1 : parseFloat(flexToken))
  return (token === "1" || token === "1px") && Number(growth) > 0
}

export function inlineAuthoredVariables(style?: CSSProperties): CSSProperties {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(style ?? {})) {
    if (value == null) continue
    const property = key.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`)
    const raw =
      property === "width" && isFillWidth(value, style?.flex, style?.flexGrow)
        ? "100cqw"
        : typeof value === "number"
          ? `${value}px`
          : String(value)
    for (const declaration of variables(property, raw).split(";")) {
      const colon = declaration.indexOf(":")
      if (colon > 0) result[declaration.slice(0, colon)] = declaration.slice(colon + 1)
    }
  }
  return result as CSSProperties
}

const intrinsicKeyword =
  /^(none|auto|min-content|max-content|fit-content|stretch|inherit|initial|unset)$/

function viewportLayoutVariables(property: string, raw: string): string {
  const important = /\s*!important\s*$/i.test(raw) ? " !important" : ""
  const value = raw.replace(/\s*!important\s*$/i, "").trim()
  const values = split(value, (character) => /\s/.test(character))
  const emit = (name: string, token: string) =>
    `${name}:${token === "0" ? "0px" : token}${important};`
  if (property === "padding" && values.length <= 4) {
    const [top = "0px", , bottom = top] = values
    return emit("--kniff-pt", top) + emit("--kniff-pb", bottom)
  }
  if (property === "padding-top") return emit("--kniff-pt", value)
  if (property === "padding-bottom") return emit("--kniff-pb", value)
  if (property === "gap" && values.length <= 2) {
    const [row = "0px", column = row] = values
    return emit("--kniff-gap", column)
  }
  if (property === "column-gap") return emit("--kniff-gap", value)
  if (property === "height" && !intrinsicKeyword.test(value) && !value.endsWith("%")) {
    return emit("--kniff-vh", value)
  }
  return ""
}

function slideWidthVariables(
  values: Record<string, string>,
  properties: [string, string][],
): string {
  let out = ""
  const stripImportant = (v: string) => v.replace(/\s*!important\s*$/i, "").trim()
  let hasExplicitWidth = false
  let hasAspectRatio = false
  for (const [property, raw] of properties) {
    const important = /\s*!important\s*$/i.test(raw) ? " !important" : ""
    const value = stripImportant(raw)
    if (property === "aspect-ratio") {
      const cleaned = value.replace(/\bauto\b/g, "").trim()
      if (cleaned && !intrinsicKeyword.test(cleaned)) {
        const expr = cleaned.includes("/") ? `(${cleaned})` : cleaned
        out += `--kniff-ar:${expr}${important};`
        hasAspectRatio = true
      }
    } else if (property === "height") {
      const pct = value.match(/^(-?[\d.]+)%$/)
      if (pct) {
        out += `--kniff-sh:calc((var(--kniff-vh, 0px) - var(--kniff-pt, 0px) - var(--kniff-pb, 0px)) * ${Number(pct[1]) / 100})${important};`
      } else if (!intrinsicKeyword.test(value)) {
        out += `--kniff-sh:${value === "0" ? "0px" : value}${important};`
      }
    } else if (property === "width") {
      if (isFillWidth(value, values.flex, values["flex-grow"])) {
        out += `--kniff-slide-width:100%${important};`
        hasExplicitWidth = true
      } else if (!intrinsicKeyword.test(value)) {
        out += `--kniff-slide-width:${value === "0" ? "0px" : value}${important};`
        hasExplicitWidth = true
      } else if (value === "auto" || value === "min-content") {
        out += `--kniff-slide-width:calc(var(--kniff-sh, 0px) * var(--kniff-ar, 0))${important};`
        hasExplicitWidth = true
      }
    }
  }
  if (hasAspectRatio && !hasExplicitWidth) {
    out += "--kniff-slide-width:calc(var(--kniff-sh, 0px) * var(--kniff-ar, 0));"
  }
  return out
}

function firstSlideViewportVariables(
  values: Record<string, string>,
  properties: [string, string][],
): string {
  let out = ""
  const stripImportant = (v: string) => v.replace(/\s*!important\s*$/i, "").trim()
  let hasExplicitWidth = false
  let hasAspectRatio = false
  for (const [property, raw] of properties) {
    const important = /\s*!important\s*$/i.test(raw) ? " !important" : ""
    const value = stripImportant(raw)
    if (property === "aspect-ratio") {
      const cleaned = value.replace(/\bauto\b/g, "").trim()
      if (cleaned && !intrinsicKeyword.test(cleaned)) {
        const expr = cleaned.includes("/") ? `(${cleaned})` : cleaned
        out += `--kniff-f-ar:${expr}${important};`
        hasAspectRatio = true
      }
    } else if (property === "height") {
      const pct = value.match(/^(-?[\d.]+)%$/)
      if (pct) {
        out += `--kniff-f-sh:calc((var(--kniff-vh, 0px) - var(--kniff-pt, 0px) - var(--kniff-pb, 0px)) * ${Number(pct[1]) / 100})${important};`
      } else if (!intrinsicKeyword.test(value)) {
        out += `--kniff-f-sh:${value === "0" ? "0px" : value}${important};`
      }
    } else if (property === "width") {
      const pct = value.match(/^(-?[\d.]+)%$/)
      if (isFillWidth(value, values.flex, values["flex-grow"])) {
        out += `--kniff-ssr-first-pct:1${important};--kniff-ssr-first-px:0px${important};`
        hasExplicitWidth = true
      } else if (pct) {
        out += `--kniff-ssr-first-pct:${Number(pct[1]) / 100}${important};--kniff-ssr-first-px:0px${important};`
        hasExplicitWidth = true
      } else if (!intrinsicKeyword.test(value)) {
        out += `--kniff-ssr-first-pct:0${important};--kniff-ssr-first-px:${value === "0" ? "0px" : value}${important};`
        hasExplicitWidth = true
      } else if (value === "auto" || value === "min-content") {
        out += `--kniff-ssr-first-pct:0${important};--kniff-ssr-first-px:calc(var(--kniff-f-sh, 0px) * var(--kniff-f-ar, 0))${important};`
        hasExplicitWidth = true
      }
    }
  }
  if (hasAspectRatio && !hasExplicitWidth) {
    out +=
      "--kniff-ssr-first-pct:0;--kniff-ssr-first-px:calc(var(--kniff-f-sh, 0px) * var(--kniff-f-ar, 0));"
  }
  return out
}

/** Preserve every relevant selector's specificity, order and conditional blocks. */
export function authoredVariableCSS(
  source: string,
  className: string,
  slideClassName = "",
  firstSlideClassName = "",
): string {
  const classes = new Set(className.split(/\s+/).filter(Boolean))
  if (!classes.size) return ""
  const slideClasses = new Set(slideClassName.split(/\s+/).filter(Boolean))
  const firstSlideClasses = new Set(firstSlideClassName.split(/\s+/).filter(Boolean))
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "")
  const root = `:is(${[...classes].map((name) => `.${name}`).join(",")})`
  const cycles = ":is([data-kniff-loop-original],[data-kniff-loop-copy],[data-kniff-ssr-loop-copy])"
  const slideSubjects = `${root} > *,${root} > .ssr-variant > *,${root} > ${cycles} > *,${root} > ${cycles} > .ssr-variant > *`
  let needsWidthFix = false
  const matchesClasses = (selector: string, target: Set<string>) => {
    const compound = split(selector, (character) => /\s|[>+~]/.test(character)).slice(-1)[0] ?? ""
    if (compound.includes("::")) return false
    // Match the styled element, not a class on one of its ancestors.
    const subject = compound.split(":")[0] ?? ""
    return [...subject.matchAll(/\.([\w-]+)/g)].some((match) => target.has(match[1]!))
  }
  function visit(input: string, widths: boolean): string {
    let output = "",
      cursor = 0
    while (cursor < input.length) {
      const opening = input.indexOf("{", cursor)
      if (opening < 0) break
      const header = input.slice(cursor, opening).trim()
      let depth = 1,
        quote = "",
        end = opening + 1
      for (; end < input.length && depth; end++) {
        const character = input[end]!
        if (character === "\\") {
          end++
          continue
        }
        if (quote) {
          if (character === quote) quote = ""
          continue
        }
        if (character === '"' || character === "'") {
          quote = character
          continue
        }
        if (character === "{") depth++
        if (character === "}") depth--
      }
      if (depth) break
      const body = input.slice(opening + 1, end - 1)
      cursor = end
      if (/^@(media|supports|container|layer)\b/.test(header)) {
        const nested = visit(body, widths)
        if (nested) output += `${header}{${nested}}`
        continue
      }
      if (header.startsWith("@") || body.includes("{")) continue
      const allSelectors = split(header, (character) => character === ",")
      const selectors = allSelectors.filter((selector) => matchesClasses(selector, classes))
      let declarations = ""
      const properties: [string, string][] = split(body, (character) => character === ";").flatMap(
        (declaration) => {
          const colon = declaration.indexOf(":")
          return colon > 0
            ? [
                [
                  declaration.slice(0, colon).trim().toLowerCase(),
                  declaration.slice(colon + 1).trim(),
                ] as [string, string],
              ]
            : []
        },
      )
      const values = Object.fromEntries(properties)
      // Keep the original cascade, including differently named breakpoint/variant
      // classes. Nest under one zero-specificity slide scope instead of repeating
      // that long scope for every selector. Each :is() contains ONE selector so
      // grouped selectors retain their individual specificity.
      if (widths) {
        if (values.width) {
          const width = values.width.replace(/^min-content(?=\s*!important|$)/, "auto")
          const scoped = allSelectors
            .filter((selector) => !selector.includes("::"))
            .map((selector) => `&:is(${selector})`)
          if (scoped.length) {
            needsWidthFix ||= width !== values.width
            output += `${scoped.join(",")}{width:${width};}`
          }
        }
        continue
      }
      if (selectors.length) {
        for (const [property, value] of properties) {
          declarations += variables(
            property,
            property === "width" && isFillWidth(value, values.flex, values["flex-grow"])
              ? "100cqw" + (/!important/i.test(value) ? " !important" : "")
              : value,
          )
          declarations += viewportLayoutVariables(property, value)
        }
        if (declarations) output += `${selectors.join(",")}{${declarations}}`
      }
      if (slideClasses.size) {
        const matchedSlides = allSelectors.filter((selector) =>
          matchesClasses(selector, slideClasses),
        )
        if (matchedSlides.length) {
          const slideDecls = slideWidthVariables(values, properties)
          if (slideDecls) output += `${matchedSlides.join(",")}{${slideDecls}}`
        }
      }
      if (firstSlideClasses.size) {
        const matchedFirst = allSelectors.some((selector) =>
          matchesClasses(selector, firstSlideClasses),
        )
        if (matchedFirst) {
          const firstDecls = firstSlideViewportVariables(values, properties)
          if (firstDecls) output += `${root}{${firstDecls}}`
        }
      }
    }
    return output
  }
  const widthCSS = visit(text, true)
  const authoredCSS = visit(text, false)
  return ((needsWidthFix ? `:where(${slideSubjects}){${widthCSS}}` : "") + authoredCSS).replace(
    /</g,
    "\\3c ",
  )
}

export interface AuthoredGroupOptions {
  viewportSelector: string
  viewportClassName: string
  viewportInlineStyle?: CSSProperties
  slideClasses: string[][]
  slideInlineStyles?: (CSSProperties | undefined)[]
  by: SlideBy
}

interface AffineWidth {
  p: number
  c: number
}

interface ResolvedViewport {
  gap: number
  pt: number
  pb: number
  pl: number
  pr: number
  vh: number | undefined
  alpha: number
  wCap: number
}

interface MediaRange {
  min: number
  max: number
}

const interactivePseudo = /:(?:hover|active|focus|focus-visible|focus-within)\b/i

function stripImportant(raw: string): string {
  return raw.replace(/\s*!important\s*$/i, "").trim()
}

function roundNum(value: number): number {
  const rounded = Math.round(value * 10000) / 10000
  return Object.is(rounded, -0) ? 0 : rounded
}

function parsePx(raw?: string): number | undefined {
  if (!raw) return undefined
  const value = stripImportant(raw)
  if (value === "0") return 0
  const match = value.match(/^(-?(?:\d+\.?\d*|\.\d+))px$/i)
  return match ? Number(match[1]) : undefined
}

function parsePct(raw?: string): number | undefined {
  if (!raw) return undefined
  const value = stripImportant(raw)
  const match = value.match(/^(-?(?:\d+\.?\d*|\.\d+))%$/)
  return match ? Number(match[1]) / 100 : undefined
}

function parseLinearCalc(raw: string): AffineWidth | undefined {
  const match = raw.match(/^calc\(\s*([^()]+)\s*\)$/i)
  if (!match) return undefined
  const expr = match[1]!.trim()
  const pair = expr.match(/^(-?(?:\d+\.?\d*|\.\d+))%\s*([+-])\s*(-?(?:\d+\.?\d*|\.\d+))px$/i)
  if (pair) {
    const sign = pair[2] === "-" ? -1 : 1
    return { p: Number(pair[1]) / 100, c: sign * Number(pair[3]) }
  }
  const reverse = expr.match(/^(-?(?:\d+\.?\d*|\.\d+))px\s*([+-])\s*(-?(?:\d+\.?\d*|\.\d+))%$/i)
  if (reverse) {
    const sign = reverse[2] === "-" ? -1 : 1
    return { p: (sign * Number(reverse[3])) / 100, c: Number(reverse[1]) }
  }
  return undefined
}

function parseAspectRatio(raw?: string): number | undefined {
  if (!raw) return undefined
  const cleaned = stripImportant(raw)
    .replace(/\bauto\b/gi, "")
    .trim()
  if (!cleaned || intrinsicKeyword.test(cleaned)) return undefined
  const slash = cleaned.split("/")
  if (slash.length === 1) {
    const n = Number(slash[0]!.trim())
    return Number.isFinite(n) && n > 0 ? n : undefined
  }
  if (slash.length === 2) {
    const a = Number(slash[0]!.trim())
    const b = Number(slash[1]!.trim())
    return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 ? a / b : undefined
  }
  return undefined
}

function parseMediaRange(header: string): MediaRange | null {
  const cond = header.replace(/^@media\s*/i, "").trim()
  if (!cond) return { min: 0, max: Infinity }
  if (/\b(?:print|prefers-|hover|pointer|orientation|aspect-ratio)\b/i.test(cond)) return null
  let min = 0
  let max = Infinity
  for (const match of cond.matchAll(/\(\s*(min|max)-width\s*:\s*([\d.]+)px\s*\)/gi)) {
    const value = Number(match[2])
    if (match[1]!.toLowerCase() === "min") min = Math.max(min, value)
    else max = Math.min(max, value)
  }
  return { min, max }
}

function recordProp(target: Record<string, string>, property: string, raw: string) {
  const value = stripImportant(raw)
  if (property === "padding") {
    const parts = split(value, (c) => /\s/.test(c))
    if (parts.length >= 1 && parts.length <= 4) {
      const [top = "0px", right = top, bottom = top, left = right] = parts
      target["padding-top"] = top
      target["padding-right"] = right
      target["padding-bottom"] = bottom
      target["padding-left"] = left
    }
    return
  }
  if (property === "gap") {
    const parts = split(value, (c) => /\s/.test(c))
    if (parts.length >= 1 && parts.length <= 2) {
      const [row = "0px", column = row] = parts
      target["column-gap"] = column
    }
    return
  }
  if (
    property === "column-gap" ||
    property === "padding-left" ||
    property === "padding-right" ||
    property === "padding-top" ||
    property === "padding-bottom" ||
    property === "width" ||
    property === "max-width" ||
    property === "height" ||
    property === "aspect-ratio" ||
    property === "flex" ||
    property === "flex-grow"
  ) {
    target[property] = value
  }
}

function recordInlineStyle(target: Record<string, string>, style?: CSSProperties) {
  if (!style) return
  for (const [key, value] of Object.entries(style)) {
    if (value == null) continue
    const property = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
    const raw =
      typeof value === "number" && property !== "aspect-ratio" && property !== "flex-grow"
        ? `${value}px`
        : String(value)
    recordProp(target, property, raw)
  }
}

function resolveViewportProps(props: Record<string, string>): ResolvedViewport | null {
  const gap = props["column-gap"] === undefined ? 0 : parsePx(props["column-gap"])
  const pl = props["padding-left"] === undefined ? 0 : parsePx(props["padding-left"])
  const pr = props["padding-right"] === undefined ? 0 : parsePx(props["padding-right"])
  const pt = props["padding-top"] === undefined ? 0 : (parsePx(props["padding-top"]) ?? 0)
  const pb = props["padding-bottom"] === undefined ? 0 : (parsePx(props["padding-bottom"]) ?? 0)
  if (gap === undefined || pl === undefined || pr === undefined) return null

  const vh = parsePx(props.height)
  let alpha = 1
  let wFixed = Infinity
  let wMax = Infinity

  if (props.width !== undefined) {
    const w = props.width
    if (isFillWidth(w, props.flex, props["flex-grow"]) || intrinsicKeyword.test(w)) {
      alpha = 1
    } else {
      const pct = parsePct(w)
      const px = parsePx(w)
      if (pct !== undefined) {
        alpha = pct
      } else if (px !== undefined) {
        alpha = 0
        wFixed = px
      } else {
        return null
      }
    }
  }

  if (props["max-width"] !== undefined && !intrinsicKeyword.test(props["max-width"])) {
    const pct = parsePct(props["max-width"])
    const px = parsePx(props["max-width"])
    if (px !== undefined) wMax = px
    else if (pct !== undefined) alpha = Math.min(alpha, pct)
    else return null
  }

  return { gap, pt, pb, pl, pr, vh, alpha, wCap: Math.min(wFixed, wMax) }
}

function resolveSlideWidth(
  props: Record<string, string>,
  vp: ResolvedViewport,
): AffineWidth | null {
  const width = props.width
  if (width !== undefined) {
    if (isFillWidth(width, props.flex, props["flex-grow"])) return { p: 1, c: 0 }
    const pct = parsePct(width)
    if (pct !== undefined) return { p: pct, c: 0 }
    const px = parsePx(width)
    if (px !== undefined) return { p: 0, c: px }
    const linear = parseLinearCalc(width)
    if (linear) return linear
    if (width !== "auto" && width !== "min-content") return null
  }

  const ar = parseAspectRatio(props["aspect-ratio"])
  if (ar !== undefined) {
    const hPx = parsePx(props.height)
    const hPct = parsePct(props.height)
    const sh =
      hPx !== undefined
        ? hPx
        : hPct !== undefined && vp.vh !== undefined
          ? Math.max(0, vp.vh - vp.pt - vp.pb) * hPct
          : undefined
    if (sh !== undefined) return { p: 0, c: sh * ar }
  }
  return null
}

function formatAffineLength(p: number, c: number): string {
  const pct = roundNum(p * 100)
  const px = roundNum(c)
  if (pct === 0) return `${px}px`
  if (px === 0) return `${pct}%`
  return px > 0 ? `calc(${pct}% + ${px}px)` : `calc(${pct}% - ${Math.abs(px)}px)`
}

function sameAffine(a: AffineWidth | undefined, b: AffineWidth | undefined): boolean {
  if (!a || !b) return a === b
  return Math.abs(a.p - b.p) < 1e-6 && Math.abs(a.c - b.c) < 1e-4
}

function sumSlideRange(
  slides: (AffineWidth | null)[],
  start: number,
  end: number,
  gap: number,
): AffineWidth | null {
  let p = 0
  let c = 0
  for (let i = start; i < end; i++) {
    const slide = slides[i]
    if (!slide) return null
    p += slide.p
    c += slide.c + (i > start ? gap : 0)
  }
  return { p, c }
}

function emitGroupRulesForState(
  viewportSelector: string,
  vp: ResolvedViewport,
  slides: (AffineWidth | null)[],
  by: SlideBy,
): string {
  if (!slides.length) return ""
  const entries = new Map<number, { first?: AffineWidth; last?: AffineWidth }>()
  const put = (minB: number, patch: { first?: AffineWidth; last?: AffineWidth }) => {
    const key = minB <= 0 ? 0 : Math.ceil(minB * 100) / 100
    const existing = entries.get(key) ?? {}
    if (patch.first) existing.first = patch.first
    if (patch.last) existing.last = patch.last
    entries.set(key, existing)
  }

  if (by !== "auto") {
    const count = Math.max(1, Math.floor(Number(by) || 1))
    const first = sumSlideRange(slides, 0, Math.min(count, slides.length), vp.gap)
    const lastStart = Math.floor((slides.length - 1) / count) * count
    const last = sumSlideRange(slides, lastStart, slides.length, vp.gap)
    if (!first && !last) return ""
    put(0, { ...(first && { first }), ...(last && { last }) })
  } else {
    const aCap = Number.isFinite(vp.wCap) ? Math.max(0, vp.wCap - vp.pl - vp.pr) : Infinity
    if (vp.alpha === 0) {
      if (!Number.isFinite(aCap)) return ""
      const prefixWidths: number[] = []
      for (const s of slides) {
        if (!s) break
        prefixWidths.push(s.p * aCap + s.c)
      }
      if (!prefixWidths.length) return ""
      const groups = groupSlideRanges(prefixWidths, vp.gap, aCap, "auto")
      const first = sumSlideRange(slides, groups[0]!.start, groups[0]!.end, vp.gap)
      const last =
        prefixWidths.length === slides.length
          ? sumSlideRange(
              slides,
              groups[groups.length - 1]!.start,
              groups[groups.length - 1]!.end,
              vp.gap,
            )
          : null
      if (!first && !last) return ""
      put(0, { ...(first && { first }), ...(last && { last }) })
    } else {
      // First group thresholds: prefix sum S_m(A) <= A + 0.5px solved directly for container width B.
      let p = 0
      let c = 0
      for (let m = 1; m <= slides.length; m++) {
        const s = slides[m - 1]
        if (!s) break
        p += s.p
        c += s.c + (m > 1 ? vp.gap : 0)
        if (m === 1) {
          put(0, { first: { p, c } })
          continue
        }
        if (p > 1 + 1e-9) break
        if (Math.abs(p - 1) <= 1e-9) {
          if (c <= 0.5) put(0, { first: { p, c } })
          else break
          continue
        }
        const aMin = Math.max(0, (c - 0.5) / (1 - p))
        if (aMin > aCap + 1e-6) break
        const bMin = aMin <= 0 ? 0 : (aMin + vp.pl + vp.pr) / vp.alpha
        put(bMin, { first: { p, c } })
      }

      // Last group sweep when all slides are statically known (exact parity across width thresholds).
      if (slides.length <= 24 && slides.every((s): s is AffineWidth => s !== null)) {
        const crits: number[] = []
        for (let s = 0; s < slides.length; s++) {
          let sp = slides[s]!.p
          let sc = slides[s]!.c
          for (let e = s + 2; e <= slides.length; e++) {
            sp += slides[e - 1]!.p
            sc += slides[e - 1]!.c + vp.gap
            if (sp >= 1 - 1e-9) break
            const aCrit = (sc - 0.5) / (1 - sp)
            if (aCrit > aCap + 1e-6) break
            if (aCrit > 1e-6) crits.push(aCrit)
          }
        }
        crits.sort((a, b) => a - b)
        const uniqueCrits = crits.filter((v, i) => i === 0 || v - crits[i - 1]! > 1e-4)
        let prevLast: AffineWidth | undefined
        for (let i = 0; i <= uniqueCrits.length; i++) {
          const lo = i === 0 ? 0 : uniqueCrits[i - 1]!
          const hi = i < uniqueCrits.length ? uniqueCrits[i]! : aCap
          const sample = Number.isFinite(hi) ? (i === 0 ? hi / 2 : lo + (hi - lo) / 2) : lo + 100
          if (sample < 0) continue
          const measured = slides.map((s) => s!.p * sample + s!.c)
          const groups = groupSlideRanges(measured, vp.gap, sample, "auto")
          const lastRange = groups[groups.length - 1]!
          const last = sumSlideRange(slides, lastRange.start, lastRange.end, vp.gap)
          if (last && !sameAffine(last, prevLast)) {
            const bMin = lo <= 0 ? 0 : (lo + vp.pl + vp.pr) / vp.alpha
            put(bMin, { last })
            prevLast = last
          }
        }
      }
    }
  }

  let out = ""
  const sorted = [...entries.entries()].sort((a, b) => a[0] - b[0])
  for (const [minB, { first, last }] of sorted) {
    let decls = ""
    if (first) {
      decls += `--kniff-ssr-first-group-width:${formatAffineLength(first.p, first.c)};`
      decls += `--kniff-ssr-first-group-pct:${roundNum(first.p)};`
      decls += `--kniff-ssr-first-group-px:${roundNum(first.c)}px;`
    }
    if (last) {
      decls += `--kniff-ssr-last-group-width:${formatAffineLength(last.p, last.c)};`
    }
    if (!decls) continue
    const rule = `${viewportSelector}{${decls}}`
    out += minB > 0 ? `@container (min-width:${minB}px){${rule}}` : rule
  }
  return out
}

/** Precompute first/last group widths from Framer's authored CSS so SSR matches hydrated grouping. */
export function authoredGroupCSS(source: string, options: AuthoredGroupOptions): string {
  const {
    viewportSelector,
    viewportClassName,
    viewportInlineStyle,
    slideClasses,
    slideInlineStyles,
    by,
  } = options
  if (by !== "auto" && Math.max(1, Math.floor(Number(by) || 1)) <= 1) return ""
  const vpClasses = new Set(viewportClassName.split(/\s+/).filter(Boolean))
  if (!viewportSelector || !vpClasses.size || slideClasses.length < 2) return ""

  const slideIndexByClass = new Map<string, number[]>()
  for (let i = 0; i < slideClasses.length; i++) {
    for (const token of slideClasses[i]!) {
      if (!token) continue
      let list = slideIndexByClass.get(token)
      if (!list) {
        list = []
        slideIndexByClass.set(token, list)
      }
      list.push(i)
    }
  }

  interface Bucket {
    header: string
    range: MediaRange
    viewport: Record<string, string>
    slides: Map<number, Record<string, string>>
  }
  const buckets = new Map<string, Bucket>()
  const getBucket = (header: string, range: MediaRange): Bucket => {
    let bucket = buckets.get(header)
    if (!bucket) {
      bucket = { header, range, viewport: {}, slides: new Map() }
      buckets.set(header, bucket)
    }
    return bucket
  }
  getBucket("", { min: 0, max: Infinity })

  const text = source.replace(/\/\*[\s\S]*?\*\//g, "")
  const subjectClasses = (selector: string): string[] => {
    if (interactivePseudo.test(selector)) return []
    const compound = split(selector, (c) => /\s|[>+~]/.test(c)).slice(-1)[0] ?? ""
    if (compound.includes("::")) return []
    const subject = compound.split(":")[0] ?? ""
    return [...subject.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!)
  }

  function scan(input: string, mediaHeader: string, mediaRange: MediaRange) {
    let cursor = 0
    while (cursor < input.length) {
      const opening = input.indexOf("{", cursor)
      if (opening < 0) break
      const header = input.slice(cursor, opening).trim()
      let depth = 1,
        quote = "",
        end = opening + 1
      for (; end < input.length && depth; end++) {
        const ch = input[end]!
        if (ch === "\\") {
          end++
          continue
        }
        if (quote) {
          if (ch === quote) quote = ""
          continue
        }
        if (ch === '"' || ch === "'") {
          quote = ch
          continue
        }
        if (ch === "{") depth++
        if (ch === "}") depth--
      }
      if (depth) break
      const body = input.slice(opening + 1, end - 1)
      cursor = end
      if (/^@media\b/i.test(header)) {
        const range = parseMediaRange(header)
        if (!range) continue
        const mergedRange: MediaRange = {
          min: Math.max(mediaRange.min, range.min),
          max: Math.min(mediaRange.max, range.max),
        }
        if (mergedRange.min <= mergedRange.max) {
          scan(
            body,
            mediaHeader ? `${mediaHeader} and ${header.replace(/^@media\s*/i, "")}` : header,
            mergedRange,
          )
        }
        continue
      }
      if (/^@layer\b/i.test(header)) {
        scan(body, mediaHeader, mediaRange)
        continue
      }
      if (header.startsWith("@") || body.includes("{")) continue

      const selectors = split(header, (c) => c === ",")
      let matchedViewport = false
      const matchedSlides = new Set<number>()
      for (const selector of selectors) {
        for (const cls of subjectClasses(selector)) {
          if (vpClasses.has(cls)) matchedViewport = true
          const indices = slideIndexByClass.get(cls)
          if (indices) for (const idx of indices) matchedSlides.add(idx)
        }
      }
      if (!matchedViewport && !matchedSlides.size) continue

      const bucket = getBucket(mediaHeader, mediaRange)
      const declarations = split(body, (c) => c === ";")
      for (const decl of declarations) {
        const colon = decl.indexOf(":")
        if (colon <= 0) continue
        const property = decl.slice(0, colon).trim().toLowerCase()
        const raw = decl.slice(colon + 1).trim()
        if (matchedViewport) recordProp(bucket.viewport, property, raw)
        for (const idx of matchedSlides) {
          let props = bucket.slides.get(idx)
          if (!props) {
            props = {}
            bucket.slides.set(idx, props)
          }
          recordProp(props, property, raw)
        }
      }
    }
  }
  scan(text, "", { min: 0, max: Infinity })

  const ordered = [...buckets.values()]
  let output = ""
  for (let b = 0; b < ordered.length; b++) {
    const bucket = ordered[b]!
    if (b > 0 && !Object.keys(bucket.viewport).length && !bucket.slides.size) continue

    const vpProps: Record<string, string> = {}
    const slideProps: Record<string, string>[] = Array.from(
      { length: slideClasses.length },
      () => ({}),
    )

    // Apply base, any earlier superset @media blocks, then this block, then inline overrides.
    for (let k = 0; k <= b; k++) {
      const ancestor = ordered[k]!
      if (
        k !== b &&
        k !== 0 &&
        !(ancestor.range.min <= bucket.range.min && ancestor.range.max >= bucket.range.max)
      ) {
        continue
      }
      Object.assign(vpProps, ancestor.viewport)
      for (const [idx, props] of ancestor.slides) Object.assign(slideProps[idx]!, props)
    }
    recordInlineStyle(vpProps, viewportInlineStyle)
    if (slideInlineStyles) {
      for (let i = 0; i < slideClasses.length; i++)
        recordInlineStyle(slideProps[i]!, slideInlineStyles[i])
    }

    const resolvedVp = resolveViewportProps(vpProps)
    if (!resolvedVp) continue
    const resolvedSlides = slideProps.map((props) => resolveSlideWidth(props, resolvedVp))
    const blockCSS = emitGroupRulesForState(viewportSelector, resolvedVp, resolvedSlides, by)
    if (!blockCSS) continue
    output += bucket.header ? `${bucket.header}{${blockCSS}}` : blockCSS
  }
  return output.replace(/</g, "\\3c ")
}
