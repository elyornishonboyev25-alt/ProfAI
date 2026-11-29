// Run after building and starting scripts/serve-web.mjs. Reports cold scroll timing at 4x CPU throttling.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'

const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url))
const WebSocket = requireBackend('ws')
const output = resolve('tmp/landing-scroll-qa')
await mkdir(output, { recursive: true })
const profile = await mkdtemp(join(output, 'browser-'))
const browser = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
let socket
try {
  let port
  for (let n = 0; n < 100; n++) {
    try { port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break } catch {}
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  assert.ok(port, 'Chromium debugging port is available')
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl)
  await new Promise(resolve => socket.once('open', resolve))
  let id = 0
  const pending = new Map(), errors = []
  socket.on('message', data => {
    const message = JSON.parse(data)
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails)
    const call = pending.get(message.id)
    if (!call) return
    clearTimeout(call.timeout); pending.delete(message.id)
    message.error ? call.reject(message.error) : call.resolve(message.result)
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id
    const timeout = setTimeout(() => { pending.delete(requestId); reject(new Error(method)) }, 60000)
    pending.set(requestId, { resolve, reject, timeout })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true })
    assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const until = async expression => {
    for (let n = 0; n < 400; n++) {
      if (await evaluate(expression)) return
      await new Promise(resolve => setTimeout(resolve, 150))
    }
    throw new Error('Timed out: ' + expression + ' ' + JSON.stringify(errors))
  }

  await send('Runtime.enable')
  await send('Page.enable')
  await send('Performance.enable')
  await send('Emulation.setCPUThrottlingRate',{rate:4})
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false})
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('profai-language','en');localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));sessionStorage.setItem('smarttest-launch-gift-guest-seen','1')}catch{}"})
  await send('Page.navigate',{url:process.env.LANDING_QA_URL||'http://127.0.0.1:8080'})
  await until('!!document.querySelector(".lx-cover-next")')
  await evaluate('localStorage.setItem("ivygoo:companion:v2",JSON.stringify({installed:true,audiences:{}}));document.querySelector(".companion-close")?.click()')
  await evaluate('document.fonts.ready.then(()=>true)')
  const baseline=(await send('Performance.getMetrics')).metrics
  const results=await evaluate(`(async()=>{
    const results=[];
    const frames=[];let previous=performance.now(), running=true;
    const frame=now=>{frames.push(now-previous);previous=now;if(running)requestAnimationFrame(frame)};
    requestAnimationFrame(frame);
    for(const id of ['intro','tour-dashboard','tour-ielts','tour-sat','tour-admission','tour-vocabulary','tour-speaking-zone','faq','intro']){
      const target=document.getElementById(id),initial=target.getBoundingClientRect().top+scrollY;
      if(id==='intro')document.querySelector('.lx-cover-next').click();
      else document.querySelector('.lx-rail a[href="#'+id+'"]').click();
      const start=performance.now();let stable=0;
      while(performance.now()-start<4500){
        await new Promise(requestAnimationFrame);
        if(Math.abs(target.getBoundingClientRect().top)<4){if(++stable>=8)break}else stable=0;
      }
      results.push({id,ms:Math.round(performance.now()-start),top:Math.round(target.getBoundingClientRect().top),targetDrift:Math.round(target.getBoundingClientRect().top+scrollY-initial)});
    }
    running=false;frames.sort((a,b)=>a-b);
    return {results,frames:{count:frames.length,p95:Math.round(frames[Math.floor(frames.length*.95)]),over100:frames.filter(ms=>ms>100).length,max:Math.round(frames.at(-1))}};
  })()`)
  const after=(await send('Performance.getMetrics')).metrics
  const delta={};for(const name of ['LayoutCount','LayoutDuration','RecalcStyleCount','RecalcStyleDuration','TaskDuration'])delta[name]=(after.find(m=>m.name===name)?.value||0)-(baseline.find(m=>m.name===name)?.value||0)
  console.log(JSON.stringify({label:process.env.LANDING_PERF_LABEL||'measure',...results,delta},null,2))
  assert.ok(results.results.every(result=>Math.abs(result.top)<4),'Every chapter reaches the intended position')
  await evaluate('document.querySelector(".lx-signin").click()')
  await until('location.pathname==="/login" && !document.querySelector(".lx-page") && !!document.querySelector("#sign-in")')
  await evaluate('history.back()')
  await until('location.pathname==="/" && !!document.querySelector(".lx-cover-next")')
  await evaluate('document.querySelector(".lx-cover-next").click()')
  await until('Math.abs(document.getElementById("intro").getBoundingClientRect().top)<4')
  assert.equal(errors.length,0,JSON.stringify(errors))
}finally{socket?.close();browser.kill()}
