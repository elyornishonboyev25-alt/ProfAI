import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { build } from 'esbuild'

// Exercise the real component with synthetic accounts; never read or write
// production user data for a browser regression check.
const source = `
import React from 'react'; import {createRoot} from 'react-dom/client';
import OwnerLearnerActivity from './src/components/owner/OwnerLearnerActivity';
import {apiClient} from './src/lib/apiClient'; import {useAuthStore} from './src/store/authStore';
const person={id:'aziza',fullName:'Aziza Karimova',email:'aziza.karimova@example.test',nickname:'aziza',createdAt:'2026-12-01T08:00:00Z',lastSeenAt:'2026-12-19T08:00:00Z'};
const user={id:'owner-fixture',email:'elyornishonboyev000@gmail.com',fullName:'Elyor',role:'USER'};
useAuthStore.setState({user,accessToken:'fixture'}); window.requests=[];
apiClient.get=async path=>{
 window.requests.push(path); const q=new URL(path,'http://localhost').searchParams;
 if(!path.includes('/learners/'))return {items:[{...person,fullName:q.get('page')==='2'?'Second Learner':person.fullName}],total:21,pageSize:20};
 const rows=[
 {id:'reading',category:'tests',kind:'result',title:'IELTS Reading — Practice Test 1',at:'2026-12-19T07:00:00Z',durationSec:3300,score:7.5,maxScore:9,details:{correct:34,total:40,skill:'Reading'}},
 {id:'speaking',category:'speaking',kind:'result',title:'Speaking Full Mock',at:'2026-12-19T08:00:00Z',durationSec:720,score:7,maxScore:9,details:{fluency:7,lexical:7.5,grammar:7,pronunciation:6.5}},
 {id:'chat',category:'ai',kind:'chat',title:'University interview practice',at:'2026-12-19T09:00:00Z',durationSec:null,score:null,maxScore:null,details:{messages:12}},
 {id:'podcast',category:'podcast',kind:'playback',title:'How memory works',at:'2026-12-19T09:30:00Z',durationSec:630,score:null,maxScore:null,details:{timing:'playback'}},
 {id:'article',category:'articles',kind:'visit',title:'The science of learning',at:'2026-12-19T10:00:00Z',durationSec:360,score:null,maxScore:null,details:{timing:'page'}}];
 const items=rows.filter(row=>q.get('category')==='all'||row.category===q.get('category'));
 return {user:{...person,xp:1840,level:8,currentStreak:12},items,total:items.length,pageSize:30,summary:{tests:1,speaking:1,aiChats:1,aiVoice:1,durationSec:5010,categories:{tests:{events:1,durationSec:3300},speaking:{events:1,durationSec:720},ai:{events:1,durationSec:0},podcast:{events:1,durationSec:630},articles:{events:1,durationSec:360}}},aiUsage:[{purpose:'conversation',status:'SUCCESS',count:12}]};
};
const root=createRoot(document.getElementById('root')); window.showOwner=email=>useAuthStore.setState({user:{...user,email}});
root.render(<div style={{maxWidth:1120,margin:'32px auto',padding:16}}><OwnerLearnerActivity language="uz" reload={0}/></div>);
`
const bundle = await build({ stdin: { contents: source, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, platform: 'browser', format: 'iife', outfile: 'fixture.js', write: false, tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' } })
const css = `*{box-sizing:border-box}body{margin:0;background:#edf3f7;font-family:Arial,sans-serif}button,input,select{font:inherit}button{cursor:pointer;border:0;background:transparent}h1,h2,h3,h4,p,dl,dd{margin:0}` + bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n')
const server = createServer((req, res) => {
  res.setHeader('Content-Type', req.url === '/fixture.js' ? 'application/javascript' : req.url === '/fixture.css' ? 'text/css' : 'text/html; charset=utf-8')
  res.end(req.url === '/fixture.js' ? bundle.outputFiles.find(file => file.path.endsWith('.js')).text : req.url === '/fixture.css' ? css : '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>')
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
await mkdir('output/owner-learning', { recursive: true })
const python = process.env.PLAYWRIGHT_PYTHON || 'C:/Users/User/.codex/skill-tools/python/Scripts/python.exe'
const script = `
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width':1360,'height':1000}, device_scale_factor=1)
    errors=[]
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto('http://127.0.0.1:${server.address().port}', wait_until='networkidle')
    page.get_by_role('button', name='Keyingi', exact=True).click()
    page.get_by_text('Second Learner', exact=True).wait_for()
    page.get_by_role('button', name='Oldingi', exact=True).click()
    page.locator('.learner-account').click()
    page.get_by_text('Speaking Full Mock', exact=True).wait_for()
    assert '7.5 / 9' in page.locator('.learner-history').inner_text()
    assert '12 ta xabar' in page.locator('.learner-history').inner_text()
    assert 'Qayd etilmagan' in page.locator('.learner-history').inner_text()
    page.screenshot(path='output/owner-learning/desktop.png', full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path='output/owner-learning/mobile.png', full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Mobile horizontal overflow'
    page.locator('select').first.select_option('podcast')
    page.get_by_text('How memory works', exact=True).wait_for()
    assert page.locator('.learner-entry').count()==1
    assert 'Tinglangan vaqt' in page.locator('.learner-entry').inner_text()
    page.get_by_role('button', name='Akkauntlarga qaytish', exact=True).click()
    page.get_by_role('textbox').fill('aziza')
    page.wait_for_function("window.requests.some(path=>path.includes('q=aziza'))")
    for email in ['firdavsalimqulov998@gmail.com','other@example.test']:
        page.evaluate('(email)=>window.showOwner(email)', email)
        page.wait_for_function("!document.querySelector('.learner-panel')")
    assert not errors, errors
    print('PASS browser: account pagination, results, AI messages, podcast filter, search, private access, 390px layout and no browser errors')
    browser.close()
`
try {
  const status = await new Promise((resolve, reject) => { const child = spawn(python, ['-c', script], { stdio: 'inherit', windowsHide: true }); child.on('error', reject); child.on('exit', resolve) })
  if (status !== 0) process.exitCode = status || 1
} finally { await new Promise(resolve => server.close(resolve)) }
