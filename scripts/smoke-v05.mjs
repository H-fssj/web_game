/**
 * v0.5 端到端冒烟：八域地图、统一仓库、宗门权斗入口、新城池/新势力。
 *
 * 用法：
 *   1. 启动 dev server（5173）
 *   2. chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<临时目录> --window-size=1600,1000 http://127.0.0.1:5173
 *   3. node scripts/smoke-v05.mjs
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
// 首次启动可能仍在导航；先等应用挂载，再清存档，避免在空白 document 上访问 localStorage
await waitFor('.topbar', 40000)
try {
  await evaluate('localStorage.clear()')
} catch {
  /* 隐私模式 / 导航中可能拒绝访问；忽略即可 */
}
await evaluate('location.reload()')
await waitFor('.topbar', 40000)
if (await evaluate("!!document.querySelector('.start-layer')")) {
  await clickText('.start-footer .btn', '以此模式开局')
  await wait(1500)
}

check('页面加载', (await evaluate('document.title')) === '九仙劫')
check(
  '顶栏出现仓库与六线胜利进度',
  await evaluate("(() => { const t=document.body.innerText; return t.includes('仓库') && t.includes('飞升') && t.includes('民心') && t.includes('邪祭') })()"),
)
const map = await evaluate(`({ cities: document.querySelectorAll('.city-node').length, fog: document.querySelectorAll('.map-fog polygon').length })`)
check('八域地图渲染 37 座城', map.cities === 37, JSON.stringify(map))
check('地图仍有战争迷雾', map.fog > 100, String(map.fog))
check('左栏出现宗门权斗', await evaluate("document.querySelector('.left')?.innerText.includes('宗门权斗') === true"))
await shot('v05-map.png')

check('点击己方城池进入城池面板', !!(await clickOwnCity()) && (await waitFor('.sheet.city')))
check('城池面板显示新城池区域/血祭坛', await evaluate("document.querySelector('.sheet.city')?.innerText.includes('血祭坛') || document.querySelector('.sheet.city')?.innerText.includes('邪祭')"))
await evaluate("document.querySelector('.sheet.city .sheet-head .close')?.click()")
await wait(300)

const warehouseOpened = await evaluate("(() => { const n=document.querySelector('.chip.clickable'); if(!n) return false; n.click(); return true })()")
check('顶栏仓库入口打开统一仓库', warehouseOpened && (await waitFor('.sheet.warehouse')))
check(
  '仓库包含材料/丹药/武器/护甲/宝物/符纂',
  await evaluate("(() => { const t=document.querySelector('.sheet.warehouse')?.innerText ?? ''; return t.includes('材料') && t.includes('丹药') && t.includes('武器') && t.includes('护甲') && t.includes('宝物') && t.includes('符纂') })()"),
)
await clickText('.sheet.warehouse .tab', '符纂')
await wait(300)
check('符纂分类显示预留说明', await evaluate("document.querySelector('.sheet.warehouse')?.innerText.includes('预留品类') === true"))
await clickText('.sheet.warehouse .tab', '材料')
await wait(300)
check('材料分类仍可查看材料卡', await evaluate("document.querySelectorAll('.sheet.warehouse .mat-card').length >= 20"))
await shot('v05-warehouse.png')
await evaluate("document.querySelector('.sheet.warehouse .sheet-head .close')?.click()")
await wait(300)

const sectOpened = await clickText('.left .btn', '打开宗门权斗')
check('宗门权斗面板打开', sectOpened && (await waitFor('.sheet.sect')))
check('权斗面板显示三派', await evaluate("(() => { const t=document.querySelector('.sheet.sect')?.innerText ?? ''; return t.includes('剑堂') && t.includes('丹堂') && t.includes('律堂') })()"))
await shot('v05-sect.png')
await evaluate("document.querySelector('.sheet.sect .sheet-head .close')?.click()")
await wait(300)

// 派一支驰援军团，验证军团指令面板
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
check('军团面板含逐格进度与截击姿态', await evaluate("(() => { const t=document.querySelector('.sheet.legion')?.innerText ?? ''; return t.includes('主动截击') && t.includes('剩余') })()"))
await shot('v05-legion.png')
await evaluate("document.querySelector('.sheet.legion .sheet-head .close')?.click()")
await wait(300)

