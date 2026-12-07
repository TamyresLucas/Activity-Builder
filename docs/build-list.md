# Build list: changes to make in the POC (from the design specs, Oct 19, 2026; last synced Oct 21, 2026 with item 13)

Source: the Claude project "UX research - AI-powered research design" (specs and POC doc). The Confluence PRD is the source of truth for scope. Where the POC and the PRD differ, the POC follows the PRD, except where marked Check.

Every item that is built (or partly) has a `Done in:` line under its heading with the commit hashes that built it; add it in the same commit that builds the item (the hash is of the previous commit when the item and its line land together: use `git log -1 --format=%h` after committing and amend only if the commit is still unpushed).

Status words: **Decided** = build it. **Recommended** = from Zolin's repetition guardrails page or a proposal, confirm before shipping. **Check** = needs an answer from Zolin first.
Paths are under `src/`. Line numbers are from the Oct 19 read and will drift. Update the matching tests in `src/quality/quality.test.ts` and `src/__tests__/` with each change.

## 1. Probes 0 to 5 (Decided, changed 2026-10-29: Zolin confirmed Discuss supports up to 5; it was 0 to 3 in batch 1, ec09784)

Done in: ec09784 (0 to 3), dd56919 (0 to 5)
Built: `MAX_FOLLOW_UPS` 5, one `DEFAULT_FOLLOW_UPS` of 2 for blank cards and the creation chat, samples capped at 3.
- `types.ts`: `MAX_FOLLOW_UPS` 5 to 3. This also drives the stepper in `components/EditQuestionPanel.tsx` and ERR-8 in `quality/rules/errors.ts` (update its comment "0 to 5").
- `ai/review.ts` (the `Math.min(5, ...)` clamp) and `ai/tools.ts` (the `follow_ups` description "0-5" and `clampFollowUps`): use `MAX_FOLLOW_UPS`.
- `data/seed.ts`: samples with 4 or 5 probes; sample default is 3 (line 16), the creation chat default is 2 (`ai/intake.ts`, `DEFAULT_FOLLOW_UPS`). Pick one default.
- Known difference to tell Zolin: the Oct 5 Addendum (FR-12) says 0 to 5.

## 2. Repetition findings are never Blocking (Decided) — DONE (batch 1)

Done in: ec09784
- `quality/rules/errors.ts`: ERR-16 (`repeatedQuestion`) from `category: 'error'` to `'quality'`, `impact: 'medium'`. `repeatedQuestionIds` still stops QLT-MERGE reporting the same pair twice.
- `quality/evaluate.ts`: no change, `canLaunch` stays `errors === 0`.

## 3. Blocking / Warning / Advisory and the verbatim exception (Decided) — DONE in batch 2 (dismissal persistence still Check)

Done in: d84d317
Built: `Finding.severity` and `Report.bySeverity` (`Report.errors` now counts Blocking findings); `Activity.handling` set by `buildActivity` (Manual = 'as-written', Auto = 'review'); `VERBATIM_RULES` in `quality/evaluate.ts` (ERR-9, 10, 13, 14, 15, 17: wording errors) become Warnings under 'as-written', structural errors still block; FeedbackList colours and tags by severity; the Summary's Errors stat reads Blocking. Dismissal still ends when the text changes (the PRD says it persists for the activity).
- `quality/types.ts`, `quality/evaluate.ts`: derive a `severity` per finding (error = Blocking; content or quality with high or medium impact = Warning; low impact = Advisory). Show it in `components/FeedbackList.tsx`.
- Verbatim: add `handling` ('as-written' or 'review') to `Activity` (`types.ts`), set it in `buildActivity` (`ai/intake.ts`) from the intake mode. In `evaluate.ts`, an error-category finding about text the researcher supplied under 'as-written' is not blocking. Structural errors (missing type) stay blocking.
- Dismissal exists (`dismissed` in `types.ts`, actions in `state/activityReducer.ts`) but ends when the text changes; the PRD says it persists for the activity. Keep it and record the difference, or drop the text hash from the key (Check).
- Keep the score band as a display only.

## 4. Length (Decided) — DONE (batch 1)

