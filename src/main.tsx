import { AccountForm, Broadcast, campus } from './community.tsx'
import { timeline, type Snapshot } from './live.ts'
import { apart } from './match.ts'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Bell,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Clock3,
  House,
  Inbox,
  MessagesSquare,
  Network,
  Radio,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Utensils,
  Wallet,
  ArrowUpDown,
  CheckCircle2,
} from 'lucide-react'
import { balance, free, initial, type Order, type Action } from './engine.ts'
import { category, clock, distance, foodIcon, foods, sample, type Student } from './campus.ts'
import { Avatar, Coin, DraftModal, Listing, Modal, Profile } from './ui.tsx'
import { CampusMap } from './MapView.tsx'
import { OrderView } from './OrderView.tsx'
import { sensitive } from './shared.ts'
import './style.css'
import './responsive.css'
import './community.css'

const catalogue = initial()
const pages = [
  { id: 'home', label: '互助大厅', Icon: House },
  { id: 'orders', label: '我的互助单', Icon: ClipboardList },
  { id: 'live', label: '豚豚直播间', Icon: Radio },
  { id: 'network', label: '校园伙伴', Icon: Network },
]
function Peer({ p, open }: { p: Student; open: () => void }) {
  const now = clock(Date.now())
  const available = p.online && now >= p.start && now <= p.end
  return (
    <button className="peer" onClick={open}>
      <Avatar id={p.avatar} size={48} live={p.online} />
      <span className="grow">
        <strong>{p.pet}豚</strong>
        <span className="by">
          {p.home} <em>·</em> {distance(p.distance)}
        </span>
      </span>
      <span className={available ? 'tag green' : 'tag gray'}>
        {!p.account ? '未在线' : available ? '空闲中' : p.online ? '休息中' : '离线'}
      </span>
    </button>
  )
}
function NetworkPage({
  me,
  people,
  open,
}: {
  me: number
  people: Student[]
  open: (n: number) => void
}) {
  const [q, setQ] = useState(''),
    [online, only] = useState(false)
  const rows = [...people]
    .sort(
      (a, b) => Number(b.online) - Number(a.online) || Number(!!b.account) - Number(!!a.account),
    )
    .filter(
      (p) =>
        (p.pet + '豚' + p.name + p.home + p.personality).includes(q.trim()) &&
        (!online || p.online),
    )
  return (
    <>
      <div className="pageHead">
        <div className="between">
          <h1>校园伙伴</h1>
          <CampusMap
            people={
              !people.some((p) => p.online && p.id !== me)
                ? catalogue.people.slice(1)
                : people
                    .filter((p) => p.online && p.id !== me)
                    .sort((a, b) => apart(people[me], a) - apart(people[me], b))
            }
          />
        </div>
        <p>
          {me ? people.filter((p) => p.online).length + ' 只豚豚在线 · ' : ''}
          点开头像，看看谁跟你顺路。
        </p>
      </div>
      <div className="toolbar">
        <label className="search">
          <Search />
          <input
            placeholder="搜索豚豚、昵称或楼栋"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button className={online ? 'soft' : 'ghost'} onClick={() => only(!online)}>
          只看在线
        </button>
      </div>
      <div className="network">
        {rows.map((p) => (
          <article className="panel" key={p.id}>
            <Peer p={p} open={() => open(p.id)} />
            <div className="by">
              <Clock3 /> {p.start}–{p.end}
              <em>·</em> ≥ {p.min} 积分
            </div>
            <button className="between" onClick={() => open(p.id)}>
              {p.name}
              {me && p.id === me ? '（我）' : ''} · {p.personality}
              <ChevronRight />
            </button>
          </article>
        ))}
      </div>
      {!rows.length && (
        <div className="empty">
          <Search />
          未找到符合条件的豚豚
        </div>
      )}
    </>
  )
}
function App({
  session,
  change,
}: {
  session: Snapshot | null
  change: (s: Snapshot | null) => void
}) {
  const me = session?.me ?? 0
  const data = session?.store ?? catalogue
  const self = data.people[me]
  const belongs = (o: Order) => o.owner === me || o.helper === me
  const [disconnected, offline] = useState(false)
  const saving = useRef(false),
    version = useRef(0)
  const authenticate = (value: Snapshot | null) => {
    version.current++
    if (value && !session && text.trim() && !sensitive(text))
      sessionStorage.setItem('tuntun:draft', text)
    history.replaceState(null, '', '#home')
    change(value)
  }
  useEffect(() => {
    if (!me) return
    let gone = false,
      running = false
    const sync = async () => {
      if (gone || running || saving.current) return
      const v = version.current
      running = true
      try {
        const fresh = await campus('state')
        if (!gone && v === version.current) {
          change(fresh)
          offline(false)
        }
      } catch {
        if (!gone) offline(true)
      } finally {
        running = false
      }
    }
    const timer = setInterval(sync, 3000)
    window.addEventListener('focus', sync)
    return () => {
      gone = true
      clearInterval(timer)
      window.removeEventListener('focus', sync)
    }
  }, [me, change])

  const [route, setRoute] = useState(location.hash.slice(1) || 'home')
  const [panel, setPanel] = useState(''),
    [profile, who] = useState(0),
    [text, type] = useState(() => (me ? (sessionStorage.getItem('tuntun:draft') ?? '') : ''))
  useEffect(() => {
    if (me && sessionStorage.getItem('tuntun:draft')) {
      sessionStorage.removeItem('tuntun:draft')
      setPanel('draft')
    }
  }, [me])
  const [filter, filterBy] = useState('全部'),
    [sort, sortBy] = useState('最新发布'),
    [mode, select] = useState('全部')
  const [now, tick] = useState(Date.now()),
    [msg, notify] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const close = () => setPanel('')
  const nav = (page: string) => {
    close()
    location.hash = page
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const hash = () => {
      setRoute(location.hash.slice(1) || 'home')
      close()
      window.scrollTo(0, 0)
    }
    const timer = setInterval(() => tick(Date.now()), 10000)
    window.addEventListener('hashchange', hash)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', hash)
    }
  }, [])
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => notify(''), 3000)
      return () => clearTimeout(timer)
    }
  }, [msg])
  const { orders, people } = data
  const current = orders.find((o) => o.id === route)
  const mine = orders.filter(belongs)
  const invites = orders.filter(
    (o) => o.phase === 'open' && o.pending.includes(me) && o.terms.due > now,
  )
  const active = [...invites, ...mine.filter((o) => !['done', 'cancelled'].includes(o.phase))]
  const market = orders
    .filter(
      (o) =>
        o.phase === 'open' &&
        o.owner !== me &&
        !o.excluded.includes(me) &&
        o.terms.due > now &&
        (filter === '全部' || category(foodIcon(o.terms.food)) === filter),
    )
    .sort((a, b) =>
      sort === '最新发布'
        ? b.created - a.created
        : sort === '积分最高'
          ? b.terms.points - a.terms.points
          : a.terms.due - b.terms.due,
    )
  const peers = people
    .filter((p) => p.id !== me && p.online)
    .map((p) => ({ ...p, distance: apart(self, p) }))
    .sort((a, b) => a.distance - b.distance)
  const showRule = (id: number) => {
    if (!me && !id) return setPanel('auth')
    who(id)
    setPanel('rules')
  }
  const open = (o: Order) => nav(o.id)
  async function commit(a: Action) {
    if (saving.current) throw Error('正在提交，请稍候')
    saving.current = true
    version.current++
    try {
      if (!session) throw Error('请登录后再操作')
      const fresh = await campus('act', {
        me,
        id: route,
        seq: current?.revision ?? current?.events.length ?? 0,
        action: a,
      })
      if (!fresh) throw Error('请重新登录')
      change(fresh)
      const next = fresh.store
      if (a.type === 'publish') {
        type('')
        open(next.orders[0])
      }
      if (a.type === 'decline') {
        nav('live')
        notify('已婉拒，本单仅可查看公开动态')
      }
      if (a.type === 'rules') {
        close()
        notify('接单规则已保存')
      }
    } finally {
      saving.current = false
    }
  }
  const cards = (rows: Order[], board = false) =>
    rows.map((o) => (
      <Listing key={o.id} o={o} people={people} open={() => open(o)} market={board} />
    ))
  const menu = (
    <>
      {pages.map(({ id, label, Icon }) => (
        <button
          key={id}
          onClick={() => nav(id)}
          className={route === id || (id === 'orders' && current) ? 'selected' : ''}
        >
          <Icon />
          {label}
        </button>
      ))}
    </>
  )
  function start() {
    if (sensitive(text)) return notify('请移除真实联系方式和支付信息')
    if (!session) {
      return setPanel('auth')
    }
    setPanel('draft')
  }
  const filtered = [...invites, ...mine].filter(
    (o) =>
      mode === '全部' ||
      (mode === '进行中' && active.includes(o)) ||
      (mode === '我发布的' && o.owner === me) ||
      (mode === '我帮忙的' && o.helper === me) ||
      (mode === '已完成' && o.phase === 'done'),
  )
  return (
    <>
      <header>
        <div className="wrap top">
          <button className="brand" onClick={() => nav('home')}>
            <img src="/logo.svg" alt="" />
            豚豚互助
          </button>
          <nav>{menu}</nav>
          <div className="tools">
            {!!me && (
              <button className="money" onClick={() => setPanel('wallet')}>
                <Coin n={balance(data, me)} />
              </button>
            )}
            <button
              className="icon bell"
              aria-label="通知"
              onClick={() => setPanel('notifications')}
            >
              <Bell />
              {!!active.length && <i />}
            </button>
            {!session && (
              <button className="authLink" onClick={() => setPanel('auth')}>
                登录 / 注册
              </button>
            )}
            <button
              className="account"
              aria-label="我的资料"
              onClick={() => setPanel(me ? 'me' : 'auth')}
            >
              <Avatar id={me ? self.avatar : 8} size={38} />
              <strong>{me ? self.name : '游客'}</strong>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {disconnected && (
          <p className="error">连接中断，正在尝试重新同步，页面可能不是最新状态。</p>
        )}
        {current ? (
          <OrderView
            key={current.id + current.phase}
            me={me}
            o={current}
            store={data}
            commit={commit}
            profile={showRule}
            back={() => nav(belongs(current) ? 'orders' : 'home')}
          />
        ) : route.startsWith('TT-') ? (
          <section className="panel empty">
            <Inbox />
            邀请已结束或该互助单不在此账号中
            <button className="primary" onClick={() => nav('orders')}>
              回到我的互助单
            </button>
          </section>
        ) : route === 'live' ? (
          <Broadcast
            feed={session?.feed ?? timeline(data)}
            me={me}
            people={people}
            ids={orders.map((o) => o.id)}
            open={nav}
            login={() => setPanel('auth')}
          />
        ) : route === 'network' ? (
          <NetworkPage
            me={me}
            people={people}
            open={(id) => {
              who(id)
              setPanel('rules')
            }}
          />
        ) : route === 'orders' ? (
          <>
            <div className="between pageHead">
              <h1>我的互助单</h1>
              <button className="primary" onClick={() => nav('home')}>
                <Utensils />
                找人带饭
              </button>
            </div>
            <section className="panel listPanel">
              <div className="panelHead">
                <div className="tabs">
                  {['全部', '进行中', '我发布的', '我帮忙的', '已完成'].map((m) => (
                    <button key={m} className={mode === m ? 'on' : ''} onClick={() => select(m)}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              {filtered.length ? (
                cards(filtered)
              ) : (
                <div className="empty">
                  <ClipboardList />
                  暂时没有符合条件的互助单
                  <button className="link" onClick={() => nav('home')}>
                    去大厅逛逛 <ArrowRight />
                  </button>
                </div>
              )}
            </section>
          </>
        ) : (
          <>
            <section className="hero">
              <div className="heroImage" />
              <div className="heroText">
                <h1>
                  今天想吃什么？<span>豚豚帮你带！</span>
                </h1>
                <p>一句话告诉豚豚，帮你找到顺路的同学</p>
                <form
                  className="composer"
                  onSubmit={(e) => {
                    e.preventDefault()
                    start()
                  }}
                >
                  <Sparkles />
                  <input
                    ref={input}
                    maxLength={180}
                    aria-label="带饭需求"
                    placeholder="帮我带份鸡腿饭到南苑3栋，12:30 前，5 积分"
                    value={text}
                    onChange={(e) => type(e.target.value)}
                  />
                  <button className="primary">
                    <Send />
                    找人带饭
                  </button>
                </form>
                <div className="quick">
                  <span>试试说</span>
                  {[2, 0, 1].map((n, i) => (
                    <button
                      key={n}
                      onClick={() => {
                        type(sample(n))
                        input.current?.focus()
                      }}
                    >
                      <span>{['🍜', '🍱', '🧋'][i]}</span>
                      {foods[n]}
                    </button>
                  ))}
                </div>
              </div>
              <small className="watermark">AI 生成</small>
            </section>
            {!!active.length && (
              <button className="resume" onClick={() => open(active[0])}>
                <Radio />
                {invites.length
                  ? '收到 ' + invites.length + ' 份新邀请'
                  : '你有 ' + active.length + ' 个进行中的互助单'}
                <span className="grow">{active[0].terms.food}</span>继续处理
                <ChevronRight />
              </button>
            )}
            <div className="columns">
              <section className="panel listPanel">
                <div className="panelHead">
                  <h2>
                    <MessagesSquare />
                    互助广场
                  </h2>
                  <div className="tabs">
                    {['全部', '正餐', '饮品', '小吃'].map((x) => (
                      <button
                        key={x}
                        className={filter === x ? 'on' : ''}
                        onClick={() => filterBy(x)}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                  <label className="sort">
                    <ArrowUpDown />
                    <span>{sort}</span>
                    <ChevronDown />
                    <select
                      value={sort}
                      aria-label="互助单排序"
                      onChange={(e) => sortBy(e.target.value)}
                    >
                      {['最新发布', '积分最高', '即将截止'].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {market.length ? (
                  cards(market, true)
                ) : (
                  <div className="empty">
                    <Inbox />
                    {me ? '暂时没有符合你规则的新邀请' : '登录后即可发单、接收邀请和查看进度'}
                    <button
                      className="link"
                      onClick={() => {
                        if (!me) return setPanel('auth')
                        filterBy('全部')
                        input.current?.focus()
                      }}
                    >
                      {me ? '发起带饭需求' : '去登录'} <ArrowRight />
                    </button>
                  </div>
                )}
              </section>
              <aside className="stack">
                <section className="panel nearby">
                  <div className="between">
                    <h2>
                      <Radio />
                      附近的豚豚
                    </h2>
                    <span className="live">
                      <i />
                      {peers.length} 在线
                    </span>
                  </div>
                  {!peers.length && (
                    <p className="intro">
                      {me
                        ? '附近还没有伙伴在线，稍后再来看看吧。'
                        : '登录后可查看在线同伴，接收自己的带饭邀请。'}
                    </p>
                  )}
                  {peers.slice(0, 5).map((p) => (
                    <Peer key={p.id} p={p} open={() => showRule(p.id)} />
                  ))}
                  <div className="mapLinks">
                    <button className="more" onClick={() => nav('network')}>
                      查看校园伙伴 <ArrowRight />
                    </button>
                    <CampusMap people={peers.length ? peers : catalogue.people.slice(1)} />
                  </div>
                </section>
                <button className="panel ruleLink" onClick={() => showRule(me)}>
                  <SlidersHorizontal />
                  <span className="grow">
                    <b>我的接单规则</b>
                    <span>设置空闲时间和积分偏好</span>
                  </span>
                  <ChevronRight />
                </button>
                <div className="fine">
                  <ShieldCheck />
                  请使用虚拟身份和积分，勿填写真实个人信息。
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
      <footer className="wrap">豚豚互助 · 校园带饭　|　插画由 AI 生成</footer>
      <nav className="bottom">{menu}</nav>
      {panel === 'auth' && <AccountForm close={close} accept={authenticate} />}
      {panel === 'draft' && (
        <DraftModal
          text={text.trim()}
          close={close}
          publish={(terms) => commit({ type: 'publish', terms })}
        />
      )}
      {panel === 'rules' && (
        <Profile
          mine={!!me && profile === me}
          readonly={!me || profile !== me}
          p={people[profile]}
          close={close}
          save={(rules) => commit({ type: 'rules', rules })}
        />
      )}
      {panel === 'me' && (
        <Modal title="我的资料" close={close}>
          <div className="info">
            <Avatar id={me ? self.avatar : 8} size={56} />
            <div>
              <h3>
                {self.name} · {session?.account}
              </h3>
              <p>
                {self.home} · {self.personality}
              </p>
            </div>
          </div>
          {session ? (
            <button
              className="link"
              onClick={async () => {
                try {
                  await campus('logout')
                  authenticate(null)
                } catch {
                  close()
                  notify('退出失败，请检查连接')
                }
              }}
            >
              退出登录
            </button>
          ) : (
            <button className="primary block" onClick={() => setPanel('auth')}>
              登录 / 注册
            </button>
          )}
          {[
            [SlidersHorizontal, '我的接单规则', () => showRule(me)],
            [Wallet, '积分明细', () => setPanel('wallet')],
            [CircleHelp, '如何使用豚豚', () => setPanel('help')],
          ].map(([Icon, label, fn]) => {
            const I = Icon as typeof Wallet
            return (
              <button key={String(label)} className="menuRow" onClick={fn as () => void}>
                <I />
                <span className="grow">{String(label)}</span>
                <ChevronRight />
              </button>
            )
          })}
        </Modal>
      )}
      {panel === 'help' && (
        <Modal title="如何使用豚豚" close={close}>
          <div className="prose">
            <p>输入带饭需求或选择示例，点「找人带饭」。留空提交也可以手动填写任务卡。</p>
            <p>
              邀请只会发到符合条件的在线账号。对方登录自己的账号，确认接单或婉拒。双方分别确认约定，帮忙方确认取餐和送达，发单方确认收餐，最后互评。
            </p>
            <p>豚豚会使用 AI 帮你整理需求，请核对任务卡再发布。只使用虚拟身份、校园地标和积分。</p>
          </div>
        </Modal>
      )}
      {panel === 'notifications' && (
        <Modal title="互助通知" close={close}>
          {active.length ? (
            active.map((o) => (
              <button className="menuRow" key={o.id} onClick={() => open(o)}>
                <Bell />
                <span className="grow">
                  <b>{o.terms.food}</b>
                  <span className="by">{o.events.at(-1)?.text}</span>
                </span>
                <ChevronRight />
              </button>
            ))
          ) : (
            <div className="empty">
              <CheckCircle2 />
              暂无待处理的互助单
            </div>
          )}
        </Modal>
      )}
      {panel === 'wallet' && (
        <Modal title="我的积分" close={close}>
          <div className="info">
            <Wallet />
            <div>
              <h3>可用 {free(data, me)} 积分</h3>
              <p>
                总额 {balance(data, me)} · 已预留 {balance(data, me) - free(data, me)}
              </p>
            </div>
          </div>
          <p className="fine">
            <ShieldCheck />
            积分仅用于校园互助，不可兑换现金。
          </p>
          {mine
            .filter((o) => ['done', 'review'].includes(o.phase))
            .map((o) => (
              <button className="menuRow" key={o.id} onClick={() => open(o)}>
                <span className="grow">{o.terms.food}</span>
                {o.owner === me ? '−' : '+'}
                {o.terms.points} 积分
              </button>
            ))}
          <div className="menuRow">
            <span className="grow">初始虚拟积分</span>+128 积分
          </div>
        </Modal>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  )
}
function Root() {
  const [session, change] = useState<Snapshot | null>()
  useEffect(() => {
    campus('state')
      .then(change)
      .catch(() => change(null))
  }, [])
  if (session === undefined)
    return (
      <div className="loading">
        <Avatar id={0} size={64} />
        豚豚正在上线…
      </div>
    )
  return <App key={session?.me ?? 0} session={session} change={change} />
}
createRoot(document.getElementById('root')!).render(<Root />)
