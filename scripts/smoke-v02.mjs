/**
 * v0.2 端到端冒烟：城池扩建、炼丹、秘境、穿戴入口，走真实 DOM 点击。
 *
 * 用法：
 *   1. 启动 dev server（5173）
 *   2. chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<临时目录> --window-size=1600,1000 http://127.0.0.1:5173
 *   3. node scripts/smoke-v02.mjs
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

async function waitReady(timeout = 20000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const ready = await evaluate("!!document.querySelector('.topbar') && document.querySelectorAll('.city-node').length > 0")
    if (ready) return true
    await wait(300)
  }
  return false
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

/**
 * 用 CDP 真实鼠标事件点击（不是 dispatchEvent 合成 click）：
 * 合成 click 绕过指针捕获/命中测试，测不出「点了没反应」。
 */
async function realClick(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await wait(50)
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await wait(400)
}

/** 取节点屏幕中心并真实点击；selector 形如 .city-node / .dungeon-node，match 为标题包含的文字 */
async function clickMapNode(selector, options = {}) {
  const target = await evaluate(`(() => {
    const node = [...document.querySelectorAll(${JSON.stringify(selector)})].find((n) => {
      const title = n.querySelector('title')?.textContent ?? ''
      ${options.own ? "return title.includes('青玄宗')" : options.own === false ? "return !title.includes('青玄宗')" : `return title.includes(${JSON.stringify(options.title ?? '')})`}
    })
    if (!node) return null
    const rect = node.getBoundingClientRect()
    return {
      name: (node.querySelector('title')?.textContent ?? '').split(' · ')[0],
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      hit: !!document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest?.(${JSON.stringify(selector)}),
    }
  })()`)
  if (!target) return null
  await realClick(target.x, target.y)
  return target
}

/** 点击己方城池节点：v0.2 起不再经过右栏「进入城池」，点击即打开城池面板 */
async function openOwnCitySheet() {
  await clickMapNode('.city-node', { own: true })
}

await send('Runtime.enable')
await send('Page.enable')
await evaluate('localStorage.clear()')
await evaluate('location.reload()')
await waitReady()
if (await evaluate("!!document.querySelector('.start-layer')")) {
  await evaluate("document.querySelector('.start-footer .btn')?.click()")
  await wait(1200)
}

check('页面已加载', (await evaluate('document.title')) === '九仙劫', await evaluate('document.title'))
await shot('v02-map.png')
check(
  '左栏出现突破待办与秘境',
  await evaluate("document.body.innerText.includes('突破待办') && document.body.innerText.includes('秘境')"),
)

// 造一个修为圆满的弟子，验证「一键突破」真实链路
const seeded = await evaluate(`(() => {
  const key = 'jiuxianjie.autosave.v1'
  const raw = JSON.parse(localStorage.getItem(key))
  const state = raw.state
  const target = Object.values(state.characters).find((c) => c.factionId === state.playerId && c.realm === 1)
  if (!target) return false
  target.exp = 999999999
  localStorage.setItem(key, JSON.stringify(raw))
  return true
})()`)
await evaluate('location.reload()')
await waitReady()
check('可注入圆满弟子用于验证一键突破', seeded === true)
const readyText = await evaluate("document.body.innerText.includes('待手动') || document.body.innerText.includes('一键突破')")
check('左栏能识别修为圆满弟子', readyText)
await evaluate(
  "[...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('一键突破'))?.click()",
)
await wait(400)
const toast = await evaluate("document.querySelector('.toast')?.textContent ?? ''")
check('一键突破返回突破结果', toast.includes('：') || toast.includes('突破'), toast)

// ---- 城池面板 + 扩建 ----
await openOwnCitySheet()
check('点击己方城池直接进入城池面板', await evaluate("!!document.querySelector('.sheet.city')"))
check(
  '城池面板出现扩建区块',
  await evaluate("document.querySelector('.sheet.city')?.innerText.includes('城池扩建') === true"),
)
await shot('v02-city.png')

// ---- 营建丹房 ----
await evaluate("document.querySelector('.sheet.city .bld.empty')?.click()")
await wait(250)
const picked = await evaluate(`(() => {
  const row = [...document.querySelectorAll('.picker-row')].find((r) => r.textContent.includes('丹房'))
  if (!row || row.disabled) return ''
  row.click()
  return row.textContent
})()`)
check('可从建造列表选择丹房', picked.length > 0, picked)
await wait(300)
check(
  '丹房进入建造队列',
  await evaluate("document.querySelector('.sheet.city')?.innerText.includes('丹房') === true"),
)
await evaluate("document.querySelector('.sheet.city .sheet-head .close')?.click()")
await wait(200)

