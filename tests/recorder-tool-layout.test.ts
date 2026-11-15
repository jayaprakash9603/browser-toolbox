import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const TOOL = resolve(process.cwd(), 'src/tools/screenshots/recorder/Tool.tsx')
const SEGMENTED = resolve(process.cwd(), 'src/shared/components/ui/segmented.tsx')
const TOOL_PAGE = resolve(process.cwd(), 'src/shared/components/ToolPage.tsx')

describe('screen recorder side panel layout', () => {
  const tool = readFileSync(TOOL, 'utf8')
  const segmented = readFileSync(SEGMENTED, 'utf8')
  const page = readFileSync(TOOL_PAGE, 'utf8')

  it('keeps quality and device controls inside the panel width', () => {
    expect(tool).toContain('min-w-0 max-w-full')
    expect(tool).toContain('overflow-x-clip')
    expect(tool).toContain('break-words')
    expect(tool).toContain('device.deviceId !== \'default\'')
    expect(page).toContain('overflow-x-clip')
  })

  it('stretches segmented options instead of scrolling them sideways', () => {
    expect(segmented).not.toContain('overflow-x-auto')
    expect(segmented).not.toContain('min-w-max')
    expect(segmented).toContain("fullWidth && 'flex w-full min-w-0'")
    expect(segmented).toContain('min-w-0 flex-1 truncate')
  })
})
