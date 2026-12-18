import { useEffect, useRef, useState } from 'react'
import { Footprints, MapPinned, RefreshCw, Scan, ArrowRight } from 'lucide-react'
import { Modal } from './ui.tsx'
import type { Student } from './campus.ts'
import type { Terms } from './engine.ts'
import { campusPath } from './match.ts'
import './map.css'

type Path = NonNullable<ReturnType<typeof campusPath>>
type Pair = [number, number]
type MapInstance = {
  add(items: unknown[]): void
  remove(items: unknown[]): void
  setFitView(items: unknown[], immediately: boolean, padding: number[], maxZoom: number): void
  destroy(): void
}
type WalkResult = { routes?: { distance: number; time: number; steps: { path: unknown[] }[] }[] }
type SDK = {
  Map: new (el: HTMLElement, opts: object) => MapInstance
  Marker: new (opts: object) => unknown
  Polyline: new (opts: object) => unknown
  plugin(name: string, ready: () => void): void
  Walking: new () => { search(a: Pair, b: Pair, cb: (s: string, result: WalkResult) => void): void }
}
declare global {
  interface Window {
    AMap?: SDK
    _AMapSecurityConfig?: { serviceHost: string }
  }
}
let request: Promise<SDK> | undefined
async function loadMap() {
  if (window.AMap?.Map) return window.AMap
  if (!request)
    request = (async () => {
      const res = await fetch('/api/amap/config', { signal: AbortSignal.timeout(5000) })
      if (!res.ok) throw Error()
      const { key, proxy } = await res.json()
      window._AMapSecurityConfig = { serviceHost: new URL(proxy, location.origin).href }
      return new Promise<SDK>((resolve, reject) => {
        const script = document.createElement('script')
        const timer = setTimeout(fail, 12000)
        function fail() {
          clearTimeout(timer)
          script.remove()
          reject(Error())
        }
        script.onload = () => {
          if (!window.AMap?.Map) return fail()
          clearTimeout(timer)
          resolve(window.AMap)
        }
        script.onerror = fail
        script.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(key)
        document.head.append(script)
      })
    })().catch((e) => {
      request = undefined
      throw e
    })
  return request
}

