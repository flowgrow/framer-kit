// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/carousel/carouselContext.tsx — follow AGENTS.md and verify both copies before publishing.
import * as React from "react"
import { RenderTarget } from "framer"

export interface CarouselLazyConfig {
  forceLazyLoad: boolean
  eagerSlides: number
  align?: "start" | "center" | "end"
  loop?: boolean
}

export interface CarouselSSRMeta {
  viewportClassName?: string
  viewportInlineStyle?: React.CSSProperties
  slideClasses?: string[][]
  slideInlineStyles?: (React.CSSProperties | undefined)[]
  groupBy?: number | "auto"
  owner?: "viewport" | "settings"
  lazyConfig?: CarouselLazyConfig
}

interface CarouselScope {
  id: string
  boundarySelector: string
  viewportSelector: string
  viewport: HTMLElement | null
  register?: React.Dispatch<React.SetStateAction<HTMLElement | null>>
  ssrMeta?: CarouselSSRMeta
  lazyConfig?: CarouselLazyConfig
  setLazyConfig?: (next: CarouselLazyConfig) => void
}

function sharedValue<T>(key: string, create: () => T): T {
  const sym = Symbol.for(key)
  const store = globalThis as Record<symbol, T | undefined>
  if (!store[sym]) store[sym] = create()
  return store[sym]!
}

function sharedContext<T>(key: string, defaultValue: T): React.Context<T> {
  return sharedValue(key, () => React.createContext<T>(defaultValue))
}

const settingsDebugState = sharedValue("kniff.settingsDebugState", () => ({ enabled: false }))
export function isSettingsDebugEnabled(): boolean {
  return settingsDebugState.enabled
}
export function enableSettingsDebug(): void {
  settingsDebugState.enabled = true
}

export const CarouselContext = sharedContext<CarouselScope | null>("kniff.CarouselContext", null)

export const CarouselSettingsSnapshot = sharedContext<string | null>(
  "kniff.CarouselSettingsSnapshot",
  null,
)
export const SetCarouselSettingsSnapshot = sharedContext<React.Dispatch<
  React.SetStateAction<string | null>
> | null>("kniff.SetCarouselSettingsSnapshot", null)

function findCarouselLazyConfig(node: React.ReactNode, depth = 0): CarouselLazyConfig | undefined {
  if (depth > 6 || node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
    return undefined
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findCarouselLazyConfig(child, depth)
      if (found) return found
    }
    return undefined
  }
  if (!React.isValidElement(node)) return undefined
  const el = node as React.ReactElement<Record<string, unknown>>
  const p = el.props
  if (typeof p.forceLazyLoad === "boolean") {
    return {
      forceLazyLoad: p.forceLazyLoad,
      eagerSlides: Math.max(0, Math.floor(Number(p.eagerSlides ?? 0) || 0)),
      align: typeof p.align === "string" ? (p.align as "start" | "center" | "end") : undefined,
      loop: typeof p.loop === "boolean" ? p.loop : undefined,
    }
  }
  if (p.children !== undefined) {
    return findCarouselLazyConfig(p.children as React.ReactNode, depth + 1)
  }
  return undefined
}

function sameLazyConfig(a?: CarouselLazyConfig, b?: CarouselLazyConfig): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.forceLazyLoad === b.forceLazyLoad &&
    a.eagerSlides === b.eagerSlides &&
    a.align === b.align &&
    a.loop === b.loop
  )
}

function withKniffContextBoundary<P extends object>(
  Component: React.ComponentType<P>,
  _internal?: undefined,
): React.ComponentType<P> {
  const Override = React.forwardRef<unknown, P>((props, ref) => {
    const renderId = React.useId()
    const [viewport, setViewport] = React.useState<HTMLElement | null>(null)
    const viewportRef = React.useRef<HTMLElement | null>(null)
    // Only switch to a mounted selector when hydration left a mismatched DOM ID
    // (e.g. Framer responsive ssr-variant switching), avoiding redundant <style> rewrites.
    const needsMountedId = Boolean(
      viewport && viewport.getAttribute("data-kniff-viewport") !== renderId,
    )
    const id = needsMountedId ? `${renderId}-mounted` : renderId
    const [settings, setSettings] = React.useState<string | null>(null)
    const settingsRef = React.useRef<string | null>(null)
    const initialLazy = findCarouselLazyConfig((props as { children?: React.ReactNode }).children)
    const [lazyConfig, setLazyConfigState] = React.useState<CarouselLazyConfig | undefined>(initialLazy)
    const lazyConfigRef = React.useRef<CarouselLazyConfig | undefined>(initialLazy)
    const register = React.useCallback((next: React.SetStateAction<HTMLElement | null>) => {
      const resolved = typeof next === "function" ? next(viewportRef.current) : next
      if (resolved === viewportRef.current) return
      viewportRef.current = resolved
      setViewport(resolved)
    }, [])
    const updateSettings = React.useCallback((next: React.SetStateAction<string | null>) => {
      const resolved = typeof next === "function" ? next(settingsRef.current) : next
      if (resolved === settingsRef.current) return
      settingsRef.current = resolved
      React.startTransition(() => setSettings(resolved))
    }, [])
    const setLazyConfig = React.useCallback((next: CarouselLazyConfig) => {
      if (sameLazyConfig(lazyConfigRef.current, next)) return
      lazyConfigRef.current = next
      React.startTransition(() => setLazyConfigState(next))
    }, [])
    const ssrMeta = React.useRef<CarouselSSRMeta>({}).current
    if (initialLazy && !ssrMeta.lazyConfig) ssrMeta.lazyConfig = initialLazy
    const effectiveLazyConfig = lazyConfig ?? initialLazy ?? ssrMeta.lazyConfig
    const scope = React.useMemo(
      () => ({
        boundarySelector: `[data-kniff-boundary="${id}"]`,
        viewportSelector: `[data-kniff-viewport="${id}"]`,
        viewport,
        register,
        id,
        ssrMeta,
        lazyConfig: effectiveLazyConfig,
        setLazyConfig,
      }),
      [id, viewport, register, ssrMeta, effectiveLazyConfig, setLazyConfig],
    )
    if (RenderTarget.current() === RenderTarget.canvas)
      return React.createElement(Component, { ...props, ref } as P)
    return (
      <CarouselContext.Provider value={scope}>
        <SetCarouselSettingsSnapshot.Provider value={updateSettings}>
          <CarouselSettingsSnapshot.Provider value={settings}>
            {React.createElement(Component, { ...props, ref, "data-kniff-boundary": id } as P)}
          </CarouselSettingsSnapshot.Provider>
        </SetCarouselSettingsSnapshot.Provider>
      </CarouselContext.Provider>
    )
  })
  return Override as unknown as React.ComponentType<P>
}

export const carouselContextOverrides = { withKniffContextBoundary }
