import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export function openDemo(url, id) {
  const roots = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ].filter(Boolean)
  const browser = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
    .flatMap((bin) => roots.map((dir) => join(dir, bin)))
    .find((path) => existsSync(path))
  if (!browser) {
    console.log('请用三个独立的浏览器配置或设备打开', url)
    return
  }
  let width = 1440,
    height = 860
  try {
    const screen = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Add-Type -AssemblyName System.Windows.Forms; $r=[System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; Write-Output $r.Width; Write-Output $r.Height',
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 6000 },
    )
      .trim()
      .split(/\s+/)
      .map(Number)
    if (screen[0] > 900 && screen[1] > 480) [width, height] = screen
  } catch {
    /* Use default window bounds. */
  }
  const col = Math.max(375, Math.floor(width / 3))
  for (let n = 0; n < 3; n++) {
    const profile = join(
      process.env.LOCALAPPDATA || tmpdir(),
      'TuntunCampus',
      id,
      'windows',
      String(n + 1),
    )
    mkdirSync(profile, { recursive: true })
    // Each visible window owns its own cookies. No credentials or orders are supplied.
    const child = spawn(
      browser,
      [
        '--user-data-dir=' + profile,
        '--no-first-run',
        '--no-default-browser-check',
        '--window-position=' + n * col + ',0',
        '--window-size=' + col + ',' + height,
        '--app=' + url,
      ],
      { detached: true, stdio: 'ignore' },
    )
    child.on('error', () => console.error('窗口启动失败，请在独立浏览器中打开', url))
    child.unref()
  }
  console.log(
    '三个窗口的登录相互独立。请三位参与者分别注册或登录不同的虚拟账号。结束后请分别退出登录。',
  )
}
