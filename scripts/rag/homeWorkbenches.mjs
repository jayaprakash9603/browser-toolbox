/**
 * Home workbench labels mirror `src/app/pages/home/homeConfig.ts` so RAG docs match the
 * actual Home UI (split Productivity / Browser / Social, Popular tools row, etc.).
 */

/** @typedef {{ id: string, name: string, description?: string }} HomeWorkbench */

/** From `src/app/pages/home/homeConfig.ts` POPULAR_TOOL_IDS */
export const HOME_POPULAR_TOOL_IDS = new Set([
  'privacy.ad-blocker',
  'privacy.web-protection',
  'design.responsive-viewer',
  'generators.qr-toolkit',
  'api.request-builder',
  'design.color-picker',
  'browser.picture-in-picture',
  'browser.internet-monitor',
  'productivity.form-autofill',
])

/** From `src/app/pages/home/homeConfig.ts` QUICK_ACTION_IDS */
export const HOME_QUICK_ACTION_IDS = new Set([
  'clipboard.manager',
  'productivity.tasks',
  'productivity.notes',
  'productivity.tab-manager',
])

/**
 * @param {{ sectionId?: string|null, category: string }} tool
 * @param {Array<{ id: string, name: string, description?: string }>} sections
 * @returns {HomeWorkbench|null}
 */
export function resolveHomeWorkbench(tool, sections) {
  const section = sections.find((s) => s.id === tool.sectionId)
  if (!section) return null

  if (section.id === 'productivity-browser') {
    if (tool.category === 'browser') {
      return { id: 'browser', name: 'Browser Workspace', description: section.description }
    }
    if (tool.category === 'sites') {
      return { id: 'social', name: 'Social & Platforms', description: section.description }
    }
    return {
      id: 'productivity',
      name: 'Productivity',
      description: 'Capture ideas, organize tasks and keep your day flowing.',
    }
  }

  return { id: section.id, name: section.name, description: section.description }
}