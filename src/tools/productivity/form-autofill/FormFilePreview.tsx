import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EyeIcon, LoaderCircleIcon } from 'lucide-react'

import { PreviewDialog } from '@/shared/components/files/PreviewDialog'
import type { FileArtifact } from '@/shared/components/files/artifact'
import { Button } from '@/shared/components/ui/button'
import { loadFormFileArtifacts } from './filePreviewModel'

export function FormFilePreview({ ids }: { ids: string[] }) {
  const { t } = useTranslation()
  const [artifacts, setArtifacts] = useState<FileArtifact[]>([])
  const [index, setIndex] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [missing, setMissing] = useState(false)

  if (ids.length === 0) return null

  const open = async () => {
    setLoading(true)
    setMissing(false)
    try {
      const loaded = await loadFormFileArtifacts(ids)
      if (loaded.length === 0) {
        setMissing(true)
        return
      }
      setArtifacts(loaded)
      setIndex(0)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="xs" onClick={() => void open()} disabled={loading}>
        {loading ? (
          <LoaderCircleIcon className="animate-spin" aria-hidden />
        ) : (
          <EyeIcon aria-hidden />
        )}
        {ids.length > 1
          ? t('formMemory.files.previewMany', { count: ids.length })
          : t('formMemory.files.preview')}
      </Button>
      {missing && (
        <span className="text-[11px] text-muted-foreground">{t('formMemory.files.missing')}</span>
      )}
      <PreviewDialog
        artifacts={artifacts}
        index={index}
        onIndexChange={setIndex}
        zipName="form-files.zip"
      />
    </div>
  )
}
