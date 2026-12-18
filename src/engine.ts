import { occupied, ranked, trip } from './match.ts'
import { students, when, type Student } from './campus.ts'
import { sensitive } from './shared.ts'

export type Terms = {
  food: string
  shop: string
  place: string
  points: number
  due: number
  note: string
}
type Phase = 'open' | 'offer' | 'agreed' | 'picked' | 'delivered' | 'review' | 'done' | 'cancelled'
export const status: Record<Phase, string> = {
  open: '寻找帮手',
  offer: '待确认约定',
  agreed: '待取餐',
  picked: '送餐中',
  delivered: '待确认收餐',
  review: '待互评',
  done: '已完成',
  cancelled: '已取消',
}
type Review = { stars: number; text: string }
export type Message = {
  version: '1.0'
  taskId: string
  seq: number
  at: string
  from: number
  to: number
  type:
    | 'chat'
    | 'publish'
    | 'invite'
    | 'screen'
    | 'decline'
    | 'offer'
    | 'reject'
    | 'agree'
    | 'pickup'
    | 'deliver'
    | 'settle'
    | 'review'
    | 'cancel'
    | 'release'
  ownerConfirmed: boolean
  payload: Record<string, unknown>
  text: string
}
export type Order = {
  id: string
  owner: number
  terms: Terms
  created: number
  phase: Phase
  offer?: Terms
  helper?: number
  pending: number[]
  excluded: number[]
  events: Message[]
  reviews: Record<number, Review>
  revision?: number
}
export type Store = { people: Student[]; orders: Order[] }
export type Action =
  | { type: 'chat'; text: string }
  | { type: 'publish'; terms: Terms }
  | { type: 'offer'; terms: Terms }
  | { type: 'review'; stars: number; text: string }
  | { type: 'rules'; rules: Pick<Student, 'start' | 'end' | 'min' | 'range' | 'online'> }
  | { type: 'decline' | 'agree' | 'reject' | 'pickup' | 'deliver' | 'settle' | 'cancel' | 'retry' }
const must = (value: unknown, why: string) => {
  if (!value) throw Error(why)
}

