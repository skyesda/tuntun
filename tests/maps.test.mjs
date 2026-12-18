import { createServer } from 'node:http'
import { mapApi } from '../server/amap.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { campusPath, trip } from '../src/match.ts'

test('地图与匹配共用同一条虚拟路径，含别名、自动选店和未知地点', () => {
  const t = { shop: '', place: '南苑三号楼楼下', points: 5, due: Date.now() + 3600000 }
  const p = { home: '南苑2栋', online: true, start: '00:00', end: '23:59', min: 1, range: 1500 }
  const route = campusPath(p.home, t)
  assert.deepEqual(
    route.nodes.map((n) => n.name),
    ['南苑2栋', '一食堂', '南苑3栋'],
  )
  assert.equal(route.length, 353)
  assert.equal(route.length, trip(p, t).length)
  assert.equal(campusPath('东苑1栋', { shop: '', place: '东门' }).nodes[1].name, '二食堂')
  assert.equal(campusPath(p.home, { ...t, shop: '第三食堂' }).nodes[1].name, '三食堂')
  assert.equal(campusPath(p.home, { ...t, place: '校外地点' }), null)
  assert.ok(route.nodes[1].coord[1] > route.nodes[2].coord[1])
})

test('地图代理只公开 JS Key，拒绝非授权路径和跨站请求，无配置时关闭', async (t) => {
  let api = mapApi('demo-js-key', 'demo-private-code')
  const server = createServer((req, res) => api(req, res, () => res.end('next')))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const root = 'http://127.0.0.1:' + server.address().port
  const config = root + '/api/amap/config'
  const res = await fetch(config)
  assert.deepEqual(await res.json(), { key: 'demo-js-key', proxy: '/_AMapService' })
  assert.equal(res.headers.get('cache-control'), 'private, no-store')
  assert.equal((await fetch(root + '/_AMapService/v3/place/text')).status, 404)
  assert.equal((await fetch(config, { method: 'POST' })).status, 403)
  assert.equal((await fetch(config, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403)
  api = mapApi('demo-js-key', '')
  assert.equal((await fetch(config)).status, 503)
})
