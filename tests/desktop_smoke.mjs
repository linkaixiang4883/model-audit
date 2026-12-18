/* model-audit 桌面半冒烟：桩 SDK → 真 ESM 装载 → 注册 → 渲染对账页。
 * 跑法：node tests/desktop_smoke.mjs desktop/plugin.js
 */
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const srcFile = path.resolve(process.argv[2] || 'desktop/plugin.js')
const results = []
const check = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
}
const root = mkdtempSync(path.join(tmpdir(), 'ma-desktop-'))
function writeModule(file, code) {
  const full = path.join(root, 'node_modules', file)
  mkdirSync(path.dirname(full), { recursive: true })
  writeFileSync(full, code, 'utf8')
}

writeModule('@hermes/plugin-sdk/package.json', JSON.stringify({ name: '@hermes/plugin-sdk', type: 'module', main: 'index.js', exports: { '.': './index.js' } }))
writeModule('@hermes/plugin-sdk/index.js', `
export const invalidates = [];
export const queryClient = { invalidateQueries: async (arg) => { invalidates.push(arg); } };
export const ROUTES_AREA = 'routes';
export const SIDEBAR_NAV_AREA = 'sidebar.nav';
export const PALETTE_AREA = 'palette';
export const Badge = (props) => ({ type: 'span', props: props || {} });
export const Button = (props) => ({ type: 'button', props: props || {} });
export const EmptyState = (props) => ({ type: 'div', props: { ...(props || {}), 'data-empty': true } });
export const ErrorState = (props) => ({ type: 'div', props: { ...(props || {}), 'data-error': true } });
export const host = { navigate: (p) => { globalThis.__nav = p; } };
const SUMMARY = { initialized: true,
  totals: { calls: 10, ok: 7, approved: 4, mismatch: 1, new_route: 1, body_mismatch: 0,
            body_only: 0, no_signal: 2, no_attestation: 0 },
  by_alias: [{ alias: 'deepseek-v4.1-flash', calls: 8, anomalies: 1, routes: 2 }] };
const PERF = { initialized: true, errors: { total: 1, rate: 0.1, by_status: { '429': 1 } },
  groups: [
    { key: 'opendesign · deepseek-v4.1-flash', provider: 'opendesign', calls: 8,
      ttfb: { p50: 0.82, p95: 3.2, n: 8 }, duration: { p50: 4.1, p95: 9.1, n: 8 } },
    { key: 'opencode-go · deepseek-v4.1-flash-eco', provider: 'opencode-go', calls: 4,
      ttfb: { p50: 1.45, p95: 2.8, n: 4 }, duration: { p50: 7.2, p95: 12.4, n: 4 } }
  ],
  current: [{ provider: 'opendesign', model: 'deepseek-v4.1-flash', calls: 8, ttfb_p95: 3.2, dur_p95: 9.1 }] };
const HEALTH = { initialized: true, rows: 10, last_row_ts: Math.floor(Date.now() / 1000) - 60,
  meta: { patch_ok: '1' }, db_path: '<test>/model_audit.db' };
export function useQuery(opts) {
  if (opts && typeof opts.queryFn === 'function') opts.queryFn();
  return { data: { summary: SUMMARY, perf: PERF, health: HEALTH }, isPending: false, isFetching: false, isError: false };
}
`)
writeModule('react/package.json', JSON.stringify({ name: 'react', type: 'module', main: 'index.js', exports: { '.': './index.js', './jsx-runtime': './jsx-runtime.js' } }))
writeModule('react/index.js', `
let cells = []; let cursor = 0;
export function __resetHookCursor(){ cursor = 0; }
export function useState(v){ const i = cursor++; if (cells[i] === undefined) cells[i] = v;
  return [cells[i], n => { cells[i] = typeof n === 'function' ? n(cells[i]) : n }]; }
export function useRef(v){ const i = cursor++; if (cells[i] === undefined) cells[i] = { current: v }; return cells[i]; }
export function useEffect(fn, deps){ const i = cursor++; const prev = cells[i];
  if (!prev || !deps || !prev.deps || deps.some((d, k) => d !== prev.deps[k])) cells[i] = { deps: deps || null }; }
export default {};
`)
writeModule('react/jsx-runtime.js', `export function jsx(type, props, key) { return { type, props: props || {}, key }; } export function jsxs(type, props, key) { return { type, props: props || {}, key }; } export const Fragment = 'Fragment';`)

