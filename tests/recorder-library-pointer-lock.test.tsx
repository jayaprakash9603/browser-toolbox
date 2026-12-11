import { useState } from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it } from 'vitest'

import { RecordingCard, type LibraryAction } from '@/features/recorder/RecordingCard'
import type { RecordingMeta } from '@/core/recorder/types'
import i18n from '@/i18n'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { afterModalClose, releaseBodyPointerLock } from '@/shared/utils/pointerLock'

function rec(id: string, name: string): RecordingMeta {
  return {
    id,
    name,
    mimeType: 'video/webm',
    source: 'tab',
    createdAt: 1,
    durationMs: 1000,
    size: 100,
  }
}

function LibraryHarness() {
  const [items, setItems] = useState([rec('a', 'First clip'), rec('b', 'Second clip')])
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const onAction = (id: string, action: LibraryAction) => {
    if (action === 'delete') setDeleteId(id)
  }

  return (
    <I18nextProvider i18n={i18n}>
      {items.map((item) => (
        <RecordingCard
          key={item.id}
          recording={item}
          view="grid"
          selectMode={false}
          selected={false}
          onOpen={() => undefined}
          onToggleSelect={() => undefined}
          onAction={onAction}
        />
      ))}
      <ConfirmDialog
        open={Boolean(deleteId)}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Delete recording?"
        description="This removes the video from this device."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setItems((current) => current.filter((item) => item.id !== deleteId))
          setDeleteId(null)
        }}
      />
    </I18nextProvider>
  )
}

describe('recording library pointer lock', () => {
  afterEach(() => {
    cleanup()
    document.body.style.removeProperty('pointer-events')
  })

  it('clears a leftover body pointer-events lock', () => {
    document.body.style.pointerEvents = 'none'
    releaseBodyPointerLock()
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('clears the lock after a modal close frame', async () => {
    document.body.style.pointerEvents = 'none'
    afterModalClose()
    await waitFor(() => expect(document.body.style.pointerEvents).toBe(''))
  })

  it('lets you open another card menu after deleting a recording', async () => {
    const user = userEvent.setup()
    render(<LibraryHarness />)

    const menus = screen.getAllByRole('button', { name: 'More actions' })
    await user.click(menus[0])
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(document.body.style.pointerEvents).not.toBe('none'))

    const remaining = screen.getAllByRole('button', { name: 'More actions' })
    expect(remaining).toHaveLength(1)
    await user.click(remaining[0])
    expect(await screen.findByRole('menuitem', { name: 'Delete' })).toBeInTheDocument()
  })
})
