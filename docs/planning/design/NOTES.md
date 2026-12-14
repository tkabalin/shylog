# Where the wireframes are wrong

The hi-fi wireframes were drawn before some spec rules were settled, and their mock data uses simplified maths. In each case below the spec wins; build from it, not from the board.

## Calculations

- **Max PO₂ and MOD**: `DiveDetailHifi` and `EditDiveHifi` use 10 m of water per bar, giving 1.37 bar and 33.6 m. The spec's method (0.101043 bar/m in salt water, 1,013 mbar surface pressure, air as 20.9%) gives 1.38 bar and 33.2 m for the same dive.
- **SAC rate**: the boards show 11.8 L/min from an ideal-gas calculation. Use the spec's real-gas formula, which gives about 11.2 to 11.3 L/min for that dive.
- **Average SAC** in `StatsHifi` is a plain mean. The spec weights by duration and drops rates of 0.1 L/min or less.
- **Patterns** in `StatsHifi` show findings the mock data can't support (fewer than 5 dives in a group, a 52% share shown as a habit). Patterns appear only when they clear the spec's bar.

## Profile chart

- Draw the MOD line ("MOD 33.2 m") and size the depth axis to the deepest point plus 3 m, rounded up to the next tick. The board has no MOD line and a fixed 35 m axis.
- Colour the depth line by vertical speed with no legend. The board's "Accent" option (plain line with a "Depth" legend) is not a choice, and an ascent exactly on a band boundary falls in the slower band, not the faster one.
- No table alternative for screen readers: a table of every point slowed the chart (see Offline safety and accessibility in the spec).
- Event markers are an icon centred over the event's band, or its line when the event lasted under 6 px of the axis, with no text; the events list and the readout name them.
- The board has no safety stop. The chart marks it with a faint green band and a stairs icon beside the alarms', and the section under the chart, "Alarms" on the board, becomes "Events" and lists the stop among the alarms in time order, in green rather than the alarms' orange.
- Depth labels sit in a gutter left of the plot, not inside it as the board draws them, so a steep descent never runs under them.
- The axes fit the dive (Subsurface's zoomed plot), not the board's fixed 35 m and 48 min.
- The temperature lane's header reads only its caption and the crosshair's value. The board's min–max range moves to two labels in the gutter, at the lane's lowest and highest levels.
- The caption names the line, "Water temperature · Smoothed" or "· Recorded", and opens a menu of the two, with a little more space above and below it than the board's. A bubble, a segmented control in the header and one in its own row under the lane were all tried on the phone and looked cramped on the card.
- A downloaded dive's mandatory stop, which no board draws, is a red vertical line where it became mandatory with a hand-stop icon among the alarms' (it stands for an alarm at that moment, which keeps only its band), and two Events rows, Mandatory stop and Mandatory stop cleared, each with its depth and time.

## Forms and inputs

- Date and time use native `<input type="date">` and `<input type="time">`, not text fields.
- `inputmode="numeric"` for whole numbers (duration, pressures); water temperature takes `inputmode="decimal"` too, so a negative one only arrives by import.
- Touch targets are about 44 px on touch screens (below `desk:`). Several chips, segmented buttons and inline actions on the boards are 28 to 36 px.
- Date, time, site, duration and max depth are all required. The board marks only the first three.
- A new dive's date is prefilled with today; its start time is empty until tapped, then starts at 09:00; dive type comes from the new-dive defaults (Recreation unless changed).
- Training agency and course name appear when the dive type is Training. The board has no Training state.
- A failed save keeps the form's values and offers to try again.
- Dive type options are the spec's list. The Settings board's "Technical" and "Work" don't exist.
- `DiveDetailHifi` shows the dive number as plain grey text; the detail shows it as a cyan pill.
- `DiveDetailHifi`'s Figures card has no bars and shows Gas. The detail drops Gas there (it is under Cylinder and gas), gives SAC rate a full-width first row with a comparison against the last five dives, and puts bars on Max PO₂ and CNS beside their labels, with info buttons on CNS, OTU and the SAC comparison.
- No board has ignored dives. `EditDiveHifi` needs the Ignore this dive switch at the end of the form, and `LogHifi2` cards and the `DiveDetailHifi` title show an eye-off icon in place of the dive number, with "Ignored" as screen-reader text.
- `LogHifi2` has no depth or duration filter. Add Depth and Duration pills after the board's existing filter pills, styled the same, each opening a sheet with a range slider and Reset and Apply (see Log in the spec).

- Every picker is a bottom sheet. `SitePickerHifi` becomes a full-height bottom sheet with Cancel in place of "‹ Edit dive"; Country and Body of water open as lists inside it (body of water is a list, not a native select).
- Buddies, dive professionals and the dive centre are rows in the form that open a sheet, not the board's suggestion list inside the card. The list is "Recent" (most recently used), not "Frequent"; Add keeps the name as typed rather than capitalising it; nobody is offered for both roles.
- The ✓/✕ group sits on its own line under each field, right-aligned like the values, for all seven compared fields (the gas included), rather than squeezed into the row.
- Surface interval is picked on hours and minutes wheels in a sheet, with Calculated and No previous dive as rows, not typed as free text.
- Copy from last dive is one row like the form's own: the title with its icon, and the last dive's site on the right. The board's two-line card with the dive number and date is simplified away.
- Tag chips and segmented controls are 40 to 44 px tall; the ✓/✕ buttons and chip remove buttons keep their size with a 44 px tap area.

## You (Settings on the boards) and people

- `SettingsHifi` is the You tab: titled You, with a scuba mask icon in the tab bar, the diver name card (and certifications) first without a heading, and alerts above everything. Places, people and trips comes before Backups and Export, as merging duplicates and choosing dives are routine while the backup times and the downloads are rarely looked at. The rest keeps the board's order. The headings are the board's renamed: "Your log" is Backups, as its rows are about keeping the log safe; "Download" is Export, a noun like the others; "Preferences" is Dive computer, as maximum PO₂ should match the computer's own setting; and "This phone" is This device, as it shows on a desktop too.
- An entity detail's "All N dives" lists the rest of its dives in place rather than opening the Log.
- Recently deleted's restore toast is shadcn's Sonner, styled as the board's.
- The entity list's tabs are words only: five tabs with `EntitiesHifi`'s icons don't fit at 390 px once Regions is added.
- A region's detail shows dives, sites and last dive, as a dive centre's does, and its list row counts dives, as every other kind's does. On a site or dive centre the region is picked from the existing ones, not typed.
- Entity detail's Save sits in the bar where the board leaves the right slot empty; the You sections' Save and Cancel sit under their card, as they have no bar. Every new sheet keeps shadcn's centred 16 px title, as the dive form's do, rather than the boards' left-aligned 18 px.
- Gear is marked with the scuba tank, as the scuba mask is the You tab's icon. The Icon key's Cylinder entry also names the tank, but no screen draws a cylinder icon.
- Export has a third row the board doesn't draw, CSV export ("Opens in a spreadsheet"), between UDDF export and Database snapshot. The board's "Last UDDF export" row is "Last export", as the CSV copy is written with the UDDF.
- The Export rows' subtitles are "Opens in Subsurface" and "The SQLite file", shorter than the board's so they stay on one line beside the download arrow down to 320 px, and show a spinner in place of the download arrow while the server builds the file. A failed download says which file and why under the card, and a failed Export now says why under its action. After a failed night, "Last export" reads "Failed today" without the time, as the board has it. The Offline storage row comes with the offline work. Unlike the board, it has no Keep them safe pill beside the chevron (the orange warning says it), and its sheet shows each phone only its own numbered steps, with no Keep them safe button on iOS.
- New-dive defaults use the dive form's controls (material and volume in litres), not the board's preset lists, and a new dive is filled from them. The board's gas and start pressure defaults are left out: a new dive starts on air with its start pressure empty, as both are read dive by dive, and a default would record a reading nobody took. `EditDiveHifi` leaves them blank.
- Dive professionals are labelled "Dive professionals", with no instructor or divemaster role, and the people list shows names only, without the boards' role subtitles.
- You's Dive computer section, which `SettingsHifi` doesn't have, lists the remembered watch (its model as the watch reports it, and when it was last downloaded) with Forget in red, after a confirm sheet, so Import can take another watch.

## Sites and regions

- A site's country is picked from the ISO list (`EntityDetailHifi` types it), and body of water uses the spec's options, not a named sea such as "Indian Ocean".
- Regions get their own tab on Places, people and trips. The boards don't have one.

## Statistics, Recently deleted and Certifications

- Surge has five levels; `StatsHifi` adds "Very mild".
- The Records and averages card in `StatsHifi` and `StatsEmptyHifi` shows only deepest and longest. It also needs coldest and warmest dive, total depth descended with progress to the next landmark, and the day and week streaks (see Records and milestones in the spec), in the card's existing row style. The diving anniversary goes under the dives per year. The rest of `StatsHifi`'s order and the tiles gave way to the owner's redesign (D60).
- Patterns need the "All patterns" list and a tap through to the groups behind each one. The board shows static findings.
- Recently deleted keeps the board's restore note and adds that deleted dives keep blocking re-imports.
- Adding and editing a card both need a connection. The board only disables the list's add button.
- You shows the first three cards as tiles under the diver name, with an All certifications row; `SettingsHifi` has a single Certifications row. The list's rows move by a long press; the board has no order.
- The list's add button opens the photo picker straight away, and New card and Edit card open as full-height sheets. Delete card asks first in a sheet; the board deletes at once.

## Import

- Name the computer by the model the export gives, not a hard-coded "D4i".
- The import flow was redrawn in issue #189 (the Round 2 page of its canvas), which replaces `ImportHifi`, `ImportReviewHifi`, `PairedHifi`, `ChangePairingHifi` and `ImportDoneHifi` for layout. The dive computer leads the Import screen with no card around it and no Detect step, its buttons in a bar pinned above the tab bar on a phone and under the watch with a mouse. `ImportHifi`'s upload card gives way to one row, Import a Subsurface file, whose subtitle is the menu path in Subsurface. Last import is one muted line under it.
- The review is a sheet over Import, not a page: Ready, growing a Check first card when there is something to decide, with Every dive, a computer dive's page and Figures that differ pushed as pages. Swiped away, it stays as a peek above the tab bar. The Round 2 boards have no screen for a hand-logged dive no computer dive paired with, so the old hand-dive pairing screen and the Your dives with no match list are gone: such a dive is asked about as Same dive?, or paired from a computer dive's page.
- The Round 2 sheet's outcome lines are added to dives you logged, new dives and left out. It also counts dives already imported and dives not imported when there are any, muted, so a file imported twice doesn't read "0 dives ready" with no reason, and says how many dives go in on air when their gas can't be held, as the spec asks before anything is imported.
- `ImportReviewHifi`'s Freedives row is a Left out row covering dives under five minutes too, called false starts, each row saying "Freedive" or "Under 5 min", and after Read every dive again "Earlier" for a dive from before the last download, with a history icon. Done's summary counts them all under Left out. Its "From earlier imports" row reads Already imported, with no split, as the preview counts them together.
- A dive the review will store on air, as v1 can't hold its gas, says so on its row and on its pairing screen.
- The Compare table also shows the gas.
- `ImportReviewHifi` marks a Paired row that differs with a warning dot. It uses the arrows-diff icon in the warning colour instead, the mark the Done screen gives dives that differ, so the two screens read as one.
- The computer's values are taken per dive and per figure (issue #189): the sheet's Keep yours / Use the computer's control sets all of them, Figures that differ each figure, and a dive's page its own. This replaces Paired's card of switches.
- The review's lists run newest first, as the Log does, so the order never flips between screens (issue #64). Pair with another day's week of days runs left to right, as a calendar does.
- Round 2 draws a dive the watch split only as Every dive's grey line (D66). On Every dive a hand dive with two computer dives is one row, its grey line saying the D4i split it and both parts join it, opening the first part's page. On a computer dive's page the hand dive says, in muted text under it, which dive it is joined with and how long the diver was at the surface between, and Compare shows the joined figures; where the two could join, a Pair this part alone row (unlink icon) under the hand dive's row pairs this part only, saying the other part is added as new. `DiveDetailHifi` gains a Merge with next dive button in the accent above Delete dive, shown only when the next dive could be the rest of this one, confirming in a sheet shaped like the delete sheet with a filled Merge dives button.

## Values from the computer

- Headline figures show the hand value. The dive detail board shows the D4i's 44 min while the hand value is 45.
- Any difference from the computer is flagged. The boards flag only depth over 1 m or duration over 3 min.

## Decisions taken after the boards

These were settled while planning the build (see the decisions in `docs/planning/PLAN.md`) and the boards have not been redrawn for them.

- Entity detail saves with an explicit Save action that appears when a field changes, as the Certifications edit screen does; You's sections save as you go. A colliding rename shows the error under the Details card, with the merge as a row of its own below it. The boards have bare inputs.
- Every field whose hand value differs from the computer's gets the ✓ "Use D4i value" / ✕ "Keep mine" group (start time, max depth, average depth, duration, temperatures, gas). A field holding a computer or calculated value has a cyan bar down its row's left edge, keyed by a note under the card, rather than the board's icon beside each label; once edited, the bar gives way to "Reset to the D4i value". `EditDiveHifi` draws the group only for start time and duration.
- Computer and calculated values keep the normal text colour. The accent colour `EditDiveHifi` gives D4i and calculated values was tried in review and dropped.
- A site's region is typed with the existing regions in that country offered as you type. `SitePickerHifi` has a plain free-text field.
- The Log header is the board's "Hero count" variant. The Tiles, Split, Sentence and Stat strip variants were explorations. On scroll the large count and strip scroll away with the list and the compact line fades into the sticky bar; the board keeps the 52px count beside it.
- The Log's sparklines shade the water above the profile, densest at the surface, so a card reads as a dive rather than a stock chart. `LogHifi2` draws a bare line. A grey line at the surface was tried and dropped as too harsh.
- The app icon's shyshark sits in full colour at the right of the Log's count, scrolling away with it. The Log with no dives has no header, so it shows the shark larger in place of `LogHifi2`'s notebook in a tinted circle.
- The Import done screen counts the dives that kept figures differing from the computer as one more outcome line naming them, with no links (issue #189); the dives' banners lead to each difference.
- The Compare table on Change pairing also shows average depth.
- A dive's surface interval sets its "h" in the muted unit size, as "min" is: "2 h 10 min". `DiveDetailHifi` sets the "h" at the figure's size, the one unit on the page that wasn't muted.
- The upload's row shows an indeterminate "Reading your export" state. The board's "48 of 72 dives" progress bar implies streaming that the server does not do.
- The import summary counts included freedives separately when there are any. The review board folds them into "new".
- Dives under five minutes are left out and listed with the freedives, which the boards don't draw.
- Entities are created from the dive form's pickers, and trips, dive centres and people also from their list's add button with their dives; the entity screens list, rename, merge, delete, and tick dives onto a trip, dive centre or person. No board draws the add button, the New screen or the dive picker.
- A list that picks several things puts a round check before each row (the dive picker); a list that picks one thing ticks it on the right (option sheets), or uses a radio before it when a confirm button follows (merge). Buddies and dive professionals stay as chips.
- The entity list has no kind tabs: each kind opens from its row on You, which already lists all five, so `EntitiesHifi`'s tabs repeated it (and five no longer fit).
- The boards' explanatory notes on You, the entity list and entity detail are cut where the screen or the next step already says it. An entity's note shows only when Delete is disabled, Recently deleted keeps only the re-import note, and Defaults keeps the board's title without its note, as its rows show they are for new dives. Restore is a words-only pill.
- The Unknown site an import makes shows only its figures, its dives and a line saying they wait there for their sites: `EntityDetailHifi`'s Details card, Save, merge and delete are left out, as it is never changed (D47).
- The Icon key is a reference, not a screen. Each board's Essential icon set is what gets built; the key's Essential column is a vocabulary, not a per-screen rule.
- The tank-pressure lane is not built; neither computer records pressure.

## Sync

- The Log's sync status is a badge on the shyshark rather than `LogHifi2`'s header pill: the state's icon and the count, its name for screen readers. It also has a "server unreachable" state ("Can’t reach"), separate from offline, and a "Not synced" state when only refused drafts are left. Those two take the warning colour, and the other states the accent colour; `LogHifi2` draws every state grey.
- The banner of how many dives are waiting to sync and the age of the oldest is You's sync card, as `SettingsHifi` draws it; the Log has only the badge.
- A rejected draft is outlined in the warning colour with a warning icon on its card, and gives its reason on its detail (on the card it was cut short), and an unsynced dive's number is shown as provisional.
- Offline, no screen says so in a sentence (the boards' "Offline · editing and deleting need a connection" and the like): what needs the server is disabled, and a small wifi-off icon sits in the screen's bar, server-off when the server can't be reached. Recently deleted greys its words-only Restore rather than giving it the board's icon.
- You's sync card puts Try again under its words, not beside them as `SettingsHifi` does, as beside them the title and line wrapped into a third of the card on a phone.

## Desktop

- Every board is a 390 px phone screen, so desktop has no board. From `md:` up the Log, a dive, the form and You's screens keep to a centred column (48rem, the form and You 36rem), with sticky bars still edge to edge. With a mouse (`desk:`) the app follows shadcn rather than the boards' iOS patterns: the sidebar replaces the tab bar (and folds to a rail of icons), sheets open as dialogs centred over that column with their bar's actions in a footer (Cancel and Done or Add on the right, Back on the left), option sheets become Selects that drop below the row, and bars use outline and filled buttons (a `Log › site` breadcrumb with Edit, Cancel and Save on the form, a breadcrumb to the parent on You's screens with a site's, person's or trip's Save beside it, New dive beside the Log's search instead of the floating button). Leaving a form with something typed, or a site, person or trip with an edit not yet saved, by the sidebar or Back asks first, as Cancel does. Date and Start time open a Calendar popover and hours and minutes columns (Windows 11's time picker) instead of the native pickers, and Surface interval takes two number boxes instead of the wheels.
- No board draws the Log loading. It stays blank for 150 ms, as the profile card does, then fades in a skeleton of the count, the bar and the first cards, each where it will land, so a quick start never flashes it and nothing moves when the log arrives.