Done in: ec09784
Open: whether screen recording counts as open-ended (QLT-11 counts plain open-ended only).
- `methods.ts`: `RECOMMENDED_MAX_MINUTES` 20 to 30. Remove `RECOMMENDED_MAX_QUESTIONS` (the PRD has no recommended total).
- `quality/rules/quality.ts`: QLT-4 warns once over 30, no two-tier 20/30 split. Remove or repurpose QLT-LEN. Keep QLT-11 (15 open-ended) and decide whether screen recording counts as open-ended.
- `components/ActivitySummary.tsx` (about lines 174-181): show open-ended count against 15 and minutes against 30.
  - Decided (user, Oct 21): the Summary shows one Questions card with the total number of questions, for every method, and no limit or warning of its own. An earlier version split it into open-ends against 15 and close ends against 40 and was dropped: too many questions, or too many open-ended ones, shows in the completion time. QLT-11 (more than 15 open-ended questions) stays as a finding on the question cards.
  - Decided (user, Oct 21): what the checks say about the size of the activity shows in the Summary, under the metric cards and above Run quality check (`sizeFindings` in `quality/evaluate.ts`: QLT-4 completion time, which sits on the interview and had no place before, QLT-11 too many open-ended questions and ERR-12 the question limit, each once; QLT-11 and ERR-12 stay on their question cards too). The completion-time message has Dismiss only (no card to fix); the others keep Fix or Apply, which goes to their card.
- When supplied content exceeds 15 open-ended, the creation chat says so instead of trimming: `intake/system.ts`, `intake/flow.ts`.

## 5. Question types (Check, then build)
The PRD lists six types: open-ended with video, open-ended with audio, screen recording, select one, select all that apply, rating. The POC's AI interview already offers five (no uploads); open-ended is one type, with video or audio set by the activity-level Record video setting.
- Ask Zolin: a video or audio choice per question, or the activity-level setting? If the setting, change nothing.
- If per question: split `open-end` in `types.ts` (`QuestionKind`, `QUESTION_KIND_LABELS`, `iconType`) and `methods.ts` (`kinds`, `labels`, `followUpKinds`, the `open` test in `estimateMinutes`); update `quality/rules/quality.ts` (`manyOpenEnded`), `components/questions/QuestionBody.tsx`, `components/EditQuestionPanel.tsx`, kind lists in `ai/review.ts` and `ai/tools.ts`, `intake/templates.ts`.

## 6. Message limits and the introduction message — DONE (batch 1); the welcome message is the introduction, so no new field (confirmed by the PM)

Done in: ec09784
- `types.ts`: add `MAX_INTRODUCTION_LENGTH = 500` and `MAX_EXIT_LENGTH = 800`. Enforce in `components/MessageCard.tsx` and `components/GoodbyeSettingsPanel.tsx` (limit and counter) and add a rule beside ERR-12 in `quality/rules/errors.ts`.
- Already there: 40 questions (`MAX_QUESTIONS`), 20 options (`MAX_CHOICES`), 3 or 5 point ratings.
- Introduction field: the PRD lists welcome, introduction (spoken by the AI, up to 500 characters) and exit (up to 800). The POC has a welcome and a goodbye and no separate introduction field. If the welcome does not play both roles, add `introduction` to `Activity` (`types.ts`), default copy in `messages.ts`, a card in `components/Canvas.tsx`, translation in `translation.ts`, and `data/seed.ts`.

## 7. Research type (Decided to build; Manual/Auto behavior Recommended) — PARTLY DONE (batch 4)

