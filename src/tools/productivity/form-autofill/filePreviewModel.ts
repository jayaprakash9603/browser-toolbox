import { DEFAULT_DOCUMENT_SETTINGS } from '@/core/engines/files/document'
import { base64ToBytes } from '@/core/engines/files/inspect'
import { readDocx, readXlsx } from '@/core/engines/files/office'
import { readStoredFormFiles, type StoredFormFile } from '@/core/form-memory/files'
import type { MemoryValue } from '@/core/form-memory/model'
import {
  artifactFromBytes,
  bytesBlob,
  createArtifact,
  splitFileName,
  type FileArtifact,
} from '@/shared/components/files/artifact'

const UNPREVIEWABLE_EXTENSIONS = new Set(['doc', 'xls', 'ppt', 'pptx'])

export function fileIdsOf(value: MemoryValue | undefined): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
}

function mediaTypeOf(mime: string): 'video' | 'audio' | null {
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  return null
}

function wordArtifact(name: string, bytes: Uint8Array, mime: string): FileArtifact | null {
  try {
    const document = readDocx(bytes)
    return createArtifact({
      name,
      blob: bytesBlob(bytes, mime),
      format: 'DOCX',
      preview: { kind: 'document', blocks: document.blocks, settings: DEFAULT_DOCUMENT_SETTINGS },
      note:
        document.skippedGraphics > 0
          ? `${document.skippedGraphics} pictures or charts are not shown in this preview.`
          : undefined,
    })
  } catch {
    return null
  }
}

function spreadsheetArtifact(name: string, bytes: Uint8Array, mime: string): FileArtifact | null {
  try {
    const [first, ...others] = readXlsx(bytes)
    if (!first) return null
    return createArtifact({
      name,
      blob: bytesBlob(bytes, mime),
      format: 'XLSX',
      preview: { kind: 'table', rows: first.rows },
      note:
        others.length > 0
          ? `Sheets: ${[first, ...others].map((sheet) => sheet.name).join(', ')}. Showing ${first.name}.`
          : undefined,
    })
  } catch {
    return null
  }
}

export async function artifactFromStoredFile(file: StoredFormFile): Promise<FileArtifact> {
  const bytes = base64ToBytes(file.data).bytes
  const { ext } = splitFileName(file.name)
  const extension = ext.toLowerCase()

  const mediaType = mediaTypeOf(file.type)
  if (mediaType) {
    return createArtifact({
      name: file.name,
      blob: bytesBlob(bytes, file.type),
      format: ext.toUpperCase() || mediaType.toUpperCase(),
      preview: { kind: 'media', mediaType },
    })
  }
  if (extension === 'docx') {
    const word = wordArtifact(file.name, bytes, file.type)
    if (word) return word
  }
  if (extension === 'xlsx') {
    const sheet = spreadsheetArtifact(file.name, bytes, file.type)
    if (sheet) return sheet
  }
  if (UNPREVIEWABLE_EXTENSIONS.has(extension)) {
    return createArtifact({
      name: file.name,
      blob: bytesBlob(bytes, file.type),
      format: ext.toUpperCase(),
      preview: { kind: 'binary' },
      note: 'Older Office formats cannot be previewed here. Download the file to open it in its app.',
    })
  }
  return artifactFromBytes(file.name, bytes)
}

export async function loadFormFileArtifacts(ids: readonly string[]): Promise<FileArtifact[]> {
  const files = await readStoredFormFiles(ids)
  return Promise.all(files.map(artifactFromStoredFile))
}
