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

async function shot(name) {
  const image = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync('docs/screenshots/' + name, Buffer.from(image.result.data, 'base64'))
}

const results = []
const check = (name, ok, detail) => {
  results.push({ name, ok, detail })
  console.log((ok ? 'PASS' : 'FAIL') + ' · ' + name + (detail ? ' · ' + detail : ''))
}

await send('Runtime.enable')
await send('Page.enable')
await evaluate('localStorage.clear()')
await evaluate('location.reload()')
await wait(1600)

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
await wait(1600)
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
await evaluate("document.querySelector('.city-node')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))")
await wait(250)
await evaluate("[...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('进入城池'))?.click()")
await wait(350)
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
await evaluate("document.querySelector('.city-node')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))")
await wait(250)
await evaluate("[...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('进入城池'))?.click()")
await wait(350)
const craftOpened = await evaluate(`(() => {
  const btn = [...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('丹房 · 炼丹'))
  if (!btn || btn.disabled) return false
  btn.click()
  return true
})()`)
await wait(400)
check('丹房落成后可打开炼丹界面', craftOpened, String(craftOpened))
check(
  '炼丹界面显示配方与府库',
  await evaluate(
    "document.querySelector('.sheet.craft')?.innerText.includes('聚气丹') && document.querySelector('.sheet.craft')?.innerText.includes('府库')",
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
const dungeonClicked = await evaluate(`(() => {
  const node = [...document.querySelectorAll('.dungeon-node')].find((n) => n.querySelector('title')?.textContent?.includes('落星涧'))
  if (!node) return false
  node.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  return true
})()`)
await wait(400)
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
await evaluate("document.querySelector('.city-node')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))")
await wait(250)
await evaluate("[...document.querySelectorAll('.btn')].find((b) => b.textContent.includes('进入城池'))?.click()")
await wait(350)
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

check('运行期间无未捕获异常', exceptions.length === 0, exceptions.slice(0, 2).join(' | '))

const failed = results.filter((result) => !result.ok)
console.log('\n' + (failed.length === 0 ? 'v0.2 冒烟通过' : failed.length + ' 项失败'))
process.exit(failed.length === 0 ? 0 : 1)
