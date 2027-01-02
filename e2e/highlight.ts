/** How the rows of a list show which one the keyboard is on. */
import type { Locator } from '@playwright/test'
import { expect } from './app.ts'

interface Row {
  highlighted: boolean
  chosen: boolean
  /** 'none', or how the outline is drawn, such as '2px solid, inside'. */
  outline: string
  outlineColor: string
  /** In pixels, negative when the outline is inside the row. */
  outlineOffset: number
  /** Of the outline against the row's own fill. */
  contrast: number
  ink: string
  onInk: string
}

function measure(rows: (HTMLElement | SVGElement)[]): Row[] {
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const pixel = (...layers: string[]) => {
    paint.clearRect(0, 0, 1, 1)
    for (const layer of layers) {
      paint.fillStyle = layer
      paint.fillRect(0, 0, 1, 1)
    }
    return [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }
  const brightness = (color: number[]) => {
    const part = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
    const [r, g, b] = color.map(part)
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const token = (name: string) => {
    const color = getComputedStyle(document.documentElement).getPropertyValue(name)
    return pixel(color).join()
  }
  const [ink, onInk] = [token('--color-ink'), token('--color-on-ink')]

  return rows.map((row) => {
    const fills: string[] = []
    for (let e: Element | null = row; e; e = e.parentElement) fills.unshift(getComputedStyle(e).backgroundColor)
    const fill = pixel('white', ...fills)
    const { outlineStyle, outlineWidth, outlineOffset, outlineColor } = getComputedStyle(row)
    const drawn = outlineStyle !== 'none' && Number.parseFloat(outlineWidth) > 0
    const inside = Number.parseFloat(outlineOffset) <= -Number.parseFloat(outlineWidth)
    const line = pixel(`rgb(${fill.join()})`, outlineColor)
    const [dark, light] = [brightness(line), brightness(fill)].sort((a, b) => a - b)
    return {
      highlighted: row.hasAttribute('data-focused'),
      chosen: row.getAttribute('aria-checked') === 'true',
      outline: drawn ? `${outlineWidth} ${outlineStyle}, ${inside ? 'inside' : 'outside'}` : 'none',
      outlineColor: pixel(outlineColor).join(),
      outlineOffset: Number.parseFloat(outlineOffset),
      contrast: (light! + 0.05) / (dark! + 0.05),
      ink: ink!,
      onInk: onInk!,
    }
  })
}

/** Checks that the row the keyboard is on, and no other, is outlined so that it can be seen. */
export async function expectOutlined(rows: Locator, highlighted: Locator): Promise<void> {
  await expect(highlighted).toHaveAttribute('data-focused', 'true')
  const measured = await rows.evaluateAll(measure)
  expect(measured.filter((row) => row.highlighted)).toHaveLength(1)
  for (const row of measured) {
    if (!row.highlighted) {
      expect(row.outline, 'a row that is not highlighted').toBe('none')
      continue
    }
    const which = row.chosen ? 'the highlighted row, which is chosen' : 'the highlighted row'
    expect(row.outline, which).toBe('2px solid, inside')
    expect(row.outlineColor, `${which}: color of the outline`).toBe(row.chosen ? row.onInk : row.ink)
    expect(row.contrast, `${which}: contrast of the outline`).toBeGreaterThanOrEqual(3)
    // At the edge, its on-ink color would merge into the list behind the row, so a band of the fill goes around it
    if (row.chosen) expect(row.outlineOffset, `${which}: how far in the outline is`).toBeLessThanOrEqual(-4)
  }
}
