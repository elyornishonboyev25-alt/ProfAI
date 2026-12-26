type Turn = { role: 'examiner' | 'candidate'; text: string }

/** Printed optional reason prompts are examiner notes, not a spoken refrain. */
export function examinerQuestionDelivery(value: string): string {
  const original = value.trim()
  const delivered = original.replace(/\s*(?:[[(]\s*(?:why(?:\s*(?:\/|or|and)\s*why\s+not)?|why\s+not)\s*\??\s*[\])]|why\s*(?:\/|or|and)\s*why\s+not\s*\??)\s*[.]*\s*$/i, '').trim()
  return delivered || original
}

function canonicalQuestion(value: string) {
  return examinerQuestionDelivery(value).toLowerCase().replace(/\benjoy\b/g, 'like')
    .replace(/\bcould you(?: please)? tell me\b/g, '').replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()
}

export function examinerQuestionWasAsked(reply: string, history: Turn[]): boolean {
  const key = canonicalQuestion(reply)
  return history.some(turn => turn.role === 'examiner' && canonicalQuestion(turn.text) === key)
}

export function appropriateExaminerTurn(reply: string, history: Turn[], directive: string, friendly = false): boolean {
  if (!reply || reply.split(/\s+/).length > 45 || examinerQuestionWasAsked(reply, history)) return false
  if (friendly) return true
  if (/why\s*(?:\/|or|and)\s*why\s+not|\b(?:great|excellent|perfect|good|brilliant) (?:answer|english|response)\b|\byour (?:grammar|pronunciation|english level)\b|\bband(?: score)?\s*\d/i.test(reply)) return false
  if (directive !== 'closing' && (reply.match(/\?/g)?.length !== 1 || /\b(?:and|also)\s+(?:why|how|what|when|where|who)\b/i.test(reply))) return false
  return true
}

const topics = [
  { pattern: /\b(?:work|job|career|colleague|office)\b/i,
    personal: ['What is a typical working day like for you?', 'Which part of your work do you find most satisfying?'],
    discussion: ['How have people’s expectations of work changed?', 'What can employers do to support younger workers?'] },
  { pattern: /\b(?:study|studies|student|school|university|education|learn)\b/i,
    personal: ['Which subject would you like to explore further?', 'How do you usually organise your study time?'],
    discussion: ['What makes a learning environment effective?', 'How might education change over the next few years?'] },
  { pattern: /\b(?:home|house|flat|apartment|hometown|neighbourhood|city)\b/i,
    personal: ['What do you value most about the area where you live?', 'What would you like to improve about your local area?'],
    discussion: ['How can cities make neighbourhoods more welcoming?', 'What should planners consider when designing housing?'] },
  { pattern: /\b(?:travel|holiday|trip|visit|touris|journey)\w*\b/i,
    personal: ['What kind of place would you like to visit next?', 'How do you usually prepare for a trip?'],
    discussion: ['How can tourism affect local communities?', 'What can make tourism more sustainable?'] },
  { pattern: /\b(?:book|read|sport|football|music|hobby|hobbies|free time)\w*\b/i,
    personal: ['How did you first become interested in that?', 'How do you make time for your interests?'],
    discussion: ['What influences the activities people choose in their free time?', 'How can communities help people develop new interests?'] },
  { pattern: /\b(?:technology|computer|phone|internet|online|digital)\b/i,
    personal: ['What do you use technology for most often?', 'What would you find difficult to do without it?'],
    discussion: ['How has technology changed the way people communicate?', 'What should people consider before relying on a new technology?'] },
  { pattern: /\b(?:friend|family|relative|parent|children|child)\w*\b/i,
    personal: ['What do you enjoy doing with the people close to you?', 'How do you usually keep in touch with people?'],
    discussion: ['How do relationships influence people’s decisions?', 'What helps different generations understand each other?'] },
]

/** A relevant, non-repeating local question if the provider is unavailable. */
export function examinerFallbackQuestion(part: 0 | 1 | 2 | 3, history: Turn[]): string {
  const recent = history.slice(-2).map(turn => turn.text).join(' ')
  const topic = topics.find(entry => entry.pattern.test(recent))
  const questions = part === 3 ? [
    ...(topic?.discussion ?? []),
    'What might be the long-term consequences of that?',
    'How could this affect different groups of people?',
    'What factors might influence this in the future?',
    'What practical steps could address this issue?',
    'Could you give a specific example of what you mean?',
  ] : [
    ...(topic?.personal ?? []),
    'Could you tell me a little more about that?',
    'Can you give an example from your own experience?',
    'What do you find most enjoyable about it?',
    'Is there anything you would like to change about that?',
    'How has that changed for you over time?',
    'What would you like to do differently in the future?',
  ]
  return questions.find(question => !examinerQuestionWasAsked(question, history)) ?? ''
}
