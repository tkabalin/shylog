import { useEffect, useRef, useState, type ReactNode } from "react"
import { IconDeviceWatch, IconUpload } from "@tabler/icons-react"
import { cn } from "cn"

import d4i from "@/assets/dive-computers/d4i.webp"
import zoopNovo from "@/assets/dive-computers/zoop-novo.webp"
import { Progress } from "@/components/progress"
import { Button } from "@/components/ui/button"
import {
  computerProgress,
  downloadDives,
  loadDiveComputer,
  useDiveComputer,
  type ComputerError,
} from "@/data/dive-computer"
import { computerName } from "@/dive/form/values"
import { dayMonth, pad } from "@/format/dates"
import { bigButton } from "@/import/parts"

// The owner's own pictures of the two supported watches, on solid white,
// so they sit on a white tile in either theme.
const pictures: Record<string, string> = {
  "Suunto D4i": d4i,
  "Suunto Zoop Novo": zoopNovo,
}

// What a failure says, as a title over the server's words.
function failedTitle(error: ComputerError, name: string | null) {
  switch (error.reason) {
    case "noCable":
      return "No cable"
    case "noWatch":
      return "No dive computer answering"
    case "stopped":
      return name
        ? `Your ${name} stopped answering`
        : "Your dive computer stopped answering"
    case "unreachable":
      return "Couldn’t reach Shylog"
    case "other":
      return "Another dive computer"
    case "busy":
      return "The cable is in use"
    default:
      return "The download failed"
  }
}

// When the watch was last downloaded, on the phone's clock: "today · 18:20",
// "Sun 29 Nov · 18:20".
export function downloadedAt(at: string, now = new Date()) {
  const date = new Date(at)
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const day = localDate(date)
  return `${day === localDate(now) ? "today" : dayMonth(day)} · ${time}`
}

// A server instant's day on the phone's clock, as a wall-clock date.
export const localDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

// What to do about a failure, naming the watch where the app knows it.
const advice = (
  reason: ComputerError["reason"],
  name: string | null
): string | undefined => {
  const watch = `the ${name ?? "watch"}`
  return {
    noCable: "Plug the cable into the server, then try again.",
    busy: "Another download is reading the watch. Try again in a minute.",
    noWatch: `Check ${watch} is seated in the cable and awake.`,
    stopped: `Check ${watch} is still seated in the cable.`,
    failed: `Check ${watch} is seated in the cable, then try again.`,
    unreachable: "Check your connection, then try again.",
  }[reason as string]
}

// Its picture on a white tile, or a watch icon for a model without one, in
// the same box either way, so the hero keeps its height between states.
function Picture({ model, muted }: { model: string | null; muted: boolean }) {
  const src = model ? pictures[model] : undefined
  if (!src)
    // A tile the photo's size, so the hero doesn't open a gap above
    // its title.
    return (
      <span
        aria-hidden
        className={cn(
          "flex size-54 items-center justify-center rounded-3xl bg-muted transition-colors duration-150 ease-out",
          muted ? "text-muted-foreground/60" : "text-muted-foreground"
        )}
      >
        <IconDeviceWatch className="size-24 stroke-[1.25]" />
      </span>
    )
  return (
    <img
      src={src}
      alt=""
      width={216}
      height={216}
      draggable={false}
      className={cn(
        // On the white page in light mode the tile needs no edge; no
        // long-press menu, as it isn't content to save.
        "size-54 rounded-3xl bg-white object-contain transition-[opacity,filter] duration-150 ease-out select-none [-webkit-touch-callout:none] dark:ring-1 dark:ring-white/10",
        muted && "opacity-50 grayscale"
      )}
    />
  )
}

