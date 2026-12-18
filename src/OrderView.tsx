import { CampusMap } from './MapView.tsx'
import { trip, ranked } from './match.ts'
import { useRef, useState, useEffect } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Handshake,
  Send,
  MapPin,
  MessageCircleMore,
  PackageCheck,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react'
import { clock, when } from './campus.ts'
import { status, filterReason, free, type Store, type Order, type Action } from './engine.ts'
import { asTerms, Avatar, draftFrom, Modal, Summary, TermFields } from './ui.tsx'

const steps = ['发布需求', '豚豚匹配', '确认约定', '取餐送达', '双方互评']
type Props = {
  me: number
  o: Order
  store: Store
  commit: (a: Action) => Promise<void>
  back: () => void
  profile: (id: number) => void
}
export function OrderView({ me, o, store, commit, back, profile }: Props) {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [o.phase])
  const people = store.people
  const { phase, owner, helper, terms } = o
  const [editing, edit] = useState(false),
    [draft, setDraft] = useState(() => draftFrom(terms))
  const [error, fail] = useState(''),
    [confirm, ask] = useState<'cancel' | 'settle' | null>(null)
  const [stars, rate] = useState(0),
    [comment, write] = useState('')
  const chatPanel = useRef<HTMLElement>(null)
  const [onlyChat, filterChat] = useState(false)
  const messages = o.events.filter((m) => m.type === 'chat')
  const latest = messages.at(-1)
  function jumpChat() {
    filterChat(true)
    chatPanel.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  const [message, say] = useState(''),
    [chatError, chatFail] = useState('')
  const mine = owner === me,
    isMarket = phase === 'open' && !mine
  const paired = !!(people[owner].account && helper !== undefined && people[helper].account)
  const actor =
    isMarket || (phase === 'review' && !o.reviews[me])
      ? me
      : ['agreed', 'picked'].includes(phase) || (phase === 'review' && o.reviews[owner])
        ? helper!
        : owner
  const waiting = actor !== me
  const chatAllowed =
    helper !== undefined && ['offer', 'agreed', 'picked', 'delivered', 'review'].includes(phase)
  async function sendChat() {
    if (!message.trim()) return
    try {
      await commit({ type: 'chat', text: message.trim() })
      say('')
      chatFail('')
    } catch (e) {
      chatFail((e as Error).message)
    }
  }
  const person = people[actor]
  const partner = people[actor === owner ? helper! : owner]
  const reason = filterReason(person, terms)
  const expired = terms.due <= Date.now()
  const stage = {
    open: 1,
    offer: 2,
    agreed: 3,
    picked: 3,
    delivered: 3,
    review: 4,
    done: 5,
    cancelled: -1,
  }[phase]
  const diff =
    o.offer &&
    (terms.place !== o.offer.place || terms.due !== o.offer.due || terms.points !== o.offer.points)
  async function perform(a: Action) {
    try {
      await commit(a)
      edit(false)
      fail('')
      ask(null)
      rate(0)
      write('')
    } catch (e) {
      fail((e as Error).message)
      ask(null)
    }
  }
  const reasons = phase === 'open' && mine ? ranked(store, o).filter((x) => x.reason) : []
  const isResponding = isMarket
  return (
    <>
      <div className="crumb row">
        <button className="link" onClick={back}>
          <ArrowLeft />
          返回
        </button>
        <span>/</span> 互助单详情
        {(chatAllowed || messages.length > 0) && (
          <button className="soft small chatJump" onClick={jumpChat}>
            <MessageCircleMore />
            聊天 {messages.length || ''}
          </button>
        )}
      </div>
      <section className="panel progress">
        <div className="between">
          <h2>{status[phase]}</h2>
          <span className="live">
            <i />
            {paired ? '双方互助' : people.filter((p) => p.online).length + ' 只豚豚在线'}
          </span>
        </div>
        {stage >= 0 && (
          <ol>
            {steps.map((s, i) => (
              <li key={s} className={stage === i ? 'current' : stage > i ? 'passed' : ''}>
                <span>{stage > i ? <Check size={16} /> : i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        )}
      </section>
      <div className="columns detail">
        <div className="stack">
          <section className="panel padded">
            {phase === 'done' ? (
              <div className="finished">
                <CheckCircle2 />
                <h2>互助完成，感谢彼此！</h2>
                <p>
                  {people[owner].name}已向{people[helper!].name}转出 {terms.points} 虚拟积分
                </p>
                {[owner, helper!].map((id) => (
                  <div className="info" key={id}>
                    <Avatar id={people[id].avatar} />
                    <div>
                      <b>
                        {people[id].name}的评价　
                        <span className="gold">{'★'.repeat(o.reviews[id].stars)}</span>
                      </b>
                      <p>{o.reviews[id].text || '已完成评分'}</p>
                    </div>
                  </div>
                ))}
                <button className="primary" onClick={back}>
                  返回继续互助
                </button>
              </div>
            ) : phase === 'cancelled' ? (
              <p>本单已取消，没有发生积分转移。</p>
            ) : phase === 'open' && !isResponding ? (
              <>
                <div className="between">
                  <h2>
                    <Users />
                    匹配结果
                  </h2>
                  <span className="live">
                    <i />
                    {o.pending.length} 位待答复
                  </span>
                </div>
                <p className="intro">
                  {expired
                    ? '送达时间已过，请取消后重新发布。'
                    : o.pending.length
                      ? '邀请已送到对方账号，按预计到达时间排序。对方回复后，这里会自动更新。'
                      : '暂时没有顺路的同学，稍后可重新匹配，或取消后调整需求。'}
                </p>
                {o.pending.map((id) => (
                  <div key={id} className="candidate">
                    <Avatar id={people[id].avatar} live={people[id].online} />
                    <div className="grow">
                      <strong>
                        {people[id].pet}豚 · {people[id].name}
                      </strong>
                      <p>
                        {people[id].home} · ≥ {people[id].min} 积分 · {people[id].personality}
                      </p>
                      <p className="tripLine">
                        {trip(people[id], terms).reason ||
                          `全程约 ${trip(people[id], terms).length} m · 预计 ${trip(people[id], terms).minutes} 分钟`}
                      </p>
                    </div>
                    <span className="soft small">
                      {expired ? '已过期' : people[id].online ? '等本人答复' : '暂时离线'}
                    </span>
                  </div>
                ))}
                {reasons.length > 0 && (
                  <details className="reasonList">
                    <summary>查看暂不匹配的原因（{reasons.length}）</summary>
                    {reasons.map(({ p, reason }) => (
                      <p key={p.id}>
                        {p.pet}豚 · {reason}
                      </p>
                    ))}
                  </details>
                )}
                {!expired && (
                  <button className="ghost block" onClick={() => perform({ type: 'retry' })}>
                    重新匹配
                  </button>
                )}
              </>
            ) : waiting ? (
              <>
                <div className="info role">
                  <Avatar id={person.avatar} size={46} live={person.online} />
                  <div>
                    <h3>
                      等待{person.name}
                      {phase === 'offer'
                        ? '确认约定'
                        : phase === 'agreed'
                          ? '取餐'
                          : phase === 'picked'
                            ? '送达'
                            : phase === 'review'
                              ? '评价'
                              : '确认收餐'}
                    </h3>
                    <p>对方有新进展，我会马上告诉你。</p>
                  </div>
                </div>
                {phase === 'offer' && (
                  <div className="agreement">
                    你提出的约定　{o.offer!.place}　{when(o.offer!.due)} 前　{o.offer!.points} 积分
                  </div>
                )}
                <p>可以在下方聊天，沟通取餐或交接细节。</p>
              </>
            ) : (
              <>
                <div className="info role">
                  <Avatar id={person.avatar} size={50} />
                  <div className="grow">
                    <small>
                      <ArrowLeftRight size={14} /> {actor === owner ? '发单方' : '帮忙方'} ·
                      本人确认
                    </small>
                    <h3>
                      {person.name}和{person.pet}豚
                    </h3>
                  </div>
                </div>
                {isResponding ? (
                  <>
                    <h2>
                      愿意帮{people[owner].name}带{terms.food}吗？
                    </h2>
                    {reason || expired ? (
                      <div className="intro">
                        {expired ? '已超过送达时间' : `你的接单规则未通过，${reason}。`}
                        {!expired && (
                          <button className="link" onClick={() => profile(actor)}>
                            修改接单规则
                          </button>
                        )}
                        {o.pending.includes(me) && (
                          <button
                            className="ghost block"
                            onClick={() => perform({ type: 'decline' })}
                          >
                            这次不方便
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <p className="intro">
                          符合你的空闲时间、活动范围和积分要求。确认接单后，还要等对方确认约定。
                        </p>
                        {editing ? (
                          <TermFields d={draft} change={setDraft} editing />
                        ) : (
                          <div className="agreement">
                            <MapPin />
                            {terms.place}　{when(terms.due)} 前　{terms.points} 积分
                          </div>
                        )}
                        <button
                          className="link"
                          onClick={() => {
                            setDraft(draftFrom(terms))
                            edit(!editing)
                          }}
                        >
                          {editing ? '恢复原约定' : '协商时间、地点或积分'}
                        </button>
                        <div className="actions">
                          {o.pending.includes(me) && (
                            <button className="ghost" onClick={() => perform({ type: 'decline' })}>
                              这次不方便
                            </button>
                          )}
                          <button
                            className="primary"
                            onClick={() =>
                              perform({ type: 'offer', terms: editing ? asTerms(draft) : terms })
                            }
                          >
                            <Handshake />
                            确认接单及见面约定
                          </button>
                        </div>
                      </>
                    )}
                  </>
                ) : phase === 'offer' ? (
                  <>
                    <h2>
                      {partner.name}
                      {diff ? '提出了新约定' : '愿意帮忙带饭'}
                    </h2>
                    <p className="intro">
                      {diff
                        ? '请对照原任务卡，核实变更后再同意。'
                        : '请核对双方的见面地点、时间和跑腿积分。'}
                    </p>
                    <div className="agreement">
                      <MapPin />
                      {o.offer!.place}　{when(o.offer!.due)} 前　{o.offer!.points} 积分
                    </div>
                    <p className="fine">
                      <ShieldCheck />
                      同意后预留 {o.offer!.points} 积分，确认收餐才结算。当前可用{' '}
                      {free(store, owner)} 积分。
                    </p>
                    <div className="actions">
                      <button className="ghost" onClick={() => perform({ type: 'reject' })}>
                        不同意
                      </button>
                      <button className="primary" onClick={() => perform({ type: 'agree' })}>
                        确认约定并预留积分
                      </button>
                    </div>
                  </>
                ) : phase === 'review' ? (
                  <>
                    <h2>这次和{partner.name}的互助怎么样？</h2>
                    <p className="intro">
                      已结算 {terms.points} 积分。还需 {2 - Object.keys(o.reviews).length} 人评价。
                    </p>
                    <div className="stars">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <button
                          key={i}
                          aria-label={i + ' 星'}
                          aria-pressed={stars === i}
                          onClick={() => rate(i)}
                        >
                          <Star fill={i <= stars ? 'currentColor' : 'none'} />
                        </button>
                      ))}
                    </div>
                    <input
                      placeholder="说说你的感受（选填）"
                      maxLength={80}
                      value={comment}
                      onChange={(e) => write(e.target.value)}
                    />
                    <div className="actions">
                      <button
                        className="primary"
                        disabled={!stars}
                        onClick={() => perform({ type: 'review', stars, text: comment })}
                      >
                        提交我的评价
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2>
                      {phase === 'agreed'
                        ? '约定已确认，准备取餐'
                        : phase === 'picked'
                          ? '餐品已取，正在送达'
                          : partner.name + '已到达约定地点'}
                    </h2>
                    <p className="intro">
                      {phase === 'delivered'
                        ? '请核对餐品，拿到后再确认收餐。'
                        : `请将${terms.food}从${terms.shop || '就近取餐点'}带到${terms.place}，和${partner.name}见面交付。`}
                    </p>
                    <button
                      className="primary"
                      onClick={() =>
                        phase === 'delivered'
                          ? ask('settle')
                          : perform({ type: phase === 'agreed' ? 'pickup' : 'deliver' })
                      }
                    >
                      <PackageCheck />
                      {phase === 'agreed'
                        ? '确认已取餐'
                        : phase === 'picked'
                          ? '确认已送达'
                          : '确认收餐并结算'}
                    </button>
                  </>
                )}
              </>
            )}
            {chatAllowed && latest && (
              <button className="lastChat" onClick={jumpChat}>
                <Avatar id={people[latest.from].avatar} size={26} />
                <span>
                  {people[latest.from].name} · {latest.text}
                </span>
                <ChevronRight />
              </button>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </section>
          <section ref={chatPanel} className="panel padded chatPanel">
            <div className="between">
              <h2>
                <MessageCircleMore />
                豚豚聊天室
              </h2>
              {(chatAllowed || messages.length > 0) && (
                <button className="link filterChat" onClick={() => filterChat(!onlyChat)}>
                  {onlyChat ? '全部记录' : '只看传话'}
                </button>
              )}
            </div>
            {chatAllowed && (
              <>
                <p className="chatHint">聊天不会更改约定或扣除积分</p>
                <form
                  className="chatForm"
                  onSubmit={(e) => {
                    e.preventDefault()
                    sendChat()
                  }}
                >
                  <input
                    aria-label="发送消息"
                    value={message}
                    onChange={(e) => say(e.target.value)}
                    maxLength={160}
                    placeholder="让豚豚帮我传句话…"
                  />
                  <button className="primary" disabled={!message.trim()}>
                    <Send />
                    发送
                  </button>
                </form>
                <div className="quickWords">
                  {['有什么口味要求吗？', '麻烦带双筷子，谢谢！', '我已经到约定地点啦'].map((t) => (
                    <button key={t} onClick={() => say(t)}>
                      {t}
                    </button>
                  ))}
                </div>
                {chatError && <p className="error">{chatError}</p>}
              </>
            )}
            <div className="events chatLog" aria-live="polite">
              {onlyChat && !messages.length && (
                <p className="chatHint">还没有传话，试试问对方需要什么餐具。</p>
              )}
              {[...(onlyChat ? messages : o.events)].reverse().map((m) => (
                <div
                  className={
                    'event ' + (m.from === me ? 'sent ' : '') + (m.type === 'chat' ? 'talk' : '')
                  }
                  key={m.seq}
                >
                  <Avatar id={people[m.from].avatar} size={35} />
                  <div className="grow">
                    <div className="by">
                      <strong>{people[m.from].pet}豚</strong>
                      {m.to !== m.from && (
                        <>
                          <ArrowRight />
                          {people[m.to].pet}豚
                        </>
                      )}
                      {m.type === 'chat' ? (
                        <span className="tag">传话</span>
                      ) : (
                        m.ownerConfirmed && <span className="tag">本人确认</span>
                      )}
                      <time>{clock(Date.parse(m.at))}</time>
                    </div>
                    <p>{m.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
        <div className="stack">
          <section className="panel padded">
            <h2>
              <MessageCircleMore />
              {phase === 'offer' ? '原任务卡' : '带饭任务卡'}
            </h2>
            <Summary terms={terms} />
            <CampusMap
              terms={o.offer ?? terms}
              people={
                helper !== undefined
                  ? [people[helper]]
                  : isMarket
                    ? [people[me]]
                    : o.pending.map((id) => people[id])
              }
            />
            <div className="personLine">
              <Avatar id={people[owner].avatar} size={32} />
              {people[owner].name}
              <span>发单方</span>
            </div>
            {helper !== undefined && (
              <div className="personLine">
                <Avatar id={people[helper].avatar} size={32} />
                {people[helper].name}
                <span>帮忙方</span>
              </div>
            )}
            {['open', 'offer', 'agreed'].includes(phase) && !isMarket && (
              <button className="ghost block" onClick={() => ask('cancel')}>
                取消互助单
              </button>
            )}
          </section>
          <div className="fine">
            <ShieldCheck />
            请双方确认好见面时间、地点和积分，收到餐品后再结算。
          </div>
        </div>
      </div>
      {confirm && (
        <Modal
          title={confirm === 'cancel' ? '确定取消互助单？' : '确认收到餐品？'}
          close={() => ask(null)}
        >
          <p className="intro">
            {confirm === 'cancel'
              ? '邀请和约定将结束，预留积分会释放。'
              : `确认后将从${people[owner].name}的账户向${people[helper!].name}转出 ${terms.points} 虚拟积分，本单只能结算一次。`}
          </p>
          <div className="actions">
            <button className="ghost" onClick={() => ask(null)}>
              返回
            </button>
            <button className="primary" onClick={() => perform({ type: confirm })}>
              {confirm === 'cancel' ? '确认取消' : `收餐并转出 ${terms.points} 积分`}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