// ---- v0.5.1 列表布局：搜索 / 排序 / 定高滚动 ----
await clickText('.right .tab', '势力')
await wait(400)
const factionList = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下形势'))
  const list = sec?.querySelector('.filterlist')
  const body = list?.querySelector('.filterlist-body')
  const rows = [...(list?.querySelectorAll('.faction-row') ?? [])]
  return {
    exists: !!list,
    tools: !!list?.querySelector('.filterlist-tools'),
    rows: rows.length,
    bodyH: body?.clientHeight ?? 0,
    scrollH: body?.scrollHeight ?? 0,
  }
})()`)
check(
  '天下形势列表定高并带搜索/排序',
  factionList.exists && factionList.tools && factionList.rows === 12 && factionList.bodyH <= 230 && factionList.scrollH > factionList.bodyH,
  JSON.stringify(factionList),
)
const factionTyped = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下形势'))
  const input = sec?.querySelector('.filterlist-search')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, '青玄')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
await wait(300)
const factionHits = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下形势'))
  const rows = [...(sec?.querySelectorAll('.faction-row') ?? [])]
  return {
    count: rows.length,
    name: rows[0]?.querySelector('b')?.textContent ?? '',
    countText: sec?.querySelector('.filterlist-count')?.textContent ?? '',
  }
})()`)
check(
  '天下形势可按名称搜索',
  factionTyped && factionHits.count === 1 && factionHits.name.includes('青玄宗') && factionHits.countText.includes('命中 1 / 12'),
  JSON.stringify(factionHits),
)
const factionSortSet = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下形势'))
  const input = sec?.querySelector('.filterlist-search')
  const select = sec?.querySelector('.filterlist-sort')
  if (!input || !select) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, '')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  select.value = 'name'
  select.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
await wait(300)
const factionNames = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下形势'))
  return [...(sec?.querySelectorAll('.faction-row b') ?? [])].map((node) => (node.textContent ?? '').replace('你', '').trim())
})()`)
const sortedNames = [...factionNames].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
check(
  '天下形势可按名称排序',
  factionSortSet && factionNames.length === 12 && factionNames.join('|') === sortedNames.join('|'),
  factionNames.join('、'),
)
const cityList = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('本宗城池'))
  const list = sec?.querySelector('.filterlist')
  const body = list?.querySelector('.filterlist-body')
  const rows = [...(list?.querySelectorAll('.unitline') ?? [])]
  return {
    tools: !!list?.querySelector('.filterlist-tools'),
    rows: rows.length,
    bodyH: body?.clientHeight ?? 0,
    scrollH: body?.scrollHeight ?? 0,
  }
})()`)
check(
  '本宗城池列表定高并带搜索/排序',
  cityList.tools && cityList.rows === 4 && cityList.bodyH <= 175 && cityList.scrollH <= cityList.bodyH,
  JSON.stringify(cityList),
)
const warehouseGrid = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('仓库'))
  return { cells: sec?.querySelectorAll('.kv-grid .kv').length ?? 0 }
})()`)
check('仓库改为两列紧凑布局', warehouseGrid.cells === 6, JSON.stringify(warehouseGrid))

await clickText('.right .tab', '外交')
await wait(400)
const diploList = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下势力'))
  const list = sec?.querySelector('.filterlist')
  const body = list?.querySelector('.filterlist-body')
  return {
    tools: !!list?.querySelector('.filterlist-tools'),
    rows: list?.querySelectorAll('.diplo-row').length ?? 0,
    bodyH: body?.clientHeight ?? 0,
    scrollH: body?.scrollHeight ?? 0,
  }
})()`)
check(
  '外交势力列表定高并带搜索/排序',
  diploList.tools && diploList.rows === 11 && diploList.bodyH <= 345 && diploList.scrollH > diploList.bodyH,
  JSON.stringify(diploList),
)
const diploTyped = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下势力'))
  const input = sec?.querySelector('.filterlist-search')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, '赤霄')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
await wait(300)
const diploHits = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('天下势力'))
  const rows = [...(sec?.querySelectorAll('.diplo-row') ?? [])]
  return { count: rows.length, name: rows[0]?.querySelector('b')?.textContent ?? '' }
})()`)
check('外交势力可按名称搜索', diploTyped && diploHits.count === 1 && diploHits.name.includes('赤霄阁'), JSON.stringify(diploHits))

await clickText('.right .tab', '事件')
await wait(400)
const eventList = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('纪事'))
  const list = sec?.querySelector('.filterlist')
  const body = list?.querySelector('.filterlist-body')
  return {
    tools: !!list?.querySelector('.filterlist-tools'),
    rows: list?.querySelectorAll('.listitem').length ?? 0,
    bodyH: body?.clientHeight ?? 0,
    scrollH: body?.scrollHeight ?? 0,
    sortOptions: [...(list?.querySelectorAll('.filterlist-sort option') ?? [])].map((node) => node.textContent),
  }
})()`)
check(
  '纪事列表定高并带搜索/排序',
  eventList.tools && eventList.rows >= 7 && eventList.bodyH <= 365 && eventList.sortOptions.join('|') === '按最新|按最早',
  JSON.stringify(eventList),
)
const eventTyped = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('纪事'))
  const input = sec?.querySelector('.filterlist-search')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, '本局模式')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
