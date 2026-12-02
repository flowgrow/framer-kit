import * as React from "react"
import { RenderTarget } from "framer"

const useIsomorphicLayoutEffect = typeof document !== "undefined" ? React.useLayoutEffect : React.useEffect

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

export const CarouselContext = React.createContext<CarouselScope | null>(null)

export const CarouselSettingsSnapshot = React.createContext<string | null>(null)
export const SetCarouselSettingsSnapshot = React.createContext<React.Dispatch<
  React.SetStateAction<string | null>
> | null>(null)

function withKniffContextBoundary<P extends object>(
  Component: React.ComponentType<P>,
  _internal?: undefined,
): React.ComponentType<P> {
  const Override = React.forwardRef<unknown, P>((props, ref) => {
    const id = React.useId()
    const boundary = React.useRef<HTMLElement | null>(null)
    const mergedRef = React.useCallback((node: unknown) => {
      boundary.current = node instanceof HTMLElement ? node : null
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    }, [ref])
    useIsomorphicLayoutEffect(() => {
      // Framer's breakpoint variants can leave the server-generated ID in the DOM.
      const el = boundary.current
      if (el && el.getAttribute("data-kniff-boundary") !== id) {
        el.setAttribute("data-kniff-boundary", id)
      }
    }, [id])
    const [viewport, setViewport] = React.useState<HTMLElement | null>(null)
    const [settings, setSettings] = React.useState<string | null>(null)
    const register = React.useCallback((next: React.SetStateAction<HTMLElement | null>) => {
      React.startTransition(() => setViewport(next))
    }, [])
    const updateSettings = React.useCallback((next: React.SetStateAction<string | null>) => {
      React.startTransition(() => setSettings(next))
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
            {React.createElement(Component, { ...props, ref: mergedRef, "data-kniff-boundary": id } as P)}
          </CarouselSettingsSnapshot.Provider>
        </SetCarouselSettingsSnapshot.Provider>
      </CarouselContext.Provider>
    )
  })
  return Override as unknown as React.ComponentType<P>
}

export const carouselContextOverrides = { withKniffContextBoundary }
