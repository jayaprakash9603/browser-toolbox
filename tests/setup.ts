import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { beforeEach, vi } from 'vitest'

import '@/i18n'

class ResizeObserverMock {
  observe() {
    return undefined
  }
  unobserve() {
    return undefined
  }
  disconnect() {
    return undefined
  }
}

vi.stubGlobal('ResizeObserver', ResizeObserverMock)

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

vi.mock('postman-lite', () => ({
  default: () => null,
  defaultTheme: {
    light: {
      background: '0 0% 100%',
      foreground: '0 0% 0%',
      primary: '0 0% 0%',
      ring: '0 0% 0%',
      link: '0 0% 0%',
      accentSoft: '0 0% 95%',
      accentBorder: '0 0% 85%',
    },
    dark: {
      background: '0 0% 0%',
      foreground: '0 0% 100%',
      primary: '0 0% 100%',
      ring: '0 0% 100%',
      link: '0 0% 100%',
      accentSoft: '0 0% 15%',
      accentBorder: '0 0% 25%',
    },
  },
  createDefaultI18n: () => ({}),
  createExtensionAdapters: () => ({}),
  registerExtensionHistoryListener: vi.fn(),
  registerPendingHistoryListener: vi.fn(() => () => undefined),
  consumePendingOpenRequest: vi.fn(async () => undefined),
  consumePendingHistoryEntry: vi.fn(async () => undefined),
  PENDING_OPEN_REQUEST_KEY: 'postman-lite:pending-open',
  shadcnKit: {},
}))

vi.mock('postman-lite/style.css', () => ({}))

vi.mock('@excalidraw/excalidraw/index.css', () => ({}))
vi.mock('@excalidraw/excalidraw', () => {
  function MainMenu() {
    return null
  }
  MainMenu.Item = () => null
  MainMenu.Separator = () => null
  MainMenu.DefaultItems = {
    LoadScene: () => null,
    SaveToActiveFile: () => null,
    Export: () => null,
    SaveAsImage: () => null,
    SearchMenu: () => null,
    Help: () => null,
    ClearCanvas: () => null,
    ChangeCanvasBackground: () => null,
  }
  return {
    Excalidraw: () => null,
    MainMenu,
    loadFromBlob: async () => ({ elements: [], appState: {}, files: {} }),
    serializeAsJSON: () => '{}',
    restore: () => ({ elements: [], appState: { collaborators: new Map() }, files: {} }),
    getCommonBounds: () => [0, 0, 0, 0],
    getNonDeletedElements: (elements: unknown[]) => elements,
    zoomToFitBounds: ({ appState }: { appState: unknown }) => ({ appState }),
    exportToSvg: async () => document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    MIME_TYPES: { excalidraw: 'application/json' },
  }
})

function makeEvent() {
  return {
    addListener: (_fn: (...args: unknown[]) => void) => undefined,
    removeListener: () => undefined,
    hasListener: () => false,
  }
}

const storageData = new Map<string, unknown>()

