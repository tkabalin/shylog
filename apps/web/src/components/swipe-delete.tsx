import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react"
import { IconTrash } from "@tabler/icons-react"
import { toast } from "sonner"
import { cn } from "cn"

// Motion's animate, fetched once a swipeable row is on screen, so a Log
// with no drafts never loads it.
let motion: Promise<typeof import("motion")> | undefined
const loadMotion = () => (motion ??= import("motion"))

// The Delete a row shows swiped open, and the gap before it, as iOS 26's
// list rows have.
const action = 80
const gap = 8
const opened = -(action + gap)
// How far a finger moves before the swipe or the page's scroll takes it.
const slop = 10
// Let go past this share of the row's width and it deletes outright; only
// where the finger is counts, so a quick flick opens the row at most.
const reach = 0.55
// Critically damped, as a drag lets go into it (apple-design). Done within
// half a pixel, or Motion's default rest waits long after it looks still.
const settle = {
  type: "spring",
  visualDuration: 0.3,
  bounce: 0,
  restDelta: 0.5,
  restSpeed: 10,
} as const

// Past the bound the row follows less the further it goes.
const rubberband = (over: number, size: number) =>
  (over * size * 0.55) / (size + 0.55 * Math.abs(over))

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches

interface Gesture {
  id: number
  x: number
  y: number
  from: number
  width: number
  locked: boolean
  // The last tenth of a second of moves, for the speed it lets go at.
  trail: { at: number; x: number }[]
}

