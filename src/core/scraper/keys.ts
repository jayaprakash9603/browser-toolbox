export const SCRAPER_PICK_KEY = 'toolbox.scraperPick'
export const SCRAPER_JOB_KEY_PREFIX = 'toolbox.scraperJob.'

export function scraperJobKey(tabId: number): string {
  return `${SCRAPER_JOB_KEY_PREFIX}${tabId}`
}
