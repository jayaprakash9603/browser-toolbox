export interface DrawFolder {
  id: string
  name: string
  parentId: string | null
  createdAt: number
  updatedAt: number
  trashedAt: number | null
}

export interface DrawDrawing {
  id: string
  name: string
  folderId: string | null
  starred: boolean
  trashedAt: number | null
  searchText: string
  data: string
  createdAt: number
  updatedAt: number
}

export interface DrawFile {
  drawingId: string
  fileId: string
  mimeType: string
  dataUrl: string
  createdAt: number
}

export interface DrawLibraryRow {
  id: 'library'
  items: unknown[]
  updatedAt: number
}

export interface DrawMetaRow {
  id: 'meta'
  lastDrawingId: string | null
  samplesSeeded?: boolean
  /** Page URL key → drawing id for on-page overlays. */
  pageDrawings?: Record<string, string>
}

export interface DrawScenePayload {
  data: string
  searchText: string
  files: DrawFile[]
}
