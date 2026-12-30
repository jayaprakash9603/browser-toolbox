/**
 * PDF outline export. The Mind Elixir canvas is not rasterised (no image dependency), so the PDF
 * is a text outline: indented topics with their notes. Layout, relations and colours are reported
 * as losses by `lossesFor(document, 'pdf')`.
 */
import type { MindMapDocument, MindMapTopic } from '../types'

// The built-in PDF fonts only cover WinAnsi. Anything else is written as "?" rather than garbled.
function toPdfSafe(value: string): string {
  return value.replace(/[^\t\n\r\x20-\x7e\xa0-\xff]/g, '?')
}

export async function exportMindMapPdf(document: MindMapDocument): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const left = 48
  const indentStep = 16
  const width = pdf.internal.pageSize.getWidth() - left * 2
  const bottom = pdf.internal.pageSize.getHeight() - 48
  let y = 60

  const write = (
    text: string,
    x: number,
    size: number,
    style: 'normal' | 'bold',
    color: number,
  ) => {
    pdf.setFont('helvetica', style)
    pdf.setFontSize(size)
    pdf.setTextColor(color)
    const lineHeight = size * 1.35
    const lines = pdf.splitTextToSize(toPdfSafe(text) || ' ', width - (x - left)) as string[]
    for (const line of lines) {
      if (y + lineHeight > bottom) {
        pdf.addPage()
        y = 60
      }
      pdf.text(line, x, y)
      y += lineHeight
    }
  }

  write(document.title, left, 18, 'bold', 20)
  y += 10

  const emit = (topic: MindMapTopic, depth: number) => {
    const x = left + depth * indentStep
    write(`- ${topic.text}`, x, Math.max(10, 13 - depth), depth === 0 ? 'bold' : 'normal', 20)
    if (topic.notes) write(topic.notes, x + indentStep, 9, 'normal', 110)
    topic.children.forEach((child) => emit(child, depth + 1))
  }
  emit(document.root, 0)
  return pdf.output('blob')
}
