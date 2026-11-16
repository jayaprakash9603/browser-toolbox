import { registerToolLocale } from '@/i18n/registerToolLocale'
import { allToolsViewerStrings } from '@/i18n/locales/allToolsViewerEn'

// Registered with the lazily loaded All tools catalog so the strings stay out of the side panel boot bundle.
registerToolLocale(allToolsViewerStrings)
