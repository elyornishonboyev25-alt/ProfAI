import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { build } from 'esbuild'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'

const WebSocket = createRequire(new URL('../backend/package.json', import.meta.url))('ws')
const directory = await mkdtemp(join(tmpdir(), 'profai-reading-evidence-'))
const source = "\n  import React, {useState} from 'react'; import { createRoot } from 'react-dom/client';\n  import './src/i18n'; import SourceQuestionLayout from './src/components/ielts/SourceQuestionLayout';\n  import {cambridge1ReadingTests} from './src/data/cambridge1ReadingTests';\n  const root=createRoot(document.getElementById('root'));let generation=0;\n  const definitions={beehive:[1,1],corpus:[2,0],ribbon:[3,0],iron:[4,0]};\n  function App({name,review}){const [a,b]=definitions[name],section=cambridge1ReadingTests[a].sections[b];const [answers,setAnswers]=useState(()=>JSON.parse(localStorage.getItem(name)||'{}'));\n    return <div className='reading-shell ielts-exam-workspace' style={{maxWidth:1000,margin:'auto',padding:16}}><SourceQuestionLayout html={section.sourceQuestionsHtml} questions={section.questions} answers={answers} review={review} showCorrectAnswers={review} onAnswer={(id,value)=>setAnswers(current=>{const next={...current,[id]:value};localStorage.setItem(name,JSON.stringify(next));return next;})}/></div>;\n  }window.show=(name='beehive',review=false)=>root.render(<App key={++generation} name={name} review={review}/>);window.show();\n"
const bundle = await build({ stdin: { contents: source, loader: 'tsx', resolveDir: process.cwd() }, bundle: true, write: false, outfile: 'tmp/reading-evidence-fixture.js', format: 'iife', tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' }, loader: { '.jpg': 'dataurl', '.png': 'dataurl' } })
const css = (await postcss([tailwindcss()]).process(await readFile('src/index.css', 'utf8'), { from: 'src/index.css' })).css + bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n')
const server = createServer((req, res) => {
  res.setHeader('Content-Type', (req.url === '/fixture.js' ? 'application/javascript' : req.url === '/fixture.css' ? 'text/css' : 'text/html') + '; charset=utf-8')
  res.end(req.url === '/fixture.js' ? bundle.outputFiles.find(file => file.path.endsWith('.js')).text : req.url === '/fixture.css' ? css : '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>')
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const browser = spawn(process.env.READING_TEST_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + directory, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
const exited = new Promise(resolve => { browser.once('exit', resolve); browser.once('error', resolve) })
let socket
try {
  let port
  for (let attempt = 0; attempt < 100; attempt++) {
    try { port = (await readFile(join(directory, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break } catch { /* browser startup */ }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  assert.ok(port, 'Set READING_TEST_BROWSER to an installed Chromium browser')
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl)
  await new Promise(resolve => socket.once('open', resolve))
  let id = 0
  const pending = new Map(), exceptions = []
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id
    const timeout = setTimeout(() => { pending.delete(requestId); reject(new Error(method)) }, 15000)
    pending.set(requestId, { resolve, reject, timeout })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  socket.on('message', data => {
    const message = JSON.parse(data), call = pending.get(message.id)
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails)
    if (!call) return
    clearTimeout(call.timeout); pending.delete(message.id)
    if (message.error) call.reject(message.error); else call.resolve(message.result)
  })
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const until = async expression => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(`Boolean(${expression})`)) return
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw new Error(`Timed out: ${expression}; ${JSON.stringify(exceptions)}`)
  }
  await send('Runtime.enable')
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` })
  await until('window.show')
  const screenshots = resolve('tmp/cambridge1/browser');
  await mkdir(screenshots,{recursive:true});
  for(const [width,height] of [[1366,1100],[390,844]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<640});
    for(const [key,number,answer] of [['beehive',20,'cells'],['corpus',7,'existing'],['ribbon',6,'molten glass'],['iron',1,'D']]) {
      await evaluate('window.show('+JSON.stringify(key)+')');
      const selector='[data-reading-diagram="'+key+'"] [data-diagram-answer="'+number+'"] input, [data-reading-diagram="'+key+'"] [data-diagram-answer="'+number+'"] select';
      await until('document.querySelector('+JSON.stringify(selector)+')');
      await evaluate('(()=>{const el=document.querySelector('+JSON.stringify(selector)+'); const p=el.tagName==="SELECT"?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,"value").set.call(el,'+JSON.stringify(answer)+');el.dispatchEvent(new Event(el.tagName==="SELECT"?"change":"input",{bubbles:true}));})()');
      await until('Object.values(JSON.parse(localStorage.getItem('+JSON.stringify(key)+')||"{}" )).includes('+JSON.stringify(answer)+')');
      await evaluate('window.show('+JSON.stringify(key)+',true)');
      await until('document.querySelector('+JSON.stringify(selector)+')?.disabled');
      assert.equal(await evaluate('document.querySelector('+JSON.stringify(selector)+').value'),answer);
      const layout=await evaluate('(()=>{const f=document.querySelector('+JSON.stringify('[data-reading-diagram="'+key+'"]')+'),c=f.querySelector(".cambridge-reading-diagram-canvas");f.scrollIntoView({block:"start"});const r=c.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+1,raster:!!f.querySelector("img,image,canvas"),slots:[...f.querySelectorAll(".cambridge-reading-diagram-answer")].map(e=>{const b=e.getBoundingClientRect();return {left:b.left-r.left,right:b.right-r.left,top:b.top-r.top,width:r.width,height:r.height}})}})()');
      assert.equal(layout.overflow,false,key+': page does not overflow');assert.equal(layout.raster,false);
      for(const slot of layout.slots){assert.ok(slot.left>=-1&&slot.right<=slot.width+1,key+': answer within drawing horizontally');assert.ok(slot.top>=0&&slot.top<slot.height,key+': answer within drawing vertically')}
      await new Promise(resolve=>setTimeout(resolve,100));
      const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(screenshots,width+'-'+key+'.png'),Buffer.from(shot.data,'base64'));
      console.log('PASS: '+width+'px '+key+' source SVG, on-diagram answers and persisted review');
    }
  }
  assert.deepEqual(exceptions, [])
} finally {
  socket?.close()
  browser.kill()
  await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 3000))])
  await new Promise(resolve => server.close(resolve))
  assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep))
  await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}