Done in: 7c1551e (the parts the table decides; the rest is open)
Built from `docs/research-types.md`: `researchTypes.ts` (the 14 rows, `researchTypeSummary`, `deviceReason`, `applyDevices`, and `detectResearchType`, a conservative rules reader whose phrases are my first proposal, not a list from the spec); `Activity.researchType` and `inferredResearchType` (AI interviews only); the AI names the type in `ai/intake.ts` (`proposal.researchType`), rules fill it in when it doesn't (`buildActivity`), and the tag is the same in Manual and Auto; a Research type dropdown in Settings, General, above Default language (all 14 types incl. Not sure, helper text, Inferred tag with a thumbs up; picking another is the correction, no thumbs down); the device restriction in Settings (the other device is switched off and disabled; hovering or focusing it shows the reason in a tooltip; changing type restores what the earlier type switched off); QLT-RT (a question type the research type excludes, Warning, never changes the questions) and QLT-DEV (screen recording while Computer is off, Warning); the chat's `update_summary` takes `research_type`; the AI says which type it read when it lands in the builder. Setting the type uses `UPDATE_META` (no new reducer action).
Creation flow (user, Oct 21): the research type is mandatory for an AI interview, with Not sure as the way out. Auto: the AI names it once everything else is known (`ai.researchType` in `intake/flow.ts`, `inferResearchType` in `ai/intake.ts`; rules `detectResearchType` stand in when no model answers; none sure means Not sure), no ask, tagged Inferred, and the landing message says which it read. Manual: a first settings step (`settingsSteps` returns `researchType` first) lists Not sure first, then the 14 types, shown like the method pick, with what was read from the brief right after Not sure as suggested (user, Oct 21: Not sure goes to the top of the list, and of the Settings dropdown too, which uses `researchTypeChoices`); the pick is the researcher's own (no Inferred tag, no landing remark) and reads back in the chat as `* Research type: …`. The list scrolls in a box (45vh) because it is taller than a screen. Known cost: Auto adds one AI call before the method choices (about 15 s when the AI service is busy and retrying).
Messages at creation (user, Oct 21): the welcome (introduction) and goodbye follow the research type when the researcher gave none (`messages.ts` `TYPE_COPY`: what respondents will do, the device line from the table, the camera hint for camera-flip types on video, the screen-recording line only with a screen recording question, and what the goodbye thanks them for; rules, no AI, only for AI interviews; the welcome is fitted to 500 characters by shortening the topic, then dropping the "no right or wrong answers" sentence, the camera hint, why they were invited and last what they will do). A message the researcher wrote is read by label at the start of a line (`extractMessages` in `intake/system.ts`: "Welcome message: …", "Introduction", "Goodbye message", "Thank you"; one line after "Label: text", the paragraph under a label on its own line) from the typed text or a document, or by the AI when it reads a PDF (kept only if the researcher's words contain it), and kept exactly; only the missing one is written. Before this, a message the researcher wrote was silently replaced by the template, and the template could pass 500 characters on a long goal (ERR-19).
Every AI interview has a research type (user, Oct 21; Not sure where none applies): created in the chat it is always set; the two AI samples are Not sure; one saved before the type existed is Not sure when it is loaded (`restore` in `state/useActivity.ts`, no Inferred tag, no warnings). Self-paced and live have a research type too (item 13); the old self-paced activity label setting is off.
Not built, waiting on Zolin: the type's asks (URL and number of tasks, stimulus count and format; no required-inputs column in the table), holding launch for a missing input, the Jobs to be done row, and the detection phrases per type (the list above is a proposal). Not built by choice: a one-tap confirmation step before the questions in Manual (the Inferred tag's thumbs up is the confirmation), starting an unknown study with open-ended questions (the AI only says so; it never writes questions in intake), question order by type, a plain-English command for the type in `ai/offline.ts`, a camera flip setting (only named in the helper text).

This means the kind of study inside an AI interview (concept, ad, packaging, usability, website journey, shop-along, in-home, empathy, sensory, onboarding, churn), not live vs self-paced vs AI interview. The builder detects it, says which it found, lets the researcher correct it, and follows that type's protocol. The type sets suitable and excluded question types, device restriction, camera flip, what to ask next (URL, stimuli) and question order. If no type fits: say so and start with open-ended questions.
- New `researchTypes.ts`: the table (id, label, device restriction, excluded question kinds, features, required inputs). Source: the Use Cases table in the research type reference, copied into `docs/research-types.md` in this repo (with its known gaps).
- `types.ts`: `researchType` (a type id or 'unknown'), marked Inferred like other AI-set items (see `inferredBrief` and `components/InferredTag.tsx`).
- Detection: `ai/intake.ts` (`proposeActivity`) and `intake/flow.ts` (`readMessage`). The type's asks (URL, number of tasks, stimulus count and format): `intake/system.ts`.
- Control: a dropdown on the Summary tab in `components/ActivitySummary.tsx`, beside goal and audience, pre-selected and tagged Inferred, listing the types plus "Not sure" (open-ended fallback), with helper text showing what the type sets.
- Device restriction from the type: `components/ActivitySettingsPanel.tsx` (the `computer` and `mobile` options) with a one-line reason.
- `quality/rules/errors.ts`: new rules for a question kind the type excludes (alongside `isKindAvailable` in `methods.ts`) and a kind that conflicts with the device restriction. Reducer action to set the type in `state/activityReducer.ts`.
- Proposal, confirm with Zolin: Manual asks for a one-tap confirmation and never changes the researcher's questions; Auto sets it silently as Inferred; a missing type input (URL, stimuli) holds launch through the pre-launch check.
- Open: the phrases to listen for per type are not listed anywhere; Jobs to be done has no row in the use-case table. The Oct 5 Addendum calls type detection a non-goal; record it as a known difference.

