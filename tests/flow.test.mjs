import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { act, initial, free, balance, check, filterReason } from '../src/engine.ts'
import { clock, extract } from '../src/campus.ts'
import { sensitive } from '../src/shared.ts'

function users() {
  const data = initial()
  data.people.forEach((p) => Object.assign(p, { account: true, online: true }))
  return data
}
function fixture(points = 5) {
  const t = {
    food: '鸡腿饭',
    shop: '一食堂',
    place: '南苑3栋',
    points,
    due: Date.now() + 3600000,
    note: '',
  }
  let state = act(users(), '', 0, { type: 'publish', terms: t })
  const id = state.orders[0].id
  return {
    t,
    get state() {
      return state
    },
    get order() {
      return state.orders[0]
    },
    step(actor, type, params = {}) {
      state = act(state, id, actor, { type, ...params })
    },
  }
}
test('24 fictitious profiles, three separate replies, each validated by its rules', () => {
  const f = fixture()
  assert.equal(f.state.people.length, 24)
  assert.equal(new Set(f.order.pending).size, 3)
  for (const id of f.order.pending) {
    assert.equal(filterReason(f.state.people[id], f.t), '')
    assert.ok(
      f.order.events.some((m) => m.type === 'screen' && m.from === id && m.payload.eligible),
    )
  }
  assert.equal(f.order.events.filter((m) => m.ownerConfirmed).length, 1)
  const p = f.state.people[1]
  assert.match(filterReason({ ...p, online: false }, f.t), /离线/)
  assert.match(filterReason({ ...p, min: 10 }, f.t), /积分/)
  assert.match(filterReason({ ...p, range: 100 }, f.t), /范围/)
  const other = clock(f.t.due) === '12:00' ? '13:00' : '12:00'
  assert.match(filterReason({ ...p, start: other, end: other }, f.t), /有空/)
})
test('explicit negotiation, reservation, delivery, exactly one settlement, mutual review', () => {
  const f = fixture()
  const offered = { ...f.t, points: 6, place: '南苑3栋南门', due: f.t.due + 60000 }
  assert.throws(() => f.step(0, 'agree'))
  assert.throws(() => f.step(0, 'offer', { terms: f.t }))
  assert.throws(() => f.step(1, 'offer', { terms: { ...offered, food: '蛋糕' } }))
  f.step(1, 'offer', { terms: offered })
  assert.equal(f.order.terms.points, 5)
  assert.throws(() => f.step(1, 'agree'))
  assert.throws(() => f.step(1, 'pickup'))
  f.step(0, 'agree')
  assert.equal(f.order.terms.place, offered.place)
  assert.equal(f.order.terms.due, offered.due)
  assert.equal(balance(f.state), 128)
  assert.equal(free(f.state), 122)
  assert.throws(() => f.step(0, 'settle'))
  assert.throws(() => f.step(1, 'deliver'))
  assert.throws(() => f.step(0, 'pickup'))
  f.step(1, 'pickup')
  assert.throws(() => f.step(0, 'cancel'))
  f.step(1, 'deliver')
  assert.throws(() => f.step(1, 'settle'))
  f.step(0, 'settle')
  assert.throws(() => f.step(0, 'settle'))
  assert.equal(balance(f.state), 122)
  assert.equal(balance(f.state, 1), 134)
  assert.equal(free(f.state), 122)
  const rating = { stars: 5, text: '谢谢' }
  assert.throws(() => f.step(9, 'review', rating))
  f.step(0, 'review', rating)
  assert.throws(() => f.step(0, 'review', rating))
  f.step(1, 'review', rating)
  assert.equal(f.order.phase, 'done')
  assert.deepEqual(
    f.order.events.map((m) => m.seq),
    f.order.events.map((_, i) => i + 1),
  )
})
test('decline, change candidate, cancel, release all reserved points', () => {
  const f = fixture()
  f.step(1, 'decline')
  assert.ok(!f.order.pending.includes(1))
  assert.throws(() => f.step(1, 'offer', { terms: f.t }))
  const chosen = f.order.pending[0]
  f.step(chosen, 'offer', { terms: f.t })
  f.step(0, 'reject')
  assert.ok(!f.order.pending.includes(chosen))
  const next = f.order.pending[0]
  f.step(next, 'offer', { terms: f.t })
  f.step(0, 'agree')
  f.step(0, 'cancel')
  assert.equal(f.order.phase, 'cancelled')
  assert.equal(free(f.state), 128)
  assert.throws(() => f.step(next, 'pickup'))
})
test('do not overspend across orders', () => {
  let s = users()
  for (let i = 0; i < 2; i++) {
    const t = fixture(50).t
    s = act(s, '', 0, { type: 'publish', terms: t })
    const id = s.orders[0].id
    if (i > 0) assert.ok(!s.orders[0].pending.includes(s.orders[1].helper))
    s = act(s, id, s.orders[0].pending[0], { type: 'offer', terms: t })
    s = act(s, id, 0, { type: 'agree' })
  }
  assert.equal(free(s), 28)
  assert.throws(() => act(s, '', 0, { type: 'publish', terms: fixture(29).t }), /积分不足/)
})
test('虚拟资料不会自动发布、接单或加入候选', () => {
  const data = initial()
  const terms = fixture().t
  assert.equal(data.orders.length, 0)
  assert.throws(() => act(data, '', 0, { type: 'publish', terms }), /登录/)
  data.people[1].online = true
  Object.assign(data.people[0], { account: true, online: true })
  const published = act(data, '', 0, { type: 'publish', terms })
  assert.deepEqual(published.orders[0].pending, [])
  assert.throws(() => act(published, published.orders[0].id, 1, { type: 'offer', terms }), /登录/)
})
test('reject missing fields, expired deadlines, real contact markers, bad fees', () => {
  const { t } = fixture()
  for (const fields of [
    { points: -5 },
    { points: 51 },
    { points: 0 },
    { points: 1.2 },
    { place: '' },
    { food: '' },
    { due: NaN },
    { due: Date.now() - 1000 },
    { note: '请加微信' },
  ]) {
    assert.throws(() => check({ ...t, ...fields }))
  }
  assert.ok(sensitive('联系方式 000-0000-0000'))
})
test('offline mode is disclosed and partial requests keep missing fields blank', async () => {
  const { draft, source } = await extract('帮我带份热干面', new AbortController().signal)
  assert.equal(draft.food, '热干面')
  assert.equal(draft.place, '')
  assert.equal(draft.points, '')
  assert.match(source, /请核对/)
})
test('documented example has two confirmations, settlement and two reviews', () => {
  const log = JSON.parse(readFileSync('docs/协议/example.json', 'utf8'))
  assert.equal(log.length, 15)
  assert.equal(new Set(log.map((m) => m.from)).size, 3)
  assert.ok(log.every((m) => m.from >= 24 && m.to >= 24))
  assert.equal(log[5].from, 26)
  assert.equal(log[6].from, 25)
  assert.deepEqual(log[6].payload.terms, log[9].payload.terms)
  assert.equal(log[12].payload.points, log[9].payload.terms.points)
  assert.equal(log.filter((m) => m.type === 'chat').length, 2)
  for (const [i, m] of log.entries()) {
    assert.equal(m.seq, i + 1)
    assert.equal(m.ownerConfirmed, !['invite', 'screen', 'release'].includes(m.type))
    assert.equal(m.taskId, log[0].taskId)
  }
  assert.deepEqual(
    log.filter((m) => m.ownerConfirmed && m.type !== 'chat').map((m) => m.type),
    ['publish', 'decline', 'offer', 'agree', 'pickup', 'deliver', 'settle', 'review', 'review'],
  )
})
