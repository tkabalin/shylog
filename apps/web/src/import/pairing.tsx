import { useCallback, useRef, type ReactNode } from "react"
import type { ComputerDive } from "@shylog/core"
import { IconCheck } from "@tabler/icons-react"
import { useRouter } from "@tanstack/react-router"
import { cn } from "cn"

import { Sparkline } from "@/components/sparkline"
import { Button } from "@/components/ui/button"
import type { Icon } from "@/dive/form/rows"
import { useDesk } from "@/hooks/use-desk"
import { PageBar } from "@/you/bar"

import { bigButton, ListCard, Radio } from "./parts"

export interface PairOption {
  key: string
  icon?: Icon
  label: ReactNode
  meta: ReactNode
  // Shown once chosen: what else the choice changes, as a warning, or
  // plainly when it changes nothing for the worse.
  note?: string | null
  info?: string | null
  current?: boolean
  on: boolean
  onPick: () => void
}

function OptionRow({ option }: { option: PairOption }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={option.on}
      onClick={option.onPick}
      className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 select-none [-webkit-touch-callout:none] hover:bg-muted/60 data-press:bg-muted data-press:duration-0"
    >
      <Radio on={option.on} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5 text-base font-medium tracking-[-0.015em] tabular-nums">
          {option.icon && (
            <option.icon
              aria-hidden
              className="size-[1.15em] shrink-0 text-muted-foreground"
            />
          )}
          <span className="truncate">{option.label}</span>
        </span>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {option.meta}
        </span>
        {option.on && option.note && (
          <span className="text-[13px] text-warn">{option.note}</span>
        )}
        {option.on && option.info && (
          <span className="text-[13px] text-pretty text-muted-foreground">
            {option.info}
          </span>
        )}
      </span>
      {option.current && (
        <span className="shrink-0 text-xs font-medium text-muted-foreground">
          Current
        </span>
      )}
    </button>
  )
}

export function OptionCard({
  heading,
  options,
}: {
  heading?: string
  options: PairOption[]
}) {
  return (
    <ListCard className="divide-y-0 [&>button+button]:border-t">
      {heading && (
        <span className="block px-4 pt-3 text-xs font-medium text-muted-foreground tabular-nums">
          {heading}
        </span>
      )}
      {options.map((option) => (
        <OptionRow key={option.key} option={option} />
      ))}
    </ListCard>
  )
}

// The profile from the preview's 24-point sparkline, at the card's width.
export function ComputerProfile({ dive }: { dive: ComputerDive }) {
  if (!dive.profile) return null
  return (
    <Sparkline
      points={dive.profile}
      maxDepth={dive.maxDepth}
      stretch
      className="h-12 w-full"
    />
  )
}

// Back to the screen this one was pushed from, or a fresh one in its place
// when it was opened directly, so history never holds two.
export function useLeave(to: "/import" | "/import/review") {
  const router = useRouter()
  // Stable and once only, so an effect that leaves on a re-render can't
  // step back twice before the screen unmounts.
  const left = useRef(false)
  return useCallback(() => {
    if (left.current) return
    left.current = true
    if (router.state.location.state.pushed && router.history.canGoBack())
      router.history.back()
    else void router.navigate({ to, replace: true })
  }, [router, to])
}

// A review page's frame: the bar back to where it came from, the content,
// and Done, which goes back too, as each choice is kept as it's made.
export function DoneFrame({
  back,
  title,
  children,
}: {
  back: { label: string; to: "/import" | "/import/review" }
  title: string
  children: ReactNode
}) {
  const done = useLeave(back.to)
  const desk = useDesk()
  return (
    <div className="flex min-h-full flex-col">
      {/* With a mouse Done is the bar's button, as page actions are. */}
      <PageBar
        back={back}
        title={title}
        end={desk && <Button onClick={done}>Done</Button>}
      />
      <div className="flex flex-1 flex-col gap-6 px-4 pt-2 pb-8 md:mx-auto md:w-full md:max-w-xl">
        {children}
      </div>
      {!desk && (
        <div className="sticky bottom-0 z-10 border-t bg-background px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-[calc(max(0rem,(100%-36rem)/2)+1rem)]">
          <Button className={cn(bigButton, "w-full")} onClick={done}>
            <IconCheck aria-hidden data-icon="inline-start" />
            Done
          </Button>
        </div>
      )}
    </div>
  )
}
