import type { Activity, Question } from '../types'

let counter = 0
export const newId = () => `q-${Date.now().toString(36)}-${counter++}`

export const blankQuestion = (kind: Question['kind'] = 'open-end'): Question => ({
  id: newId(),
  kind,
  text: '',
  label: '',
  options: kind === 'open-end' || kind === 'rating' || kind === 'screen-recording' ? [] : ['Option 1', 'Option 2'],
  rating: { max: 5, lowLabel: 'Not likely', highLabel: 'Very likely' },
  followUps: kind === 'open-end' || kind === 'screen-recording' ? 3 : 1,
  aiContext: '',
})

const q = (p: Partial<Question> & Pick<Question, 'id' | 'kind' | 'text'>): Question => ({
  ...blankQuestion(p.kind),
  ...p,
})

export const seedActivity = (): Activity => ({
  id: 'activity-1',
  name: 'Decision Drivers',
  projectName: 'Meal kit retention',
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
      kind: 'ranking',
      text: 'Rank the following in order of importance to you when choosing a meal kit.',
      label: 'Importance ranking',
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
    }),
    q({
      id: 'q6',
      kind: 'open-end',
      text: 'Walk me through a time you thought about cancelling your subscription.',
      label: 'Cancellation moment',
    }),
    q({
      id: 'q7',
      kind: 'open-end',
      text: 'Has there been a point where you considered switching to a competitor?',
      label: 'Competitor consideration',
    }),
  ],
})

/** Rough completion estimate in minutes: open ends and follow-ups take longest. */
export const estimateMinutes = (questions: Question[]): number =>
  Math.max(
    1,
    Math.round(
      questions.reduce(
        (sum, item) =>
          sum + (item.kind === 'open-end' || item.kind === 'screen-recording' ? 2 : 0.5) + item.followUps * 1.25,
        0,
      ),
    ),
  )
