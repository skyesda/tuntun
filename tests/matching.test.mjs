import test from 'node:test'
import assert from 'node:assert/strict'
import { students } from '../src/campus.ts'
import { ranked, trip } from '../src/match.ts'

test('固定虚拟路线对照 · 同组最快可达的前三人', () => {
  // Independently specified, straight segments in this fixture are all multiples of 10 m.
  const now = new Date(2026, 11, 18, 11, 0).getTime()
  const people = [
    { home: '南苑3栋', min: 2, range: 800 },
    { home: '北苑3栋', min: 4, range: 1400 },
    { home: '南苑3栋', min: 1, range: 360, start: '11:08' },
    { home: '北苑3栋', min: 5, range: 750 },
    { home: '南苑3栋', min: 7, range: 1600 },
    { home: '北苑3栋', min: 3, range: 1600, start: '11:02' },
    { home: '南苑3栋', min: 1, range: 2000, online: false },
  ].map((props, id) => ({ ...students[0], account: true, online: true, id: id + 1, ...props }))
  // Origin to 一食堂 is 170 or 590 m. From 一食堂 to these endpoints: 170, 220, 590 m.
  const expectedRoutes = {
    南苑3栋: [340, 760, 340, 760, 340, 760, 340],
    图书馆南门: [390, 810, 390, 810, 390, 810, 390],
    北苑3栋: [760, 1180, 760, 1180, 760, 1180, 760],
  }
  let tasks = 0,
    selected = 0,
    hits = 0,
    empty = 0
  for (const [place, lengths] of Object.entries(expectedRoutes)) {
    for (const minutes of [5, 9, 12, 15, 17, 20, 25, 40]) {
      for (const points of [1, 2, 3, 4, 5, 7]) {
        const terms = {
          food: '鸡腿饭',
          shop: '一食堂',
          place,
          due: now + minutes * 60000,
          points,
          note: '',
        }
        const o = { owner: 0, id: 'test', excluded: [], terms }
        const expect = people
          .map((p, i) => ({
            id: p.id,
            km: lengths[i],
            time: [0, 0, 8, 0, 0, 2, 0][i] + 4 + Math.ceil(lengths[i] / 75),
          }))
          .filter(
            (v, i) =>
              i !== 6 && points >= people[i].min && v.km <= people[i].range && v.time <= minutes,
          )
          .sort((a, b) => a.time - b.time || a.km - b.km || a.id - b.id)
          .slice(0, 3)
          .map((x) => x.id)
        const got = ranked({ people, orders: [] }, o, now)
          .filter((x) => !x.reason)
          .slice(0, 3)
          .map((x) => x.p.id)
        tasks++
        selected += got.length
        hits += got.filter((i) => expect.includes(i)).length
        if (!expect.length) empty++
        assert.deepEqual(got, expect, JSON.stringify({ place, minutes, points }))
      }
    }
  }
  console.log({ tasks, selected, hits, empty })
})
test('无效地点、已过期、已拒绝、忙碌、取餐点改变及资料卡禁止参与', () => {
  const now = new Date(2026, 11, 18, 11, 0).getTime()
  const p = { ...students[0], account: true, online: true, id: 1 }
  const terms = {
    food: '面',
    shop: '一食堂',
    place: '南苑三号楼',
    due: now + 30 * 60000,
    points: 4,
    note: '',
  }
  assert.equal(trip(p, terms, now).length, 340)
  assert.ok(trip(p, { ...terms, shop: '二食堂' }, now).length > 900)
  assert.match(trip(p, { ...terms, place: '陌生楼栋南门' }, now).reason, /识别/)
  assert.match(trip(p, { ...terms, due: now }, now).reason, /已过/)
  const people = [
    p,
    { ...p, id: 2, account: true, home: '北苑3栋' },
    { ...p, id: 3 },
    { ...p, id: 4 },
    { ...p, id: 5, account: false },
  ]
  const list = ranked(
    { people, orders: [{ id: 'busy', phase: 'picked', helper: 3 }] },
    { owner: 0, id: 'demo', terms, excluded: [4] },
    now,
  )
  assert.deepEqual(
    list.filter((x) => !x.reason).map((x) => x.p.id),
    [1, 2],
  )
})
