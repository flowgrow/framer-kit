// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/carousel/authoredStyles.ts — follow AGENTS.md and verify both copies before publishing.
import * as Framer from "framer"
import type { CSSProperties } from "react"
// @ts-ignore Framer cannot resolve local code-file imports.
import { groupSlideRanges, type SlideBy } from "../hooks/useSlideGroups.ts"

const FRAMER_STYLE_SELECTOR =
  "style[data-framer-css-ssr],style[data-framer-css-ssr-minified],style[data-framer-css]"
const CHUNK_SEPARATOR = "\n/*__kniff_chunk__*/\n"

function sharedStore<T>(key: string, create: () => T): T {
  const sym = Symbol.for(key)
  const store = globalThis as Record<symbol, T | undefined>
  if (!store[sym]) store[sym] = create()
  return store[sym]!
}

interface AuthoredReadCache {
  nodes: HTMLStyleElement[]
  lengths: number[]
  text: string
}

const readCache = sharedStore<AuthoredReadCache>("kniff.authoredReadCache", () => ({
  nodes: [],
  lengths: [],
  text: "",
}))

// Framer's private collector is populated during SSR only. Never measure layout.
export function readAuthoredCSS(): string {
  if (typeof document === "undefined") {
    const collector = (Framer as unknown as { cssCollector?: { getStyles(): Iterable<string> } })
      .cssCollector
    return collector ? [...collector.getStyles()].join(CHUNK_SEPARATOR) : ""
  }
  const styles = Array.from(document.querySelectorAll<HTMLStyleElement>(FRAMER_STYLE_SELECTOR))
  if (styles.length === readCache.nodes.length && styles.length > 0) {
    let same = true
    for (let i = 0; i < styles.length; i++) {
      const style = styles[i]!
      if (style !== readCache.nodes[i] || (style.textContent?.length ?? 0) !== readCache.lengths[i]) {
        same = false
        break
      }
    }
    if (same) return readCache.text
  }
  const lengths: number[] = []
  const parts: string[] = []
  for (let i = 0; i < styles.length; i++) {
    const style = styles[i]!
    try {
      const text =
        style.textContent ||
        [...(style.sheet?.cssRules ?? [])].map((rule) => rule.cssText).join("\n")
      lengths.push(style.textContent?.length ?? 0)
      parts.push(text)
    } catch {
      lengths.push(0)
      parts.push("")
    }
  }
  readCache.nodes = styles
  readCache.lengths = lengths
  readCache.text = parts.join(CHUNK_SEPARATOR)
  return readCache.text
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
  const strip = (v: string) => v.replace(/\s*!important\s*$/i, "").trim()
  let hasExplicitWidth = false
  let hasAspectRatio = false
  for (const [property, raw] of properties) {
    const important = /\s*!important\s*$/i.test(raw) ? " !important" : ""
    const value = strip(raw)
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
  const strip = (v: string) => v.replace(/\s*!important\s*$/i, "").trim()
  let hasExplicitWidth = false
  let hasAspectRatio = false
  for (const [property, raw] of properties) {
    const important = /\s*!important\s*$/i.test(raw) ? " !important" : ""
    const value = strip(raw)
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

interface MediaRange {
  min: number
  max: number
}

interface ParsedSelector {
  text: string
  hasPseudoElement: boolean
  interactive: boolean
  subjectClasses: string[]
}

interface ParsedRule {
  conditions: readonly string[]
  /** Null when enclosed in a non-media/layer condition (e.g. @supports/@container) or unsupported media. */
  groupMediaHeader: string | null
  groupMediaRange: MediaRange | null
  selectors: readonly ParsedSelector[]
  properties: [string, string][]
  values: Record<string, string>
  hasMinContentWidth: boolean
}

interface ParsedStylesheet {
  rules: readonly ParsedRule[]
  rulesByClass: ReadonlyMap<string, readonly number[]>
  widthRuleIndices: readonly number[]
  hasAnyMinContent: boolean
}

const interactivePseudo = /:(?:hover|active|focus|focus-visible|focus-within)\b/i
const relevantProperties = new Set([
  "padding",
  "padding-left",
  "padding-right",
  "padding-top",
  "padding-bottom",
  "gap",
  "column-gap",
  "width",
  "max-width",
  "height",
  "aspect-ratio",
  "flex",
  "flex-grow",
])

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

function extractSubjectClasses(selector: string): { hasPseudoElement: boolean; subjectClasses: string[] } {
  const compound = split(selector, (character) => /\s|[>+~]/.test(character)).slice(-1)[0] ?? ""
  if (compound.includes("::")) return { hasPseudoElement: true, subjectClasses: [] }
  // Match the styled element, not a class on one of its ancestors.
  const subject = compound.split(":")[0] ?? ""
  const subjectClasses: string[] = []
  let idx = subject.indexOf(".")
  while (idx >= 0) {
    let end = idx + 1
    while (end < subject.length) {
      const code = subject.charCodeAt(end)
      if (
        (code >= 48 && code <= 57) ||
        (code >= 65 && code <= 90) ||
        (code >= 97 && code <= 122) ||
        code === 45 ||
        code === 95
      ) {
        end++
      } else {
        break
      }
    }
    if (end > idx + 1) subjectClasses.push(subject.slice(idx + 1, end))
    idx = subject.indexOf(".", end)
  }
  return { hasPseudoElement: false, subjectClasses }
}

const stylesheetCache = sharedStore(
  "kniff.parsedStylesheetCache",
  () => new Map<string, ParsedStylesheet>(),
)
const styleChunkCache = sharedStore(
  "kniff.parsedStyleChunkCache",
  () => new Map<string, ParsedStylesheet>(),
)
const MAX_STYLESHEET_CACHE = 8
const MAX_STYLE_CHUNK_CACHE = 32

function cacheSet<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number) {
  if (map.size >= maxSize) {
    const oldest = map.keys().next().value
    if (oldest !== undefined) map.delete(oldest)
  }
  map.set(key, value)
}

function parseSingleStylesheet(source: string): ParsedStylesheet {
  const cached = styleChunkCache.get(source)
  if (cached) return cached

  const text = source.includes("/*") ? source.replace(/\/\*[\s\S]*?\*\//g, "") : source
  const rules: ParsedRule[] = []
  const rulesByClass = new Map<string, number[]>()
  const widthRuleIndices: number[] = []
  let hasAnyMinContent = false

  function scan(
    input: string,
    conditions: readonly string[],
    groupMediaHeader: string | null,
    groupMediaRange: MediaRange | null,
  ) {
    let cursor = 0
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
      if (/^@(media|supports|container|layer)\b/i.test(header)) {
        const nextConditions = [...conditions, header]
        let nextMediaHeader = groupMediaHeader
        let nextMediaRange = groupMediaRange
        if (groupMediaHeader !== null && groupMediaRange !== null) {
          if (/^@media\b/i.test(header)) {
            const range = parseMediaRange(header)
            if (!range) {
              nextMediaHeader = null
              nextMediaRange = null
            } else {
              const mergedRange: MediaRange = {
                min: Math.max(groupMediaRange.min, range.min),
                max: Math.min(groupMediaRange.max, range.max),
              }
              if (mergedRange.min <= mergedRange.max) {
                nextMediaHeader = groupMediaHeader
                  ? `${groupMediaHeader} and ${header.replace(/^@media\s*/i, "")}`
                  : header
                nextMediaRange = mergedRange
              } else {
                nextMediaHeader = null
                nextMediaRange = null
              }
            }
          } else if (!/^@layer\b/i.test(header)) {
            nextMediaHeader = null
            nextMediaRange = null
          }
        }
        scan(body, nextConditions, nextMediaHeader, nextMediaRange)
        continue
      }
      if (header.startsWith("@") || body.includes("{")) continue

      // Fast pre-check: skip rules that have none of the layout/sizing properties we read.
      const properties: [string, string][] = []
      const values: Record<string, string> = {}
      const rawDecls = split(body, (character) => character === ";")
      for (let i = 0; i < rawDecls.length; i++) {
        const declaration = rawDecls[i]!
        const colon = declaration.indexOf(":")
        if (colon <= 0) continue
        const prop = declaration.slice(0, colon).trim().toLowerCase()
        if (!relevantProperties.has(prop)) continue
        const val = declaration.slice(colon + 1).trim()
        properties.push([prop, val])
        values[prop] = val
      }
      if (!properties.length) continue

      const allSelectors = split(header, (character) => character === ",")
      const selectors: ParsedSelector[] = []
      const ruleClasses = new Set<string>()
      let hasNonPseudoSelector = false
      for (let i = 0; i < allSelectors.length; i++) {
        const selText = allSelectors[i]!
        const { hasPseudoElement, subjectClasses } = extractSubjectClasses(selText)
        if (!hasPseudoElement) hasNonPseudoSelector = true
        for (let j = 0; j < subjectClasses.length; j++) ruleClasses.add(subjectClasses[j]!)
        selectors.push({
          text: selText,
          hasPseudoElement,
          interactive: interactivePseudo.test(selText),
          subjectClasses,
        })
      }

      const hasMinContentWidth =
        Boolean(values.width) &&
        hasNonPseudoSelector &&
        /^min-content(?=\s*!important|$)/.test(values.width!)
      if (hasMinContentWidth) hasAnyMinContent = true

      const ruleIndex = rules.length
      rules.push({
        conditions,
        groupMediaHeader,
        groupMediaRange,
        selectors,
        properties,
        values,
        hasMinContentWidth,
      })
      if (values.width && hasNonPseudoSelector) widthRuleIndices.push(ruleIndex)
      for (const cls of ruleClasses) {
        let list = rulesByClass.get(cls)
        if (!list) {
          list = []
          rulesByClass.set(cls, list)
        }
        list.push(ruleIndex)
      }
    }
  }

  scan(text, [], "", { min: 0, max: Infinity })

  const parsed: ParsedStylesheet = {
    rules,
    rulesByClass,
    widthRuleIndices,
    hasAnyMinContent,
  }
  cacheSet(styleChunkCache, source, parsed, MAX_STYLE_CHUNK_CACHE)
  return parsed
}

function parseStylesheet(source: string): ParsedStylesheet {
  const cached = stylesheetCache.get(source)
  if (cached) return cached
  if (!source.includes(CHUNK_SEPARATOR)) {
    const single = parseSingleStylesheet(source)
    cacheSet(stylesheetCache, source, single, MAX_STYLESHEET_CACHE)
    return single
  }
  const rawChunks = source.split(CHUNK_SEPARATOR).filter(Boolean)
  if (!rawChunks.length) {
    const empty: ParsedStylesheet = {
      rules: [],
      rulesByClass: new Map(),
      widthRuleIndices: [],
      hasAnyMinContent: false,
    }
    cacheSet(stylesheetCache, source, empty, MAX_STYLESHEET_CACHE)
    return empty
  }
  if (rawChunks.length === 1) {
    const single = parseSingleStylesheet(rawChunks[0]!)
    cacheSet(stylesheetCache, source, single, MAX_STYLESHEET_CACHE)
    return single
  }
  const rules: ParsedRule[] = []
  const rulesByClass = new Map<string, number[]>()
  const widthRuleIndices: number[] = []
  let hasAnyMinContent = false
  for (let c = 0; c < rawChunks.length; c++) {
    const chunk = parseSingleStylesheet(rawChunks[c]!)
    const offset = rules.length
    for (let i = 0; i < chunk.rules.length; i++) rules.push(chunk.rules[i]!)
    if (chunk.hasAnyMinContent) hasAnyMinContent = true
    for (let i = 0; i < chunk.widthRuleIndices.length; i++) {
      widthRuleIndices.push(chunk.widthRuleIndices[i]! + offset)
    }
    for (const [cls, indices] of chunk.rulesByClass) {
      let list = rulesByClass.get(cls)
      if (!list) {
        list = []
        rulesByClass.set(cls, list)
      }
      for (let i = 0; i < indices.length; i++) list.push(indices[i]! + offset)
    }
  }
  const merged: ParsedStylesheet = {
    rules,
    rulesByClass,
    widthRuleIndices,
    hasAnyMinContent,
  }
  cacheSet(stylesheetCache, source, merged, MAX_STYLESHEET_CACHE)
  return merged
}

function collectRuleIndices(
  parsed: ParsedStylesheet,
  classSets: readonly ReadonlySet<string>[],
): number[] {
  const matched = new Set<number>()
  for (let s = 0; s < classSets.length; s++) {
    for (const cls of classSets[s]!) {
      const indices = parsed.rulesByClass.get(cls)
      if (!indices) continue
      for (let i = 0; i < indices.length; i++) matched.add(indices[i]!)
    }
  }
  return [...matched].sort((a, b) => a - b)
}

function emitWithConditions(items: readonly { conditions: readonly string[]; css: string }[]): string {
  if (!items.length) return ""
  let out = ""
  let open: string[] = []
  for (let i = 0; i < items.length; i++) {
    const { conditions, css } = items[i]!
    let common = 0
    while (common < open.length && common < conditions.length && open[common] === conditions[common]) {
      common++
    }
    while (open.length > common) {
      out += "}"
      open.pop()
    }
    while (open.length < conditions.length) {
      const next = conditions[open.length]!
      out += `${next}{`
      open.push(next)
    }
    out += css
  }
  while (open.length) {
    out += "}"
    open.pop()
  }
  return out
}

function selectorMatchesSet(selector: ParsedSelector, target: ReadonlySet<string>): boolean {
  if (selector.hasPseudoElement) return false
  for (let i = 0; i < selector.subjectClasses.length; i++) {
    if (target.has(selector.subjectClasses[i]!)) return true
  }
  return false
}

/** Preserve every relevant selector's specificity, order and conditional blocks. */
export function authoredVariableCSS(
  source: string,
  className: string,
  slideClassName = "",
  firstSlideClassName = "",
  allSlideClassName?: string,
): string {
  const classes = new Set(className.split(/\s+/).filter(Boolean))
  if (!classes.size) return ""
  const slideClasses = new Set(slideClassName.split(/\s+/).filter(Boolean))
  const firstSlideClasses = new Set(firstSlideClassName.split(/\s+/).filter(Boolean))
  const parsed = parseStylesheet(source)

  const root = `:is(${[...classes].map((name) => `.${name}`).join(",")})`
  const cycles = ":is([data-kniff-loop-original],[data-kniff-loop-copy],[data-kniff-ssr-loop-copy])"
  const slideSubjects = `${root} > *,${root} > .ssr-variant > *,${root} > ${cycles} > *,${root} > ${cycles} > .ssr-variant > *`

  // Width min-content fix: when caller supplies allSlideClassName, inspect only
  // rules matching this carousel's own slides instead of emitting every width
  // rule across the entire site stylesheet.
  let widthCSS = ""
  if (parsed.hasAnyMinContent) {
    let needsWidthFix = false
    const widthItems: { conditions: readonly string[]; css: string }[] = []
    if (allSlideClassName !== undefined) {
      const allSlideClasses = new Set(allSlideClassName.split(/\s+/).filter(Boolean))
      if (allSlideClasses.size) {
        const candidateIndices = collectRuleIndices(parsed, [allSlideClasses])
        for (let i = 0; i < candidateIndices.length; i++) {
          const rule = parsed.rules[candidateIndices[i]!]!
          if (!rule.values.width) continue
          const matched = rule.selectors.filter((sel) => selectorMatchesSet(sel, allSlideClasses))
          if (!matched.length) continue
          const width = rule.values.width.replace(/^min-content(?=\s*!important|$)/, "auto")
          needsWidthFix ||= width !== rule.values.width
          const scoped = matched.map((sel) => `&:is(${sel.text})`)
          widthItems.push({ conditions: rule.conditions, css: `${scoped.join(",")}{width:${width};}` })
        }
      }
    } else {
      for (let i = 0; i < parsed.widthRuleIndices.length; i++) {
        const rule = parsed.rules[parsed.widthRuleIndices[i]!]!
        const width = rule.values.width!.replace(/^min-content(?=\s*!important|$)/, "auto")
        const scoped = rule.selectors
          .filter((sel) => !sel.hasPseudoElement)
          .map((sel) => `&:is(${sel.text})`)
        if (scoped.length) {
          needsWidthFix ||= width !== rule.values.width
          widthItems.push({ conditions: rule.conditions, css: `${scoped.join(",")}{width:${width};}` })
        }
      }
    }
    if (needsWidthFix) {
      widthCSS = `:where(${slideSubjects}){${emitWithConditions(widthItems)}}`
    }
  }

  const relevantIndices = collectRuleIndices(parsed, [classes, slideClasses, firstSlideClasses])
  const authoredItems: { conditions: readonly string[]; css: string }[] = []
  for (let i = 0; i < relevantIndices.length; i++) {
    const rule = parsed.rules[relevantIndices[i]!]!
    let ruleOut = ""
    const vpSelectors = rule.selectors.filter((sel) => selectorMatchesSet(sel, classes))
    if (vpSelectors.length) {
      let declarations = ""
      for (let p = 0; p < rule.properties.length; p++) {
        const [property, value] = rule.properties[p]!
        declarations += variables(
          property,
          property === "width" && isFillWidth(value, rule.values.flex, rule.values["flex-grow"])
            ? "100cqw" + (/!important/i.test(value) ? " !important" : "")
            : value,
        )
        declarations += viewportLayoutVariables(property, value)
      }
      if (declarations) ruleOut += `${vpSelectors.map((s) => s.text).join(",")}{${declarations}}`
    }
    if (slideClasses.size) {
      const matchedSlides = rule.selectors.filter((sel) => selectorMatchesSet(sel, slideClasses))
      if (matchedSlides.length) {
        const slideDecls = slideWidthVariables(rule.values, rule.properties)
        if (slideDecls) ruleOut += `${matchedSlides.map((s) => s.text).join(",")}{${slideDecls}}`
      }
    }
    if (firstSlideClasses.size) {
      const matchedFirst = rule.selectors.some((sel) => selectorMatchesSet(sel, firstSlideClasses))
      if (matchedFirst) {
        const firstDecls = firstSlideViewportVariables(rule.values, rule.properties)
        if (firstDecls) ruleOut += `${root}{${firstDecls}}`
      }
    }
    if (ruleOut) authoredItems.push({ conditions: rule.conditions, css: ruleOut })
  }

  return (widthCSS + emitWithConditions(authoredItems)).replace(/</g, "\\3c ")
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
  const allSlideClassSet = new Set<string>()
  for (let i = 0; i < slideClasses.length; i++) {
    for (const token of slideClasses[i]!) {
      if (!token) continue
      allSlideClassSet.add(token)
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

  const parsed = parseStylesheet(source)
  const relevantIndices = collectRuleIndices(parsed, [vpClasses, allSlideClassSet])
  for (let i = 0; i < relevantIndices.length; i++) {
    const rule = parsed.rules[relevantIndices[i]!]!
    if (rule.groupMediaHeader === null || rule.groupMediaRange === null) continue

    let matchedViewport = false
    const matchedSlides = new Set<number>()
    for (let s = 0; s < rule.selectors.length; s++) {
      const sel = rule.selectors[s]!
      if (sel.hasPseudoElement || sel.interactive) continue
      for (let c = 0; c < sel.subjectClasses.length; c++) {
        const cls = sel.subjectClasses[c]!
        if (vpClasses.has(cls)) matchedViewport = true
        const indices = slideIndexByClass.get(cls)
        if (indices) for (let k = 0; k < indices.length; k++) matchedSlides.add(indices[k]!)
      }
    }
    if (!matchedViewport && !matchedSlides.size) continue

    const bucket = getBucket(rule.groupMediaHeader, rule.groupMediaRange)
    for (let p = 0; p < rule.properties.length; p++) {
      const [property, raw] = rule.properties[p]!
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
