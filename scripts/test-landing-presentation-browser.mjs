import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'

const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url))
const WebSocket = requireBackend('ws')
const output = resolve('tmp/landing-presentation-qa')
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

  const stats=JSON.parse(await readFile(new URL('../src/components/landing/catalogStats.json',import.meta.url),'utf8'))
  const expected=['top','intro','inside','tour-dashboard','tour-ielts','tour-sat','tour-admission','tour-vocabulary','tour-speaking-zone','voices','plans','faq']
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false})
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('profai-language',new URL(location.href).searchParams.get('qaLang')||'en');localStorage.setItem('profai-language-source','user');localStorage.setItem('ivygoo:companion:v2',JSON.stringify({installed:true,audiences:{}}));sessionStorage.setItem('smarttest-launch-gift-guest-seen','1')}catch{}"})
  const base=process.env.LANDING_QA_URL||'http://127.0.0.1:8080'
  await send('Page.navigate',{url:base})
  await until('!!document.querySelector(".lx-cover-next")')
  // This test exercises the landing presentation; suppress the separate timed install invitation.
  await evaluate('localStorage.setItem("ivygoo:companion:v2",JSON.stringify({installed:true,audiences:{}}));document.querySelector(".companion-close")?.click()')
  assert.deepEqual(await evaluate('[...document.querySelectorAll("main > [data-lx-screen]")].map(e=>e.id)'),expected,'Exact chapter order')
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".lx-chapter-chips b")].map(e=>e.textContent)'),['01','02','03','04','05','06'])
  const values=await evaluate('[...document.querySelectorAll(".lx-stat strong")].map(e=>Number(e.textContent.replaceAll(",","")))')
  assert.deepEqual(values,Object.values(stats),'Published statistics match the verified catalog snapshot')
  await evaluate('document.querySelector(".lx-cover-next").click()')
  await until('Math.abs(document.getElementById("intro").getBoundingClientRect().top)<4')
  assert.ok(await evaluate('document.querySelector(".lx-intro-copy").innerText.includes("Your next score.")'),'Cover button opens the requested introduction')
  for(const id of expected.filter(id=>id.startsWith('tour-'))){
    await evaluate('document.querySelector('+JSON.stringify('.lx-chapter-chips a[href="#'+id+'"]')+').click()')
    await until('Math.abs(document.getElementById('+JSON.stringify(id)+').getBoundingClientRect().top)<4')
    await evaluate('Promise.all([...document.querySelectorAll("#'+id+' img")].map(i=>i.decode())).then(()=>true)')
    const media=await evaluate('[...document.querySelectorAll("#'+id+' img")].map(i=>({src:i.currentSrc,width:i.naturalWidth,height:i.naturalHeight}))')
    assert.equal(media.length,2,id+' laptop and phone')
    assert.deepEqual([media[1].width,media[1].height],[780,1688],id+' uses a real responsive mobile capture at 2x resolution')
    assert.ok(media[0].width>=1500,id+' full-resolution desktop capture')
    await evaluate('document.querySelectorAll("#'+id+' .lx-product-points button")[3].focus()')
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'})
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
    assert.equal(await evaluate('document.querySelectorAll("#'+id+' .lx-product-points button")[3].getAttribute("aria-expanded")'),'true',id+' keyboard explanation')
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),id+' no overflow')
    const shot=await send('Page.captureScreenshot',{format:'png'})
    await writeFile(join(output,id+'-desktop.png'),Buffer.from(shot.data,'base64'))
  }
  await evaluate('document.querySelector("#tour-ielts .lx-phone-screen").click()')
  await until('!!document.querySelector(".lx-device-dialog[open]")')
  assert.equal(await evaluate('document.querySelector(".lx-device-dialog img").getAttribute("src")'),'/assets/landing/devices/ielts-reading-phone.jpg','Phone opens its full-resolution Reading preview')
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await until('!document.querySelector(".lx-device-dialog[open]")')
  assert.ok(await evaluate('document.activeElement.matches("#tour-ielts .lx-phone-screen")'),'Closing the preview restores keyboard focus')
  assert.equal(await evaluate('document.body.style.overflow'),'','Preview releases page scrolling')
  for(const [width,height]of [[1920,1080],[1024,768],[768,1024],[390,844],[320,740]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600})
    for(const id of ['intro','inside','tour-ielts','tour-speaking-zone','plans','faq']){
      await evaluate('document.getElementById('+JSON.stringify(id)+').scrollIntoView()')
      await new Promise(r=>setTimeout(r,100))
      assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),id+' fits '+width)
    }
    await evaluate('document.getElementById("tour-ielts").scrollIntoView()')
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:await evaluate('document.getElementById("tour-ielts").getBoundingClientRect().top+scrollY'),width,height:Math.ceil(await evaluate('document.getElementById("tour-ielts").getBoundingClientRect().height')),scale:1}})
    await writeFile(join(output,'ielts-'+width+'.png'),Buffer.from(shot.data,'base64'))
  }
  await evaluate('document.getElementById("faq").scrollIntoView();document.getElementById("landing-faq-question-1").click()')
  assert.equal(await evaluate('document.getElementById("landing-faq-question-1").getAttribute("aria-expanded")'),'true','FAQ preserved and functional')
  assert.ok(await evaluate('!!document.querySelector("#voices .landing-reviews-section")'),'Comments preserved')
  assert.ok(await evaluate('document.querySelectorAll("#plans .billing-plan").length>=3'),'Pricing preserved')
  await evaluate('document.querySelectorAll("#plans .billing-segment button")[1].click()')
  assert.equal(await evaluate('document.querySelectorAll("#plans .billing-segment button")[1].getAttribute("aria-pressed")'),'true','Pricing duration control works')
  for(const language of ['uz','ru']){
    await send('Page.navigate',{url:base+'/?qaLang='+language})
    await until('!!document.querySelector(".lx-cover-next")')
    for(const id of ['intro','inside','tour-ielts','tour-admission','tour-speaking-zone']){
      await evaluate('document.getElementById('+JSON.stringify(id)+').scrollIntoView()')
      assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),language+' '+id+' fits 320px')
    }
  }
  assert.equal(errors.length,0,JSON.stringify(errors))
  console.log('PASS: cover-to-intro scroll; exact section order; six numbered chapters; live catalog statistics; real laptop/phone captures; keyboard explanations; five responsive sizes; Uzbek/Russian layouts; comments, pricing and FAQ.')
}finally{socket?.close();browser.kill()}