const chromeMock = {
  storage: {
    local: {
      get: vi.fn(async (keys?: string | string[] | null) => {
        if (keys == null) return Object.fromEntries(storageData)
        const list = Array.isArray(keys) ? keys : [keys]
        return Object.fromEntries(
          list.filter((k) => storageData.has(k)).map((k) => [k, storageData.get(k)]),
        )
      }),
      set: vi.fn(async (items: Record<string, unknown>) => {
        Object.entries(items).forEach(([k, v]) => storageData.set(k, v))
      }),
      remove: vi.fn(async (keys: string | string[]) => {
        ;(Array.isArray(keys) ? keys : [keys]).forEach((k) => storageData.delete(k))
      }),
      clear: vi.fn(async () => storageData.clear()),
      onChanged: makeEvent(),
    },
    session: {
      get: vi.fn(async (keys?: string | string[] | null) => {
        if (keys == null) return Object.fromEntries(storageData)
        const list = Array.isArray(keys) ? keys : [keys]
        return Object.fromEntries(
          list.filter((k) => storageData.has(k)).map((k) => [k, storageData.get(k)]),
        )
      }),
      set: vi.fn(async (items: Record<string, unknown>) => {
        Object.entries(items).forEach(([k, v]) => storageData.set(k, v))
      }),
      remove: vi.fn(async (keys: string | string[]) => {
        ;(Array.isArray(keys) ? keys : [keys]).forEach((k) => storageData.delete(k))
      }),
      clear: vi.fn(async () => storageData.clear()),
      onChanged: makeEvent(),
    },
    onChanged: makeEvent(),
  },
  runtime: {
    id: 'test-extension-id',
    onMessage: makeEvent(),
    sendMessage: vi.fn(async () => undefined),
    connect: vi.fn(() => ({
      name: '',
      onMessage: makeEvent(),
      onDisconnect: makeEvent(),
      postMessage: vi.fn(),
      disconnect: vi.fn(),
    })),
    lastError: undefined,
    getURL: (path: string) => path,
    getManifest: vi.fn(() => ({
      manifest_version: 3,
      name: 'Browser Toolbox',
      version: '0.0.0',
      content_scripts: [],
    })),
  },
  contextMenus: {
    create: vi.fn(),
    removeAll: vi.fn(async () => undefined),
    onClicked: makeEvent(),
  },
  sidePanel: { setPanelBehavior: vi.fn(async () => undefined), open: vi.fn(async () => undefined) },
  identity: {
    getRedirectURL: vi.fn(() => 'https://test-extension-id.chromiumapp.org/'),
    launchWebAuthFlow: vi.fn(async () => ''),
  },
  commands: {
    onCommand: makeEvent(),
    getAll: vi.fn(async () => [{ name: 'toggle-pip', shortcut: 'Alt+P' }]),
    update: vi.fn(async () => undefined),
  },
  action: {
    onClicked: makeEvent(),
    setBadgeText: vi.fn(async () => undefined),
    setBadgeBackgroundColor: vi.fn(async () => undefined),
    setBadgeTextColor: vi.fn(async () => undefined),
    setTitle: vi.fn(async () => undefined),
  },
  permissions: {
    contains: vi.fn(async () => false),
    request: vi.fn(async () => false),
    remove: vi.fn(async () => true),
    onAdded: makeEvent(),
    onRemoved: makeEvent(),
  },
  tabs: {
    TAB_ID_NONE: -1,
    query: vi.fn(async () => [{ id: 1, url: 'https://example.com', active: true }]),
    sendMessage: vi.fn(async () => undefined),
    reload: vi.fn(async () => undefined),
    get: vi.fn(async (id: number) => ({ id, url: 'https://example.com' })),
    create: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    update: vi.fn(async (id: number, props: chrome.tabs.UpdateProperties) => ({ id, ...props })),
    onActivated: makeEvent(),
    onCreated: makeEvent(),
    onRemoved: makeEvent(),
    onUpdated: makeEvent(),
  },
  notifications: {
    create: vi.fn(async () => undefined),
  },
  scripting: {
    registerContentScripts: vi.fn(async () => undefined),
    unregisterContentScripts: vi.fn(async () => undefined),
    updateContentScripts: vi.fn(async () => undefined),
    executeScript: vi.fn(async () => undefined),
    insertCSS: vi.fn(async () => undefined),
    getRegisteredContentScripts: vi.fn(async () => []),
  },
  alarms: {
    create: vi.fn(async () => undefined),
    clear: vi.fn(async () => true),
    get: vi.fn(async (_name?: string) => undefined as chrome.alarms.Alarm | undefined),
    onAlarm: makeEvent(),
  },
  declarativeNetRequest: {
    updateEnabledRulesets: vi.fn(async () => undefined),
    updateDynamicRules: vi.fn(async () => undefined),
    getDynamicRules: vi.fn(async () => []),
    getSessionRules: vi.fn(async () => []),
    updateSessionRules: vi.fn(async () => undefined),
    getMatchedRules: vi.fn(async () => ({ rulesMatchedInfo: [] })),
    setExtensionActionOptions: vi.fn(async () => undefined),
  },
  webNavigation: {
    onCreatedNavigationTarget: makeEvent(),
    onCommitted: makeEvent(),
    onCompleted: makeEvent(),
    onBeforeNavigate: makeEvent(),
    onErrorOccurred: makeEvent(),
    getFrame: vi.fn(async () => null),
    getAllFrames: vi.fn(async () => []),
  },
  windows: {
    getCurrent: vi.fn(async () => ({ id: 1, focused: true })),
    getLastFocused: vi.fn(async () => ({ tabs: [] })),
    getAll: vi.fn(async () => []),
    create: vi.fn(async () => undefined),
    onFocusChanged: makeEvent(),
  },
  history: {
    search: vi.fn(async () => []),
    getVisits: vi.fn(async () => []),
    deleteUrl: vi.fn(async () => undefined),
    deleteRange: vi.fn(async () => undefined),
    deleteAll: vi.fn(async () => undefined),
    onVisited: makeEvent(),
    onVisitRemoved: makeEvent(),
  },
  sessions: {
    getRecentlyClosed: vi.fn(async () => []),
    restore: vi.fn(async () => undefined),
  },
  i18n: {
    getMessage: (name: string) =>
      (
        {
          extName: 'One Panel',
          contextMenuOpen: 'Open One Panel',
        } as Record<string, string>
      )[name] ?? '',
  },
}

vi.stubGlobal('chrome', chromeMock)

export function resetChromeMockStorage() {
  storageData.clear()
}

beforeEach(() => {
  resetChromeMockStorage()
})
