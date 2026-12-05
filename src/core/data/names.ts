/** 姓名池 —— 新修士随机取名用。加名字只需往数组里加。 */
import type { RngCarrier } from '../rng'
import { pickOne } from '../rng'

export const SURNAMES = [
  '凌', '沈', '白', '苏', '陈', '林', '陆', '顾', '叶', '江', '楚', '云',
  '宁', '温', '裴', '谢', '燕', '秦', '慕容', '司徒', '上官', '东方',
]

export const GIVEN_NAMES = [
  '霜', '砚', '芷', '婉', '珩', '川', '舟', '遥', '星', '澜', '微', '尘',
  '雪', '崖', '书', '玄', '真', '墨', '卿', '照', '临', '渊', '止', '水',
  '青', '玄', '素', '问', '疏', '寒', '秋', '无咎', '长庚', '听雪', '观澜',
]

export function randomName(s: RngCarrier): string {
  return pickOne(s, SURNAMES) + pickOne(s, GIVEN_NAMES)
}

export const CITY_NAME_SUFFIXES = ['城', '镇', '关', '峰', '泽', '原', '谷', '渡']
