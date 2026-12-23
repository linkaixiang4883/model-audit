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
  tok_s: { e2e_avg: 31.8, gen_avg: 50.0, samples: 24 },
  groups: [
    { key: 'opendesign · deepseek-v4.1-flash', provider: 'opendesign', calls: 8,
      ttfb: { p50: 0.82, p95: 3.2, n: 8 }, duration: { p50: 4.1, p95: 9.1, n: 8 } },
    { key: 'opencode-go · deepseek-v4.1-flash-eco', provider: 'opencode-go', calls: 4,
      ttfb: { p50: 1.45, p95: 2.8, n: 4 }, duration: { p50: 7.2, p95: 12.4, n: 4 } }
  ],
  current: [{ provider: 'opendesign', model: 'deepseek-v4.1-flash', calls: 8, ttfb_p95: 3.2, dur_p95: 9.1,
              tok_s: { e2e_avg: 42.5, gen_avg: 61.2, samples: 7 } }] };
const HEALTH = { initialized: true, rows: 10, last_row_ts: Math.floor(Date.now() / 1000) - 60,
  meta: { patch_ok: '1' }, db_path: '<test>/model_audit.db' };
export function useQuery(opts) {
  if (opts && typeof opts.queryFn === 'function') opts.queryFn();
  if (opts && Array.isArray(opts.queryKey) && opts.queryKey[1] === 'settings')
    return { data: { retention_days: '30', initialized: true }, isPending: false, isFetching: false, isError: false };
  return { data: { summary: SUMMARY, perf: PERF, health: HEALTH }, isPending: false, isFetching: false, isError: false };
}
`)
writeModule('react/package.json', JSON.stringify({ name: 'react', type: 'module', main: 'index.js', exports: { '.': './index.js', './jsx-runtime': './jsx-runtime.js' } }))
writeModule('react/index.js', `
let cells = []; let cursor = 0;
export function __resetHookCursor(){ cursor = 0; }
export function __resetHooks(){ cells = []; cursor = 0; }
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
const settingsPages = []
globalThis.__calls = []
globalThis.__restCalls = []
const ctx = {
  rest: async (p, opts) => {
    globalThis.__calls.push(p)
    globalThis.__restCalls.push({ path: p, opts: opts || null })
    if (p.startsWith('/summary')) return { initialized: true, totals: {}, by_alias: [] }
    if (p.startsWith('/perf')) return { initialized: true, errors: {}, current: [] }
    if (p === '/settings' && opts && opts.method === 'PUT') return { ok: true, retention_days: String(opts.body.retention_days) }
    if (p === '/settings') return { initialized: true, retention_days: '30' }
    if (p === '/maintenance/prune') return { ok: true, deleted: 3, retention_days: '45' }
    return { initialized: true, rows: 0, meta: {} }
  },
  register: (c) => { registered.push(c); return () => {} },
  registerSettingsPage: (p) => { settingsPages.push(p); return () => {} }
}
mod.default.register(ctx)
const route = registered.find(c => c.area === 'routes')
const nav = registered.find(c => c.area === 'sidebar.nav')
const palette = registered.find(c => c.area === 'palette')
check('④ 注册 rail 页面 /model-audit', !!(route && route.data && route.data.path === '/model-audit' && typeof route.render === 'function'), JSON.stringify(route && route.data))
check('⑤ 注册侧栏导航', !!(nav && nav.data && nav.data.path === '/model-audit' && nav.data.label === '模型对账'), JSON.stringify(nav && nav.data))
check('⑥ 注册 ⌘K 命令', !!(palette && palette.data && typeof palette.data.run === 'function'))

