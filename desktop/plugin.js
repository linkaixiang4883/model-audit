/**
 * model-audit —— 桌面半：模型对账概览（纯 ESM、无构建、无 JSX）。
 *
 * 对账信息量比底部芯片大，所以使用 rail 页面（ROUTES_AREA + SIDEBAR_NAV_AREA）；
 * 这不代表 1.0 不显示插件 statusbar。另向 Settings ▸ Plugins 注册「模型对账」设置页
 * （ctx.registerSettingsPage：保留天数 + 立即清理）。数据全部来自本插件已有 REST：
 *   GET /api/plugins/model-audit/{health,summary,perf,settings}
 *   PUT /settings、POST /maintenance/prune
 * 不新增后端契约，也不改 agent 半的采集逻辑。
 */
import {
  host, queryClient, useQuery,
  ROUTES_AREA, SIDEBAR_NAV_AREA, PALETTE_AREA,
  Badge, Button, EmptyState, ErrorState
} from '@hermes/plugin-sdk'
import { useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'model-audit'
let rest = null // register(ctx) 注入

const S = {
  page: {
    height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box',
    padding: '28px 32px 32px', display: 'flex', flexDirection: 'column', gap: '18px',
    color: 'var(--ui-text-secondary)'
  },
  header: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' },
  title: { margin: 0, fontSize: '18px', lineHeight: '24px', fontWeight: 600, color: 'var(--ui-text-primary)' },
  subtitle: { margin: '4px 0 0', fontSize: '12px', lineHeight: '18px', color: 'var(--ui-text-tertiary)' },
  toolbar: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' },
  card: {
    display: 'flex', flexDirection: 'column', gap: '8px', padding: '14px 16px',
    border: '1px solid var(--ui-stroke-secondary)', borderRadius: '6px',
    background: 'var(--ui-bg-elevated)'
  },
  label: { fontSize: '12px', lineHeight: '17px', color: 'var(--ui-text-tertiary)' },
  value: { fontSize: '22px', lineHeight: '28px', fontWeight: 600, color: 'var(--ui-text-primary)', fontVariantNumeric: 'tabular-nums' },
  section: { display: 'flex', flexDirection: 'column', gap: '8px' },
  sectionTitle: { margin: 0, fontSize: '13px', lineHeight: '18px', fontWeight: 600, color: 'var(--ui-text-primary)' },
  sectionHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' },
  chartWrap: { display: 'flex', gap: '8px', padding: '14px 16px 10px', border: '1px solid var(--ui-stroke-secondary)', borderRadius: '6px', background: 'var(--ui-bg-elevated)' },
  yAxis: { display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '42px', height: '178px', textAlign: 'right', fontSize: '10px', lineHeight: '13px', color: 'var(--ui-text-quaternary)', fontVariantNumeric: 'tabular-nums' },
  yTick: { whiteSpace: 'nowrap' },
  plotWrap: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '7px' },
  plot: { height: '178px', display: 'flex', alignItems: 'flex-end', gap: '12px', borderBottom: '1px solid var(--ui-stroke-secondary)', backgroundImage: 'linear-gradient(to top, var(--ui-stroke-tertiary) 1px, transparent 1px)', backgroundSize: '100% 25%' },
  column: { flex: 1, minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  bars: { display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '3px', height: '100%' },
  bar: { width: '16px', minHeight: '1px', borderRadius: '2px 2px 0 0' },
  barP95: { background: 'var(--ui-accent)', opacity: 0.28 },
  barP50: { background: 'var(--ui-accent)', opacity: 0.9 },
  xLabels: { display: 'flex', gap: '12px' },
  xLabel: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px', textAlign: 'center', fontSize: '10px', lineHeight: '14px', color: 'var(--ui-text-secondary)' },
  xProvider: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ui-text-tertiary)' },
  xModel: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ui-text-primary)' },
  xCalls: { fontSize: '9px', color: 'var(--ui-text-quaternary)' },
  legend: { display: 'flex', alignItems: 'center', gap: '10px', fontSize: '10px', color: 'var(--ui-text-tertiary)' },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: '4px' },
  legendSwatch: { width: '9px', height: '9px', borderRadius: '2px', display: 'inline-block' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '12px' },
  th: { textAlign: 'left', padding: '6px 8px', borderBottom: '1px solid var(--ui-stroke-secondary)', color: 'var(--ui-text-quaternary)', fontWeight: 500 },
  td: { padding: '7px 8px', borderBottom: '1px solid var(--ui-stroke-tertiary)', color: 'var(--ui-text-secondary)', verticalAlign: 'top' },
  tdNum: { padding: '7px 8px', borderBottom: '1px solid var(--ui-stroke-tertiary)', color: 'var(--ui-text-primary)', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
  footnote: { fontSize: '11px', lineHeight: '16px', color: 'var(--ui-text-quaternary)' },
  footer: { display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid var(--ui-stroke-tertiary)', fontSize: '11px', color: 'var(--ui-text-quaternary)' },
  settingsPage: { height: '100%', minHeight: 0, overflowY: 'auto', boxSizing: 'border-box', padding: '24px 28px 28px', display: 'flex', flexDirection: 'column', gap: '18px', color: 'var(--ui-text-secondary)' },
  input: { width: '112px', padding: '6px 8px', fontSize: '13px', lineHeight: '18px', borderRadius: '6px', border: '1px solid var(--ui-stroke-secondary)', background: 'var(--ui-bg-primary)', color: 'var(--ui-text-primary)' }
}

function fmt(n) {
  const value = Number(n)
  return Number.isFinite(value) ? value.toLocaleString() : '—'
}

function ago(ts) {
  const value = Number(ts)
  if (!Number.isFinite(value) || value <= 0) return '—'
  const mins = Math.max(0, Math.floor((Date.now() / 1000 - value) / 60))
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins} 分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

function anomalyCount(totals) {
  return Number(totals.mismatch || 0) + Number(totals.new_route || 0) + Number(totals.body_mismatch || 0)
}

function fmtSec(value) {
  const n = Number(value)
  return Number.isFinite(n) ? `${n.toFixed(2)}s` : '—'
}

function fmtTps(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n.toFixed(1) : '—'
}

const WINDOWS = [
  { id: '24h', label: '24 小时', query: 'hours=24' },
  { id: '7d', label: '7 天', query: 'days=7' },
  { id: '30d', label: '30 天', query: 'days=30' }
]

function windowQuery(win) {
  const hit = WINDOWS.find(w => w.id === win)
  return hit ? hit.query : 'days=7'
}

function windowLabel(win) {
  const hit = WINDOWS.find(w => w.id === win)
  return hit ? hit.label : '7 天'
}

function useOverview(win) {
  const q = windowQuery(win)
  return useQuery({
    queryKey: [ID, 'overview', win],
    queryFn: async () => {
      const [summary, perf, health] = await Promise.all([
        rest(`/summary?${q}`),
        rest(`/perf?${q}&group=provider_model`),
        rest('/health')
      ])
      return { summary, perf, health }
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    staleTime: 30_000,
    retry: 1
  })
}

function StatCard({ label, value, hint }) {
  return jsxs('div', { style: S.card, children: [
    jsx('span', { style: S.label, children: label }),
    jsx('span', { style: S.value, children: value }),
    hint ? jsx('span', { style: S.footnote, children: hint }) : null
  ] })
}

function niceChartMax(value) {
  const n = Math.max(0.1, Number(value) || 0)
  const step = n > 20 ? 5 : n > 5 ? 1 : 0.5
  return Math.ceil(n / step) * step
}

function TimeCompareChart({ groups }) {
  const [metric, setMetric] = useState('ttfb')
  const metricLabel = metric === 'ttfb' ? 'TTFT' : '总耗时'
  const rows = (groups || []).map(group => {
    const stat = (metric === 'ttfb' ? group.ttfb : group.duration) || {}
    return {
      key: group.key || `${group.provider || '—'} · ${group.model || '—'}`,
      calls: group.calls,
      p50: stat.p50,
      p95: stat.p95
    }
  }).filter(row => row.p50 != null || row.p95 != null).sort((a, b) => Number(b.p50 || 0) - Number(a.p50 || 0)).slice(0, 8)
  const max = niceChartMax(Math.max(0.001, ...rows.map(row => Number(row.p95 != null ? row.p95 : row.p50) || 0)))
  const ticks = [max, max * 0.75, max * 0.5, max * 0.25, 0]
  const pct = value => `${Math.min(100, ((Number(value) || 0) / max) * 100)}%`
  const partsOf = key => {
    const parts = String(key).split(' · ')
    return { provider: parts[0] || '—', model: parts.slice(1).join(' · ') || '—' }
  }

  const toggle = (next) => setMetric(next)
  return jsxs('div', { style: S.section, children: [
    jsxs('div', { style: S.sectionHead, children: [
      jsxs('div', { children: [
        jsx('h2', { style: S.sectionTitle, children: '时间对照' }),
        jsx('p', { style: S.footnote, children: `${metricLabel} 柱状图 · 深色 p50 · 浅色 p95 · 按 p50 排序，最多 8 组` })
      ] }),
      jsxs('div', { style: S.toolbar, children: [
        jsx(Button, { variant: metric === 'ttfb' ? 'secondary' : 'ghost', size: 'xs', onClick: () => toggle('ttfb'), children: 'TTFT' }),
        jsx(Button, { variant: metric === 'duration' ? 'secondary' : 'ghost', size: 'xs', onClick: () => toggle('duration'), children: '总耗时' })
      ] })
    ] }),
    jsxs('div', { style: S.legend, children: [
      jsxs('span', { style: S.legendItem, children: [jsx('span', { style: { ...S.legendSwatch, background: 'var(--ui-accent)', opacity: 0.9 } }), 'p50'] }),
      jsxs('span', { style: S.legendItem, children: [jsx('span', { style: { ...S.legendSwatch, background: 'var(--ui-accent)', opacity: 0.28 } }), 'p95'] })
    ] }),
    rows.length
      ? jsxs('div', { style: S.chartWrap, 'data-slot': 'model-audit-time-chart', 'data-orientation': 'vertical', children: [
          jsx('div', { style: S.yAxis, children: ticks.map((tick, index) => jsx('span', { style: S.yTick, children: fmtSec(tick) }, `tick-${index}`)) }),
          jsxs('div', { style: S.plotWrap, children: [
            jsx('div', { style: S.plot, children: rows.map((row, index) => jsxs('div', {
              style: S.column,
              title: `${row.key} · p50 ${fmtSec(row.p50)} · p95 ${fmtSec(row.p95)}`,
              children: [jsxs('div', { style: S.bars, children: [
                jsx('div', { style: { ...S.bar, ...S.barP50, height: pct(row.p50) } }, 'p50'),
                jsx('div', { style: { ...S.bar, ...S.barP95, height: pct(row.p95 != null ? row.p95 : row.p50) } }, 'p95')
              ] })]
            }, `${row.key}-${index}`)) }),
            jsx('div', { style: S.xLabels, children: rows.map((row, index) => {
              const parts = partsOf(row.key)
              return jsxs('div', { style: S.xLabel, title: row.key, children: [
                jsx('span', { style: S.xProvider, children: parts.provider }),
                jsx('span', { style: S.xModel, children: parts.model }),
                jsx('span', { style: S.xCalls, children: row.calls != null ? `${fmt(row.calls)} 次` : '' })
              ] }, `label-${index}`)
            }) })
          ] })
        ] })
      : jsx('p', { style: S.footnote, children: '这个窗口还没有可聚合的时间样本。' })
  ] })
}

function OverviewPage() {
  const [win, setWin] = useState('7d')
  const query = useOverview(win)
  const data = query.data
  const summary = data && data.summary
  const perf = data && data.perf
  const health = data && data.health
  const totals = (summary && summary.totals) || {}
  const initialized = !summary || summary.initialized !== false
  const patchOk = health && health.meta && health.meta.patch_ok === '1'
  const errors = (perf && perf.errors) || {}

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: [ID, 'overview'] })
  }

  const header = jsxs('div', { style: S.header, children: [
    jsxs('div', { children: [
      jsxs('h1', { style: S.title, children: [
        '模型对账',
        patchOk
          ? jsx(Badge, { variant: 'success', size: 'xs', style: { marginLeft: '8px' }, children: '采集正常' })
          : jsx(Badge, { variant: 'warn', size: 'xs', style: { marginLeft: '8px' }, children: '采集未确认' })
      ] }),
      jsx('p', { style: S.subtitle, children: `最近 ${windowLabel(win)} · 请求 alias / 上游实际 model / 路由端点` })
    ] }),
    jsxs('div', { style: S.toolbar, children: [
      ...WINDOWS.map(w => jsx(Button, {
        variant: win === w.id ? 'secondary' : 'ghost',
        size: 'xs',
        onClick: () => setWin(w.id),
        children: w.label
      }, w.id)),
      jsx(Button, { variant: 'outline', size: 'xs', onClick: refresh, children: query.isFetching ? '刷新中…' : '刷新' })
    ] })
  ] })

  if (query.isError && !data) {
    return jsxs('div', { style: S.page, children: [header, jsx(ErrorState, {
      title: '读取失败',
      description: String((query.error && query.error.message) || query.error || '后端不可达'),
      children: jsx(Button, { variant: 'outline', size: 'sm', onClick: refresh, children: '重试' })
    })] })
  }
  if (!data && query.isPending) {
    return jsxs('div', { style: S.page, children: [header, jsx('p', { style: S.footnote, children: '加载中…' })] })
  }
  if (!initialized) {
    return jsxs('div', { style: S.page, children: [header, jsx(EmptyState, {
      title: '对账库尚未初始化',
      description: '先启动一次 agent 进程（桌面端 / 网关 / CLI），agent 半会建库。'
    })] })
  }

  const aliasRows = (summary && summary.by_alias) || []
  const currentRows = (perf && perf.current) || []
  const tps = (perf && perf.tok_s) || {}
  const cards = [
    { label: '调用总数', value: fmt(totals.calls), hint: `库内共 ${fmt(health && health.rows)} 条` },
    { label: '对账异常', value: fmt(anomalyCount(totals)), hint: `mismatch ${fmt(totals.mismatch)} · 新路由 ${fmt(totals.new_route)}` },
    { label: '无自证', value: fmt(totals.no_signal), hint: '结构性无自证 provider' },
    { label: 'HTTP 错误', value: fmt(errors.total), hint: `错误率 ${errors.rate == null ? '—' : `${Math.round(Number(errors.rate) * 1000) / 10}%`}` },
    { label: '平均 tok/s', value: fmtTps(tps.e2e_avg), hint: `生成阶段 ${fmtTps(tps.gen_avg)} tok/s · ${fmt(tps.samples)} 样本 · 含 TTFT` }
  ]

  return jsxs('div', { style: S.page, 'data-slot': 'model-audit-page', children: [
    header,
    jsx('div', { style: S.grid, children: cards.map(card => jsx(StatCard, { ...card }, card.label)) }),
    jsx(TimeCompareChart, { groups: perf && perf.groups }),
    jsx('div', { style: S.section, children: [
      jsx('h2', { style: S.sectionTitle, children: '按请求 alias' }),
      aliasRows.length
        ? jsx('table', { style: S.table, children: [
            jsx('thead', { children: jsx('tr', { children: [
              jsx('th', { style: S.th, children: 'alias' }),
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: '调用' }),
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: '异常' }),
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: '路由数' })
            ] }) }),
            jsx('tbody', { children: aliasRows.slice(0, 8).map((row, index) => jsx('tr', { children: [
              jsx('td', { style: S.td, children: row.alias || '(未知)' }),
              jsx('td', { style: S.tdNum, children: fmt(row.calls) }),
              jsx('td', { style: S.tdNum, children: fmt(row.anomalies) }),
              jsx('td', { style: S.tdNum, children: fmt(row.routes) })
            ] }, `${row.alias}-${index}`)) })
          ] })
        : jsx('p', { style: S.footnote, children: '这个窗口没有调用记录。' })
    ] }),
    jsx('div', { style: S.section, children: [
      jsx('h2', { style: S.sectionTitle, children: '当前模型性能' }),
      currentRows.length
        ? jsx('table', { style: S.table, children: [
            jsx('thead', { children: jsx('tr', { children: [
              jsx('th', { style: S.th, children: 'provider · model' }),
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: '调用' }),
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: 'TTFB p95' }),
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: '耗时 p95' }),
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: '平均 tok/s' })
            ] }) }),
            jsx('tbody', { children: currentRows.slice(0, 8).map((row, index) => jsx('tr', { children: [
              jsx('td', { style: S.td, children: `${row.provider || '—'} · ${row.model || '—'}` }),
              jsx('td', { style: S.tdNum, children: fmt(row.calls) }),
              jsx('td', { style: S.tdNum, children: row.ttfb_p95 == null ? '—' : `${row.ttfb_p95}s` }),
              jsx('td', { style: S.tdNum, children: row.dur_p95 == null ? '—' : `${row.dur_p95}s` }),
              jsx('td', {
                style: S.tdNum,
                title: row.tok_s ? `端到端 ${fmtTps(row.tok_s.e2e_avg)} · 生成阶段 ${fmtTps(row.tok_s.gen_avg)} tok/s（${fmt(row.tok_s.samples)} 样本）` : undefined,
                children: fmtTps(row.tok_s && row.tok_s.e2e_avg)
              })
            ] }, `${row.provider}-${row.model}-${index}`)) })
          ] })
        : jsx('p', { style: S.footnote, children: '还没有可聚合的性能样本。' })
    ] }),
    jsxs('div', { style: S.footer, children: [
      jsx('span', { children: `最后一条：${ago(health && health.last_row_ts)}` }),
      jsx('span', { children: patchOk ? '采集：正常' : '采集：未确认' })
    ] })
  ] })
}

