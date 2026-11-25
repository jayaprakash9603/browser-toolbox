export { toolRegistry } from './toolRegistry'
export { categoryRegistry } from './categoryRegistry'
export { defineTool } from './defineTool'
export { SECTIONS, getSection, getSectionForTool, isPrimaryTool } from './sections'
export { WORKSPACES, getWorkspace, getWorkspaceForTool, isWorkspaceChild } from './workspaces'
export { groupToolsByToolkit } from './groupTools'
export { TOOLKIT_GROUP_IDS, TOOLKIT_GROUP_LABEL_KEYS } from './toolkitGroups'
export type { ToolkitGroupId } from './toolkitGroups'
export type {
  ToolDefinition,
  ToolSearchEntry,
  CategoryDefinition,
  ToolCapability,
  ToolStatus,
  ContextSurface,
} from './types'
export {
  UNAVAILABLE_CONTEXT,
  isFeatureEnabled,
  isVisible,
  needsBackend,
  resolveToolAvailability,
} from './availability'
export type {
  Availability,
  AvailabilityContext,
  AvailabilityManifest,
  AvailabilityModule,
  BackendConnectionStatus,
  ToolRequirements,
} from './availability'
