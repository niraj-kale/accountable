import type { Page } from '@playwright/test'

/** Text that's too faint against what's behind it: under 4.5 to 1, the usual minimum for small text. */
export function faintText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Color = [number, number, number, number]
    const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const read = (css: string): Color => {
      paint.clearRect(0, 0, 1, 1)
      paint.fillStyle = css
      paint.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data
      return [r!, g!, b!, a! / 255]
    }
    const over = ([r, g, b, a]: Color, behind: Color): Color => {
      const mix = (top: number, under: number) => top * a + under * (1 - a)
      return [mix(r, behind[0]), mix(g, behind[1]), mix(b, behind[2]), 1]
    }
    const brightness = ([r, g, b]: Color) => {
      const part = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
      return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b)
    }
    const around = (element: Element) => {
      const all: Element[] = []
      for (let e: Element | null = element; e; e = e.parentElement) all.unshift(e)
      return all
    }
    const faint = new Set<string>()
    const check = (element: Element, css: string, text: string) => {
      const parents = around(element)
      const behind = parents.reduce<Color>(
        (b, e) => over(read(getComputedStyle(e).backgroundColor), b),
        [255, 255, 255, 1],
      )
      const color = read(css)
      color[3] *= parents.reduce((seen, e) => seen * Number(getComputedStyle(e).opacity), 1)
      const [dark, light] = [brightness(over(color, behind)), brightness(behind)].sort((a, b) => a - b)
      const contrast = (light! + 0.05) / (dark! + 0.05)
      if (contrast < 4.5) faint.add(`${text.slice(0, 40)}: ${contrast.toFixed(2)}`)
    }

    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const element = texts.currentNode.parentElement!
      const text = texts.currentNode.textContent!.trim()
      if (!text || !element.checkVisibility() || element.closest('.sr-only, script, style, title')) continue
      const { color, fill } = getComputedStyle(element)
      check(element, element.closest('svg') ? fill : color, text)
    }
    for (const box of document.querySelectorAll<HTMLInputElement>('[placeholder]')) {
      if (box.placeholder) check(box, getComputedStyle(box, '::placeholder').color, `The hint "${box.placeholder}"`)
    }
    return [...faint]
  })
}