export function check(t: Terms) {
  must(
    [t.food, t.place, t.shop, t.note].every((v) => typeof v === 'string') &&
      Object.keys(t).length === 6,
    '任务卡格式有误',
  )
  must(t.food.trim() && t.place.trim(), '请补全餐品和交付地点')
  must(
    t.food.length <= 40 && t.place.length <= 40 && t.shop.length <= 30 && t.note.length <= 80,
    '请缩短餐品、地点或备注内容',
  )
  must(
    !sensitive([t.food, t.place, t.note, t.shop].join('，')),
    '请仅使用虚拟信息，不要填写联系方式或支付信息',
  )
  must(Number.isInteger(t.points) && t.points >= 1 && t.points <= 50, '跑腿费限 1 至 50 个整数积分')
  must(
    Number.isSafeInteger(t.due) &&
      t.due <= Date.now() + 2 * 86400000 &&
      Number.isFinite(t.due) &&
      t.due > Date.now(),
    '请设置未来的送达时间，可以选择明天',
  )
}
export function balance(store: Store, actor = 0) {
  return store.orders.reduce(
    (n, o) =>
      ['review', 'done'].includes(o.phase)
        ? n + (o.owner === actor ? -o.terms.points : o.helper === actor ? o.terms.points : 0)
        : n,
    128,
  )
}
export function free(store: Store, actor = 0) {
  return store.orders.reduce(
    (n, o) =>
      o.owner === actor && ['agreed', 'picked', 'delivered'].includes(o.phase)
        ? n - o.terms.points
        : n,
    balance(store, actor),
  )
}
function add(
  o: Order,
  type: Message['type'],
  from: number,
  to: number,
  text: string,
  payload: Record<string, unknown> = {},
  ownerConfirmed = true,
) {
  const at = type === 'publish' || o.created > Date.now() - 100 ? o.created : Date.now()
  o.events.push({
    version: '1.0',
    taskId: o.id,
    seq: o.events.length + 1,
    at: new Date(at).toISOString(),
    from,
    to,
    type,
    ownerConfirmed,
    payload,
    text,
  })
}
export function filterReason(p: Student, t: Terms) {
  return trip(p, t).reason
}
function dispatch(store: Store, o: Order) {
  const list = ranked(store, o)
  // Only invite the three highest-ranked eligible peers. Each recipient screens again locally.
  const chosen = list.filter((x) => !x.reason).slice(0, 3)
  for (const { p, length, minutes } of chosen) {
    add(o, 'invite', o.owner, p.id, `问问${p.pet}，这趟顺路吗？`, { terms: o.terms }, false)
    const reason = filterReason(p, o.terms)
    add(
      o,
      'screen',
      p.id,
      o.owner,
      reason
        ? `这趟不太方便，${reason}。`
        : `我从${p.home}出发，全程约 ${length} 米，预计 ${minutes} 分钟。我去问问${p.name}！`,
      { eligible: !reason, reason },
      false,
    )
    if (!reason) o.pending.push(p.id)
  }
}
function create(owner: number, terms: Terms, created = Date.now()): Order {
  check(terms)
  // Also available on a phone in an HTTP-only LAN demo.
  const id =
    'TT-' +
    crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase()
  const o: Order = {
    id,
    owner,
    terms,
    created,
    phase: 'open',
    pending: [],
    excluded: [],
    events: [],
    reviews: {},
  }
  add(o, 'publish', owner, owner, `已确认任务卡，帮我找人带${terms.food}吧！`, { terms })
  return o
}
export function initial(): Store {
  return { people: structuredClone(students), orders: [] }
}
function release(o: Order, except?: number) {
  for (const id of o.pending)
    if (id !== except) add(o, 'release', o.owner, id, '本次邀请已结束，谢谢你！', {}, false)
  o.pending = []
}
/** Only this function can advance an order. A model result never enters as an action. */
export function act(previous: Store, id: string, actor: number, a: Action): Store {
  const store = structuredClone(previous)
  const p = store.people[actor]
  must(p?.account, '请先登录自己的账号')
  if (a.type === 'rules') {
    const r = a.rules
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/
    must(
      typeof r.start === 'string' &&
        typeof r.end === 'string' &&
        typeof r.online === 'boolean' &&
        hhmm.test(r.start) &&
        hhmm.test(r.end) &&
        r.start <= r.end,
      '请检查同一天的空闲起止时间',
    )
    must(
      Number.isInteger(r.min) &&
        r.min >= 1 &&
        r.min <= 50 &&
        Number.isInteger(r.range) &&
        r.range >= 100 &&
        r.range <= 3000,
      '积分限 1–50，范围限 100–3000 米',
    )
    const { start, end, min, range, online } = r
    Object.assign(p, { start, end, min, range, online })
    return store
  }
  if (a.type === 'publish') {
    must(free(store, actor) >= a.terms.points, '可用积分不足')
    check(a.terms)
    must(Number.isFinite(trip(p, a.terms).length), '地点无法定位，请选虚拟楼栋、食堂或校园地标')
    const o = create(actor, a.terms)
    dispatch(store, o)
    store.orders.unshift(o)
    return store
  }
  const o = store.orders.find((x) => x.id === id)
  if (!o) throw Error('互助单不存在')
  const { owner, phase, terms } = o
  const helper = o.helper!
  const allow = (ok: boolean) => must(ok, '当前身份或进度不允许此操作，请查看最新状态')
  const isOwner = actor === owner,
    isHelper = actor === helper
  switch (a.type) {
    case 'chat': {
      allow(
        (isOwner || isHelper) &&
          helper !== undefined &&
          ['offer', 'agreed', 'picked', 'delivered', 'review'].includes(phase),
      )
      must(
        typeof a.text === 'string' && a.text.trim() && a.text.length <= 160 && !sensitive(a.text),
        '消息限 1–160 字，请勿发送个人或支付信息',
      )
      add(o, 'chat', actor, isOwner ? helper : owner, a.text.trim(), { text: a.text.trim() })
      break
    }
    case 'retry':
      allow(isOwner && phase === 'open')
      check(terms)
      release(o)
      dispatch(store, o)
      break
    case 'cancel':
      allow(
        (isOwner && ['open', 'offer', 'agreed'].includes(phase)) ||
          (isHelper && ['offer', 'agreed'].includes(phase)),
      )
      release(o)
      add(o, 'cancel', actor, isOwner ? (helper ?? owner) : owner, '已取消互助，未扣除积分。')
      o.phase = 'cancelled'
      break
    case 'decline':
      allow(phase === 'open' && o.pending.includes(actor))
      o.excluded.push(actor)
      o.pending = o.pending.filter((x) => x !== actor)
      add(o, 'decline', actor, owner, '这次不方便，问问其他同学吧。')
      if (!o.pending.length) dispatch(store, o)
      break
    case 'offer': {
      allow(
        phase === 'open' && !isOwner && !o.excluded.includes(actor) && o.pending.includes(actor),
      )
      check(terms)
      check(a.terms)
      allow(
        a.terms.food === terms.food && a.terms.shop === terms.shop && a.terms.note === terms.note,
      )
      must(!occupied(store.orders, actor, id), '还有一单正在处理，请先完成该单')
      for (const t of [terms, a.terms]) {
        const reason = filterReason(p, t)
        must(!reason, reason)
      }
      release(o, actor)
      o.helper = actor
      o.offer = a.terms
      o.phase = 'offer'
      add(
        o,
        'offer',
        actor,
        owner,
        `我可以带！${when(a.terms.due)} 前在${a.terms.place}碰面，${a.terms.points} 积分，可以吗？`,
        { terms: a.terms },
      )
      break
    }
    case 'reject':
      allow(isOwner && phase === 'offer')
      add(o, 'reject', actor, helper, '这次约定不太合适，我再问问别人。')
      o.excluded.push(helper)
      o.helper = undefined
      o.offer = undefined
      o.phase = 'open'
      dispatch(store, o)
      break
    case 'agree':
      allow(isOwner && phase === 'offer' && !!o.offer)
      check(o.offer!)
      const reason = filterReason(store.people[helper], o.offer!)
      must(!reason, reason + '，请重新匹配')
      must(free(store, owner) >= o.offer!.points, '可用积分不足，请重新匹配')
      o.terms = o.offer!
      o.phase = 'agreed'
      add(
        o,
        'agree',
        owner,
        helper,
        `就这么定啦！${when(o.terms.due)} 前在${o.terms.place}见。已预留 ${o.terms.points} 积分。`,
        { terms: o.terms },
      )
      break
    case 'pickup':
      allow(isHelper && phase === 'agreed')
      o.phase = 'picked'
      add(o, 'pickup', helper, owner, `${terms.food}已经取到啦，我现在出发。`)
      break
    case 'deliver':
      allow(isHelper && phase === 'picked')
      o.phase = 'delivered'
      add(o, 'deliver', helper, owner, `我到${terms.place}啦，拿到餐后记得确认哦。`)
      break
    case 'settle':
      allow(isOwner && phase === 'delivered')
      o.phase = 'review'
      add(o, 'settle', owner, helper, `收到啦，谢谢你！已转给你 ${terms.points} 积分。`, {
        points: terms.points,
      })
      break
    case 'review':
      allow(phase === 'review' && (isOwner || isHelper) && !o.reviews[actor])
      must(
        typeof a.text === 'string' &&
          Number.isInteger(a.stars) &&
          a.stars >= 1 &&
          a.stars <= 5 &&
          a.text.length <= 80 &&
          !sensitive(a.text),
        '请给出 1–5 星，评价中不要填写个人信息',
      )
      o.reviews[actor] = { stars: a.stars, text: a.text.trim() }
      add(
        o,
        'review',
        actor,
        isOwner ? helper : owner,
        `给出了 ${a.stars} 星评价${a.text ? ' · ' + a.text : ''}`,
        { ...o.reviews[actor] },
      )
      if (o.reviews[owner] && o.reviews[helper]) o.phase = 'done'
      break
    default:
      throw Error('未知操作')
  }
  return store
}
