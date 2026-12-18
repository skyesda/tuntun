import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  ChevronRight,
  Clock3,
  LoaderCircle,
  MapPin,
  PencilLine,
  ShieldCheck,
  Sparkles,
  X,
  ArrowRight,
  CalendarClock,
} from 'lucide-react'
import { clock, due, extract, foodIcon, relative, when, type Student } from './campus.ts'
import { check, status, type Terms, type Order } from './engine.ts'
import { landmarks } from './match.ts'
import { empty, type Draft } from './shared.ts'

function tile(i: number) {
  return { backgroundPosition: `${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%` }
}
export function Avatar({
  id,
  size = 44,
  live = false,
}: {
  id: number
  size?: number
  live?: boolean
}) {
  return (
    <span className="avatar" aria-hidden style={{ width: size, height: size, ...tile(id) }}>
      {live && <i />}
    </span>
  )
}
export function Food({ food }: { food: string }) {
  return <span className="food" role="img" aria-label={food} style={tile(foodIcon(food))} />
}
export function Coin({ n }: { n: number }) {
  return (
    <span className="coin">
      <i aria-hidden>★</i>
      <b>{n}</b> 积分
    </span>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = prev
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="sheet">
        <div className="sheetTitle">
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Listing({
  o,
  people,
  open,
  market = false,
}: {
  o: Order
  people: Student[]
  open: () => void
  market?: boolean
}) {
  const t = o.terms,
    p = people[o.owner],
    expired = t.due <= Date.now() && o.phase === 'open'
  const state = expired ? '已超时' : status[o.phase]
  return (
    <button className="listing" onClick={open}>
      <Food food={t.food} />
      <span className="listingText">
        <span className="row titleLine">
          <strong>{t.food}</strong>
          {!market && <span className="tag">{state}</span>}
        </span>
        <span className="route">
          <span>
            <MapPin />
            {t.shop || '就近取餐'} <ArrowRight />
            {t.place}
          </span>
          <i />
          <span>
            <Clock3 />
            {when(t.due)} 前
          </span>
        </span>
        <span className="by">
          <Avatar id={p.avatar} size={22} />
          {p.name}的豚豚<span>·</span>
          {relative(o.created)}发布
        </span>
      </span>
      <span className="listingEnd">
        <Coin n={t.points} />
        <span className="soft small">
          {market ? '我来帮忙' : '查看进度'}
          <ChevronRight size={15} />
        </span>
      </span>
    </button>
  )
}
export function Summary({ terms: t }: { terms: Terms }) {
  return (
    <div className="summary">
      <div className="row">
        <Food food={t.food} />
        <div className="grow">
          <strong>{t.food}</strong>
          <p>{t.note || '无特殊备注'}</p>
        </div>
        <Coin n={t.points} />
      </div>
      <dl>
        <dt>取餐地点</dt>
        <dd>{t.shop || '就近取餐'}</dd>
        <dt>交付地点</dt>
        <dd>{t.place}</dd>
        <dt>送达时间</dt>
        <dd>{when(t.due)} 前</dd>
      </dl>
    </div>
  )
}
export function TermFields({
  d,
  change,
  editing = false,
}: {
  d: Draft
  change: (d: Draft) => void
  editing?: boolean
}) {
  function bind(k: keyof Draft) {
    return {
      value: d[k],
      onChange: (e: { target: { value: string } }) => change({ ...d, [k]: e.target.value }),
    }
  }
  return (
    <div className="fields">
      {!editing && (
        <>
          <label>
            想吃什么
            <input placeholder="例如，照烧鸡腿饭" maxLength={40} {...bind('food')} />
          </label>
          <label>
            取餐地点 <small>选填</small>
            <input list="campusSpots" placeholder="就近取餐" maxLength={30} {...bind('shop')} />
          </label>
        </>
      )}
      <label className="full">
        交付地点
        <datalist id="campusSpots">
          {landmarks.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <input
          list="campusSpots"
          placeholder="例如，南苑3栋楼下"
          maxLength={40}
          {...bind('place')}
        />
      </label>
      <label>
        最晚送达时间
        <span className="timeField">
          <select aria-label="送达日期" {...bind('day')}>
            <option value="0">今天</option>
            <option value="1">明天</option>
          </select>
          <input aria-label="送达时间" type="time" {...bind('time')} />
        </span>
      </label>
      <label>
        跑腿积分 <small>1–50</small>
        <input
          type="number"
          inputMode="numeric"
          min="1"
          max="50"
          placeholder="填写积分"
          {...bind('points')}
        />
      </label>
      {!editing && (
        <label className="full">
          口味和备注 <small>选填</small>
          <input maxLength={80} placeholder="例如，微辣，记得带筷子" {...bind('note')} />
        </label>
      )}
    </div>
  )
}
export const draftFrom = (t: Terms): Draft => ({
  ...t,
  time: clock(t.due),
  day: new Date(t.due).toDateString() === new Date().toDateString() ? '0' : '1',
  points: String(t.points),
})
export function asTerms(d: Draft): Terms {
  return {
    food: d.food.trim(),
    shop: d.shop.trim(),
    place: d.place.trim(),
    due: due(d),
    points: Number(d.points),
    note: d.note.trim(),
  }
}
export function DraftModal({
  text,
  close,
  publish,
}: {
  text: string
  close: () => void
  publish: (t: Terms) => Promise<void>
}) {
  const [d, setD] = useState<Draft>(empty),
    [source, setSource] = useState(''),
    [error, setError] = useState('')
  useEffect(() => {
    const ctrl = new AbortController()
    extract(text, ctrl.signal)
      .then(({ draft, source }) => {
        setD(draft)
        setSource(source)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) {
          setError(e.message)
          setSource('手动填写')
        }
      })
    return () => ctrl.abort()
  }, [text])
  const missing = [
    !d.food.trim() && '餐品',
    !d.place.trim() && '交付地点',
    !d.time && '送达时间',
    !d.points && '积分',
  ].filter(Boolean)
  async function submit() {
    try {
      const t = asTerms(d)
      check(t)
      await publish(t)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <Modal title="确认带饭任务卡" close={close} wide>
      {!source ? (
        <div className="loading">
          <Avatar id={0} size={88} />
          <strong>
            <LoaderCircle className="spin" /> 豚豚正在整理你的需求…
          </strong>
          <p>正在核对餐品、地点、时间和积分</p>
        </div>
      ) : (
        <>
          <div className="info">
            <Avatar id={0} size={38} />
            <div>
              <b>
                {missing.length
                  ? '再告诉我' + missing.join('、') + '吧。'
                  : '看看有没有要改的地方？'}
              </b>
              <small>
                {source === 'online' ? (
                  <>
                    <Sparkles size={13} /> 已整理好，请核对
                  </>
                ) : (
                  source
                )}
              </small>
            </div>
          </div>
          {text && <p className="draftSentence">{text}</p>}
          <TermFields
            d={d}
            change={(value) => {
              setD(value)
              setError('')
            }}
          />
          <p className="fine">
            <ShieldCheck />
            任务卡仅对候选人开放，校园动态只展示协作阶段。双方确认后预留积分，收餐时再结算。
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="ghost" onClick={close}>
              返回修改
            </button>
            <button className="primary" onClick={submit}>
              <Check />
              确认发布并匹配
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
export function Profile({
  p,
  save,
  mine = false,
  readonly = false,
  close,
}: {
  p: Student
  save: (r: Pick<Student, 'start' | 'end' | 'min' | 'range' | 'online'>) => Promise<void>
  mine?: boolean
  readonly?: boolean
  close: () => void
}) {
  const [s, set] = useState(p),
    [error, fail] = useState('')
  return (
    <Modal title={mine ? '我的接单规则' : '豚豚的接单规则'} close={close}>
      <div className="info">
        <Avatar id={p.avatar} size={58} live={p.online} />
        <div>
          <h3>
            {p.pet}豚 · {p.name}
          </h3>
          <p>
            {p.home}　{p.personality}
          </p>
        </div>
      </div>
      <fieldset disabled={readonly} className="fields profileFields">
        <label>
          空闲开始
          <input
            value={s.start}
            type="time"
            onChange={(e) => set({ ...s, start: e.target.value })}
          />
        </label>
        <label>
          空闲结束
          <input value={s.end} type="time" onChange={(e) => set({ ...s, end: e.target.value })} />
        </label>
        <label>
          最低积分
          <input
            value={s.min || ''}
            type="number"
            onChange={(e) => set({ ...s, min: Number(e.target.value) })}
          />
        </label>
        <label>
          活动范围（米）
          <input
            value={s.range || ''}
            type="number"
            onChange={(e) => set({ ...s, range: Number(e.target.value) })}
          />
        </label>
        <label className="full toggle">
          <input
            type="checkbox"
            checked={s.online}
            onChange={(e) => set({ ...s, online: e.target.checked })}
          />{' '}
          在线接收邀请
        </label>
      </fieldset>
      <p className="fine">
        <CalendarClock />
        按送达时段、全程路程和积分筛选，符合条件后由你决定是否接单。
      </p>
      {error && <p className="error">{error}</p>}
      {!readonly && (
        <button
          className="primary block"
          onClick={async () => {
            const { start, end, min, range, online } = s
            try {
              await save({ start, end, min, range, online })
            } catch (e) {
              fail((e as Error).message)
            }
          }}
        >
          <PencilLine />
          保存规则
        </button>
      )}
    </Modal>
  )
}
