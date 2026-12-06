/**
 * 仓库分类注册表（v0.5）。
 *
 * 材料仓库与府库合并后，所有「可入库的东西」都通过这里分类。
 * 后续加符纂 / 阵盘 / 灵宠等品类，只需：
 *   1) 在 core/types 扩展 ItemKind；
 *   2) 在 data/items 加配方并指定 kind / building；
 *   3) 在本文件加一条 category（或把 enabled 改为 true）。
 * UI 的仓库页会自动多出一个标签，不需要改面板结构。
 */
import type { ItemKind } from '../types'

export type WarehouseCategoryKey =
  | 'all'
  | 'material'
  | 'pill'
  | 'weapon'
  | 'armor'
  | 'accessory'
  | 'talisman'

export interface WarehouseCategory {
  key: WarehouseCategoryKey
  label: string
  /** 材料不是 Item，单独标记 */
  material?: boolean
  /** 成品配方 kind；空数组表示该品类尚未开放 */
  kinds: ItemKind[]
  /** 未开放时给出说明 */
  enabled: boolean
  desc: string
  /** 未来新增品类时的扩展点：说明将由哪个建筑 / 系统产出 */
  future?: string
}

export const WAREHOUSE_CATEGORIES: WarehouseCategory[] = [
  { key: 'all', label: '总览', kinds: [], enabled: true, desc: '材料、丹药、装备与宝物的总览' },
  { key: 'material', label: '材料', material: true, kinds: [], enabled: true, desc: '灵草 / 矿石 / 兽材 / 灵玉 / 遗物' },
  { key: 'pill', label: '丹药', kinds: ['pill'], enabled: true, desc: '疗伤、增修、破境与延寿' },
  { key: 'weapon', label: '武器', kinds: ['weapon'], enabled: true, desc: '提供战力与部分修炼加成' },
  { key: 'armor', label: '护甲', kinds: ['armor'], enabled: true, desc: '提供战力、寿元与防护' },
  { key: 'accessory', label: '宝物', kinds: ['accessory'], enabled: true, desc: '法宝、玉佩与破境之物' },
  {
    key: 'talisman',
    label: '符纂',
    kinds: [],
    enabled: false,
    desc: '尚未开放',
    future: '预留：在器坊 / 符堂以灵草、兽血与遗物绘制，未来接入 ItemKind=talisman',
  },
]

export function warehouseCategory(key: WarehouseCategoryKey): WarehouseCategory {
  return WAREHOUSE_CATEGORIES.find((category) => category.key === key) ?? WAREHOUSE_CATEGORIES[0]
}
