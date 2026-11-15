/** A file the simulator saved; `id` is Chrome's download id when it's known. */
export type SavedFile = { name: string; id: number | null };

const listeners = new Set<(file: SavedFile) => void>();

/** Calls `listener` with every file saved from now on; returns how to stop. */
export function onFileSaved(listener: (file: SavedFile) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const DOWNLOAD_PERMISSIONS: chrome.runtime.ManifestPermission[] = [
  "downloads",
  "downloads.open",
];

/** Chrome's downloads API, which is only there once its optional permission is granted. */
const downloadsApi = () =>
  (typeof chrome !== "undefined" &&
    (chrome as { downloads?: typeof chrome.downloads }).downloads) ||
  null;

/**
 * Saves `blob` as a download. Through `chrome.downloads` once its permission is granted, so the
 * download can be shown and opened later; until then through a link, as any page would.
 */
export async function saveFile(blob: Blob, name: string): Promise<void> {
  const url = URL.createObjectURL(blob);
  // Kept a while, as the download may still be reading it after this returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  let id: number | null = null;
  const downloads = downloadsApi();
  if (downloads) {
    try {
      id = await downloads.download({ url, filename: name });
    } catch {
      id = null;
    }
  }
  if (id === null) {
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
  }
  listeners.forEach((listener) => listener({ name, id }));
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Matches the file's name at the end of a path, also when Chrome added " (1)" to keep it apart. */
export function savedNamePattern(name: string): string {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  return `(^|[\\\\/])${escapeRegex(stem)}( \\(\\d+\\))?${escapeRegex(extension)}$`;
}

/**
 * Shows the saved file in its folder, or opens it, asking for the downloads permission the
 * first time. False when it can't: the permission was refused or the download is gone.
 */
export async function revealFile(file: SavedFile, action: "show" | "open"): Promise<boolean> {
  if (typeof chrome === "undefined" || !chrome.permissions?.request) return false;
  let granted = false;
  try {
    granted = await chrome.permissions.request({ permissions: DOWNLOAD_PERMISSIONS });
  } catch {
    return false;
  }
  const downloads = downloadsApi();
  if (!granted || !downloads) return false;
  let id = file.id;
  if (id === null) {
    const [item] = await downloads.search({
      filenameRegex: savedNamePattern(file.name),
      orderBy: ["-startTime"],
      limit: 1,
    });
    id = item?.id ?? null;
  }
  if (id === null) return false;
  try {
    if (action === "show") downloads.show(id);
    else await downloads.open(id);
    return true;
  } catch {
    return false;
  }
}
