// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/lightbox/galleryOverride.tsx — follow AGENTS.md and verify both copies before publishing.
// @ts-ignore Remote ESM module has no Framer TypeScript declarations.
import * as Lightbox from "https://cdn.jsdelivr.net/gh/flowgrow/ramka@1fc1f3f47fec00aff45e721f7627a20b1efdfccd/companion-dist/lightbox.mjs"
type NavigationSource = "trigger" | "keyboard" | "thumbnail" | "button" | "scroll" | "imperative"
// @ts-ignore Framer cannot resolve local code-file imports.
import { freezeSnapViewport, syncSnapToElement } from "./carouselSync.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { RamkaPortal } from "./RamkaPortal.tsx"
// @ts-ignore Framer code-file import.
import { ramkaPresetCSS } from "./presetStyles.ts"
import * as React from "react"
import {
  forwardRef,
  type ComponentType,
  type RefAttributes,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

// @ts-ignore Framer cannot resolve local code-file imports.
import { lightboxContentSlots, RamkaGalleryContext } from "./context.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { defaultRamkaGalleryConfig } from "./defaults.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import { extractRamkaMedia, isSameRamkaMedia, sortRamkaMedia } from "./media.ts"
// @ts-ignore Framer cannot resolve local code-file imports.
import type { RamkaGalleryConfig, RamkaGalleryContextValue, RamkaMediaItem } from "./types.ts"

// Keep one document stylesheet stable across gallery opens and loop scopes.
function morphCropRule(): CSSStyleRule | null {
  let style = document.querySelector<HTMLStyleElement>("style[data-kniff-morph-crop]")
  if (!style) {
    style = document.createElement("style")
    style.setAttribute("data-kniff-morph-crop", "")
    style.textContent =
      ':root[data-ramka-view-transition="opening"]::view-transition-new(lightbox-morph), :root[data-ramka-view-transition="closing"]::view-transition-old(lightbox-morph) { object-position: 50% 50% !important; }'
    document.head.append(style)
  }
  return (style.sheet?.cssRules[0] as CSSStyleRule) ?? null
}

function triggerCropPosition(target: HTMLElement | null): string {
  if (!target) return "50% 50%"
  const style = getComputedStyle(target)
  if (target instanceof HTMLImageElement || target instanceof HTMLVideoElement)
    return style.objectPosition
  return style.backgroundImage !== "none" ? style.backgroundPosition : "50% 50%"
}

function isOffCenterPosition(position: string): boolean {
  const normalized = position.trim().toLowerCase()
  return (
    normalized !== "50% 50%" &&
    normalized !== "center center" &&
    normalized !== "center" &&
    normalized !== "50%"
  )
}

function assignRef<T>(ref: React.ForwardedRef<T>, value: T | null): void {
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
    ref,
  } as P & RefAttributes<unknown>)
}

function upsertMedia(items: RamkaMediaItem[], next: RamkaMediaItem): RamkaMediaItem[] {
  const currentIndex = items.findIndex((item) => item.id === next.id)
  if (currentIndex >= 0 && items[currentIndex] && isSameRamkaMedia(items[currentIndex], next)) {
    return items
  }

  const updated = items.filter((item) => item.id !== next.id)
  updated.push(next)
  return sortRamkaMedia(updated)
}

function ensurePresetStyle() {
  if (typeof document === "undefined" || document.querySelector("style[data-kniff-ramka-preset]"))
    return
  const style = document.createElement("style")
  style.setAttribute("data-kniff-ramka-preset", "")
  style.textContent = ramkaPresetCSS
  document.head.appendChild(style)
}

