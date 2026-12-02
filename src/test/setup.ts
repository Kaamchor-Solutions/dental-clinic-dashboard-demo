import '@testing-library/jest-dom/vitest'

window.scrollTo = (() => {}) as typeof window.scrollTo
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {})
if (!window.matchMedia) {
  window.matchMedia = ((q: string) => ({
    matches: false, media: q, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}
