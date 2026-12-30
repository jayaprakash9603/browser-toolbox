/** Hard limits for mind map input and documents. Changing a value is a schema-compatibility decision. */
export const LIMITS = {
  maxInputBytes: 5 * 1024 * 1024,
  maxTopics: 20_000,
  maxDepth: 100,
  maxRelations: 5_000,
  maxTitleLength: 200,
  maxTopicTextLength: 500,
  maxNotesLength: 50_000,
  maxTags: 20,
  maxTagLength: 32,
  maxIcons: 8,
  maxUrlLength: 2048,
  maxRelationLabelLength: 80,
  maxImageBytes: 1024 * 1024,
  maxMapImageBytes: 25 * 1024 * 1024,
  maxYamlAliases: 100,
} as const