const reactStub = await import(pathToFileURL(path.join(root, 'node_modules', 'react', 'index.js')).href)
const target = path.join(root, 'plugin.mjs')
copyFileSync(srcFile, target)
const mod = await import(pathToFileURL(target).href)
check('① 默认导出存在', !!mod.default)
check('② id = model-audit', mod.default && mod.default.id === 'model-audit', mod.default && mod.default.id)
check('③ register 是函数', mod.default && typeof mod.default.register === 'function')

const registered = []
globalThis.__calls = []
const ctx = {
  rest: async (p) => {
    globalThis.__calls.push(p)
    if (p.startsWith('/summary')) return { initialized: true, totals: {}, by_alias: [] }
    if (p.startsWith('/perf')) return { initialized: true, errors: {}, current: [] }
    return { initialized: true, rows: 0, meta: {} }
  },
  register: (c) => { registered.push(c); return () => {} }
}
mod.default.register(ctx)
const route = registered.find(c => c.area === 'routes')
const nav = registered.find(c => c.area === 'sidebar.nav')
const palette = registered.find(c => c.area === 'palette')
check('④ 注册 rail 页面 /model-audit', !!(route && route.data && route.data.path === '/model-audit' && typeof route.render === 'function'), JSON.stringify(route && route.data))
check('⑤ 注册侧栏导航', !!(nav && nav.data && nav.data.path === '/model-audit' && nav.data.label === '模型对账'), JSON.stringify(nav && nav.data))
check('⑥ 注册 ⌘K 命令', !!(palette && palette.data && typeof palette.data.run === 'function'))

function collect(node, out) {
  if (out === undefined) out = { text: [], buttons: [] }
  if (node == null || node === false) return out
  if (Array.isArray(node)) { for (const n of node) collect(n, out); return out }
  if (typeof node === 'string' || typeof node === 'number') { out.text.push(String(node)); return out }
  if (typeof node === 'object' && typeof node.type === 'function') { collect(node.type(node.props), out); return out }
  if (typeof node === 'object' && node.type === 'button') out.buttons.push(node)
  if (node && node.props) collect(node.props.children, out)
  return out
}

function renderPage() {
  if (reactStub.__resetHookCursor) reactStub.__resetHookCursor()
  let el = route.render()
  if (el && typeof el.type === 'function') el = el.type(el.props)
  return collect(el)
}

let view
try {
  view = renderPage()
} catch (e) {
  check('⑦ 页面渲染不抛异常', false, String((e && e.stack) || e))
}
check('⑦ 页面渲染不抛异常', !!(view && view.text.length))
const page = view ? view.text.join(' ') : ''
check('⑧ 页面有标题/统计/alias', page.includes('模型对账') && page.includes('按请求 alias') && page.includes('deepseek-v4.1-flash'), page.slice(0, 180))
check('⑨ 时间对照图：竖向柱状图与两组对比', page.includes('时间对照') && page.includes('柱状图') && page.includes('opencode-go') && page.includes('deepseek-v4.1-flash-eco') && page.includes('p50') && page.includes('p95'), page.slice(0, 300))
check('⑩ 时间对照图有总耗时切换', page.includes('总耗时'))
check('⑪ 默认窗口 7 天（/summary?days=7 与 /perf?days=7）',
      globalThis.__calls.includes('/summary?days=7') && globalThis.__calls.includes('/perf?days=7&group=provider_model'),
      JSON.stringify(globalThis.__calls))

// 24 小时窗口：点按钮后按 hours=24 取数（summary 与 perf 都换窗口）
const btn24 = view ? view.buttons.find(b => b.props && b.props.children === '24 小时') : null
check('⑫ 有「24 小时」窗口按钮', !!btn24, JSON.stringify((view ? view.buttons : []).map(b => b.props && b.props.children)))
globalThis.__calls.length = 0
if (btn24) btn24.props.onClick()
const view24 = renderPage()
const page24 = view24.text.join(' ')
check('⑬ 点 24 小时后按 hours=24 取 /summary 与 /perf',
      globalThis.__calls.includes('/summary?hours=24') && globalThis.__calls.includes('/perf?hours=24&group=provider_model'),
      JSON.stringify(globalThis.__calls))
check('⑭ 副标题显示最近 24 小时', page24.includes('最近 24 小时'), page24.slice(0, 60))
const failed = results.filter(r => !r.ok).map(r => r.name)
console.log('')
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'DESKTOP: PASS')
process.exit(failed.length ? 1 : 0)
