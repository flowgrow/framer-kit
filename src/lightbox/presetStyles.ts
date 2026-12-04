// GitHub mirror: https://github.com/flowgrow/framer-kit/blob/main/src/lightbox/presetStyles.ts — follow AGENTS.md and verify both copies before publishing.
// Adapted from Ramka’s default CSS preset: https://ramka-docs.vercel.app/presets/default
export const ramkaPresetCSS = `
.kniff-ramka-lb-portal {
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  --lightbox-vt-duration: 160ms;
  --lb-ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
}
.kniff-ramka-lb-trigger {
  font: inherit;
  color: inherit;
  appearance: none;
  cursor: pointer;
}
.kniff-ramka-lb-trigger:focus {
  outline: none;
}
.kniff-ramka-lb-trigger:focus-visible {
  outline: 2px solid #3b82f6;
  outline-offset: 2px;
}
.kniff-ramka-lb-backdrop {
  position: fixed;
  inset: 0;
  opacity: 0;
  background-color: #fff;
  transition: opacity var(--lightbox-pull-snap-duration, var(--lightbox-vt-duration, 360ms))
    var(--lightbox-pull-snap-easing, var(--lb-ease-out-expo));
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-backdrop {
  background-color: #000;
}
@starting-style {
  .kniff-ramka-lb-backdrop[data-open] {
    opacity: 0;
  }
}
.kniff-ramka-lb-backdrop[data-open] {
  opacity: calc(1 - var(--lightbox-pull-progress, 0) * 0.6);
}
.kniff-ramka-lb-backdrop[data-pulling] {
  transition: none;
}
.kniff-ramka-lb-content {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  overscroll-behavior: contain;
  outline: none;
  opacity: 0;
  transition: opacity var(--lightbox-vt-duration, 360ms) var(--lb-ease-out-expo);
  --lb-inset-top: calc(4rem + env(safe-area-inset-top, 0px));
  --lb-inset-bottom: calc(4rem + env(safe-area-inset-bottom, 0px));
  --lb-inset-inline: 0px;
}
@media (min-width: 768px) {
  .kniff-ramka-lb-content {
    --lb-inset-top: calc(4.5rem + env(safe-area-inset-top, 0px));
    --lb-inset-bottom: calc(8.625rem + env(safe-area-inset-bottom, 0px));
    --lb-inset-inline: 3rem;
  }
  .kniff-ramka-lb-content-solo {
    --lb-inset-bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px));
  }
  .kniff-ramka-lb-content-snug {
    --lb-inset-inline: 2rem;
  }
}
.kniff-ramka-lb-content[data-open] {
  opacity: 1;
}
@starting-style {
  .kniff-ramka-lb-content[data-open] {
    opacity: 0;
  }
}
.kniff-ramka-lb-slides {
  flex: 1;
  gap: 1.25rem;
  scrollbar-width: none;
}
.kniff-ramka-lb-slides::-webkit-scrollbar {
  display: none;
}
@media (min-width: 768px) {
  .kniff-ramka-lb-slides {
    gap: 0;
  }
}
.kniff-ramka-lb-slide {
  flex: 0 0 100%;
  min-width: 100%;
  height: 100%;
  padding-top: var(--lb-inset-top);
  padding-bottom: var(--lb-inset-bottom);
  padding-inline: var(--lb-inset-inline);
}
.kniff-ramka-lb-content-snug .kniff-ramka-lb-slide {
  padding-inline: 0;
}
[data-kniff-lightbox-content-box] > *,
[data-kniff-lightbox-thumbnail-content] > * {
  box-sizing: border-box;
  width: 100% !important;
  height: 100% !important;
  min-width: 0 !important;
  min-height: 0 !important;
  max-width: 100% !important;
  max-height: 100% !important;
}
.kniff-ramka-lb-media {
  overflow: hidden;
}
@media (min-width: 768px) {
  .kniff-ramka-lb-media {
    border-radius: 0.5rem;
  }
  .kniff-ramka-lb-media::after {
    content: '';
    pointer-events: none;
    position: absolute;
    inset: 0;
    z-index: 10;
    border-radius: inherit;
    box-shadow: inset 0 0 0 0.5px rgb(0 0 0 / 0.1);
  }
  :is(.dark, [data-theme='dark']) .kniff-ramka-lb-media::after {
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.12);
  }
}
.kniff-ramka-lb-media img {
  user-select: none;
  -webkit-user-select: none;
}
.kniff-ramka-lb-slides-snug {
  --lb-snug-gap: 1.25rem;
  --lb-snug-width-start: min(
    calc(100cqw - 2 * var(--lb-inset-inline)),
    calc((100cqh - var(--lb-inset-top) - var(--lb-inset-bottom)) * var(--lb-snug-ratio-start, 1))
  );
  --lb-snug-width-end: min(
    calc(100cqw - 2 * var(--lb-inset-inline)),
    calc((100cqh - var(--lb-inset-top) - var(--lb-inset-bottom)) * var(--lb-snug-ratio-end, 1))
  );
  gap: var(--lb-snug-gap);
}
.kniff-ramka-lb-content-snug .kniff-ramka-lb-slide-snug {
  --lb-snug-width: min(
    calc(100cqw - 2 * var(--lb-inset-inline)),
    calc((100cqh - var(--lb-inset-top) - var(--lb-inset-bottom)) * var(--lb-snug-ratio))
  );
  z-index: 0;
}
@media (min-width: 768px) {
  .kniff-ramka-lb-content-snug .kniff-ramka-lb-slide-snug {
    flex: 0 0 auto;
    min-width: 0;
    width: var(--lb-snug-width);
  }
  .kniff-ramka-lb-slides-snug::before,
  .kniff-ramka-lb-slides-snug::after {
    content: '';
    pointer-events: none;
  }
  .kniff-ramka-lb-slides-snug::before {
    flex: 0 0 calc((100cqw - var(--lb-snug-width-start)) / 2 - var(--lb-snug-gap));
  }
  .kniff-ramka-lb-slides-snug::after {
    flex: 0 0 calc((100cqw - var(--lb-snug-width-end)) / 2 - var(--lb-snug-gap));
  }
}
.kniff-ramka-lb-slide-snug [data-ramka-item] {
  transition: opacity var(--lightbox-pull-snap-duration, 500ms)
    var(--lightbox-pull-snap-easing, var(--lb-ease-out-expo));
}
.kniff-ramka-lb-content:is([data-pulling], [data-zoomed], [data-pull-dismissing]) .kniff-ramka-lb-slide-snug [data-ramka-item]:not([data-active]) {
  --lb-neighbor-dim: max(var(--lightbox-pull-progress, 0), var(--lightbox-zoom-progress, 0));
  opacity: calc(1 - var(--lightbox-pull-progress, 0) * 0.85);
  filter: opacity(calc(1 - var(--lb-neighbor-dim))) blur(calc(var(--lb-neighbor-dim) * 6px));
}
.kniff-ramka-lb-content[data-pulling] .kniff-ramka-lb-slide-snug [data-ramka-item] {
  transition: none;
}
.kniff-ramka-lb-content[data-zoomed] .kniff-ramka-lb-slide-snug:has([data-ramka-item][data-active]) {
  z-index: 1;
}
.kniff-ramka-lb-chrome-gesture-hide {
  opacity: 1;
  visibility: visible;
  transition:
    opacity 200ms,
    visibility 0s linear 0s;
}
@starting-style {
  .kniff-ramka-lb-chrome-gesture-hide {
    opacity: 0;
  }
}
.kniff-ramka-lb-content:is([data-pulling], [data-pull-dismissing]) .kniff-ramka-lb-chrome-gesture-hide,
.kniff-ramka-lb-content[data-zoomed] .kniff-ramka-lb-bottom {
  opacity: 0;
  visibility: hidden;
  transition:
    opacity 200ms,
    visibility 0s linear 200ms;
}
@media (max-width: 767px) {
  .kniff-ramka-lb-content[data-zoomed] .kniff-ramka-lb-top-right {
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 200ms,
      visibility 0s linear 200ms;
  }
}
.kniff-ramka-lb-top-right {
  position: absolute;
  inset-inline-end: 0.75rem;
  top: calc(0.75rem + env(safe-area-inset-top, 0px));
  z-index: 1;
  display: flex;
  gap: 0.5rem;
}
.kniff-ramka-lb-bottom {
  pointer-events: none;
  position: absolute;
  inset-inline: 0;
  bottom: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding-inline: 0.75rem;
  padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
}
.kniff-ramka-lb-bottom-solo {
  justify-content: center;
  min-height: var(--lb-inset-bottom);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
.kniff-ramka-lb-caption-group {
  display: flex;
  max-width: 100%;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.kniff-ramka-lb-caption {
  pointer-events: auto;
  -webkit-user-select: text;
  user-select: text;
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.25;
  color: #171717;
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-caption {
  color: #fafafa;
}
.kniff-ramka-lb-control {
  display: inline-flex;
  height: 2.25rem;
  width: 2.25rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  border: 1px solid rgb(0 0 0 / 0.2);
  background: rgb(255 255 255 / 0.55);
  color: #171717;
  box-shadow:
    0 0.5px 1px rgb(0 0 0 / 0.12),
    0 1px 2px rgb(0 0 0 / 0.08),
    inset 0 0.5px 0 rgb(255 255 255 / 0.65);
  -webkit-backdrop-filter: blur(40px) saturate(1.5);
  backdrop-filter: blur(40px) saturate(1.5);
  transition:
    background-color 150ms ease-out,
    box-shadow 150ms ease-out,
    transform 150ms ease-out,
    opacity 150ms ease-out,
    color 150ms ease-out;
  cursor: pointer;
}
.kniff-ramka-lb-control:hover {
  background-image: linear-gradient(rgb(0 0 0 / 0.05), rgb(0 0 0 / 0.05));
}
.kniff-ramka-lb-control:active {
  transform: scale(0.96);
  background-image: linear-gradient(rgb(0 0 0 / 0.09), rgb(0 0 0 / 0.09));
}
.kniff-ramka-lb-control:focus {
  outline: none;
}
.kniff-ramka-lb-control:focus-visible {
  box-shadow:
    0 0 0 2px rgb(0 0 0 / 0.25),
    0 0.5px 1px rgb(0 0 0 / 0.12),
    0 1px 2px rgb(0 0 0 / 0.08),
    inset 0 0.5px 0 rgb(255 255 255 / 0.65);
}
.kniff-ramka-lb-control:disabled {
  cursor: not-allowed;
  opacity: 0.3;
}
.kniff-ramka-lb-control:disabled:active {
  transform: none;
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control {
  border-color: rgb(255 255 255 / 0.25);
  background: rgb(23 23 23 / 0.45);
  color: #fff;
  box-shadow:
    0 0 0 0.5px #000,
    0 0.5px 1px rgb(0 0 0 / 0.45),
    0 1px 2px rgb(0 0 0 / 0.35),
    inset 0 0.5px 0 rgb(255 255 255 / 0.14);
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control:hover {
  background-image: linear-gradient(rgb(255 255 255 / 0.08), rgb(255 255 255 / 0.08));
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control:active {
  background-image: linear-gradient(rgb(255 255 255 / 0.12), rgb(255 255 255 / 0.12));
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control:focus-visible {
  box-shadow:
    0 0 0 2px rgb(255 255 255 / 0.4),
    0 0 0 0.5px #000,
    0 0.5px 1px rgb(0 0 0 / 0.45),
    0 1px 2px rgb(0 0 0 / 0.35),
    inset 0 0.5px 0 rgb(255 255 255 / 0.14);
}
.kniff-ramka-lb-control-group {
  display: inline-flex;
  align-items: stretch;
  border-radius: 9999px;
  border: 1px solid rgb(0 0 0 / 0.2);
  background: rgb(255 255 255 / 0.55);
  box-shadow:
    0 0.5px 1px rgb(0 0 0 / 0.12),
    0 1px 2px rgb(0 0 0 / 0.08),
    inset 0 0.5px 0 rgb(255 255 255 / 0.65);
  -webkit-backdrop-filter: blur(40px) saturate(1.5);
  backdrop-filter: blur(40px) saturate(1.5);
  overflow: hidden;
}
.kniff-ramka-lb-control-group .kniff-ramka-lb-control {
  position: relative;
  width: 2.25rem;
  height: auto;
  border: 0;
  border-radius: 0;
  background-color: transparent;
  box-shadow: none;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.kniff-ramka-lb-control-group .kniff-ramka-lb-control:active {
  transform: none;
}
.kniff-ramka-lb-control-group .kniff-ramka-lb-control:focus-visible {
  box-shadow: inset 0 0 0 2px rgb(0 0 0 / 0.25);
}
.kniff-ramka-lb-control-group .kniff-ramka-lb-control + .kniff-ramka-lb-control::before {
  content: '';
  position: absolute;
  inset-inline-start: 0;
  top: 22%;
  bottom: 22%;
  width: 1px;
  background: rgb(0 0 0 / 0.15);
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control-group {
  border-color: rgb(255 255 255 / 0.25);
  background: rgb(23 23 23 / 0.45);
  box-shadow:
    0 0 0 0.5px #000,
    0 0.5px 1px rgb(0 0 0 / 0.45),
    0 1px 2px rgb(0 0 0 / 0.35),
    inset 0 0.5px 0 rgb(255 255 255 / 0.14);
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control-group .kniff-ramka-lb-control {
  border: 0;
  background-color: transparent;
  box-shadow: none;
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control-group .kniff-ramka-lb-control:focus-visible {
  box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.4);
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-control-group .kniff-ramka-lb-control + .kniff-ramka-lb-control::before {
  background: rgb(255 255 255 / 0.2);
}
@media (max-width: 767px) {
  .kniff-ramka-lb-control-md {
    display: none;
  }
}
.kniff-ramka-lb-control svg {
  display: block;
  width: 1rem;
  height: 1rem;
}
.kniff-ramka-lb-control[aria-label='Close'] svg,
.kniff-ramka-lb-control-layout svg {
  width: 1.125rem;
  height: 1.125rem;
}
.kniff-ramka-lb-thumbnail-strip {
  --lb-thumb-size: 4.5rem;
  --lb-strip-fade: 40px;
  --lb-strip-mask: linear-gradient(
    to right,
    rgb(0 0 0 / 0) 0,
    rgb(0 0 0 / 0.156) calc(var(--lb-strip-fade) * 0.25),
    rgb(0 0 0 / 0.5) calc(var(--lb-strip-fade) * 0.5),
    rgb(0 0 0 / 0.844) calc(var(--lb-strip-fade) * 0.75),
    #000 var(--lb-strip-fade),
    #000 calc(100% - var(--lb-strip-fade)),
    rgb(0 0 0 / 0.844) calc(100% - var(--lb-strip-fade) * 0.75),
    rgb(0 0 0 / 0.5) calc(100% - var(--lb-strip-fade) * 0.5),
    rgb(0 0 0 / 0.156) calc(100% - var(--lb-strip-fade) * 0.25),
    rgb(0 0 0 / 0) 100%
  );
  pointer-events: auto;
  align-self: stretch;
  width: 100%;
  min-width: 0;
  padding-block: 0.3125rem;
  -webkit-mask-image: var(--lb-strip-mask);
  mask-image: var(--lb-strip-mask);
}
@media (max-width: 767px) {
  .kniff-ramka-lb-thumbnail-strip-desktop {
    display: none;
  }
}
.kniff-ramka-lb-thumbnail-strip [data-ramka-thumbnail-strip-track] {
  display: flex;
  width: max-content;
  gap: 0.625rem;
  align-items: center;
}
.kniff-ramka-lb-thumbnail-strip [role='tab'] {
  box-sizing: border-box;
  position: relative;
  display: block;
  width: var(--lb-thumb-size);
  height: var(--lb-thumb-size);
  flex-shrink: 0;
  overflow: hidden;
  margin: 0;
  border: 0;
  border-radius: 0.5rem;
  padding: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}
[data-kniff-lightbox-thumbnail-content] {
  display: block;
  position: relative;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.kniff-ramka-lb-thumbnail-strip [role='tab'] img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.kniff-ramka-lb-thumbnail-strip-indicator {
  position: absolute;
  left: 50%;
  top: 50%;
  box-sizing: border-box;
  width: calc(var(--lb-thumb-size) + 10px);
  height: calc(var(--lb-thumb-size) + 10px);
  border-radius: calc(0.5rem + 3px);
  border: 2px solid #000;
  pointer-events: none;
  transform: translate(-50%, -50%);
}
:is(.dark, [data-theme='dark']) .kniff-ramka-lb-thumbnail-strip-indicator {
  border-color: #fff;
}
.kniff-ramka-lb-slide { box-sizing: border-box; }
.kniff-ramka-lb-control { padding: 0; }
@media (prefers-reduced-motion: no-preference) {
  [data-kniff-lightbox-custom] { animation: kniff-lightbox-content-in 180ms ease-out both; }
  @keyframes kniff-lightbox-content-in {
    from { opacity: 0; transform: scale(.98); }
  }
}
`