- Per-method availability (which types each method offers, Auto inferring after the method pick, Manual options filtered by method): see item 13 (proposed, not built). Until Zolin answers, the built behavior above stays: the type list is for AI interviews only.

## 8. Required settings in Auto mode (Recommended)
The PRD requires language and record video to be determined or asked about before launch. Auto currently asks only for the method and falls back to project defaults.
- `intake/steps.ts` (`settingsSteps` returns nothing for 'review'): keep. `intake/flow.ts`: mark language and `recordVideo` Inferred when not stated.
- `quality/rules/errors.ts`: new rule, language or record video still Inferred holds launch. Confirm through the existing `confirmInferredOption` flow (`App.tsx`) and `components/ActivitySettingsPanel.tsx`.

## 9. Repetition guardrails (Recommended; from Zolin's guardrails page)
- **Overlap (R1, R2):** `quality/rules/quality.ts` (`overlappingQuestion`, QLT-MERGE) and the wording check in `ai/wording.ts`, `ai/useWordingCheck.ts`, `ai/localWording.ts`, `semantic.ts`. Add a softer advisory (low impact) for same-topic questions, reusing `Finding.related`. Show it on both questions: mirror the finding to the related question in `quality/evaluate.ts`; render in `components/FeedbackList.tsx` and `components/QuestionItem.tsx`.
- **R3:** new rule in `quality/rules/quality.ts` for an opinion question after a screen recording task.
- **R4 and R9:** `aiContextNote` in `quality/rules/quality.ts`, ERR-18 in `errors.ts`, `intake/templates.ts`, `ai/fix.ts`. Context for AI says what to learn, one narrow goal, never what not to probe.
- **R5:** an overlap finding carries a `followUps` suggestion (`quality/types.ts` `Suggestion`, applied in `ai/fix.ts`).
- **R6:** ERR-14 (`earlierAnswer`) in `errors.ts`.
- **R7 and R8:** `quality/welcome.ts` (welcome covers structure) and `quality/brief.ts` (goal states an objective and the order of topics).
- **AI first generation:** run `allFindings` on the result in `ai/useIntake.ts` after `buildActivity`.
- Zolin's open questions: continuous or final-only checks (proposed: both), inline or summary panel (proposed: both), research goal required or suggested (open; ERR-1 already blocks without one).

## 10. Housekeeping — DONE (batch 1: CLAUDE.md now says Preview is enabled)

Done in: ec09784
- `CLAUDE.md` says Preview is disabled but the code has it enabled: correct one of them.
- Not file changes: R11 (Test screen repeated topics; Preview is parked) and R12 (the memory reset is a separate cause).

## 11. Blockers are shown in the Design tab only (Decided Oct 19; the Launch tab is out of scope) — DONE

Done in: 17e066f, 6b7fea9
The Launch tab is enabled but its page is blank (a Launch page is out of scope for this project), and it can't be opened while a Blocking finding is open: clicking it leaves the researcher in Design with the first blocker selected and scrolled to. Every Blocking finding is communicated in Design, attached to what it is about: a question card (text, options, scale, probes, context, type), the welcome or goodbye message card, or the research goal in the Summary. Each carries the red Blocking tag with Fix, the outline marks the question, the card header says Must fix, and the Summary's Blocking stat counts them. Only Blocking findings stop launch (item 3); a first version with a gate on the Launch page (`evaluateBlockers`, `LaunchView`) was built and reverted.
- Today every Blocking rule targets a question, `welcome`, `goodbye` or `goal`, so none lacks a place to show. When item 8 adds a rule about language or Record video, it must show on that setting in `components/ActivitySettingsPanel.tsx` (not only in the Summary count).
- Open (Check): the Summary's Blocking count could jump to the first blocker when clicked; not built.

## 12. Question cards complete before the question bank (user, Oct 21) — DONE

