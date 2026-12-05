# 九仙劫 · v0.1

浏览器端**单机修仙 4X**（回合制大战略）。按 `mockups/` 的四张效果图（主地图 / 城池 / 修士档案 / 渡劫）实现，
纯前端、零后端，`npm run build` 后就是一个静态站点。

> 上游设定：[`修仙游戏设定文档.md`](修仙游戏设定文档.md)、[`docs/设定补充与数值基线_v1.md`](docs/设定补充与数值基线_v1.md)

![主界面](docs/screenshots/map.png)

---

## 快速开始

要求：Node.js 22+（自带 npm）。

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # 单元测试 + 60 回合模拟
npm run balance    # 长期模拟并打印节奏指标
npm run build      # 产出 dist/，可直接静态托管
npm run preview
```

端到端冒烟（可选，需要本机 Chrome）：

```bash
# 先启动 dev server，再另开一个终端启动带调试端口的 Chrome
chrome --headless=new --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-smoke http://127.0.0.1:5173
npm run smoke      # 真实点击：结束回合 → 选城 → 打开城池面板
```

> **E: 盘是 exFAT 时请用 npm，不要用 pnpm。** pnpm 依赖符号链接，exFAT 不支持。
> 若 `npm install` 因网络慢卡住，可先在其他 NTFS 目录装好再把 `node_modules` 拷回来。

## 已实现（v0.1 垂直切片）

| 模块 | 内容 |
|---|---|
| 地图 | 36 × 24 六边形地图，9 种地形，12 座城池，14 个资源点，河流 / 道路 / 行军旗 |
| 回合 | 事件 → 建造 → 经济 → 修行 → AI → 随机事件 → 胜负，1 回合 = 1 年，标准局 150 年 |
| 经济 | 灵石 / 粮食 / 人口 / 材料（按阶）；税收、粮产、维护、人口增长、饥荒 |
| 城池 | 10 种建筑（可升级）、建造队列、税率、忠诚、叛乱、职位（城主 / 主将 / 治安官） |
| 修士 | 法修 4 境（练气→元婴）× 3 小阶、灵根 7 档、悟性 6 档、19 个词条、修炼 / 突破 / 渡劫 |
| 战斗 | 出征编队、行军抵达、野战与攻城、承伤、破城、撤退、援军 |
| AI | 2 家 AI，同一套规则（建造 / 任命 / 突破 / 出兵 / 赏赐），不作弊 |
| 存档 | 自动存 localStorage，可导出 / 导入 JSON；版本迁移与引用修复 |
| 界面 | 四张效果图对应的主界面、城池面板、修士档案、渡劫面板，全部数据实时驱动 |

## 操作

- 点击地图城池 → 右栏详情；「进入城池」打开城池面板
- 城池面板：点建筑升级 / 点空槽新建、调税率、任命官职、招揽弟子、出征
- 修士档案：看修为、词条、护法，修为圆满后「开始突破」
- 右下「结束回合」推进一年（快捷键 <kbd>空格</kbd>）
- 顶栏 ☰：导出 / 导入存档、玩法说明、重开

## 在线部署

推送到 `main` 后，`.github/workflows/deploy.yml` 会自动跑类型检查、测试、构建，并发布到 GitHub Pages。

1. 仓库 Settings → Pages → Build and deployment → Source 选 **GitHub Actions**；
2. 推送 `main`；
3. 站点地址：`https://<用户名>.github.io/<仓库名>/`（`base: './'` 已处理子路径）。

也可以 `npm run build` 后把 `dist/` 丢到任何静态托管（Cloudflare Pages、OSS、Nginx）。

## 目录结构

```
src/
  core/                 纯逻辑，不 import React / DOM
    data/               配表：境界、灵根、词条、建筑、地形、地图、事件、城池等级
    sim/                回合、经济、修行、战斗、AI、事件、建造、行军、角色生命周期
    selectors.ts        所有派生数值（界面与结算共用同一份公式）
    commands.ts         命令层：UI 唯一的状态修改入口
    save.ts             存档信封 + 版本迁移 + 引用修复
    hex.ts / rng.ts     六边形数学 / 可复现随机数
  store/                Zustand：状态桥 + 自动存档 + UI 状态
  render/               SVG 地图渲染 + 领土计算（可替换为 PixiJS）
  ui/                   布局、控件、四个界面
  styles/               设计令牌 + 布局 + 控件 + 界面样式
tests/                  Vitest：网格、经济、战斗、命令、存档、回合、长期模拟
docs/                   项目概览、架构、界面设计、测试与追踪矩阵
mockups/                四张效果图（HTML/CSS/SVG 源文件）
```

## 三条硬规则

1. **core 不依赖 UI**：`src/core/**` 里出现 `react` 或 `document` 就是 bug。规则可以在 Node 里跑一万局。
2. **数值只在配表与 selectors**：界面不许自己算税收，命令也不许重复实现公式。
3. **所有随机走 `state.rngState`**：同种子 + 同操作 = 同一局，存档、回放、回归测试都靠它。

## 扩展指南

| 想加什么 | 改哪里 |
|---|---|
| 新建筑 | `core/data/buildings.ts` 加一条（效果字段由 selectors 自动汇总） |
| 新词条 | `core/data/attributes.ts` 的 `TRAITS` 加一条 |
| 新地形 | `core/data/terrain.ts` + `map.ts` 的 `terrainAt()` + 图例自动生效 |
| 新事件 | `core/data/events.ts` 组合已有 `EventEffect`，无需改结算代码 |
| 新城池 / 地图 | `core/data/map.ts` 的 `CITY_SEEDS` / `SITE_SEEDS` / `terrainAt()` |
| 新命令 | `core/types.ts` 的 `Command` + `commands.ts` 一个 case + 测试 |
| 换渲染器 | 只替换 `render/HexMap.tsx`（对外只暴露 `HexMap` 组件） |

详细分层与扩展点见 [`docs/03-体系结构设计.md`](docs/03-体系结构设计.md)。

## 文档

- [项目概览与范围](docs/00-项目概览.md)
- [体系结构设计](docs/03-体系结构设计.md)
- [界面设计](docs/04-界面设计.md)
- [测试计划与用例](docs/06-测试计划与用例.md)
- [需求—设计—代码—测试追踪矩阵](docs/07-追踪矩阵.md)
- [数值基线](docs/设定补充与数值基线_v1.md)

## Roadmap

- **v0.1（本版）**：宗门 / 法修 / 4 境 / 12 城 / 征服胜利 / 1 条事件池 / 2 家 AI
- **v0.2**：神修与三势力差异、秘境、圣器、九仙与邪祭胜利线、更多事件与词条
- **v0.3**：Fog of War、外交、单挑与刺杀、Steam Deck / 手柄适配

## License

代码 MIT；设定文本与 `mockups/` 素材 CC BY-NC-SA 4.0（详见 `LICENSE`）。
未使用任何商业字体，界面字体走系统字体栈。
