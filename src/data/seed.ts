import { DEFAULT_OPTIONS } from '../options'
import { isUploadKind, type Activity, type Question } from '../types'

let counter = 0
export const newId = () => `q-${Date.now().toString(36)}-${counter++}`

export const blankQuestion = (kind: Question['kind'] = 'open-end'): Question => ({
  id: newId(),
  kind,
  text: '',
  label: '',
  options: kind === 'open-end' || kind === 'rating' || kind === 'screen-recording' || isUploadKind(kind) ? [] : ['Option 1', 'Option 2'],
  rating: { max: 5, lowLabel: 'Not likely', highLabel: 'Very likely' },
  minutes: 2,
  followUps: kind === 'open-end' || kind === 'screen-recording' ? 3 : 0,
  aiContext: '',
})

const q = (p: Partial<Question> & Pick<Question, 'id' | 'kind' | 'text'>): Question => ({
  ...blankQuestion(p.kind),
  ...p,
})

const aiInterviewActivity = (): Activity => ({
  id: 'ai-interview',
  name: 'Decision Drivers',
  projectName: 'Meal kit retention',
  welcomeMinutes: 2,
  goodbyeMinutes: 1,
  options: { ...DEFAULT_OPTIONS },
  redirectUrl: '',
  collectInterest: false,
  welcomeTitle: 'Welcome',
  welcome:
    'Thank you for joining this research activity! We will ask you questions about your experience using a budgeting or banking app.\n\nWe’re excited to hear your thoughts—have fun!',
  goodbyeTitle: 'Thank you',
  goodbye:
    'Thank you for taking part! Your answers will help us make our meal kits better.\n\nWe really appreciate your time.',
  goal:
    'Understand why subscribers choose to remain subscribed to your meal kit service rather than switching to a competitor — and which factors (price, recipe variety, ingredient quality, convenience, brand reputation, etc.) most influence that decision.',
  audience: ['United States', 'Canada', 'Adult', '3 month subscription'],
  audienceDescription:
    'Adults in the United States and Canada who have subscribed to a meal kit service for at least three months.',
  updatedAt: new Date().toISOString(),
  status: 'draft',
  method: 'ai-interview',
  questions: [
    q({
      id: 'q0',
      kind: 'open-end',
      text: 'Which of the following best describes your primary role?',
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
    }),
    q({
      id: 'q3',
      kind: 'select-multiple',
      text: 'Which of the following matter most to you when choosing a meal kit?',
      label: 'Importance',
      options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience', 'Brand reputation'],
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
  ],
})


const selfPacedActivity = (): Activity => ({
  id: 'self-paced',
  name: 'Weeknight Dinner Survey',
  projectName: 'Meal kit retention',
  welcomeMinutes: 2,
  goodbyeMinutes: 1,
  options: { ...DEFAULT_OPTIONS },
  redirectUrl: '',
  collectInterest: false,
  welcomeTitle: 'Welcome',
  welcome: 'Thanks for taking a few minutes to tell us about your weeknight dinners.\n\nThere are no right or wrong answers.',
  goodbyeTitle: 'Thank you',
  goodbye: 'Thank you for your answers! They help us make our meal kits better.',
  goal: 'Learn how subscribers plan, cook and share weeknight dinners, and where meal kits fit in.',
  audience: ['United States', 'Adult', 'Meal kit subscriber'],
  audienceDescription: 'Adults in the United States who currently subscribe to a meal kit service.',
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
      options: ['Cook from scratch', 'Use a meal kit', 'Order takeout', 'Eat leftovers'],
    }),
    q({ id: 's2', kind: 'rating', text: 'How easy is it to get dinner on the table on a weeknight?', label: 'Ease of dinner' }),
    q({ id: 's3', kind: 'upload-photo', text: 'Share a photo of a recent meal you made with a meal kit.', label: 'Meal photo' }),
    q({ id: 's4', kind: 'upload-video', text: 'Show us how you unpack and store your delivery.', label: 'Unboxing video' }),
    q({
      id: 's5',
      kind: 'ranking',
      text: 'Rank these by how much they matter to you when choosing a meal kit.',
      label: 'Meal kit priorities',
      options: ['Price', 'Recipe variety', 'Ingredient quality', 'Prep time'],
    }),
    q({ id: 's6', kind: 'upload-document', text: 'Upload your weekly meal plan, if you keep one.', label: 'Meal plan' }),
  ],
})

const liveInterviewActivity = (): Activity => ({
  id: 'live-interview',
  name: 'Subscriber Interview Guide',
  projectName: 'Meal kit retention',
  welcomeMinutes: 2,
  goodbyeMinutes: 1,
  options: { ...DEFAULT_OPTIONS },
  redirectUrl: '',
  collectInterest: false,
  welcomeTitle: 'Welcome',
  welcome:
    'Thank you for taking the time to join us today.\n\nThe purpose of this session is to understand why people stay with or leave a meal kit.\n\nWith your permission, we would like to record this session. Is that okay with you?',
  goodbyeTitle: 'Thank you',
  goodbye: 'Thank you for your time. We will send your thank-you gift within a week.',
  goal: 'Understand in depth why subscribers stay or cancel, in a moderated conversation.',
  audience: ['United States', 'Canada', 'Adult'],
  audienceDescription: 'Adults in the United States and Canada who subscribed to a meal kit service in the last year.',
  updatedAt: new Date().toISOString(),
  status: 'draft',
  method: 'live-interview',
  questions: [
    q({ id: 'l0', kind: 'open-end', text: 'Walk me through the last time you used your meal kit.', label: 'Last use', minutes: 8 }),
    q({ id: 'l1', kind: 'open-end', text: 'Tell me about a time you thought about cancelling.', label: 'Cancelling', minutes: 8 }),
    q({ id: 'l2', kind: 'open-end', text: 'Ask them to share their screen and show how they pick recipes.', label: 'Screen share', minutes: 7 }),
  ],
})

/** The sample activity for a research method (one activity per method in this prototype). */
export const seedActivityFor = (method: Activity['method']): Activity =>
  method === 'self-paced' ? selfPacedActivity() : method === 'live-interview' ? liveInterviewActivity() : aiInterviewActivity()

/** The AI interview sample, the default activity. */
export const seedActivity = (): Activity => aiInterviewActivity()

export const seedActivities = (): Activity[] => [aiInterviewActivity(), selfPacedActivity(), liveInterviewActivity()]
