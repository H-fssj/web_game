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

/**
 * 用 CDP 真实鼠标事件点击（而不是 dispatchEvent 合成 click）。
 * 合成 click 会绕过指针捕获与命中测试，测不出「点了没反应」这类问题。
 */
async function realClick(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await wait(50)
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await wait(400)
}

/** 选一个城池节点，真实点击它的屏幕中心；own=true 找己方，false 找非己方 */
async function clickCityNode(own) {
  const target = await evaluate(`(() => {
    const node = [...document.querySelectorAll('.city-node')].find((n) => {
      const title = n.querySelector('title')?.textContent ?? ''
      return ${own ? "title.includes('青玄宗')" : "!title.includes('青玄宗')"}
    })
    if (!node) return null
    const rect = node.getBoundingClientRect()
    return {
      name: (node.querySelector('title')?.textContent ?? '').split(' · ')[0],
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    }
  })()`)
  if (!target) return null
  await realClick(target.x, target.y)
  return target.name
}

await wait(1200)
// 首次进入会先显示开局页；点默认模式开局
if (await evaluate("!!document.querySelector('.start-layer')")) {
  await evaluate("document.querySelector('.start-footer .btn')?.click()")
  await wait(900)
}
check('页面已加载', (await evaluate('document.title')) === '九仙劫', await evaluate('document.title'))

const turnBefore = await evaluate("document.querySelector('.turninfo')?.textContent ?? ''")
await evaluate("document.querySelector('.btn-turn')?.click()")
await wait(500)
const turnAfter = await evaluate("document.querySelector('.turninfo')?.textContent ?? ''")
check('结束回合推进一年', turnAfter.includes('回合') && turnAfter !== turnBefore, turnBefore.trim() + ' → ' + turnAfter.trim())

// 己方城池：真实点击节点直接进入城池面板
const ownName = await clickCityNode(true)
const cityHead = await evaluate("document.querySelector('.right .cityhead .big')?.textContent ?? ''")
check('点击己方城池后右栏显示城池', !!ownName && cityHead === ownName, cityHead)
const sheetTitle = await evaluate("document.querySelector('.sheet.city .sheet-head .tt')?.textContent ?? ''")
check('点击己方城池直接进入城池面板', sheetTitle.length > 0 && sheetTitle === cityHead, sheetTitle)

const buildings = await evaluate("document.querySelectorAll('.sheet.city .bld').length")
check('城池面板渲染建筑', buildings > 0, buildings + ' 个')

await evaluate("document.querySelector('.sheet.city .sheet-head .close')?.click()")
await wait(250)

// 非己方城池：右栏敌情 + 出征，不打开城池面板
const enemyName = await clickCityNode(false)
const intel = await evaluate(`(() => {
  const right = document.querySelector('.right')
  const text = right?.innerText ?? ''
  return {
    sheet: !!document.querySelector('.sheet.city'),
    head: right?.querySelector('.cityhead .big')?.textContent ?? '',
    route: text.includes('进军路线'),
    attack: [...(right?.querySelectorAll('.btn') ?? [])].some((b) => b.textContent.trim() === '出征'),
  }
})()`)
check(
  '点击非己方城池显示敌情与出征',
  !!enemyName && !intel.sheet && intel.head === enemyName && intel.route && intel.attack,
  intel.head,
)

const attackOpened = await evaluate(`(() => {
  const btn = [...document.querySelectorAll('.right .btn')].find((b) => b.textContent.trim() === '出征')
  if (!btn || btn.disabled) return false
  btn.click()
  return true
})()`)
await wait(450)
const picked = await evaluate("document.querySelector('.sheet.attack .target-row.on .nm')?.textContent ?? ''")
check('敌城出征预选目标城', attackOpened && picked === intel.head, intel.head + ' → ' + picked)
await evaluate("document.querySelector('.sheet.attack .sheet-head .close')?.click()")
await wait(250)

// 拖拽平移：放大后拖动应改变视野，且不误开城池面板（回归：拖动才捕获指针）
const viewBoxBefore = await evaluate("document.querySelector('.hexmap-host svg')?.getAttribute('viewBox')")
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 500, deltaX: 0, deltaY: -600 })
await wait(300)
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y: 500, button: 'none' })
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 500, button: 'left', buttons: 1, clickCount: 1 })
for (let step = 1; step <= 6; step++) {
  await send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: 700 - step * 20,
    y: 500 - step * 12,
    button: 'left',
    buttons: 1,
  })
  await wait(20)
}
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 580, y: 428, button: 'left', buttons: 0, clickCount: 1 })
await wait(350)
const viewBoxAfter = await evaluate("document.querySelector('.hexmap-host svg')?.getAttribute('viewBox')")
const dragSheet = await evaluate("!!document.querySelector('.sheet.city')")
check('拖拽平移地图且不误开城池面板', viewBoxBefore !== viewBoxAfter && !dragSheet, (viewBoxAfter ?? '').slice(0, 28))

const shot = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('screenshots/smoke.png', Buffer.from(shot.result.data, 'base64'))
check('截图已保存', true, 'screenshots/smoke.png')

const failed = results.filter((result) => !result.ok)
console.log('\n' + (failed.length === 0 ? '冒烟测试通过' : failed.length + ' 项失败'))
process.exit(failed.length === 0 ? 0 : 1)
