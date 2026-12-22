import { it, expect } from 'vitest'
import { createBarcodeSvg, type BarcodeFormat } from '@/core/engines/barcode'
import { detectBarcodesWithZxing } from '@/core/engines/codes/decodeZxing'

function svgToRgba(svg: string, width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" fill="#/g)]
  for (const m of rects) {
    const x0 = Math.round(Number(m[1]))
    const x1 = Math.round(Number(m[1]) + Number(m[3]))
    const y0 = Math.round(Number(m[2]))
    const y1 = Math.round(Number(m[2]) + Number(m[4]))
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4
      data[i] = data[i + 1] = data[i + 2] = 0
    }
  }
  return { data, width, height }
}

const style = { lineColor: '#000000', background: '#ffffff', height: 72, margin: 20, moduleWidth: 2, displayValue: true, fontSize: 14 }

const cases: [BarcodeFormat, string][] = [
  ['EAN13', '5901234123457'],
  ['UPC', '03600029145'],
  ['CODE128', 'Hello-123'],
  ['CODE39', 'ABC-123'],
]

it.each(cases)('round-trips %s %s', async (format, text) => {
  const result = createBarcodeSvg(format, text, style)
  if (!result.ok) throw new Error(result.error)
  const image = svgToRgba(result.value.svg, result.value.width, result.value.height)
  const codes = await detectBarcodesWithZxing(image)
  expect(codes[0]?.data).toBe(result.value.payload)
})
