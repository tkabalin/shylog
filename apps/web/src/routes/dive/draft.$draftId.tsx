import { useRef, useState } from "react"
import {
  IconArrowMerge,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react"
import {
  createFileRoute,
  Link,
  Navigate,
  useRouter,
} from "@tanstack/react-router"

import { Card } from "@/components/ui/card"
import { useLog, type LogView } from "@/data/log"
import { useConnected } from "@/data/sync-status"
import { readDraft } from "@/data/drafts"
import {
  deleteUnfinished,
  readUnfinished,
  saveUnfinished,
  useUnfinished,
  type Unfinished,
} from "@/data/unfinished"
import { useAddToDive } from "@/dive/add-to-dive-sheet"
import { useAutosave } from "@/dive/form/autosave"
import { DiveForm } from "@/dive/form/dive-form"
import { saveNewDive } from "@/dive/form/save"
import type { FormValues } from "@/dive/form/values"

// A dive saved as a draft, opened from its card in the Log: the new-dive
// form on its saved values, saved again as a draft until it has what a dive
// needs, when it becomes the dive. Its own screen, as Edit is.
export const Route = createFileRoute("/dive/draft/$draftId")({
  component: DraftPage,
})

// The form's values with the saved draft they were typed over, so a form
// iOS killed reopens as it was, unless the draft was saved since.
interface Kept {
  values: FormValues
  saved: FormValues
}

function DraftPage() {
  const { draftId } = Route.useParams()
  const { log, loaded, reach } = useLog()
  const drafts = useUnfinished()
  const autosave = useAutosave<Kept>(draftId)
  // Kept once found: finishing or deleting it removes it a moment before
  // the form leaves, which shouldn't flash "not found".
  const live = drafts?.find((each) => each.id === draftId)
  const [last, setLast] = useState(live)
  if (live && live !== last) setLast(live)
  const draft = live ?? last
  // No log and the first sync failed: the Log, which says why, rather than
  // a blank screen with the tab bar hidden, as on a new dive.
  if (loaded && !log && reach !== "ok") return <Navigate to="/" replace />
  if (!log || !drafts || autosave.restored === undefined) return null
  if (!draft) {
    return (
      <div className="flex flex-col gap-2 p-4 pt-[calc(1rem+env(safe-area-inset-top))] md:mx-auto md:w-full md:max-w-3xl">
        {/* The form hides the tab bar, so this is the way out. */}
        <Link
          to="/"
          replace
          className="inline-flex h-11 items-center gap-0.5 self-start pr-2 pl-1 text-base font-medium text-primary transition-opacity duration-150 hover:opacity-70 active:opacity-50 active:duration-0"
        >
          <IconChevronLeft aria-hidden className="size-5.5 stroke-[2.25]" />
          Log
        </Link>
        <h1 className="text-xl font-semibold">Draft not found</h1>
        <p className="text-muted-foreground">
          It may have been finished or deleted.
        </p>
      </div>
    )
  }
  return <Draft key={draftId} draft={draft} log={log} autosave={autosave} />
}

function Draft({
  draft,
  log,
  autosave,
}: {
  draft: Unfinished
  log: LogView
  autosave: ReturnType<typeof useAutosave<Kept>>
}) {
  const router = useRouter()
  const navigate = Route.useNavigate()
  const connected = useConnected()
  // Taken once: saving rewrites the draft under the open form.
  const [saved] = useState(() => draft.values)
  const [initial] = useState(() => {
    const kept = autosave.restored
    return kept && JSON.stringify(kept.saved) === JSON.stringify(saved)
      ? kept.values
      : saved
  })
  // What the form holds, which goes with the draft to the dive it's added to.
  const current = useRef(initial)
  // Its date and time pick the day's dives, though changed since the last
  // save; kept apart so other typing doesn't draw the page again.
  const [when, setWhen] = useState({ date: initial.date, time: initial.time })

  const close = () => {
    if (router.history.canGoBack()) router.history.back()
    else void navigate({ to: "/", replace: true })
  }
  // Finished or added to a dive in another tab since this one opened: saving
  // here would bring it back, or log it twice. A dive saved from this form
  // already is the same dive, saved again.
  const gone = async () =>
    !(await readUnfinished(draft.id)) && !(await readDraft(draft.id))
  const goneMessage = "This draft was finished or deleted elsewhere."
  const add = useAddToDive(
    { ...draft, values: { ...draft.values, ...when } },
    log,
    (dive) => {
      void (async () => {
        if (await gone()) return close()
        await saveUnfinished(draft.id, current.current, draft.blank)
        await autosave.clear()
        // In the form's place, so closing the dive's form goes back to the Log.
        await navigate({
          to: "/dive/$diveId/edit",
          params: { diveId: dive.id },
          search: { draft: draft.id },
          state: { fromLog: router.state.location.state.fromLog },
          replace: true,
          // Past LeaveGuard: what the form held was saved to the draft above.
          ignoreBlocker: true,
        })
      })()
    }
  )

  return (
    <DiveForm
      title="Draft"
      log={log}
      initial={initial}
      blank={draft.blank}
      saved={saved}
      offline={!connected && add.day.length > 0}
      // Finished while its dive is in the log already: adding it there
      // rather than logging the dive twice.
      instead={
        add.suggested
          ? add.suggested === "choose"
            ? {
                title: "Add to a dive?",
                note: "Dives from your dive computer came in for this day, so a new dive may log one twice.",
                cta: "Choose a dive",
                onPick: add.quick,
              }
            : {
                title: `${add.label}?`,
                note: "It came in from your dive computer, so a new dive would log it twice.",
                cta: "Add to dive",
                onPick: add.quick,
              }
          : undefined
      }
      lead={
        add.day.length > 0 && (
          <Card className="py-0">
            {/* Laid out as Copy from last dive's row below it. */}
            <button
              type="button"
              disabled={!connected}
              onClick={add.choose}
              className="group flex min-h-11.5 w-full items-center gap-3 pr-3.5 pl-4 text-left text-base font-medium text-primary transition-colors duration-150 enabled:hover:bg-muted/60 disabled:text-muted-foreground data-press:bg-muted data-press:duration-0"
            >
              <span className="flex flex-1 items-center gap-2">
                <IconArrowMerge aria-hidden className="size-4.5 shrink-0" />
                Add to a dive
              </span>
              <IconChevronRight
                aria-hidden
                className="size-4.5 text-muted-foreground/60 group-disabled:text-muted-foreground/30"
              />
            </button>
            {add.sheet}
          </Card>
        )
      }
      onChange={(values) => {
        current.current = values
        if (values.date !== when.date || values.time !== when.time)
          setWhen({ date: values.date, time: values.time })
        autosave.write({ values, saved })
      }}
      onSave={async (values) => {
        if (await gone()) throw new Error(goneMessage)
        await saveNewDive(draft.id, values)
        await autosave.clear()
        // As a new dive's form does: the dive takes the form's place.
        await navigate({
          to: "/dive/$diveId",
          params: { diveId: draft.id },
          replace: true,
          state: { fromLog: router.state.location.state.fromLog, saved: true },
        })
      }}
      onSaveUnfinished={async (values) => {
        if (await gone()) throw new Error(goneMessage)
        await saveUnfinished(draft.id, values, draft.blank)
        await autosave.clear()
        close()
      }}
      onCancel={close}
      onDiscard={() => void autosave.clear()}
      onDeleteUnfinished={async () => {
        await deleteUnfinished(draft.id)
        await autosave.clear()
        close()
      }}
    />
  )
}
