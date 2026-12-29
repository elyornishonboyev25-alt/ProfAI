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
const directory = await mkdtemp(join(tmpdir(), 'profai-reference-exam-'))
const bundle = await build({ stdin: { contents: "import * as fixture from './scripts/tests/reference-exam-browser'; window.fixture=fixture;", loader: 'tsx', resolveDir: process.cwd() }, bundle: true, write: false, outfile: 'reference.js', format: 'iife', tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' }, loader: { '.jpg': 'dataurl', '.png': 'dataurl' } })
const css = (await postcss([tailwindcss()]).process(await readFile('src/index.css', 'utf8'), { from: 'src/index.css' })).css + '\n' + await readFile('src/styles/ielts-exam-workspace.css', 'utf8') + '\n' + bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n')
// Silent PCM is only a media lifecycle fixture; no external audio is needed.
const audio = Buffer.alloc(44 + 8000 * 240, 128)
audio.write('RIFF'); audio.writeUInt32LE(audio.length - 8, 4); audio.write('WAVEfmt ', 8); audio.writeUInt32LE(16, 16)
audio.writeUInt16LE(1, 20); audio.writeUInt16LE(1, 22); audio.writeUInt32LE(8000, 24); audio.writeUInt32LE(8000, 28)
audio.writeUInt16LE(1, 32); audio.writeUInt16LE(8, 34); audio.write('data', 36); audio.writeUInt32LE(audio.length - 44, 40)
const server = createServer((req, res) => {
  if (req.url === '/fixture-audio.wav') {
    res.setHeader('Content-Type', 'audio/wav'); res.setHeader('Accept-Ranges', 'bytes')
    const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/)
    if (range) {
      const start = Number(range[1]), end = Math.min(audio.length - 1, range[2] ? Number(range[2]) : audio.length - 1)
      res.statusCode = 206; res.setHeader('Content-Range', `bytes ${start}-${end}/${audio.length}`)
      res.setHeader('Content-Length', end - start + 1); res.end(audio.subarray(start, end + 1))
    } else { res.setHeader('Content-Length', audio.length); res.end(audio) }
    return
  }
  res.setHeader('Content-Type', req.url === '/fixture.js' ? 'application/javascript' : req.url === '/fixture.css' ? 'text/css' : 'text/html; charset=utf-8')
  res.end(req.url === '/fixture.js' ? bundle.outputFiles.find(file => file.path.endsWith('.js')).text : req.url === '/fixture.css' ? css : '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>')
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const browser = spawn(process.env.READING_TEST_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', '--user-data-dir=' + directory, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
const exited = new Promise(resolve => { browser.once('exit', resolve); browser.once('error', resolve) })
let socket
try {
  let port
  for (let i = 0; i < 100; i++) {
    try { port = (await readFile(join(directory, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break } catch { await new Promise(resolve => setTimeout(resolve, 100)) }
  }
  assert.ok(port, 'Set READING_TEST_BROWSER to an installed Chromium browser')
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl)
  await new Promise(resolve => socket.once('open', resolve))
  let serial = 0
  const pending = new Map(), exceptions = []
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++serial, timeout = setTimeout(() => { pending.delete(id); reject(Error(method)) }, 30000)
    pending.set(id, { resolve, reject, timeout }); socket.send(JSON.stringify({ id, method, params }))
  })
  socket.on('message', data => {
    const message = JSON.parse(data), call = pending.get(message.id)
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails)
    if (!call) return
    clearTimeout(call.timeout); pending.delete(message.id)
    if (message.error) call.reject(message.error); else call.resolve(message.result)
  })
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }).catch(error => { throw Error(`${expression}: ${JSON.stringify(error)}`) })
    assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const until = async expression => {
    for (let i = 0; i < 100; i++) { if (await evaluate(`Boolean(${expression})`)) return; await new Promise(resolve => setTimeout(resolve, 50)) }
    throw Error(`Timed out: ${expression}`)
  }
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}` })
  await until('window.fixture')
  await evaluate("fixture.mount('reading', 'practice')")
  await until('document.querySelector("#reading-passage-pane")')
  assert.equal(await evaluate('document.querySelector(".reading-reference-candidate strong").textContent'), 'Erkin Test Taker')
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#reading-questions-pane section")).borderTopWidth'), '0px')
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".ielts-statement-options")).gridTemplateColumns.split(" ").length'), 1)
  await click('.ielts-statement-options button')
  assert.equal(await evaluate('document.querySelector(".ielts-statement-options button").getAttribute("aria-pressed")'), 'true')
  await until('getComputedStyle(document.querySelector(".ielts-statement-options button")).backgroundColor === "rgb(228, 228, 228)"')
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".ielts-statement-options button")).backgroundColor'), 'rgb(228, 228, 228)')
  await evaluate('fixture.select(10, 45)')
  await until('document.querySelector("[data-reading-selection-toolbar]")')
  await click('[data-reading-selection-toolbar] button')
  await until('document.querySelector("#reading-passage-pane .ielts-highlight")')
  await evaluate('fixture.select(20, 65)')
  await until('document.querySelector("[data-reading-selection-toolbar]")')
  await click('[data-reading-selection-toolbar] button')
  assert.equal(await evaluate('document.querySelectorAll(".ielts-highlight .ielts-highlight").length'), 0, 'Overlapping highlights merge')
  await evaluate('fixture.select(70, 80, true)')
  await until('document.querySelector("[data-reading-selection-toolbar]")')
  await click('[data-reading-selection-toolbar] button')
  assert.equal(await evaluate('document.querySelector("#reading-questions-pane .ielts-highlight")'), null, 'Cross-pane drag is clipped to its origin')
  const elapsed = await evaluate('(async()=>{const start=performance.now();fixture.annotateBurst();await new Promise(resolve=>setTimeout(resolve,220));window.dispatchEvent(new Event("pagehide"));return performance.now()-start})()')
  assert.ok(elapsed < 1500, `150 annotation fragments stay responsive (${Math.round(elapsed)}ms including debounce)`)
  assert.ok(await evaluate('fixture.annotations()[0].length >= 150'))
  console.log(`PASS: native selection, overlap merge, cross-pane clipping and 150 persisted highlight fragments (${Math.round(elapsed)}ms)`)
  await evaluate("fixture.unmount();localStorage.clear();fixture.mount('reading', 'practice')")
  await until('document.querySelector("#reading-passage-pane")')
  const screenshot = async name => {
    const image = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(directory, name), Buffer.from(image.data, 'base64'))
    if (process.env.EXAM_SCREENSHOT_DIR) {
      await mkdir(process.env.EXAM_SCREENSHOT_DIR, { recursive: true })
      await writeFile(join(process.env.EXAM_SCREENSHOT_DIR, name), Buffer.from(image.data, 'base64'))
    }
  }
  await screenshot('reading-desktop.png')
  for (const [width, height] of [[1500, 950], [1024, 768], [768, 1024], [390, 844], [320, 740]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 640 })
    await new Promise(resolve => setTimeout(resolve, 100))
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `No page overflow at ${width}px`)
    assert.equal(await evaluate('(()=>{const r=document.querySelector(".reading-reference-footer").getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>=0})()'), true, `Footer stays visible at ${width}px`)
    assert.equal(await evaluate('document.querySelector("#reading-questions-pane").clientHeight > 80'), true, `Questions remain usable at ${width}px`)
  }
  await screenshot('reading-mobile.png')
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false })
  await evaluate("fixture.mount('reading-full', 'simulation', 300)")
  await until('document.querySelector(".reading-reference-timer[data-urgent=true]")')
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".reading-reference-timer")).backgroundColor'), 'rgb(255, 240, 240)')
  await evaluate("fixture.mount('reading-full', 'simulation', 3600)")
  await until('document.querySelector(".reading-reference-timer[data-urgent=false]")')
  assert.equal(await evaluate('document.querySelector(".reading-reference-timer").textContent.includes("60:00")'), true)
  await evaluate("fixture.mount('listening', 'practice')")
  await until('document.querySelector("audio")?.duration === 240')
  await click('[data-ielts-ready=Listening] .ielts-ready__start')
  await until('document.querySelector(".reading-reference-audio-status").textContent.includes("Audio playing")')
  await until('!document.querySelector("[data-ielts-ready=Listening]")')
  assert.ok(await evaluate(`Boolean(document.querySelector('[aria-label="Practice audio controls"]'))`))
  await until(`!document.querySelector('[aria-label="Forward 5 seconds"]').disabled`)
  await click('[aria-label="Forward 5 seconds"]')
  await until('document.querySelector("audio").currentTime >= 5')
  await screenshot('listening-desktop.png')
  await evaluate('document.querySelector("audio").dispatchEvent(new Event("ended"))')
  await until('document.querySelector(".reading-reference-listening-clock[data-urgent=true]")')
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".reading-reference-listening-clock")).borderTopColor'), 'rgb(232, 117, 117)')
  await evaluate("fixture.mount('listening', 'simulation')")
  await until('document.querySelector("audio")')
  assert.equal(await evaluate(`document.querySelector('[aria-label="Practice audio controls"]') === null`), true)
  await evaluate("fixture.mount('map', 'practice')")
  await until('document.querySelector("svg.source-map-image path")')
  await click('[data-ielts-ready=Listening] .ielts-ready__start')
  await until('!document.querySelector("[data-ielts-ready=Listening]")')
  await evaluate('document.querySelector(".source-map").scrollIntoView({block:"start"})')
  const geometry = await evaluate('[...document.querySelectorAll("svg.source-map-image path")].map(path=>path.getAttribute("d")).join("|")')
  assert.ok(geometry.length > 100)
  await evaluate('(()=>{const input=document.querySelector("[data-map-question]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"library");input.dispatchEvent(new Event("input",{bubbles:true}));window.dispatchEvent(new Event("pagehide"))})()')
  assert.ok(await evaluate('Object.values(fixture.saved().answers).includes("library")'))
  assert.ok(await evaluate(`[...document.querySelectorAll("svg.source-map-image path")].map(path=>path.getAttribute("d")).join("|") === ${JSON.stringify(geometry)}`), 'Answering preserves the original SVG paths')
  await screenshot('listening-map.png')
  await evaluate('fixture.unmount()')
  assert.deepEqual(exceptions, [], 'No runtime errors')
  console.log('PASS: five viewport sizes, real candidate name, 60-minute Reading clock, warning colors, practice-only transport, final 2-minute review and unchanged SVG map geometry')
  if (process.env.EXAM_SCREENSHOT_DIR) {
    const { mkdir, copyFile } = await import('node:fs/promises')
    await mkdir(process.env.EXAM_SCREENSHOT_DIR, { recursive: true })
    for (const name of ['reading-desktop.png', 'reading-mobile.png', 'listening-desktop.png', 'listening-map.png']) await copyFile(join(directory, name), join(process.env.EXAM_SCREENSHOT_DIR, name))
  }
} finally {
  if (socket?.readyState === WebSocket.OPEN) { socket.send(JSON.stringify({ id: 999999, method: 'Browser.close' })); await new Promise(resolve => setTimeout(resolve, 500)) }
  socket?.close(); browser.kill()
  await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 3000))])
  await new Promise(resolve => server.close(resolve))
  assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep))
  await rm(directory, { recursive: true, force: true, maxRetries: 15, retryDelay: 200 })
}