Done in: 235d2be
All nine question types have a card (open end, single and multiple choice, rating, ranking, screen recording, video, photo, PDF/PPTX/DOCX); self-paced offers the three uploads and ranking, the AI interview offers screen recording, and the POC's layout stays (card on the canvas, label, type and stimulus in the Edit panel; the legacy app's inline card is not copied). Built: the maximum video length of a video upload (`Question.videoMinutes`, `VIDEO_LENGTHS` 1, 2, 3, 5 or 10 minutes, default 3, in the Edit panel, shown in the card's hint, settable in the chat with `video_minutes`); rules typing of pasted questions as video, photo, document or screen recording from the request ("Upload a photo of …", "Record a short video …", "Attach …", "Share your screen"; `kindOf` in `intake/system.ts`, which does not take a question merely about a photo or video for an upload). Uploads count like a single choice question in the time estimate (user: a file already made, not an answer given live). Open: the video length choices (1 to 10 minutes) are my proposal; the legacy dropdown's values were not shown.


## 13. Research type options depend on the method (Recommended; BUILT Oct 21, to confirm with Zolin)

Done in: 22a0730, 2eb2378
Built in full (user, Oct 21: "we don't need to wait on Zolin, build it first and then ask him to confirm"; the self-paced label setting was left as it is). First the AI interview part, then the rest: `researchTypes.ts` has the availability of every type for all three methods (`methodFit`, `typesForMethod`, `isTypeAvailable`, `researchTypeChoices`; also in `docs/research-types.md`), but only the AI interview column is used. For an AI interview the five noted types show their note: in the Manual step (the note after the type's summary; the type read from the brief first, only when the method can do it; an unavailable type would be listed disabled with its reason) and in the Settings dropdown (the note under the name in the list, the closed field showing the name only, the note repeated in the helper text). The rest: every method has a research type (`Activity.researchType` for all; created in the chat, the samples and a saved one are Not sure when none; the device restriction only where the method has devices); the Manual step and the Settings dropdown are built from `typesForMethod(method)`, an unavailable type listed disabled with its reason (Self-Paced: usability and digital shop-a-long) and never hidden; Auto names the type after the method is chosen (`chooseResearchType` in `intake/researchType.ts`, called from `useIntake.chooseMethod`; the AI call moved there from the first message), and `typeForMethod` makes a type the method cannot do Not sure with one line that says why, shown in the chat ("This looks like Usability / Prototype Testing, but Self-Paced has no screen recording, so I left the research type on Not sure."); the chat's `update_summary` refuses an unavailable type with the reason; QLT-RTM (Warning, on the interview, Dismiss only, never changes the choice) shows in the Summary with the other findings about the whole activity (`activityFindings`, renamed from `sizeFindings`). The rules reader `detectResearchType` stays pure: the method filter is `typeForMethod`, applied after it. Welcome and goodbye still follow the type for AI interviews only. The old self-paced Research type setting (the activity label) was switched off (`activityLabel: false` in `methods.ts`) because it showed as a second field called Research type next to the new one (user, Oct 21: "remove the duplicate"); it was never shown anywhere else, and the value activities saved earlier hold is kept. Item 13 asked to decide whether to rename or remove it.

To confirm with Zolin (nothing waits on him, but any answer may change this): whether the type step applies to live and self-paced at all (the PRD keeps the builder within AI-led interviews); whether live adds type constraints and supports in-person sessions; whether multi-session AI interviews exist (in-home, onboarding); whether shop-alongs run as live sessions or AI interviews with screen recording; the self-paced and live columns of the fit table; and Jobs to be done.

Flow (user, Oct 21): the method is picked first, then the research type, and the method adds constraints to the type step; the type then adds its own (device, question kinds, inputs). Source: `Proposal/AI Interview - Research Type to Method Fit (draft, pending Zolin).md` (project) and the "Research Type to Method Fit" tab in the Project Hub. It is desk research plus inference, not client-evidenced, and Zolin has not confirmed it. Version 1 is AI interviews only (Oct 16), so the Self-Paced and Live columns go beyond version 1: build the AI interview column first and the rest only when Zolin confirms them.
Blocking rule: a type is only made unavailable when the method cannot do what it needs (Self-Paced has no screen recording). Everything else is selectable with a one-line note, never a block. A focus group is a format of Live Interview, not a separate method.

Types shown for each method (ids from `researchTypes.ts`; method ids from `methods.ts`: `ai-interview`, `self-paced`, `live-interview`). **Available** = selectable. **Note** = selectable with a one-line warning. **Unavailable** = shown disabled with the reason.

| Type (id) | AI interview | Self-paced | Live interview |
|---|---|---|---|
| Message, Naming or Concept (`concept`) | Available | Note: no AI probing | Available |
| Ad Testing (`ad`) | Available | Note: no AI probing | Available |
| Packaging (`packaging`) | Available (mobile only, as built) | Note: photo capture, no AI probing | Available |
| Usability / Prototype (`usability`) | Available (desktop only, as built) | Unavailable: Self-Paced has no screen recording | Available |
| Website / Digital Journeys (`website-journey`) | Available (desktop only) | Note: no screen recording, so a recalled journey only | Available |
| Digital Shop-a-long (`digital-shop-along`) | Note: not real-time observation | Unavailable: Self-Paced has no screen recording and no live probing | Available |
| Ethnography Shop-a-long (`ethnography-shop-along`) | Note: not in person | Note: photo and video capture only | Check: depends on in-person support |
| In-Home Usage (`in-home`) | Note: single session only | Note: no scheduled check-ins documented | Note: repeat sessions are heavy to schedule |
| Consumer Empathy (`empathy`) | Available | Note: no AI probing | Available |
| Taste / Sensory (`sensory`) | Note: samples must be shipped | Note: rate and rank fit, no AI probing | Available |
| Onboarding / First-Use (`onboarding`) | Available | Note: capture only, no AI probing | Available |
| Churn / Exit (`churn`) | Available | Note: no AI probing | Available |
| Unboxing (`unboxing`) | Note: single session, mobile only | Note: photo and video capture only | Note: scheduling |
| Not sure (`unknown`) | Always available (open-ended fallback) | Always available | Always available |

Jobs to be done still has no row (no table entry in the reference); keep it out until Zolin adds one.

What to change (paths under `src/`):
- `researchTypes.ts`: add a per-method availability map to `ResearchTypeInfo` (`byMethod: Record<ResearchMethod, { status: 'available' | 'note' | 'unavailable'; reason?: string }>`), filled from the table above, and two helpers: `typesForMethod(method)` (ordered list with status and reason, Not sure last) and `isTypeAvailable(method, id)`. Keep `docs/research-types.md` in step with the new column.
- **Manual** (`intake/steps.ts`, `settingsSteps`): today the `researchType` step is returned only for `ai-interview`. Return it for every method whose list has a selectable type, with its choices from `typesForMethod(method)`: Unavailable types are listed disabled with their reason (not hidden), Note types carry the one-line note, Not sure is last. The suggested option read from the brief is offered first only when it is available for the chosen method. The pick is the researcher's own (no Inferred tag), as built.
- **Auto** (`intake/flow.ts`, `ai.researchType`, and `ai/intake.ts`, `inferResearchType`): infer the type after the method is chosen, with the candidates limited to the types that are not Unavailable for that method (pass the list into the prompt and filter the answer). Today it runs before the method choices, so the order changes and the AI call moves after the method pick (the 15 s cost in item 7 moves with it). If the best match is Unavailable for the method, set Not sure, keep the Inferred tag, and say it in one line, for example "This looks like a usability test, but Self-Paced has no screen recording, so I left the type on Not sure." `detectResearchType` (the rules reader) takes the method and applies the same filter.
- **Settings** (`components/ActivitySettingsPanel.tsx`, General, Research type): build the options from `typesForMethod(activity.method)`, with the same disabled and note treatment, and helper text that names the method's own constraint (for example "Self-Paced has no AI probing").
- **Rule** (`quality/rules/quality.ts`): QLT-RTM, the research type is Unavailable for the activity's method (Warning, never Blocking). It covers an activity saved before this change or a method changed after creation; never clear the researcher's choice. The existing QLT-RT and QLT-DEV stay as built.
- Check the existing Self-Paced "Research type" setting: item 7 says it is the activity label and starts as Not sure. The same word would then name two things; decide whether to rename the label or remove it.
- Tests: `src/quality/quality.test.ts` (QLT-RTM) and `src/__tests__/` (`typesForMethod` per method, the Manual choices per method, Auto never returning an Unavailable type).

Open for Zolin (also on the project doc's question list): whether the type step applies to Live and Self-Paced at all (the PRD keeps the builder within AI-led interviews); whether Live adds type constraints and supports in-person sessions; whether multi-session AI interviews exist (in-home, onboarding); whether shop-alongs run as live sessions or AI interviews with screen recording; and Jobs to be done.

## 14. Manual runs on rules; the AI is used for the goal, the audience and reading documents (user, Oct 21) — DONE

Done in: 9ee774f
Why: the AI quota ran out (Gemini free tier is 20 requests a day per model, and the free OpenRouter models were rate limited or offline), so the new-activity journey could not be tested. The OpenRouter list was fixed (`OPENROUTER_MODELS` in production: `minimax/minimax-m3.1-flash:free`, `nvidia/nemotron-3.5-super-vl:free`, `dots-studio/dots-3-note-preview:free`, `recursive/flint-v1.0:free`, `google/gemma-4-31b-it:free`, `openrouter/free`; the offline `nvidia/nemotron-3-super-120b-a12b` was dropped; the live fallback was checked: Gemini out, answered by minimax in 1.3 s), and Manual was moved onto rules.
What Manual does now (`intake/flow.ts`): typed text is read by rules (goal, audience, questions, labelled welcome and goodbye). The AI is used for only three things: (1) writing the goal and the audience the researcher did not give (`ai.fromDocument`, one call, tried once: the next messages do not retry it, `Proposal.aiBriefTried`; when no model answers, the rules ask for them as before; what the AI wrote is confirmed by the researcher), (2) reading an attached document: its questions and its welcome and goodbye messages (a labelled one found by rules stays) and the goal, audience and name it does not state (`ai.full`, once; a PDF needs it; the rules read a text document when no model answers, with no second AI call), and (3) a request to change the goal or the audience. What is still missing about the questions (a rating's scale, a choice's options) is asked by rules and the answers are read by rules. The research type is asked, not inferred; the options for choice questions stay Auto-only. Auto is unchanged (it still reads a text document by rules first).
Unchanged on purpose (user): the first quality check after creation runs in both modes, and the chatbot in the sidebar runs on the AI.

## 15. Scope down after the Nov 13 usability session (Decided, Tamy and Zolin, huddle 2026-11-13) — DONE (items 1–4 of the to-do)

Done in: (this commit)
- Research method switched off (`FEATURES.researchMethod`): not asked, shown or set; every study is Custom. Item 13 above stays built behind the flag.
- Optimize tab and Run quality check hidden (`FEATURES.qualityCheck`); quality check gets its own roadmap item.
- Learning objectives only in the conversation (`FEATURES.objectivesPicker`): no checkboxes, no per-question dropdown.
- Several inputs asked one at a time in the chat stepper (`ChatStepper`).
- Then the rest of the to-do, same day: numbered questions in the Study Plan (`QuestionNumberTag` from the design system, PR #141), Back to chat and a resizable column, a draggable floating chat, one chat per study, the length pushback (`lengthPushback`), "Screen recording", the type changed only from the card, typed review requests run the review (`isReviewRequest`) with the built-in checks' notes in it, and the three prompt edits (chat-quality-review, intake-agent, chat-assistant). The settings bullets were on the research method card, which is hidden, so nothing was changed there.

## 16. Parked and out of scope (Tamy, 2026-11-23, after the Nov 9–20 feedback review)

Not to build until Tamy picks them up again:
- Learning-objective picks move on too soon (she clicked three, then All of the above, and the screen moved on); whether All of the above is needed (Melanie, feedback session 2026-11-20). Parked. Since 2026-12-07 All of the above only ticks them all (a checkbox) and Confirm sends, so the screen no longer moves on by itself.
- Drag and drop and the "+" between questions are hard to find, and "+ Add" can't choose where the question goes (Fiamma's test, 2026-11-17; Zolin agreed they should be more visible). Parked.
- Hotjar session recording (Zolin, touchpoint 2026-11-16). Parked until there is a site ID.
- Resizing, undocking or moving the builder chat (Lev, 2026-11-13; Zolin checking the cost with Amy). Not relevant yet; the New study chat's divider is built.
- Done outside Claude (design work, not code): the lightweight studies list page (Jilleun, 2026-11-20), the options for reaching studies from the project (Taryn), the prototype overview with navigation, and reviewing Zolin's AI-guided setup canvas pages.

## Suggested order
1. Decided and small: items 1, 2, 4, 6 (limits), 10 (done).
2. Decided, larger: item 3 (done), item 7.
3. After Zolin answers: item 5, the introduction field in item 6, item 8, and the open parts of item 7.
4. Item 11 is done (blockers in Design).
5. Recommended guardrails (item 9) last, once Zolin confirms the open questions.
6. Research type by method (item 13): the AI interview column first (it mostly matches what is built); the Self-Paced and Live columns only after Zolin confirms them.
