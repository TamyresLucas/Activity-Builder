
/**
 * What the New study chat knows about the project's other studies (Tamy, 2026-11-06): when the researcher has not said what to study, the assistant offers topics from them as quick choices and
 * says where they come from ("Based on your other studies in <project>:"). The studies' names and research goals are the only things shared; nothing else of them is sent.
 */
interface Study {
  id: string
  name: string
  goal: string
  projectName: string
}

export const MAX_PROJECT_STUDIES = 6
const GOAL_CHARS = 160

const short = (text: string) => {
  const t = text.trim().replace(/\s+/g, ' ')
  return t.length <= GOAL_CHARS ? t : `${t.slice(0, GOAL_CHARS).replace(/\s+\S*$/, '')}…`
}

/** The other studies of the same project that say what they are about (a name and a goal), most recent first. */
export function otherStudies(activities: Study[], current: { id: string; projectName: string }): { name: string; goal: string }[] {
  return activities
    .filter((a) => a.id !== current.id && a.projectName === current.projectName && a.name.trim() && a.goal.trim())
    .slice(0, MAX_PROJECT_STUDIES)
    .map((a) => ({ name: a.name.trim(), goal: short(a.goal) }))
}

/** The note handed to the assistant, or '' when there is nothing to base choices on or the plan already has a goal. */
export function studiesNote(project: string, studies: { name: string; goal: string }[], planHasGoal: boolean): string {
  if (!studies.length || planHasGoal) return ''
  return [
    `The researcher has other studies in the project "${project}":`,
    ...studies.map((s) => `- ${s.name}: ${s.goal}`),
    `If the researcher has not said what to study (for example they only ask for help figuring it out) and you ask for the topic or focus, ask the plain question "Which is the focus of your research?" with ask_researcher and offer up to 4 choices inferred from these studies (short topics taken from the studies above, never invented). Say where the choices come from in your reply, which leads into the question, in two short sentences, for example "Expanding on your previous studies in ${project}. Here are a few possible directions." Never put that in the question itself. Otherwise do not mention these studies unless they ask.`,
  ].join('\n')
}
