import { useState } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  LogIn,
  Radio,
  ShieldCheck,
  Users,
  MessageCircleMore,
} from 'lucide-react'
import { clock, type Student } from './campus.ts'
import { activity, type Pulse, type Snapshot } from './live.ts'
import { Avatar, Modal } from './ui.tsx'
import { dorms } from './match.ts'
import { isDemoLogin } from './shared.ts'

export async function campus(op: string, body: unknown = {}): Promise<Snapshot | null> {
  let response
  try {
    response = await fetch('/api/campus/' + op, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tuntun': 'campus' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    throw Error('暂时连不上豚豚，请稍后重试。')
  }
  if (op === 'state' && response.status === 401) return null
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw Error('登录暂不可用，请稍后重试。')
  const result = await response.json()
  if (!response.ok) throw Error(result.error || '操作失败，请稍后重试')
  return op === 'logout' ? null : result
}
export function AccountForm({
  close,
  accept,
}: {
  close: () => void
  accept: (s: Snapshot | null) => void
}) {
  const [register, mode] = useState(false),
    [account, name] = useState(''),
    [password, pass] = useState(''),
    [home, select] = useState('南苑3栋')
  const [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const demo = !register && isDemoLogin(account.trim())
  return (
    <Modal title={register ? '注册虚拟账号' : '登录豚豚互助'} close={close}>
      <div className="info">
        <Avatar id={0} size={52} />
        <div>
          <b>{register ? '给自己创建一个校园身份' : '欢迎回来，一起帮同学带饭吧'}</b>
          <p>使用虚构账号，不要填写姓名、学号或手机号。</p>
        </div>
      </div>
      <form
        className="loginForm"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          wait(true)
          fail('')
          try {
            accept(
              await campus(register ? 'register' : 'login', {
                account: account.trim(),
                password,
                home,
              }),
            )
          } catch (err) {
            fail((err as Error).message)
          } finally {
            wait(false)
          }
        }}
      >
        <label>
          虚拟账号
          <input
            required
            autoComplete="username"
            value={account}
            maxLength={16}
            onChange={(e) => name(e.target.value)}
            placeholder={register ? '字母开头，3–16 位，例 mint_08' : '输入你的账号'}
          />
        </label>
        <label>
          密码
          <input
            type="password"
            required
            autoComplete={register ? 'new-password' : 'current-password'}
            value={password}
            minLength={demo ? 6 : 8}
            maxLength={128}
            onChange={(e) => pass(e.target.value)}
            placeholder={register ? '至少 8 位，请使用独立密码' : '输入你的密码'}
          />
        </label>
        {register && (
          <label>
            虚拟楼栋
            <select value={home} onChange={(e) => select(e.target.value)}>
              {dorms.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
        )}
        <small>
          <ShieldCheck /> 仅本人可接单、确认见面或结算虚拟积分。
        </small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {register ? <KeyRound /> : <LogIn />}
          {busy ? '处理中…' : register ? '注册并登录' : '登录'}
        </button>
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => {
            mode(!register)
            fail('')
            pass('')
          }}
        >
          {register ? '已有账号，去登录' : '没有账号？立即注册'}
        </button>
      </form>
    </Modal>
  )
}
export function Broadcast({
  feed,
  people,
  me,
  open,
  ids,
  login,
}: {
  feed: Pulse[]
  people: Student[]
  me: number
  open: (id: string) => void
  ids: string[]
  login: () => void
}) {
  const [filter, choose] = useState('全部动态')
  const [focus, select] = useState('')
  const latest = feed.filter((p, i) => feed.findIndex((x) => x.taskId === p.taskId) === i)
  const focusItem = latest.find((m) => m.taskId === focus) ?? latest[0]
  const peer = focusItem && people[focusItem.from]
  const online = people
    .filter((p) => p.online)
    .sort((a, b) => Number(!!b.account) - Number(!!a.account) || a.distance - b.distance)
  const groups: Record<string, string[]> = {
    全部动态: [],
    匹配中: ['publish', 'invite', 'screen', 'decline', 'reject'],
    协商中: ['offer', 'agree'],
    送餐中: ['pickup', 'deliver'],
    已收餐: ['settle', 'review'],
  }
  const rows = feed.filter(
    (p) =>
      (!focus || p.taskId === focus) && (!groups[filter].length || groups[filter].includes(p.type)),
  )
  return (
    <>
      <section className="studio">
        <div>
          <span className="live">
            <i />
            {me ? '校园动态' : '请登录查看动态'} · {online.length} 只豚豚在线
          </span>
          <h1>豚豚直播间</h1>
          <p>看看大家正在忙什么。取送地点、积分和聊天内容仅在订单里可见。</p>
          {!me && (
            <button className="primary" onClick={login}>
              登录查看校园动态 <ArrowRight />
            </button>
          )}
        </div>
        <div className="broadcastPair">
          <div className="row">
            <Avatar id={peer?.avatar ?? 0} size={70} live={peer?.online ?? false} />
            <div className="waves">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <Avatar
              id={focusItem && focusItem.to !== focusItem.from ? people[focusItem.to].avatar : 1}
              size={70}
            />
          </div>
          <b>{peer ? peer.pet + '豚 · ' + activity[focusItem.type] : '豚豚们正在等新任务'}</b>
        </div>
      </section>
      <div className="columns studioCols">
        <section className="panel padded">
          <div className="between">
            <h2>
              <Radio />
              协作动态
            </h2>
            <span className="muted">{me ? '自动更新' : '未登录'}</span>
          </div>
          <div className="tabs">
            {Object.keys(groups).map((k) => (
              <button key={k} className={filter === k ? 'on' : ''} onClick={() => choose(k)}>
                {k}
              </button>
            ))}
          </div>
          {focus && (
            <button
              className="soft small"
              onClick={() => {
                select('')
                choose('全部动态')
              }}
            >
              查看所有互助单 ×
            </button>
          )}
          {!rows.length && (
            <div className="empty">
              <MessageCircleMore />
              暂时没有相关动态
              <button className="link" onClick={() => open('home')}>
                去发起互助 <ArrowRight />
              </button>
            </div>
          )}
          {rows.map((m) => {
            const p = people[m.from],
              involved = ids.includes(m.taskId)
            return (
              <div className="pulse" key={m.taskId + m.seq}>
                <Avatar id={p.avatar} size={42} live={p.online} />
                <div className="grow">
                  <strong>{p.pet}豚</strong>
                  {m.to !== m.from && (
                    <>
                      {' '}
                      <ArrowRightLeft /> <strong>{people[m.to].pet}豚</strong>
                    </>
                  )}
                  <p>{activity[m.type]}</p>
                  <small>{clock(Date.parse(m.at))}</small>
                </div>
                {involved ? (
                  <button className="link" onClick={() => open(m.taskId)}>
                    查看订单 <ChevronRight />
                  </button>
                ) : (
                  <button
                    className="link"
                    onClick={() => {
                      select(m.taskId)
                      choose('全部动态')
                    }}
                  >
                    看动态
                  </button>
                )}
              </div>
            )
          })}
        </section>
        <aside className="stack">
          <section className="panel padded">
            <h2>
              <Users />
              在线伙伴
            </h2>
            <div className="faces">
              {online.slice(0, 12).map((p) => (
                <div key={p.id}>
                  <Avatar id={p.avatar} size={42} live />
                  <small>{p.pet}豚</small>
                </div>
              ))}
            </div>
            <button className="more" onClick={() => open('network')}>
              查看校园伙伴 <ArrowRight />
            </button>
          </section>
          <section className="panel padded">
            <h2>
              <CheckCircle2 />
              消息与确认
            </h2>
            <p className="intro">豚豚可以帮忙传话。见面时间、地点和积分都需要双方亲自确认。</p>
          </section>
        </aside>
      </div>
    </>
  )
}
