import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import prettier from 'eslint-config-prettier'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores([
    'dist',
    'coverage',
    '.reference-repos',
    'universal-form-autofill',
    'website',
    // Python backend; linted with ruff and mypy.
    'server',
    // Copied from the website by scripts/sync-website-demos.mjs and linted there.
    'src/app/demos/tools',
    'public/form-autofill',
    'public/react-devtools/**',
    'vendor/react-devtools/**',
    'scripts/react-devtools/.cache/**',
    'vendor/mobile-simulator/**',
    'vendor/excaliself/**',
    // Upstream copy with a getRandomValues cast for tsgo; keep vendor formatting.
    'src/simulator-host/overrides/shared/agent-protocol.ts',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      prettier,
    ],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'react-refresh/only-export-components': [
        'warn',
        { allowExportNames: ['buttonVariants', 'badgeVariants', 'useRouter', 'useTextStats'] },
      ],
    },
  },
])
