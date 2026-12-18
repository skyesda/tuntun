import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomBytes } from 'node:crypto'
import { campusApi } from '../server/campus.ts'
import { balance } from '../src/engine.ts'

test('SQLite · 三位虚拟主人并发在线、权限隔离、聊天与原子结算、重连恢复', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tuntun-test-'))
  const path = join(dir, 'test.sqlite')
  let api = campusApi(path)
  const s = createServer((req, res) => api.middleware(req, res, () => res.end()))
  await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + s.address().port
  t.after(() => {
    s.close()
    api.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const pw = randomBytes(16).toString('hex')
  const client = () => {
    let cookie = ''
    return async (op, body = {}, expected = 200) => {
      const r = await fetch(origin + '/api/campus/' + op, {
        method: 'POST',
        headers: { Origin: origin, 'X-Tuntun': 'campus', Cookie: cookie },
        body: JSON.stringify(body),
      })
      if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
      const data = await r.json()
      assert.equal(r.status, expected, data.error || op)
      return data
    }
  }
  const [a, b, c] = [client(), client(), client()]
  const register = (account) => ({ account, password: pw, home: '南苑2栋' })
  const A = (await a('register', register('alpha'))).me
  const B = (await b('register', register('bravo'))).me
  const C = (await c('register', register('candy'))).me
  await c('register', register('alpha'), 409)
  const fresh = await a('state')
  assert.equal(fresh.store.orders.length, 0)
  assert.equal(fresh.store.people.filter((p) => p.online).length, 3)
  const terms = {
    food: '热干面',
    shop: '一食堂',
    place: '南苑3栋',
    due: Date.now() + 3600000,
    points: 5,
    note: '',
  }
  const o = (await a('act', { me: A, actor: A, action: { type: 'publish', terms } })).store
    .orders[0]
  assert.deepEqual(o.pending, [B, C])
  const task = async (who) => (await who('state')).store.orders.find((x) => x.id === o.id)
  const post = (who, me, actor, type, extra = {}, status = 200, seq) =>
    who('act', { me, id: o.id, actor, seq, action: { type, ...extra } }, status)
  const revision = async (who) => {
    const o = await task(who)
    return o.revision ?? o.events.length
  }
  const step = async (who, id, type, extra = {}) =>
    post(who, id, id, type, extra, 200, await revision(who))
  await post(a, A, 1, 'offer', { terms }, 403, o.events.length)
  await post(a, A, A, 'offer', { terms }, 400, o.events.length)
  await post(a, A, B, 'offer', { terms }, 403, o.events.length)
  await post(a, A, B, 'rules', { rules: {} }, 403)
  await step(b, B, 'offer', { terms: { ...terms, points: 6 } })
  assert.equal(await task(c), undefined)
  await step(b, B, 'chat', { text: '可以吗，少放一点葱？' })
  const lastChat = (await task(a)).events.length
  assert.equal((await task(a)).phase, 'offer')
  assert.equal((await task(a)).events.at(-1).payload.text, '可以吗，少放一点葱？')
  assert.ok(!JSON.stringify((await c('state')).feed).includes('少放'))
  await post(a, A, A, 'chat', { text: '需要，谢谢！' }, 200, lastChat - 1)
  assert.equal((await task(b)).events.at(-1).text, '需要，谢谢！')
  await post(b, B, A, 'agree', {}, 403, await revision(b))
  await step(a, A, 'agree')
  await post(a, A, B, 'pickup', {}, 403, await revision(a))
  await step(b, B, 'pickup')
  await step(b, B, 'deliver')
  const seq = (await task(a)).events.length
  await post(b, B, A, 'settle', {}, 403, seq)
  await post(a, A, A, 'settle', {}, 200, seq)
  await post(a, A, A, 'settle', {}, 409, seq)
  await step(a, A, 'review', { stars: 5, text: '谢谢！' })
  await post(a, A, B, 'review', { stars: 5, text: '' }, 403, await revision(a))
  await step(b, B, 'review', { stars: 5, text: '很顺利' })
  assert.equal(balance((await a('state')).store, A), 122)
  assert.equal(balance((await b('state')).store, B), 134)
  await a('logout')
  await a('state', {}, 401)
  api.close()
  api = campusApi(path)
  await a('login', register('alpha'))
  assert.equal((await task(a)).phase, 'done')
  assert.equal((await task(a)).events.filter((m) => m.type === 'settle').length, 1)
  assert.ok(C > B)
})
