import { useEffect, useMemo, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import type { Dive } from "@/data/db"
import { saveFile } from "@/data/export"
import { useDesk } from "@/hooks/use-desk"
import { capture, drawn } from "./share"

export interface ShareOptions {
  // Leave out notes, gear, gas and its figures, people, the Dive section
  // (type, course, trip, tags, weight), and how the dive felt.
  personal: boolean
  profile: boolean
}

interface Shot {
  key: string
  files: File[]
  urls: string[]
}

// Share dive: the page drawn again off screen as the switches leave it, and
// its image ready before Share is tapped, as iOS refuses a share sheet that
// opens more than a moment after the tap.
export function ShareSheet({
  open,
  onOpenChange,
  dive,
  render,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  dive: Dive
  render: (share: ShareOptions) => ReactNode
}) {
  const desk = useDesk()
  const [personal, setPersonal] = useState(true)
  const [profile, setProfile] = useState(true)
  const share = useMemo(() => ({ personal, profile }), [personal, profile])
  const [copy, setCopy] = useState<HTMLDivElement | null>(null)
  // An image is for one set of choices, and one for earlier choices shows
  // dimmed until the next replaces it. Each opening draws afresh, as the
  // dive may have been edited since.
  const [opened, setOpened] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const key = `${opened} ${personal} ${profile} ${attempt}`
  const [shot, setShot] = useState<Shot | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const failed = failure === key
  const building = shot?.key !== key && !failed

  useEffect(() => {
    if (!open || !copy) return
    let stale = false
    void (async () => {
      try {
        await drawn(copy, !share.profile && !!dive.sparkline)
        if (stale) return
        const files = await capture(
          copy,
          `dive-${dive.startTime.slice(0, 10)}.png`
        )
        if (stale) return
        setShot((old) => {
          old?.urls.forEach((url) => URL.revokeObjectURL(url))
          return {
            key,
            files,
            urls: files.map((file) => URL.createObjectURL(file)),
          }
        })
      } catch {
        if (!stale) setFailure(key)
      }
    })()
    return () => {
      stale = true
    }
  }, [open, copy, share, dive, key])

  function change(next: boolean) {
    if (!next) setOpened((n) => n + 1)
    onOpenChange(next)
  }

  const ready = !!shot && !building
  async function send() {
    if (!shot) return
    try {
      await saveFile(shot.files, desk)
      change(false)
    } catch {
      setFailure(key)
    }
  }

  // A phone's width on every device, so a dive shared from a desktop looks
  // the same as one from a phone and stays tall, as chats and stories want.
  const width = 390

  const body = (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pt-2">
      <div
        className={cn(
          "relative overflow-y-auto overscroll-contain rounded-xl border bg-background",
          desk ? "h-80" : "h-[40vh]"
        )}
      >
        {/* Each image the dive is cut into, with a line between. */}
        {shot && (
          <div
            className={cn(
              "flex flex-col divide-y transition-opacity duration-150",
              building && "opacity-50"
            )}
          >
            {shot.urls.map((url, i) => (
              <img
                key={url}
                src={url}
                alt={
                  shot.urls.length > 1
                    ? `The dive as it will be shared, image ${i + 1} of ${shot.urls.length}`
                    : "The dive as it will be shared"
                }
                className="w-full"
              />
            ))}
          </div>
        )}
        {building && (
          <div className="absolute inset-0 grid place-items-center">
            <Spinner className="size-6 text-muted-foreground" />
          </div>
        )}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          The image couldn’t be made.{" "}
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="font-medium underline underline-offset-2"
          >
            Try again
          </button>
        </p>
      )}
      <div className="flex flex-col divide-y">
        <Choice
          label="Leave out personal details"
          note="Type, tags, trip, gas, gear, people and notes"
          checked={personal}
          onChange={setPersonal}
          desk={desk}
        />
        {dive.sparkline && (
          <Choice
            label="Leave out the profile"
            checked={profile}
            onChange={setProfile}
            desk={desk}
          />
        )}
      </div>
    </div>
  )

  return (
    <>
      <Drawer showSwipeHandle open={open} onOpenChange={change}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Share dive</DrawerTitle>
          </DrawerHeader>
          {body}
          {desk ? (
            <DrawerFooter>
              <Button variant="outline" onClick={() => change(false)}>
                Cancel
              </Button>
              <Button disabled={!ready} onClick={send}>
                {shot && shot.files.length > 1 ? "Save images" : "Save image"}
              </Button>
            </DrawerFooter>
          ) : (
            <div className="flex flex-col gap-2 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button
                className="h-12 rounded-[14px] text-base font-semibold"
                disabled={!ready}
                onClick={send}
              >
                Share
              </Button>
              <Button
                variant="ghost"
                className="h-12 rounded-[14px] text-base font-semibold text-primary"
                onClick={() => change(false)}
              >
                Cancel
              </Button>
            </div>
          )}
        </DrawerContent>
      </Drawer>
      {/* Laid out off screen, never seen or reached, for the image. The
          crosshair and its readings go, as a picture can't be scrubbed. */}
      {open &&
        createPortal(
          <div
            aria-hidden
            inert
            className="pointer-events-none fixed top-0 -left-[10000px]"
            style={{ width }}
          >
            <div
              ref={setCopy}
              data-share-copy=""
              className="flex flex-col gap-6 bg-background px-4 pt-5 pb-8 [&_[data-slot=crosshair]]:hidden [&_[data-slot=lane-reading]]:hidden [&_[data-slot=popover-trigger]]:hidden [&_[data-slot=readout]]:hidden"
            >
              {render(share)}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

function Choice({
  label,
  note,
  checked,
  onChange,
  desk,
}: {
  label: string
  note?: string
  checked: boolean
  onChange: (checked: boolean) => void
  desk: boolean
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-4 select-none",
        desk ? "min-h-10 py-2 text-sm" : "min-h-11 py-2.5 text-base"
      )}
    >
      <span className="flex flex-1 flex-col gap-0.5">
        {label}
        {note && (
          <span
            className={cn(
              "text-muted-foreground",
              desk ? "text-xs" : "text-[13px]"
            )}
          >
            {note}
          </span>
        )}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}
