import { empty, sensitive, type Draft } from './shared.ts'

export type Student = {
  account?: boolean
  id: number
  name: string
  pet: string
  avatar: number
  home: string
  personality: string
  start: string
  end: string
  min: number
  range: number
  distance: number
  online: boolean
}
const profiles: [string, string, string, string, number, number, number, number, number][] = [
  // 虚拟昵称、豚豚、楼栋、性格、空闲起止时、最低积分、活动半径、相对距离
  ['小满', '蓝蓝', '南苑3栋', '热心随和', 0, 24, 1, 2000, 0],
  ['小禾', '芽芽', '南苑2栋', '开朗细心', 0, 24, 3, 1000, 120],
  ['阿橙', '橙子', '东苑1栋', '活力满满', 10, 14, 4, 1200, 230],
  ['南南', '桃桃', '南苑5栋', '温柔耐心', 0, 24, 2, 900, 350],
  ['林墨', '阿紫', '北苑6栋', '认真守时', 8, 18, 6, 650, 420],
  ['舟舟', '泡泡', '西苑1栋', '爱听音乐', 0, 24, 1, 1500, 560],
  ['朵朵', '小葵', '东苑3栋', '亲切健谈', 11, 15, 5, 800, 620],
  ['小路', '海盐', '北苑2栋', '沉着稳重', 15, 22, 4, 700, 710],
  ['时雨', '浪花', '南苑1栋', '风风火火', 7, 12, 2, 1000, 750],
  ['云朵', '叶子', '东苑2栋', '细腻贴心', 11, 20, 3, 950, 830],
  ['夏木', '橘宝', '北苑4栋', '慢热可靠', 10, 19, 4, 1300, 880],
  ['小满月', '莓莓', '西苑3栋', '温柔安静', 9, 14, 3, 1200, 940],
  ['洛洛', '小芋', '东苑4栋', '理性细心', 14, 20, 6, 1200, 980],
  ['北辰', '小浪', '西苑2栋', '热心开朗', 6, 13, 5, 1400, 1030],
  ['清风', '小柚', '南苑6栋', '乐于助人', 0, 24, 1, 1800, 1180],
  ['言言', '可可', '北苑1栋', '行事利落', 11, 15, 4, 750, 1210],
  ['小白', '小蓝', '东苑6栋', '稳重有礼', 7, 19, 3, 1100, 1280],
  ['青青', '青团', '南苑4栋', '随和健谈', 11, 20, 4, 1200, 1320],
  ['星野', '阿桔', '西苑5栋', '热爱运动', 16, 21, 5, 850, 1390],
  ['悠悠', '团团', '东苑5栋', '随和开朗', 6, 14, 2, 1300, 1450],
  ['小鹿', '葡萄', '北苑3栋', '耐心有礼', 9, 18, 5, 1000, 1520],
  ['阿远', '小鱼', '西苑4栋', '稳重慢热', 11, 15, 3, 950, 1610],
  ['安安', '布丁', '北苑5栋', '外向活泼', 14, 22, 3, 1500, 1690],
  ['小七', '七七', '西苑6栋', '风趣幽默', 8, 15, 2, 1400, 1750],
]
const hour = (n: number) => (n === 24 ? '23:59' : String(n).padStart(2, '0') + ':00')
export const students: Student[] = profiles.map(
  ([name, pet, home, personality, s, e, min, range, distance], id) => ({
    id,
    name,
    pet,
    home,
    personality,
    start: hour(s),
    end: hour(e),
    min,
    range,
    distance,
    avatar: id % 8,
    online: false,
  }),
)
export const foods = [
  '照烧鸡腿饭',
  '珍珠奶茶',
  '红烧牛肉面',
  '香辣鸡腿堡',
  '鲜肉小笼包',
  '满杯水果茶',
  '热干面',
  '草莓蛋糕',
  '冰拿铁',
]
export const shops = [
  '一食堂',
  '校园奶茶店',
  '二食堂',
  '西门汉堡店',
  '三食堂',
  '东门茶铺',
  '一食堂',
  '校内烘焙坊',
  '图书馆咖啡厅',
]
export const foodIcon = (str: string) =>
  Math.max(
    0,
    [
      /鸡腿饭|盖饭/,
      /奶茶|波霸/,
      /牛肉面|粉|拉面/,
      /堡|炸鸡/,
      /包子|饺|小笼|馒头/,
      /果茶|柠檬|果汁|饮料/,
      /面|馄饨/,
      /蛋糕|甜品|面包/,
      /拿铁|咖啡|美式/,
    ].findIndex((re) => re.test(str)),
  )
