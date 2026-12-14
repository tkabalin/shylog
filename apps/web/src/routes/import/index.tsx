import { useEffect, useRef, useState } from "react"
import { IconChevronRight, IconFileUpload } from "@tabler/icons-react"
import { createFileRoute } from "@tanstack/react-router"
import { cn } from "cn"

import { OfflineMark } from "@/components/offline-mark"
import {
  loadPending,
  uploadExport,
  useImport,
  type LastImport,
} from "@/data/import"
import { useDiveComputer } from "@/data/dive-computer"
import { dayMonth } from "@/format/dates"
import { useConnected } from "@/data/sync-status"
import { useDesk } from "@/hooks/use-desk"
import { Progress } from "@/components/progress"
import { localDate, useComputerDownload } from "@/import/computer-download"
import { ReviewPeek, ReviewSheet, useReviewData } from "@/import/review-sheet"
import { ConfirmSheet } from "@/import/sheets"
import { rootFlag } from "@/lib/root-flag"

export const Route = createFileRoute("/import/")({
  component: ImportPage,
})

// The bar takes the tab bar's top line while it shows (see index.css).
const flagBottomBar = rootFlag("data-bottom-bar")

// The last import as one muted line: "Last import Sun 29 Nov · 4 paired ·
// 1 new", the left-out dives the review included counted as new.
function lastImportLine(last: LastImport) {
  const added = last.added + last.included
  const counts = [
    last.paired > 0 && `${last.paired} paired`,
    (added > 0 || !last.paired) && `${added} new`,
  ].filter(Boolean)
  return `Last import ${dayMonth(localDate(new Date(last.at)))} · ${counts.join(" · ")}`
}

// The dive computer when this instance has its cable, the Subsurface
// upload and the last import, with the review as a sheet over them, or its
// peek once swiped away (issue #189). Pages pushed over the sheet come
// back to it open.
function ImportPage() {
  const { loaded, preview, lastImport, sheet } = useImport()
  const data = useReviewData()
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  // A file chosen while a review waits, until the diver says to replace it.
  const [replacing, setReplacing] = useState<File | null>(null)
  // Held in the store, so the review waits for the new preview even after
  // leaving Import mid-download and coming back.
  const downloading = useDiveComputer().step.kind === "downloading"
  const [error, setError] = useState<string>()
  const desk = useDesk()
  // The server reads the file and the watch, so neither works offline.
  const connected = useConnected()
  const waiting = !!preview && !uploading && !downloading
  const computer = useComputerDownload({
    connected,
    uploading,
    waiting,
  })

  useEffect(() => {
    // Asked again once back online.
    if (connected) loadPending().catch(() => {})
  }, [connected])

  const choose = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    setError(undefined)
    try {
      await uploadExport(file)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
    setUploading(false)
    // The same file can be chosen again after a failure.
    if (input.current) input.current.value = ""
  }

  // Greyed where it is offline and while the watch downloads, as the
  // server reads one thing at a time.
  const dim = !connected || downloading
  const review = waiting && data
  // A discarded review keeps its last data while its sheet slides away.
  const [kept, setKept] = useState(data)
  if (data && data !== kept) setKept(data)
  const sheetData = review || (preview ? null : kept)
  const bar = review ? (
    <ReviewPeek data={data} inline={desk} />
  ) : (
    computer?.actions
  )

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-1 flex-col gap-7 px-4 pt-[calc(3.75rem+env(safe-area-inset-top))] pb-10 md:mx-auto md:w-full md:max-w-xl">
        <h1 className="sr-only">Import</h1>
        {computer && (
          <div className="flex flex-col gap-4">
            {computer.hero}
            {/* With a mouse the buttons, or the waiting import, stay under
                the watch. */}
            {desk && bar}
          </div>
        )}
        {desk && !computer && review && bar}

        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-card py-3 pr-3.5 pl-3 ring-1 ring-foreground/10 transition-colors duration-150 select-none [-webkit-touch-callout:none] hover:bg-muted/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:pointer-events-none data-press:bg-muted/60 data-press:duration-0">
            {" "}
            <input
              ref={input}
              type="file"
              disabled={dim || uploading}
              accept=".uddf,.xml"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file && preview) setReplacing(file)
                else void choose(file)
              }}
            />
            <span
              aria-hidden
              className={cn(
                "inline-flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground transition-opacity duration-150 ease-out",
                dim && "opacity-45"
              )}
            >
              <IconFileUpload className="size-[21px] stroke-[1.8]" />
            </span>
            <span
              className={cn(
                "flex min-w-0 flex-1 flex-col gap-px transition-opacity duration-150 ease-out",
                dim && "opacity-45"
              )}
            >
              <span className="text-[15px] font-medium">
                {uploading ? "Reading your export" : "Import a Subsurface file"}
              </span>
              {uploading ? (
                // The preview comes back in one response, so the bar can't
                // say how far along it is.
                // At the subtitle's line height, so the row keeps its own.
                <span className="flex h-lh items-center text-[13px]">
                  <Progress label="Reading your export" />
                </span>
              ) : (
                <span className="text-[13px] text-muted-foreground">
                  File › Export › UDDF
                </span>
              )}
            </span>
            {/* The page's one sign that the server is out of reach, beside
                the chevron rather than in its place. */}
            <OfflineMark show={!connected} />
            {!uploading && (
              <IconChevronRight
                aria-hidden
                className={cn(
                  "size-4.5 shrink-0 text-muted-foreground/60 transition-opacity duration-150 ease-out",
                  dim && "opacity-45"
                )}
              />
            )}
          </label>
          {error && (
            <p
              role="alert"
              className="px-1 text-[13px] text-pretty text-destructive"
            >
              {error}
            </p>
          )}
        </div>

        {loaded && lastImport && (
          <p className="-mt-3 px-1 text-[13px] text-muted-foreground tabular-nums">
            {lastImportLine(lastImport)}
          </p>
        )}
      </div>
      {/* On a phone the watch's buttons sit above the tab bar, in thumb
          reach, with its progress in their place while it's read, and the
          waiting import's peek in theirs. */}
      {!desk && review && bar}
      {!desk && !review && computer?.actions && (
        <div
          ref={flagBottomBar}
          className="bottom-bar sticky bottom-0 z-10 border-t bg-background px-4 py-3 md:px-[calc(max(0rem,(100%-36rem)/2)+1rem)]"
        >
          {computer.actions}
        </div>
      )}
      <ConfirmSheet
        open={replacing != null}
        onOpenChange={(next) => {
          if (next) return
          setReplacing(null)
          if (input.current) input.current.value = ""
        }}
        title="Replace the waiting import?"
        body="Its review and the choices made in it are discarded, and this file is reviewed instead."
        confirm="Replace import"
        cancel="Keep it"
        destructive
        onConfirm={() => {
          const file = replacing
          setReplacing(null)
          void choose(file ?? undefined)
        }}
        onCancel={() => {
          setReplacing(null)
          if (input.current) input.current.value = ""
        }}
      />
      {sheetData && (
        <ReviewSheet
          data={sheetData}
          open={!!review && sheet}
          onClosed={() => !data && setKept(null)}
        />
      )}
    </div>
  )
}
