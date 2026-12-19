/**
 * Host overlay for the XPath-to-CSS converter.
 *
 * conversion.ts has no imports and touches no DOM or state, so the vendored module is re-exported unchanged. The
 * overlay exists so app code imports '@letxpath/conversion' like the other LetXPath modules, and so the vendor path
 * stays in one place. Do not add vendor imports that reach state.ts or content.ts here.
 */
export { isValidXPath, xPathToCss } from '@letxpath-upstream/app/src/conversion'
