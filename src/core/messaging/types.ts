import type { CrawlOptions, CrawlProgress } from '@/core/engines/htmlArchive/crawl'
import type { BundlePhase, BundleStats, HtmlBundleJobRequest } from '@/core/htmlBundleJob'

export type ExtensionMessage =
  | { type: 'CONTENT_SCRIPT_PING' }
  | { type: 'GET_SELECTED_ELEMENT' }
  | { type: 'EXTRACT_PAGE_LINKS' }
  | { type: 'OPEN_TOOL'; toolId: string }
  | { type: 'OPEN_COMMAND_PALETTE' }
  | { type: 'CLIPBOARD_CAPTURE_REQUEST' }
  | { type: 'CLIPBOARD_WATCH'; active: boolean }
  | {
      type: 'CLIPBOARD_CAPTURED'
      text?: string
      image?: { mime?: string; dataUrl: string }
      imageUrls?: string[]
    }
  | { type: 'CLIPBOARD_IMAGE_GET'; id: string }
  | { type: 'CLIPBOARD_PANEL_MUTATE'; op: 'delete' | 'pin'; id: string; pinned?: boolean }
  | { type: 'CONTEXT_MENU_ACTION'; actionId: string; selectionText?: string }
  | { type: 'PICK_ELEMENT_START' }
  | { type: 'PICK_ELEMENT_CANCEL' }
  | {
      type: 'SELECTOR_STUDIO_HIGHLIGHT'
      kind: 'css' | 'xpath'
      expression: string
      identityPath?: string
    }
  | { type: 'SELECTOR_STUDIO_CLEAR' }
  | { type: 'GET_PAGE_INFO' }
  | { type: 'GET_SEO_DATA' }
  | { type: 'SEO_HIGHLIGHT'; kind: import('@/core/engines/seo/types').SeoHighlightKind }
  | { type: 'SEO_CLEAR_HIGHLIGHT' }
  | { type: 'SCAN_PAGE_IMAGES' }
  | { type: 'GET_STORAGE_SNAPSHOT' }
  | {
      type: 'STORAGE_WRITE'
      area: 'local' | 'session'
      op: 'set' | 'remove' | 'clear' | 'merge'
      key?: string
      value?: string
      entries?: Record<string, string>
    }
  | {
      type: 'START_IMAGE_DOWNLOAD_JOB'
      tabId: number
      pageUrl: string
      pageTitle: string
      mode: 'files' | 'zip'
      subfolder: string
      filenameTemplate: string
      zipFileName?: string
      /** Text files (e.g. a links manifest) added to the ZIP root; ignored in files mode. */
      zipExtraFiles?: { name: string; text: string }[]
      items: { url: string }[]
    }
  | { type: 'CANCEL_IMAGE_DOWNLOAD_JOB'; jobId: string }
  | { type: 'OFFSCREEN_ZIP_FROM_BYTES'; buildId: string; base64: string }
  | { type: 'CAPTURE_VISIBLE'; windowId?: number }
  | {
      type: 'SCAN_HTML_BUNDLE'
      htmlOnly?: boolean
      sameFolderOnly?: boolean
    }
  | {
      type: 'BUILD_HTML_BUNDLE'
      buildId: string
      includeCurrent: boolean
      selectedResolvedUrls: string[]
      includeAssets: boolean
      maxPages?: number
      maxBytes?: number
      crawl?: CrawlOptions
    }
  | { type: 'READ_HTML_BUNDLE_CHUNK'; buildId: string; index: number }
  | {
      type: 'HTML_BUNDLE_PROGRESS'
      buildId: string
      phase: BundlePhase
      done: number
      total: number
      crawl?: CrawlProgress
      current?: string
    }
  | {
      type: 'HTML_BUNDLE_READY'
      buildId: string
      stats: BundleStats
      size: number
      chunkCount: number
    }
  | { type: 'HTML_BUNDLE_FAILED'; buildId: string; error: string }
  | { type: 'CANCEL_HTML_BUNDLE'; buildId: string }
  | {
      type: 'START_HTML_BUNDLE_JOB'
      tabId: number
      pageUrl: string
      pageTitle: string
      fileName: string
      pageCount: number
      request: HtmlBundleJobRequest
    }
  | { type: 'CANCEL_HTML_BUNDLE_JOB'; jobId: string }
  | { type: 'STOP_HTML_BUNDLE_CRAWL'; buildId: string }
  | { type: 'STOP_HTML_BUNDLE_JOB'; jobId: string }
  | { type: 'OFFSCREEN_BUNDLE_CHUNK'; buildId: string; base64: string }
  | { type: 'OFFSCREEN_BUNDLE_FINALIZE'; buildId: string }
  | { type: 'OFFSCREEN_BUNDLE_RELEASE'; buildId: string }
  | { type: 'ADBLOCK_GET_TAB_STATS'; tabId?: number }
  | { type: 'ADBLOCK_RELOAD_TAB'; tabId?: number }
  | { type: 'ADBLOCK_COSMETIC_REPORT'; hidden?: number; youtube?: number }
  | { type: 'ADBLOCK_RESET_TOTALS' }
  | { type: 'ADBLOCK_REFRESH_LISTS' }
  | { type: 'PROTECTION_REPORT'; category: string; host: string; source?: string }
  | { type: 'PROTECTION_GET_STATS' }
  | { type: 'PROTECTION_PROCEED_ONCE'; url: string }
  | { type: 'PROTECTION_TRUST_SITE'; host: string }
  | { type: 'PROTECTION_RESET_STATS' }
  | { type: 'PROTECTION_GESTURE'; host?: string }
  | { type: 'PROTECTION_DOWNLOAD_DECISION'; id: number; keep: boolean }
  | { type: 'PROTECTION_ALLOW_OPENED_TAB'; url: string }
  | { type: 'PROTECTION_REDIRECT_META' }
  | { type: 'PROTECTION_REDIRECT_GET_LOG' }
  | { type: 'PROTECTION_REDIRECT_REPORT_FP'; logId: string }
  | { type: 'YT_SPONSOR_SEGMENTS'; videoId: string; categories: string[] }
  | { type: 'YT_DISLIKES'; videoId: string }
  | { type: 'YT_DOWNLOAD_TRANSCRIPT'; videoId: string }
  | { type: 'WA_OPEN_PANEL' }
  | { type: 'WA_GET_STATUS' }
  | { type: 'WA_RUNTIME_STATUS'; status: string }
  | { type: 'WA_CACHE_MESSAGE'; payload?: unknown }
  | { type: 'WA_MESSAGE_REVOKED'; payload?: unknown }
  | { type: 'WA_PRESENCE'; payload?: unknown }
  | { type: 'WA_SMART_REPLY_CHECK'; payload?: unknown }
  | { type: 'WA_FIRE_WEBHOOK'; event: string; payload: unknown }
  | { type: 'WA_RUN_BROADCAST'; campaignId: string }
  | { type: 'WA_EXPORT'; kind: string }
  | {
      type: 'WA_EXPORT_CHAT'
      options: import('@/core/sites/whatsapp/chatExport').ChatExportOptions
    }
  | { type: 'WA_OPEN_ANALYTICS' }
  | { type: 'WA_TRANSLATE'; text: string; target: string }
  | {
      type: 'OFFSCREEN_IMAGE_CONVERT'
      base64: string
      sourceMime: string
      format: 'jpg' | 'png' | 'webp' | 'gif' | 'pdf'
      quality: number
      maxSize?: number
      background?: string
    }
  | { type: 'OFFSCREEN_IMAGE_RELEASE'; url: string }
  | { type: 'PIP_TOGGLE'; tabId?: number }
  | { type: 'COLOR_PICK_START' }
  | { type: 'COLOR_PICK_SCREEN' }
  | { type: 'COLOR_PICK_LOUPE' }
  | { type: 'COLOR_PICKED'; hex: string; format?: string; url?: string }
  | { type: 'COLOR_OPEN_PALETTE'; hex: string }
  | { type: 'PANEL_ROUTE_APPLY'; route: string }
  | { type: 'FORM_MEMORY_CAPTURE'; url: string; title?: string; fields: unknown[] }
  | { type: 'FORM_MEMORY_RUN'; action: 'fill' | 'clear' | 'inspect' | 'save'; tabId?: number }
  | {
      type: 'NETMON_SAMPLE'
      status: import('@/core/netmon/types').NetStatus
      latency: number | null
      ip?: string
    }
  | { type: 'NETMON_OFFSCREEN_READY' }
  | { type: 'NETMON_GET_REALTIME' }
  | { type: 'NETMON_RESET_REALTIME' }
  | {
      type: 'NETMON_OFFSCREEN_CONFIG'
      enabled: boolean
      intervalSec: number
      pingUrl: string
      showIp: boolean
    }
  | {
      type: 'NETMON_OFFSCREEN_SOUND'
      sound: import('@/core/netmon/types').NetSoundId
      volume: number
    }
  | {
      type: 'SHORTCUT_KEY_EVENT'
      modifiers: { key: string; ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }
    }
  | {
      type: 'INTERCEPTOR_PAGE_EVENT'
      tabId?: number
      event: import('@/core/interceptor').InterceptorPageEvent
    }
  | { type: 'INTERCEPTOR_GET_LOG'; tabId?: number }
  | { type: 'INTERCEPTOR_CLEAR_LOG'; tabId?: number }
  | {
      type: 'INTERCEPTOR_TEST_RULE'
      url: string
      pageUrl?: string
    }
  | { type: 'INTERCEPTOR_SYNC' }
  | { type: 'INTERCEPTOR_DEEP_ATTACH'; tabId: number }
  | { type: 'INTERCEPTOR_DEEP_DETACH'; tabId: number }
  | { type: 'GET_PAGE_SVGS' }
  | { type: 'SVG_TO_JSX'; markup: string }
  | { type: 'WIREFRAME_TOGGLE'; enabled: boolean }
  | { type: 'FONT_INSPECTOR_GET' }
  | { type: 'FONT_INSPECTOR_TOGGLE'; enabled: boolean }
  | { type: 'FONT_INSPECTOR_PANEL_GET' }
  | { type: 'FONT_INSPECTOR_PANEL_SET'; enabled: boolean }
  | { type: 'FONT_INSPECTOR_TAB_STATE'; enabled: boolean }
  | { type: 'PAGE_DRAW_PANEL_GET' }
  | { type: 'PAGE_DRAW_PANEL_SET'; enabled: boolean }
  | { type: 'PAGE_DRAW_TAB_STATE'; enabled: boolean }
  | {
      type: 'WEB_NOTES_GET_STATE'
      url?: string
      title?: string
    }
  | {
      type: 'WEB_NOTES_SAVE_COMMENT'
      page: import('@/core/webNotes').WebNotePage
      comment: import('@/core/webNotes').WebNoteComment
    }
  | {
      type: 'WEB_NOTES_MUTATE_COMMENT'
      pageId: string
      commentId: string
      action:
        | 'edit'
        | 'resolve'
        | 'reopen'
        | 'pin'
        | 'unpin'
        | 'delete'
        | 'undo-delete'
        | 'reply'
        | 'tags'
        | 'color'
        | 'reattach'
        | 'move-anchor'
      content?: string
      tags?: string[]
      color?: string
      anchor?: import('@/core/webNotes').WebNoteAnchor
    }
  | { type: 'WEB_NOTES_PATCH_SETTINGS'; patch: Partial<import('@/core/webNotes').WebNoteSettings> }
  | {
      type: 'WEB_NOTES_ENSURE_OVERLAY'
      intent?: import('@/core/webNotes').WebNoteIntent
      tabId?: number
    }
  | { type: 'WEB_NOTES_PING' }
  | { type: 'LINK_PREVIEW_OPEN'; url: string }
  | { type: 'LINK_PREVIEW_FETCH_PAGE'; url: string }
  | {
      type: 'WEB_NOTES_BOOT'
      intent?: import('@/core/webNotes').WebNoteIntent
      click?: { x: number; y: number }
    }
  | {
      type: 'WEB_NOTES_COMMAND'
      intent: import('@/core/webNotes').WebNoteIntent
      click?: { x: number; y: number }
      selectionText?: string
    }
  | {
      type: 'WEB_NOTES_FRAME_SELECTION'
      intent: import('@/core/webNotes').WebNoteFrameSelectionIntent
      text?: string
      rect?: { left: number; top: number; width: number; height: number }
      anchor?: import('@/core/webNotes').WebNoteAnchor
      frameUrl?: string
      frameId?: number
    }
  | {
      type: 'WEB_NOTES_FRAME_SYNC'
      settings?: import('@/core/webNotes').WebNoteSettings
      comments?: import('@/core/webNotes').WebNoteComment[]
      activeId?: string | null
    }
  | {
      type: 'WEB_NOTES_FRAME_HOVER'
      id: string | null
      rect?: { left: number; top: number; width: number; height: number }
      frameUrl?: string
    }
  | { type: 'WEB_NOTES_UNMOUNT' }
  | { type: 'WEB_NOTES_CLEAR_PAGE'; pageId: string }
  | { type: 'WEB_NOTES_CLEAR_ALL' }
  | { type: 'WEB_NOTES_EXPORT' }
  | { type: 'WEB_NOTES_IMPORT'; json: string }
  | { type: 'WEB_NOTES_MOVE_PAGE'; fromPageId: string; toPageId: string }
  | { type: 'DRAW_ADD_LIBRARY'; json: string; sourceUrl?: string; count?: number }
  | { type: 'DRAW_OPEN_PAGE' }
  | {
      type: 'FONT_INSPECTOR_SHOW'
      clientX: number
      clientY: number
      fontFamily: string
      fontSize: string
      fontWeight: string
      lineHeight: string
    }
  | { type: 'FONT_INSPECTOR_HIDE' }
  | { type: 'INSPECTOR_POINTER_ACTIVE' }
  | { type: 'INSPECTOR_FRAME_FOCUS'; frameId: number }
  | {
      type: 'PAGE_INSPECTOR_SET'
      options: Partial<import('@/chrome/content/pageInspector/model').PageInspectorOptions>
      labels?: Record<string, string>
    }
  | { type: 'PAGE_INSPECTOR_GET' }
  | { type: 'PAGE_INSPECTOR_ACTION'; action: 'undo' | 'reset' | 'deselect' | 'export' }
  | {
      type: 'PAGE_INSPECTOR_STATE'
      state: import('@/chrome/content/pageInspector/model').PageInspectorState
    }
  | { type: 'PAGE_INSPECTOR_TAB_STATE'; enabled: boolean }
  | { type: 'PAGE_INSPECTOR_PANEL_GET' }
  | { type: 'PAGE_INSPECTOR_PANEL_SET'; enabled: boolean; labels?: Record<string, string> }
  | { type: 'GET_READABLE_TEXT'; scope?: 'page' | 'selection' }
  | { type: 'GET_MARKDOWN_FROM_PAGE'; mode: 'selection' | 'article' }
  | {
      type: 'CHECK_HTTP_URLS'
      items: { href: string; text: string }[]
      options?: import('@/core/engines/linkChecker/check').LinkCheckRequestOptions
    }
  | { type: 'GET_PAGE_LINKS' }
  | {
      type: 'CRAWL_SITE_FOR_LINKS'
      crawlId: string
      crawl: import('@/core/engines/htmlArchive/crawl').CrawlOptions
      graph?: import('@/core/engines/linkChecker/discover').DiscoverGraphOptions & {
        seedUrls?: string[]
      }
    }
  | { type: 'STOP_LINK_CRAWL'; crawlId: string }
  | { type: 'PAUSE_LINK_CRAWL'; crawlId: string; paused: boolean }
  | {
      type: 'LINK_CRAWL_PROGRESS'
      crawlId: string
      progress: import('@/core/engines/htmlArchive/crawl').CrawlProgress
    }
  | {
      type: 'LINK_CRAWL_PAGE'
      crawlId: string
      page: import('@/core/engines/links/graph').GraphPageInput
    }
  | {
      type: 'TRACE_HTTP_REDIRECTS'
      href: string
      options?: import('@/core/engines/linkChecker/check').LinkCheckRequestOptions
    }
  | { type: 'LOCATE_PAGE_LINK'; index: number; href: string }
  | { type: 'MARK_PAGE_LINKS'; marks: import('@/core/engines/linkChecker/report').PageLinkMark[] }
  | { type: 'CLEAR_PAGE_LINK_MARKS' }
  | { type: 'REDIRECT_TRACE_START'; tabId?: number }
  | { type: 'REDIRECT_TRACE_STOP'; tabId?: number }
  | { type: 'REDIRECT_TRACE_GET'; tabId?: number }
  | { type: 'REDIRECT_TRACE_CLEAR'; tabId?: number }
  | { type: 'SCRAPER_DETECT'; candidateIndex?: number }
  | { type: 'SCRAPER_EXTRACT'; config: import('@/core/scraper').ScrapeConfig }
  | { type: 'SCRAPER_HIGHLIGHT'; rowSelector: string; containerSelector?: string }
  | { type: 'SCRAPER_CLEAR' }
  | {
      type: 'SCRAPER_PICK_START'
      mode: import('@/core/scraper').ScraperPickMode
      rowSelector?: string
    }
  | { type: 'SCRAPER_PICK_CANCEL' }
  | { type: 'SCRAPER_SUGGEST_NEXT' }
  | { type: 'SCRAPER_ROW_COUNT'; rowSelector: string }
  | { type: 'SCRAPER_WAIT_DATA'; rowSelector: string; maxWaitMs: number }
  | { type: 'SCRAPER_NEXT'; selector: string; rowSelector: string; maxWaitMs: number }
  | { type: 'SCRAPER_SCROLL'; rowSelector: string; maxWaitMs: number }
  | { type: 'SCRAPER_LOAD_MORE'; selector: string; rowSelector: string; maxWaitMs: number }
  | { type: 'SCRAPER_NUMBERED'; page: number; rowSelector: string; maxWaitMs: number }
  | {
      type: 'SCRAPER_TEST_SELECTOR'
      selector: string
      rowSelector?: string
      column?: import('@/core/scraper').ScrapeColumn
    }
  | {
      type: 'SCRAPER_JOB_START'
      tabId: number
      config: import('@/core/scraper').ScrapeConfig
      rows?: import('@/core/scraper').ScrapeRow[]
      startPages?: number
    }
  | { type: 'SCRAPER_JOB_STOP'; tabId: number }
  | { type: 'SCRAPER_JOB_PAUSE'; tabId: number }
  | { type: 'SCRAPER_JOB_RESUME'; tabId: number }
  | { type: 'SCRAPER_JOB_CANCEL'; tabId: number }
  | { type: 'SCRAPER_JOB_GET'; tabId: number }
  | {
      type: 'SCREENSHOT_START'
      mode: import('@/core/screenshot/types').ScreenshotMode
      urls?: string[]
    }
  | { type: 'SCREENSHOT_GET_SESSION'; sessionId: string }
  | { type: 'SCREENSHOT_MENU_OPEN' }
  | { type: 'SCREENSHOT_BATCH_URLS'; urls: string[] }
  | {
      type: 'SCREENSHOT_PROGRESS'
      phase: string
      current: number
      total: number
    }
  | { type: 'SCREENSHOT_MENU_ACTION'; action: 'history' | 'options' }
  | { type: 'SCREENSHOT_SELECTION_SLICE' }
  | {
      type: 'RECORDER_START'
      source: import('@/core/recorder/types').RecordingSource
      settings: import('@/core/recorder/types').RecorderSettings
    }
  | { type: 'RECORDER_REQUEST_MIC' }
  | { type: 'RECORDER_MIC_RESULT'; granted: boolean }
  | { type: 'RECORDER_PAUSE' }
  | { type: 'RECORDER_RESUME' }
  | { type: 'RECORDER_STOP' }
  | { type: 'RECORDER_DISCARD' }
  | { type: 'RECORDER_RESTART' }
  | { type: 'RECORDER_SET_MIC_MUTED'; muted: boolean }
  | { type: 'RECORDER_TOOLBAR_MOVED'; left: number; top: number }
  | { type: 'RECORDER_REGION_RESULT'; crop: import('@/core/recorder/types').CropRect | null }
  | { type: 'RECORDER_CROP_UPDATE'; crop: import('@/core/recorder/types').CropRect }
  | { type: 'RECORDER_RESTRICTION_TARGET'; restrictionTarget: unknown }
  | { type: 'RECORDER_CROP_TARGET'; cropTarget: unknown }
  | { type: 'RECORDER_STATUS' }
  | { type: 'RECORDER_ENSURE_ACCESS' }
  | { type: 'RECORDER_COUNTDOWN_BEGIN'; id: string; tabId?: number }
  | { type: 'RECORDER_COUNTDOWN_WAIT'; id: string }
  | { type: 'RECORDER_STARTED'; id: string }
  | { type: 'RECORDER_HEARTBEAT'; id: string }
  | { type: 'RECORDER_FINISHED'; id: string; error?: string; saved?: boolean }
  | {
      type: 'RECORDER_CONTROL'
      id: string
      action: 'pause' | 'resume' | 'stop' | 'discard' | 'mute' | 'unmute'
    }
  | {
      type: 'OFFSCREEN_RECORDER_START'
      id: string
      streamId: string
      settings: import('@/core/recorder/types').RecorderSettings
      /** Capture immediately (the stream ID expires quickly) but start recording after this delay. */
      delayMs?: number
      crop?: import('@/core/recorder/types').CropRect
      restrictionTarget?: unknown
      cropTarget?: unknown
    }
  | {
      type: 'OFFSCREEN_RECORDER_CROP'
      id: string
      crop: import('@/core/recorder/types').CropRect
    }
  | { type: 'OFFSCREEN_RECORDER_RESTRICT'; id: string; restrictionTarget: unknown }
  | { type: 'OFFSCREEN_RECORDER_CROP_TARGET'; id: string; cropTarget: unknown }
  | { type: 'SCAN_CAMERA_PREPARE' }
  | { type: 'SCAN_CAMERA_RELEASE' }
  | { type: 'OFFSCREEN_CAMERA_START' }
  | { type: 'OFFSCREEN_CAMERA_STOP' }
  | { type: 'OFFSCREEN_CAMERA_FRAME' }
  | { type: 'OFFSCREEN_CAMERA_SNAP' }
  | { type: 'RECORDER_STATE'; session: import('@/core/recorder/types').RecorderSession | null }
  | { type: 'TIMER_RECONCILE' }
  | { type: 'SCRIPT_STUDIO_SYNC' }
  | { type: 'SCRIPT_STUDIO_PROBE' }
  | { type: 'SCRIPT_STUDIO_REQUEST_PERMISSION' }
  | { type: 'SCRIPT_STUDIO_GET_STATE' }
  | { type: 'SCRIPT_STUDIO_CHECK_UPDATES'; scriptIds?: string[] }
  | { type: 'SCRIPT_STUDIO_SET_GLOBAL'; enabled: boolean }
  | { type: 'RV_FRAMING_SET'; allowed: boolean; userAgent?: string }
  | {
      type: 'RV_EMULATE_START'
      tabId: number
      width: number
      height: number
      dpr: number
      mobile: boolean
      userAgent?: string
      touch: boolean
      network: 'online' | '4g' | 'slow-4g' | '3g' | 'slow-3g' | 'offline'
    }
  | { type: 'RV_EMULATE_STOP'; tabId: number }
  | { type: 'SIMULATOR_OPEN_OVERLAY'; url?: string; deviceId?: string; tabId?: number }
  | {
      type: 'SIMULATOR_OVERLAY_ACTION'
      action:
        | 'listDevices'
        | 'setDevice'
        | 'screenshot'
        | 'record'
        | 'recordStop'
        | 'compare'
        | 'expand'
        | 'closed'
        | 'getSettings'
        | 'patchSettings'
      deviceId?: string
      url?: string
      captureMode?: 'simulator' | 'viewport'
      patch?: {
        theme?: 'classic' | 'dark'
        showStatusBar?: boolean
        showNavBar?: boolean
        mobileUa?: boolean
        unblock?: boolean
      }
    }
  | { type: 'SCAN_DOWNLOADABLE_RESOURCES'; includeImages?: boolean; includeMedia?: boolean }
  | { type: 'DOWNLOAD_MANAGER_GET_SNAPSHOT' }
  | { type: 'DOWNLOAD_MANAGER_SEARCH'; query?: chrome.downloads.DownloadQuery }
  | {
      type: 'DOWNLOAD_MANAGER_START'
      url: string
      filename?: string
      saveAs?: boolean
      referrer?: string
    }
  | {
      type: 'DOWNLOAD_MANAGER_CONTROL'
      action: 'pause' | 'resume' | 'cancel' | 'erase' | 'removeFile' | 'show' | 'open' | 'retry'
      ids: number[]
    }
  | {
      type: 'DOWNLOAD_MANAGER_PATCH_SETTINGS'
      patch: Partial<import('@/core/download-manager').DownloadManagerSettings>
    }
  | { type: 'DOWNLOAD_MANAGER_GET_STATE' }
  | {
      type: 'DOWNLOAD_MANAGER_ENQUEUE'
      items: {
        url: string
        filename?: string
        referrer?: string
        pageUrl?: string
        pageTitle?: string
      }[]
    }
  | {
      type: 'DOWNLOAD_MANAGER_QUEUE_UPDATE'
      op: 'reorder' | 'remove' | 'clear'
      order?: string[]
      id?: string
      doneOnly?: boolean
    }
  | {
      type: 'DOWNLOAD_MANAGER_SCHEDULE'
      op?: 'upsert' | 'delete'
      job?: Omit<import('@/core/download-manager').ScheduledJob, 'createdAt'> & { id?: string }
      jobId?: string
    }
  | { type: 'DOWNLOAD_MANAGER_EXPORT_HISTORY'; format: 'csv' | 'json' }
  | { type: 'SECURITY_GET_NETWORK_LOG'; tabId?: number }
  | { type: 'SECURITY_CLEAR_NETWORK_LOG'; tabId?: number }
  | { type: 'SECURITY_SET_CAPTURE'; paused: boolean }
  | { type: 'SECURITY_PAUSE_PROTECTION' }
  | { type: 'SECURITY_RESUME_PROTECTION' }
  | { type: 'SECURITY_GET_PAUSE' }
  | { type: 'SECURITY_SYNC_RULES' }
  | {
      type: 'BACKEND_REQUEST'
      requestId?: string
      path: string
      method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
      headers?: Record<string, string>
      body?: string
      json?: unknown
      uploadFile?: import('@/core/backend').BackendUploadFile
      responseEncoding?: 'text' | 'base64'
      idempotencyKey?: string
    }
  | {
      type: 'BACKEND_STREAM_OPEN'
      streamId: string
      path: string
      method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
      headers?: Record<string, string>
      body?: string
      json?: unknown
    }
  | { type: 'BACKEND_STREAM_ABORT'; streamId: string }
  | { type: 'BACKEND_GET_STATE' }
  | { type: 'BACKEND_CONFIGURE'; baseUrl: string; requestPermission?: boolean }
  | { type: 'BACKEND_CLEAR' }
  | { type: 'BACKEND_RETRY' }
  | { type: 'BACKEND_TEST_CONNECTION'; baseUrl: string }
  | { type: 'BACKEND_LOGIN'; email: string; password: string; remember?: boolean }
  | { type: 'BACKEND_GOOGLE_LOGIN'; remember?: boolean }
  | { type: 'BACKEND_REGISTER'; email: string; password: string; displayName?: string }
  | { type: 'BACKEND_LOGOUT' }
  | { type: 'BACKEND_FORGOT_PASSWORD'; email: string }
  | { type: 'BACKEND_RESET_PASSWORD'; token: string; password: string }
  | { type: 'BACKEND_VERIFY_EMAIL'; token: string }
  | { type: 'BACKEND_SET_DISABLED_MODULES'; modules: string[] }
  | { type: 'BACKEND_TOKEN_REFRESH' }
  | { type: 'BACKEND_SET_ACCOUNT'; account: import('@/core/backend').BackendAccountSnapshot }
  | { type: 'JOB_DETECTOR_GET_SETTINGS' }
  | {
      type: 'JOB_DETECTOR_UPDATE_SETTINGS'
      patch: Partial<import('@/core/jobDetection').DetectionSettings>
    }
  | {
      type: 'JOB_DETECTOR_GET_TAB_CONTEXT'
      tabId?: number
      url?: string
      isTopFrame?: boolean
    }
  | {
      type: 'JOB_DETECTOR_TAB_SNAPSHOT'
      snapshot: {
        url: string
        classification: import('@/core/jobDetection').PageClassification
        state: string
        job: Partial<import('@/core/jobDetection').ExtractedJobData>
        confidence: { overallScore: number; submissionConfidence: number }
      }
      isTopFrame?: boolean
    }
  | {
      type: 'JOB_DETECTOR_EVENT'
      event: import('@/core/jobDetection').NormalizedBrowserEvent
      isTopFrame?: boolean
    }
  | {
      type: 'JOB_DETECTOR_AI_CLASSIFY'
      payload: import('@/core/jobDetection').SanitizedAiPagePayload
    }
  | { type: 'JOB_DETECTOR_AI_EXTRACT'; text: string }
  | { type: 'JOB_DETECTOR_OPEN_PANEL'; tab?: string; applicationId?: string | null }
  | { type: 'JOB_ASSISTANT_EXPORT_EXCEL' }
  | { type: 'JOB_ASSISTANT_GMAIL_CONNECT' }

