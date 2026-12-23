import { addInferredProfile, audienceTextFor, selectionOf } from '../projectAudiences'

// The samples talk to meal kit subscribers in the US and in Canada: those audiences are offered in the selection like any the AI infers (there are no project settings yet).
const SAMPLE_US = addInferredProfile('Adults in the United States who have subscribed to a meal kit service for at least three months.')
const SAMPLE_CA = addInferredProfile('Adults in Canada who have subscribed to a meal kit service for at least three months.')
const SAMPLE_BOTH = selectionOf([SAMPLE_US.id, SAMPLE_CA.id])
import { creationSummary, FIRST_CHECK } from '../creationSummary'
import { openingText } from '../intake/opening'
import { importRecap } from '../importRecap'
import { planReadyText } from '../intake/modeAsk'
import { DEFAULT_OPTIONS } from '../options'
import { templateLeadIn } from '../ai/videoLeadIn'
import { DEFAULT_FOLLOW_UPS, isUploadKind, objectivesOf, type Activity, type BriefField, type CreationMessage, type Question } from '../types'

let counter = 0
export const newId = () => `q-${Date.now().toString(36)}-${counter++}`

export const blankQuestion = (kind: Question['kind'] = 'open-end'): Question => ({
  id: newId(),
  kind,
  text: '',
  label: '',
  options: kind === 'open-end' || kind === 'rating' || kind === 'screen-recording' || isUploadKind(kind) ? [] : ['', ''],
  rating: { max: 5, lowLabel: 'Not likely', highLabel: 'Very likely' },
  minutes: 2,
  followUps: kind === 'open-end' ? DEFAULT_FOLLOW_UPS : 0,
  aiContext: '',
})

const q = (p: Partial<Question> & Pick<Question, 'id' | 'kind' | 'text'>): Question => ({
  ...blankQuestion(p.kind),
  ...p,
})

/** The sample with its learning objectives written and each question linked to the one it serves (`links[i]` is the 1-based objective of question i, or null). */
const withObjectives = (a: Activity, objectives: string[], links: (number | null)[]): Activity => {
  const learningObjectives = objectives.map((text, i) => ({ id: `obj-${a.id}-${i + 1}`, text }))
  return { ...a, learningObjectives, questions: a.questions.map((x, i) => (links[i] ? { ...x, objectiveId: learningObjectives[links[i]! - 1].id } : x)) }
}

