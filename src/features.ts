/**
 * Parts of the prototype that are switched off for now, kept in the code so they can come back (Tamy and Zolin, 2026-11-13: scope the prototype down so the next round of feedback is about the core flow).
 * - `researchMethod`: the research method is not asked, shown or set; every study is Custom (`'unknown'`, a general open-ended interview).
 * - `qualityCheck`: no Optimize tab, no Run quality check and no quality score. A review can still be asked for in the chat.
 * - `objectivesPicker`: questions have no objective dropdown; the AI links each question itself.
 * - `askObjectives` (on): the learning objectives the AI writes, when the researcher's own words did not state them, are offered as the last clarifying question, "What do you want to learn
 *   with this study?", to pick one or several (Tamy, 2026-11-13; off earlier the same day, when the chat wrote them and said what they were for).
 * - `builderInferredTags`: the Inferred tags show only in the Study Plan. In the builder the AI changes nothing without the researcher asking, and Build study confirmed what the plan held, so the
 *   builder has none (Tamy, 2026-11-16).
 * - `otherLanguages`: studies are written in English only (Tamy, 2026-11-17): no Spanish, no "Translate from" or "Autotranslate to" settings, and every AI reply is in English (the
 *   server adds the rule to every prompt). A researcher who writes in another language is told once that studies are in English for now.
 * - `objectiveChecks`: the Summary's learning objectives show plain bullets, no green check for an objective a question covers (Tamy, 2026-12-02, after Kirsten's walkthrough: the checks came and
 *   went and read as a verdict). The coverage logic stays for when they come back.
 * - `chatUndo`: the builder chat can't take back a change (Zolin, 2026-11-17: undo needs saved versions of the study, which the first release won't have). Asked to undo, it says so and offers
 *   to make the change back by hand; the chat no longer says "You can undo it", its messages have no Restore this version, and the New study chat has no Ask again (Tamy, 2026-11-17).
 * - `outlineSearch`: the Outline has no search bar (Tamy, 2026-12-04: "hide search bar"); the filter stays for when it comes back.
 * - `studyPlanPanel` (branch first-release; Tamy, 2026-12-15): no Study Plan beside the New study chat. Each part of the plan shows as a read-only card in the reply that writes it
 *   (`replyPlanCards`), and Build study, with Improve my questions on its right where the panel's switch showed, sits above the chat box.
 * - `reviewStepper` (branch first-release; Tamy, 2026-12-15): no step-by-step review UI in the builder chat. Review study answers with a numbered list of recommendations, and the
 *   researcher replies in the chat to apply all, some or none (`src/reviewInChat.ts`).
 */
export const FEATURES: { researchMethod: boolean; qualityCheck: boolean; objectivesPicker: boolean; askObjectives: boolean; builderInferredTags: boolean; chatUndo: boolean; otherLanguages: boolean; objectiveChecks: boolean; outlineSearch: boolean; studyPlanPanel: boolean; reviewStepper: boolean } = {
  researchMethod: false,
  qualityCheck: false,
  objectivesPicker: false,
  askObjectives: true,
  builderInferredTags: false,
  chatUndo: false,
  otherLanguages: false,
  objectiveChecks: false,
  outlineSearch: false,
  studyPlanPanel: false,
  reviewStepper: false,
}

/** For tests of the switched-off parts: turns every one back on (call in `beforeAll`), and `restoreFeatures` puts the prototype's values back. */
const SHIPPED = { ...FEATURES }
export const enableAllFeatures = () => Object.assign(FEATURES, { researchMethod: true, qualityCheck: true, objectivesPicker: true, askObjectives: true, builderInferredTags: true, chatUndo: true, otherLanguages: true, objectiveChecks: true, outlineSearch: true, studyPlanPanel: true, reviewStepper: true })
export const restoreFeatures = () => Object.assign(FEATURES, SHIPPED)
