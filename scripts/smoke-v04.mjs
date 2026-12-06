/**
 * v0.4 端到端冒烟：战争迷雾、城池邪祭区块、建筑上限、调兵与密战面板。
 *
 * 用法：
 *   1. 启动 dev server（5173）
 *   2. chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<临时目录> --window-size=1600,1000 http://127.0.0.1:5173
 *   3. node scripts/smoke-v04.mjs
 */
import { writeFileSync } from 'node:fs'

const BASE = 'http://127.0.0.1:9222'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const targets = await (await fetch(BASE + '/json')).json()
const page = targets.find((target) => target.type === 'page' && target.url.includes('5173'))
if (!page) throw new Error('没有找到游戏页面，请确认 Chrome 已打开 http://127.0.0.1:5173')

const socket = new WebSocket(page.webSocketDebuggerUrl)
let seq = 0
const pending = new Map()
const exceptions = []
socket.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
    return
  }
  if (message.method === 'Runtime.exceptionThrown') {
    exceptions.push(JSON.stringify(message.params.exceptionDetails.exception ?? message.params))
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

async function shot(name) {
  const image = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync('docs/screenshots/' + name, Buffer.from(image.result.data, 'base64'))
}

const results = []
const check = (name, ok, detail) => {
  results.push({ name, ok, detail })
  console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : ''))
}

async function clickText(selector, text) {
  return evaluate(`(() => {
    const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})]
    const node = nodes.find((n) => (n.textContent ?? '').trim() === ${JSON.stringify(text)})
      ?? nodes.find((n) => (n.textContent ?? '').includes(${JSON.stringify(text)}))
    if (!node || node.disabled) return false
    node.click()
    return true
  })()`)
}

async function waitFor(selector, timeout = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`)) return true
    await wait(250)
  }
  return false
}

async function realClick(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await wait(50)
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await wait(400)
}

async function clickOwnCity() {
  const target = await evaluate(`(() => {
    const node = [...document.querySelectorAll('.city-node')].find((n) => (n.querySelector('title')?.textContent ?? '').includes('青玄宗'))
    if (!node) return null
    const rect = node.getBoundingClientRect()
    return { name: (node.querySelector('title')?.textContent ?? '').split(' · ')[0], x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  })()`)
  if (!target) return null
  await realClick(target.x, target.y)
  return target
}

await send('Runtime.enable')
await send('Page.enable')
await evaluate('localStorage.clear()')
await evaluate('location.reload()')
await waitFor('.topbar', 20000)
if (await evaluate("!!document.querySelector('.start-layer')")) {
  await clickText('.start-footer .btn', '以此模式开局')
  await wait(1200)
}

check('页面加载', (await evaluate('document.title')) === '九仙劫')
check('顶栏出现九仙/邪祭进度', await evaluate("document.body.innerText.includes('九仙') && document.body.innerText.includes('邪祭')"))
const fog = await evaluate(`({ fog: document.querySelectorAll('.map-fog polygon').length, cities: document.querySelectorAll('.city-node').length })`)
check('地图渲染战争迷雾', fog.fog > 100, JSON.stringify(fog))
check('地图仍保留 25 座城可点击', fog.cities === 25, String(fog.cities))
check('左栏显示迷雾探明统计', await evaluate("document.querySelector('.left')?.innerText.includes('迷雾探明') === true"))
await shot('v04-map.png')

check('点击己方城池进入城池面板', !!(await clickOwnCity()) && (await waitFor('.sheet.city')))
check('城池面板出现邪祭区块', await evaluate("document.querySelector('.sheet.city')?.innerText.includes('邪祭 · 血祀') === true"))
check('城池面板出现调兵入口', await evaluate("document.querySelector('.sheet.city')?.innerText.includes('调兵 · 驰援友城') === true"))
check('城池面板出现密战入口', await evaluate("document.querySelector('.sheet.city')?.innerText.includes('密战') === true"))
await shot('v04-city.png')

const reinforceOpened = await clickText('.sheet.city .btn', '调兵 · 驰援友城')
check('调兵面板打开', reinforceOpened && (await waitFor('.sheet.reinforce')))
check('调兵目标只列本宗城池', await evaluate("document.querySelectorAll('.sheet.reinforce .target-row').length > 0 && !document.querySelector('.sheet.reinforce')?.innerText.includes('赤霄')"))
await shot('v04-reinforce.png')
await evaluate("document.querySelector('.sheet.reinforce .sheet-head .close')?.click()")
await wait(400)
await clickOwnCity()
await waitFor('.sheet.city')

const covertOpened = await clickText('.sheet.city .btn', '密战')
check('密战面板打开', covertOpened && (await waitFor('.sheet.covert')))
check('密战含刺杀/单挑切换', await evaluate("document.querySelector('.sheet.covert')?.innerText.includes('刺杀') && document.querySelector('.sheet.covert')?.innerText.includes('单挑')"))
await shot('v04-covert.png')
await evaluate("document.querySelector('.sheet.covert .sheet-head .close')?.click()")
await wait(400)
await clickOwnCity()
await waitFor('.sheet.city')

const buildingOpened = await evaluate(`(() => {
  const b = document.querySelector('.sheet.city .bld')
  if (!b || b.disabled) return false
  b.click()
  return true
})()`)
await wait(300)
check('建筑升级层显示等级上限', buildingOpened && (await evaluate("document.querySelector('.picker')?.innerText.includes('上限 Lv.') === true")))
await evaluate("document.querySelector('.picker-head .close')?.click()")
await evaluate("document.querySelector('.sheet.city .sheet-head .close')?.click()")
await wait(300)

await evaluate("document.querySelector('.btn-turn')?.click()")
await wait(900)
check('结束回合后仍可交互', await evaluate("!!document.querySelector('.topbar')"))
check('运行期间无未捕获异常', exceptions.length === 0, exceptions.slice(0, 2).join(' | '))

const failed = results.filter((item) => !item.ok)
console.log('\n' + (failed.length === 0 ? 'ALL PASS' : failed.length + ' FAILED'))
process.exit(failed.length === 0 ? 0 : 1)