const aiInterviewBase = (): Activity => ({
  id: 'ai-interview',
  name: 'Decision Drivers',
  projectName: 'Meal kit retention',
  // Not sure: the sample is a study of why subscribers stay, which none of the types describes.
  researchType: 'unknown',
  welcomeMinutes: 2,
  goodbyeMinutes: 1,
  options: { ...DEFAULT_OPTIONS },
  redirectUrl: '',
  collectInterest: false,
  welcomeTitle: 'Welcome',
  welcome:
    'Thank you for joining! An AI moderator will ask you a few questions about why you subscribe to a meal kit service and what keeps you subscribed. It takes up to 10 minutes. You answer out loud, and the moderator may ask follow-up questions. We start with open questions, then get more specific.\n\nBefore you start:\n• Find a quiet, private place where you can talk freely.\n• Don’t take part while driving.\n• Allow your microphone and camera when your browser asks.\n• Use a stable internet connection.\n\nTaking part is voluntary: you can skip any question or stop at any time. There are no right or wrong answers, so share what you really think. The conversation is recorded for this research only, and your answers stay confidential.',
  goodbyeTitle: 'Thank you',
  goodbye:
    'Thank you for taking part! Your answers will help us make our meal kits better.\n\nWe really appreciate your time.',
  goal:
    'Understand why subscribers choose to remain subscribed to your meal kit service rather than switching to a competitor — and which factors (price, recipe variety, ingredient quality, convenience, brand reputation, etc.) most influence that decision.',
  audience: ['United States', 'Canada', 'Adult', '3 month subscription'],
  audienceSelection: SAMPLE_BOTH,
  audienceDescription: audienceTextFor(SAMPLE_BOTH),
  updatedAt: new Date().toISOString(),
  status: 'draft',
  method: 'ai-interview',
  questions: [
    q({
      id: 'q0',
      kind: 'open-end',
      text: 'Tell me about your role in choosing and managing your meal kit subscription.',
      label: 'Subscriber introduction',
      aiContext: 'Understand their background and any personal context around their subscription.',
    }),
    q({
      id: 'q1',
      kind: 'rating',
      text: 'How important is price when choosing a meal kit subscription?',
      label: 'Price importance',
    }),
    q({
      id: 'q2',
      kind: 'select-one',
      text: 'Which factor mattered most when you signed up?',
      label: 'Sign-up driver',
      options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience'],
      stimulus: { name: 'Sign-up offer.svg', size: '2KB', kind: 'image', url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SIGNUP_OFFER_SVG)}`, caption: 'Here is the sign-up page' },
    }),
    q({
      id: 'q3',
      kind: 'select-multiple',
      text: 'Which of the following keep you subscribed to your meal kit today?',
      label: 'Retention drivers',
      options: ['Flexible skipping or pausing', 'Easy cancellation', 'Recipe customization', 'Reliable delivery', 'Brand reputation', 'None of these'],
    }),
    q({
      id: 'q4',
      kind: 'select-one',
      text: 'Which aspect of our service do you enjoy most?',
      label: 'Favourite aspect',
      options: ['Recipes', 'Delivery', 'Packaging', 'Customer support'],
    }),
    q({
      id: 'q5',
      kind: 'open-end',
      text: 'Tell me about a specific order or delivery that stood out to you.',
      label: 'Standout order',
      aiContext: 'Understand what made that order or delivery memorable, good or bad.',
    }),
    q({
      id: 'q6',
      kind: 'open-end',
      text: 'Walk me through a time you thought about cancelling your subscription.',
      label: 'Cancellation moment',
      aiContext: 'Find the trigger and what stopped them from cancelling.',
    }),
    q({
      id: 'q7',
      kind: 'open-end',
      text: 'Has there been a point where you considered switching to a competitor?',
      label: 'Competitor consideration',
      aiContext: 'Learn which competitors they weighed and why.',
    }),
    // Every question type an AI interview has, an image and a video stimulus, and an open end with the back camera (Tamy, 2026-12-18).
    q({
      id: 'q8',
      kind: 'open-end',
      text: 'What is your reaction to this ad for our service?',
      label: 'Ad reaction',
      aiContext: 'Learn what in the ad would make them sign up, and what feels off or untrue.',
      // The caption is the video lead-in template, as for a video added in the app (8 s, so "short").
      stimulus: { name: 'Meal kit ad.webm', size: '187KB', kind: 'video', url: sampleUrl('/samples/meal-kit-ad.webm'), caption: templateLeadIn(8) },
    }),
    q({
      id: 'q9',
      kind: 'screen-recording',
      text: 'Choose your recipes for next week on our website.',
      label: 'Choosing recipes',
      url: 'https://www.example.com/menu',
    }),
    q({
      id: 'q10',
      kind: 'open-end',
      text: 'Show me where you keep your meal kit ingredients when a box arrives.',
      label: 'Storing the box',
      aiContext: 'See how the box fits their kitchen, and what gets wasted or forgotten.',
      cameraFlip: true,
    }),
  ],
})

/** A file served with the app (in `public/`), as a full address, so the Respondent Experience (another site) can load it. */
const sampleUrl = (path: string) => `${typeof location === 'undefined' ? 'https://activity-builder-blush.vercel.app' : location.origin}${path}`

/** Decision Drivers' image stimulus: the sign-up offer, drawn as an SVG so the respondent link carries it whole. */
const SIGNUP_OFFER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600"><rect width="960" height="600" fill="#eef3ec"/><rect x="60" y="60" width="840" height="480" rx="32" fill="#ffffff" stroke="#cfdccb" stroke-width="2"/><text x="480" y="150" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="#24442b" text-anchor="middle">Meal Kit Co.</text><text x="480" y="200" font-family="Helvetica, Arial, sans-serif" font-size="26" fill="#4a5d4d" text-anchor="middle">Choose your plan</text><g font-family="Helvetica, Arial, sans-serif" text-anchor="middle"><rect x="110" y="240" width="220" height="230" rx="20" fill="#f6f9f5" stroke="#cfdccb" stroke-width="2"/><text x="220" y="295" font-size="28" font-weight="700" fill="#24442b">2 people</text><text x="220" y="345" font-size="22" fill="#4a5d4d">3 recipes a week</text><text x="220" y="420" font-size="32" font-weight="700" fill="#2f6b3a">$9.99/serving</text><rect x="370" y="225" width="220" height="260" rx="20" fill="#2f6b3a"/><text x="480" y="265" font-size="18" font-weight="700" fill="#f2b134">MOST POPULAR</text><text x="480" y="310" font-size="28" font-weight="700" fill="#ffffff">4 people</text><text x="480" y="360" font-size="22" fill="#e3eee1">3 recipes a week</text><text x="480" y="435" font-size="32" font-weight="700" fill="#ffffff">$8.49/serving</text><rect x="630" y="240" width="220" height="230" rx="20" fill="#f6f9f5" stroke="#cfdccb" stroke-width="2"/><text x="740" y="295" font-size="28" font-weight="700" fill="#24442b">Family</text><text x="740" y="345" font-size="22" fill="#4a5d4d">5 recipes a week</text><text x="740" y="420" font-size="32" font-weight="700" fill="#2f6b3a">$7.99/serving</text></g><text x="480" y="520" font-family="Helvetica, Arial, sans-serif" font-size="22" fill="#4a5d4d" text-anchor="middle">50% off your first box · Skip or cancel anytime</text></svg>`


/**
 * The New study chat as it goes today (Tamy, 2026-12-01: the sample's history matches the current flow and scope), for the sample that shows it: the researcher clicked New AI
 * Interview, so the method is never asked in the chat; the chat opens with what the AI needs; the researcher says why and brings the question list; the AI says how it read
 * them to fill the plan and asks the last question; the researcher clicks Build study; the AI says what it created. Written from the activity, so the counts are the ones it has.
 */
const autoModeCreationChat = (a: Activity): CreationMessage[] => {
  const asked = a.questions.map((x, i) => [`${i + 1}. ${IMPROVED_Q8.improved === x.text ? IMPROVED_Q8.original : x.text}`, ...(x.kind === 'select-one' || x.kind === 'select-multiple' ? x.options.map((o) => `   - ${o}`) : [])].join('\n'))
  const start = Date.parse(a.updatedAt) - 4 * 60_000
  const at = (i: number) => new Date(start + i * 50_000).toISOString()
  const messages: Omit<CreationMessage, 'id' | 'at'>[] = [
    { role: 'ai', text: openingText() },
    { role: 'user', text: `We want to learn why our meal kit subscribers in the US and Canada stay with us instead of switching to a competitor, and which factors weigh most. Here are my questions:\n\n${asked.join('\n')}` },
    {
      role: 'ai',
      text: `I’ve read your ${a.questions.length} questions. I’ll write for adults in the US and Canada who’ve been subscribed for at least three months, so they can speak to why they stayed. The moderator will dig into what keeps them and what has tempted them to leave, so you can see which factors weigh most.\n\n${planReadyText(objectivesOf(a).length)}`,
    },
    { role: 'user', text: 'Build study' },
    { role: 'ai', text: `${creationSummary(a, 'your message', { wroteBrief: true, fromProject: ['language', 'recordVideo'] })}\n\n${FIRST_CHECK}` },
  ]
  return messages.map((m, i) => ({ ...m, id: `creation-${a.id}-${i}`, at: at(i) }))
}

const aiInterviewActivity = (): Activity => {
  const a = withObjectives(aiInterviewBase(), ['Understand what led subscribers to sign up and what mattered most to them.', 'Identify what keeps them subscribed today.', 'Learn what makes them consider cancelling or switching to a competitor.'], [1, 1, 1, 2, 2, 2, 3, 3, 1, 2, 2])
  // What the AI inferred instead of asking, still tagged Inferred: the goal and audience it wrote, and each question's label, type, follow-ups and Context for AI.
  const inferred = a.questions.map((x) => ({ ...x, inferred: x.aiContext ? (['label', 'kind', 'followUps', 'aiContext'] as const).slice() : (['label', 'kind', 'followUps'] as const).slice() }))
  // Auto mode improved question 8, which opened with a yes/no verb: its Inferred tag opens the researcher's original and why it changed, with a way back.
  const improvements = { 'q:q7:text': IMPROVED_Q8 }
  return { ...a, creationChat: autoModeCreationChat(a), inferred: ['goal', 'objectives', 'background'], improvements,
    // Background context the AI took from the document uploaded when the study was created, with that document listed (and shown as a thumbnail) below it.
    backgroundContext: 'Meal Kit Co. sells weekly boxes in the US and Canada. Most subscribers join through a first-box discount and about one in four cancels within three months. The market brief points to price, recipe variety and delivery reliability as the reasons people stay or leave. Use these as context for follow-up questions and never quote the brief to participants.',
    backgroundFiles: [{ name: 'Meal kit market brief.pdf', type: 'PDF', text: 'Meal kit market brief: subscriber retention drivers in the US and Canada.' }], questions: inferred.map((x) => (x.id === 'q7' ? { ...x, text: IMPROVED_Q8.improved } : x)) }
}

/** The Decision Drivers sample's question 8 as the researcher wrote it, and as Auto improved it. */
export const IMPROVED_Q8 = {
  original: 'Has there been a point where you considered switching to a competitor?',
  improved: 'What, if anything, has made you consider switching to a competitor?',
  reason: 'Opens with What, not a yes/no verb.',
}


const selfPacedBase = (): Activity => ({
  id: 'self-paced',
  researchType: 'unknown',
  name: 'Weeknight Dinner Survey',
  projectName: 'Meal kit retention',
  welcomeMinutes: 2,
  goodbyeMinutes: 1,
  options: { ...DEFAULT_OPTIONS },
  redirectUrl: '',
  collectInterest: false,
  welcomeTitle: 'Welcome',
  welcome: 'Thanks for taking a few minutes to tell us about your weeknight dinners and how meal kits fit in.\n\nYour answers are confidential and only used for this research. Taking part is voluntary: you can skip any question or stop at any time.\n\nBefore you start:\n• Don’t take part while driving.',
  goodbyeTitle: 'Thank you',
  goodbye: 'Thank you for your answers! They help us make our meal kits better.',
  goal: 'Learn how subscribers plan, cook and share weeknight dinners, and where meal kits fit in.',
  audience: ['United States', 'Adult', 'Meal kit subscriber'],
  audienceSelection: SAMPLE_US.id,
  audienceDescription: audienceTextFor(SAMPLE_US.id),
  updatedAt: new Date().toISOString(),
  status: 'draft',
  method: 'self-paced',
  questions: [
    q({ id: 's0', kind: 'open-end', text: 'What does a typical weeknight dinner look like for you?', label: 'Typical dinner' }),
    q({
      id: 's1',
      kind: 'select-multiple',
      text: 'Which of these do you usually do on a weeknight?',
      label: 'Weeknight habits',
      options: ['Cook from scratch', 'Use a meal kit', 'Order takeout', 'Eat leftovers', 'None of these'],
    }),
    q({ id: 's2', kind: 'rating', text: 'How easy is it to get dinner on the table on a weeknight?', label: 'Ease of dinner' }),
    q({ id: 's3', kind: 'upload-photo', text: 'Share a photo of a recent meal you made with a meal kit.', label: 'Meal photo' }),
    q({ id: 's4', kind: 'upload-video', text: 'Show us how you unpack and store your delivery.', label: 'Unboxing video' }),
    q({
      id: 's5',
      kind: 'select-multiple',
      text: 'Which of these matter to you when choosing a meal kit?',
      label: 'Meal kit priorities',
      options: ['Price', 'Recipe variety', 'Ingredient quality', 'Prep time', 'None of these'],
    }),
    q({ id: 's6', kind: 'upload-document', text: 'Upload your weekly meal plan, if you keep one.', label: 'Meal plan' }),
  ],
})

const liveInterviewBase = (): Activity => ({
  id: 'live-interview',
  researchType: 'unknown',
  name: 'Subscriber Interview Guide',
  projectName: 'Meal kit retention',
  welcomeMinutes: 2,
  goodbyeMinutes: 1,
  options: { ...DEFAULT_OPTIONS },
  redirectUrl: '',
  collectInterest: false,
  welcomeTitle: 'Welcome',
  welcome:
    'Thank you for taking the time to join us today.\n\nThe purpose of this session, which takes about 30 minutes, is to understand why people stay with or leave a meal kit.\n\nBefore you start:\n• Find a quiet, private place where you can talk freely.\n• Don’t take part while driving.\n• Allow your microphone and camera when your browser asks.\n• Use a stable internet connection.\n\nWith your permission, we would like to record this session; the recording is confidential and only used for this research. Taking part is voluntary, so you can skip any question or stop at any time. Is that okay with you?',
  goodbyeTitle: 'Thank you',
  goodbye: 'Thank you for your time. We will send your thank-you gift within a week.',
  goal: 'Understand in depth why subscribers stay or cancel, in a moderated conversation.',
  audience: ['United States', 'Canada', 'Adult'],
  audienceSelection: SAMPLE_BOTH,
  audienceDescription: audienceTextFor(SAMPLE_BOTH),
  updatedAt: new Date().toISOString(),
  status: 'draft',
  method: 'live-interview',
  questions: [
    q({ id: 'l0', kind: 'open-end', text: 'Walk me through the last time you used your meal kit.', label: 'Last use', minutes: 8 }),
    q({ id: 'l1', kind: 'open-end', text: 'Tell me about a time you thought about cancelling.', label: 'Cancelling', minutes: 8 }),
    q({ id: 'l2', kind: 'open-end', text: 'Ask them to share their screen and show how they pick recipes.', label: 'Screen share', minutes: 7 }),
  ],
})

const selfPacedActivity = (): Activity => withObjectives(selfPacedBase(), ['Understand how subscribers plan and cook weeknight dinners.', 'Learn where meal kits fit into their week.'], [1, 1, 1, 2, 2, 2, 1])
const liveInterviewActivity = (): Activity => withObjectives(liveInterviewBase(), ['Understand why subscribers stay or cancel.', 'See how they choose their recipes.'], [1, 1, 2])

/** The sample activity for a study type (one activity per method in this prototype). */
export const seedActivityFor = (method: Activity['method']): Activity =>
  method === 'self-paced' ? selfPacedActivity() : method === 'live-interview' ? liveInterviewActivity() : aiInterviewActivity()

/** The AI interview sample, the default activity. */
export const seedActivity = (): Activity => aiInterviewActivity()

export const seedActivities = (): Activity[] => [aiInterviewActivity(), selfPacedActivity(), liveInterviewActivity()]

/**
 * A sample AI interview with something wrong on most cards, so the errors, content mistakes and quality issues
 * (and how they look on the cards and in the Summary) can be seen. Only problems a researcher can still cause in the editor: a choice question
 * can't go below 2 or above 20 options, a rating has a 3 or 5 point scale and only open questions have probes. Not one of the per-method samples.
 */
/** The usability test study's image stimulus: a coffee subscription concept, drawn as an SVG so the respondent link carries it whole. */
const COFFEE_CONCEPT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600"><rect width="960" height="600" fill="#f6efe6"/><rect x="60" y="60" width="840" height="480" rx="32" fill="#ffffff" stroke="#e2d4c3" stroke-width="2"/><circle cx="250" cy="300" r="140" fill="#6b4226"/><circle cx="250" cy="300" r="104" fill="#8a5a3b"/><path d="M215 250c-20 40 20 60 0 100M285 250c-20 40 20 60 0 100" stroke="#f6efe6" stroke-width="10" fill="none" stroke-linecap="round"/><text x="450" y="200" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="#3b2416">Fresh Roast Club</text><text x="450" y="260" font-family="Helvetica, Arial, sans-serif" font-size="26" fill="#5c4636">Beans roasted to order and delivered</text><text x="450" y="296" font-family="Helvetica, Arial, sans-serif" font-size="26" fill="#5c4636">within 3 days of roasting.</text><text x="450" y="360" font-family="Helvetica, Arial, sans-serif" font-size="24" fill="#3b2416">• Pick your roast and grind</text><text x="450" y="396" font-family="Helvetica, Arial, sans-serif" font-size="24" fill="#3b2416">• Skip or pause any month</text><rect x="450" y="430" width="300" height="64" rx="32" fill="#6b4226"/><text x="600" y="472" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" fill="#ffffff" text-anchor="middle">$18 a bag</text></svg>`

const USABILITY_US = addInferredProfile('Adults in the United States who drink coffee at home at least three times a week.')

/**
 * The study for the usability tests (Zolin and Tamy, 2026-12-18), a standard AI interview, kept to three questions (Tamy, 2026-12-23): an open end, a select
 * multiple with an image stimulus (four choices, "None of the above" among them) and a select one with a video stimulus (three choices). Up to two follow-ups on the
 * open end and none on the others (Tamy, 2026-12-23). Video is recorded, as in every study.
 */
export const usabilitySeedActivity = (): Activity => {
  const selection = selectionOf([USABILITY_US.id])
  const base: Activity = {
    ...aiInterviewBase(),
    id: 'ai-interview-coffee',
    name: 'Home Coffee Habits',
    projectName: 'Meal kit retention',
    researchType: 'unknown',
    welcomeMinutes: 2,
    goodbyeMinutes: 1,
    options: { ...DEFAULT_OPTIONS, recordVideo: true },
    welcomeTitle: 'Welcome',
    welcome:
      'Thank you for joining! An AI moderator will ask you a few questions about how you make and buy coffee at home, and show you an idea and a short video for a new coffee subscription. It takes about 5 minutes. You answer out loud.\n\nBefore you start:\n• Find a quiet, private place where you can talk freely.\n• Don’t take part while driving.\n• Allow your microphone and camera when your browser asks.\n• Use a stable internet connection.\n\nTaking part is voluntary: you can skip any question or stop at any time. There are no right or wrong answers, so share what you really think. The conversation is recorded for this research only, and your answers stay confidential.',
    goodbyeTitle: 'Thank you',
    goodbye: 'Thank you for taking part! Your answers will help shape a new coffee subscription.\n\nWe really appreciate your time.',
    goal: 'Understand how people make and buy coffee at home, and how they react to a coffee subscription that delivers freshly roasted beans.',
    audience: ['United States', 'Adult', 'Drinks coffee at home'],
    audienceSelection: selection,
    audienceDescription: audienceTextFor(selection),
    questions: [
      q({ id: 'c0', kind: 'open-end', text: 'Tell me about how coffee fits into a typical weekday for you.', label: 'Weekday routine', followUps: 3, aiContext: 'Understand when, where and how they drink coffee on a normal weekday.' }),
      q({
        id: 'c6',
        kind: 'select-multiple',
        text: 'Which of these appeal to you about this coffee subscription?',
        label: 'Concept appeal',
        followUps: 0,
        options: ['Freshly roasted beans', 'Choosing your roast and grind', 'Skipping or pausing any month', 'None of the above'],
        stimulus: { name: 'Fresh Roast Club concept.svg', size: '2KB', kind: 'image', url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(COFFEE_CONCEPT_SVG)}`, caption: 'Look at this idea for a coffee subscription' },
      }),
      q({
        id: 'c7',
        kind: 'select-one',
        text: 'Which of these best describes how you feel about trying Fresh Roast Club?',
        label: 'Interest in trying',
        followUps: 0,
        options: ['I would try it', 'I might try it', 'I would not try it'],
        stimulus: { name: 'Fresh Roast Club ad.mp4', size: '728KB', kind: 'video', url: sampleUrl('/samples/fresh-roast-club-ad.mp4'), caption: templateLeadIn(8) },
      }),
    ],
  }
  return withObjectives(base, ['Understand how people make and drink coffee at home.', 'Learn what appeals to them in a coffee subscription.', 'See how willing they are to try a fresh-roast coffee subscription.'], [1, 2, 3])
}

/**
 * Home Coffee Habits saved while its open end had two follow-ups (4 minutes, too short to publish) gets the third (Tamy, 2026-12-23). The welcome's
 * minutes mark that copy, so it happens once and a number the researcher picks later stays.
 */
export function withThirdFollowUp(a: Activity): Activity {
  if (a.id !== 'ai-interview-coffee' || !a.welcome?.includes('It takes about 4 minutes.')) return a
  return {
    ...a,
    welcome: a.welcome.replace('It takes about 4 minutes.', 'It takes about 5 minutes.'),
    questions: a.questions.map((x) => (x.id === 'c0' && x.followUps === 2 ? { ...x, followUps: 3 } : x)),
  }
}

/** The file the Subscriber Study sample was imported from (Tamy, 2026-12-01: it was made with "Upload discussion guide"). */
export const SUBSCRIBER_GUIDE = 'Subscriber study discussion guide.docx'

/** What the Subscriber Study's file did not have and a study must: the AI wrote them on import, and they are tagged Inferred (Tamy, 2026-12-01). */
export const SUBSCRIBER_INFERRED: BriefField[] = ['goal', 'audience', 'objectives']

/**
 * The Subscriber Study made with "Upload discussion guide" (Tamy, 2026-12-01): its chat opens with the recap a real import writes, and nothing before it, as an import has no
 * conversation. The file had only the questions: the AI wrote the research goal, audience profile and learning objectives a study needs, and the welcome and goodbye, as a real import
 * does, and the background context, so they carry the Inferred tag (Tamy, 2026-12-01). The welcome and goodbye keep the sample's deliberate errors, for the checks to show.
 */
export const issuesSeedActivity = (): Activity => {
  const base = issuesSeedBase()
  const a: Activity = { ...base, importedFrom: SUBSCRIBER_GUIDE, inferred: [...SUBSCRIBER_INFERRED, 'welcome', 'goodbye', 'background'] }
  return { ...a, creationChat: [{ id: `creation-${a.id}-0`, role: 'ai', text: importRecap(a, SUBSCRIBER_INFERRED, [], SUBSCRIBER_GUIDE), at: new Date(Date.parse(a.updatedAt) - 60_000).toISOString() }] }
}

const issuesSeedBase = (): Activity => ({
  ...aiInterviewActivity(),
  creationChat: undefined,
  inferred: undefined,
  learningObjectives: [
    { id: 'obj-issues-1', text: 'Understand why subscribers stay with the meal kit service instead of switching.' },
    { id: 'obj-issues-2', text: 'Identify which factors matter most to that decision.' },
    { id: 'obj-issues-3', text: 'Learn how delivery shapes their satisfaction.' },
  ],
  id: 'ai-interview-issues',
  name: 'Subscriber Study',
  goal: 'Understand why subscribers stay with the meal kit service instead of switching to a competitor, and which factors (price, recipe variety, ingredient quality, convenience) matter most to that decision.',
  welcomeTitle: 'WELCOME TO OUR STUDY!!',
  welcome: 'Thanks for joining the [brand] study. We will ask you about your experience with {product}.',
  goodbyeTitle: 'Thank you',
  goodbye: 'Thanks  for  taking  part. Your feedback will help us. TBD',
  questions: [
    q({ id: 'i0', kind: 'open-end', text: '', label: 'Empty', followUps: 3, aiContext: '' }),
    q({ id: 'i1', kind: 'select-one', text: 'Which meal kit do you prefer?', label: 'Valid single select', options: ['Ours', 'A competitor'] }),
    q({ id: 'i2', objectiveId: 'obj-issues-2', kind: 'select-one', text: 'What is the main reason you subscribed?', label: 'Valid single select', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience'] }),
    q({ id: 'i3', objectiveId: 'obj-issues-2', kind: 'select-multiple', text: 'Which of these matter most to you?', label: 'Option problems', options: ['Price', 'price ', '', 'Other, please specify'] }),
    q({ id: 'i4', kind: 'rating', text: 'How important is price?', label: 'Valid rating', rating: { max: 5, lowLabel: 'Not important', highLabel: 'Very important' } }),
    q({ id: 'i5', kind: 'select-one', text: 'How old are you?', label: 'Overlapping ranges', options: ['18 to 25', '25-34', '35-44'] }),
    q({ id: 'i6', kind: 'open-end', text: 'If you answered yes to the last question, tell us why.', label: 'Skip logic', followUps: 3, aiContext: 'Understand why.' }),
    q({
      id: 'i7',
      kind: 'open-end',
      text: 'Do you ever think about cancelling? You mentioned it earlier.',
      label: 'Yes/no and earlier answer',
      followUps: 3,
      aiContext: 'Ask them why they would cancel, then ask what would change their mind, then ask about the competitors they compared.',
      contextNote: 'Name what to listen for instead of the questions to ask: a list of follow-ups reads as a script, so the moderator can’t adapt to the answer.',
      contextSuggestion: 'Listen for what makes them consider cancelling and what would change their mind; if the answer is vague or lacks either, probe for it.',
      qualityNote: 'Ask one thing at a time: whether they think about cancelling, and what they said before.',
      qualitySuggestion: 'Tell me about a time you thought about cancelling.',
    }),
    q({ id: 'i8', kind: 'open-end', text: 'Now let’s move on to talk about delivery from [brand].', label: 'Transition and placeholder', followUps: 3, aiContext: 'Understand delivery experience.' }),
    q({ id: 'i9', kind: 'open-end', text: 'WHAT DO YOU THINK OF PRICING??  and  DELIVERY', label: 'Formatting', followUps: 3, aiContext: '' }),
    q({ id: 'i10', kind: 'open-end', text: 'Why did you subscribe', label: 'No question mark', followUps: 3, aiContext: 'Understand the trigger.' }),
    q({ id: 'i11', kind: 'open-end', text: 'Tell me about the reasons you first subscribed to this meal kit service.', label: 'Near duplicate A', followUps: 3, aiContext: 'Understand the trigger.' }),
    q({ id: 'i12', kind: 'open-end', text: 'Tell me about the reasons you first subscribed to this meal kit service please.', label: 'Near duplicate B', followUps: 3, aiContext: 'Understand the trigger.' }),
    q({
      id: 'i13',
      kind: 'open-end',
      text: 'Thinking about everything you have ever received from us, including the boxes, the recipe cards, the packaging, the delivery windows, the app, the emails and the support team, walk me through what you remember about each of them and how it made you feel.',
      label: 'Too long',
      followUps: 3,
      aiContext: 'Understand the overall experience.',
    }),
    q({
      id: 'i16',
      kind: 'open-end',
      text: 'What is your favourite football team, and why do you support them?',
      label: 'Out of scope',
      followUps: 2,
      aiContext: 'Understand their sporting loyalties.',
      scopeNote: 'None of the learning objectives is about football, so it is outside a study on why subscribers stay with a meal kit service.',
    }),
    q({ id: 'i14', kind: 'open-end', text: 'Which of the following best describes your primary role?', label: 'Type mismatch', followUps: 2, aiContext: 'Understand their background.' }),
    q({ id: 'i15', kind: 'select-multiple', text: 'Which of the following matter most to you when choosing a meal kit?', label: 'Same options as an earlier question', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience', 'Brand reputation'] }),
    q({ id: 'i20', objectiveId: 'obj-issues-1', kind: 'open-end', text: 'Describe a recent week when the box made your evenings easier or harder.', label: 'Valid open-ended', followUps: 3, aiContext: 'Understand how the service fits into the weekly routine.' }),
    q({ id: 'i21', objectiveId: 'obj-issues-1', kind: 'open-end', text: 'Tell me about the last time you considered cancelling and what stopped you.', label: 'Valid open-ended', followUps: 3, aiContext: 'Understand the barriers to leaving.' }),
    q({ id: 'i22', kind: 'open-end', text: 'What would make you recommend the service to a friend or colleague?', label: 'Valid open-ended', followUps: 3, aiContext: 'Understand what drives advocacy.' }),
    q({ id: 'i23', kind: 'open-end', text: 'Walk me through how you decide which recipes to pick each week.', label: 'Valid open-ended', followUps: 3, aiContext: 'Understand how recipes are chosen.' }),
  ],
})