// ---- 推进 3 回合让丹房落成 ----
for (let i = 0; i < 3; i++) {
  await evaluate("document.querySelector('.btn-turn')?.click()")
  await wait(320)
}
await openOwnCitySheet()
const craftOpened = await evaluate(`(() => {
  const btn = [...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('丹房 · 炼丹'))
  if (!btn || btn.disabled) return false
  btn.click()
  return true
})()`)
await wait(400)
check('丹房落成后可打开炼丹界面', craftOpened, String(craftOpened))
check(
  '炼丹界面显示配方与仓库',
  await evaluate(
    "document.querySelector('.sheet.craft')?.innerText.includes('聚气丹') && (document.querySelector('.sheet.craft')?.innerText.includes('仓库') || document.querySelector('.sheet.craft')?.innerText.includes('府库'))",
  ),
)
await evaluate(`(() => {
  const row = [...document.querySelectorAll('.recipe-row')].find((r) => r.textContent.includes('聚气丹'))
  row?.querySelector('.btn')?.click()
})()`)
await wait(400)
check(
  '炼制后府库出现成品',
  await evaluate("document.querySelector('.sheet.craft .craft-side')?.innerText.includes('下品') || document.querySelector('.sheet.craft .craft-side')?.innerText.includes('中品') || document.querySelector('.sheet.craft .craft-side')?.innerText.includes('上品')"),
)
await shot('v02-craft.png')
await evaluate("document.querySelector('.sheet.craft .sheet-head .close')?.click()")
await wait(200)
await evaluate("document.querySelector('.sheet.city .sheet-head .close')?.click()")
await wait(200)

// ---- 秘境 ----
const dungeonTarget = await clickMapNode('.dungeon-node', { title: '落星涧' })
const dungeonClicked = !!dungeonTarget && dungeonTarget.hit
check('点击地图秘境可打开秘境界面', dungeonClicked && (await evaluate("!!document.querySelector('.sheet.dungeon')")))
await evaluate("document.querySelector('.sheet.dungeon .unit-pick input')?.click()")
await wait(250)
check(
  '秘境可选弟子并显示成功率',
  await evaluate("document.querySelector('.sheet.dungeon .odds .v')?.textContent?.includes('%') === true"),
  await evaluate("document.querySelector('.sheet.dungeon .odds .v')?.textContent"),
)
await evaluate(
  "[...document.querySelectorAll('.sheet.dungeon .bigbtn.gold')].find((b) => b.textContent.includes('出发'))?.click()",
)
await wait(450)
check(
  '出发后显示秘境结果',
  await evaluate("!!document.querySelector('.dungeon-result')"),
  await evaluate("document.querySelector('.dungeon-result')?.textContent ?? ''"),
)
await shot('v02-dungeon.png')
await evaluate("document.querySelector('.sheet.dungeon .bigbtn.ghost')?.click()")
await wait(250)

// ---- 修士档案：法宝与丹药 ----
await openOwnCitySheet()
await evaluate("document.querySelector('.sheet.city .unitline.clickable')?.click()")
await wait(400)
check(
  '修士档案出现法宝与丹药区',
  await evaluate("document.querySelector('.sheet.character')?.innerText.includes('法宝与丹药') === true"),
)
check(
  '修士档案显示装备三部位',
  (await evaluate("document.querySelectorAll('.sheet.character .gear-slot').length")) === 3,
)
await shot('v02-character.png')

// ---- 点击非己方城池：敌情面板 + 出征 ----
await evaluate("document.querySelector('.sheet.character .sheet-head .close')?.click()")
await wait(200)
const enemyTarget = await clickMapNode('.city-node', { own: false })
const enemyPanel = await evaluate(`(() => {
  const right = document.querySelector('.right')
  const text = right?.innerText ?? ''
  const attackBtn = [...(right?.querySelectorAll('.btn') ?? [])].find((b) => b.textContent.trim() === '出征')
  return {
    sheet: !!document.querySelector('.sheet.city'),
    head: right?.querySelector('.cityhead .big')?.textContent ?? '',
    route: text.includes('进军路线'),
    banner: !!right?.querySelector('.intel-banner'),
    bars: right?.querySelectorAll('.bar').length ?? -1,
    attack: !!attackBtn,
    attackDisabled: attackBtn?.disabled ?? true,
  }
})()`)
check(
  '点击非己方城池显示敌情与出征',
  !!enemyTarget &&
    enemyTarget.hit &&
    !enemyPanel.sheet &&
    enemyPanel.head === enemyTarget.name &&
    enemyPanel.route &&
    enemyPanel.banner &&
    enemyPanel.bars === 0 &&
    enemyPanel.attack,
  enemyPanel.head + ' · 内政信息隐藏',
)
const enemyAttackOpened = await evaluate(`(() => {
  const btn = [...document.querySelectorAll('.right .btn')].find((b) => b.textContent.trim() === '出征')
  if (!btn || btn.disabled) return false
  btn.click()
  return true
})()`)
await wait(450)
const targetPicked = await evaluate("document.querySelector('.sheet.attack .target-row.on .nm')?.textContent ?? ''")
const attackReason = await evaluate("document.querySelector('.right .btn.dim[disabled]')?.getAttribute('title') ?? ''")
check(
  '敌城出征入口按情报门槛启用',
  enemyPanel.attackDisabled
    ? attackReason.includes('情报不足') || attackReason.includes('尚未宣战') || attackReason.includes('盟友')
    : enemyAttackOpened && targetPicked === enemyPanel.head,
  enemyPanel.attackDisabled ? attackReason : enemyPanel.head + ' → ' + targetPicked,
)
await evaluate("document.querySelector('.sheet.attack .sheet-head .close')?.click()")
await wait(250)

