import { describe, expect, it, vi } from "vitest"
vi.mock("framer", () => ({}))
import {
  authoredGroupCSS,
  authoredVariableCSS,
  inlineAuthoredVariables,
} from "../src/carousel/authoredStyles.ts"

describe("authored carousel styles", () => {
  it("reads Framer Fill width as the parent width rather than its 1px flex placeholder", () => {
    for (const source of [
      "flex:1 0 0;width:1px",
      "width:1px;flex:1 0 0",
      "flex-grow:1;width:1px",
    ]) {
      expect(authoredVariableCSS(`.viewport{${source}}`, "viewport")).toContain(
        "--kniff-authored-width:100cqw",
      )
    }
    expect(authoredVariableCSS(".viewport{flex:none;width:1px}", "viewport")).toContain(
      "--kniff-authored-width:1px",
    )
    expect(inlineAuthoredVariables({ flex: "1 0 0", width: 1 })).toEqual({
      "--kniff-authored-width": "100cqw",
    })
  })
  it("preserves breakpoints, variants, selector order and shorthand/longhand precedence", () => {
    const css = authoredVariableCSS(
      `
      .page .viewport { padding:40px 96px 40px 32px; gap:12px 24px; max-width:1000px }
      .viewport .child { padding:999px }
      .unrelated { padding:999px }
      @media (max-width:809.98px) { .page .viewport { padding-right:50px; gap:8px } }
      @supports (display:grid) { .page.variant .viewport { padding-left:calc(2px + 3vw) !important } }
    `,
      "viewport",
    )
    expect(css).toContain("--kniff-authored-padding-right:96px")
    expect(authoredVariableCSS(".viewport{padding:0}", "viewport")).toContain(
      "--kniff-authored-padding-left:0px",
    )
    expect(css).toContain("--kniff-authored-padding-left:32px")
    expect(css).not.toContain("--kniff-authored-row-gap")
    expect(css).not.toContain("--kniff-authored-column-gap")
    expect(css).toContain(
      "@media (max-width:809.98px){.page .viewport{--kniff-authored-padding-right:50px;",
    )
    expect(css).toContain("--kniff-authored-padding-left:calc(2px + 3vw) !important")
    expect(css).not.toContain("999")
    expect(css).toContain("--kniff-authored-max-width:1000px")
  })
  it("keeps intrinsic slide widths stable in WebKit without replacing fixed breakpoint widths", () => {
    const css = authoredVariableCSS(
      ".page .slide{width:min-content}@media(max-width:600px){.page .slide{width:240px}}",
      "viewport",
    )
    expect(css).toContain("{width:auto;}")
    expect(css).toContain("{width:240px;}")
    expect(css).toContain(":where(:is(.viewport) > *")
    expect(css).toContain("&:is(.page .slide)")
  })
  it("mirrors only consumed inline padding with React's unit conversion", () => {
    expect(inlineAuthoredVariables({ padding: "20px 30px", paddingLeft: 12, gap: 16 })).toEqual({
      "--kniff-authored-padding-right": "30px",
      "--kniff-authored-padding-left": "12px",
    })
  })
  it("resolves authored percentage max-width against the sizing frame", () => {
    expect(authoredVariableCSS(".viewport{max-width:calc(100% - 40px)}", "viewport")).toContain(
      "--kniff-authored-max-width:calc(100cqw - 40px)",
    )
    expect(inlineAuthoredVariables({ width: "70%", maxWidth: 1000 })).toEqual({
      "--kniff-authored-width": "70cqw",
      "--kniff-authored-max-width": "1000px",
    })
    expect(authoredVariableCSS(".viewport{max-width:none}", "viewport")).toContain(
      "--kniff-authored-max-width:100cqw",
    )
  })
})

