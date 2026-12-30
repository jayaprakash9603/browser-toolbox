import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { crx } from '@crxjs/vite-plugin'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { searchForWorkspaceRoot, type Plugin } from 'vite'
import { configDefaults, defineConfig as defineVitestConfig } from 'vitest/config'
import manifest from './manifest.config.ts'
import { letxpathAliasPlugin } from './scripts/letxpath-alias.mjs'
import { mindElixirAliasPlugin } from './scripts/mind-elixir-alias.mjs'
import { msimAliasPlugin } from './scripts/msim-alias.mjs'
import { resolveBuildTarget } from './src/platform/targets.ts'

const rootDir = fileURLToPath(new URL('.', import.meta.url))
const serviceWorkerPreloadPath = fileURLToPath(new URL('./src/shims/service-worker-preload.ts', import.meta.url))

/** Avoid Vite's default preload helper in the extension service worker (no `window`). */
function serviceWorkerPreloadHelper(): Plugin {
  return {
    name: 'service-worker-preload-helper',
    resolveId(source, importer) {
      if (!source.includes('preload-helper') || !importer) return null
      const from = importer.replace(/\\/g, '/')
      if (!from.includes('/src/chrome/background/')) return null
      return serviceWorkerPreloadPath
    },
  }
}
const postmanLiteDist = fileURLToPath(new URL('./node_modules/postman-lite/dist', import.meta.url))
const buildTarget = resolveBuildTarget(process.env.BUILD_TARGET)
const outputDir =
  process.env.BUILD_OUTPUT_DIR ??
  fileURLToPath(new URL(buildTarget === 'firefox' ? './dist/firefox' : './dist/chromium', import.meta.url))

const protectionThreatsGenerated = (
  JSON.parse(readFileSync(join(rootDir, 'public/protection/threats.json'), 'utf8')) as { generated: string }
).generated

/** jsPDF optional deps are unused in this extension (no .html() / SVG pipeline). */
const jspdfOptionalStub = fileURLToPath(new URL('./src/shims/jspdf-optional-stub.ts', import.meta.url))
const browserFsAccessShim = fileURLToPath(new URL('./src/shims/browser-fs-access.ts', import.meta.url))
const JSPDF_OPTIONAL = new Set(['dompurify', 'html2canvas', 'canvg'])

/** Stub jsPDF-only optional imports. Mermaid needs the real DOMPurify `addHook`. */
function jspdfOptionalDeps(): Plugin {
  return {
    name: 'jspdf-optional-deps',
    resolveId(source, importer) {
      if (!JSPDF_OPTIONAL.has(source) || !importer) return null
      const from = importer.replace(/\\/g, '/')
      if (!from.includes('/node_modules/jspdf/')) return null
      return jspdfOptionalStub
    },
  }
}

// The content script is injected on demand via chrome.scripting, but the CRXJS loader
// dynamically imports its chunks, which Chrome only allows on pages listed in
// web_accessible_resources. CRXJS copies the sentinel content_scripts match there.
function exposeContentScriptChunks(): Plugin {
  return {
    name: 'expose-content-script-chunks',
    apply: 'build',
    enforce: 'post',
    writeBundle(options) {
      const manifestPath = join(options.dir ?? 'dist', 'manifest.json')
      const built = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        web_accessible_resources?: { matches?: string[] }[]
      }
      for (const entry of built.web_accessible_resources ?? []) {
        entry.matches = ['<all_urls>']
      }
      writeFileSync(manifestPath, `${JSON.stringify(built, null, 2)}\n`)
    },
  }
}

export default defineVitestConfig({
  plugins: [
    msimAliasPlugin(),
    letxpathAliasPlugin(),
    mindElixirAliasPlugin(),
    react(),
    tailwindcss(),
    crx({ manifest, browser: buildTarget === 'firefox' ? 'firefox' : 'chrome' }),
    exposeContentScriptChunks(),
    serviceWorkerPreloadHelper(),
    jspdfOptionalDeps(),
  ],
  define: {
    __PROTECTION_THREATS_GENERATED__: JSON.stringify(protectionThreatsGenerated),
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: [
      { find: 'postman-lite/core', replacement: `${postmanLiteDist}/core.js` },
      { find: /^postman-lite\/style\.css(\?.*)?$/, replacement: `${postmanLiteDist}/style.css$1` },
      { find: /^postman-lite$/, replacement: `${postmanLiteDist}/index.js` },
      { find: /^@\//, replacement: `${fileURLToPath(new URL('./src', import.meta.url))}/` },
      {
        find: /^@excaliself\//,
        replacement: `${fileURLToPath(new URL('./vendor/excaliself/src', import.meta.url))}/`,
      },
      { find: /^browser-fs-access$/, replacement: browserFsAccessShim },
    ],
  },
  build: {
    outDir: outputDir,
    modulePreload: false,
    // Gzipping ~800 chunks only to print their sizes adds seconds; check-startup-budget guards size instead.
    reportCompressedSize: false,
    rollupOptions: {
      input: {
        index: 'index.html',
        offscreen: 'offscreen.html',
        blocked: 'blocked.html',
        'adblock-popup': 'adblock-popup.html',
        recorder: 'recorder.html',
        recording: 'recording.html',
        'react-devtools-panel': 'react-devtools-panel.html',
        'script-sandbox': 'script-sandbox.html',
        simulator: 'simulator.html',
        draw: 'draw.html',
        'page-draw': 'page-draw.html',
        'web-notes': 'web-notes.html',
        'link-preview': 'link-preview.html',
        mindmap: 'mindmap.html',
      },
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/')
          if (norm.includes('/src/core/script-studio/')) return 'script-studio-core'
          if (norm.includes('node_modules/@codemirror/')) return 'codemirror'
        },
      },
    },
  },
  server: {
    fs: {
      // postman-lite may be linked from outside the workspace, and Vite refuses `?inline`
      // reads of files outside the allow list.
      allow: [searchForWorkspaceRoot(process.cwd()), realpathSync(postmanLiteDist)],
    },
  },
  optimizeDeps: {
    include: ['postman-lite', '@excalidraw/excalidraw', 'dompurify', 'mermaid'],
    exclude: ['browser-fs-access'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    exclude: [
      ...configDefaults.exclude,
      '.reference-repos/**',
      'universal-form-autofill/**',
      'website/**',
      'scripts/react-devtools/**',
      'vendor/mobile-simulator/**/*.spec.ts',
      'vendor/excaliself/**',
      'vendor/letxpath/**',
      'vendor/mind-elixir/**',
    ],
    css: false,
    pool: 'threads',
  },
})