// ---- 驻军名册：定长滚动 + 搜索 + 排序 ----
const rosterSeeded = await evaluate(`(() => {
  const key = 'jiuxianjie.autosave.v1'
  const raw = JSON.parse(localStorage.getItem(key))
  const state = raw.state
  const base = Object.values(state.characters).find((c) => c.factionId === state.playerId && c.location.kind === 'city')
  if (!base) return 0
  const names = ['云舟', '沈璧', '苏衍', '顾清', '白珩', '林晚', '江照', '陆青', '谢临', '温故']
  names.forEach((name, index) => {
    const clone = JSON.parse(JSON.stringify(base))
    clone.id = 'c_seed_' + index
    clone.name = name
    clone.realm = 1 + (index % 6)
    clone.stage = index % 3
    clone.exp = 0
    clone.injuredUntilTurn = 0
    clone.equipment = {}
    clone.buffs = []
    clone.traits = []
    state.characters[clone.id] = clone
  })
  localStorage.setItem(key, JSON.stringify(raw))
  return names.length
})()`)
await evaluate('location.reload()')
await waitReady()
await openOwnCitySheet()
const roster = await evaluate(`(() => {
  const list = document.querySelector('.sheet.city .filterlist-body')
  const rows = [...document.querySelectorAll('.sheet.city .filterlist-body .unitline')]
  const powerOf = (row) => Number((row.querySelector('.pw')?.textContent ?? '0').replace(/,/g, ''))
  return {
    tools: !!document.querySelector('.sheet.city .filterlist-tools'),
    rows: rows.length,
    bounded: list ? list.clientHeight <= 200 && list.scrollHeight > list.clientHeight : false,
    sorted: rows.length > 1 ? powerOf(rows[0]) >= powerOf(rows[rows.length - 1]) : false,
  }
})()`)
check(
  '驻军名册定长滚动并按战力排序',
  rosterSeeded > 0 && roster.tools && roster.rows >= 10 && roster.bounded && roster.sorted,
  JSON.stringify(roster),
)
const searchTyped = await evaluate(`(() => {
  const input = document.querySelector('.sheet.city .filterlist-search')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, '云舟')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
await wait(300)
const hits = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.sheet.city .filterlist-body .unitline')]
  return { count: rows.length, name: rows[0]?.querySelector('.nm')?.textContent ?? '' }
})()`)
check('驻军名册可按姓名搜索', searchTyped && hits.count === 1 && hits.name === '云舟', JSON.stringify(hits))
await evaluate("document.querySelector('.sheet.city .sheet-head .close')?.click()")
await wait(250)

// ---- 底栏纪事：长文本换行，不横向溢出 ----
const logSeeded = await evaluate(`(() => {
  const key = 'jiuxianjie.autosave.v1'
  const raw = JSON.parse(localStorage.getItem(key))
  const state = raw.state
  const base = state.log.length ? state.log[state.log.length - 1].id : 0
  const names = Array.from({ length: 8 }, () => '宁真 东方真 叶舟 云玄 沈墨 白遥 慕容素 上官微').join(' ')
  state.log.push({ id: base + 1, turn: state.turn, year: state.turn, kind: 'war', text: '万兽谷 白青石镇 发兵 ' + names })
  localStorage.setItem(key, JSON.stringify(raw))
  return true
})()`)
await evaluate('location.reload()')
await waitReady()
const footer = await evaluate(`(() => {
  const bar = document.querySelector('.bottombar')
  const rows = [...document.querySelectorAll('.log > div')]
  return {
    wrapped: rows.some((row) => row.getBoundingClientRect().height > 24),
    noOverflowX: bar.scrollWidth <= bar.clientWidth + 1,
    barHeight: Math.round(bar.getBoundingClientRect().height),
    rowCount: rows.length,
  }
})()`)
check(
  '底栏长纪事自动换行且不横向溢出',
  logSeeded && footer.wrapped && footer.noOverflowX && footer.barHeight <= 100,
  JSON.stringify(footer),
)

check('运行期间无未捕获异常', exceptions.length === 0, exceptions.slice(0, 2).join(' | '))

const failed = results.filter((result) => !result.ok)
console.log('\n' + (failed.length === 0 ? 'v0.2 冒烟通过' : failed.length + ' 项失败'))
process.exit(failed.length === 0 ? 0 : 1)
