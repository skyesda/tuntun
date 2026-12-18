import { openDemo } from './windows.mjs'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, realpathSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)))
process.chdir(root)
const windows = process.platform === 'win32'
const id = createHash('sha256')
  .update(windows ? root.toLowerCase() : root)
  .digest('hex')
  .slice(0, 24)
// The control channel belongs to this checkout. Never terminate a PID by port or process name.
const channel = windows ? '\\\\.\\pipe\\tuntun-' + id : join(tmpdir(), 'tuntun-' + id + '.sock')

async function request(action) {
  const socket = connect(channel)
  socket.setTimeout(60000, () => socket.destroy(new Error('等待豚豚响应超时，请检查启动窗口。')))
  try {
    await once(socket, 'connect')
    socket.write(action + '\n')
    let reply = ''
    for await (const chunk of socket) reply += chunk
    if (!reply) throw new Error('服务已退出，请重新启动。')
    console.log(reply)
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ECONNREFUSED') throw error
    if (action === 'stop') console.log('豚豚当前未运行。')
    else throw error
  } finally {
    socket.destroy()
  }
}

async function start(demo = false) {
  let vite
  let stopping
  const control = createServer((socket) => {
    socket.setTimeout(10000, () => socket.destroy())
    socket.on('error', () => socket.destroy())
    let command = ''
    socket.setEncoding('utf8')
    socket.on('data', async (chunk) => {
      command += chunk
      if (command.length > 16) return socket.destroy()
      if (!command.endsWith('\n')) return
      socket.removeAllListeners('data')
      socket.setTimeout(0)
      try {
        await ready
        if (command === 'stop\n') {
          await shutdown()
          socket.end('豚豚已停止。')
        } else if (command === 'demo\n' && !stopping) {
          openDemo(vite.resolvedUrls.local[0], id)
          socket.end('已打开独立协作窗口，' + vite.resolvedUrls.local[0])
        } else if (command === 'open\n' && !stopping) {
          vite.openBrowser()
          socket.end('豚豚已在运行，' + vite.resolvedUrls.local[0])
        } else socket.end('服务正在关闭。')
      } catch (error) {
        socket.destroy()
        console.error(error.message)
      }
    })
  })
  try {
    control.listen(channel)
    await once(control, 'listening')
  } catch (error) {
    if (error.code === 'EADDRINUSE') return request(demo ? 'demo' : 'open')
    throw error
  }
  function shutdown() {
    if (!stopping) {
      control.close()
      stopping = vite.close().then(() => console.log('豚豚已停止。'))
    }
    return stopping
  }
  async function launch() {
    if (!existsSync('node_modules/vite/bin/vite.js')) {
      console.log('正在安装项目依赖，请稍候…')
      execSync('npm ci', { stdio: 'inherit' })
    }
    const { createServer: createViteServer } = await import('vite')
    vite = await createViteServer({ server: { open: false } })
    await vite.listen()
    vite.printUrls()
    console.log('豚豚已启动。请保留此窗口，双击“停止豚豚.cmd”即可结束。')
    if (demo) openDemo(vite.resolvedUrls.local[0], id)
    else vite.openBrowser()
  }
  const ready = launch()
  try {
    await ready
  } catch (error) {
    control.close()
    await vite?.close()
    throw error
  }
}

try {
  if (process.argv[2] === 'start') await start()
  else if (process.argv[2] === 'demo') await start(true)
  else if (process.argv[2] === 'stop') await request('stop')
  else throw new Error('请使用 npm start 或 npm stop。')
} catch (error) {
  console.error('操作失败，' + error.message)
  process.exitCode = 1
}