export type ExtensionMessageType = ExtensionMessage['type']

export type ExtensionResponse<T = unknown> = { ok: true; data: T } | { ok: false; error: string }

const MESSAGE_TYPES = new Set<ExtensionMessageType>([
  'CONTENT_SCRIPT_PING',
  'GET_SELECTED_ELEMENT',
  'EXTRACT_PAGE_LINKS',
  'OPEN_TOOL',
  'OPEN_COMMAND_PALETTE',
  'CLIPBOARD_CAPTURE_REQUEST',
  'CLIPBOARD_WATCH',
  'CLIPBOARD_CAPTURED',
  'CLIPBOARD_IMAGE_GET',
  'CLIPBOARD_PANEL_MUTATE',
  'CONTEXT_MENU_ACTION',
  'PICK_ELEMENT_START',
  'PICK_ELEMENT_CANCEL',
  'SELECTOR_STUDIO_HIGHLIGHT',
  'SELECTOR_STUDIO_CLEAR',
  'GET_PAGE_INFO',
  'GET_SEO_DATA',
  'SEO_HIGHLIGHT',
  'SEO_CLEAR_HIGHLIGHT',
  'SCAN_PAGE_IMAGES',
  'GET_STORAGE_SNAPSHOT',
  'STORAGE_WRITE',
  'START_IMAGE_DOWNLOAD_JOB',
  'CANCEL_IMAGE_DOWNLOAD_JOB',
  'OFFSCREEN_ZIP_FROM_BYTES',
  'CAPTURE_VISIBLE',
  'SCAN_HTML_BUNDLE',
  'BUILD_HTML_BUNDLE',
  'READ_HTML_BUNDLE_CHUNK',
  'HTML_BUNDLE_PROGRESS',
  'HTML_BUNDLE_READY',
  'HTML_BUNDLE_FAILED',
  'CANCEL_HTML_BUNDLE',
  'START_HTML_BUNDLE_JOB',
  'CANCEL_HTML_BUNDLE_JOB',
  'STOP_HTML_BUNDLE_CRAWL',
  'STOP_HTML_BUNDLE_JOB',
  'OFFSCREEN_BUNDLE_CHUNK',
  'OFFSCREEN_BUNDLE_FINALIZE',
  'OFFSCREEN_BUNDLE_RELEASE',
  'ADBLOCK_GET_TAB_STATS',
  'ADBLOCK_RELOAD_TAB',
  'ADBLOCK_COSMETIC_REPORT',
  'ADBLOCK_RESET_TOTALS',
  'ADBLOCK_REFRESH_LISTS',
  'PROTECTION_REPORT',
  'PROTECTION_GET_STATS',
  'PROTECTION_PROCEED_ONCE',
  'PROTECTION_TRUST_SITE',
  'PROTECTION_RESET_STATS',
  'PROTECTION_GESTURE',
  'PROTECTION_DOWNLOAD_DECISION',
  'PROTECTION_ALLOW_OPENED_TAB',
  'PROTECTION_REDIRECT_META',
  'PROTECTION_REDIRECT_GET_LOG',
  'PROTECTION_REDIRECT_REPORT_FP',
  'YT_SPONSOR_SEGMENTS',
  'YT_DISLIKES',
  'YT_DOWNLOAD_TRANSCRIPT',
  'WA_OPEN_PANEL',
  'WA_GET_STATUS',
  'WA_RUNTIME_STATUS',
  'WA_CACHE_MESSAGE',
  'WA_MESSAGE_REVOKED',
  'WA_PRESENCE',
  'WA_SMART_REPLY_CHECK',
  'WA_FIRE_WEBHOOK',
  'WA_RUN_BROADCAST',
  'WA_EXPORT',
  'WA_EXPORT_CHAT',
  'WA_OPEN_ANALYTICS',
  'WA_TRANSLATE',
  'OFFSCREEN_IMAGE_CONVERT',
  'OFFSCREEN_IMAGE_RELEASE',
  'PIP_TOGGLE',
  'COLOR_PICK_START',
  'COLOR_PICK_SCREEN',
  'COLOR_PICK_LOUPE',
  'COLOR_PICKED',
  'COLOR_OPEN_PALETTE',
  'PANEL_ROUTE_APPLY',
  'FORM_MEMORY_CAPTURE',
  'FORM_MEMORY_RUN',
  'NETMON_SAMPLE',
  'NETMON_OFFSCREEN_READY',
  'NETMON_GET_REALTIME',
  'NETMON_RESET_REALTIME',
  'NETMON_OFFSCREEN_CONFIG',
  'NETMON_OFFSCREEN_SOUND',
  'SHORTCUT_KEY_EVENT',
  'INTERCEPTOR_PAGE_EVENT',
  'INTERCEPTOR_GET_LOG',
  'INTERCEPTOR_CLEAR_LOG',
  'INTERCEPTOR_TEST_RULE',
  'INTERCEPTOR_SYNC',
  'INTERCEPTOR_DEEP_ATTACH',
  'INTERCEPTOR_DEEP_DETACH',
  'GET_PAGE_SVGS',
  'SVG_TO_JSX',
  'WIREFRAME_TOGGLE',
  'FONT_INSPECTOR_GET',
  'FONT_INSPECTOR_TOGGLE',
  'FONT_INSPECTOR_PANEL_GET',
  'FONT_INSPECTOR_PANEL_SET',
  'FONT_INSPECTOR_TAB_STATE',
  'PAGE_DRAW_PANEL_GET',
  'PAGE_DRAW_PANEL_SET',
  'PAGE_DRAW_TAB_STATE',
  'WEB_NOTES_GET_STATE',
  'WEB_NOTES_SAVE_COMMENT',
  'WEB_NOTES_MUTATE_COMMENT',
  'WEB_NOTES_PATCH_SETTINGS',
  'WEB_NOTES_ENSURE_OVERLAY',
  'WEB_NOTES_PING',
  'LINK_PREVIEW_OPEN',
  'LINK_PREVIEW_FETCH_PAGE',
  'WEB_NOTES_BOOT',
  'WEB_NOTES_COMMAND',
  'WEB_NOTES_FRAME_SELECTION',
  'WEB_NOTES_FRAME_SYNC',
  'WEB_NOTES_FRAME_HOVER',
  'WEB_NOTES_UNMOUNT',
  'WEB_NOTES_CLEAR_PAGE',
  'WEB_NOTES_CLEAR_ALL',
  'WEB_NOTES_EXPORT',
  'WEB_NOTES_IMPORT',
  'WEB_NOTES_MOVE_PAGE',
  'DRAW_ADD_LIBRARY',
  'DRAW_OPEN_PAGE',
  'FONT_INSPECTOR_SHOW',
  'FONT_INSPECTOR_HIDE',
  'INSPECTOR_POINTER_ACTIVE',
  'INSPECTOR_FRAME_FOCUS',
  'PAGE_INSPECTOR_SET',
  'PAGE_INSPECTOR_GET',
  'PAGE_INSPECTOR_ACTION',
  'PAGE_INSPECTOR_STATE',
  'PAGE_INSPECTOR_TAB_STATE',
  'PAGE_INSPECTOR_PANEL_GET',
  'PAGE_INSPECTOR_PANEL_SET',
  'GET_READABLE_TEXT',
  'GET_MARKDOWN_FROM_PAGE',
  'CHECK_HTTP_URLS',
  'GET_PAGE_LINKS',
  'CRAWL_SITE_FOR_LINKS',
  'STOP_LINK_CRAWL',
  'PAUSE_LINK_CRAWL',
  'LINK_CRAWL_PROGRESS',
  'LINK_CRAWL_PAGE',
  'TRACE_HTTP_REDIRECTS',
  'LOCATE_PAGE_LINK',
  'MARK_PAGE_LINKS',
  'CLEAR_PAGE_LINK_MARKS',
  'REDIRECT_TRACE_START',
  'REDIRECT_TRACE_STOP',
  'REDIRECT_TRACE_GET',
  'REDIRECT_TRACE_CLEAR',
  'SCRAPER_DETECT',
  'SCRAPER_EXTRACT',
  'SCRAPER_HIGHLIGHT',
  'SCRAPER_CLEAR',
  'SCRAPER_PICK_START',
  'SCRAPER_PICK_CANCEL',
  'SCRAPER_SUGGEST_NEXT',
  'SCRAPER_ROW_COUNT',
  'SCRAPER_WAIT_DATA',
  'SCRAPER_NEXT',
  'SCRAPER_SCROLL',
  'SCRAPER_LOAD_MORE',
  'SCRAPER_NUMBERED',
  'SCRAPER_TEST_SELECTOR',
  'SCRAPER_JOB_START',
  'SCRAPER_JOB_STOP',
  'SCRAPER_JOB_PAUSE',
  'SCRAPER_JOB_RESUME',
  'SCRAPER_JOB_CANCEL',
  'SCRAPER_JOB_GET',
  'SCREENSHOT_START',
  'SCREENSHOT_GET_SESSION',
  'SCREENSHOT_MENU_OPEN',
  'SCREENSHOT_BATCH_URLS',
  'SCREENSHOT_PROGRESS',
  'SCREENSHOT_MENU_ACTION',
  'SCREENSHOT_SELECTION_SLICE',
  'RECORDER_START',
  'RECORDER_REQUEST_MIC',
  'RECORDER_MIC_RESULT',
  'RECORDER_PAUSE',
  'RECORDER_RESUME',
  'RECORDER_STOP',
  'RECORDER_DISCARD',
  'RECORDER_RESTART',
  'RECORDER_SET_MIC_MUTED',
  'RECORDER_TOOLBAR_MOVED',
  'RECORDER_REGION_RESULT',
  'RECORDER_CROP_UPDATE',
  'RECORDER_RESTRICTION_TARGET',
  'RECORDER_CROP_TARGET',
  'RECORDER_STATUS',
  'RECORDER_ENSURE_ACCESS',
  'RECORDER_COUNTDOWN_BEGIN',
  'RECORDER_COUNTDOWN_WAIT',
  'RECORDER_STARTED',
  'RECORDER_HEARTBEAT',
  'RECORDER_FINISHED',
  'RECORDER_CONTROL',
  'OFFSCREEN_RECORDER_START',
  'OFFSCREEN_RECORDER_CROP',
  'OFFSCREEN_RECORDER_RESTRICT',
  'OFFSCREEN_RECORDER_CROP_TARGET',
  'SCAN_CAMERA_PREPARE',
  'SCAN_CAMERA_RELEASE',
  'OFFSCREEN_CAMERA_START',
  'OFFSCREEN_CAMERA_STOP',
  'OFFSCREEN_CAMERA_FRAME',
  'OFFSCREEN_CAMERA_SNAP',
  'RECORDER_STATE',
  'TIMER_RECONCILE',
  'SCRIPT_STUDIO_SYNC',
  'SCRIPT_STUDIO_PROBE',
  'SCRIPT_STUDIO_REQUEST_PERMISSION',
  'SCRIPT_STUDIO_GET_STATE',
  'SCRIPT_STUDIO_CHECK_UPDATES',
  'SCRIPT_STUDIO_SET_GLOBAL',
  'RV_FRAMING_SET',
  'RV_EMULATE_START',
  'RV_EMULATE_STOP',
  'SIMULATOR_OPEN_OVERLAY',
  'SIMULATOR_OVERLAY_ACTION',
  'SCAN_DOWNLOADABLE_RESOURCES',
  'DOWNLOAD_MANAGER_GET_SNAPSHOT',
  'DOWNLOAD_MANAGER_SEARCH',
  'DOWNLOAD_MANAGER_START',
  'DOWNLOAD_MANAGER_CONTROL',
  'DOWNLOAD_MANAGER_PATCH_SETTINGS',
  'DOWNLOAD_MANAGER_GET_STATE',
  'DOWNLOAD_MANAGER_ENQUEUE',
  'DOWNLOAD_MANAGER_QUEUE_UPDATE',
  'DOWNLOAD_MANAGER_SCHEDULE',
  'DOWNLOAD_MANAGER_EXPORT_HISTORY',
  'SECURITY_GET_NETWORK_LOG',
  'SECURITY_CLEAR_NETWORK_LOG',
  'SECURITY_SET_CAPTURE',
  'SECURITY_PAUSE_PROTECTION',
  'SECURITY_RESUME_PROTECTION',
  'SECURITY_GET_PAUSE',
  'SECURITY_SYNC_RULES',
  'BACKEND_REQUEST',
  'BACKEND_STREAM_OPEN',
  'BACKEND_STREAM_ABORT',
  'BACKEND_GET_STATE',
  'BACKEND_CONFIGURE',
  'BACKEND_CLEAR',
  'BACKEND_RETRY',
  'BACKEND_TEST_CONNECTION',
  'BACKEND_LOGIN',
  'BACKEND_GOOGLE_LOGIN',
  'BACKEND_REGISTER',
  'BACKEND_LOGOUT',
  'BACKEND_FORGOT_PASSWORD',
  'BACKEND_RESET_PASSWORD',
  'BACKEND_VERIFY_EMAIL',
  'BACKEND_SET_DISABLED_MODULES',
  'BACKEND_TOKEN_REFRESH',
  'BACKEND_SET_ACCOUNT',
  'JOB_DETECTOR_GET_SETTINGS',
  'JOB_DETECTOR_UPDATE_SETTINGS',
  'JOB_DETECTOR_GET_TAB_CONTEXT',
  'JOB_DETECTOR_TAB_SNAPSHOT',
  'JOB_DETECTOR_EVENT',
  'JOB_DETECTOR_AI_CLASSIFY',
  'JOB_DETECTOR_AI_EXTRACT',
  'JOB_DETECTOR_OPEN_PANEL',
  'JOB_ASSISTANT_EXPORT_EXCEL',
  'JOB_ASSISTANT_GMAIL_CONNECT',
])

export function isExtensionMessage(value: unknown): value is ExtensionMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string' &&
    MESSAGE_TYPES.has((value as { type: string }).type as ExtensionMessageType)
  )
}
