import media from '../data/educationalMedia.json' with { type: 'json' }
import articles from '../data/plannerArticles.json' with { type: 'json' }

export type Goals = {
  exam: number
  band: number
  score: number
  math: number
  parts: number[]
  history: number[]
  previous: number[]
  focus: number[][]
  dates: number[]
  stage: number
  stageDays?: number
  satWeak?: string
}
export type StudyTask = {
  k: string
  title: string
  desc: string
  m: number
  url: string
  resource: string
  requires?: string
  parts?: number[]
  minutes?: number
  seconds?: number
}
import prompts from '../data/conversationPrompts.json' with { type: 'json' }
export const questions: Record<string, string[]> = prompts
// Preserve the initial lessons and interleave the archive with new episodes.
// A fixed permutation keeps daily links stable across tabs and preview dates.
function rotate<T>(items: T[]): T[] {
  const result = items.slice()
  let seed = 20261231
  for (let i = result.length - 1; i > 3; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = 3 + (seed % (i - 2))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
export const conversations = rotate(media.podcasts.filter((x) => questions[x.youtubeId]))
export const longForm = rotate(media.podcasts.filter((x) => !questions[x.youtubeId] && x.durationSec >= 900 && x.durationSec <= 2400))
const listeningIds = Array.from({ length: 30 }, (_, i) => i + 1).filter((i) => i !== 17 && i !== 19)
export function schedule(g: Goals, day: number, serial = day) {
  const tasks: StudyTask[] = []
  const left = g.dates.map((n) => n - day)
  const ielts = g.exam !== 1 && left[0] > 0,
    sat = g.exam !== 0 && left[1] > 0
  const satFirst = sat && (!ielts || left[1] < left[0] || (left[1] === left[0] && serial % 2 === 1))
  const pick = <T>(xs: T[]) => xs[serial % xs.length]
  function satBlock() {
    const focus = g.focus[1]
    const mathPriority = g.satWeak
      ? g.satWeak === 'math'
      : focus.includes(0) !== focus.includes(1)
        ? focus.includes(0)
        : g.math >= g.score - g.math
    // Run the two SAT sections of the same paper on consecutive days in a dual plan.
    const split = ielts && serial % 7 >= 5
    const math = split ? serial % 7 === 6 : (serial % 3 === 1) !== mathPriority
    const mock = 1 + ((serial - (split && math ? 1 : 0)) % 40)
    const full =
      !ielts &&
      ((serial === 0 && !g.history[1]) ||
        serial % (left[1] <= 30 || g.score >= 1500 ? 4 : 7) === 3 ||
        left[1] === 2)
    const section = math ? 'math' : 'reading-writing'
    const target = math ? g.math : g.score - g.math
    const resource = full ? 'mock:sat:' + mock : 'test:sat:' + mock + ':' + section
    const title = full ? 'Digital SAT · Full mock' : math ? 'SAT · Math' : 'SAT · Reading & Writing'
    const skill = math
      ? pick(['Algebra', 'Advanced Math', 'Data analysis', 'Geometry and trigonometry'])
      : pick([
          'Information and Ideas',
          'Craft and Structure',
          'Expression of Ideas',
          'Standard English Conventions',
        ])
    const gap = g.score - (g.history[1] ? g.previous[1] : 1100)
    tasks.push({
      k: math && !full ? 'math' : 'sat',
      title,
      desc:
        'Mock ' + mock + ' · ' + (full ? '4 modules · Target ' + g.score : skill + ' · Aim for ' + target),
      m: full ? 134 : math ? 70 : 64,
      url: '/sat/mock/' + mock + '/run' + (full ? '' : '?section=' + section),
      resource,
    })
    tasks.push({
      k: 'review',
      title: 'SAT · Review mistakes',
      desc: focus.includes(2)
        ? 'Retry the questions that slowed you down.'
        : 'Redo missed questions and explain each correction.',
      m: ielts ? 12 : full ? 30 : gap > 200 ? 25 : 18,
      url: '',
      requires: resource,
      resource: 'review:' + resource,
    })
  }
  if (satFirst) satBlock()
  if (ielts) {
    const [l, r, w, s] = g.parts,
      focus = g.focus[0]
    const hard = g.band - (g.history[0] ? g.previous[0] : 6) >= 1.5
    const pairBreak = g.stage === 3 && ((g.stageDays ?? 0) + day) % 4 === 3
    const stage = left[0] <= 30 ? 5 : g.stage
    const parts =
      stage === 5
        ? [1, 2, 3]
        : stage === 4
          ? [3]
          : stage === 3
            ? pairBreak
              ? [((g.stageDays ?? 0) + day) % 8 === 3 ? 1 : 2]
              : [1, 2]
            : stage === 2
              ? [2]
              : [1]
    const minutes = stage === 5 ? 60 : stage === 3 && !pairBreak ? 45 : stage === 1 ? 20 : -1
    const lid = 'ielts-listening-' + pick(listeningIds),
      rid = 'reading-roadmap-full-' + (1 + (serial % 12))
    const reading: StudyTask = {
      k: 'reading',
      title: 'Reading · ' + (stage === 5 ? 'Full mock' : 'Passage ' + parts.join(' + ')),
      desc:
        'Test ' +
        (1 + (serial % 12)) +
        ' · ' +
        (minutes < 0 ? 'Untimed' : 'Timed') +
        ' · Aim for ' +
        r.toFixed(1),
      m: minutes < 0 ? 25 : minutes,
      url:
        '/test/reading/' +
        rid +
        (stage === 5 ? '?mode=full-test' : '?mode=practice&study=' + parts.join('') + '&minutes=' + minutes),
      resource: rid,
      parts,
      minutes,
    }
    const listening: StudyTask = {
      k: 'listening',
      title: 'Listening · Full mock',
      desc: 'Test ' + pick(listeningIds) + ' · 4 parts · Aim for ' + l.toFixed(1),
      m: 32,
      url: '/test/listening/' + lid + '?mode=full-test',
      resource: lid,
      parts: [1, 2, 3, 4],
    }
    for (const test of (focus.includes(1) && !focus.includes(0)) || r > l
      ? [reading, listening]
      : [listening, reading]) {
      tasks.push(test, {
        k: 'review',
        title: (test === reading ? 'Reading' : 'Listening') + ' · Review mistakes',
        desc:
          test === reading
            ? 'Find the sentence that proves each answer.'
            : 'Replay the lines you missed and check the transcript.',
        m: !sat && (hard || focus.includes(test === reading ? 1 : 0)) ? 18 : 10,
        url: '/results/' + test.resource + '/review',
        requires: test.resource,
        resource: 'review:' + test.resource,
      })
    }
    const shadow = pick(media.shadowing)
    tasks.push({
      k: 'shadow',
      title: 'Shadowing',
      desc: shadow.title + ' · Repeat the speaker’s rhythm.',
      m: 8,
      url: '/shadowing-lab?video=' + shadow.youtubeId,
      resource: 'shadow:' + shadow.youtubeId,
    })
    const speech = pick(conversations)
    tasks.push({
      k: 'dialog',
      title: 'Speaking · Conversation',
      desc: questions[speech.youtubeId][0] + ' · Watch and take notes.',
      m: Math.ceil(speech.durationSec / 60),
      url: '/podcast?video=' + speech.youtubeId + '&track=speaking',
      resource: 'pod:' + speech.youtubeId,
      seconds: speech.durationSec,
    })
    const writingPriority = focus.includes(2) || w >= 7
    const write = !sat || (!satFirst && left[0] > 30) || serial % (writingPriority ? 2 : 3) === 0
    const speak = !sat || !write || (!satFirst && left[0] > 30 && minutes < 40 && serial % 4 !== 2)
    if (write) {
      const task = (
        sat ? minutes < 40 && serial % 4 === 2 : (writingPriority && serial % 3 !== 0) || serial % 2 === 1
      )
        ? 2
        : 1
      const id = 'writing-full-' + (1 + (serial % 35)) + '-task-' + task
      tasks.push({
        k: 'writing',
        title: 'Writing · Task ' + task,
        desc:
          'Test ' +
          (1 + (serial % 35)) +
          ' · Target ' +
          w.toFixed(1) +
          (task === 1 ? ' · Summarise the key features.' : ' · Support your position with examples.'),
        m: task * 20,
        url: '/ielts/writing/test/' + id,
        resource: 'test:writing:' + id,
      })
    }
    if (speak) {
      const id = 'speaking-full-' + (1 + (serial % 30))
      tasks.push({
        k: 'speaking',
        title: 'Speaking · Full mock',
        desc:
          'Test ' +
          (1 + (serial % 30)) +
          ' · Target ' +
          s.toFixed(1) +
          (focus.includes(3) ? ' · Extend each answer with an example.' : ''),
        m: 14,
        url: '/ielts/speaking/test/' + id,
        resource: 'test:speaking:' + id,
      })
    }
  }
  if (sat && !satFirst) satBlock()
  if (sat || ielts) {
    const [slug, title] = pick(articles)
    tasks.push({
      k: 'article',
      title: 'Article + words',
      desc: title + ' · Study the flashcards.',
      m: ielts && sat ? 16 : (ielts && g.focus[0].includes(5)) || (sat && g.focus[1].includes(3)) ? 25 : 16,
      url: '/articles/' + slug,
      resource: 'article:' + slug,
    })
  }
  if (sat && (!ielts || (satFirst && tasks.reduce((sum, t) => sum + t.m, 0) < 216))) {
    const pack = 'sat_full_mock_' + (1 + (serial % 40))
    const module = 1 + (Math.floor(serial / 40) % 2)
    const section = pack + '_rw' + module
    tasks.push({
      k: 'vocab',
      title: 'SAT · Words in context',
      desc: 'Mock ' + (1 + (serial % 40)) + ' · English Module ' + module + ' · Vocabulary quiz',
      m: 12,
      url: '/vocabulary/sat/' + pack + '/' + section + '/quiz',
      resource: 'sat-words:' + section,
    })
  }
  if (ielts) {
    const room = 240 - tasks.reduce((sum, t) => sum + t.m, 0)
    const pool =
      sat && room < 14
        ? media.podcasts.filter((x) => !questions[x.youtubeId] && x.durationSec < 600)
        : longForm
    const matches = pool.filter((x) => Math.abs(room - x.durationSec / 60) < 7)
    const pod = pick(sat && matches.length ? matches : pool)
    const index = tasks.findIndex((t) => t.k === 'dialog')
    tasks.splice(index + 1, 0, {
      k: 'pod',
      title: 'Listening · Podcast',
      desc: pod.title,
      m: Math.ceil(pod.durationSec / 60),
      url: '/podcast?video=' + pod.youtubeId + '&track=listening',
      resource: 'pod:' + pod.youtubeId,
      seconds: pod.durationSec,
    })
  }
  return tasks
}
