// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/carousel/carouselContext.tsx — follow AGENTS.md and verify both copies before publishing.
import * as React from "react"
import { RenderTarget } from "framer"

export interface CarouselSSRMeta {
  viewportClassName?: string
  viewportInlineStyle?: React.CSSProperties
  slideClasses?: string[][]
  slideInlineStyles?: (React.CSSProperties | undefined)[]
  groupBy?: number | "auto"
  owner?: "viewport" | "settings"
}

interface CarouselScope {
  id: string
  boundarySelector: string
  viewportSelector: string
  viewport: HTMLElement | null
  register?: React.Dispatch<React.SetStateAction<HTMLElement | null>>
  ssrMeta?: CarouselSSRMeta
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
    const register = React.useCallback((next: React.SetStateAction<HTMLElement | null>) => {
      const resolved = typeof next === "function" ? next(viewportRef.current) : next
      if (resolved === viewportRef.current) return
      viewportRef.current = resolved
      React.startTransition(() => setViewport(resolved))
    }, [])
    const updateSettings = React.useCallback((next: React.SetStateAction<string | null>) => {
      const resolved = typeof next === "function" ? next(settingsRef.current) : next
      if (resolved === settingsRef.current) return
      settingsRef.current = resolved
      React.startTransition(() => setSettings(resolved))
    }, [])
    const ssrMeta = React.useRef<CarouselSSRMeta>({}).current
    const scope = React.useMemo(
      () => ({
        boundarySelector: `[data-kniff-boundary="${id}"]`,
        viewportSelector: `[data-kniff-viewport="${id}"]`,
        viewport,
        register,
        id,
        ssrMeta,
      }),
      [id, viewport, register, ssrMeta],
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
