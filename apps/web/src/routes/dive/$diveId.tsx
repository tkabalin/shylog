import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react"
import {
  currents,
  cylinderMaterials,
  diveTypes,
  entries,
  surges,
  tags,
  thermalComforts,
  visibilityRatings,
  weathers,
  workloads,
  surfaces,
  type Tag,
} from "@shylog/core"
import {
  IconAlertTriangle,
  IconArrowBarToDown,
  IconArrowBarToDownDashed,
  IconArrowsHorizontal,
  IconArrowDown,
  IconArrowMerge,
  IconArrowsDiff,
  IconArrowUp,
  IconArrowWaveRightUp,
  IconBarbell,
  IconBuildingStore,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconCloud,
  IconCloudRain,
  IconEye,
  IconEyeOff,
  IconFish,
  IconClockPlay,
  IconMap,
  IconNotes,
  IconPencil,
  IconPool,
  IconRestore,
  IconRipple,
  IconScubaDivingTank,
  IconShare2,
  IconSun,
  IconTrash,
  IconTemperatureSnow,
  IconUsers,
  IconUserStar,
  type IconProps,
} from "@tabler/icons-react"
import {
  createFileRoute,
  Link,
  Outlet,
  useLocation,
  useRouter,
} from "@tanstack/react-router"
import { cn } from "cn"

import { loadChart, retryChart } from "@/chart/load"
import { backToLog, closeToLog } from "@/components/app-nav"
import { IconSurfaceCalm, IconSurfaceStormy } from "@/components/icons"
import { ProfileCard } from "@/components/profile-card"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DeleteSheet, takeLeave } from "@/dive/delete-sheet"
import { MergeSheet, nextToMerge } from "@/dive/merge-sheet"
import { ShareSheet, type ShareOptions } from "@/dive/share-sheet"
import { Info } from "@/components/info"
import { OfflineMark } from "@/components/offline-mark"
import { UnsyncedBanner, useUnsyncedShown } from "@/components/unsynced-banner"
import { useConnected } from "@/data/sync-status"
import { useBack } from "@/you/bar"
import { Fold } from "@/components/fold"
import { restore } from "@/dive/restore"
import type { Dive } from "@/data/db"
import { currentLog, useLog, type LogView } from "@/data/log"
import { loadProfile, retryProfile } from "@/data/samples"
import { useSaveCelebration } from "@/dive/celebration"
import { diveFigures, recentSac } from "@/dive/figures"
import { computerName, differences } from "@/dive/form/values"
import { clockTime, deletedDay, longDate } from "@/format/dates"
import {
  bar,
  depth,
  gasDetail,
  interval,
  litres,
  minutes,
  temperatureRange,
} from "@/format/figures"
import { fullPlace } from "@/format/place"
import { useDesk } from "@/hooks/use-desk"

export const Route = createFileRoute("/dive/$diveId")({
  component: DivePage,
  // Runs on intent too (a touch or hover on the card), so the samples and
  // the chart's chunk are on their way before the tap ends. It never waits:
  // the detail renders from the log copy at once.
  loader: ({ params }) => {
    const dive = currentLog()?.dive.get(params.diveId)
    if (dive?.sparkline) {
      // Opening the dive again is a fresh try after a failure.
      retryProfile(dive)
      retryChart()
      loadProfile(dive).catch(() => {})
      loadChart().catch(() => {})
    }
  },
})

type Icon = ComponentType<IconProps>
const label = <K extends string>(
  options: Record<K, { label: string }>,
  key: string | null
) => (key && key in options ? options[key as K].label : null)
const none = "—"

