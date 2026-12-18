import type { Student } from './campus.ts'
import type { Terms, Order, Store } from './engine.ts'

// Virtual campus coordinates in metres. Shared by ranking and map preview.
type XY = [number, number]
const spots: Record<string, XY> = {
  一食堂: [0, 170],
  二食堂: [330, 370],
  三食堂: [-330, 370],
  校园奶茶店: [100, 220],
  西门汉堡店: [-430, 330],
  东门茶铺: [440, 320],
  校内烘焙坊: [-250, 230],
  图书馆咖啡厅: [20, 370],
  图书馆: [0, 390],
  教学楼: [140, 410],
  体育馆: [-190, 470],
  校门: [0, -90],
  南门: [0, -90],
  北门: [0, 860],
  东门: [510, 370],
  西门: [-510, 370],
}
for (let n = 1; n <= 6; n++) {
  const offset = (n - 3) * 65
  spots['南苑' + n + '栋'] = [offset, 0]
  spots['北苑' + n + '栋'] = [offset, 760]
  spots['东苑' + n + '栋'] = [440, 360 + offset]
  spots['西苑' + n + '栋'] = [-440, 360 + offset]
}
export const dorms = Object.keys(spots).filter((k) => k.endsWith('栋'))
export const landmarks = Object.keys(spots).sort((a, b) => b.length - a.length)
function pointName(raw: string) {
  const name = raw
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(
      /第?([一二三四五六1-6])(?:号)?(?:宿舍)?(?:楼|栋|舍)/g,
      (_, n) => ('一二三四五六'.includes(n) ? '一二三四五六'.indexOf(n) + 1 : n) + '栋',
    )
    .replace(
      /第?([一二三123])(?:号)?食堂/g,
      (_, n) => ('123'.includes(n) ? '一二三'[Number(n) - 1] : n) + '食堂',
    )
  const key = landmarks.find(
    (k) =>
      name.includes(k) && (!k.endsWith('门') || name.startsWith(k) || name.startsWith('学校' + k)),
  )
  return key
}
function locate(raw: string) {
  const key = pointName(raw)
  return key ? spots[key] : undefined
}
const meters = (a: XY, b: XY) => Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]))
export const apart = (a: Student, b: Student) => meters(locate(a.home)!, locate(b.home)!)
export function campusPath(home: string, t: Pick<Terms, 'shop' | 'place'>) {
  const start = pointName(home)
  const end = pointName(t.place)
  if (!start || !end) return null
  const distance = (stop: string) =>
    meters(spots[start], spots[stop]) + meters(spots[stop], spots[end])
  const stop = t.shop
    ? pointName(t.shop)
    : ['一食堂', '二食堂', '三食堂'].sort((a, b) => distance(a) - distance(b))[0]
  if (!stop) return null
  const nodes = [start, stop, end].map((name) => {
    const [x, y] = spots[name]
    // Project synthetic offsets onto a fixed Wuhan GCJ-02 demonstration area.
    const coord: XY = [
      114.3635 + x / (111320 * Math.cos((30.5348 * Math.PI) / 180)),
      30.5348 + y / 111320,
    ]
    return { name, x, y, coord }
  })
  return { nodes, length: distance(stop) }
}
export function trip(p: Student, t: Terms, now = Date.now()) {
  const route = campusPath(p.home, t)
  const unknown = !route
  const length = route?.length ?? Infinity
  const minutes = Math.ceil(length / 75) + 4
  const window = new Date(t.due)
  const [h, m] = p.start.split(':').map(Number)
  const start =
    p.start === '00:00' && p.end === '23:59' ? now : Math.max(now, window.setHours(h, m, 0, 0))
  const eta = start + minutes * 60000
  const time = new Date(t.due).toTimeString().slice(0, 5)
  let reason = ''
  if (!p.online) reason = '豚豚暂时离线'
  else if (t.due <= now) reason = '已过送达时间'
  else if (time < p.start || time > p.end) reason = `${p.start}–${p.end} 才有空`
  else if (t.points < p.min) reason = `至少需要 ${p.min} 积分`
  else if (unknown) reason = '无法识别虚拟校园地点，请从建议中选择'
  else if (length > p.range) reason = `全程约 ${length} 米，超出 ${p.range} 米的活动范围`
  else if (eta > t.due) reason = `预计需要 ${minutes} 分钟，来不及送到`
  return { length, minutes, eta, reason }
}
export function occupied(orders: Order[], id: number, skip?: string) {
  return orders.some(
    (o) =>
      o.id !== skip &&
      o.helper === id &&
      ['offer', 'agreed', 'picked', 'delivered'].includes(o.phase),
  )
}
export function ranked(store: Store, o: Order, now = Date.now()) {
  return store.people
    .filter((p) => p.account && p.id !== o.owner && p.online && !o.excluded.includes(p.id))
    .map((p) => {
      const route = trip(p, o.terms, now)
      const reason = route.reason || (occupied(store.orders, p.id, o.id) ? '还有一单正在处理' : '')
      return { p, ...route, reason }
    })
    .sort(
      (a, b) =>
        Number(!!a.reason) - Number(!!b.reason) ||
        a.eta - b.eta ||
        a.length - b.length ||
        a.p.id - b.p.id,
    )
}
