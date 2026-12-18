import type { Connect } from 'vite'

// JS API 2.0 serviceHost. Only forward the requests required by this map.
const services = new Set([
  '/v4/map/styles',
  '/v3/log/init',
  '/v3/direction/walking',
  '/v5/direction/walking',
])
export function mapApi(key: string, secret: string): Connect.NextHandleFunction {
  return async (req, res, next) => {
    const raw = req.url || ''
    const prefix = '/_AMapService'
    const config = raw === '/api/amap/config'
    if (!config && !raw.startsWith(prefix + '/')) return next()
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    function error(code: number) {
      res.writeHead(code, { 'Content-Type': 'application/json' })
      res.end('{"status":"0","info":"MAP_UNAVAILABLE"}')
    }
    if (req.method !== 'GET' || req.headers['sec-fetch-site'] === 'cross-site') return error(403)
    if (!key || !secret) return error(503)
    if (config) {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ key, proxy: prefix }))
      return
    }
    const [path, query] = raw.slice(prefix.length).split('?', 2)
    if (!services.has(path)) return error(404)
    try {
      const target = new URL(
        path,
        path === '/v4/map/styles' ? 'https://webapi.amap.com' : 'https://restapi.amap.com',
      )
      target.search = query || ''
      target.searchParams.set('key', key)
      target.searchParams.set('jscode', secret)
      const response = await fetch(target, {
        redirect: 'error',
        signal: AbortSignal.timeout(9000),
        headers: { Referer: req.headers.referer || 'http://127.0.0.1/' },
      })
      if (!response.ok) return error(502)
      const body = Buffer.from(await response.arrayBuffer())
      if (body.includes(secret)) return error(502)
      res.writeHead(200, {
        'Content-Type': response.headers.get('content-type') || 'application/json',
      })
      res.end(body)
    } catch {
      error(502)
    }
  }
}
