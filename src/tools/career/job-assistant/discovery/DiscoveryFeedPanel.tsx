import { BookmarkIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'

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
  useAddWatchlist,
  useCreateSavedSearch,
  useDiscoveryListings,
  useDiscoverySources,
  useRefreshSavedSearch,
  useSavedSearches,
} from './api'

export function DiscoveryFeedPanel() {
  const listings = useDiscoveryListings()
  const saved = useSavedSearches()
  const sources = useDiscoverySources()
  const createSearch = useCreateSavedSearch()
  const refreshSearch = useRefreshSavedSearch()
  const watchlist = useAddWatchlist()

  const [name, setName] = useState('My search')
  const [source, setSource] = useState('remotive')
  const [query, setQuery] = useState('developer')

  const sourceIds = sources.data?.sources ?? ['remotive', 'greenhouse', 'lever']
  const rows = listings.data ?? []

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-3">
      <section className="rounded-lg border border-border/60 bg-card/40 p-3">
        <h2 className="text-sm font-semibold">Saved search</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Pull listings from permitted public feeds (no LinkedIn scraping). Refresh to populate the feed.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <Label htmlFor="disc-name">Name</Label>
            <Input id="disc-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>Source</Label>
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger size="sm" className="w-full">
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                {sourceIds.map((id) => (
                  <SelectItem key={id} value={id}>
                    {id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="disc-query">Query</Label>
            <Input id="disc-query" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          className="mt-3"
          disabled={createSearch.isPending}
          onClick={() =>
            void createSearch.mutateAsync({ name, source, query }).then((row) =>
              refreshSearch.mutate(row.id),
            )
          }
        >
          Save & refresh
        </Button>
        {saved.data?.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {saved.data.map((item) => (
              <li key={item.id}>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  disabled={refreshSearch.isPending}
                  onClick={() => void refreshSearch.mutate(item.id)}
                >
                  <RefreshCwIcon className="size-3" aria-hidden />
                  {item.name}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="min-h-0 flex-1 overflow-auto">
        <h2 className="mb-2 text-sm font-semibold">Feed</h2>
        {listings.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading listings…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No listings yet. Create a saved search and refresh.</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-1 rounded-md border border-border/50 bg-background/80 p-3 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium leading-snug">{row.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {[row.company, row.location, row.source].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant={row.watchlisted ? 'secondary' : 'ghost'}
                    aria-label={row.watchlisted ? 'Watchlisted' : 'Add to watchlist'}
                    onClick={() => void watchlist.mutate(row.id)}
                  >
                    <BookmarkIcon className="size-3.5" aria-hidden />
                  </Button>
                </div>
                {row.url ? (
                  <a
                    href={row.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary underline-offset-2 hover:underline"
                  >
                    Open listing
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
