import { WRITING_TESTS_5_TO_30 } from './writingFullTests5to30'

import academicTopics from './academicTopics.json'
import { telegramWritingTests } from './telegramIeltsPapers'
import { cambridgeWritingTests } from './cambridgeProductiveTests'
import type { CambridgeCoordinate } from '@/utils/cambridgeIelts'

export type WritingTaskType = 'task1' | 'task2'

export type ChartDataPoint = {
  year: number
  value: number
}

export type ChartSeries = {
  label: string
  data: ChartDataPoint[]
  style: 'solid' | 'dashed'
}

export type LineChartData = {
  type: 'line'
  title: string
  yAxisLabel: string
  series: ChartSeries[]
}

export type WritingChartData = LineChartData

export type WritingDataVisual = {
  kind: 'line' | 'bar' | 'table' | 'pie'
  title: string
  unit: string
  years: Array<number | string>
  series: { label: string; values: number[] }[]
  sourceLabel: string
  sourceUrl: string
  note?: string
}

export type WritingTask = {
  id: string
  day: number | null
  fullTestIndex: number | null
  taskType: WritingTaskType
  title: string
  subtitle: string
  prompt: string
  suggestedWordCount: { min: number; max: number }
  maxWordCount: number
  durationMinutes: number
  chart?: WritingChartData
  visual?: WritingDataVisual
  visualContext?: string
  diagram?: 'smoked-fish' | 'renewable-transport' | 'further-education' | 'radio-tv-audiences' | 'brick-making' | 'riverside-park' | 'major-sports-1997-2017' | 'school-travel-1990-2010' | 'supplied-brick-manufacturing'
    | 'museum-1957-2007' | 'usa-fast-food-2003-2013' | 'police-budget-2017-2018'
    | 'canada-teenage-leisure' | 'university-sports-centre' | 'uk-economic-sectors'
    | 'co2-emissions-1967-2007' | 'aluminium-can-recycling' | 'bicycle-riding-2012'
    | 'australian-physical-activity-2010'
    | 'international-students-1995-2015' | 'energy-production-1995-2005'
    | 'hospital-clinics-2010-2016' | 'geothermal-power-plant'
    | 'new-zealand-leisure-time' | 'tourist-office-enquiries'
  imageUrl?: string
  imageAlt?: string
  promptLead?: string
  promptQuestion?: string
  instructions?: string
  source?: { publisher: 'British Council' | 'IDP IELTS' | 'IELTS' | 'Cambridge University Press'; url: string; material: string; checkedOn: string }
  available: boolean
}

export type WritingFullTest = {
  cambridge?: CambridgeCoordinate
  id: string
  index: number
  title: string
  tasks: WritingTask[]
  available: boolean
}

function getTaskTypeForDay(day: number): WritingTaskType {
  const cyclePosition = (day - 1) % 3
  return cyclePosition === 0 ? 'task1' : 'task2'
}

const DAY_1_TASK: WritingTask = {
  id: 'writing-day-1',
  day: 1,
  fullTestIndex: null,
  taskType: 'task1',
  title: 'Writing Full Test 1',
  subtitle: 'Task 1 · Line Graph · Shop closures and openings',
  prompt:
    'The graph below shows the number of shops that closed and the number of new shops that opened in one country between 2011 and 2018.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.',
  suggestedWordCount: { min: 150, max: 180 },
  maxWordCount: 500,
  durationMinutes: 20,
  chart: {
    type: 'line',
    title: 'Number of shop closures and openings 2011–2018',
    yAxisLabel: '',
    series: [
      {
        label: 'Closures',
        style: 'solid',
        data: [
          { year: 2011, value: 6300 },
          { year: 2012, value: 5900 },
          { year: 2013, value: 7100 },
          { year: 2014, value: 6500 },
          { year: 2015, value: 600 },
          { year: 2016, value: 5200 },
          { year: 2017, value: 5000 },
          { year: 2018, value: 5200 },
        ],
      },
      {
        label: 'Openings',
        style: 'dashed',
        data: [
          { year: 2011, value: 8500 },
          { year: 2012, value: 3900 },
          { year: 2013, value: 5000 },
          { year: 2014, value: 6100 },
          { year: 2015, value: 4000 },
          { year: 2016, value: 4000 },
          { year: 2017, value: 4200 },
          { year: 2018, value: 3000 },
        ],
      },
    ],
  },
  available: true,
}