export const category = (i: number) =>
  [1, 5, 8].includes(i) ? '饮品' : [3, 4, 7].includes(i) ? '小吃' : '正餐'
export const clock = (at: number) => new Date(at).toTimeString().slice(0, 5)
const calendar = (at: number) => new Date(at).toLocaleDateString('zh-CN')
export function when(at: number) {
  const date = new Date(at)
  const today = calendar(Date.now())
  return (
    (calendar(at) === today
      ? ''
      : calendar(at) === calendar(Date.now() + 86400000)
        ? '明天 '
        : `${date.getMonth() + 1}月${date.getDate()}日 `) + clock(at)
  )
}
export const distance = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + ' km' : n + ' m')
export function relative(at: number) {
  const n = Math.floor((Date.now() - at) / 60000)
  return n < 1
    ? '刚刚'
    : n < 60
      ? n + ' 分钟前'
      : n < 1440
        ? Math.floor(n / 60) + ' 小时前'
        : when(at)
}
export function due(d: Draft) {
  const date = new Date()
  date.setDate(date.getDate() + Number(d.day))
  const [h, m] = d.time.split(':').map(Number)
  return date.setHours(h, m, 0, 0)
}
export function sample(icon: number) {
  const time = Date.now() + (45 + icon * 5) * 60000
  return `帮我从${shops[icon]}带${[1, 5, 8].includes(icon) ? '一杯' : '一份'}${foods[icon]}到南苑3栋楼下，${when(time)}前送到，给${[5, 4, 6, 5, 4, 4, 3, 5, 4][icon]}积分`
}
function fallback(text: string): Draft {
  const shop =
    text.match(
      /(?:第?[一二三四五六七八九\d]|学生)?食堂|校园奶茶店|校内烘焙坊|西门汉堡店|东门茶铺|图书馆咖啡厅/,
    )?.[0] ?? ''
  const time = text.match(/(\d{1,2})\s*[:：点时]\s*(半|\d{1,2})?/)
  const food =
    foods.find((s) => text.includes(s)) ??
    text.match(/(?:一份|一杯|带份|带杯|带个|帮我带|想吃|想喝)([^，,。到送\d]{1,18})/)?.[1] ??
    ''
  const place = text.match(/(?:送到|带到|送至|到)\s*([^，,。；\s]{1,24})/)?.[1] ?? ''
  let h = Number(time?.[1])
  if (h < 12 && /下午|晚上/.test(text)) h += 12
  return {
    ...empty,
    shop,
    place,
    food: /^(饭|份饭|一份饭)$/.test(food) ? '' : food,
    time:
      time && h < 24
        ? String(h).padStart(2, '0') +
          ':' +
          (time[2] === '半' ? '30' : (time[2] || '0').padStart(2, '0'))
        : '',
    points: text.match(/(\d+(?:\.\d+)?)\s*(?:个)?积分/)?.[1] ?? '',
    day: text.includes('明天') ? '1' : '0',
  }
}
export async function extract(text: string, signal: AbortSignal) {
  if (!text.trim()) return { draft: { ...empty }, source: '手动填写' }
  if (sensitive(text)) throw Error('请移除真实联系方式、支付信息或长串数字')
  try {
    const r = await fetch('/api/meal', {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', 'X-Tuntun': 'meal' },
      body: JSON.stringify({ text }),
    })
    if (!r.headers.get('content-type')?.includes('application/json')) throw Error('当前为离线版')
    const result = await r.json()
    if (!r.ok || !result.draft) throw Error('暂时无法整理需求')
    const draft: Draft = { ...empty, ...result.draft }
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draft.time)) draft.time = ''
    if (draft.day !== '1') draft.day = '0'
    return { draft, source: 'online' }
  } catch (e) {
    if (signal.aborted) throw e
    return {
      draft: fallback(text),
      source: '智能整理暂不可用，请核对已填内容',
    }
  }
}