await wait(300)
const eventHits = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.right .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('纪事'))
  const rows = [...(sec?.querySelectorAll('.listitem') ?? [])]
  return { count: rows.length, text: rows[0]?.querySelector('.txt')?.textContent ?? '' }
})()`)
check('纪事可按关键词搜索', eventTyped && eventHits.count === 1 && eventHits.text.includes('本局模式'), JSON.stringify(eventHits))

const victoryList = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.left .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('胜利进度'))
  const list = sec?.querySelector('.filterlist')
  const body = list?.querySelector('.filterlist-body')
  return {
    tools: !!list?.querySelector('.filterlist-tools'),
    rows: sec?.querySelectorAll('.victory-row').length ?? 0,
    h: Math.round(sec?.getBoundingClientRect().height ?? 0),
    bodyH: body?.clientHeight ?? 0,
  }
})()`)
check(
  '胜利进度压成六行紧凑列表',
  victoryList.tools && victoryList.rows === 6 && victoryList.h <= 380 && victoryList.bodyH <= 260,
  JSON.stringify(victoryList),
)
const victoryExpanded = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.left .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('胜利进度'))
  const row = sec?.querySelector('.victory-row')
  if (!row) return false
  row.click()
  return true
})()`)
await wait(250)
const victoryNote = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.left .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('胜利进度'))
  return sec?.querySelector('.victory-note')?.textContent ?? ''
})()`)
check('胜利条件可展开说明', victoryExpanded && victoryNote.length > 0, victoryNote)
await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.left .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('胜利进度'))
  sec?.querySelector('.victory-row')?.click()
  return true
})()`)

const leftFactionList = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.left .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('诸方势力'))
  const list = sec?.querySelector('.filterlist')
  const body = list?.querySelector('.filterlist-body')
  return {
    tools: !!list?.querySelector('.filterlist-tools'),
    rows: list?.querySelectorAll('.faction-row').length ?? 0,
    bodyH: body?.clientHeight ?? 0,
    scrollH: body?.scrollHeight ?? 0,
  }
})()`)
check(
  '左栏诸方势力复用定高列表',
  leftFactionList.tools && leftFactionList.rows === 12 && leftFactionList.bodyH <= 180 && leftFactionList.scrollH > leftFactionList.bodyH,
  JSON.stringify(leftFactionList),
)
const leftTodoList = await evaluate(`(() => {
  const sec = [...document.querySelectorAll('.left .sec')].find((s) => s.querySelector('.sec-title')?.textContent?.includes('待决事务'))
  const list = sec?.querySelector('.filterlist')
  const body = list?.querySelector('.filterlist-body')
  return { exists: !!list, rows: list?.querySelectorAll('.listitem').length ?? 0, bodyH: body?.clientHeight ?? 0 }
})()`)
check('左栏待决事务复用定高列表', leftTodoList.exists && leftTodoList.rows >= 1 && leftTodoList.bodyH <= 200, JSON.stringify(leftTodoList))

const overflow = await evaluate(`(() => {
  const left = document.querySelector('.left')
  const right = document.querySelector('.right')
  return {
    left: left ? left.scrollWidth - left.clientWidth : 0,
    right: right ? right.scrollWidth - right.clientWidth : 0,
  }
})()`)
check('左右栏无横向溢出', overflow.left <= 1 && overflow.right <= 1, JSON.stringify(overflow))

await clickText('.right .tab', '势力')
await wait(400)
await shot('v05-lists.png')
await evaluate("document.querySelector('.btn-turn')?.click()")
await wait(1000)
check('结束回合后仍可交互', await evaluate("!!document.querySelector('.topbar')"))
check('运行期间无未捕获异常', exceptions.length === 0, exceptions.slice(0, 2).join(' | '))

const failed = results.filter((item) => !item.ok)
console.log('\n' + (failed.length === 0 ? 'ALL PASS' : failed.length + ' FAILED'))
process.exit(failed.length === 0 ? 0 : 1)
