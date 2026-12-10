import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("framer", () => ({
  RenderTarget: { current: () => "preview", canvas: "canvas" },
  addPropertyControls: () => {},
  ControlType: {
    Boolean: "boolean",
    Number: "number",
    String: "string",
    Enum: "enum",
    Object: "object",
    Transition: "transition",
    Color: "color",
  },
}))
vi.mock(
  "https://cdn.jsdelivr.net/gh/flowgrow/ramka@1fc1f3f47fec00aff45e721f7627a20b1efdfccd/companion-dist/lightbox.mjs",
  () => ({
    Root: ({ children }: { children?: React.ReactNode }) => React.createElement(React.Fragment, null, children),
    Trigger: ({ children }: { children?: React.ReactNode }) => React.createElement(React.Fragment, null, children),
    Portal: () => null,
    useLightboxContext: () => ({}),
    initializeMorphStyles: () => {},
  }),
)

import { carouselContextOverrides } from "../src/carousel/carouselContext.tsx"
import { carouselViewportOverride } from "../src/carousel/withKniffCarousel.tsx"

const Boundary = carouselContextOverrides.withKniffContextBoundary(
  React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>((props, ref) =>
    React.createElement("div", { ...props, ref }),
  ),
)
const Viewport = carouselViewportOverride.withKniffCarousel(
  React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>((props, ref) =>
    React.createElement("div", { ...props, ref }),
  ),
)

// Simulates Framer's Image component that reads props.background.loading.
function MockFramerImage({
  background,
  "data-slide": slideId,
}: {
  background: { src: string; loading?: string; fetchPriority?: string }
  "data-slide": string
}) {
  return React.createElement("img", {
    src: background.src,
    loading: background.loading,
    "data-slide": slideId,
  })
}

function MockSettings(_props: {
  forceLazyLoad?: boolean
  eagerSlides?: number
  align?: "start" | "center" | "end"
  loop?: boolean
}) {
  return null
}

describe("carousel forceLazyLoad setting", () => {
  it("forces loading='lazy' on image slides and leaves non-image slides untouched when eagerSlides=0", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        Boundary,
        null,
        // Viewport appears BEFORE Settings in JSX to verify SSR order independence.
        React.createElement(
          Viewport,
          null,
          React.createElement(
            "div",
            { className: "ssr-variant" },
            React.createElement(MockFramerImage, {
              background: { src: "/a.jpg" },
              "data-slide": "bg-0",
            }),
          ),
          React.createElement("div", { "data-slide": "text-only" }, React.createElement("p", null, "No image here")),
          React.createElement("div", { "data-slide": "nested-card" }, React.createElement("h3", null, "Title"), React.createElement("img", { src: "/b.jpg", "data-slide": "raw-img" })),
        ),
        React.createElement(MockSettings, { forceLazyLoad: true, eagerSlides: 0, loop: false }),
      ),
    )

    expect(html).toContain('<img src="/a.jpg" loading="lazy" data-slide="bg-0"/>')
    expect(html).toContain('<div data-slide="text-only"><p>No image here</p></div>')
    expect(html).toContain('<img src="/b.jpg" data-slide="raw-img" loading="lazy"/>')
  })

  it("keeps first eagerSlides and centered peeking last slide eager while lazy-loading middle slides and loop copies", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        Boundary,
        null,
        React.createElement(
          Viewport,
          null,
          React.createElement(MockFramerImage, { background: { src: "/0.jpg" }, "data-slide": "s0" }),
          React.createElement(MockFramerImage, { background: { src: "/1.jpg" }, "data-slide": "s1" }),
          React.createElement(MockFramerImage, { background: { src: "/2.jpg" }, "data-slide": "s2" }),
          React.createElement(MockFramerImage, { background: { src: "/3.jpg" }, "data-slide": "s3" }),
          React.createElement(MockFramerImage, { background: { src: "/4.jpg" }, "data-slide": "s4" }),
        ),
        React.createElement(MockSettings, {
          forceLazyLoad: true,
          eagerSlides: 2,
          loop: true,
          align: "center",
        }),
      ),
    )

    // Extract original cycle HTML
    const origMatch = html.match(/data-kniff-loop-original=""[^>]*>([\s\S]*?)<\/span>/)
    expect(origMatch).toBeTruthy()
    const orig = origMatch![1]!
    expect(orig).toContain('<img src="/0.jpg" data-slide="s0"/>')
    expect(orig).toContain('<img src="/1.jpg" data-slide="s1"/>')
    expect(orig).toContain('<img src="/2.jpg" loading="lazy" data-slide="s2"/>')
    expect(orig).toContain('<img src="/3.jpg" loading="lazy" data-slide="s3"/>')
    // Last slide peeks on the left in centered loop carousels
    expect(orig).toContain('<img src="/4.jpg" data-slide="s4"/>')

    // In SSR loop copy (-1), non-peeking slides are lazy-loaded
    const copyMatch = html.match(/data-kniff-ssr-loop-copy=""[^>]*>([\s\S]*?)<\/span>/)
    expect(copyMatch).toBeTruthy()
    const copy = copyMatch![1]!
    expect(copy).toContain('<img src="/0.jpg" loading="lazy" data-slide="s0"/>')
    expect(copy).toContain('<img src="/2.jpg" loading="lazy" data-slide="s2"/>')
    expect(copy).toContain('<img src="/4.jpg" data-slide="s4"/>')
  })

  it("also patches Framer responsive breakpoint overrides[bp].background", () => {
    function MockBreakpointWrapper({
      overrides,
      children,
    }: {
      overrides: Record<string, { background?: { src: string; loading?: string } }>
      children?: React.ReactElement<{ background?: { src: string; loading?: string } }>
    }) {
      return children ? React.cloneElement(children, overrides.desktop ?? {}) : null
    }

    const html = renderToStaticMarkup(
      React.createElement(
        Boundary,
        null,
        React.createElement(
          Viewport,
          null,
          React.createElement(
            MockBreakpointWrapper,
            { overrides: { desktop: { background: { src: "/bp-0.jpg" } } } },
            React.createElement(MockFramerImage, { background: { src: "/bp-0.jpg" }, "data-slide": "bp0" }),
          ),
          React.createElement(
            MockBreakpointWrapper,
            { overrides: { desktop: { background: { src: "/bp-1.jpg" } } } },
            React.createElement(MockFramerImage, { background: { src: "/bp-1.jpg" }, "data-slide": "bp1" }),
          ),
        ),
        React.createElement(MockSettings, { forceLazyLoad: true, eagerSlides: 1, loop: false }),
      ),
    )

    const orig = html.match(/data-kniff-loop-original=""[^>]*>([\s\S]*?)<\/span>/)![1]!
    expect(orig).toContain('<img src="/bp-0.jpg" data-slide="bp0"/>')
    expect(orig).toContain('<img src="/bp-1.jpg" loading="lazy" data-slide="bp1"/>')
  })
})