const FULL_TEST_1_TASKS: WritingTask[] = [
  {
    id: 'writing-full-1-task-1',
    day: null,
    fullTestIndex: 1,
    taskType: 'task1',
    title: 'Full Writing Test 1',
    subtitle: 'Task 1 · Process Diagram · Smoked fish',
    prompt:
      'The diagram details the process of making smoked fish.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    promptLead: 'The diagram details the process of making smoked fish.',
    instructions:
      'Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    suggestedWordCount: { min: 150, max: 180 },
    maxWordCount: 500,
    durationMinutes: 20,
    diagram: 'smoked-fish',
    visualContext: 'Process: fish are caught at sea, taken by boat to port and frozen, thawed in fresh water, cut open, put in salt water with yellow colouring, smoked, packed, frozen at 0°C, stored cold, distributed and sold in a fish shop.',
    available: true,
  },
  {
    id: 'writing-full-1-task-2',
    day: null,
    fullTestIndex: 1,
    taskType: 'task2',
    title: 'Full Writing Test 1',
    subtitle: 'Task 2 · Essay · Advertising and consumers',
    prompt:
      'Consumers are faced with increasing numbers of advertisements from competing companies.\n\nTo what extent do you think are consumers influenced by advertisements?\nWhat measures can be taken to protect them?\n\nGive reasons for your answer and include any relevant examples from your own knowledge and experience. Write at least 250 words.',
    promptLead:
      'Consumers are faced with increasing numbers of advertisements from competing companies',
    promptQuestion:
      'To what extent do you think are consumers influenced by advertisements?\nWhat measures can be taken to protect them?',
    instructions:
      'Give reasons for your answer and include any relevant examples from your own knowledge and experience. Write at least 250 words.',
    suggestedWordCount: { min: 250, max: 280 },
    maxWordCount: 800,
    durationMinutes: 40,
    available: true,
  },
]

const FULL_TEST_1: WritingFullTest = {
  id: 'writing-full-1',
  index: 1,
  title: 'Full Writing Test 1',
  tasks: FULL_TEST_1_TASKS,
  available: true,
}

const FULL_TEST_2_TASKS: WritingTask[] = [
  {
    id: 'writing-full-2-task-1',
    day: null,
    fullTestIndex: 2,
    taskType: 'task1',
    title: 'Full Writing Test 2',
    subtitle: 'Task 1 · Bar Chart · Renewable energy in transport',
    prompt:
      'The bar chart shows the percentage of fuel from renewable energy used in the transport sector, 2009 and 2010\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    promptLead:
      'The bar chart shows the percentage of fuel from renewable energy used in the transport sector, 2009 and 2010',
    instructions:
      'Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    suggestedWordCount: { min: 150, max: 180 },
    maxWordCount: 500,
    durationMinutes: 20,
    diagram: 'renewable-transport',
    visualContext: 'Renewable transport fuel percentages in 2009 and 2010 respectively: Slovakia 9.4 and 7.8; Austria 6.45 and 5.15; France 6.1 and 6.1; Poland 5.0 and 6.0; Spain 3.5 and 4.8; Greece 1.2 and 2.0; EU average 4.2 and 4.8.',
    available: true,
  },
  {
    id: 'writing-full-2-task-2',
    day: null,
    fullTestIndex: 2,
    taskType: 'task2',
    title: 'Full Writing Test 2',
    subtitle: 'Task 2 · Essay · Ambition and success',
    prompt:
      'Ambition is a positive quality for people to have in society today.\n\nHow important is it for people who want to succeed in life?\nIs it a positive or negative characteristic?\n\nGive reasons for your answer and include any relevant examples from your own knowledge and experience. Write at least 250 words.',
    promptLead: 'Ambition is a positive quality for people to have in society today.',
    promptQuestion:
      'How important is it for people who want to succeed in life?\nIs it a positive or negative characteristic?',
    instructions:
      'Give reasons for your answer and include any relevant examples from your own knowledge and experience. Write at least 250 words.',
    suggestedWordCount: { min: 250, max: 280 },
    maxWordCount: 800,
    durationMinutes: 40,
    available: true,
  },
]

const FULL_TEST_2: WritingFullTest = {
  id: 'writing-full-2',
  index: 2,
  title: 'Full Writing Test 2',
  tasks: FULL_TEST_2_TASKS,
  available: true,
}

const FULL_TEST_3_TASKS: WritingTask[] = [
  {
    id: 'writing-full-3-task-1',
    day: null,
    fullTestIndex: 3,
    taskType: 'task1',
    title: 'Full Writing Test 3',
    subtitle: 'Task 1 · Bar chart · Further education in Britain',
    prompt: 'The chart below shows the number of men and women in further education in Britain in three periods and whether they were studying full-time or part-time.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    promptLead: 'The chart below shows the number of men and women in further education in Britain in three periods and whether they were studying full-time or part-time.',
    instructions: 'Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    suggestedWordCount: { min: 150, max: 180 },
    maxWordCount: 500,
    durationMinutes: 20,
    diagram: 'further-education',
    visualContext: 'Further education in Britain, thousands. Men: 1970/71 part-time 1000, full-time 100; 1980/81 860 and 140; 1990/91 900 and 250. Women: 1970/71 740 and 60; 1980/81 830 and 200; 1990/91 1100 and 260.',
    available: true,
  },
  {
    id: 'writing-full-3-task-2',
    day: null,
    fullTestIndex: 3,
    taskType: 'task2',
    title: 'Full Writing Test 3',
    subtitle: 'Task 2 · Essay · Family income and adult life',
    prompt: 'Children who are brought up in families that do not have large amounts of money are better prepared to deal with the problems of adult life than children brought up by wealthy parents.\n\nTo what extent do you agree or disagree with this opinion?\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
    promptLead: 'Children who are brought up in families that do not have large amounts of money are better prepared to deal with the problems of adult life than children brought up by wealthy parents.',
    promptQuestion: 'To what extent do you agree or disagree with this opinion?',
    instructions: 'Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
    suggestedWordCount: { min: 250, max: 280 },
    maxWordCount: 800,
    durationMinutes: 40,
    available: true,
  },
]

