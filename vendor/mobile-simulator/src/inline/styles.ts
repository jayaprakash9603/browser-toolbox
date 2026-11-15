import css from "@/styles/globals.css?inline";

const PROPERTY_RULE = /@property\s+[^{}]+\{[^{}]*\}/g;

/**
 * The simulator's stylesheet, made to work in a shadow root on someone else's page. Its theme
 * variables move from `:root` to the shadow host, and sizes in `rem` become pixels, because a
 * `rem` follows the page's root font size, which plenty of sites change.
 */
/** rem to px, in a declaration's value only. */
function pxValues(declarations: string): string {
  return declarations.replace(
    /(-?\d*\.?\d+)rem\b/g,
    (_, n: string) => `${+(Number(n) * 16).toFixed(3)}px`,
  );
}

/** Converts a stylesheet for a shadow root. Exported so the rules can be tested on a fixture. */
export function toShadowCss(source: string): string {
  return (
    source
      .replace(PROPERTY_RULE, "")
      .replace(/:root\b/g, ":host")
      // Selectors are left alone: a class such as `bottom-[calc(...+1rem)]` is escaped in its
      // selector, and changing that text would stop the class from matching. Only the values
      // inside each `{ ... }` change.
      .replace(/\{([^{}]*)\}/g, (_, declarations: string) => `{${pxValues(declarations)}}`)
  );
}

/**
 * The `@property` rules Tailwind relies on. They only take effect in the document's own
 * stylesheets, and registering a property the page doesn't use changes nothing for the page.
 */
export function documentStyles(): string {
  return (css.match(PROPERTY_RULE) ?? []).join("\n");
}

export function shadowStyles(): string {
  return toShadowCss(css);
}
