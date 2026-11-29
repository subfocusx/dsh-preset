/**
 * Mobile keyboard / viewport safety for the composer.
 *
 * Chrome Android 108 and newer default to `interactive-widget=resizes-visual`:
 * the on-screen keyboard resizes only the visual viewport, while the layout
 * viewport keeps its full height. A `height: 100%` app shell therefore stays
 * behind the keyboard, and after the keyboard is dismissed the page can keep
 * the panned / scrolled geometry Chrome used to reveal the focused field — the
 * shell then ends above the display's bottom edge and appears to float.
 *
 * Opting back into `resizes-content` makes the layout viewport shrink with the
 * keyboard and grow back when it closes, so a full-height shell always ends
 * flush with the display. iOS ignores `interactive-widget`; there the fallback
 * below returns a shell that fits the viewport to scroll offset 0 once the
 * keyboard is gone, which clears the same leftover gap.
 */

const VIEWPORT_META = 'meta[name="viewport"]'
const KEYBOARD_ATTR = 'data-dsh-visual-keyboard'
/** An on-screen keyboard takes a large share of the display; smaller deltas are browser chrome. */
const KEYBOARD_MIN_SHRINK = 100

function ensureResizeContent(): void {
  const meta = document.querySelector<HTMLMetaElement>(VIEWPORT_META)
  if (meta === null) return
  const content = meta.getAttribute('content') ?? ''
  if (/interactive-widget\s*=/iu.test(content)) return
  const base = content.trim().replace(/,\s*$/u, '')
  meta.setAttribute(
    'content',
    `${base === '' ? 'width=device-width, initial-scale=1' : base}, interactive-widget=resizes-content`,
  )
}

function resetStaleOffset(): void {
  const html = document.documentElement
  // Only a shell that already fits the viewport has nothing legitimate to
  // scroll, so pulling it back to the origin cannot jump real content.
  if (html.scrollHeight > window.innerHeight + 1) return
  if (window.scrollY === 0 && window.visualViewport?.offsetTop === 0) return
  window.scrollTo({ top: 0, left: 0 })
}

export function installMobileViewportFix(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {}
  if (window.matchMedia?.('(pointer: coarse)').matches !== true) return () => {}

  ensureResizeContent()

  const viewport = window.visualViewport
  if (viewport === null || viewport === undefined) return () => {}

  let frame = 0
  const settle = (): void => {
    frame = 0
    const shrunk = viewport.height < window.innerHeight - KEYBOARD_MIN_SHRINK
    document.documentElement.toggleAttribute(KEYBOARD_ATTR, shrunk)
    if (!shrunk) resetStaleOffset()
  }
  const schedule = (): void => {
    if (frame !== 0) return
    frame = window.requestAnimationFrame(settle)
  }

  viewport.addEventListener('resize', schedule)
  viewport.addEventListener('scroll', schedule)
  settle()

  return () => {
    if (frame !== 0) window.cancelAnimationFrame(frame)
    viewport.removeEventListener('resize', schedule)
    viewport.removeEventListener('scroll', schedule)
    document.documentElement.removeAttribute(KEYBOARD_ATTR)
  }
}
