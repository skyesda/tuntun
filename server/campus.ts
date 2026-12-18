import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import type { Connect } from 'vite'
import { students, type Student } from '../src/campus.ts'
import { act, type Store, type Order, type Action } from '../src/engine.ts'
import { apart, dorms } from '../src/match.ts'
import { timeline, type Snapshot } from '../src/live.ts'
import { isDemoLogin } from '../src/shared.ts'

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const passwordKey = (pass: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(pass, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
const lifetime = 7 * 86400
const offset = students.length - 1
export function dbFile() {
  const base = process.env.LOCALAPPDATA || join(homedir(), '.local', 'share')
  return join(base, 'TuntunCampus', hash(process.cwd().toLowerCase()).slice(0, 12), 'campus.sqlite')
}
class Problem extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}
type Input = {
  account: string
  password: string
  home: string
  actor?: number
  me: number
  id: string
  seq: number
  action: Action
}
export function campusApi(file = dbFile()) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS accounts(
      id INTEGER PRIMARY KEY, login TEXT NOT NULL COLLATE NOCASE UNIQUE,
      salt TEXT NOT NULL, secret BLOB NOT NULL, profile TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(
      token_hash TEXT PRIMARY KEY, uid INTEGER NOT NULL REFERENCES accounts(id),
      expires INTEGER NOT NULL, seen INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS user_sessions ON sessions(uid, seen);
    CREATE TABLE IF NOT EXISTS orders(
      id TEXT PRIMARY KEY, owner INTEGER NOT NULL, helper INTEGER,
      phase TEXT NOT NULL, created INTEGER NOT NULL, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS messages(
      task_id TEXT NOT NULL REFERENCES orders(id), seq INTEGER NOT NULL,
      kind TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(task_id,seq));
    CREATE TABLE IF NOT EXISTS transfers(
      task_id TEXT PRIMARY KEY REFERENCES orders(id), payer INTEGER NOT NULL,
      payee INTEGER NOT NULL, points INTEGER NOT NULL CHECK(points BETWEEN 1 AND 50));`)
  function tx<T>(work: () => T) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const value = work()
      db.exec('COMMIT')
      return value
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function persist(o: Order, prior = 0) {
    const { events, ...body } = o
    if (!prior)
      db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?)').run(
        o.id,
        o.owner,
        o.helper ?? null,
        o.phase,
        o.created,
        JSON.stringify(body),
      )
    else
      db.prepare('UPDATE orders SET helper=?,phase=?,body=? WHERE id=?').run(
        o.helper ?? null,
        o.phase,
        JSON.stringify(body),
        o.id,
      )
    const insert = db.prepare('INSERT INTO messages VALUES(?,?,?,?)')
    for (const m of events.slice(prior)) {
      insert.run(o.id, m.seq, m.type, JSON.stringify(m))
      if (m.type === 'settle')
        db.prepare('INSERT INTO transfers VALUES(?,?,?,?)').run(
          o.id,
          o.owner,
          o.helper!,
          o.terms.points,
        )
    }
  }
  function load(): Store {
    const people = structuredClone(students)
    const accounts = db
      .prepare(
        `SELECT a.id,profile,EXISTS(SELECT 1 FROM sessions s WHERE s.uid=a.id AND seen>? AND expires>?) AS live FROM accounts a ORDER BY a.id`,
      )
      .all(Date.now() - 45000, Date.now())
    for (const row of accounts) {
      const p: Student = JSON.parse(String(row.profile))
      p.id = Number(row.id) + offset
      p.online = p.online && !!row.live
      people[p.id] = p
    }
    // Preserve legacy rows on disk. Orders with unowned parties are outside the account workspace.
    const records = db
      .prepare(
        'SELECT body FROM orders WHERE owner>? AND (helper IS NULL OR helper>?) ORDER BY created DESC,rowid DESC',
      )
      .all(offset, offset)
    const orders: Order[] = records.map((r) => {
      const o: Order = JSON.parse(String(r.body))
      return { ...o, pending: o.pending.filter((id) => people[id]?.account), events: [] }
    })
    const index = new Map(orders.map((o) => [o.id, o]))
    for (const r of db.prepare('SELECT task_id,body FROM messages ORDER BY task_id,seq').iterate())
      index.get(String(r.task_id))?.events.push(JSON.parse(String(r.body)))
    return { people, orders }
  }
  function allowed(o: Order, me: number) {
    return o.owner === me || o.helper === me || (o.phase === 'open' && o.pending.includes(me))
  }
  function view(data: Store, uid: number, account: string): Snapshot {
    const me = uid + offset
    const people = data.people.map((p) => ({ ...p, distance: apart(data.people[me], p) }))
    const orders = data.orders
      .filter((o) => allowed(o, me))
      .map((o) => {
        if (o.owner === me) return o
        // Keep the original sequence IDs. Participants only receive their own conversation.
        const events = o.events.filter((m) => m.from === me || m.to === me || m.type === 'publish')
        return {
          ...o,
          events,
          revision: o.events.length,
          pending: o.pending.includes(me) ? [me] : [],
          excluded: [],
        }
      })
    return { me, account, store: { people, orders }, feed: timeline(data) }
  }
  function change(data: Store, me: number, b: Input) {
    if (b.me !== me) throw new Problem('登录身份已变化，请刷新页面', 409)
    const { id, action } = b
    if (b.actor !== undefined && b.actor !== me) throw new Problem('请由对应账号本人确认', 403)
    if (
      typeof action?.type !== 'string' ||
      ![
        'publish',
        'rules',
        'chat',
        'decline',
        'offer',
        'agree',
        'reject',
        'pickup',
        'deliver',
        'settle',
        'review',
        'cancel',
        'retry',
      ].includes(action.type)
    )
      throw new Problem('未知操作')
    const order = data.orders.find((o) => o.id === id)
    const first = action.type === 'publish' || action.type === 'rules'
    if (!first) {
      if (!order || !allowed(order, me)) throw new Problem('邀请已失效或无权处理', 403)
      // Independent chat messages may cross in transit without invalidating the quote.
      const chatOnly =
        action.type === 'chat' &&
        Number.isInteger(b.seq) &&
        b.seq > 0 &&
        b.seq < order.events.length &&
        order.events.slice(b.seq).every((m) => m.type === 'chat')
      if (order.events.length !== b.seq && !chatOnly)
        throw new Problem('对方刚刚更新了订单，请核对后重试', 409)
    }
    let next: Store
    try {
      next = act(data, id, me, action)
    } catch (e) {
      throw new Problem(e instanceof TypeError ? '请求内容不完整' : (e as Error).message)
    }
    if (action.type === 'rules')
      db.prepare('UPDATE accounts SET profile=? WHERE id=?').run(
        JSON.stringify(next.people[me]),
        me - offset,
      )
    else if (action.type === 'publish') persist(next.orders[0])
    else persist(next.orders.find((o) => o.id === id)!, order!.events.length)
    return next
  }
  const attempts = new Map<string, { at: number; count: number }>()
  const middleware: Connect.NextHandleFunction = async (req, res, next) => {
    if (!req.url?.startsWith('/api/campus/')) return next()
    const op = req.url.slice('/api/campus/'.length)
    const send = (status: number, data: object) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(data))
    }
    try {
      if (
        req.method !== 'POST' ||
        req.headers['x-tuntun'] !== 'campus' ||
        !req.headers.origin ||
        !['http://' + req.headers.host, 'https://' + req.headers.host].includes(req.headers.origin)
      )
        throw new Problem('仅支持同源请求', 403)
      let text = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        text += chunk
        if (text.length > 4096) throw new Problem('请求过长')
      }
      const b: Input = JSON.parse(text)
      const token = hash(
        req.headers.cookie?.match(/(?:^|;\s*)tt_session=([a-f0-9]{64})(?:;|$)/)?.[1] || '',
      )
      const cookie = (value: string) =>
        res.setHeader(
          'Set-Cookie',
          `tt_session=${value}; Path=/api/campus; HttpOnly; SameSite=Strict; Max-Age=${value ? lifetime : 0}${req.headers.origin?.startsWith('https:') ? '; Secure' : ''}`,
        )
      if (op === 'logout') {
        db.prepare('DELETE FROM sessions WHERE token_hash=?').run(token)
        cookie('')
        return send(200, { ok: true })
      }
      if (op === 'register' || op === 'login') {
        const { account, password, home } = b
        const demo = op === 'login' && isDemoLogin(account)
        if (
          typeof account !== 'string' ||
          (!demo && (!/^[a-zA-Z][a-zA-Z0-9_]{2,15}$/.test(account) || /\d{7}/.test(account)))
        )
          throw new Problem('请使用 3–16 位字母开头的虚拟账号，可含数字和下划线')
        const minimumLength = demo ? 6 : 8
        if (typeof password !== 'string' || password.length < minimumLength || password.length > 128)
          throw new Problem(`密码长度为 ${minimumLength}–128 位`)
        const source = req.socket.remoteAddress || ''
        const limiter = attempts.get(source)
        if (!limiter || Date.now() - limiter.at > 60000)
          attempts.set(source, { at: Date.now(), count: 1 })
        else if (++limiter.count > 20) throw new Problem('尝试次数过多，一分钟后再试', 429)
        const row = db.prepare('SELECT * FROM accounts WHERE login=?').get(account)
        const salt = op === 'login' && row ? String(row.salt) : randomBytes(16).toString('hex')
        const secret = await passwordKey(password, salt)
        if (op === 'login' && (!row || !timingSafeEqual(secret, row.secret as Uint8Array)))
          throw new Problem('账号或密码有误', 401)
        const newToken = randomBytes(32).toString('hex')
        const result = tx(() => {
          let uid = Number(row?.id)
          if (op === 'register') {
            if (!dorms.includes(home)) throw new Problem('请选择虚拟楼栋')
            if (db.prepare('SELECT id FROM accounts WHERE login=?').get(account))
              throw new Problem('该账号已使用，请换一个', 409)
            uid = Number(
              db
                .prepare("INSERT INTO accounts(login,salt,secret,profile) VALUES(?,?,?,'{}')")
                .run(account, salt, secret).lastInsertRowid,
            )
            const profile = {
              ...students[0],
              account: true,
              online: true,
              home,
              id: uid + offset,
              avatar: uid % 8,
              name: '星友' + String(uid).padStart(2, '0'),
              pet: '星星' + uid,
              personality: students[(uid - 1) % students.length].personality,
            }
            db.prepare('UPDATE accounts SET profile=? WHERE id=?').run(JSON.stringify(profile), uid)
          }
          db.prepare('DELETE FROM sessions WHERE expires<=? OR token_hash=?').run(Date.now(), token)
          db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(
            hash(newToken),
            uid,
            Date.now() + lifetime * 1000,
            Date.now(),
          )
          return view(load(), uid, account)
        })
        cookie(newToken)
        return send(200, result)
      }
      if (op !== 'state' && op !== 'act') throw new Problem('未知操作', 404)
      const result = tx(() => {
        const s = db
          .prepare(
            'SELECT uid,login,seen FROM sessions JOIN accounts ON uid=accounts.id WHERE token_hash=? AND expires>?',
          )
          .get(token, Date.now())
        if (!s) throw new Problem('请先登录', 401)
        const uid = Number(s.uid)
        if (Date.now() - Number(s.seen) > 9000)
          db.prepare('UPDATE sessions SET seen=? WHERE token_hash=?').run(Date.now(), token)
        let data = load()
        if (op === 'act') data = change(data, uid + offset, b)
        return view(data, uid, String(s.login))
      })
      send(200, result)
    } catch (e) {
      if (e instanceof Problem) send(e.status, { error: e.message })
      else if (e instanceof SyntaxError || e instanceof TypeError)
        send(400, { error: '请求格式不正确' })
      else {
        console.error('本地数据服务异常', (e as Error).name)
        send(500, { error: '本地数据服务异常，请稍后重试' })
      }
    }
  }
  return { middleware, close: () => db.close() }
}