describe("compact collector output", () => {
  it("omits the width workaround when no intrinsic width needs correction", () => {
    const css = authoredVariableCSS(
      ".viewport{padding:12px;width:100%}.other{width:240px}",
      "viewport",
    )
    expect(css).not.toContain(":where")
    expect(css).not.toContain(".other")
    expect(css).toContain("--kniff-authored-padding-left:12px")
  })
  it("emits one slide scope and preserves distinct selector specificity and conditional overrides", () => {
    const css = authoredVariableCSS(
      `
      .slide{width:min-content}
      #strong,.alternate{width:280px}
      @media(max-width:600px){.mobile{width:240px !important}}
      @supports(display:grid){.variant{width:300px}}
      .slide::before{width:min-content}
    `,
      "viewport",
    )
    expect(css.match(/:where\(/g)).toHaveLength(1)
    expect(css).toContain("&:is(#strong),&:is(.alternate){width:280px;}")
    expect(css).toContain("@media(max-width:600px){&:is(.mobile){width:240px !important;}}")
    expect(css).toContain("@supports(display:grid){&:is(.variant){width:300px;}}")
    expect(css).not.toContain("::before")
  })
  it("scopes width workaround to carousel slides when allSlideClassName is provided", () => {
    const source = `
      .unrelated-footer{width:min-content}
      .unrelated-nav{width:100%}
      .page .vp{padding:0 24px;width:100%}
      .page .card{width:400px}
      .page .intrinsic-slide{width:min-content}
      @media (max-width:600px){.page .intrinsic-slide{width:280px}.unrelated-nav{width:50%}}
    `
    // Carousel whose slides have fixed width emits NO width workaround even when unrelated site CSS uses min-content.
    const fixedCarousel = authoredVariableCSS(source, "vp", "card", "card", "card")
    expect(fixedCarousel).not.toContain(":where")
    expect(fixedCarousel).not.toContain("unrelated-footer")
    expect(fixedCarousel).not.toContain("unrelated-nav")
    expect(fixedCarousel).toContain("--kniff-authored-padding-left:24px")

    // Carousel whose slide actually uses width:min-content emits ONLY that slide's width rules.
    const intrinsicCarousel = authoredVariableCSS(
      source,
      "vp",
      "intrinsic-slide",
      "intrinsic-slide",
      "intrinsic-slide",
    )
    expect(intrinsicCarousel).toContain(":where(")
    expect(intrinsicCarousel).toContain("&:is(.page .intrinsic-slide){width:auto;}")
    expect(intrinsicCarousel).toContain("&:is(.page .intrinsic-slide){width:280px;}")
    expect(intrinsicCarousel).not.toContain("unrelated-footer")
    expect(intrinsicCarousel).not.toContain("unrelated-nav")
  })
  it("computes SSR slide width variables for aspect-ratio and explicit widths across breakpoints", () => {
    const css = authoredVariableCSS(
      `
      .page .vp{height:600px;padding:0;width:100%;max-width:1000px}
      .page .photo1{aspect-ratio:1.36986;width:auto;height:80%}
      .page .photo2{width:420px;height:100%}
      @media (max-width:809.98px){.page .vp{height:250px}.page .photo2{width:88%}}
    `,
      "vp",
      "photo1 photo2",
    )
    expect(css).toContain("--kniff-vh:600px;")
    expect(css).toContain("--kniff-pt:0px;--kniff-pb:0px;")
    expect(css).not.toMatch(/--kniff-authored-(row-gap|column-gap|padding-top|padding-bottom)/)
    expect(css).toContain("--kniff-ar:1.36986;")
    expect(css).toContain(
      "--kniff-sh:calc((var(--kniff-vh, 0px) - var(--kniff-pt, 0px) - var(--kniff-pb, 0px)) * 0.8);",
    )
    expect(css).toContain("--kniff-slide-width:calc(var(--kniff-sh, 0px) * var(--kniff-ar, 0));")
    expect(css).toContain("--kniff-slide-width:420px;")
    expect(css).toContain(
      "@media (max-width:809.98px){.page .vp{--kniff-vh:250px;}.page .photo2{--kniff-slide-width:88%;}}",
    )
  })
  it("emits viewport gap and first-slide SSR lead variables across breakpoints", () => {
    const css = authoredVariableCSS(
      `
      .page .vp{height:600px;gap:96px;padding:0;width:100%;max-width:1000px}
      .page .photo1{aspect-ratio:1.36986 / 1;width:auto;height:80%}
      @media (max-width:809.98px){.page .vp{height:250px;gap:16px}.page .photo1{width:80%}}
    `,
      "vp",
      "photo1",
      "photo1",
    )
    expect(css).toContain("--kniff-gap:96px;")
    expect(css).toContain(":is(.vp){--kniff-f-ar:(1.36986 / 1);")
    expect(css).toContain(
      "--kniff-ssr-first-pct:0;--kniff-ssr-first-px:calc(var(--kniff-f-sh, 0px) * var(--kniff-f-ar, 0));",
    )
    expect(css).toContain(
      "@media (max-width:809.98px){.page .vp{--kniff-vh:250px;--kniff-gap:16px;}.page .photo1{--kniff-slide-width:80%;}:is(.vp){--kniff-ssr-first-pct:0.8;--kniff-ssr-first-px:0px;}}",
    )
  })
})

describe("authored SSR group styles", () => {
  const defaultSource = `
    .page .vp { gap: 16px; width: 100%; max-width: 1000px; height: 600px; padding: 0; }
    .page .s1 { aspect-ratio: 1.36986; width: 31%; height: auto; }
    .page .s2 { aspect-ratio: .733333; width: 31%; height: auto; }
    .page .s3 { aspect-ratio: 1.36364; width: 31%; height: auto; }
    .page .s4, .page .s5, .page .s6, .page .s7, .page .s8 { aspect-ratio: 1.36364; width: 48%; height: auto; }
    @media (min-width: 810px) and (max-width: 1199.98px) { .page .vp { gap: 64px; height: 440px; } }
    @media (max-width: 809.98px) { .page .vp { height: 250px; } }
  `
  const defaultSlides = [["s1"], ["s2"], ["s3"], ["s4"], ["s5"], ["s6"], ["s7"], ["s8"]]

  it("emits exact @container thresholds for Auto grouping across breakpoints", () => {
    const css = authoredGroupCSS(defaultSource, {
      viewportSelector: '[data-kniff-viewport="v1"]',
      viewportClassName: "vp",
      slideClasses: defaultSlides,
      by: "auto",
    })
    // Base (gap 16px): 1 slide -> 2 slides at 40.79px -> last group flips to 2 slides at 387.5px -> 3 slides at 450px (and last group flips back to 1 slide)
    expect(css).toContain(
      '[data-kniff-viewport="v1"]{--kniff-ssr-first-group-width:31%;--kniff-ssr-first-group-pct:0.31;--kniff-ssr-first-group-px:0px;--kniff-ssr-last-group-width:48%;}',
    )
    expect(css).toContain(
      '@container (min-width:40.79px){[data-kniff-viewport="v1"]{--kniff-ssr-first-group-width:calc(62% + 16px);--kniff-ssr-first-group-pct:0.62;--kniff-ssr-first-group-px:16px;}}',
    )
    expect(css).toContain(
      '@container (min-width:387.5px){[data-kniff-viewport="v1"]{--kniff-ssr-last-group-width:calc(96% + 16px);}}',
    )
    expect(css).toContain(
      '@container (min-width:450px){[data-kniff-viewport="v1"]{--kniff-ssr-first-group-width:calc(93% + 32px);--kniff-ssr-first-group-pct:0.93;--kniff-ssr-first-group-px:32px;--kniff-ssr-last-group-width:48%;}}',
    )
    // Tablet (gap 64px, max-width 1000px): 3 slides never fit (needs 1821.43px > 1000px), so only 2 slides at 167.11px
    expect(css).toContain(
      '@media (min-width: 810px) and (max-width: 1199.98px){[data-kniff-viewport="v1"]{--kniff-ssr-first-group-width:31%;--kniff-ssr-first-group-pct:0.31;--kniff-ssr-first-group-px:0px;--kniff-ssr-last-group-width:48%;}@container (min-width:167.11px){[data-kniff-viewport="v1"]{--kniff-ssr-first-group-width:calc(62% + 64px);--kniff-ssr-first-group-pct:0.62;--kniff-ssr-first-group-px:64px;}}}',
    )
  })

  it("computes fixed group widths for aspect-ratio slides across breakpoints", () => {
    const source = `
      .page .vp { gap: 96px; width: 100%; max-width: 1000px; height: 600px; padding: 0; }
      .page .a { aspect-ratio: 1.5; width: auto; height: 50%; }
      .page .b { aspect-ratio: 0.5; width: auto; height: 100%; }
      @media (max-width: 809.98px) { .page .vp { gap: 16px; height: 200px; } }
    `
    const css = authoredGroupCSS(source, {
      viewportSelector: '[data-kniff-viewport="v2"]',
      viewportClassName: "vp",
      slideClasses: [["a"], ["b"], ["a"], ["b"], ["a"]],
      by: 3,
    })
    // Desktop: a=450, b=300, a=450, gaps=192 -> first=1392px; last=[b,a]=300+96+450=846px
    expect(css).toContain(
      '[data-kniff-viewport="v2"]{--kniff-ssr-first-group-width:1392px;--kniff-ssr-first-group-pct:0;--kniff-ssr-first-group-px:1392px;--kniff-ssr-last-group-width:846px;}',
    )
    // Mobile: a=150, b=100, a=150, gaps=32 -> first=432px; last=100+16+150=266px
    expect(css).toContain(
      '@media (max-width: 809.98px){[data-kniff-viewport="v2"]{--kniff-ssr-first-group-width:432px;--kniff-ssr-first-group-pct:0;--kniff-ssr-first-group-px:432px;--kniff-ssr-last-group-width:266px;}}',
    )
  })

  it("accounts for viewport padding and percentage width in @container thresholds", () => {
    const source = `
      .page .vp { gap: 20px; width: 80%; max-width: 1000px; padding: 0 40px; }
      .page .s { width: 200px; }
    `
    const css = authoredGroupCSS(source, {
      viewportSelector: '[data-kniff-viewport="v3"]',
      viewportClassName: "vp",
      slideClasses: [["s"], ["s"], ["s"]],
      by: "auto",
    })
    // 2 slides = 420px -> aMin = 419.5 -> bMin = (419.5 + 80) / 0.8 = 624.375 -> 624.38px
    // 3 slides = 640px -> aMin = 639.5 -> bMin = (639.5 + 80) / 0.8 = 899.375 -> 899.38px
    expect(css).toContain("@container (min-width:624.38px)")
    expect(css).toContain("--kniff-ssr-first-group-width:420px")
    expect(css).toContain("@container (min-width:899.38px)")
    expect(css).toContain("--kniff-ssr-first-group-width:640px")
  })

  it("skips grouping CSS for Slide By 1 and collapses zero-gap percentage fits into one rule", () => {
    expect(
      authoredGroupCSS(defaultSource, {
        viewportSelector: '[data-kniff-viewport="v1"]',
        viewportClassName: "vp",
        slideClasses: defaultSlides,
        by: 1,
      }),
    ).toBe("")

    const zeroGap = authoredGroupCSS(
      ".page .vp { gap: 0; width: 100%; } .page .s { width: 30%; }",
      {
        viewportSelector: '[data-kniff-viewport="v4"]',
        viewportClassName: "vp",
        slideClasses: [["s"], ["s"], ["s"], ["s"]],
        by: "auto",
      },
    )
    expect(zeroGap).not.toContain("@container")
    expect(zeroGap).toContain("--kniff-ssr-first-group-width:90%")
    expect(zeroGap).toContain("--kniff-ssr-last-group-width:30%")
  })
})
