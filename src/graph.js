/**
 * graph.js —— 私交关系图谱构图核心逻辑（免费精简版）
 * 职责：把「我的私交」表的记录数据，转换成 relation-graph 需要的 { nodes, links }
 *
 * 图谱规则：
 * 1. 中心放一个「我」节点，我 → 每位人脉连线，线上的文字 = 「关系」字段值
 * 2. 连线粗细 = 「亲密度」字段（1-5 星），未填按最低 1 处理
 * 3. 人脉 ↔ 人脉 的连线由「共同认识」link 字段驱动，无向、自动去重
 * 4. 筛选时"不匹配降透明度保留在图中"，保持整体关系网上下文
 */

import { t } from './i18n.js'

export const FIELD_NAMES = {
  name: '姓名/花名',
  relation: '关系',
  intimacy: '亲密度',
  coKnow: '共同认识',
  avatar: ['头像/照片', '头像'],
  tag: '人物标签'
}

export const ME_NODE_ID = '__me__'

export const RELATION_COLORS = {
  家人: '#e5484d',
  朋友: '#3b82f6',
  兄弟: '#0ea5a5',
  闺蜜: '#f59e0b',
  客户: '#22a06b',
  亲戚: '#f97316'
}
export const DEFAULT_NODE_COLOR = '#64748b'

export const MACARON_COLORS = {
  家人: { bg: '#f2b8c6', text: '#8c4a5a' },
  朋友: { bg: '#a8c8ec', text: '#3f5f85' },
  兄弟: { bg: '#9fd8d4', text: '#2f6b66' },
  闺蜜: { bg: '#f2d9a0', text: '#7d6634' },
  客户: { bg: '#b5dcc0', text: '#3f7355' },
  亲戚: { bg: '#f5c9a8', text: '#8a5a34' },
  _default: { bg: '#c3cbdc', text: '#4d566b' }
}

const CANVAS_BG = '#050505'
const LINE_MAIN = '#63636e'
const LINE_MAIN_DIM = 'rgba(99, 99, 110, 0.10)'
const LINE_CO = '#47474f'
const LINE_CO_DIM = 'rgba(71, 71, 79, 0.08)'
const LINE_TEXT = '#b8c2d4'
const LINE_TEXT_DIM = 'rgba(170, 184, 208, 0.15)'
const LINE_CO_TEXT = '#80808c'

export const GRAPH_OPTIONS = {
  layout: {
    layoutName: 'force',
    label: '力导向布局',
    minDistanceBetweenNodes: 30,
    force_node_repulsion: 2,
    force_line_elastic: 0.1,
    maxLayoutAdjustmentTimes: 60
  },
  defaultNodeShape: 1,
  defaultNodeWidth: 120,
  defaultNodeHeight: 150,
  backgroundColor: CANVAS_BG,
  defaultLineColor: LINE_MAIN,
  defaultLineWidth: 2,
  defaultLineShape: 1,
  lineUseTextPath: true,
  defaultLineFontColor: LINE_TEXT,
  defaultJunctionPoint: 'border',
  allowShowMiniToolBar: true,
  allowShowSettingPanel: false,
  moveToCenterWhenRefresh: true,
  defaultNodeTextColor: '#e2e8f0'
}

function intimacyToWidth(v) {
  const n = Math.max(1, Math.min(5, Number(v) || 1))
  return 2 + (n - 1) * 1.5
}

export function readText(v) {
  if (v == null) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number') return isFinite(v) ? String(v) : ''
  if (Array.isArray(v)) {
    return v
      .map(seg => (typeof seg === 'string' ? seg : seg && typeof seg === 'object' ? (seg.text || seg.name || '') : ''))
      .join('')
      .trim()
  }
  if (typeof v === 'object') return String(v.text || v.name || '')
  return String(v)
}

export function readSelect(v) {
  if (v == null) return ''
  if (Array.isArray(v)) {
    for (const item of v) {
      const s = readSelect(item)
      if (s) return s
    }
    return ''
  }
  if (typeof v === 'object') return String(v.text || v.name || '')
  return String(v)
}

export function readLabels(v) {
  if (v == null) return []
  if (Array.isArray(v)) {
    return v
      .map(item => {
        if (typeof item === 'string') return item.trim()
        if (item && typeof item === 'object') return String(item.text || item.name || '').trim()
        return ''
      })
      .filter(Boolean)
  }
  if (typeof v === 'object') {
    const s = String(v.text || v.name || '').trim()
    return s ? [s] : []
  }
  const s = String(v).trim()
  return s ? s.split(/[、,，;；|/]+/).filter(Boolean) : []
}

export function parseTimestamp(v) {
  if (v == null || v === '') return 0
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : 0
  const s = readText(v).trim()
  if (!s) return 0
  if (/^\d+$/.test(s)) {
    const num = Number(s)
    return Number.isFinite(num) && num > 0 ? num : 0
  }
  const parsed = Date.parse(s)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

export function linkIds(v) {
  if (!v) return []
  if (Array.isArray(v)) {
    return v.flatMap(item => (item && (item.record_ids || item.recordIds)) || [])
  }
  return v.recordIds || v.record_ids || []
}

export function buildGraphData(records, filterRel = '', fieldNames = FIELD_NAMES) {
  const F = fieldNames || FIELD_NAMES
  const relById = {}
  for (const rec of records) {
    relById[rec.recordId] = readSelect((rec.fields || {})[F.relation])
  }

  const nodes = [
    { id: ME_NODE_ID, text: t('app.me'), width: 96, height: 96 }
  ]
  const links = []
  const validIds = new Set([ME_NODE_ID])

  for (const rec of records) {
    const id = rec && rec.recordId
    if (!id || validIds.has(id)) continue
    const fields = rec.fields || {}
    const name = readText(fields[F.name]) || t('app.unnamed')
    const relation = readSelect(fields[F.relation])
    validIds.add(id)

    nodes.push({ id, text: name, width: 120, height: 150 })

    const matched = !filterRel || relation === filterRel
    links.push({
      from: ME_NODE_ID,
      to: id,
      text: matched ? relation || t('app.contactEdge') : '',
      lineWidth: intimacyToWidth(fields[F.intimacy]),
      color: matched ? LINE_MAIN : LINE_MAIN_DIM,
      fontColor: matched ? LINE_TEXT : LINE_TEXT_DIM,
      fontSize: 12,
      textOffset_x: 0,
      textOffset_y: 4
    })
  }

  const seenPairs = new Set()
  for (const rec of records) {
    const fields = rec.fields || {}
    const coKnow = fields[F.coKnow]
    if (!coKnow) continue

    const otherIdList = linkIds(coKnow)
    for (const otherId of otherIdList) {
      if (!otherId || !validIds.has(otherId)) continue
      if (otherId === rec.recordId) continue

      const pairKey = [rec.recordId, otherId].sort().join('~')
      if (seenPairs.has(pairKey)) continue
      seenPairs.add(pairKey)

      const bothMatched =
        !filterRel ||
        (relById[rec.recordId] === filterRel && relById[otherId] === filterRel)
      links.push({
        from: rec.recordId,
        to: otherId,
        text: bothMatched ? t('app.knowEdge') : '',
        lineWidth: 1.5,
        color: bothMatched ? LINE_CO : LINE_CO_DIM,
        fontColor: bothMatched ? LINE_CO_TEXT : LINE_TEXT_DIM,
        fontSize: 11,
        textOffset_x: 0,
        textOffset_y: 4
      })
    }
  }

  return { rootId: ME_NODE_ID, nodes, links }
}