function createGalleryOverride<P extends object>(
  Component: ComponentType<P>,
  inheritConfig = false,
): ComponentType<P> {
  const displayName = Component.displayName ?? Component.name ?? "Component"

  const Override = forwardRef<unknown, P>((props, forwardedRef) => {
    const parentGallery = useContext(RamkaGalleryContext) as any
    const [items, updateItems] = useState<RamkaMediaItem[]>([])
    const pendingItemOpsRef = useRef<Map<string, RamkaMediaItem | null>>(new Map())
    const flushScheduledRef = useRef(false)
    const scheduleItemFlush = useCallback(() => {
      if (flushScheduledRef.current) return
      flushScheduledRef.current = true
      const flush = () => {
        flushScheduledRef.current = false
        const ops = pendingItemOpsRef.current
        if (!ops.size) return
        const snapshot = Array.from(ops.entries())
        ops.clear()
        React.startTransition(() => {
          updateItems((current) => {
            let next = current
            for (const [id, media] of snapshot) {
              if (media === null) {
                if (next.some((item) => item.id === id)) {
                  next = next.filter((item) => item.id !== id)
                }
              } else {
                next = upsertMedia(next, media)
              }
            }
            return next
          })
        })
      }
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(flush)
      else queueMicrotask(flush)
    }, [])
    const queueItemOp = useCallback(
      (id: string, media: RamkaMediaItem | null) => {
        pendingItemOpsRef.current.set(id, media)
        scheduleItemFlush()
      },
      [scheduleItemFlush],
    )
    const triggerIndicesRef = useRef(new Map<string, number>())
    const nextTriggerIndexRef = useRef(0)
    const [ownConfig, updateConfig] = useState<RamkaGalleryConfig>(defaultRamkaGalleryConfig)
    const ownConfigRef = useRef<RamkaGalleryConfig>(defaultRamkaGalleryConfig)
    const setConfig = useCallback((next: React.SetStateAction<RamkaGalleryConfig>) => {
      const prev = ownConfigRef.current
      const resolved = typeof next === "function" ? next(prev) : next
      if (resolved === prev) return
      const keys = Object.keys(resolved) as (keyof RamkaGalleryConfig)[]
      if (keys.every((k) => prev[k] === resolved[k])) return
      ownConfigRef.current = resolved
      React.startTransition(() => updateConfig(resolved))
    }, [])

    const config = inheritConfig && parentGallery ? parentGallery.config : ownConfig

    const claimTriggerIndex = useCallback((id: string) => {
      const existingIndex = triggerIndicesRef.current.get(id)
      if (existingIndex !== undefined) return existingIndex

      const index = nextTriggerIndexRef.current
      nextTriggerIndexRef.current += 1
      triggerIndicesRef.current.set(id, index)
      return index
    }, [])

    const refreshTrigger = useCallback(
      (id: string, index: number, element: HTMLElement, viewport: HTMLElement | null) => {
        const slots = lightboxContentSlots.get(element)
        const image = extractRamkaMedia(id, index, element)
        if (!image && !slots?.content) {
          queueItemOp(id, null)
          return
        }
        const media: RamkaMediaItem = {
          ...(image ?? {
            id,
            index,
            element,
            morphElement: element,
            imageElement: null,
            src: "",
            alt: element.getAttribute("aria-label") ?? "",
          }),
          ...(slots ? { slots } : {}),
        }
        if (viewport?.contains(element)) media.carouselViewport = viewport
        queueItemOp(id, media)
      },
      [queueItemOp],
    )

    const registerTrigger = useCallback(
      (id: string, index: number, element: HTMLElement, viewport: HTMLElement | null) => {
        refreshTrigger(id, index, element, viewport)
        return () => queueItemOp(id, null)
      },
      [refreshTrigger, queueItemOp],
    )

    useEffect(() => {
      morphCropRule()
      ensurePresetStyle()
      if (config.viewTransition) Lightbox.initializeMorphStyles()
    }, [config.viewTransition])
    const originalComposited = useRef<boolean | undefined | null>(null)
    const applyMorphCrop = useCallback(
      (index: number) => {
        if (!config.viewTransition) return
        const item = items[index]
        const position = triggerCropPosition(
          item?.slots?.content ? null : (item?.morphElement ?? null),
        )
        const rule = morphCropRule()
        if (rule && rule.style.objectPosition !== position)
          rule.style.setProperty("object-position", position, "important")
        if (isOffCenterPosition(position)) {
          const global = window as typeof window & { __RAMKA_VT_COMPOSITED__?: boolean }
          if (originalComposited.current === null)
            originalComposited.current = global.__RAMKA_VT_COMPOSITED__
          global.__RAMKA_VT_COMPOSITED__ = false
        }
      },
      [items, config.viewTransition],
    )
    const restoreMorphCrop = useCallback(() => {
      if (originalComposited.current !== null) {
        const global = window as typeof window & { __RAMKA_VT_COMPOSITED__?: boolean }
        if (originalComposited.current === undefined) delete global.__RAMKA_VT_COMPOSITED__
        else global.__RAMKA_VT_COMPOSITED__ = originalComposited.current
        originalComposited.current = null
      }
    }, [])
    const releaseRef = useRef<(() => void) | null>(null)
    const activeRef = useRef(false)
    const originIndexRef = useRef<number | null>(null)
    const valueRef = useRef<number | null>(null)
    const syncedIndexRef = useRef<number | null>(null)
    const syncCarouselToIndex = useCallback(
      (index: number | null) => {
        if (index === null || index === syncedIndexRef.current) return
        if (config.viewTransition && config.morphTo === "origin") return
        const item = items[index]
        const viewport = item?.carouselViewport
        if (!item || !viewport?.contains(item.element)) return
        syncSnapToElement(viewport, item.element)
        syncedIndexRef.current = index
      },
      [config.morphTo, config.viewTransition, items],
    )
    const handlePullStart = useCallback(() => {
      if (!activeRef.current) return
      syncCarouselToIndex(valueRef.current)
    }, [syncCarouselToIndex])
    const release = useCallback(() => {
      releaseRef.current?.()
      releaseRef.current = null
      activeRef.current = false
      originIndexRef.current = null
      valueRef.current = null
      syncedIndexRef.current = null
      restoreMorphCrop()
    }, [restoreMorphCrop])
    const prepareOpen = useCallback(
      (index: number, viewport: HTMLElement | null) => {
        ensurePresetStyle()
        release()
        if (viewport) releaseRef.current = freezeSnapViewport(viewport)
        activeRef.current = true
        originIndexRef.current = index
        valueRef.current = index
        syncedIndexRef.current = index
        applyMorphCrop(index)
      },
      [release, applyMorphCrop],
    )
    useEffect(() => release, [release])

    const handleValueChange = useCallback(
      (index: number, metadata: { source: NavigationSource }) => {
        if (metadata.source === "trigger") {
          applyMorphCrop(index)
          valueRef.current = index
          syncedIndexRef.current = index
          return
        }
        if (!activeRef.current || index === valueRef.current) return
        valueRef.current = index
      },
      [applyMorphCrop],
    )

    const context = useMemo<RamkaGalleryContextValue>(
      () => ({
        config,
        isLoopCopy: inheritConfig,
        prepareOpen,
        items,
        claimTriggerIndex,
        registerTrigger,
        refreshTrigger,
        setConfig,
      }),
      [config, prepareOpen, items, claimTriggerIndex, registerTrigger, refreshTrigger],
    )
    const mergedRootRef = useCallback(
      (node: unknown) => assignRef(forwardedRef, node),
      [forwardedRef],
    )

    const renderedLayer = useMemo(
      () => renderComponent(Component, props as unknown as P, mergedRootRef),
      [props, mergedRootRef],
    )

    return (
      <RamkaGalleryContext.Provider value={context}>
        <Lightbox.Root
          loop={config.loop}
          viewTransition={config.viewTransition}
          morphTo={config.morphTo}
          // The media already uses the loaded carousel image as its preview.
          awaitImageDecode={16}
          scrollTriggerIntoView={null}
          onValueChange={handleValueChange}
          onBeforeClose={() => {
            const index =
              config.viewTransition && config.morphTo === "origin"
                ? originIndexRef.current
                : valueRef.current
            if (index === null) return
            syncCarouselToIndex(index)
            applyMorphCrop(index)
          }}
          onOpenChange={(nextOpen: boolean) => {
            if (!nextOpen) activeRef.current = false
          }}
          onOpenChangeComplete={(nextOpen: boolean) => {
            if (!nextOpen) release()
          }}
        >
          {renderedLayer}
          <RamkaPortal items={items} config={config} onPullStart={handlePullStart} />
        </Lightbox.Root>
      </RamkaGalleryContext.Provider>
    )
  })

  Override.displayName = `withRamkaGallery(${displayName})`

  return Override as unknown as ComponentType<P>
}

