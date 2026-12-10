import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdir, readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'

const require = createRequire(import.meta.url)
let chromium
try { ({ chromium } = require('playwright')) }
catch { ({ chromium } = createRequire('C:/Users/User/.codex/skill-tools/node/package.json')('playwright')) }

const source = String.raw`
import React from 'react'; import {createRoot} from 'react-dom/client'; import {MemoryRouter} from 'react-router-dom';
import i18n from './src/i18n';
import Writing from './src/components/writing/WritingReviewWorkbench';
import Reasons from './src/components/writing/WritingScoreExplanation';
import {saveWritingAnalysis,getWritingAnalysisHistory} from './src/utils/writingAnalysisStorage';
const original='Many student believes that public transport can reduce noise pollution. They argue that fewer cars would make city centres quieter and improve the quality of life for local residents.\n\nHowever, some people is concerned about the cost of improving bus and train services. Governments should explain how the proposed changes would benefit communities.';
const errors=[{original:'Many student believes',corrected:'Many students believe',explanation:'Use a plural noun after many and match the verb to the plural subject.',category:'grammar'},{original:'some people is',corrected:'some people are',explanation:'People is a plural noun, so it takes are.',category:'grammar'}];
const criterionFeedback={taskAchievement:'The position addresses the question, but the supporting example needs development.',coherenceCohesion:'The two paragraphs progress logically from benefits to a counterargument.',lexicalResource:'Relevant vocabulary includes noise pollution and quality of life.',grammaticalRange:'Agreement errors occur in both paragraphs, although the meaning remains clear.'};
const criterionEvidence={taskAchievement:{quotes:['Many student believes that public transport can reduce noise pollution.'],nextStep:'Develop one example of a quieter city centre.'},coherenceCohesion:{quotes:['However, some people is concerned'],nextStep:'Link the counterargument back to your position.'},lexicalResource:{quotes:['noise pollution','quality of life'],nextStep:'Practise precise collocations about transport.'},grammaticalRange:{quotes:['Many student believes','some people is'],nextStep:'Check plural subject and verb agreement.'}};
const evaluation={overallBand:6,taskAchievement:6,coherenceCohesion:6.5,lexicalResource:6,grammaticalRange:5.5,criterionFeedback,summary:'A relevant response with clear progression. Develop the supporting evidence and check plural agreement.',errors,strengths:['A clear position and a relevant counterargument.'],improvements:['Develop one concrete example.','Review plural subject and verb agreement.'],correctedVersion:errors.reduce((text,error)=>text.replace(error.original,error.corrected),original),improvedVersion:'Many students believe that public transport can reduce noise pollution by taking cars off the road. This could make city centres quieter and improve residents’ quality of life.\n\nHowever, some people are concerned about the cost of improving bus and train services. Governments should therefore explain the benefits of their proposals to local communities.',xpAwarded:60,assessment:{provider:'vertex',model:'claude-sonnet-5-5',assessedAt:new Date().toISOString(),rubricVersion:'ielts-public-2023',analysisVersion:'single-pass-v1'}};
evaluation.criterionEvidence=criterionEvidence;
evaluation.assessment.provider='anthropic'; evaluation.assessment.analysisVersion='evidence-checked-v2';
if(!getWritingAnalysisHistory('sonnet-browser-fixture').length) saveWritingAnalysis('sonnet-browser-fixture','writing-fixture','Writing fixture','task2',35,30,false,original,evaluation);
const saved=getWritingAnalysisHistory('sonnet-browser-fixture')[0];
const root=createRoot(document.getElementById('root'));
await i18n.changeLanguage('en');
root.render(<MemoryRouter><main style={{minHeight:'100vh',padding:'24px 16px',background:'#f1f4f8'}}><div style={{maxWidth:960,margin:'0 auto'}}><h1 style={{fontSize:26,fontWeight:750}}>Your Writing review</h1><p>{saved.summary}</p><Reasons feedback={saved.criterionFeedback} taskType='task2'/><Writing evaluation={saved} original={saved.studentResponse}/></div></main></MemoryRouter>);
`
const bundle = await build({ stdin: { contents: source, loader: 'tsx', resolveDir: process.cwd() }, bundle: true, write: false, outfile: 'tmp/writing-sonnet-fixture.js', format: 'esm', tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' } })
const css = (await postcss([tailwindcss()]).process(await readFile('src/index.css', 'utf8'), { from: 'src/index.css' })).css + bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n')
const server = createServer((req, res) => {
  res.setHeader('Content-Type', (req.url === '/fixture.js' ? 'application/javascript' : req.url === '/fixture.css' ? 'text/css' : 'text/html') + '; charset=utf-8')
  res.end(req.url === '/fixture.js' ? bundle.outputFiles.find(file => file.path.endsWith('.js')).text : req.url === '/fixture.css' ? css : '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>')
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
let browser
try {
  browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  await page.waitForLoadState('networkidle')
  await page.getByRole('tab', { name: 'Corrections' }).waitFor()
  assert.equal(await page.locator('.assessment-comparison strong').count(), 1)
  assert.equal(await page.locator('.assessment-comparison strong').innerText(), '6.0/ 9')
  assert.equal(await page.locator('.assessment-annotated del').count(), 2)
  assert.equal(await page.locator('.assessment-annotated ins').first().textContent(), 'Many students believe')
  const presentation = await page.locator('.assessment-edit').first().evaluate(element => ({
    oldColor: getComputedStyle(element.querySelector('del')).color,
    newColor: getComputedStyle(element.querySelector('ins')).color,
    strike: getComputedStyle(element.querySelector('del')).textDecorationLine,
    text: element.textContent,
  }))
  assert.equal(presentation.oldColor, 'rgb(176, 25, 53)')
  assert.equal(presentation.newColor, 'rgb(8, 101, 72)')
  assert.match(presentation.strike, /line-through/)
  assert.match(presentation.text, /Many student believes → Many students believe/)
  assert.match(await page.locator('.assessment-annotated').innerText(), /residents\.\n\nHowever/)
  await page.getByText('Why these bands were awarded', { exact: true }).waitFor()
  await page.getByText('The two paragraphs progress logically', { exact: false }).waitFor()
  await page.locator('.assessment-rules details').first().locator('summary').click()
  await page.getByText('Use a plural noun after many', { exact: false }).waitFor()
  await mkdir('artifacts/vertex-writing', { recursive: true })
  await page.screenshot({ path: 'artifacts/vertex-writing/writing-desktop.png', fullPage: true })
  await page.getByRole('tab', { name: 'Corrected text', exact: true }).click()
  assert.match(await page.locator('.assessment-annotated').innerText(), /^Many students believe/)
  assert.equal(await page.locator('.assessment-score-reasons').count(), 0)
  await page.getByRole('tab', { name: 'Corrected text', exact: true }).press('ArrowRight')
  await page.getByText('A coaching rewrite of your ideas.', { exact: false }).waitFor()
  await page.reload()
  await page.waitForLoadState('networkidle')
  await page.getByRole('tab', { name: 'Corrections' }).waitFor()
  assert.equal(await page.locator('.assessment-annotated del').count(), 2, 'Saved analysis keeps the corrections after reload')
  assert.match(await page.locator('.assessment-provenance').innerText(), /claude-sonnet-5-5/)
  await page.getByRole('tab', { name: 'Band evidence', exact: true }).click()
  assert.equal(await page.locator('.assessment-band-evidence blockquote').count(), 6)
  assert.match(await page.locator('.assessment-band-evidence').innerText(), /Develop one example of a quieter city centre\./)
  assert.ok(await page.locator('.assessment-band-evidence').innerText().then(text => text.includes('AI feedback can contain mistakes.')))
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'No mobile page overflow')
  await page.screenshot({ path: 'artifacts/vertex-writing/writing-mobile.png', fullPage: true })
  assert.deepEqual(errors, [])
  console.log('PASS: one Writing band, criterion reasons, red strikethrough → green inline corrections, paragraph preservation, keyboard tabs and saved-analysis reload on desktop/mobile (fixture response).')
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)) }
