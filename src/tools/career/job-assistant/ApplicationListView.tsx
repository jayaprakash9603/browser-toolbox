import { type ApplicationRow } from './api'

export function ApplicationListView({
  applications,
  onSelect,
}: {
  applications: ApplicationRow[]
  onSelect: (id: string) => void
}) {
  if (applications.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">No applications yet. Quick-add a job below.</p>
  }

  return (
    <ul className="divide-y">
      {applications.map((row) => (
        <li key={row.id}>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-muted/50"
            onClick={() => onSelect(row.id)}
          >
            <span className="font-medium">{row.title ?? 'Untitled'}</span>
            <span className="text-muted-foreground">{row.status}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}