import { useEffect, useRef, useState } from "react";
import { ExternalLink, FolderOpen, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { onFileSaved, revealFile, type SavedFile } from "@/lib/downloads";

const SHOW_MS = 8000;

/** After a screenshot, recording or GIF is saved: its name, and buttons to find or open it. */
export function DownloadToast() {
  const [file, setFile] = useState<SavedFile | null>(null);
  const [count, setCount] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const timer = useRef(0);

  useEffect(
    () =>
      onFileSaved((saved) => {
        setFile(saved);
        setProblem(null);
        // Several files saved together, as full-page screenshots are, share one toast.
        setCount((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    if (!file || hovered) return;
    timer.current = window.setTimeout(() => {
      setFile(null);
      setCount(0);
    }, SHOW_MS);
    return () => clearTimeout(timer.current);
  }, [file, count, hovered, problem]);

  if (!file) return null;

  const reveal = async (action: "show" | "open") => {
    const done = await revealFile(file, action);
    if (done) {
      setFile(null);
      setCount(0);
    } else {
      setProblem(
        "Chrome didn't allow it, or the download has gone. Find it in Chrome's downloads (Ctrl+J).",
      );
    }
  };

  return (
    <div
      role="status"
      aria-label="Saved"
      data-download-toast
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="bg-foreground text-background animate-in fade-in slide-in-from-bottom-2 fixed bottom-[calc(var(--rail-bottom,0px)+var(--studio-bar,0px)+1rem)] left-[calc(50%+(var(--rail-left,0px)-var(--rail-right,3.5rem))/2)] z-[70] w-[min(28rem,calc(100vw-6rem))] -translate-x-1/2 rounded-xl px-3.5 py-2.5 shadow-2xl duration-200"
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[0.6875rem] opacity-70">
            {count > 1 ? `${count} files saved` : "Saved"}
          </p>
          <p className="truncate text-xs font-medium" title={file.name}>
            {file.name}
          </p>
        </div>
        <Button
          size="sm"
          variant="plain"
          className="text-background hover:bg-background/15 h-7 px-2 text-xs"
          onClick={() => void reveal("show")}
        >
          <FolderOpen />
          Show in folder
        </Button>
        <Button
          size="sm"
          variant="plain"
          className="text-background hover:bg-background/15 h-7 px-2 text-xs"
          onClick={() => void reveal("open")}
        >
          <ExternalLink />
          Open
        </Button>
        <Button
          size="icon-sm"
          variant="plain"
          aria-label="Close"
          className="text-background hover:bg-background/15 size-7 rounded-full"
          onClick={() => {
            setFile(null);
            setCount(0);
          }}
        >
          <X />
        </Button>
      </div>
      {problem && <p className="mt-1.5 text-[0.6875rem] leading-snug opacity-80">{problem}</p>}
    </div>
  );
}
