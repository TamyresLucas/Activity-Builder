/**
 * Parts of the prototype that are switched off for now, kept in the code so they can come back (Tamy and Zolin, 2026-11-13: scope the prototype down so the next round of feedback is about the core flow).
 * - `researchMethod`: the research method is not asked, shown or set; every study is Custom (`'unknown'`, a general open-ended interview).
 * - `qualityCheck`: no Optimize tab, no Run quality check and no quality score. A review can still be asked for in the chat.
 * - `objectivesPicker`: the learning objectives the AI writes are not offered as checkboxes to pick, and questions have no objective dropdown. The chat asks what the researcher wants to learn
 *   (the goal), writes the objectives from it into the plan (tagged Inferred) and says what they are for; the researcher corrects them by typing. The AI links each question itself.
 */
export const FEATURES: { researchMethod: boolean; qualityCheck: boolean; objectivesPicker: boolean } = {
  researchMethod: false,
  qualityCheck: false,
  objectivesPicker: false,
}

/** For tests of the switched-off parts: turns every one back on (call in `beforeAll`), and `restoreFeatures` puts the prototype's values back. */
const SHIPPED = { ...FEATURES }
export const enableAllFeatures = () => Object.assign(FEATURES, { researchMethod: true, qualityCheck: true, objectivesPicker: true })
export const restoreFeatures = () => Object.assign(FEATURES, SHIPPED)