// The Import screen's dive computer (see Downloading from the dive computer
// in the spec): Download dives opens the watch and reads it in one go, and
// nothing touches the watch before the tap, as opening it holds the cable.
// Hero and buttons come apart, as a phone puts the buttons above the tab
// bar; null when downloading is off.
export function useComputerDownload({
  connected,
  uploading,
  waiting,
}: {
  connected: boolean
  // A file being read, as the server takes one import at a time.
  uploading: boolean
  // An import waiting for review, which a download would replace.
  waiting: boolean
}): { hero: ReactNode; actions: ReactNode } | null {
  const { enabled, computer, step } = useDiveComputer()
  const [read, setRead] = useState<number | null>(null)
  const slot = useRef<HTMLDivElement>(null)
  // The button pressed gives way to the bar, or the bar to buttons, so
  // focus that fell to the page moves to whatever took its place.
  const shown = useRef(step.kind)
  useEffect(() => {
    if (shown.current === step.kind) return
    shown.current = step.kind
    if (document.activeElement === document.body) slot.current?.focus()
  }, [step.kind])

  useEffect(() => {
    if (connected) void loadDiveComputer()
  }, [connected])

  // The download answers only once the dives are matched, so how much of
  // the watch it has read is asked for alongside, one ask at a time.
  const downloading = step.kind === "downloading"
  useEffect(() => {
    if (!downloading) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const ask = async () => {
      const progress = await computerProgress()
      if (stopped) return
      // A read that ended, often early at the last dive downloaded, is
      // whole: the bar fills while the dives are matched.
      setRead((before) => progress ?? (before == null ? null : 1))
      timer = setTimeout(() => void ask(), 250)
    }
    void ask()
    return () => {
      stopped = true
      clearTimeout(timer)
      setRead(null)
    }
  }, [downloading])

  if (!enabled) return null

  // The new preview opens the review sheet over Import (startReview).
  const download = (readAll: boolean) => downloadDives(readAll)

  const name = computer ? computerName(computer.model) : null
  const disabled = !connected || uploading
  // Greyed offline and while a file uploads.
  const offline =
    "disabled:bg-muted disabled:text-muted-foreground/60 disabled:opacity-100"
  const downloadButton = (label: string) => (
    <Button
      size="lg"
      disabled={disabled}
      onClick={() => void download(false)}
      className={cn("w-full", bigButton, offline)}
    >
      <IconUpload aria-hidden data-icon="inline-start" />
      {label}
    </Button>
  )
  const lastDownloaded =
    computer?.lastDownloadAt &&
    `Last downloaded ${downloadedAt(computer.lastDownloadAt)}`

  let title: string
  let detail: ReactNode
  let actions: ReactNode = null
  let progress: ReactNode = null
  switch (step.kind) {
    case "idle":
      // While an import waits, the watch is named as the tab's subject;
      // a download would replace the import, so it isn't offered.
      title = waiting
        ? (name ?? "Your dive computer")
        : `Download from your ${name ?? "dive computer"}`
      // While its first import waits, "nothing imported yet" read as if the
      // waiting dives had gone missing.
      detail =
        lastDownloaded ||
        (waiting
          ? null
          : name
            ? "Nothing imported from it yet"
            : "Put it on the server’s cable.")
      actions = !waiting && downloadButton("Download dives")
      break
    case "downloading": {
      // Opening the watch has no progress to show; reading it does.
      const looking = read == null
      const subject = name ? `your ${name}` : "your dive computer"
      title = looking ? `Looking for ${subject}` : `Reading ${subject}`
      detail = looking
        ? "Opening it on the server’s cable"
        : step.readAll
          ? "Every dive on it, which takes up to half a minute"
          : "Reading, then matching its dives with your log"
      progress = <Progress label={title} value={looking ? null : read} />
      break
    }
    case "nothingNew":
      title = "No new dives"
      detail = computer?.lastDownloadAt
        ? `Your ${name ?? "dive computer"} has nothing new since ${dayMonth(localDate(new Date(computer.lastDownloadAt)))}.`
        : `Your ${name ?? "dive computer"} has nothing new since your last download.`
      // Reading every dive again, for a dive skipped in an earlier review,
      // lives only here, where it helps.
      actions = (
        <>
          {downloadButton("Download dives")}
          <Button
            variant="ghost"
            disabled={disabled}
            onClick={() => void download(true)}
            // Sized as the app's other ghost buttons under a primary one.
            className={cn(
              "w-full text-primary disabled:text-muted-foreground/60 disabled:opacity-100",
              bigButton
            )}
          >
            Read every dive again
          </Button>
        </>
      )
      break
    case "failed":
      title = failedTitle(step.error, name)
      detail = advice(step.error.reason, name) ?? step.error.message
      actions = downloadButton("Try again")
      break
  }

  return {
    hero: (
      <div
        aria-live="polite"
        className="flex flex-col items-center gap-4 px-1 text-center"
      >
        <Picture
          model={computer?.model ?? null}
          muted={!connected || step.kind === "failed"}
        />
        <span className="flex flex-col gap-1">
          <span className="text-[22px] font-semibold tracking-[-0.02em] text-balance">
            {title}
          </span>
          <span className="text-[15px] leading-[1.45] text-pretty text-muted-foreground tabular-nums">
            {detail}
          </span>
        </span>
      </div>
    ),
    // The bar stands where the buttons were while the watch is read, at a
    // button's height, so the screen and the phone's bar stay put; each
    // step's content fades in. A phone keeps the primary button lowest.
    actions: (progress || actions) && (
      <div
        key={step.kind}
        ref={slot}
        tabIndex={-1}
        className="flex flex-col-reverse gap-1 transition-opacity duration-150 ease-out outline-none starting:opacity-0 desk:flex-col desk:gap-2"
      >
        {progress ? (
          <div className="flex h-12 items-center desk:h-9">{progress}</div>
        ) : (
          actions
        )}
      </div>
    ),
  }
}
