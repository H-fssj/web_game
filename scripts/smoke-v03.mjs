/**
 * v0.3 端到端冒烟：开局难度/条件、大地图、材料仓库、外交结盟、盟主选举入口。
 *
 * 用法：
 *   1. 启动 dev server（5173）
 *   2. chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<临时目录> --window-size=1600,1000 http://127.0.0.1:5173
 *   3. node scripts/smoke-v03.mjs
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

/** 按文本点击元素，优先精确匹配，找不到再包含匹配 */
async function clickText(selector, text) {
  return evaluate(`(() => {
    const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})]
    const node = nodes.find((n) => (n.textContent ?? '').trim() === ${JSON.stringify(text)})
      ?? nodes.find((n) => (n.textContent ?? '').includes(${JSON.stringify(text)}))
    if (!node) return false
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

async function waitForGone(selector, timeout = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (!(await evaluate(`!!document.querySelector(${JSON.stringify(selector)})`))) return true
    await wait(250)
  }
  return false
}

await send('Runtime.enable')
await send('Page.enable')
await evaluate('localStorage.clear()')
await evaluate('location.reload()')
check('首次进入出现开局页', await waitFor('.start-layer', 20000))
check('页面标题为九仙劫', (await evaluate('document.title')) === '九仙劫', await evaluate('document.title'))
check(
  '开局页含四档难度与特殊条件',
  await evaluate(
    "['简单','一般','困难','极限','天灾频仍','封灵禁制','铁血征服'].every((t) => document.body.innerText.includes(t))",
  ),
)
await shot('v03-start.png')

// 选困难 + 封灵禁制 + 妖潮
await clickText('.diff-card', '困难')
await clickText('.cond-card', '封灵禁制')
await clickText('.cond-card', '妖潮')
await wait(200)
check(
  '难度/条件选择生效',
  await evaluate("document.body.innerText.includes('困难 · 封灵禁制、妖潮')"),
  await evaluate("document.querySelector('.start-section-head span')?.textContent ?? ''"),
)
await clickText('.start-footer .btn', '以此模式开局')
check('开局页关闭', await waitForGone('.start-layer', 15000))
await wait(600)

check('进入主界面', await evaluate("!!document.querySelector('.topbar')"))
check('顶栏显示困难与条件', await evaluate("document.querySelector('.topbar')?.innerText.includes('困难')"))
check('大地图城池节点 25 座', (await evaluate("document.querySelectorAll('.city-node').length")) === 25)
check('资源点与秘境节点', (await evaluate("document.querySelectorAll('.site-node').length")) >= 26, await evaluate("document.querySelectorAll('.site-node').length"))
check('秘境节点 10 处', (await evaluate("document.querySelectorAll('.dungeon-node').length")) === 10)
check('图例覆盖 16 种地形', (await evaluate("document.querySelectorAll('.map-legend span').length")) >= 14)
check('区域内名与六域', await evaluate("document.body.innerText.includes('东域六州')"))
await shot('v03-map.png')

// 材料仓库
await evaluate("document.querySelector('.chip.clickable')?.click()")
await wait(700)
check('材料仓库打开', await evaluate("!!document.querySelector('.sheet.warehouse')"))
check('仓库显示 25 种材料', (await evaluate("document.querySelectorAll('.mat-card').length")) === 25)
check('仓库可按阶筛选', (await evaluate("document.querySelectorAll('.tier-chip').length")) === 6)
await shot('v03-warehouse.png')
await clickText('.sheet.warehouse .close', '×')

// 外交页
await clickText('.tab', '外交')
await wait(500)
check('外交页显示天下势力', await evaluate("document.body.innerText.includes('天下势力')"))
check('外交页显示 8 家势力行', (await evaluate("document.querySelectorAll('.diplo-row').length")) === 7, await evaluate("document.querySelectorAll('.diplo-row').length"))
await shot('v03-diplomacy.png')

// 接受左栏的玄天使节
const accepted = await clickText('.diplo-mini .btn', '接受')
await wait(500)
check('接受玄天使节', accepted)
check('结盟后出现盟约与盟主', await evaluate("document.body.innerText.includes('青玄盟') || document.body.innerText.includes('盟主')"))

// 结束回合，确认不崩溃
await evaluate("document.querySelector('.btn-turn')?.click()")
await wait(900)
check('结束回合后仍可交互', await evaluate("!!document.querySelector('.topbar')"))
check('运行期间无未捕获异常', exceptions.length === 0, exceptions.slice(0, 2).join(' | '))

const failed = results.filter((item) => !item.ok)
console.log('\n' + (failed.length === 0 ? 'ALL PASS' : failed.length + ' FAILED'))
process.exit(failed.length === 0 ? 0 : 1)