const colors = ['#1767ef', '#ec7a23', '#079971']
const labels = ['出发', '取餐', '送达']
function Diagram({ nodes }: Path) {
  const xs = nodes.map((n) => n.x),
    ys = nodes.map((n) => n.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const scale = Math.min(
    320 / Math.max(1, Math.max(...xs) - cx),
    170 / Math.max(1, Math.max(...ys) - cy),
  )
  const points = nodes.map((n) => [380 + (n.x - cx) * scale, 220 - (n.y - cy) * scale])
  return (
    <svg className="mapSketch" viewBox="0 0 760 440" aria-label="虚拟路线示意图">
      {[0, 1].map((i) => (
        <polyline
          key={i}
          points={points.slice(i, i + 2).join(' ')}
          stroke={colors[i === 0 ? 0 : 2]}
          strokeWidth="7"
          strokeDasharray="12 8"
          fill="none"
        />
      ))}
      {points.map(([x, y], i) => {
        const same = (j: number) => points[j][0] === x && points[j][1] === y
        if (points.some((_, j) => j > i && same(j))) return null
        const label = labels
          .filter((_, j) => same(j))
          .map((l) => l[0])
          .join('·')
        const r = label.length * 12 + 16
        return (
          <g key={i} transform={`translate(${x},${y})`}>
            <rect
              x={-r}
              y="-28"
              rx="28"
              width={r * 2}
              height="56"
              fill={colors[i]}
              stroke="white"
              strokeWidth="4"
            />
            <text textAnchor="middle" dy="8" fill="white" fontSize="24">
              {label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
function Canvas({ route }: { route: Path }) {
  const box = useRef<HTMLDivElement>(null)
  const [state, set] = useState<'loading' | 'offline' | 'ready'>('loading')
  const [attempt, retry] = useState(0)
  const [walk, status] = useState('')
  const fit = useRef<() => void>(() => {})
  const plan = useRef<() => void>(() => {})
  useEffect(() => {
    let closed = false,
      map: MapInstance | undefined,
      timer: number | undefined
    set('loading')
    status('')
    loadMap()
      .then((api) => {
        if (closed || !box.current) return
        const coords = route.nodes.map((n) => n.coord)
        map = new api.Map(box.current, {
          center: coords[1],
          zoom: 16,
          viewMode: '2D',
          resizeEnable: true,
        })
        const markers = coords.flatMap((position, i) => {
          const same = (j: number) => coords[j].toString() === position.toString()
          if (coords.some((_, j) => j > i && same(j))) return []
          const label = labels
            .filter((_, j) => same(j))
            .map((l) => l[0])
            .join('·')
          return [
            new api.Marker({
              position,
              anchor: 'center',
              content: `<span class="mapDot" style="background:${colors[i]}">${label}</span>`,
            }),
          ]
        })
        const line = (path: unknown[], color: string, dash = false) =>
          new api.Polyline({
            path,
            strokeColor: color,
            strokeOpacity: 0.95,
            strokeWeight: 6,
            strokeStyle: dash ? 'dashed' : 'solid',
            isOutline: true,
            outlineColor: '#ffffff',
            borderWeight: 2,
            lineJoin: 'round',
          })
        const first = line(coords.slice(0, 2), colors[0], true)
        const last = line(coords.slice(1), colors[2], true)
        let layers = [...markers, first, last]
        map.add(layers)
        fit.current = () => map?.setFitView(layers, true, [50, 52, 60, 52], 18)
        fit.current()
        const observer = new ResizeObserver(() => {
          if (!closed) fit.current()
        })
        observer.observe(box.current)
        disconnect = () => observer.disconnect()
        plan.current = () => {
          status('规划中…')
          let ended = false
          const failed = () => {
            if (closed || ended) return
            ended = true
            status('规划暂不可用，已保留示意线')
          }
          timer = window.setTimeout(failed, 12500)
          try {
            api.plugin('AMap.Walking', () => {
              if (closed || ended) return
              try {
                new api.Walking().search(coords[1], coords[2], (s, result) => {
                  if (closed || ended) return
                  try {
                    const r = result.routes?.[0]
                    if (s !== 'complete' || !r?.steps?.length) return failed()
                    const path = r.steps.flatMap((step) => step.path)
                    if (!path.length) return failed()
                    // AMap snaps to nearby roads. Mark these short gaps as schematic.
                    const walkLines = [
                      line(path, colors[2]),
                      line([coords[1], path[0]], colors[2], true),
                      line([path.at(-1), coords[2]], colors[2], true),
                    ]
                    map!.add(walkLines)
                    map!.remove([last])
                    layers = [...markers, first, ...walkLines]
                    fit.current()
                    status(
                      `高德步行（送餐段）· ${r.distance} 米，约 ${Math.ceil(r.time / 60)} 分钟`,
                    )
                    ended = true
                    clearTimeout(timer)
                  } catch {
                    failed()
                  }
                })
              } catch {
                failed()
              }
            })
          } catch {
            failed()
          }
        }
        set('ready')
      })
      .catch(() => {
        if (!closed) set('offline')
      })
    let disconnect = () => {}
    return () => {
      closed = true
      clearTimeout(timer)
      disconnect()
      map?.destroy()
    }
  }, [attempt, route])
  return (
    <>
      <div className="mapFrame" role="group" aria-label="校园路线预览">
        <div ref={box} className="mapMount" />
        {state !== 'ready' && <Diagram {...route} />}
        {state === 'ready' && (
          <button className="mapFit" aria-label="显示全程" onClick={() => fit.current()}>
            <Scan />
          </button>
        )}
      </div>
      <div className="mapFooter" aria-live="polite">
        <span>
          <Footprints />
          {state === 'loading'
            ? '高德地图加载中…'
            : state === 'offline'
              ? '高德未连接 · 本地示意图'
              : walk || '取餐点 → 送达点'}
        </span>
        {state === 'offline' ? (
          <button className="link" onClick={() => retry((a) => a + 1)}>
            <RefreshCw />
            重试
          </button>
        ) : (
          !walk.startsWith('高德步行') && (
            <button
              className="link"
              disabled={state !== 'ready' || walk === '规划中…'}
              onClick={() => plan.current()}
            >
              高德步行规划
            </button>
          )
        )}
      </div>
    </>
  )
}

type Options = { people: Student[]; terms?: Terms }
export function CampusMap({ people, terms }: Options) {
  const [open, toggle] = useState(false)
  const [id, choose] = useState<number>()
  const who = people.find((p) => p.id === id) ?? people[0]
  const shop = terms?.shop ?? '一食堂',
    place = terms?.place ?? '南苑3栋'
  const home = who?.home
  if (!home) return null
  return (
    <>
      <button className={terms ? 'soft block routeOpen' : 'more'} onClick={() => toggle(true)}>
        <MapPinned />
        {terms ? '查看路线' : '校园地图'}
      </button>
      {open && (
        <Modal title={terms ? '带饭路线' : '校园地图 · 路线预览'} wide close={() => toggle(false)}>
          <div className="mapSheet">
            <div className="mapOptions">
              <select
                aria-label="切换出发人"
                value={who.id}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pet} · {p.home}出发
                  </option>
                ))}
              </select>
              <span>{terms ? '本单路线' : '送往南苑3栋'}</span>
            </div>
            <RouteDetails
              key={JSON.stringify([home, shop, place])}
              home={home}
              place={place}
              shop={shop}
            />
          </div>
        </Modal>
      )}
    </>
  )
}
function RouteDetails({ home, shop, place }: { home: string; shop: string; place: string }) {
  const [route] = useState(() => campusPath(home, { shop, place }))
  if (!route) return <p>地点未识别，请使用虚拟校园地标。</p>
  return (
    <>
      <div className="mapStops">
        {route.nodes.map((n, i) => (
          <div key={i}>
            <small style={{ color: colors[i] }}>
              {labels[i]}
              {i === 1 && !shop ? ' · 推荐' : ''}
            </small>
            <strong>{n.name}</strong>
            {i < 2 && <ArrowRight />}
          </div>
        ))}
      </div>
      <Canvas route={route} />
      <div className="mapEstimate">
        全程预计 {route.length} 米 · {Math.ceil(route.length / 75) + 4} 分钟（含取餐）
      </div>
      <p className="mapNote">
        蓝色为去取餐，绿色为送餐。虚线为示意连接。地点为虚拟地标，路线仅供参考。
      </p>
    </>
  )
}