// Each React-rendered loop cycle owns its real triggers and morph targets.
// Its logical gallery contains one set of images, never all repeated cycles.
const copyFocusTargets = [
  "a[href]", "area[href]", "button", "input", "select", "textarea",
  "iframe", "object", "embed", "summary", "audio[controls]", "video[controls]",
  "[tabindex]", '[contenteditable]:not([contenteditable="false"])',
].join(",")

const LoopScopeFrame = forwardRef<HTMLSpanElement, React.HTMLAttributes<HTMLSpanElement>>(
  (props, ref) => {
    const copyRef = useRef<HTMLSpanElement | null>(null)
    const setRef = useCallback((element: HTMLSpanElement | null) => {
      copyRef.current = element
      assignRef(ref, element)
    }, [ref])
    const isRuntimeCopy = "data-kniff-loop-copy" in props

    React.useEffect(() => {
      const copy = copyRef.current
      if (!copy || !isRuntimeCopy) return
      const suppress = (element: Element) => {
        if (element.matches(copyFocusTargets) && element.getAttribute("tabindex") !== "-1") {
          element.setAttribute("tabindex", "-1")
        }
      }
      const suppressSubtree = (root: Element) => {
        suppress(root)
        root.querySelectorAll(copyFocusTargets).forEach(suppress)
      }

      // Keep pointer activation on the visual copies while removing their tab stops.
      copy.querySelectorAll(copyFocusTargets).forEach(suppress)
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === "attributes") suppress(record.target as Element)
          for (const node of record.addedNodes) {
            if (node instanceof Element) suppressSubtree(node)
          }
        }
      })
      observer.observe(copy, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["tabindex", "href", "contenteditable", "controls"],
      })
      return () => observer.disconnect()
    }, [isRuntimeCopy])

    return <span {...props} ref={setRef} />
  },
)
export const RamkaLoopScope = createGalleryOverride(LoopScopeFrame, true)

export const galleryOverrideFactory = { createGalleryOverride }