function useSettings() {
  return useQuery({
    queryKey: [ID, 'settings'],
    queryFn: async () => await rest('/settings'),
    staleTime: 30_000,
    retry: 1
  })
}

/** Settings ▸ Plugins 页：保留天数（PUT /settings）+ 手动清理（POST /maintenance/prune）。
 *  不新增后端契约/状态文件：全部走已有 REST，rail 对账页不受影响。 */
function SettingsPage() {
  const query = useSettings()
  const data = query.data
  const [days, setDays] = useState(null)
  const [busy, setBusy] = useState(null)
  const [confirmPrune, setConfirmPrune] = useState(false)
  const [notice, setNotice] = useState(null)
  const value = days != null ? days : String(data && data.retention_days != null ? data.retention_days : '')
  const initialized = !data || data.initialized !== false
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: [ID, 'settings'] }) }

  const header = jsxs('div', { children: [
    jsx('h1', { style: S.title, children: '模型对账' }),
    jsx('p', { style: S.subtitle, children: '留存天数与手动清理 · 模型对账插件设置' })
  ] })

  if (query.isError && !data) {
    return jsxs('div', { style: S.settingsPage, children: [header, jsx(ErrorState, {
      title: '读取设置失败',
      description: String((query.error && query.error.message) || query.error || '后端不可达'),
      children: jsx(Button, { variant: 'outline', size: 'sm', onClick: refresh, children: '重试' })
    })] })
  }
  if (!data && query.isPending) {
    return jsxs('div', { style: S.settingsPage, children: [header, jsx('p', { style: S.footnote, children: '加载中…' })] })
  }

  const save = async () => {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1 || n > 3650) {
      setNotice({ kind: 'err', text: '保留天数需为 1–3650 的整数' })
      return
    }
    setBusy('save'); setNotice(null)
    try {
      const res = await rest('/settings', { method: 'PUT', body: { retention_days: n }, timeoutMs: 15_000 })
      const saved = res && res.retention_days != null ? String(res.retention_days) : String(n)
      setDays(saved)
      setNotice({ kind: 'ok', text: `已保存：保留 ${saved} 天` })
      refresh()
      void queryClient.invalidateQueries({ queryKey: [ID, 'overview'] })
    } catch (err) {
      setNotice({ kind: 'err', text: `保存失败：${String((err && err.message) || err || '后端不可达')}` })
    } finally {
      setBusy(null)
    }
  }

  const prune = async () => {
    setConfirmPrune(false); setBusy('prune'); setNotice(null)
    try {
      const res = await rest('/maintenance/prune', { method: 'POST', body: {}, timeoutMs: 20_000 })
      setNotice({ kind: 'ok', text: `已清理 ${fmt(res && res.deleted)} 条早于保留天数的记录` })
      refresh()
      void queryClient.invalidateQueries({ queryKey: [ID, 'overview'] })
    } catch (err) {
      setNotice({ kind: 'err', text: `清理失败：${String((err && err.message) || err || '后端不可达')}` })
    } finally {
      setBusy(null)
    }
  }

  return jsxs('div', { style: S.settingsPage, 'data-slot': 'model-audit-settings', children: [
    header,
    !initialized
      ? jsx('p', { style: S.footnote, children: '对账库尚未初始化：先启动一次 agent 进程（桌面端 / 网关 / CLI）后由 agent 半建库。' })
      : null,
    jsxs('div', { style: S.section, children: [
      jsx('h2', { style: S.sectionTitle, children: '保留天数' }),
      jsx('p', { style: S.footnote, children: '只作清理参数（1–3650 天），不会自动删除；只有在下面点「立即清理」才删除早于该天数的记录。' }),
      jsxs('div', { style: S.toolbar, children: [
        jsx('input', {
          type: 'number', min: 1, max: 3650, step: 1, value,
          'aria-label': '保留天数',
          style: S.input,
          disabled: busy !== null,
          onChange: event => { setDays(event && event.target ? String(event.target.value) : ''); setNotice(null) }
        }, 'retention-days'),
        jsx(Button, {
          variant: 'outline', size: 'xs',
          onClick: () => void save(),
          disabled: busy !== null,
          children: busy === 'save' ? '保存中…' : '保存'
        }, 'save')
      ] })
    ] }),
    jsxs('div', { style: S.section, children: [
      jsx('h2', { style: S.sectionTitle, children: '清理旧记录' }),
      jsx('p', { style: S.footnote, children: '删除早于保留天数的对账记录（不可恢复）。只清调用记录与 HTTP 错误明细，不改采集逻辑。' }),
      confirmPrune
        ? jsxs('div', { style: S.toolbar, children: [
            jsx(Button, {
              variant: 'outline', size: 'xs',
              onClick: () => void prune(),
              disabled: busy !== null,
              children: busy === 'prune' ? '清理中…' : `确认清理（删除早于 ${value || '—'} 天的记录）`
            }, 'prune-confirm'),
            jsx(Button, { variant: 'ghost', size: 'xs', onClick: () => setConfirmPrune(false), disabled: busy !== null, children: '取消' }, 'prune-cancel')
          ] })
        : jsx(Button, {
            variant: 'outline', size: 'xs',
            onClick: () => { setConfirmPrune(true); setNotice(null) },
            disabled: busy !== null,
            children: '立即清理'
          }, 'prune')
    ] }),
    notice
      ? jsx('p', { style: S.footnote, 'data-slot': 'model-audit-settings-notice', children: notice.text })
      : null
  ] })
}

export default {
  id: ID,
  name: '模型对账',
  register(ctx) {
    rest = (path, opts) => ctx.rest(path, opts)
    ctx.register({
      id: 'audit-page',
      area: ROUTES_AREA,
      data: { path: '/model-audit' },
      render: () => jsx(OverviewPage, {})
    })
    ctx.register({
      id: 'audit-nav',
      area: SIDEBAR_NAV_AREA,
      order: 85,
      data: { path: '/model-audit', label: '模型对账', codicon: 'pulse' }
    })
    ctx.register({
      id: 'audit-open',
      area: PALETTE_AREA,
      data: {
        id: 'model-audit.open',
        label: '打开模型对账',
        keywords: ['model', 'audit', 'model-audit', '对账'],
        run: () => host.navigate('/model-audit')
      }
    })
    // Settings ▸ Plugins 统一入口（v1.0.x 桌面）：老宿主没有 registerSettingsPage 就跳过
    if (typeof ctx.registerSettingsPage === 'function') {
      ctx.registerSettingsPage({
        id: 'settings',
        title: '模型对账',
        icon: 'pulse',
        order: 50,
        render: () => jsx(SettingsPage, {})
      })
    }
  }
}
