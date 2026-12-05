/**
 * 端到端冒烟测试：用 Chrome DevTools Protocol 真实点击界面。
 * 用法：
 *   1. 先启动 dev server
 *   2. chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<临时目录> http://127.0.0.1:5173
 *   3. node scripts/smoke.mjs
 */
import { writeFileSync } from 'node:fs'

const BASE = 'http://127.0.0.1:9222'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const targets = await (await fetch(BASE + '/json')).json()
const page = targets.find((target) => target.type === 'page')
if (!page) throw new Error('没有找到页面目标，请确认 Chrome 已打开游戏')

const socket = new WebSocket(page.webSocketDebuggerUrl)
let seq = 0
const pending = new Map()
socket.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
  }
}
await new Promise((resolve, reject) => {
  socket.onopen = resolve
  socket.onerror = reject
})

function send(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++seq
    pending.set(id, resolve)
    socket.send(JSON.stringify({ id, method, params }))
  })
}

async function evaluate(expression) {
  const response = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (response.result?.exceptionDetails) {
    throw new Error(JSON.stringify(response.result.exceptionDetails.exception ?? response.result.exceptionDetails))
  }
  return response.result?.result?.value
}

const results = []
const check = (name, ok, detail) => {
  results.push({ name, ok, detail })
  console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : ''))
}

await wait(1200)
check('页面已加载', (await evaluate('document.title')) === '九仙劫', await evaluate('document.title'))

const turnBefore = await evaluate("document.querySelector('.turninfo')?.textContent ?? ''")
await evaluate("document.querySelector('.btn-turn')?.click()")
await wait(500)
const turnAfter = await evaluate("document.querySelector('.turninfo')?.textContent ?? ''")
check('结束回合推进一年', turnAfter.includes('回合') && turnAfter !== turnBefore, turnBefore.trim() + ' → ' + turnAfter.trim())

await evaluate("document.querySelector('.city-node')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))")
await wait(300)
const cityHead = await evaluate("document.querySelector('.right .cityhead .big')?.textContent ?? ''")
check('点击城池后右栏显示城池', cityHead.length > 0, cityHead)

await evaluate(
  "[...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('进入城池'))?.click()",
)
await wait(400)
const sheetTitle = await evaluate("document.querySelector('.sheet.city .sheet-head .tt')?.textContent ?? ''")
check('打开城池面板', sheetTitle.length > 0, sheetTitle)

const buildings = await evaluate("document.querySelectorAll('.sheet.city .bld').length")
check('城池面板渲染建筑', buildings > 0, buildings + ' 个')

const shot = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('screenshots/smoke.png', Buffer.from(shot.result.data, 'base64'))
check('截图已保存', true, 'screenshots/smoke.png')

const failed = results.filter((result) => !result.ok)
console.log('\n' + (failed.length === 0 ? '冒烟测试通过' : failed.length + ' 项失败'))
process.exit(failed.length === 0 ? 0 : 1)
