/**
 * v0.6 端到端冒烟：挑战/无尽模式、12 域 66 城地图、仓库新品类、坊市秘宝、
 * 宗门国策、功法档案、军团补给 / 截粮道。
 *
 * 用法：
 *   1. 启动 dev server（5173）
 *   2. chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<临时目录> --window-size=1600,1000 http://127.0.0.1:5173
 *   3. node scripts/smoke-v06.mjs
 */
import { writeFileSync } from 'node:fs'

const DEBUG_PORT = process.env.SMOKE_DEBUG_PORT ?? '9222'
const APP_PORT = process.env.SMOKE_APP_PORT ?? '5173'
const BASE = 'http://127.0.0.1:' + DEBUG_PORT
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const targets = await (await fetch(BASE + '/json')).json()
const page = targets.find((target) => target.type === 'page' && target.url.includes(APP_PORT))
if (!page) throw new Error('没有找到游戏页面，请确认 Chrome 已打开 http://127.0.0.1:' + APP_PORT)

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
  const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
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
  await wait(500)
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
await waitFor('.topbar', 40000)
try {
  await evaluate('localStorage.clear()')
} catch {
  /* 隐私模式 / 导航中可能拒绝访问；忽略即可 */
}
await evaluate('location.reload()')
await waitFor('.topbar', 40000)
if (await evaluate("!!document.querySelector('.start-layer')")) {
  check('开局页出现挑战 / 无尽两种模式', await evaluate("document.querySelector('.start-layer')?.innerText.includes('无尽模式') === true"))
  await clickText('.start-layer .diff-card', '无尽模式')
  await clickText('.start-footer .btn', '以此模式开局')
  await wait(1200)
}

check('页面加载', (await evaluate('document.title')) === '九仙劫')
check('顶栏显示无尽模式', await evaluate("document.querySelector('.topbar')?.innerText.includes('无尽模式') === true"))
check(
  '顶栏出现仓库与六线胜利进度',
  await evaluate("(() => { const t=document.body.innerText; return t.includes('仓库') && t.includes('飞升') && t.includes('民心') && t.includes('邪祭') })()"),
)
const map = await evaluate(`({
  cities: document.querySelectorAll('.city-node').length,
  terrainImages: document.querySelectorAll('.hexmap-host svg > image').length,
  fogImages: document.querySelectorAll('image.map-fog').length,
  supplies: document.querySelectorAll('.map-supply polyline').length,
})`)
check('十二域地图渲染 66 座城', map.cities === 66, JSON.stringify(map))
check('地形 / 迷雾使用离屏 canvas 图层', map.terrainImages >= 1 && map.fogImages >= 1, JSON.stringify(map))
check('左栏出现宗门权斗与国策', await evaluate("(() => { const t=document.querySelector('.left')?.innerText ?? ''; return t.includes('宗门权斗') && t.includes('当行国策') })()"))
await shot('v06-map.png')

check('点击己方城池进入城池面板', !!(await clickOwnCity()) && (await waitFor('.sheet.city')))
check(
  '城池面板显示符堂 / 藏经阁建造项',
  await evaluate("(() => { const t=document.querySelector('.sheet.city')?.innerText ?? ''; return t.includes('符堂') && t.includes('藏经阁') })()"),
)

const openedChar = await evaluate(`(() => {
  const row = document.querySelector('.sheet.city .unitline')
  if (!row) return false
  row.click()
  return true
})()`)
check('从驻军名册打开修士档案', openedChar && (await waitFor('.sheet.character')))
check(
  '修士档案包含功法区与五个装备槽',
  await evaluate("(() => { const t=document.querySelector('.sheet.character')?.innerText ?? ''; return t.includes('功法') && t.includes('符箓') && t.includes('法宝') })()"),
)
await shot('v06-character.png')
await evaluate("document.querySelector('.sheet.character .sheet-head .close')?.click()")
await wait(250)
await evaluate("document.querySelector('.sheet.city .sheet-head .close')?.click()")
await wait(250)

