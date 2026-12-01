import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FileTextIcon,
  HistoryIcon,
  Loader2Icon,
  PlusIcon,
  SaveIcon,
  StarIcon,
  UploadCloudIcon,
} from 'lucide-react'
import { useRef, useState } from 'react'

import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Textarea } from '@/shared/components/ui/textarea'

import {
  type DetailedResumeItem,
  useDetailedResumes,
  useExportResumeVersion,
  usePatchResumeProfile,
  useResumeVersions,
  useSaveResume,
  useSetDefaultResume,
  useUploadResumeFile,
} from './api'
import { JaSectionHeader } from './layout/JaSectionHeader'
import { JA_CARD_CLASSES, JA_PANEL_PADDING } from './layout/tokens'
import { exportResumeAsAtsPdf } from './resume/exportPdf'

export function ResumePanel() {
  const detailed = useDetailedResumes()
  const uploadFile = useUploadResumeFile()
  const patchProfile = usePatchResumeProfile()
  const setDefault = useSetDefaultResume()
  const exportVersion = useExportResumeVersion()
  const saveQuick = useSaveResume()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [uploadLabel, setUploadLabel] = useState('')
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null)
  const [showQuickForm, setShowQuickForm] = useState(false)
  const [quickLabel, setQuickLabel] = useState('Primary resume')
  const [quickSummary, setQuickSummary] = useState('')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Editable structured fields for the selected resume
  const [editSummary, setEditSummary] = useState('')
  const [editTechSkills, setEditTechSkills] = useState('')
  const [editSoftSkills, setEditSoftSkills] = useState('')
  const [editRoles, setEditRoles] = useState('')
  const [editYears, setEditYears] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [hydratedId, setHydratedId] = useState<string | null>(null)

  const items = detailed.data ?? []
  const activeResume: DetailedResumeItem | null =
    items.find((r) => r.id === selectedResumeId) ??
    items.find((r) => r.is_default) ??
    items[0] ??
    null

  const versionsQuery = useResumeVersions(activeResume?.id ?? null)

  // Sync editor state when active resume changes
  const activeKey = activeResume
    ? `${activeResume.id}:${activeResume.active_version_id ?? ''}`
    : null
  if (activeResume && activeKey && hydratedId !== activeKey) {
    setHydratedId(activeKey)
    const sp = activeResume.active_version?.structured_profile ?? {}
    setEditSummary(sp.career_summary ?? '')
    setEditTechSkills((sp.technical_skills ?? sp.skills ?? []).join(', '))
    setEditSoftSkills((sp.soft_skills ?? []).join(', '))
    setEditRoles((sp.previous_roles ?? []).join(', '))
    setEditYears(typeof sp.experience_years === 'number' ? String(sp.experience_years) : '')
    setEditLocation(sp.location ?? '')
  }

  const notify = (msg: string) => {
    setErrorMsg(null)
    setStatusMsg(msg)
    window.setTimeout(() => setStatusMsg(null), 3500)
  }

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return
    setErrorMsg(null)
    try {
      const created = await uploadFile.mutateAsync({
        file,
        label: uploadLabel.trim() || file.name.replace(/\.[^.]+$/, ''),
        setDefault: true,
        useAi: true,
      })
      setUploadLabel('')
      setSelectedResumeId(created.id)
      notify(`Uploaded & parsed "${created.label}"`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Resume upload failed')
    }
  }

  const handleSaveParsedEdits = async () => {
    if (!activeResume) return
    setErrorMsg(null)
    try {
      const yearsNum = editYears.trim() ? Number(editYears) : null
      await patchProfile.mutateAsync({
        resumeId: activeResume.id,
        patch: {
          career_summary: editSummary.trim() || null,
          technical_skills: editTechSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          soft_skills: editSoftSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          previous_roles: editRoles
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          experience_years: yearsNum !== null && !Number.isNaN(yearsNum) ? yearsNum : null,
          location: editLocation.trim() || null,
        },
      })
      notify('Saved edits as a new resume version (original preserved)')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save resume changes')
    }
  }

  if (detailed.isLoading) return <AppLoadingSkeleton variant="tool" label="Resumes" />

  const activeVersion = activeResume?.active_version ?? null
  const readability = activeVersion?.readability_report ?? {}
  const formattingRisks = readability.formatting_risks ?? []

  return (
    <div className={`mx-auto w-full max-w-[1100px] space-y-4 ${JA_PANEL_PADDING}`}>
      <div className={`${JA_CARD_CLASSES} space-y-4 p-4 md:p-6`}>
      <JaSectionHeader
        title="Resumes and versions"
        description="Upload PDF, DOCX, TXT, or Markdown resumes. Every edit or AI tailoring creates a new immutable version."
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowQuickForm((v) => !v)}
          >
            <PlusIcon className="size-3.5" aria-hidden />
            {showQuickForm ? 'Hide quick text' : 'Paste text resume'}
          </Button>
        }
      />

      {statusMsg ? (
        <p className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2Icon className="size-3.5" aria-hidden />
          {statusMsg}
        </p>
      ) : null}
      {errorMsg ? (
        <p className="rounded-md bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          {errorMsg}
        </p>
      ) : null}

      {/* Drag & Drop Resume Upload */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void handleFile(e.dataTransfer.files?.[0])
        }}
        className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
          dragging ? 'border-primary bg-primary/5' : 'border-border/70 bg-card/30'
        }`}
      >
        <UploadCloudIcon className="size-6 text-primary/80" aria-hidden />
        <p className="text-xs font-medium">
          Drag & drop PDF, DOCX, TXT, or Markdown resume here
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Input
            value={uploadLabel}
            onChange={(e) => setUploadLabel(e.target.value)}
            placeholder="Optional label (e.g. Backend 2026)"
            className="h-8 w-48 text-xs"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
            className="hidden"
            onChange={(e) => {
              void handleFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={uploadFile.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadFile.isPending ? (
              <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <UploadCloudIcon className="size-3.5" aria-hidden />
            )}
            {uploadFile.isPending ? 'Uploading & Parsing…' : 'Choose File'}
          </Button>
        </div>
      </div>

      {/* Optional Quick Paste Form */}
      {showQuickForm ? (
        <form
          className="space-y-2 rounded-lg border p-3"
          onSubmit={(event) => {
            event.preventDefault()
            void saveQuick
              .mutateAsync({ label: quickLabel.trim() || 'Resume', summary: quickSummary.trim() })
              .then(() => {
                setQuickSummary('')
                setShowQuickForm(false)
                notify('Saved text resume')
              })
          }}
        >
          <p className="text-xs font-medium">Quick Text Resume</p>
          <Input
            value={quickLabel}
            onChange={(e) => setQuickLabel(e.target.value)}
            placeholder="Label"
            className="h-8 text-xs"
          />
          <Textarea
            value={quickSummary}
            onChange={(e) => setQuickSummary(e.target.value)}
            placeholder="Paste resume summary or plain text…"
            rows={4}
            className="text-xs"
          />
          <Button type="submit" size="sm" disabled={!quickSummary.trim() || saveQuick.isPending}>
            Save Text Resume
          </Button>
        </form>
      ) : null}

      {/* Resume List Selector */}
      {items.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {items.map((item) => {
            const isSelected = activeResume?.id === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedResumeId(item.id)}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                  isSelected
                    ? 'border-primary bg-primary/10 font-medium'
                    : 'border-border/60 bg-card/40 hover:bg-muted/50'
                }`}
              >
                <FileTextIcon className="size-3.5 shrink-0 text-primary" aria-hidden />
                <span className="max-w-[160px] truncate">{item.label}</span>
                {item.is_default ? (
                  <Badge variant="secondary" className="h-4 px-1 text-xs">
                    Default
                  </Badge>
                ) : null}
                <Badge variant="outline" className="h-4 px-1 text-xs">
                  {item.parse_status}
                </Badge>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No resumes uploaded yet. Upload a PDF or DOCX to unlock AI keyword generation, match
          scoring, and tailored resume improvements.
        </p>
      )}

      {/* Selected Resume Detail + Editable Extracted Fields + Version History */}
      {activeResume ? (
        <div className="space-y-4 rounded-lg border border-border/70 bg-card/30 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">{activeResume.label}</h3>
                {activeVersion ? (
                  <Badge variant="secondary" className="text-xs">
                    v{activeVersion.version_number} · {activeVersion.source_kind}
                  </Badge>
                ) : null}
                {typeof readability.readability_score === 'number' ? (
                  <Badge variant="outline" className="text-xs">
                    ATS Readability: {Math.round(readability.readability_score)}%
                  </Badge>
                ) : null}
              </div>
              {activeResume.source_filename ? (
                <p className="text-xs text-muted-foreground">
                  Source file: {activeResume.source_filename}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!activeResume.is_default ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 text-xs"
                  disabled={setDefault.isPending}
                  onClick={() =>
                    void setDefault.mutateAsync(activeResume.id).then(() => notify('Default resume updated'))
                  }
                >
                  <StarIcon className="size-3" aria-hidden />
                  Set Default
                </Button>
              ) : null}
              {activeVersion ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    disabled={exportVersion.isPending}
                    onClick={() =>
                      void exportVersion.mutateAsync({
                        resumeId: activeResume.id,
                        versionId: activeVersion.id,
                        format: 'docx',
                        filenameBase: `${activeResume.label}-v${activeVersion.version_number}`,
                      })
                    }
                  >
                    <DownloadIcon className="size-3" aria-hidden />
                    DOCX
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    onClick={() =>
                      exportResumeAsAtsPdf(
                        activeVersion.structured_profile,
                        activeVersion.raw_text,
                        `${activeResume.label}-v${activeVersion.version_number}`,
                      )
                    }
                  >
                    <DownloadIcon className="size-3" aria-hidden />
                    PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 text-xs"
                    disabled={exportVersion.isPending}
                    onClick={() =>
                      void exportVersion.mutateAsync({
                        resumeId: activeResume.id,
                        versionId: activeVersion.id,
                        format: 'md',
                        filenameBase: `${activeResume.label}-v${activeVersion.version_number}`,
                      })
                    }
                  >
                    <DownloadIcon className="size-3" aria-hidden />
                    MD
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          {formattingRisks.length > 0 ? (
            <div className="rounded-md border border-amber-500/35 bg-amber-500/5 p-2.5 text-xs">
              <p className="flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                <AlertTriangleIcon className="size-3.5" aria-hidden />
                Parseability & Formatting Warnings
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                {formattingRisks.map((r, i) => (
                  <li key={`${r.code}-${i}`}>{r.message}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Editable Structured Profile */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold">Extracted Structured Resume Fields</p>
              <Button
                type="button"
                size="sm"
                className="h-8 gap-1 text-xs"
                disabled={patchProfile.isPending}
                onClick={() => void handleSaveParsedEdits()}
              >
                {patchProfile.isPending ? (
                  <Loader2Icon className="size-3 animate-spin" aria-hidden />
                ) : (
                  <SaveIcon className="size-3" aria-hidden />
                )}
                Save as New Version
              </Button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Technical Skills</Label>
                <Input
                  className="h-8 text-xs"
                  value={editTechSkills}
                  onChange={(e) => setEditTechSkills(e.target.value)}
                  placeholder="Python, FastAPI, React, PostgreSQL…"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Soft / Leadership Skills</Label>
                <Input
                  className="h-8 text-xs"
                  value={editSoftSkills}
                  onChange={(e) => setEditSoftSkills(e.target.value)}
                  placeholder="System Design, Mentoring, Agile…"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Previous / Target Roles</Label>
                <Input
                  className="h-8 text-xs"
                  value={editRoles}
                  onChange={(e) => setEditRoles(e.target.value)}
                  placeholder="Senior Software Engineer, Backend Developer"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Experience (yrs)</Label>
                  <Input
                    className="h-8 text-xs"
                    type="number"
                    min={0}
                    step="0.5"
                    value={editYears}
                    onChange={(e) => setEditYears(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Location</Label>
                  <Input
                    className="h-8 text-xs"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Career Summary</Label>
              <Textarea
                rows={3}
                className="text-xs"
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
              />
            </div>
          </div>

          {/* Version History */}
          {versionsQuery.data && versionsQuery.data.length > 0 ? (
            <div className="space-y-1.5 border-t border-border/50 pt-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold">
                <HistoryIcon className="size-3.5 text-muted-foreground" aria-hidden />
                Version History ({versionsQuery.data.length})
              </p>
              <ul className="space-y-1.5">
                {versionsQuery.data.map((ver) => (
                  <li
                    key={ver.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/50 bg-background/60 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">v{ver.version_number}</span>
                      <Badge variant="outline" className="h-4 px-1 text-xs">
                        {ver.source_kind}
                      </Badge>
                      {ver.is_active ? (
                        <Badge variant="secondary" className="h-4 bg-emerald-500/15 px-1 text-xs text-emerald-700 dark:text-emerald-300">
                          Active
                        </Badge>
                      ) : null}
                      <span className="text-muted-foreground">
                        {new Date(ver.created_at).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1.5 text-xs"
                        onClick={() =>
                          void exportVersion.mutateAsync({
                            resumeId: ver.resume_id,
                            versionId: ver.id,
                            format: 'docx',
                            filenameBase: `${activeResume.label}-v${ver.version_number}`,
                          })
                        }
                      >
                        DOCX
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1.5 text-xs"
                        onClick={() =>
                          exportResumeAsAtsPdf(
                            ver.structured_profile,
                            ver.raw_text,
                            `${activeResume.label}-v${ver.version_number}`,
                          )
                        }
                      >
                        PDF
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
      </div>
    </div>
  )
}
