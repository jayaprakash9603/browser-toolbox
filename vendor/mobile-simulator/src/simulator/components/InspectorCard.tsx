import { useState } from "react";
import { Check, Copy, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { INSPECT_STYLES, differingStyles, stylesAsCss, type InspectInfo } from "../inspector";

export type Inspected = {
  /** The device the element was picked in. */
  source: string;
  selector: string;
  /** What each device found, by pane key; null where it didn't find the element. */
  reports: Record<string, InspectInfo | null>;
};

/** The pinned element's styles on each device side by side, with the ones that differ marked. */
export function InspectorCard({
  inspected,
  columns,
  onClose,
}: {
  inspected: Inspected;
  /** Each device's pane key and name, in the order they're shown. */
  columns: readonly { key: string; name: string }[];
  onClose: () => void;
}) {
  const [onlyDiffering, setOnlyDiffering] = useState(false);
  const [copied, setCopied] = useState<"selector" | "styles" | null>(null);
  const shown = columns.filter((c) => c.key in inspected.reports);
  const reports = shown.map((c) => inspected.reports[c.key] ?? null);
  const differ = differingStyles(reports);
  const source = inspected.reports[inspected.source];
  const rows = INSPECT_STYLES.filter(
    (name) => (!onlyDiffering || differ.has(name)) && reports.some((r) => r?.styles[name]),
  );

  const copy = async (what: "selector" | "styles") => {
    const text =
      what === "selector"
        ? inspected.selector
        : stylesAsCss(inspected.selector, source?.styles ?? {});
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <aside
      aria-label="Inspected element"
      data-inspector-card
      onClick={(e) => e.stopPropagation()}
      className="border-border/70 bg-background fixed bottom-[calc(var(--rail-bottom,0px)+var(--studio-bar,0px)+0.75rem)] left-[calc(var(--rail-left,0px)+0.75rem)] z-40 flex max-h-[min(30rem,calc(100vh-1.5rem-var(--rail-top,0px)-var(--rail-bottom,0px)))] w-[min(36rem,calc(100vw-6rem))] flex-col overflow-hidden rounded-xl border shadow-xl"
    >
      <div className="border-border/60 bg-card/80 flex items-center gap-2 border-b px-3 py-2">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-mono text-xs font-semibold">{source?.label}</h2>
          <p className="text-muted-foreground truncate font-mono text-[0.6875rem]">
            {inspected.selector}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={() => void copy("selector")}
        >
          {copied === "selector" ? <Check /> : <Copy />}
          Copy selector
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={() => void copy("styles")}
        >
          {copied === "styles" ? <Check /> : <Copy />}
          Copy styles
        </Button>
        <Button
          variant="plain"
          size="icon-sm"
          className="rounded-full"
          aria-label="Close inspected element"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <div className="flex items-center gap-2 px-3 py-1.5 text-[0.6875rem]">
        <Switch
          id="inspect-only-differing"
          checked={onlyDiffering}
          onCheckedChange={setOnlyDiffering}
        />
        <label htmlFor="inspect-only-differing" className="text-muted-foreground">
          Only styles that differ ({differ.size})
        </label>
      </div>
      <div className="min-h-0 flex-1 scrollbar-thin overflow-auto">
        <table className="w-full border-collapse font-mono text-[0.6875rem]">
          <thead className="bg-card sticky top-0">
            <tr>
              <th className="text-muted-foreground px-3 py-1 text-left font-medium">Style</th>
              {shown.map((c) => (
                <th key={c.key} className="px-2 py-1 text-left font-sans font-semibold">
                  {c.name}
                  <span className="text-muted-foreground block font-mono font-normal">
                    {inspected.reports[c.key]
                      ? `${Math.round(inspected.reports[c.key]!.width)} × ${Math.round(inspected.reports[c.key]!.height)}`
                      : "…"}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((name) => (
              <tr
                key={name}
                data-differs={differ.has(name) || undefined}
                className={cn("border-border/40 border-t", differ.has(name) && "bg-amber-500/10")}
              >
                <td className="text-muted-foreground px-3 py-1 whitespace-nowrap">{name}</td>
                {shown.map((c, i) => (
                  <td
                    key={c.key}
                    className={cn(
                      "max-w-48 truncate px-2 py-1",
                      differ.has(name) && "font-semibold text-amber-700 dark:text-amber-300",
                    )}
                    title={reports[i]?.styles[name]}
                  >
                    {reports[i] ? reports[i]!.styles[name] : "not found"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </aside>
  );
}
