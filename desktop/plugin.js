/**
 * model-audit —— 桌面半：模型对账概览（纯 ESM、无构建、无 JSX）。
 *
 * 1.0 redesign 默认没有插件 status bar，所以这里用 rail 页面（ROUTES_AREA +
 * SIDEBAR_NAV_AREA）而不是芯片。数据全部来自本插件已有 REST：
 *   GET /api/plugins/model-audit/{health,summary,perf}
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
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '12px' },
  th: { textAlign: 'left', padding: '6px 8px', borderBottom: '1px solid var(--ui-stroke-secondary)', color: 'var(--ui-text-quaternary)', fontWeight: 500 },
  td: { padding: '7px 8px', borderBottom: '1px solid var(--ui-stroke-tertiary)', color: 'var(--ui-text-secondary)', verticalAlign: 'top' },
  tdNum: { padding: '7px 8px', borderBottom: '1px solid var(--ui-stroke-tertiary)', color: 'var(--ui-text-primary)', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' },
  footnote: { fontSize: '11px', lineHeight: '16px', color: 'var(--ui-text-quaternary)' },
  footer: { display: 'flex', justifyContent: 'space-between', gap: '12px', marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid var(--ui-stroke-tertiary)', fontSize: '11px', color: 'var(--ui-text-quaternary)' }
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

function useOverview(days) {
  return useQuery({
    queryKey: [ID, 'overview', days],
    queryFn: async () => {
      const [summary, perf, health] = await Promise.all([
        rest(`/summary?days=${days}`),
        rest(`/perf?days=${days}&group=provider_model`),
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

function OverviewPage() {
  const [days, setDays] = useState(7)
  const query = useOverview(days)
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
      jsx('p', { style: S.subtitle, children: `最近 ${days} 天 · 请求 alias / 上游实际 model / 路由端点` })
    ] }),
    jsxs('div', { style: S.toolbar, children: [
      jsx(Button, { variant: days === 7 ? 'secondary' : 'ghost', size: 'xs', onClick: () => setDays(7), children: '7 天' }),
      jsx(Button, { variant: days === 30 ? 'secondary' : 'ghost', size: 'xs', onClick: () => setDays(30), children: '30 天' }),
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
  const cards = [
    { label: '调用总数', value: fmt(totals.calls), hint: `库内共 ${fmt(health && health.rows)} 条` },
    { label: '对账异常', value: fmt(anomalyCount(totals)), hint: `mismatch ${fmt(totals.mismatch)} · 新路由 ${fmt(totals.new_route)}` },
    { label: '无自证', value: fmt(totals.no_signal), hint: '结构性无自证 provider' },
    { label: 'HTTP 错误', value: fmt(errors.total), hint: `错误率 ${errors.rate == null ? '—' : `${Math.round(Number(errors.rate) * 1000) / 10}%`}` }
  ]

  return jsxs('div', { style: S.page, 'data-slot': 'model-audit-page', children: [
    header,
    jsx('div', { style: S.grid, children: cards.map(card => jsx(StatCard, { ...card }, card.label)) }),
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
              jsx('th', { style: { ...S.th, textAlign: 'right' }, children: '耗时 p95' })
            ] }) }),
            jsx('tbody', { children: currentRows.slice(0, 8).map((row, index) => jsx('tr', { children: [
              jsx('td', { style: S.td, children: `${row.provider || '—'} · ${row.model || '—'}` }),
              jsx('td', { style: S.tdNum, children: fmt(row.calls) }),
              jsx('td', { style: S.tdNum, children: row.ttfb_p95 == null ? '—' : `${row.ttfb_p95}s` }),
              jsx('td', { style: S.tdNum, children: row.dur_p95 == null ? '—' : `${row.dur_p95}s` })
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

export default {
  id: ID,
  name: '模型对账',
  register(ctx) {
    rest = path => ctx.rest(path)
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
  }
}