function collect(node, out) {
  if (out === undefined) out = { text: [], buttons: [], inputs: [] }
  if (node == null || node === false) return out
  if (Array.isArray(node)) { for (const n of node) collect(n, out); return out }
  if (typeof node === 'string' || typeof node === 'number') { out.text.push(String(node)); return out }
  if (typeof node === 'object' && typeof node.type === 'function') { collect(node.type(node.props), out); return out }
  if (typeof node === 'object' && node.type === 'button') out.buttons.push(node)
  if (typeof node === 'object' && node.type === 'input') out.inputs.push(node)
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

// Settings ▸ Plugins 页（ctx.registerSettingsPage）
const settingsPage = settingsPages[0]
check('⑮ 注册 Settings ▸ Plugins 页', !!(settingsPage && settingsPage.title === '模型对账' && typeof settingsPage.render === 'function'),
      JSON.stringify(settingsPage && { id: settingsPage.id, title: settingsPage.title }))

function renderSettings() {
  if (reactStub.__resetHookCursor) reactStub.__resetHookCursor()
  let el = settingsPage.render()
  if (el && typeof el.type === 'function') el = el.type(el.props)
  return collect(el)
}

reactStub.__resetHooks()
let sv = renderSettings()
const spage = sv.text.join(' ')
check('⑯ 设置页渲染：保留天数 / 清理区 / 初始值 30',
      spage.includes('保留天数') && spage.includes('清理旧记录') && spage.includes('立即清理')
      && sv.inputs.some(i => i.props && String(i.props.value) === '30'), spage.slice(0, 160))

// 改值并保存 → PUT /settings
const input = sv.inputs[0]
if (input && input.props && typeof input.props.onChange === 'function') input.props.onChange({ target: { value: '45' } })
sv = renderSettings()
const saveBtn = sv.buttons.find(b => b.props && b.props.children === '保存')
check('⑰ 有「保存」按钮', !!saveBtn, JSON.stringify(sv.buttons.map(b => b.props && b.props.children)))
globalThis.__restCalls.length = 0
if (saveBtn) saveBtn.props.onClick()
await new Promise(resolve => setTimeout(resolve, 5))
const putCall = globalThis.__restCalls.find(c => c.path === '/settings' && c.opts && c.opts.method === 'PUT')
check('⑱ 保存走 PUT /settings {retention_days:45}',
      !!(putCall && putCall.opts.body && putCall.opts.body.retention_days === 45), JSON.stringify(putCall))
sv = renderSettings()
check('⑲ 保存后有成功提示', sv.text.join(' ').includes('已保存：保留 45 天'), sv.text.join(' ').slice(-80))

// 清理：两步确认 → POST /maintenance/prune
const pruneBtn = sv.buttons.find(b => b.props && b.props.children === '立即清理')
check('⑳ 有「立即清理」按钮', !!pruneBtn, JSON.stringify(sv.buttons.map(b => b.props && b.props.children)))
if (pruneBtn) pruneBtn.props.onClick()
sv = renderSettings()
const confirmBtn = sv.buttons.find(b => b.props && typeof b.props.children === 'string' && b.props.children.startsWith('确认清理'))
check('㉑ 第一次点击进入确认态', !!confirmBtn, JSON.stringify(sv.buttons.map(b => b.props && b.props.children)))
globalThis.__restCalls.length = 0
if (confirmBtn) confirmBtn.props.onClick()
await new Promise(resolve => setTimeout(resolve, 5))
const pruneCall = globalThis.__restCalls.find(c => c.path === '/maintenance/prune' && c.opts && c.opts.method === 'POST')
check('㉒ 确认后 POST /maintenance/prune', !!pruneCall, JSON.stringify(pruneCall))
sv = renderSettings()
check('㉓ 清理后有结果提示', sv.text.join(' ').includes('已清理 3 条'), sv.text.join(' ').slice(-100))

// 平均 tok/s 指标：概览卡（整体）+ 当前模型性能表列
check('㉔ 概览卡显示平均 tok/s（31.8 · 生成阶段 50.0 · 24 样本）',
      page.includes('平均 tok/s') && page.includes('31.8') && page.includes('生成阶段 50.0 tok/s')
      && page.includes('24 样本'), page.slice(0, 700))
check('㉕ 当前模型性能表显示平均 tok/s 列（42.5）',
      page.includes('42.5'), page.slice(-320))
const failed = results.filter(r => !r.ok).map(r => r.name)
console.log('')
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'DESKTOP: PASS')
process.exit(failed.length ? 1 : 0)