function DivePage() {
  const { diveId } = Route.useParams()
  const { log, loaded } = useLog()
  const router = useRouter()
  const goBack = useBack()
  // Deleted from its form, which came back here: on to whatever opened
  // the dive, as a delete from this page does. A draft is gone by now.
  useEffect(() => {
    if (takeLeave(diveId) && !goBack()) closeToLog(router)
    // Once, as the form hands back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const dive = log?.dive.get(diveId)
  // Nothing until the first sync has filled the log, so a fresh phone
  // doesn't say the dive is missing.
  if (!loaded || !log) return null
  // A deleted dive still opens, from Recently deleted, to be restored.
  if (!dive) {
    return (
      <div className="flex flex-col gap-2 p-4 pt-[calc(1rem+env(safe-area-inset-top))] md:mx-auto md:w-full md:max-w-3xl">
        <BackLink />
        <h1 className="text-xl font-semibold">Dive not found</h1>
        <p className="text-muted-foreground">
          It may have been deleted, or the log on this device is out of date.
        </p>
      </div>
    )
  }
  // The full-screen profile opens over the detail, which stays put
  // underneath, so closing it lands where the dive was scrolled to.
  return (
    <>
      <DiveDetail dive={dive} log={log} />
      <Outlet />
    </>
  )
}

// On a desktop (desk:) the bar reads as shadcn's page headers do: where
// the dive sits as a breadcrumb, and Edit as an outline button.
function DeskBar({
  dive,
  site,
  editable,
  onShare,
}: {
  dive: Dive
  site: string | undefined
  editable: boolean
  onShare: () => void
}) {
  const router = useRouter()
  const goBack = useBack()
  const parent = useParent()
  return (
    <>
      <Breadcrumb className="min-w-0 pl-4">
        <BreadcrumbList className="flex-nowrap">
          <BreadcrumbItem>
            <BreadcrumbLink
              className="-mx-1 rounded-sm px-1 outline-offset-2"
              render={
                parent ? (
                  <Link
                    to={parent.to}
                    replace
                    onClick={(event) => void goBack(event)}
                  />
                ) : (
                  <Link
                    to="/"
                    replace
                    onClick={(event) => backToLog(router, event)}
                  />
                )
              }
            >
              {parent?.desk ?? "Log"}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem className="min-w-0">
            {/* Under an entity that may be the site itself, so the dive
                is named by its number or date. */}
            <BreadcrumbPage className="truncate">
              {parent?.to === "/you"
                ? dive.number != null
                  ? `Dive ${dive.number}`
                  : longDate(dive.startTime)
                : site}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {/* A link styled as shadcn's button, so it's still read as a link.
          A deleted dive is restored before it can be edited. */}
      <span className="mr-4 flex items-center gap-3 justify-self-end">
        <OfflineMark show={!editable} />
        {!dive.deletedAt && (
          <Button variant="outline" onClick={onShare}>
            <IconShare2 data-icon="inline-start" />
            Share
          </Button>
        )}
        {!dive.deletedAt &&
          (editable ? (
            <Link
              to="/dive/$diveId/edit"
              params={{ diveId: dive.id }}
              className={buttonVariants({ variant: "outline" })}
            >
              <IconPencil data-icon="inline-start" />
              Edit
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled
              // Inert to the pointer, as a disabled button is, so a press
              // doesn't lift it to the pressed dim, brighter than this.
              className={cn(
                buttonVariants({ variant: "outline" }),
                "pointer-events-none opacity-50"
              )}
            >
              <IconPencil data-icon="inline-start" />
              Edit
            </span>
          ))}
      </span>
    </>
  )
}

const backLink =
  "inline-flex h-11 items-center gap-0.5 justify-self-start pr-2 pl-1 text-base font-medium text-primary transition-opacity duration-150 select-none [-webkit-touch-callout:none] hover:opacity-70 active:opacity-50 active:duration-0"

// A screen the dive was pushed from: Recently deleted, an entity's detail
// or Statistics, which Back returns to; with nothing behind, a fresh list,
// You or Statistics takes the dive's place.
function useParent() {
  const { fromDeleted, parent, fromStats } = useRouter().state.location.state
  // An entity first, which may itself have been opened from Statistics.
  if (parent) return { label: parent, desk: parent, to: "/you" as const }
  if (fromStats)
    return { label: "Stats", desk: "Statistics", to: "/stats" as const }
  if (fromDeleted)
    return {
      label: "Deleted",
      desk: "Recently deleted",
      to: "/you/deleted" as const,
    }
  return null
}

function BackLink() {
  const router = useRouter()
  const goBack = useBack()
  const parent = useParent()
  if (parent)
    return (
      <Link
        to={parent.to}
        replace
        onClick={(event) => void goBack(event)}
        className={cn(backLink, "min-w-0")}
      >
        <IconChevronLeft
          aria-hidden
          className="size-5.5 shrink-0 stroke-[2.25]"
        />
        <span className="truncate">{parent.label}</span>
      </Link>
    )
  return (
    // With no Log behind it, a fresh Log takes the dive's place, so swiping
    // back doesn't reopen it.
    <Link
      to="/"
      replace
      onClick={(event) => backToLog(router, event)}
      className={backLink}
    >
      <IconChevronLeft aria-hidden className="size-5.5 stroke-[2.25]" />
      Log
    </Link>
  )
}

// The bar is always solid, so a quick flick never shows text through it
// before a scroll frame has run. It takes its line as soon as anything
// scrolls under it, and the site's name once the title has passed under it.
// Read from layout, so the safe-area inset above the bar counts.
function useBar() {
  const barRef = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [state, setState] = useState({ scrolled: false, titled: false })
  useEffect(() => {
    const main = document.querySelector<HTMLElement>("#main")
    if (!main) return
    let frame = 0
    const update = () => {
      frame = 0
      const scrolled = main.scrollTop > 0
      const titled =
        !!barRef.current &&
        !!title.current &&
        title.current.getBoundingClientRect().bottom <=
          barRef.current.getBoundingClientRect().bottom
      setState((was) =>
        was.scrolled === scrolled && was.titled === titled
          ? was
          : { scrolled, titled }
      )
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(update)
    }
    frame = requestAnimationFrame(update)
    main.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      main.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(frame)
    }
  }, [])
  return { barRef, title, ...state }
}

function DiveDetail({ dive, log }: { dive: Dive; log: LogView }) {
  const site = log.sites.get(dive.siteId)
  const differing = differences(dive, log.fieldMeta.get(dive.id))
  // Opened before it uploaded: its banner stays to fold away.
  const [wasDraft] = useState(!!dive.draft)
  const unsyncedShown = useUnsyncedShown(dive)
  const { barRef, title, scrolled, titled } = useBar()
  const desk = useDesk()
  const saved = useLocation({ select: (location) => !!location.state.saved })
  const headline = useRef<HTMLDListElement>(null)
  // A later draft still queued counts by the number it will get.
  const newest = !log.dives.some(
    (other) =>
      (other.number ?? other.provisional ?? 0) >
      (dive.number ?? dive.provisional ?? 0)
  )
  const milestone = useSaveCelebration(dive, saved, headline, newest)
  // Kept once shown, so a renumber while the page is open folds the line
  // away rather than the title jumping up under it.
  const [line, setLine] = useState<string | null>(null)
  if (milestone && milestone.line !== line) setLine(milestone.line)
  // Fold opens only as it mounts, so a renumber back remounts it to unfold.
  const [shown, setShown] = useState({ open: false, times: 0 })
  if (!!milestone !== shown.open)
    setShown({ open: !!milestone, times: shown.times + (milestone ? 1 : 0) })
  // A reload keeps history state, so the entry drops saved once read, or
  // every refresh of the dive would celebrate it again.
  const router = useRouter()
  useEffect(() => {
    if (!saved) return
    router.history.replace(router.state.location.href, {
      ...router.state.location.state,
      saved: undefined,
    })
  }, [saved, router])
  const goBack = useBack()
  const [deleting, setDeleting] = useState(false)
  const [merging, setMerging] = useState(false)
  const [sharing, setSharing] = useState(false)
  // The rest of a dive the watch split, kept while its sheet is open so
  // the sync after the merge doesn't tear the sheet away.
  const found = nextToMerge(dive, log.dives)
  const [kept, setKept] = useState(found)
  if (!merging && found !== kept) setKept(found)
  const next = merging ? kept : found
  // Back to the entity it was opened from, or its Log, or a fresh Log
  // takes its place.
  const leave = () => goBack() || closeToLog(router)
  // Kept through the Restore note's fold, then whatever takes its place.
  const [restoring, setRestoring] = useState(false)
  // A dive only on this phone is edited there; a synced one needs the server.
  const connected = useConnected()
  const editable = connected || !!dive.draft

  return (
    <div className="flex flex-col">
      <header
        ref={barRef}
        data-scrolled={scrolled ? "" : undefined}
        data-titled={titled ? "" : undefined}
        className="sticky top-0 z-30 grid h-[calc(3.25rem+env(safe-area-inset-top))] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center border-b border-transparent bg-background px-2 pt-[env(safe-area-inset-top)] transition-[border-color] duration-200 data-scrolled:border-border md:px-[max(0.5rem,calc((100%-48rem)/2))] desk:grid-cols-[minmax(0,1fr)_auto] desk:gap-x-4"
      >
        {desk ? (
          <DeskBar
            dive={dive}
            site={site?.name}
            editable={editable}
            onShare={() => setSharing(true)}
          />
        ) : (
          <>
            <BackLink />
            {/* A visual echo of the h1, which screen readers already have. */}
            <span
              aria-hidden
              className="max-w-50 translate-y-1 truncate text-base font-semibold tracking-[-0.015em] opacity-0 transition-[opacity,translate] duration-200 ease-out in-data-titled:translate-y-0 in-data-titled:opacity-100 motion-reduce:translate-y-0"
            >
              {site?.name}
            </span>
            <span className="flex items-center justify-self-end">
              <OfflineMark show={!editable} className="mx-1" />
              {!dive.deletedAt && (
                <button
                  type="button"
                  aria-label="Share"
                  onClick={() => setSharing(true)}
                  className="inline-flex size-11 items-center justify-center text-primary transition-opacity duration-150 select-none hover:opacity-70 active:opacity-50 active:duration-0"
                >
                  <IconShare2 aria-hidden className="size-5.5" />
                </button>
              )}
              {!dive.deletedAt &&
                (editable ? (
                  <Link
                    to="/dive/$diveId/edit"
                    params={{ diveId: dive.id }}
                    className="inline-flex h-11 items-center gap-1 px-2.5 text-base font-medium text-primary transition-opacity duration-150 select-none [-webkit-touch-callout:none] hover:opacity-70 active:opacity-50 active:duration-0"
                  >
                    <IconPencil aria-hidden className="size-[1.15em]" />
                    Edit
                  </Link>
                ) : (
                  <span
                    role="link"
                    aria-disabled
                    className="inline-flex h-11 items-center gap-1 px-2.5 text-base font-medium text-muted-foreground opacity-60 select-none"
                  >
                    <IconPencil aria-hidden className="size-[1.15em]" />
                    Edit
                  </span>
                ))}
            </span>
          </>
        )}
      </header>

      {/* Wide screens keep the dive to a column, with the bar's actions
          over it, as the form does. */}
      <div className="flex flex-col gap-6 px-4 pt-5 pb-8 md:mx-auto md:w-full md:max-w-3xl">
        <DiveSummary
          dive={dive}
          log={log}
          titleRef={title}
          headlineRef={headline}
          lead={
            <>
              {/* A refused draft has no number, nor room kept for one. */}
              {(dive.deletedAt ||
                dive.ignored ||
                dive.number != null ||
                dive.provisional != null) && (
                <p className="flex min-h-5.5 items-center text-sm font-medium text-muted-foreground tabular-nums">
                  {dive.deletedAt ? (
                    <span className="inline-flex h-5.5 items-center gap-1 rounded-full bg-muted pr-2 pl-1.5 text-xs font-medium">
                      <IconTrash aria-hidden className="size-3.5" />
                      Deleted {deletedDay(dive.deletedAt)}
                    </span>
                  ) : dive.ignored ? (
                    <>
                      <IconEyeOff aria-hidden className="size-4" />
                      <span className="sr-only">Ignored</span>
                    </>
                  ) : dive.number != null ? (
                    // Fills in step with the banner fading once the dive uploads.
                    <span className="inline-flex h-5.5 items-center rounded-full bg-primary/12 px-2.5 text-[13px] font-semibold text-primary transition-[background-color,box-shadow] duration-150 ease-out">
                      Dive {dive.number}
                    </span>
                  ) : (
                    // The number the server will give it, outlined rather than
                    // filled until it does.
                    dive.provisional != null && (
                      <span className="inline-flex h-5.5 items-center rounded-full px-2.5 text-[13px] font-semibold text-primary ring-1 ring-primary/40 transition-[background-color,box-shadow] duration-150 ease-out ring-inset">
                        Dive {dive.provisional}
                        <span className="sr-only">, provisional</span>
                      </span>
                    )
                  )}
                </p>
              )}
              {/* What the number means, unfolding with the burst once the
              server has numbered the dive, so the page never jumps. */}
              {line && (
                <Fold key={shown.times} open={!!milestone} appear>
                  <p className="pt-0.5 text-sm font-medium text-pretty text-primary">
                    {line}
                  </p>
                </Fold>
              )}
            </>
          }
          notice={
            <>
              {dive.deletedAt || restoring ? (
                // Once restored it folds away rather than the page jumping up
                // under the thumb that tapped Restore.
                <Fold
                  open={!!dive.deletedAt}
                  appear={false}
                  onFolded={() => setRestoring(false)}
                  className="-mt-2"
                >
                  <div className="flex min-h-12 items-center gap-2.5 rounded-xl bg-muted py-1.5 pr-1.5 pl-3.5 text-sm">
                    <span className="flex-1 text-muted-foreground">
                      Not in your log, stats or export
                    </span>
                    <button
                      type="button"
                      disabled={restoring || !connected}
                      onClick={async () => {
                        setRestoring(true)
                        // Kept until the fold ends. A failure, or a sync that
                        // didn't land, leaves it as it was to try again.
                        const back = await restore(dive.id, site?.name)
                        if (!back || currentLog()?.dive.get(dive.id)?.deletedAt)
                          setRestoring(false)
                      }}
                      // Reaches 44px tall, as the cards' Restore does.
                      className={cn(
                        "relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full pr-3 pl-2.5 font-medium transition-opacity duration-150 select-none after:absolute after:inset-x-0 after:-inset-y-1 hover:opacity-70 active:opacity-50 active:duration-0 disabled:opacity-50",
                        connected
                          ? "bg-primary/12 text-primary"
                          : "bg-muted text-muted-foreground disabled:opacity-100"
                      )}
                    >
                      <IconRestore aria-hidden className="size-4" />
                      Restore
                    </button>
                  </div>
                </Fold>
              ) : wasDraft ? (
                // Folds away once the dive has uploaded, rather than the page
                // jumping up by its height under the thumb. Opens late, if at all.
                <Fold open={unsyncedShown} appear={false} className="-mt-2">
                  <UnsyncedBanner dive={dive} />
                </Fold>
              ) : (
                differing.length > 0 && (
                  // Leads to the form, where each value can be used or dismissed.
                  <Link
                    to="/dive/$diveId/edit"
                    params={{ diveId: dive.id }}
                    className="-mt-2 flex min-h-11 items-center gap-2.5 rounded-xl bg-primary/8 px-3.5 text-sm transition-colors duration-150 hover:bg-primary/11 data-press:bg-primary/14 data-press:duration-0"
                  >
                    <IconArrowsDiff
                      aria-hidden
                      className="size-4.5 shrink-0 text-primary"
                    />
                    <span className="flex-1">
                      {differing.length}{" "}
                      {differing.length === 1
                        ? "value differs"
                        : "values differ"}{" "}
                      from{" "}
                      {/* Kept together, so the model never sits alone on a line. */}
                      <span className="whitespace-nowrap">
                        the {computerName(dive.computerModel)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-medium text-primary">
                      Review
                      <IconChevronRight aria-hidden className="size-4" />
                    </span>
                  </Link>
                )
              )}
            </>
          }
        />
        {next && (
          <button
            type="button"
            disabled={!connected}
            onClick={() => setMerging(true)}
            className="inline-flex h-11 items-center gap-1.5 self-center px-4 text-[15px] font-medium text-primary transition-[opacity,color] duration-150 select-none hover:opacity-70 active:opacity-50 active:duration-0 disabled:pointer-events-none disabled:text-muted-foreground disabled:opacity-60"
          >
            <IconArrowMerge aria-hidden className="size-[1.15em]" />
            Merge with next dive
          </button>
        )}
        {next && (
          <MergeSheet
            open={merging}
            onOpenChange={setMerging}
            dive={dive}
            next={next}
          />
        )}
        {!dive.deletedAt && (
          <button
            type="button"
            disabled={!editable}
            onClick={() => setDeleting(true)}
            className="inline-flex h-11 items-center gap-1.5 self-center px-4 text-[15px] font-medium text-destructive transition-[opacity,color] duration-150 select-none hover:opacity-70 active:opacity-50 active:duration-0 disabled:pointer-events-none disabled:text-muted-foreground disabled:opacity-60"
          >
            <IconTrash aria-hidden className="size-[1.15em]" />
            Delete dive
          </button>
        )}
        {/* Mounted whatever the dive's state, so the sync that marks it
            deleted doesn't tear the sheet away before the page closes. */}
        <ShareSheet
          open={sharing}
          onOpenChange={setSharing}
          dive={dive}
          render={(share) => (
            <DiveSummary dive={dive} log={log} share={share} />
          )}
        />
        <DeleteSheet
          open={deleting}
          onOpenChange={setDeleting}
          diveId={dive.id}
          draft={!!dive.draft}
          onDeleted={leave}
        />
      </div>
    </div>
  )
}

// The dive as the page shows it, from its title to its notes. Sharing
// draws it again without the number, the page's own notes and controls,
// and what the sheet's switches leave out.
function DiveSummary({
  dive,
  log,
  share,
  titleRef,
  headlineRef,
  lead,
  notice,
}: {
  dive: Dive
  log: LogView
  share?: ShareOptions
  titleRef?: RefObject<HTMLHeadingElement | null>
  headlineRef?: RefObject<HTMLDListElement | null>
  lead?: ReactNode
  notice?: ReactNode
}) {
  const site = log.sites.get(dive.siteId)
  const region = site?.regionId ? log.regions.get(site.regionId) : undefined
  const links = log.links.get(dive.id)
  const names = (ids: string[] | undefined) =>
    ids
      ?.map((id) => log.people.get(id)?.name)
      .filter(Boolean)
      .join(", ") || null
  const figures = diveFigures(dive, log)
  const personal = !!share?.personal
  const mine = <T,>(value: T) => (personal ? null : value)
  const visibility =
    dive.visibility != null
      ? `${dive.visibility} m`
      : label(visibilityRatings, dive.visibilityRating)

  return (
    <>
      <section className="flex flex-col gap-1 px-1">
        {lead}
        <h1
          ref={titleRef}
          className="text-[30px] leading-9 font-semibold tracking-[-0.035em] [overflow-wrap:anywhere]"
        >
          {site?.name}
        </h1>
        <p className="flex items-center gap-1.5 text-[15px] [overflow-wrap:anywhere] text-muted-foreground">
          <IconMap aria-hidden className="size-[1.15em] shrink-0" />
          {fullPlace(site, region)}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3.5 text-[13px] text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <IconCalendar aria-hidden className="size-[1.15em]" />
            {longDate(dive.startTime)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <IconClockPlay aria-hidden className="size-[1.15em]" />
            {clockTime(dive.startTime)}
          </span>
        </p>
      </section>

      <dl
        ref={headlineRef}
        aria-label="Headline figures"
        className="grid grid-cols-3 px-1"
      >
        <Headline
          icon={IconArrowBarToDown}
          term="Max depth"
          value={depth(dive.maxDepth)}
          unit="m"
        />
        <Headline
          icon={IconClock}
          term="Duration"
          value={minutes(dive.duration)}
          unit="min"
        />
        <Headline
          icon={IconArrowBarToDownDashed}
          term="Avg depth"
          value={dive.averageDepth != null ? depth(dive.averageDepth) : none}
          unit={dive.averageDepth != null ? "m" : undefined}
        />
      </dl>

      {notice}
      {/* A shared dive leaves out a card that has no profile to show. */}
      {!(share && (share.profile || !dive.sparkline)) && (
        <ProfileCard dive={dive} mod={figures.mod} expand={!share} />
      )}

      <Section title="Figures">
        <Card className="gap-0 py-0">
          {/* A row of its own, for the width its comparison needs. The
                gas the board shows here is under Cylinder and gas. */}
          {!personal && figures.sac != null && (
            <dl className="border-b">
              <SacFigure sac={figures.sac} rates={recentSac(dive, log)} />
            </dl>
          )}
          <dl className="grid grid-cols-2 *:border-border *:even:border-l *:nth-[n+3]:border-t">
            <Figure
              term="Water temperature"
              value={temperatureRange(dive.minTemperature, dive.maxTemperature)}
              unit="°C"
            />
            <Figure
              term="Surface interval"
              value={
                dive.surfaceInterval === "none"
                  ? null
                  : intervalFigure(dive.surfaceInterval)
              }
              unit="min"
            />
            {!personal && (
              <>
                <Figure
                  term="Max PO₂"
                  value={figures.maxPo2 != null ? bar(figures.maxPo2) : null}
                  unit="bar"
                  warn={figures.po2Over}
                  // Up to just past the setting, so its mark sits near the end.
                  meter={
                    figures.maxPo2 != null && (
                      <Meter
                        value={figures.maxPo2}
                        max={figures.limit + 0.2}
                        mark={figures.limit}
                        over={figures.po2Over}
                      />
                    )
                  }
                />
                <Figure
                  term={`MOD at ${figures.limit} bar`}
                  value={figures.mod != null ? depth(figures.mod) : null}
                  unit="m"
                />
                <Figure
                  term="CNS at end"
                  value={dive.cns != null ? String(dive.cns) : null}
                  unit="%"
                  warn={dive.cns != null && dive.cns > 100}
                  info={
                    <Info term="CNS" title="CNS oxygen clock">
                      Shown against NOAA’s 100% limit. It carries over between
                      dives and halves every 90 minutes at the surface.
                    </Info>
                  }
                  meter={
                    dive.cns != null && (
                      <Meter value={dive.cns} max={100} over={dive.cns > 100} />
                    )
                  }
                />
                <Figure
                  term="OTU"
                  value={dive.otu != null ? String(dive.otu) : null}
                  // No bar: NOAA's limit is per day, and a bar for one dive
                  // would look safe on a day that went past it.
                  info={
                    <Info term="OTU" title="Oxygen tolerance units">
                      NOAA’s limit for repeated days of diving is 300 OTU a day,
                      across all the day’s dives. A single day allows up to 850.
                    </Info>
                  }
                />
              </>
            )}
          </dl>
        </Card>
      </Section>

      {/* Whole, as its type, course and tags say what the diver is about
          as much as the trip and weight do. */}
      {!personal && (
        <RowsSection
          title="Dive"
          rows={[
            { term: "Type", value: label(diveTypes, dive.diveType) },
            ...(dive.diveType === "training"
              ? [
                  { term: "Training agency", value: dive.trainingAgency },
                  { term: "Course", value: dive.trainingCourse },
                ]
              : []),
            {
              term: "Trip",
              value: dive.tripId ? log.trips.get(dive.tripId)?.name : null,
            },
            {
              term: "Tags",
              value: links?.tags.length ? (
                <span className="flex flex-wrap justify-end gap-1.5">
                  {links.tags.map((tag) => (
                    <Badge key={tag} variant="secondary">
                      {tags[tag as Tag]?.label ?? tag}
                    </Badge>
                  ))}
                </span>
              ) : null,
            },
            {
              term: "Weight",
              value: dive.weight != null ? `${dive.weight} kg` : null,
            },
          ]}
        />
      )}

      {!personal && (
        <RowsSection
          title="Cylinder and gas"
          rows={[
            {
              term: "Cylinder material",
              value: label(cylinderMaterials, dive.cylinderMaterial),
            },
            {
              term: "Cylinder volume",
              value:
                dive.cylinderVolume != null
                  ? `${litres(dive.cylinderVolume)} L`
                  : null,
            },
            { term: "Gas", value: gasDetail(dive.nitrox ? dive.oxygen : null) },
            {
              term: "Pressure",
              value:
                dive.startPressure != null || dive.endPressure != null
                  ? `${dive.startPressure ?? none} → ${dive.endPressure ?? none} bar`
                  : null,
            },
          ]}
        />
      )}

      <Section title="Conditions">
        <Card className="gap-0 py-0">
          <dl className="grid grid-cols-3 *:not-first:border-l not-last:border-b">
            <Tile
              term="Weather"
              value={label(weathers, dive.weather)}
              icon={weatherIcon(dive.weather)}
            />
            <Tile
              term="Surface"
              value={label(surfaces, dive.surface)}
              icon={surfaceIcon(dive.surface)}
            />
            <Tile term="Visibility" value={visibility} icon={IconEye} />
          </dl>
          <Rows
            rows={[
              {
                icon: IconPool,
                term: "Entry",
                value: label(entries, dive.entry),
              },
              {
                icon: IconArrowWaveRightUp,
                term: "Current",
                value: label(currents, dive.current),
              },
              {
                icon: IconArrowsHorizontal,
                term: "Surge",
                value: label(surges, dive.surge),
              },
              {
                icon: IconBarbell,
                term: "Workload",
                value: mine(label(workloads, dive.workload)),
              },
              {
                icon: IconTemperatureSnow,
                term: "Thermal comfort",
                value: mine(label(thermalComforts, dive.thermalComfort)),
              },
            ]}
          />
        </Card>
      </Section>

      {!personal && (
        <RowsSection
          title="People"
          rows={[
            { icon: IconUsers, term: "Buddies", value: names(links?.buddies) },
            {
              icon: IconUserStar,
              term: "Dive professionals",
              value: names(links?.professionals),
            },
            {
              icon: IconBuildingStore,
              term: "Dive centre",
              value: dive.diveCentreId
                ? log.diveCentres.get(dive.diveCentreId)?.name
                : null,
            },
          ]}
        />
      )}

      <NotesSection
        notes={[
          {
            icon: IconFish,
            term: "Notable animals",
            value: dive.notableAnimals,
          },
          {
            icon: IconScubaDivingTank,
            term: "Gear",
            value: mine(dive.gearDetails),
          },
          { icon: IconNotes, term: "General", value: mine(dive.notes) },
        ]}
      />
    </>
  )
}

function Headline({
  icon: Icon,
  term,
  value,
  unit,
}: {
  icon: Icon
  term: string
  value: string
  unit?: string
}) {
  return (
    <div className="flex flex-col-reverse gap-px border-border px-3 not-first:border-l first:pl-0 last:pr-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon aria-hidden className="size-[1.15em] shrink-0" />
        {term}
      </dt>
      <dd className="text-[28px] leading-8.5 font-semibold tracking-[-0.04em] tabular-nums">
        {value}
        {unit && (
          <span className="ml-0.5 text-[15px] font-medium tracking-normal text-muted-foreground">
            {unit}
          </span>
        )}
      </dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/\W+/g, "-")}`
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="mb-2 px-1 text-[13px] font-semibold text-muted-foreground"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}

function FigureUnit({ children }: { children: ReactNode }) {
  return (
    <span className="ml-0.5 text-[13px] font-medium tracking-normal text-muted-foreground">
      {children}
    </span>
  )
}

// "2 h 10" with the "h" muted like every unit, Figure adding the "min".
// The board set the "h" at the figure's size, the one unit that wasn't.
function intervalFigure(seconds: number) {
  const [h, m] = interval(seconds).replace(/ min$/, "").split(" h ")
  return m == null ? (
    h
  ) : (
    <>
      {h}
      <FigureUnit>h</FigureUnit> {m}
    </>
  )
}

// Bars sit on the label's line rather than under it, so a cell with one is
// no taller than its neighbour. A label with a bar is as wide as the longest
// one ("CNS at end" and its info), so the bars in a column start together.
function Figure({
  term,
  value,
  unit,
  warn,
  info,
  meter,
}: {
  term: string
  value: ReactNode
  unit?: string
  warn?: boolean
  info?: ReactNode
  meter?: ReactNode
}) {
  return (
    <div className="flex flex-col-reverse gap-px px-4 py-3">
      <dt className="flex min-h-4 items-center gap-1 text-xs whitespace-nowrap text-muted-foreground">
        {meter ? (
          <span className="flex min-w-[7em] items-center gap-1">
            {term}
            {info}
          </span>
        ) : (
          <>
            {term}
            {info}
          </>
        )}
        {meter}
      </dt>
      <dd
        className={cn(
          "text-lg leading-6 font-semibold tracking-[-0.02em] tabular-nums",
          warn && "text-destructive"
        )}
      >
        {value ?? none}
        {value != null && unit && <FigureUnit>{unit}</FigureUnit>}
        {warn && (
          <>
            <IconAlertTriangle
              aria-hidden
              className="ml-1.5 inline size-4 align-[-0.125em]"
            />
            <span className="sr-only"> (over the limit)</span>
          </>
        )}
      </dd>
    </div>
  )
}

// How far a figure is towards its limit. The number beside it says it all
// for a screen reader, so the bar is hidden from one. It fills the line
// after the label, so the bars in a column end together.
function Meter({
  value,
  max,
  mark,
  over,
}: {
  value: number
  max: number
  mark?: number
  over?: boolean
}) {
  return (
    <span aria-hidden className="flex min-w-11 flex-1 pl-2">
      <span className="relative h-1 w-full rounded-full bg-foreground/8">
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            over ? "bg-destructive" : "bg-primary"
          )}
          style={{ width: `${Math.min(value / max, 1) * 100}%` }}
        />
        {mark != null && (
          <span
            className="absolute -inset-y-0.75 -ml-px w-0.5 rounded-[1px] bg-foreground/55"
            style={{ left: `${(mark / max) * 100}%` }}
          />
        )}
      </span>
    </span>
  )
}

// SAC means little alone, since it's personal, so it's set against the
// diver's recent dives: how far from their average, and where it falls in
// their range. Without five earlier rates it shows alone.
function SacFigure({ sac, rates }: { sac: number; rates: number[] | null }) {
  const average = rates && rates.reduce((a, b) => a + b, 0) / rates.length
  // Rounded as shown, so a difference that shows as 0.0 has no arrow.
  const difference = average != null ? Number((sac - average).toFixed(1)) : 0
  const Arrow = difference < 0 ? IconArrowDown : IconArrowUp
  const away =
    difference === 0
      ? "the same as"
      : `${Math.abs(difference).toFixed(1)} ${difference < 0 ? "lower" : "higher"} than`
  return (
    <div className="flex flex-col-reverse gap-px px-4 py-3">
      <dt className="flex min-h-4 items-center gap-1 text-xs text-muted-foreground">
        SAC rate
        {rates && average != null && (
          <>
            <Info term="the SAC comparison" title="Against your recent dives">
              The band is the range of your 5 dives with a SAC rate before this
              one, the line their average, and the dot this dive. Lower uses
              less gas.
            </Info>
            <Spread rates={rates} average={average} sac={sac} />
          </>
        )}
      </dt>
      <dd className="flex items-baseline text-lg leading-6 font-semibold tracking-[-0.02em] tabular-nums">
        {sac.toFixed(1)}
        <span className="ml-0.5 text-[13px] font-medium tracking-normal text-muted-foreground">
          L/min
        </span>
        {rates && (
          <span className="ml-auto self-center pl-3 text-[13px] font-medium tracking-normal text-muted-foreground">
            <span aria-hidden className="inline-flex items-center gap-0.5">
              {difference !== 0 && <Arrow className="size-3.5 stroke-[2.25]" />}
              {Math.abs(difference).toFixed(1)} vs average of last 5
            </span>
            <span className="sr-only">
              , {away} the average of your last 5 dives
            </span>
          </span>
        )}
      </dd>
    </div>
  )
}

// The five earlier rates' range as a band, their average as a line, and
// this dive as a dot, padded so the dot never sits on the strip's end.
function Spread({
  rates,
  average,
  sac,
}: {
  rates: number[]
  average: number
  sac: number
}) {
  const low = Math.min(...rates)
  const high = Math.max(...rates)
  const pad = Math.max((Math.max(high, sac) - Math.min(low, sac)) * 0.15, 0.3)
  const start = Math.min(low, sac) - pad
  const span = Math.max(high, sac) + pad - start
  const at = (rate: number) => ((rate - start) / span) * 100
  return (
    <span
      aria-hidden
      className="relative ml-auto h-3 w-[58%] max-w-60 shrink-0"
    >
      <span className="absolute inset-x-0 top-[5px] h-0.5 rounded-full bg-foreground/8" />
      <span
        className="absolute top-[3px] h-1.5 rounded-full bg-primary/35"
        style={{ left: `${at(low)}%`, width: `${at(high) - at(low)}%` }}
      />
      <span
        className="absolute inset-y-px -ml-px w-0.5 rounded-[1px] bg-foreground/55"
        style={{ left: `${at(average)}%` }}
      />
      <span
        className="absolute top-0.5 -ml-1 size-2 rounded-full bg-primary ring-2 ring-card"
        style={{ left: `${at(sac)}%` }}
      />
    </span>
  )
}

interface Row {
  icon?: Icon
  term: string
  value: ReactNode
}

// Rows with no value are left out, so a hand-logged dive shows only what
// was logged.
function Rows({ rows }: { rows: Row[] }) {
  const shown = rows.filter((row) => row.value != null && row.value !== "")
  if (!shown.length) return null
  return (
    <dl className="flex flex-col divide-y">
      {shown.map(({ icon: Icon, term, value }) => (
        <div
          key={term}
          className="flex min-h-11.5 items-center justify-between gap-4 px-4 py-2.5"
        >
          <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {Icon && <Icon aria-hidden className="size-[1.15em] shrink-0" />}
            {term}
          </dt>
          <dd className="text-right text-[15px] font-medium [overflow-wrap:anywhere] tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function RowsSection({ title, rows }: { title: string; rows: Row[] }) {
  if (!rows.some((row) => row.value != null && row.value !== "")) return null
  return (
    <Section title={title}>
      <Card className="gap-0 py-0">
        <Rows rows={rows} />
      </Card>
    </Section>
  )
}

function Tile({
  term,
  value,
  icon: Icon,
}: {
  term: string
  value: string | null
  icon: Icon
}) {
  return (
    <div className="flex flex-col-reverse items-center gap-0.5 px-1 pt-3.5 pb-3 text-center">
      <dt className="text-[11px] text-muted-foreground">{term}</dt>
      <dd className="flex flex-col items-center gap-1.5 text-sm font-medium tabular-nums">
        <Icon
          aria-hidden
          className={cn(
            "size-5 stroke-[1.75] text-muted-foreground",
            value == null && "opacity-50"
          )}
        />
        {value ?? none}
      </dd>
    </div>
  )
}

function weatherIcon(weather: string | null): Icon {
  if (weather === "cloudy") return IconCloud
  if (weather === "rainy") return IconCloudRain
  // Not logged shows the sun faded, as the board does.
  return IconSun
}

function surfaceIcon(surface: string | null): Icon {
  if (surface === "calm") return IconSurfaceCalm
  if (surface === "stormy") return IconSurfaceStormy
  return IconRipple
}

function NotesSection({
  notes,
}: {
  notes: (Row & { value: string | null })[]
}) {
  const shown = notes.filter((note) => note.value)
  if (!shown.length) return null
  return (
    <Section title="Notes">
      <Card className="gap-0 py-0">
        <dl className="flex flex-col divide-y">
          {shown.map(({ icon: Icon, term, value }) => (
            <div key={term} className="flex flex-col gap-1 px-4 py-3.5">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {Icon && (
                  <Icon aria-hidden className="size-[1.15em] shrink-0" />
                )}
                {term}
              </dt>
              <dd className="text-[15px] leading-[1.45] [overflow-wrap:anywhere] whitespace-pre-line">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </Section>
  )
}
