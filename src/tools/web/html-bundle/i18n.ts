import { registerToolLocale } from '@/i18n/registerToolLocale'
import { htmlBundleStrings } from '@/i18n/locales/htmlBundleEn'
import { htmlBundleCrawlStrings } from '@/i18n/locales/htmlBundleCrawlEn'

registerToolLocale(htmlBundleStrings)
registerToolLocale(htmlBundleCrawlStrings)
registerToolLocale({
  'htmlBundle.fetchingTitle': 'Fetching pages · {{done}} of {{total}}',
  'htmlBundle.fetchingHint': 'Pages appear below as each one is read.',
  'htmlBundle.detailFetch': 'Reading {{name}}',
  'htmlBundle.detailPagesNamed': 'Downloading report pages · {{done}} of {{total}} · {{name}}',
  'htmlBundle.detailAssetsNamed':
    'Fetching styles, scripts, fonts and images · {{done}} of {{total}} · {{name}}',
  'htmlBundle.phaseFetch': 'Fetch pages',
  'htmlBundle.expandProgress': 'Show progress details',
  'htmlBundle.collapseProgress': 'Hide progress details',
  'htmlBundle.readingFolder': 'Reading the report folder…',
})
