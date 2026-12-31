export const skills = ['Listening', 'Reading', 'Writing', 'Speaking', 'Math', 'Reading & Writing']
export const bands = [
  [4, 4, 4, 4],
  [5, 4.5, 4, 4.5],
  [5.5, 5, 4.5, 5],
  [6, 5.5, 5, 5.5],
  [6.5, 6, 5.5, 6],
  [7, 6.5, 6, 6.5],
  [7.5, 7, 6.5, 7],
  [8, 7.5, 6.5, 7],
  [8.5, 8, 7.5, 8],
  [9, 8.5, 8, 8.5],
  [9, 9, 9, 9],
]
export const tracks = [
  ['Learn the format', 'Learn question types and find key words in the text.'],
  ['Find the main idea', 'Summarise the main point of each recording and passage in one sentence.'],
  ['Build reliable answers', 'Find evidence for every answer and check your spelling.'],
  ['Break recurring patterns', 'Review distractors and expand short answers with examples.'],
  ['Secure the basics', 'Check plurals and numbers in Listening. Give each paragraph a single focus.'],
  ['Balance pace and accuracy', 'Spot paraphrases and come back to difficult questions on a second pass.'],
  [
    'Strengthen your weakest skill',
    'Isolate the question type costing the most marks and practise it again.',
  ],
  [
    'Build consistency',
    'Verify each Reading answer against the text. Support your Speaking answers with examples.',
  ],
  [
    'Catch subtle differences',
    'Spot misleading phrases. Check how the evidence in your essay supports its conclusion.',
  ],
  ['Refine complex answers', 'Check inferences and use natural collocations to express precise meanings.'],
  ['Check every detail', 'Review even correct guesses under exam conditions and polish every response.'],
]
const noon = () => {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  return today
}
export function dateAt(n) {
  const start = noon()
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + n, 12)
}
export const offset = (d) => Math.round((d - noon()) / 86400000)
export const pad = (v) => String(v).padStart(2, '0')
export const example = {
  exam: 0,
  band: 7.5,
  score: 1450,
  parts: bands[7],
  math: 750,
  history: [0, 0],
  previous: [6, 1150],
  focus: [[], []],
  dates: [null, null],
  stage: 0,
}
export const stages = [
  'Passage 1',
  'Passage 1 · 20 min',
  'Passage 2',
  'Passage 1 + 2 · 45 min',
  'Passage 3',
  'Full Reading · 60 min',
]