const warehouseOpened = await evaluate("(() => { const n=document.querySelector('.chip.clickable'); if(!n) return false; n.click(); return true })()")
check('顶栏仓库入口打开统一仓库', warehouseOpened && (await waitFor('.sheet.warehouse')))
check(
  '仓库包含符箓 / 法宝 / 功法书品类',
  await evaluate("(() => { const t=document.querySelector('.sheet.warehouse')?.innerText ?? ''; return t.includes('符箓') && t.includes('法宝') && t.includes('功法书') })()"),
)
check('仓库有坊市秘宝阁', await evaluate("!!document.querySelector('.warehouse-treasure')"))
await clickText('.sheet.warehouse .tab', '符箓')
await wait(250)
check('符箓品类已开放（不再显示预留说明）', await evaluate("document.querySelector('.sheet.warehouse')?.innerText.includes('预留') !== true"))
await shot('v06-warehouse.png')
await evaluate("document.querySelector('.sheet.warehouse .sheet-head .close')?.click()")
await wait(250)

const sectOpened = await clickText('.left .btn', '打开宗门权斗')
check('宗门权斗面板打开', sectOpened && (await waitFor('.sheet.sect')))
const policyCount = await evaluate("document.querySelectorAll('.sheet.sect .policy-card').length")
check('宗门面板列出六条国策', policyCount === 6, String(policyCount))
const enacted = await evaluate(`(() => {
  const cards = [...document.querySelectorAll('.sheet.sect .policy-card')]
  const card = cards.find((n) => (n.textContent ?? '').includes('清修令'))
  const btn = card?.querySelector('button')
  if (!btn || btn.disabled) return false
  btn.click()
  return true
})()`)
await wait(400)
check('可颁布国策并进入施行中', enacted && (await evaluate("document.querySelectorAll('.sheet.sect .policy-card.on').length === 1")))
await shot('v06-sect.png')
await evaluate("document.querySelector('.sheet.sect .sheet-head .close')?.click()")
await wait(250)

// 派一支驰援军团，验证军团补给 / 截粮道面板
check('再次打开己方城池', !!(await clickOwnCity()) && (await waitFor('.sheet.city')))
const reinforceOpened = await clickText('.sheet.city .btn', '调兵 · 驰援友城')
check('调兵面板打开', reinforceOpened && (await waitFor('.sheet.reinforce')))
const sent = await evaluate(`(() => {
  const b = document.querySelector('.sheet.reinforce .bigbtn.gold')
  if (!b || b.disabled) return false
  b.click()
  return true
})()`)
await wait(600)
check('调兵发兵成功', sent && !(await evaluate("!!document.querySelector('.sheet.reinforce')")))
const legionOpened = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.left .listitem.clickable')]
  const row = rows.find((n) => (n.textContent ?? '').includes('军团'))
  if (!row) return false
  row.click()
  return true
})()`)
check('军团指令面板打开', legionOpened && (await waitFor('.sheet.legion')))
check(
  '军团面板含补给线与截粮道',
  await evaluate("(() => { const t=document.querySelector('.sheet.legion')?.innerText ?? ''; return t.includes('补给') && t.includes('截粮道') && t.includes('补给城') })()"),
)
await shot('v06-legion.png')
await evaluate("document.querySelector('.sheet.legion .sheet-head .close')?.click()")
await wait(250)

await evaluate("document.querySelector('.btn-turn')?.click()")
await wait(1200)
check('结束回合后仍可交互', await evaluate("!!document.querySelector('.topbar')"))
check('运行期间无未捕获异常', exceptions.length === 0, exceptions.slice(0, 2).join(' | '))

const failed = results.filter((item) => !item.ok)
console.log('\n' + (failed.length === 0 ? 'ALL PASS' : failed.length + ' FAILED'))
process.exit(failed.length === 0 ? 0 : 1)