const FULL_TEST_3: WritingFullTest = {
  id: 'writing-full-3',
  index: 3,
  title: 'Full Writing Test 3',
  tasks: FULL_TEST_3_TASKS,
  available: true,
}

const FULL_TEST_4_TASKS: WritingTask[] = [
  {
    id: 'writing-full-4-task-1',
    day: null,
    fullTestIndex: 4,
    taskType: 'task1',
    title: 'Full Writing Test 4',
    subtitle: 'Task 1 · Line graph · UK radio and television audiences',
    prompt: 'The graph below shows radio and television audiences throughout the day in 1992.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    promptLead: 'The graph below shows radio and television audiences throughout the day in 1992.',
    instructions: 'Summarise the information by selecting and reporting the main features, and make comparisons where relevant. Write at least 150 words.',
    suggestedWordCount: { min: 150, max: 180 },
    maxWordCount: 500,
    durationMinutes: 20,
    diagram: 'radio-tv-audiences',
    visualContext: 'UK audiences as percentage of population aged over four, 6 a.m. to 6 a.m. Radio peaks around 8:30 a.m. at about 27% and then declines. Television is low in the morning, rises sharply after 4 p.m., peaks around 9 p.m. at about 47%, then falls overnight.',
    available: true,
  },
  {
    id: 'writing-full-4-task-2',
    day: null,
    fullTestIndex: 4,
    taskType: 'task2',
    title: 'Full Writing Test 4',
    subtitle: 'Task 2 · Essay · International tourism',
    prompt: 'International tourism has brought enormous benefit to many places. At the same time, there is concern about its impact on local inhabitants and the environment.\n\nDo the disadvantages of international tourism outweigh the advantages?\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
    promptLead: 'International tourism has brought enormous benefit to many places. At the same time, there is concern about its impact on local inhabitants and the environment.',
    promptQuestion: 'Do the disadvantages of international tourism outweigh the advantages?',
    instructions: 'Give reasons for your answer and include any relevant examples from your own knowledge or experience. Write at least 250 words.',
    suggestedWordCount: { min: 250, max: 280 },
    maxWordCount: 800,
    durationMinutes: 40,
    available: true,
  },
]

const FULL_TEST_4: WritingFullTest = {
  id: 'writing-full-4',
  index: 4,
  title: 'Full Writing Test 4',
  tasks: FULL_TEST_4_TASKS,
  available: true,
}

export function getWritingDayCatalog(): WritingTask[] {
  const days: WritingTask[] = []

  for (let day = 1; day <= 30; day++) {
    if (day === 1) {
      days.push(DAY_1_TASK)
      continue
    }

    const taskType = getTaskTypeForDay(day)
    days.push({
      id: `writing-day-${day}`,
      day,
      fullTestIndex: null,
      taskType,
      title: `Writing Full Test ${day}`,
      subtitle: taskType === 'task1' ? 'Task 1 · Visual Report' : 'Task 2 · Essay',
      prompt: '',
      suggestedWordCount: taskType === 'task1' ? { min: 150, max: 180 } : { min: 250, max: 280 },
      maxWordCount: taskType === 'task1' ? 500 : 800,
      durationMinutes: taskType === 'task1' ? 20 : 40,
      available: false,
    })
  }

  return days
}

export function getWritingFullTestCatalog(): WritingFullTest[] {
  const tests: WritingFullTest[] = []

  for (let i = 1; i <= 30; i++) {
    if (i === 1) {
      tests.push(FULL_TEST_1)
      continue
    }

    if (i === 2) {
      tests.push(FULL_TEST_2)
      continue
    }

    if (i === 3) {
      tests.push(FULL_TEST_3)
      continue
    }

    if (i === 4) {
      tests.push(FULL_TEST_4)
      continue
    }

    tests.push(WRITING_TESTS_5_TO_30[i - 5])
  }

  return [...tests, ...telegramWritingTests, ...cambridgeWritingTests]
}

// These are independent Task 1 prompts. Never pair them with unrelated essays.
export const standaloneWritingTasks = academicTopics as WritingTask[]

export function getWritingTaskById(id: string): WritingTask | null {
  if (id.startsWith('writing-topic-')) return standaloneWritingTasks.find(task => task.id === id) ?? null
  if (id === 'writing-day-1') return DAY_1_TASK

  const fullTestTask = getWritingFullTestCatalog().flatMap(test => test.tasks).find(
    (task) => task.id === id,
  )
  if (fullTestTask) return fullTestTask

  const dayCatalog = getWritingDayCatalog()
  return dayCatalog.find((task) => task.id === id) ?? null
}

export function getWritingFullTestById(id: string): WritingFullTest | null {
  return getWritingFullTestCatalog().find((test) => test.id === id) ?? null
}
