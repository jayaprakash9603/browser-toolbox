import {
  Building2Icon,
  ExternalLinkIcon,
  GlobeIcon,
  Loader2Icon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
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
  useCompanyWatchlist,
  useDeleteCompanyWatchlist,
  useDiscoverCompanyCareers,
  useUpsertCompanyWatchlist,
} from './api'

export function CompanyWatchlistPanel() {
  const watchlist = useCompanyWatchlist()
  const discover = useDiscoverCompanyCareers()
  const upsert = useUpsertCompanyWatchlist()
  const remove = useDeleteCompanyWatchlist()

  const [discoverName, setDiscoverName] = useState('')
  const [discoverUrl, setDiscoverUrl] = useState('')
  const [discoverMsg, setDiscoverMsg] = useState<string | null>(null)

  const [manualName, setManualName] = useState('')
  const [manualAts, setManualAts] = useState('greenhouse')
  const [manualToken, setManualToken] = useState('')
  const [manualCareers, setManualCareers] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleDiscover = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!discoverName.trim() || !discoverUrl.trim()) return
    setErrorMsg(null)
    setDiscoverMsg(null)
    try {
      const res = await discover.mutateAsync({
        company_name: discoverName.trim(),
        domain_or_url: discoverUrl.trim(),
        save_to_watchlist: true,
      })
      setDiscoverMsg(
        res.ats_type
          ? `Detected ${res.ats_type} board (${res.board_token || res.careers_url}) · ${res.notes}`
          : res.notes,
      )
      setDiscoverName('')
      setDiscoverUrl('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Career page discovery failed')
    }
  }

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualName.trim()) return
    setErrorMsg(null)
    try {
      await upsert.mutateAsync({
        company_name: manualName.trim(),
        ats_type: manualAts === 'custom' ? undefined : manualAts,
        board_token: manualToken.trim() || undefined,
        careers_url: manualCareers.trim() || undefined,
      })
      setManualName('')
      setManualToken('')
      setManualCareers('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add company')
    }
  }

  const rows = watchlist.data ?? []

  return (
    <div className="space-y-4">
      {errorMsg ? (
        <p className="rounded-md bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          {errorMsg}
        </p>
      ) : null}
      {discoverMsg ? (
        <p className="rounded-md bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300">
          {discoverMsg}
        </p>
      ) : null}

      {/* Auto-Discover Company Career Page & ATS Board */}
      <form
        onSubmit={(e) => void handleDiscover(e)}
        className="space-y-2 rounded-lg border border-border/70 bg-card/30 p-3"
      >
        <div className="flex items-center gap-1.5">
          <GlobeIcon className="size-3.5 text-primary" aria-hidden />
          <h3 className="text-xs font-semibold">Auto-Discover Company Career Page / ATS Board</h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Enter any company website or careers URL. We inspect robots-compliant public pages to
          detect Greenhouse, Lever, Ashby, SmartRecruiters boards or schema.org JobPosting feeds.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input
            className="h-8 text-xs"
            placeholder="Company name (e.g. Stripe)"
            value={discoverName}
            onChange={(e) => setDiscoverName(e.target.value)}
          />
          <Input
            className="h-8 text-xs sm:col-span-2"
            placeholder="Website or careers URL (e.g. https://stripe.com/jobs)"
            value={discoverUrl}
            onChange={(e) => setDiscoverUrl(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          disabled={discover.isPending || !discoverName.trim() || !discoverUrl.trim()}
        >
          {discover.isPending ? (
            <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <SearchIcon className="size-3.5" aria-hidden />
          )}
          Discover & Add to Watchlist
        </Button>
      </form>

      {/* Manual Board Token Form */}
      <form
        onSubmit={(e) => void handleManualAdd(e)}
        className="space-y-2 rounded-lg border border-border/60 p-3"
      >
        <h3 className="text-xs font-semibold">Add Direct ATS Board or Career URL</h3>
        <div className="grid gap-2 sm:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Company</Label>
            <Input
              className="h-8 text-xs"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="Acme Corp"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">ATS Provider</Label>
            <Select value={manualAts} onValueChange={setManualAts}>
              <SelectTrigger size="sm" className="h-8 w-full text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="greenhouse">Greenhouse</SelectItem>
                <SelectItem value="lever">Lever</SelectItem>
                <SelectItem value="ashby">Ashby</SelectItem>
                <SelectItem value="smartrecruiters">SmartRecruiters</SelectItem>
                <SelectItem value="custom">Custom Careers URL</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Board Token / Slug</Label>
            <Input
              className="h-8 text-xs"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="e.g. stripe"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Careers URL (optional)</Label>
            <Input
              className="h-8 text-xs"
              value={manualCareers}
              onChange={(e) => setManualCareers(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          className="h-8 gap-1 text-xs"
          disabled={upsert.isPending || !manualName.trim()}
        >
          <PlusIcon className="size-3" aria-hidden />
          Add to Watchlist
        </Button>
      </form>

      {/* Watchlist Table */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold">Watched Companies ({rows.length})</h3>
        {rows.length === 0 ? (
          <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
            No companies watchlisted yet. Add Greenhouse, Lever, Ashby, SmartRecruiters boards or
            company career pages above so searches automatically pull their live openings.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {rows.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-background/80 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Building2Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="font-medium">{item.company_name}</span>
                    {item.ats_type ? (
                      <Badge variant="secondary" className="h-4 px-1.5 text-xs">
                        {item.ats_type}
                        {item.board_token ? `: ${item.board_token}` : ''}
                      </Badge>
                    ) : null}
                  </div>
                  {item.careers_url ? (
                    <a
                      href={item.careers_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      {item.careers_url}
                      <ExternalLinkIcon className="size-2.5" aria-hidden />
                    </a>
                  ) : null}
                </div>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${item.company_name}`}
                  onClick={() => void remove.mutate(item.id)}
                >
                  <Trash2Icon className="size-3.5 text-muted-foreground hover:text-destructive" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
