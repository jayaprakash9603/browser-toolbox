import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { AdminDataTable, AdminTablePager } from '@/features/admin-console/AdminDataTable'
import { AdminError, AdminPageHeader, AdminStatusPill, healthTone } from '@/features/admin-console/AdminUi'
import { AdminUserAvatar } from '@/features/admin-console/AdminUserAvatar'
import { buildCollectionQuery, toggleSort } from '@/features/admin-console/collectionQuery'
import { formatAdminDate } from '@/features/admin-console/format'
import { useAdminRequest } from '@/features/admin-console/useAdminRequest'
import type { AdminUser, Page } from '@/features/admin-console/types'
import { AppLoadingSkeleton } from '@/shared/components/AppLoadingSkeleton'
import { Button } from '@/shared/components/ui/button'
import { Checkbox } from '@/shared/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/shared/components/ui/sheet'

export function UsersPanel() {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [role, setRole] = useState('all')
  const [verified, setVerified] = useState('all')
  const [sort, setSort] = useState('-created_at')
  const [selected, setSelected] = useState<AdminUser | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)

  const queryKey = useMemo(
    () => ['admin', 'users', { q, status, role, verified, sort }] as const,
    [q, role, sort, status, verified],
  )

  const list = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      admin<Page<AdminUser>>(
        `/users?${buildCollectionQuery({
          limit: 25,
          cursor: pageParam,
          sort,
          q,
          filters: {
            'filter[status][eq]': status === 'all' ? undefined : status,
            'filter[role][eq]': role === 'all' ? undefined : role,
            'filter[verified][eq]': verified === 'all' ? undefined : verified,
          },
        })}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.has_more ? last.page.next_cursor ?? undefined : undefined),
  })

  const rows = list.data?.pages.flatMap((page) => page.data) ?? []
  const lastPage = list.data?.pages.at(-1)

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })

  if (list.isLoading) return <AppLoadingSkeleton variant="settings" label={t('admin.users.title')} />
  if (list.isError) {
    return <AdminError message={(list.error as Error).message} onRetry={() => void list.refetch()} />
  }

  return (
    <div>
      <AdminPageHeader
        title={t('admin.users.title')}
        description={t('admin.users.description')}
        action={
          <Button type="button" onClick={() => setInviteOpen(true)}>
            {t('admin.users.invite')}
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={t('admin.users.search')}
          className="max-w-xs"
          aria-label={t('admin.search')}
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-36" aria-label={t('admin.users.filterStatus')}>
            <SelectValue placeholder={t('admin.users.filterStatus')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('admin.filterAll')}</SelectItem>
            <SelectItem value="active">{t('admin.status.active')}</SelectItem>
            <SelectItem value="suspended">{t('admin.status.suspended')}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-32" aria-label={t('admin.users.filterRole')}>
            <SelectValue placeholder={t('admin.users.filterRole')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('admin.filterAll')}</SelectItem>
            <SelectItem value="user">{t('admin.users.roleUser')}</SelectItem>
            <SelectItem value="admin">{t('admin.users.roleAdmin')}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={verified} onValueChange={setVerified}>
          <SelectTrigger className="w-32" aria-label={t('admin.users.filterVerified')}>
            <SelectValue placeholder={t('admin.users.filterVerified')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('admin.filterAll')}</SelectItem>
            <SelectItem value="true">{t('admin.yes')}</SelectItem>
            <SelectItem value="false">{t('admin.no')}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <AdminDataTable
        columns={[
          {
            id: 'email',
            header: t('admin.users.colUser'),
            sortable: true,
            cell: (row) => (
              <div className="flex min-w-0 items-center gap-2">
                <AdminUserAvatar user={row} />
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.display_name || row.email}</p>
                  {row.display_name ? (
                    <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                  ) : null}
                </div>
              </div>
            ),
          },
          {
            id: 'status',
            header: t('admin.users.colStatus'),
            cell: (row) => (
              <AdminStatusPill tone={healthTone(row.status)}>
                {row.status === 'active' ? t('admin.status.active') : t('admin.status.suspended')}
              </AdminStatusPill>
            ),
          },
          {
            id: 'roles',
            header: t('admin.users.colRoles'),
            cell: (row) => row.roles.join(', '),
          },
          {
            id: 'verified',
            header: t('admin.users.colVerified'),
            cell: (row) => (row.verified ? t('admin.yes') : t('admin.no')),
          },
          {
            id: 'last_login_at',
            header: t('admin.users.colLastLogin'),
            className: 'font-mono text-xs',
            cell: (row) => formatAdminDate(row.last_login_at) || t('admin.never'),
          },
          {
            id: 'created_at',
            header: t('admin.users.colCreated'),
            sortable: true,
            className: 'font-mono text-xs',
            cell: (row) => formatAdminDate(row.created_at) || '—',
          },
          {
            id: 'actions',
            header: t('admin.users.colActions'),
            cell: (row) => (
              <Button type="button" variant="outline" size="xs" onClick={() => setSelected(row)}>
                {t('admin.users.manage')}
              </Button>
            ),
          },
        ]}
        rows={rows}
        sort={sort}
        onSort={(field) => setSort((current) => toggleSort(current, field))}
        empty={t('admin.empty')}
        footer={
          <AdminTablePager
            count={rows.length}
            hasMore={Boolean(lastPage?.page.has_more)}
            loading={list.isFetchingNextPage}
            onMore={() => void list.fetchNextPage()}
          />
        }
      />
      <UserDrawer
        user={selected}
        onClose={() => setSelected(null)}
        onChanged={async (next) => {
          setSelected(next)
          await invalidate()
        }}
      />
      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onInvited={() => void invalidate()}
      />
    </div>
  )
}

function InviteDialog({
  open,
  onOpenChange,
  onInvited,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onInvited: () => void
}) {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'user' | 'admin'>('user')
  const [error, setError] = useState<string | null>(null)
  const invite = useMutation({
    mutationFn: () =>
      admin('/users/invite', {
        method: 'POST',
        json: { email, roles: [role] },
        stepUp: true,
      }),
    onSuccess: () => {
      setEmail('')
      setRole('user')
      onOpenChange(false)
      onInvited()
    },
    onError: (caught) => setError((caught as Error).message),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    invite.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>{t('admin.users.inviteTitle')}</DialogTitle>
            <DialogDescription>{t('admin.users.inviteBody')}</DialogDescription>
          </DialogHeader>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor="admin-invite-email">{t('admin.users.inviteEmail')}</Label>
            <Input
              id="admin-invite-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label>{t('admin.users.inviteRole')}</Label>
            <Select value={role} onValueChange={(value) => setRole(value as 'user' | 'admin')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user">{t('admin.users.roleUser')}</SelectItem>
                <SelectItem value="admin">{t('admin.users.roleAdmin')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('admin.cancel')}
            </Button>
            <Button type="submit" disabled={invite.isPending}>
              {invite.isPending ? t('admin.users.inviting') : t('admin.users.sendInvite')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function UserDrawer({
  user,
  onClose,
  onChanged,
}: {
  user: AdminUser | null
  onClose: () => void
  onChanged: (user: AdminUser | null) => Promise<void>
}) {
  const { t } = useTranslation()
  const { admin } = useAdminRequest()
  const [status, setStatus] = useState(user?.status ?? 'active')
  const [adminRole, setAdminRole] = useState(user?.roles.includes('admin') ?? false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    setStatus(user.status)
    setAdminRole(user.roles.includes('admin'))
    setError(null)
  }, [user])

  const open = Boolean(user)
  const current = user

  const run = async (task: () => Promise<AdminUser | null>) => {
    if (!current) return
    setBusy(true)
    setError(null)
    try {
      const next = await task()
      await onChanged(next)
      if (!next) onClose()
    } catch (caught) {
      setError((caught as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <SheetContent side="right" className="w-[min(25rem,100%)] overflow-y-auto">
        {current ? (
          <>
            <SheetHeader>
              <SheetTitle>{current.display_name || current.email}</SheetTitle>
              <SheetDescription className="font-mono text-[11px]">{current.id}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-4 px-4 py-4">
              <div className="flex items-center gap-3">
                <AdminUserAvatar user={current} className="size-12 text-sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{current.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('admin.users.colLastLogin')}: {formatAdminDate(current.last_login_at) || t('admin.never')}
                  </p>
                </div>
              </div>
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
              <div className="flex flex-col gap-2">
                <Label>{t('admin.users.colStatus')}</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">{t('admin.status.active')}</SelectItem>
                    <SelectItem value="suspended">{t('admin.status.suspended')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={adminRole} onCheckedChange={(value) => setAdminRole(value === true)} />
                {t('admin.users.roleAdmin')}
              </label>
              {current.must_change_password ? (
                <p className="text-xs text-muted-foreground">{t('admin.users.mustChangePassword')}</p>
              ) : null}
              {current.locked_until ? (
                <p className="text-xs text-muted-foreground">
                  {t('admin.users.lockedUntil', { date: formatAdminDate(current.locked_until) })}
                </p>
              ) : null}
            </div>
            <SheetFooter className="flex-col items-stretch">
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    admin<AdminUser>(`/users/${current.id}`, {
                      method: 'PATCH',
                      json: {
                        status,
                        roles: adminRole ? ['user', 'admin'] : ['user'],
                      },
                      stepUp: true,
                    }),
                  )
                }
              >
                {busy ? t('admin.users.saving') : t('admin.users.saveChanges')}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void run(async () => {
                  await admin(`/users/${current.id}/password-reset`, { method: 'POST', stepUp: false })
                  return current
                })}
              >
                {t('admin.users.sendReset')}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void run(async () => {
                  await admin(`/users/${current.id}/revoke-sessions`, { method: 'POST', stepUp: true })
                  return current
                })}
              >
                {t('admin.users.revokeSessions')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm(t('admin.users.deleteConfirm'))) return
                  void run(async () => {
                    await admin(`/users/${current.id}`, { method: 'DELETE', stepUp: true })
                    return null
                  })
                }}
              >
                {t('admin.users.delete')}
              </Button>
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
