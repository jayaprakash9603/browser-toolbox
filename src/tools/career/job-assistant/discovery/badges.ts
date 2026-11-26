export function applicationBadgeMeta(status: string): {
  label: string
  className: string
} | null {
  switch (status) {
    case 'ALREADY_APPLIED':
      return {
        label: 'Already Applied',
        className:
          'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      }
    case 'APPLICATION_IN_PROGRESS':
      return {
        label: 'In Progress',
        className: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
      }
    case 'POSSIBLY_APPLIED':
      return {
        label: 'Possibly Applied',
        className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
      }
    case 'PREVIOUSLY_REJECTED':
      return {
        label: 'Previously Rejected',
        className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
      }
    default:
      return null
  }
}