// A row that swipes left to show Delete, as an iOS list row does. A long
// swipe deletes it outright. The row moves with the finger and settles on
// a spring that takes the finger's speed.
export function SwipeToDelete({
  children,
  disabled,
  onDelete,
  className,
}: {
  children: ReactNode
  disabled?: boolean
  // Rejects with a message to show, and the row comes back.
  onDelete: () => Promise<void>
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const x = useRef(0)
  const gesture = useRef<Gesture | null>(null)
  const running = useRef<{ stop: () => void } | null>(null)
  // A swipe that moved the row, whose click mustn't open it.
  const dragged = useRef(false)
  const gone = useRef(false)
  const [open, setOpen] = useState(false)
  // Far enough that letting go deletes, which the label says by gliding to
  // the button's leading edge, as iOS's does: 0 centred, 1 at the edge.
  const armed = useRef(false)
  const lean = useRef(0)
  const leaning = useRef<{ stop: () => void } | null>(null)

  useEffect(() => {
    if (!disabled) void loadMotion()
  }, [disabled])

  // Transform and clip only, so a frame never lays the page out again.
  const draw = (at: number) => {
    x.current = at
    row.current!.style.transform = at ? `translateX(${at}px)` : ""
    const shown = Math.max(0, -at - gap)
    button.current!.style.clipPath = `inset(0 0 0 calc(100% - ${shown}px) round 12px)`
    // Centred in what shows, so it moves in with the row rather than being
    // uncovered, and small and faint until there's room for it.
    const middle = shown / 2 + (shown - action / 2 - shown / 2) * lean.current
    const size = Math.min(1, shown / 56)
    label.current!.style.transform = `translateX(${action / 2 - middle}px) scale(${size})`
    label.current!.style.opacity = String(
      Math.min(1, Math.max(0, (shown - 12) / 32))
    )
  }

  const arm = (next: boolean) => {
    if (armed.current === next) return
    armed.current = next
    leaning.current?.stop()
    if (reduced()) {
      lean.current = next ? 1 : 0
      draw(x.current)
      return
    }
    void loadMotion().then(({ animate }) => {
      leaning.current = animate(lean.current, next ? 1 : 0, {
        ...settle,
        visualDuration: 0.2,
        restDelta: 0.01,
        onUpdate: (value) => {
          lean.current = value
          draw(x.current)
        },
      })
    })
  }

  const slide = async (
    to: number,
    velocity = 0,
    rest: { restDelta?: number; restSpeed?: number } = {}
  ) => {
    const { animate } = await loadMotion()
    running.current?.stop()
    if (reduced()) {
      draw(to)
      return
    }
    const controls = animate(x.current, to, {
      ...settle,
      ...rest,
      velocity,
      onUpdate: draw,
    })
    running.current = controls
    await controls
  }

  const close = () => {
    setOpen(false)
    arm(false)
    void slide(0)
  }

  // Any touch elsewhere closes it, as a scroll or a tap on another row does
  // in an iOS list.
  useEffect(() => {
    if (!open) return
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) close()
    }
    document.addEventListener("pointerdown", away, { capture: true })
    return () =>
      document.removeEventListener("pointerdown", away, { capture: true })
  })

  const remove = async (velocity = 0) => {
    if (gone.current) return
    gone.current = true
    arm(true)
    const el = box.current!
    try {
      if (!reduced()) {
        // Done once it's off the card: the tail of the spring would only
        // hold the collapse back.
        await slide(-(el.offsetWidth + gap), Math.min(velocity, 0), {
          restDelta: 4,
          restSpeed: 200,
        })
        // Closes up with its margin, the list's spacing, so the rows below
        // finish where they'll stay once it unmounts, and fades as it goes
        // rather than squashing the button.
        const { animate } = await loadMotion()
        await Promise.all([
          animate(
            el,
            { height: 0, marginTop: 0 },
            { ...settle, visualDuration: 0.25 }
          ),
          animate(el, { opacity: 0 }, { duration: 0.15, ease: "easeOut" }),
        ])
      }
      // Gone from the list once deleted, which unmounts the row.
      await onDelete()
    } catch (failure) {
      gone.current = false
      el.style.height = ""
      el.style.marginTop = ""
      el.style.opacity = ""
      close()
      toast(failure instanceof Error ? failure.message : String(failure))
    }
  }

  const down = (event: ReactPointerEvent) => {
    if (disabled || gone.current || event.button !== 0) return
    running.current?.stop()
    dragged.current = false
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      from: x.current,
      width: box.current!.offsetWidth,
      locked: false,
      trail: [],
    }
  }

  const move = (event: ReactPointerEvent) => {
    const now = gesture.current
    if (!now || now.id !== event.pointerId) return
    const dx = event.clientX - now.x
    if (!now.locked) {
      const dy = event.clientY - now.y
      if (Math.hypot(dx, dy) < slop) return
      // Mostly up or down is the page's scroll.
      if (Math.abs(dy) >= Math.abs(dx)) {
        gesture.current = null
        return
      }
      now.locked = true
      // From here, so the row doesn't jump by the slop.
      now.x = event.clientX
      dragged.current = true
      box.current!.setPointerCapture(event.pointerId)
      return
    }
    const raw = now.from + dx
    arm(-raw > now.width * reach)
    draw(raw > 0 ? rubberband(raw, now.width) : raw)
    const at = event.timeStamp
    now.trail.push({ at, x: event.clientX })
    while (now.trail.length > 2 && at - now.trail[0].at > 100) now.trail.shift()
  }

  const up = (event: ReactPointerEvent) => {
    const now = gesture.current
    if (!now || now.id !== event.pointerId) return
    gesture.current = null
    if (!now.locked) return
    const first = now.trail[0]
    const last = now.trail.at(-1)
    const velocity =
      first && last && last.at > first.at
        ? ((last.x - first.x) / (last.at - first.at)) * 1000
        : 0
    // Moving back towards the start takes it back, wherever it is.
    if (-x.current > now.width * reach && velocity <= 0) {
      void remove(velocity)
      return
    }
    // Where a flick is heading, as iOS projects a scroll, picks the stop.
    const heading = x.current + ((velocity / 1000) * 0.998) / (1 - 0.998)
    const stays = heading < opened / 2
    setOpen(stays)
    arm(false)
    void slide(stays ? opened : 0, velocity)
  }

  return (
    <div
      ref={box}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      className={cn(
        "relative",
        !disabled && "touch-pan-y overflow-hidden",
        className
      )}
    >
      {!disabled && (
        <button
          ref={button}
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => void remove()}
          className="absolute inset-0 flex justify-end bg-destructive text-white select-none [clip-path:inset(0_0_0_100%)] dark:bg-red-600"
        >
          <span
            ref={label}
            className="flex w-20 flex-none flex-col items-center justify-center gap-1 text-[13px] font-medium"
          >
            <IconTrash aria-hidden className="size-5" />
            Delete
          </span>
        </button>
      )}
      <div
        ref={row}
        // Over the button, whose clip leaves it the space the row leaves.
        className="relative"
        // A swipe isn't a tap, and a tap on an open row closes it, as in
        // an iOS list.
        onClickCapture={(event) => {
          if (!dragged.current && !open) return
          event.preventDefault()
          event.stopPropagation()
          dragged.current = false
          if (open) close()
        }}
      >
        {children}
      </div>
    </div>
  )
}
