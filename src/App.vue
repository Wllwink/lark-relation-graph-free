<template>
  <div class="widget-root">
    <!-- ==================== 布局：左侧图谱（预览/展示） + 右侧配置面板（Create/Config 状态 340px） ==================== -->
    <div class="app-layout" :class="{ 'config-mode': isConfigMode }">
      <div ref="graphViewRef" class="graph-view">
      <header class="graph-header">
        <span class="title">{{ t('views.social') }}</span>
        <span class="legend">{{ t('views.socialLegend') }}</span>
      </header>

      <!-- 关系筛选栏 -->
      <div class="filter-bar">
        <button class="fbtn" :class="{ active: filterRel === '' }" @click="applyFilter('')">{{ t('views.filterAll') }}</button>
        <button
          v-for="r in relationList"
          :key="r.value"
          class="fbtn"
          :class="{ active: filterRel === r.value }"
          @click="applyFilter(r.value)"
        >
          <i class="dot" :style="{ background: r.color }"></i>{{ r.value }}
        </button>
      </div>

      <!-- 配置未落库告警：显示在图谱上方（关闭配置对话框后依然可见），点一下关闭 -->
      <div v-if="configSaveWarn" class="mapping-warn save-warn" :title="t('config.closeTip')" @click="configSaveWarn = ''">
        {{ configSaveWarn }}
      </div>
      <div v-if="loading" class="loading">{{ t('app.loading') }}</div>
      <!-- 映射告警 -->
      <div v-else-if="mappingWarn && !viewMissingMsg && !loadError" class="mapping-warn">{{ mappingWarn }}</div>
      <!-- 缺表提示 / 加载报错 -->
      <div v-else-if="viewMissingMsg || loadError" class="load-error">
        <p>{{ viewMissingMsg || loadError }}</p>
        <button class="btn retry" @click="loadData">{{ t('app.retry') }}</button>
      </div>
      <!-- 空状态：私交表还没有记录 -->
      <div v-else-if="socialEmpty" class="empty-state">
        <img :src="EMPTY_IMG_URL" alt="" />
        <p>{{ t('app.emptyData') }}</p>
      </div>
      <RelationGraph v-else ref="graphRef" :options="graphOptions" :on-node-click="handleNodeClick" @click="onCanvasClick">
        <template #node="{ node, checked }">
          <!-- 中心「我」：渐变大圆 -->
          <div v-if="node.id === ME_NODE_ID" class="me-node">{{ t('app.me') }}</div>

          <!-- 人物卡片（唯一模板）：头像 / 姓名 / 人物标签 -->
          <!-- --st / --st-glow：由来往状态决定的主题色（青/黄/红），驱动头像光圈与选中呼吸灯 -->
          <div
            v-else
            class="node-card"
            :class="{ checked: checked }"
            :style="{
              '--rc': infoOf(node.id).color,
              '--pc-bg': infoOf(node.id).pastel.bg,
              '--pc-tx': infoOf(node.id).pastel.text,
              '--st': STATE_STYLE[infoOf(node.id).state].c,
              '--st-glow': STATE_STYLE[infoOf(node.id).state].glow
            }"
          >
            <!-- 全息装饰层（官网卡片同款）：上半部青色网格 + 底部渐变装饰线 -->
            <i class="holo"></i>
            <img v-if="infoOf(node.id).avatarUrl" class="avatar" :src="infoOf(node.id).avatarUrl" alt="" @error="onAvatarImgError(node.id, $event)" />
            <div v-else class="avatar avatar-ph">{{ infoOf(node.id).initial }}</div>
            <div class="name">{{ infoOf(node.id).name }}</div>
            <div class="tags">
              <span v-for="tg in infoOf(node.id).tags" :key="tg" class="tag">{{ tg }}</span>
            </div>
            <!-- 筛选遮罩层（::after 已被流光内衬面板占用，遮罩改用子元素实现） -->
            <i class="dim-mask" :class="{ on: infoOf(node.id).dimmed }"></i>
          </div>

          <!-- 来往详情面板：作为节点内容渲染在卡片正下方 → 跟随卡片位置，画布缩放时一起缩放（同官网 trade-partner 示例） -->
          <!-- mousedown/click/wheel 拦截冒泡：面板内滚轮只滚事件列表（不再触发画布缩放），点选不误触画布 -->
          <transition name="dp">
            <aside
              v-if="panelInfo && selectedId === node.id"
              class="detail-panel"
              :class="'dp-' + panelInfo.state"
              @mousedown.stop
              @click.stop
              @wheel.stop
            >
              <div class="dp-head">
                <div class="dp-title">{{ panelInfo.name }}</div>
                <div class="dp-sub">
                  <template v-if="panelInfo.state === 'ok'">{{ t('social.visitCountPrefix') }}<b>{{ panelInfo.count }}</b>{{ t('social.visitCountSuffix') }}</template>
                  <template v-else>{{ panelInfo.subText }}</template>
                </div>
                <!-- 头部装饰底图 -->
                <img class="dp-photo" :src="PHOTO_BY_STATE[panelInfo.state]" alt="" />
                <button class="dp-close" :title="t('app.closeDetail')" @click="clearSelection">×</button>
              </div>
              <!-- 白底正文 -->
              <div class="dp-body">
                <template v-if="panelInfo.evs.length">
                  <div v-for="(ev, i) in panelInfo.evs" :key="i" class="dp-event">
                    <div class="dp-row">
                      <span class="dp-date">{{ ev.dateStr }}</span>
                      <span class="dp-chip" :style="{ background: ev.chipBg, color: ev.chipColor }">
                        {{ ev.type || t('social.defaultEventType') }}
                      </span>
                    </div>
                    <div class="dp-content">{{ ev.content || '—' }}</div>
                    <div v-if="ev.others" class="dp-who"><span class="dp-who-label">{{ t('social.participantsLabel') }}</span>{{ ev.others }}</div>
                    <i v-if="i < panelInfo.evs.length - 1" class="dp-divider"></i>
                  </div>
                </template>
                <div v-else class="dp-empty">{{ t('social.emptyEvents') }}</div>
              </div>
            </aside>
          </transition>
        </template>
      </RelationGraph>
      </div>

      <!-- ==================== 配置面板（Create / Config 状态右侧 340px） ==================== -->
      <ConfigPanel
        v-if="isConfigMode && !configLoading"
        :table-metas="tableMetas"
        :field-lists-by-table-id="fieldListsByTableId"
        :draft="draftConfig"
        :read-only="readOnly"
        :summary="configSummary"
        :reloading="fieldsReloading"
        @update:draft="onDraftChange"
        @confirm="onConfigConfirm"
        @reload-fields="onReloadFields"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, nextTick } from 'vue'
import RelationGraph from 'relation-graph/vue3' // Vue3 版从该子路径引入
import { bitable } from './lark-sdk.js' // 统一出口：URL 带 ?mock 时走本地假 SDK（浏览器可调试），否则真实飞书 SDK
import ConfigPanel from './ConfigPanel.vue'
import { buildGraphData, GRAPH_OPTIONS, ME_NODE_ID, readText, readSelect, readLabels, parseTimestamp, RELATION_COLORS, DEFAULT_NODE_COLOR, MACARON_COLORS, linkIds } from './graph.js'
import { TABLE_KEYS, TABLE_DEFS, FIELD_DEFS, tableLabel, fieldLabel, resolveConfig, buildDraftConfig, toIConfig, toCustomConfig, plainFieldNames, normalizeFieldList, deepClone } from './config.js'
import { t, currentLang, initLang } from './i18n.js'

// 仅在开发模式下输出诊断日志，避免生产包向控制台暴露用户表名、字段与配置信息
const IS_DEV = import.meta.env.DEV
const devLog = (...args) => { if (IS_DEV) console.info(...args) }
const devWarn = (...args) => { if (IS_DEV) console.warn(...args) }

const graphViewRef = ref(null)
let unmounted = false

// ===== 仪表盘配置状态 =====
const dashState = ref('View')
const isConfigMode = computed(() => dashState.value === 'Create' || dashState.value === 'Config')
const readOnly = ref(false)
const tableMetas = ref([])
const fieldListsByTableId = reactive({})
const savedConfig = ref(null)
const draftConfig = ref(null)
const resolved = ref(null)
const configSummary = ref('')
const configLoading = ref(true)
const fieldsReloading = ref(false)
const mappingWarn = ref('')
const configSaveWarn = ref('')
let initSeq = 0
let loadSeq = 0

// 运行时纯访问结构（仅保留：我的私交 + 来往记录）
const cfg = reactive({
  tables: {
    private: { id: '', name: '' },
    events: { id: '', name: '' }
  },
  fields: {
    private: {},
    events: {}
  }
})

function applyResolved(r) {
  if (!r) return
  for (const key of TABLE_KEYS) {
    const tObj = r.tables[key] || {}
    cfg.tables[key] = { id: tObj.id || '', name: tObj.name || '' }
    cfg.fields[key] = plainFieldNames(r, key)
  }
}

// ===== 图谱数据加载与渲染 =====
const graphRef = ref(null)
const loading = ref(true)
const loadError = ref('')
const graphOptions = GRAPH_OPTIONS
const socialEmpty = ref(false)

const missingTablesForView = computed(() =>
  ['private'].filter(k => !cfg.tables[k] || !cfg.tables[k].id)
)
const viewMissingMsg = computed(() => {
  if (loadError.value) return ''
  if (!missingTablesForView.value.length) return ''
  const names = missingTablesForView.value.map(k => tableLabel(k)).join(t('app.sep'))
  return isConfigMode.value
    ? t('errors.missingTableConfig', { names })
    : t('errors.missingTableView', { names })
})
// ===== 来往记录 / 详情面板 / 状态灯 =====
const WARN_DAYS = 90    // 超过 90 天没来往 → 黄灯
const STALE_DAYS = 180  // 超过 180 天没有来往（或无任何记录）→ 红灯
// 三种状态的主题色：卡片头像光圈 / 选中呼吸光晕 / 详情卡头配色共用（黄红取自 Figma 设计稿）
const STATE_STYLE = {
  ok:    { c: '#00f2ff', glow: 'rgba(0, 242, 255, 0.75)' },
  warn:  { c: '#d8e42f', glow: 'rgba(216, 228, 47, 0.75)' },
  stale: { c: '#f46946', glow: 'rgba(244, 105, 70, 0.75)' }
}
const selectedId = ref('')      // 当前展开详情的人物 recordId（'' = 未选中）
const eventsMap = ref({})       // personId → 事件数组（按时间倒序）
const eventsLoaded = ref(false) // 「来往记录」是否读取成功（失败时不给卡片误判红灯）

// 详情面板头部装饰底图（从 Figma 设计稿三张卡右上角分别裁下，存 public/avatars）：
// 按卡片状态色一一对应（青→图1 / 黄→图2 / 红→图3）。
// ⚠️ 这三张是【内置装饰资源】（写死打包进代码，不是演示垃圾数据，不可删除！）
//    与"人物头像"（走「头像/照片」附件字段）完全是两回事
// public/ 静态资源统一走相对路径前缀（兼容飞书插件市场子路径托管，避免根路径 404）
const ASSET_BASE = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/')
const EMPTY_IMG_URL = ASSET_BASE + 'avatars/empty-dark.png'
const PHOTO_BY_STATE = {
  ok: ASSET_BASE + 'avatars/figma-avatar-1.png',   // 蓝卡（≤90 天）右上角图：Figma 92×72
  warn: ASSET_BASE + 'avatars/figma-avatar-2.png', // 黄卡（90-180 天）右上角图：Figma 64×67
  stale: ASSET_BASE + 'avatars/figma-avatar-3.png' // 红卡（>180 天/无记录）右上角图：Figma 76×68
}

// 当前筛选的关系值（空串 = 全部）
const filterRel = ref('')
// 最近一次成功加载的记录缓存：筛选切换时直接用缓存重建图，不必重新请求
let lastRecords = null

// 筛选按钮列表：从当前数据收集出现过的关系值（动态，改表无需改代码）
const relationList = computed(() => {
  const set = new Set()
  for (const info of Object.values(nodeInfoMap.value)) {
    if (info.relation) set.add(info.relation)
  }
  return [...set].map(value => ({ value, color: RELATION_COLORS[value] || DEFAULT_NODE_COLOR }))
})

// 节点展示信息映射：recordId → { name, initial, relation, color, tags, avatarUrl }
// 为什么不直接把数据挂在图谱节点上：relation-graph 的 setJsonData 会重建节点对象，
// 自定义字段会丢失，所以用标准字段 node.id 回来查这张表（100% 可靠）
const nodeInfoMap = ref({})

/** 根据记录数据构建展示信息映射 */
function buildInfoMap(records) {
  const map = {}
  for (const rec of records) {
    const fields = rec.fields || {}
    const name = readText(fields[cfg.fields.private.name]) || t('app.unnamed')
    const relation = readSelect(fields[cfg.fields.private.relation])
    map[rec.recordId] = {
      name,
      initial: name.slice(0, 1) || '?',           // 占位头像显示姓名首字
      relation,
      color: RELATION_COLORS[relation] || DEFAULT_NODE_COLOR,
      pastel: MACARON_COLORS[relation] || MACARON_COLORS._default, // 占位头像马卡龙纯色（低饱和）
      tags: readLabels(fields[cfg.fields.private.tag]), // 全部展示（超出两行由 CSS 裁剪）
      avatarUrl: typeof fields.avatarUrl === 'string' ? fields.avatarUrl : '', // 头像图片 URL
    }
  }
  nodeInfoMap.value = map
}

/** 插槽模板按节点 ID 查展示信息（含筛选降透明度标记；查不到给安全默认值） */
function infoOf(id) {
  const info = nodeInfoMap.value[id]
  if (!info) {
    return {
      name: '', initial: '?', relation: '', color: DEFAULT_NODE_COLOR, tags: [], avatarUrl: '',
      dimmed: false, state: 'ok', pastel: MACARON_COLORS._default
    }
  }
  // 筛选逻辑：不匹配当前关系的人 → dimmed（模板加透明度），节点保留在图中维持整体布局
  // pastel 兜底：防 HMR 中间态/旧缓存里 map 条目缺 pastel 时整画布渲染崩溃
  return { ...info, pastel: info.pastel || MACARON_COLORS._default, dimmed: !!filterRel.value && info.relation !== filterRel.value, state: stateOf(id) }
}

// 头像图片加载失败处理：清掉可能已过期的缓存并自动降级为首字占位圆，不再显示裂图
const avatarImgErrLogged = new Set()
function clearExpiredAvatarCache(id) {
  const prefix = id + '|'
  for (const k of avatarUrlCache.keys()) {
    if (k.startsWith(prefix)) avatarUrlCache.delete(k)
  }
}
function onAvatarImgError(id, e) {
  clearExpiredAvatarCache(id)
  const info = nodeInfoMap.value[id]
  if (info && info.avatarUrl) info.avatarUrl = ''
  if (avatarImgErrLogged.has(id)) return
  if (avatarImgErrLogged.size > 500) avatarImgErrLogged.clear()
  avatarImgErrLogged.add(id)
  devWarn('[头像] 图片加载失败已降级占位（链接可能已过期）', id, e && e.target && e.target.src)
}
// ===== 来往记录相关 =====
// 事件类型 → 胶囊配色（浅底 + 同系深字，取自 Figma：见面=红系、聚会=蓝系）
const CHIP_STYLES = {
  见面: ['#FAE7E7', '#F05E5E'], 购物: ['#FAE7E7', '#F05E5E'],
  聚会: ['#E7F7FA', '#5E80F0'], 学习: ['#E7F7FA', '#5E80F0'],
  项目合作: ['#E7F7EC', '#2FA36B'], 散步: ['#E7F7EC', '#2FA36B'],
  运动: ['#FFF3E0', '#E08A00'], 棋牌: ['#FFF3E0', '#E08A00'],
  旅游: ['#F0E9FA', '#8B5CF6'],
  会议: ['#EFEFEF', '#5A6472'],
  _default: ['#EFEFEF', '#5A6472']
}

/** 时间戳 → 「2026/10/03 16:30」 */
function fmtDate(ts) {
  const t = parseTimestamp(ts)
  if (!t) return ''
  const d = new Date(t)
  if (isNaN(d.getTime())) return ''
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 状态判定：无有效日期记录或距最近一次来往超 180 天 = stale（红）；超 90 天 = warn（黄）；否则 ok（青） */
function stateOf(id) {
  if (!eventsLoaded.value) return 'ok' // 来往记录读取失败时不误伤
  const evs = eventsMap.value[id]
  if (!evs || !evs.length) return 'stale'
  const latest = evs.find(e => e.ts > 0)
  if (!latest) return 'stale'
  const days = Math.floor((Date.now() - latest.ts) / 86400000) // evs 已按时间倒序
  if (days > STALE_DAYS) return 'stale'
  if (days > WARN_DAYS) return 'warn'
  return 'ok'
}

/** 「来往记录」表原始数据 → 按参与人分组的倒序事件映射 */
function buildEventsMap(rawEvents) {
  const map = {}
  for (const ev of rawEvents) {
    const f = ev.fields || {}
    const content = readText(f[cfg.fields.events.content])
    const ts = parseTimestamp(f[cfg.fields.events.time])
    const type = readSelect(f[cfg.fields.events.type]) || readText(f[cfg.fields.events.type])
    const participants = [...new Set(linkIds(f[cfg.fields.events.person]))] // 兼容对象/数组并去重
    if (!ts && !content) continue
    for (const pid of participants) {
      // pids：整条事件的全部参与人（recordIds）→ 详情面板判断"除本人外还有谁"用
      ;(map[pid] = map[pid] || []).push({ ts, type, content, pids: participants })
    }
  }
  for (const list of Object.values(map)) list.sort((a, b) => b.ts - a.ts)
  return map
}

/** 详情面板数据（随选中节点变化；字段结构对应 Figma 三张卡） */
const panelInfo = computed(() => {
  const id = selectedId.value
  if (!id) return null
  const info = nodeInfoMap.value[id]
  if (!info) return null
  const state = stateOf(id)
  const chip = t => CHIP_STYLES[t] || CHIP_STYLES._default
  const evs = (eventsMap.value[id] || []).map(ev => {
    const raw = ev.content || ''
    // 除本人以外的参与人 → 名字列表（Figma 第一卡：仅当有多人参与才显示「参与人：xxx」行）
    const others = (ev.pids || [])
      .filter(pid => pid !== id)
      .map(pid => (nodeInfoMap.value[pid] || {}).name)
      .filter(Boolean)
    return {
      ...ev,
      // 展示层中文下自动加「一起」前缀，英/日文原样显示事件内容
      content: raw ? (currentLang.value === 'zh' ? (raw.startsWith('一起') ? raw : '一起' + raw) : raw) : '—',
      dateStr: ev.ts ? fmtDate(ev.ts) : '',
      chipBg: chip(ev.type)[0],
      chipColor: chip(ev.type)[1],
      others: others.join(t('app.sep'))
    }
  })
  return {
    name: info.name,
    state,
    evs,
    count: evs.length,
    subText: state === 'warn' ? t('social.warnSub') : evs.length ? t('social.staleSub') : t('social.noRecordSub')
  }
})

/** 关闭详情并取消选中（呼吸灯停止） */
function clearSelection() {
  selectedId.value = ''
  try {
    const inst = graphRef.value && graphRef.value.getInstance && graphRef.value.getInstance()
    if (!inst) return
    if (inst.clearChecked) inst.clearChecked() // 库内置方法：清空 checkedNodeId/LineId
    else if (inst.options) {                    // 兜底：直接清选中标记
      inst.options.checkedNodeId = ''
      inst.options.checkedLineId = ''
      inst.options.checkedLinkId = ''
    }
  } catch (_) {}
}

/** relation-graph 库级节点点击回调（node=节点数据）：打开该人物详情面板
    （面板在节点插槽内渲染，CSS 定位在卡片下方，自动跟随缩放，无需 JS 算坐标）
    点中心「我」不开面板：它没有 nodeInfo，硬开会让 panelInfo 为 null 导致渲染报错 */
function handleNodeClick(node) {
  if (!node || node.id === ME_NODE_ID) return
  selectedId.value = node.id
}

/** 点击画布空白 → 取消选中；点在节点容器上时不处理（交给 handleNodeClick） */
function onCanvasClick(e) {
  if (e.target && e.target.closest && e.target.closest('.rel-node')) return
  clearSelection()
}

/** 切换筛选：用缓存记录重建图数据（连线淡化/点亮），节点透明度由 infoOf 控制 */
async function applyFilter(rel) {
  if (filterRel.value === rel) return
  filterRel.value = rel
  if (!lastRecords || !graphRef.value) return
  try {
    const instance = graphRef.value.getInstance && graphRef.value.getInstance()
    if (instance) await instance.setJsonData(buildGraphData(lastRecords, rel, cfg.fields.private))
  } catch (e) {
    devWarn('筛选重渲染失败', e)
  }
}

// 头像临时链接缓存：官方链接 10 分钟过期 → 本地缓存 8 分钟，上限 500 条防泄漏；并发上限 6 路防限流
const AVATAR_URL_TTL = 8 * 60 * 1000
const AVATAR_CACHE_MAX = 500
const AVATAR_CONCURRENCY = 6
const avatarUrlCache = new Map() // recordId|token → { url, at }
const avatarInFlight = new Map() // recordId|token → Promise<string>

function setAvatarCache(key, url) {
  if (avatarUrlCache.size >= AVATAR_CACHE_MAX) {
    const firstKey = avatarUrlCache.keys().next().value
    if (firstKey !== undefined) avatarUrlCache.delete(firstKey)
  }
  avatarUrlCache.set(key, { url, at: Date.now() })
}

/** 轻量并发池：限制同时发起的 SDK 附件换链请求数，避免大表瞬间触发飞书限流 */
async function runWithConcurrency(items, limit, worker) {
  let idx = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      if (unmounted) return
      const cur = items[idx++]
      await worker(cur)
    }
  })
  await Promise.all(runners)
}

/** 附件单元格 → 临时图片 URL（三重策略 + in-flight 去重，全部失败返回 '' → 上层用占位符）。
    ① 字段官方方法 getAttachmentUrls(recordId)；② 表级 getCellAttachmentUrls(tokens, fieldId, recordId)；
    ③ 单元格自带 url。 */
async function resolveAvatarUrl(table, af, rec, cell) {
  if (!Array.isArray(cell) || !cell.length) return ''
  const first = cell[0] || {}
  const cacheKey = rec.recordId + '|' + (first.file_token || first.token || '')
  const cached = avatarUrlCache.get(cacheKey)
  if (cached && Date.now() - cached.at < AVATAR_URL_TTL) return cached.url
  if (avatarInFlight.has(cacheKey)) return avatarInFlight.get(cacheKey)

  const task = (async () => {
    const t0 = Date.now()
    const rt = String(rec.recordId || '').slice(-6)
    const done = (url, via) => {
      const ms = Date.now() - t0
      if (url) {
        setAvatarCache(cacheKey, url)
        if (ms > 1200) devLog('[头像耗时] ' + via + ' ' + ms + 'ms（' + rt + '）')
        return url
      }
      devWarn('[头像失败] 三种策略均未取到链接（' + rt + '，耗时 ' + ms + 'ms）')
      return ''
    }
    try {
      if (af && af.getAttachmentUrls) {
        const urls = await withTimeout(af.getAttachmentUrls(rec.recordId), 10000)
        if (urls && urls[0]) return done(urls[0], '①字段getAttachmentUrls')
      }
    } catch (e) {
      devWarn('[头像] getAttachmentUrls 失败:', rec.recordId, e && e.message)
    }
    try {
      const tokens = cell.map(c => c && (c.file_token || c.token)).filter(Boolean)
      const fid = af && (af.id || af.fieldId)
      if (tokens.length && table.getCellAttachmentUrls) {
        // 优先使用官方文档签名 getCellAttachmentUrls(tokens, fieldId, recordId)，再兼容单参旧形态
        let urls = null
        if (fid) {
          try { urls = await withTimeout(table.getCellAttachmentUrls(tokens, fid, rec.recordId), 10000) } catch (_) {}
        }
        if (!urls || !urls.length) {
          try { urls = await withTimeout(table.getCellAttachmentUrls(tokens), 10000) } catch (_) {}
        }
        if (urls && urls[0]) {
          return done(typeof urls[0] === 'string' ? urls[0] : (urls[0] && urls[0].url) || '', '②表级getCellAttachmentUrls')
        }
      }
    } catch (e) {
      devWarn('[头像] getCellAttachmentUrls 失败:', rec.recordId, e && e.message)
    }
    const direct = cell.find(c => c && (typeof c === 'string' || c.url))
    if (direct) return done(typeof direct === 'string' ? direct : direct.url, '③单元格自带url')
    return done('', '')
  })()

  avatarInFlight.set(cacheKey, task)
  try {
    return await task
  } finally {
    avatarInFlight.delete(cacheKey)
  }
}

let reloadTimer = null
let fastRenderTimer = null
let fitTimer = null
let resizeTimer = null
let graphResizeObserver = null
let offHandlers = []
let watcherBindSeq = 0
let offConfigChange = null   // 宿主配置变更事件退订句柄
let offDataChange = null     // 宿主数据/筛选变更事件退订句柄

/** 把 SDK 返回的记录 fields 键从 fieldId 换成字段名，方便构图层按中文名取值 */
function normalizeRecords(rawRecords, idToName) {
  return rawRecords.map(r => {
    const fields = {}
    for (const [fieldId, val] of Object.entries(r.fields || {})) {
      fields[idToName[fieldId] || fieldId] = val
    }
    return { recordId: r.recordId, fields }
  })
}

// ===== 仪表盘点位字段映射兼容（2026-11-19 实测：仪表盘里 getFieldList 行为与普通点位不同，
//       映射失败 → 所有按字段名读值的逻辑落空 → 全部"未命名"/"没有可供展示的数据"） =====

// 代码里会读到的全部字段名（映射兜底反查用）—— 现在随配置动态生成（改 graph.js / config.js 字段后无需再手动维护）
function currentFieldNames() {
  const set = new Set()
  for (const key of TABLE_KEYS) {
    for (const v of Object.values(cfg.fields[key] || {})) {
      if (v && typeof v === 'string' && v) set.add(v)
    }
  }
  return [...set]
}

/** 建立 fieldId → 字段名 映射。
    ⚠️ 官方预告过仪表盘点位「极少数接口的返回与其他点位不一致」：字段条目形状可能是
    {id,name}（普通点位）或 {fieldId,fieldName}（仪表盘配置体系），两种都兼容 */
function buildFieldKeyMap(fieldList) {
  const idToName = {}
  for (const f of fieldList || []) {
    if (!f || typeof f !== 'object') continue
    const id = f.id || f.fieldId
    const name = f.name || f.fieldName
    if (id && name) idToName[id] = name
  }
  return idToName
}

/** 按「字段名」逐个反查 field.id（getField 支持 idOrName 入参）——
    getFieldList / getFieldMetaList 都拿不到映射时的最后兜底 */
async function fallbackIdToNameByNames(table) {
  const idToName = {}
  for (const name of currentFieldNames()) {
    try {
      const f = await withTimeout(table.getField(name), 5000)
      if (f && (f.id || f.fieldId)) idToName[f.id || f.fieldId] = name
    } catch (_) { /* 表里没有该字段属正常，跳过 */ }
  }
  return idToName
}

/** 分页拉取整张表全部记录（官方单页上限 5000，循环 hasMore/pageToken，防止超 500 条被截断） */
async function fetchAllTableRecords(table) {
  const MAX_PAGES = 20 // 安全上限：最多 20 页（10 万条），防止异常宿主死循环
  const all = []
  let pageToken = undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    if (unmounted) break
    const params = pageToken ? { pageSize: 5000, pageToken } : { pageSize: 5000 }
    const resp = await withTimeout(table.getRecords(params), 20000)
    const batch = (resp && resp.records) || []
    all.push(...batch)
    if (!resp || !resp.hasMore || !resp.pageToken || resp.pageToken === pageToken) break
    pageToken = resp.pageToken
  }
  return all
}

/** 展示态跳过 fetchFields 时，利用读表已拿到的 idToName 按已存 field.id 刷新最新字段名（防止表字段改名后映射断裂） */
function syncFieldNamesFromIdMap(tableKey, idToName) {
  if (!tableKey || !idToName || !Object.keys(idToName).length) return
  const rFields = (resolved.value && resolved.value.fields && resolved.value.fields[tableKey]) || null
  if (!rFields) return
  for (const [lk, item] of Object.entries(rFields)) {
    if (item && item.id && idToName[item.id] && idToName[item.id] !== item.name) {
      item.name = idToName[item.id]
      if (cfg.fields[tableKey]) cfg.fields[tableKey][lk] = idToName[item.id]
    }
  }
}

/** 读整表记录（所有读表统一走这里）：
    getFieldList 建映射 → 失败用 getFieldMetaList → 再失败按字段名逐个反查；
    返回 { table, fieldList, records, idToName }，records 的 fields 键已换成字段名 */
async function readTableRecords(table, tableKey = '') {
  // ⚡ 分页拉记录与字段清单并行（两者互不依赖）：每张表省掉一次串行等待
  const pRecords = fetchAllTableRecords(table)
  let fieldList = []
  try { fieldList = (await withTimeout(table.getFieldList(), 8000)) || [] } catch (_) {}
  let idToName = buildFieldKeyMap(fieldList)
  if (!Object.keys(idToName).length) {
    try { idToName = buildFieldKeyMap((await withTimeout(table.getFieldMetaList(), 8000)) || []) } catch (_) {}
  }
  const rawRecords = await pRecords
  const records = normalizeRecords(rawRecords, idToName)
  if (!Object.keys(idToName).length) {
    idToName = await fallbackIdToNameByNames(table)
    // 映射前 fields 键保留的是原始键（fieldId）→ 现在补一份字段名键的拷贝
    records.forEach(rec => {
      for (const [key, val] of Object.entries(rec.fields)) {
        const name = idToName[key]
        if (name && name !== key) rec.fields[name] = val
      }
    })
    devWarn('[字段映射] 列表接口不可用，已按字段名反查兜底，命中数：', Object.keys(idToName).length)
  }
  // 按最新 idToName 同步已存字段名，确保表字段改名后展示态无需重拉全量字段清单也能自愈
  if (tableKey) syncFieldNamesFromIdMap(tableKey, idToName)
  if (records.length) {
    const first = records[0].fields
    const probe = currentFieldNames().some(n => n in first)
    if (!probe) {
      devWarn('[字段映射未命中] fieldList 首条：', fieldList && fieldList[0],
        '｜idToName 样例：', Object.entries(idToName).slice(0, 3),
        '｜记录字段键样例：', Object.keys(first).slice(0, 5))
    }
  }
  return { table, fieldList, records, idToName }
}

/** 给 SDK 调用加超时保护：避免异常环境下页面永远卡在加载中，并在结束时清理定时器 */
function withTimeout(promise, ms = 8000) {
  let timer = null
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('SDK 超时')), ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

/** 等待指定画布实例就绪（组件挂载后 ref 才有值）。
    ⚠️ 窗口要够长：dev 模式首次访问时浏览器要现编译 relation-graph 大模块，
    组件初始化可能远超常识时长（实测冷启动 >8s），超时过短会误报"初始化超时"
    alive：并发守卫回调（返回 false 表示本轮加载已被新一轮取代，静默退出不报错） */
async function waitForInstance(target, maxWait = 20000, alive = null) {
  const start = Date.now()
  while (Date.now() - start < maxWait) {
    if (alive && !alive()) return null
    await nextTick()
    const inst = target.value && target.value.getInstance && target.value.getInstance()
    if (inst) return inst
    await new Promise(r => setTimeout(r, 100))
  }
  if (alive && !alive()) return null
  throw new Error('图谱画布初始化超时（首次加载较慢），请点"重试"或刷新页面')
}

/** 加载后归一化视口（同官网示例：moveToCenter + zoomToFit），确保卡片整体可见不重叠。
    ⚠️ tree 布局是异步收敛的：布局完成前 fit 会基于未稳定坐标，所以 fit 两遍（立即 + 400ms 后补） */
async function fitView(instance) {
  const doFit = () => {
    if (unmounted || !instance) return
    instance.moveToCenter && instance.moveToCenter()
    if (instance.zoomToFit) instance.zoomToFit(60) // 参数 = stuffSize（留白），zoomToFit 只收 1 个参数
    else if (instance.setZoom) instance.setZoom(80)
  }
  try {
    doFit()
    if (fitTimer) clearTimeout(fitTimer)
    fitTimer = setTimeout(() => {
      fitTimer = null
      try { doFit() } catch (_) {}
    }, 400)
  } catch (e) {
    devWarn('视口适配跳过：', e && e.message)
  }
}

function getActiveGraphInstance() {
  return graphRef.value && graphRef.value.getInstance && graphRef.value.getInstance()
}

async function renderActive(alive = null) {
  if (alive && !alive()) return
  loading.value = false
  if (socialEmpty.value) return
  const instance = await waitForInstance(graphRef, 20000, alive)
  if (alive && !alive()) return
  await instance.setJsonData(buildGraphData(lastRecords, filterRel.value, cfg.fields.private))
  await fitView(instance)
}

async function loadData() {
  if (unmounted) return
  const seq = ++loadSeq
  const isAlive = () => !unmounted && seq === loadSeq
  const _t0 = performance.now()
  const _lap = (label) => devLog('[耗时] ' + label + '：' + Math.round(performance.now() - _t0) + 'ms')
  loading.value = true
  loadError.value = ''

  let records = null
  let eventsDeferred = false
  let deferMedia = false
  let pAvatars = null
  let pEvents = Promise.resolve({ skipped: true })
  try {
    if (!cfg.tables.private.id) {
      loadError.value = !tableMetas.value.length
        ? t('errors.noBitableEnv')
        : isConfigMode.value
          ? t('errors.missingTableConfig', { names: tableLabel('private') })
          : t('errors.missingTableView', { names: tableLabel('private') })
      loading.value = false
      return
    }

    pEvents = (async () => {
      if (!cfg.tables.events.id) return { skipped: true }
      try {
        const tbl = await withTimeout(bitable.base.getTableById(cfg.tables.events.id))
        return { records: (await readTableRecords(tbl, 'events')).records }
      } catch (e) {
        devWarn('来往记录读取失败，状态灯未启用：', e && e.message)
        return { error: e }
      }
    })()

    const tableObj = await withTimeout(bitable.base.getTableById(cfg.tables.private.id))
    const mainRes = await readTableRecords(tableObj, 'private')
    if (!isAlive()) return
    _lap('主表记录读取完成（' + mainRes.records.length + ' 条）')
    const fieldList = mainRes.fieldList
    records = mainRes.records

    const deferMediaLocal = !isConfigMode.value
    deferMedia = deferMediaLocal
    pAvatars = (async () => {
      const avatarFieldName = cfg.fields.private.avatar
      const avatarFieldNames = avatarFieldName ? [avatarFieldName] : []
      const avatarFields = (fieldList || []).filter(
        f =>
          avatarFieldNames.includes(f.name) &&
          (f.type === 17 || String(f.type).toLowerCase() === 'attachment')
      )
      if (!avatarFields.length && avatarFieldName) {
        try {
          const f = await withTimeout(tableObj.getField(avatarFieldName), 5000)
          if (f && (f.type === 17 || String(f.type).toLowerCase() === 'attachment')) avatarFields.push(f)
        } catch (_) {}
      }
      if (avatarFields.length) {
        let withAttach = 0
        let okCount = 0
        await runWithConcurrency(records, AVATAR_CONCURRENCY, async rec => {
          if (!isAlive()) return
          for (const af of avatarFields) {
            const nameCandidates = [...new Set([af.name, af.fieldName, avatarFieldName].filter(Boolean))]
            let cell = null
            for (const nm of nameCandidates) {
              const c = rec.fields[nm]
              if (Array.isArray(c) && c.length) { cell = c; break }
            }
            if (!cell) continue
            withAttach++
            const url = await resolveAvatarUrl(tableObj, af, rec, cell)
            if (url && isAlive()) {
              rec.fields.avatarUrl = url
              okCount++
              const info = nodeInfoMap.value[rec.recordId]
              if (info) info.avatarUrl = url
              break
            }
          }
        })
        devLog('[头像] 私交表：带附件记录 ' + withAttach + ' 条，成功换取链接 ' + okCount + ' 条')
      }
    })()
    if (!deferMediaLocal) await pAvatars

    const deferEvents = !isConfigMode.value
    eventsDeferred = deferEvents
    if (deferEvents) {
      eventsMap.value = {}
      eventsLoaded.value = false
      _lap('来往记录延后补齐')
    } else {
      const evR = await pEvents
      if (!isAlive()) return
      if (evR && evR.records) {
        eventsMap.value = buildEventsMap(evR.records)
        eventsLoaded.value = true
        rawCache.events = evR.records
      } else {
        eventsMap.value = {}
        eventsLoaded.value = false
        rawCache.events = null
      }
    }

    const first = records.length && records[0].fields
    if (records.length && first && !(cfg.fields.private.name in first)) {
      devWarn('未读到姓名字段（当前配置：' + cfg.fields.private.name + '），请检查字段映射')
    }
  } catch (e) {
    if (!isAlive()) return
    devWarn('飞书 SDK 不可用：', e && e.message)
    loadError.value = t('errors.cannotReadBase', { detail: (e && e.message) || t('errors.openInFeishu') })
    loading.value = false
    return
  }

  if (!isAlive()) return
  buildInfoMap(records)
  updateMappingWarn(records)
  socialEmpty.value = records.length === 0
  lastRecords = records
  rawCache.private = records
  rawCache.tablesKey = tableKeySignature()

  if (!isAlive()) return
  try {
    await renderActive(isAlive)
    _lap('图谱渲染完成')
  } catch (e) {
    if (!isAlive()) return
    console.error('图谱渲染失败', e)
    loadError.value = t('errors.renderFailed', { detail: (e && e.message) || t('errors.unknownErr') })
    loading.value = false
    return
  }

  if (!isConfigMode.value && (deferMedia || eventsDeferred)) {
    ;(async () => {
      try {
        if (deferMedia && pAvatars) {
          await pAvatars
          if (!isAlive()) return
          buildInfoMap(records)
        }
        if (eventsDeferred) {
          const evLate = await pEvents
          if (!isAlive()) return
          if (evLate && evLate.records) {
            eventsMap.value = buildEventsMap(evLate.records)
            eventsLoaded.value = true
            rawCache.events = evLate.records
            devLog('[来往] 延迟补齐 ' + evLate.records.length + ' 条')
          } else {
            rawCache.events = null
          }
        }
        _lap('头像/状态灯后台补齐完成')
      } catch (e) {
        devWarn('头像/状态灯补齐失败：', e && e.message)
      }
    })()
  }
}

const rawCache = {
  private: null,
  events: null,
  tablesKey: ''
}

function tableKeySignature() {
  return TABLE_KEYS.map(k => (cfg.tables[k] && cfg.tables[k].id) || '').join('|')
}

function updateMappingWarn(records) {
  mappingWarn.value = ''
  if (!records || !records.length) return
  const nm = cfg.fields.private.name
  if (!nm) {
    mappingWarn.value = t('errors.nameFieldUnset')
    return
  }
  const hasKey = records.some(r => Object.prototype.hasOwnProperty.call(r.fields || {}, nm))
  if (!hasKey) {
    mappingWarn.value = t('errors.nameFieldMissing', { name: nm })
    return
  }
  if (!records.some(r => readText(r.fields[nm]).trim())) {
    mappingWarn.value = t('errors.nameFieldEmpty', { name: nm, count: records.length })
  }
}

async function renderFromCache() {
  if (unmounted) return
  if (!rawCache.private || rawCache.tablesKey !== tableKeySignature()) { await loadData(); return }
  const seq = ++loadSeq
  const isAlive = () => !unmounted && seq === loadSeq
  loading.value = true
  loadError.value = ''
  clearTimeout(fastRenderTimer)
  try {
    const records = rawCache.private
    buildInfoMap(records)
    updateMappingWarn(records)
    socialEmpty.value = records.length === 0
    lastRecords = records
    if (rawCache.events) { eventsMap.value = buildEventsMap(rawCache.events); eventsLoaded.value = true }
    if (!isAlive()) return
    await renderActive(isAlive)
  } catch (e) {
    if (!isAlive()) return
    console.error('图谱渲染失败', e)
    loadError.value = t('errors.renderFailed', { detail: (e && e.message) || t('errors.unknownErr') })
    loading.value = false
  }
}
/** 数据变更防抖刷新（优先级高于缓存重绘，防止数据更新被配置预览定时器清掉） */
function scheduleReload() {
  if (unmounted) return
  clearTimeout(fastRenderTimer)
  clearTimeout(reloadTimer)
  reloadTimer = setTimeout(loadData, 600)
}

/** 配置变化后的快速重绘（防抖）：不重读表，只重建图谱 */
function scheduleFastRender() {
  if (unmounted) return
  clearTimeout(fastRenderTimer)
  fastRenderTimer = setTimeout(renderFromCache, 250)
}

/** 拉取某张表的字段清单（归一化，供配置面板下拉与解析用）
    ⚡ 仪表盘旋钮实测：getViewList 链路很慢（6 张表 4.7s），改为「Table 接口优先 + 短超时 + View 兜底」 */
async function fetchFields(tableId) {
  if (!tableId) return []
  if (fieldListsByTableId[tableId] && fieldListsByTableId[tableId].length) return fieldListsByTableId[tableId]
  let list = []
  try {
    const t = await withTimeout(bitable.base.getTableById(tableId), 4000)
    // 1. Table 模块（最快，一次调用）
    try { list = await withTimeout(t.getFieldMetaList(), 4000) } catch (_) {}
    // 2. 兼容：部分点位 getFieldMetaList 缺失/异常 → getFieldList
    if (!list || !list.length) { try { list = await withTimeout(t.getFieldList(), 4000) } catch (_) {} }
    // 3. 官方规范的 View 链路（有序）作最后兜底
    if (!list || !list.length) {
      try {
        const views = await withTimeout(t.getViewList(), 3000)
        if (views && views.length) list = await withTimeout(views[0].getFieldMetaList(), 3000)
      } catch (_) {}
    }
  } catch (_) {}
  const normalized = normalizeFieldList(list)
  // ⚠️ 空结果不缓存：某次拉取失败/超时若把空数组缓存住，字段下拉会永久为空（「字段 0」bug 根因）
  if (normalized.length) fieldListsByTableId[tableId] = normalized
  return normalized
}

/** 自动识别摘要（配置面板顶部） */
function buildSummary(r, isCreate) {
  const missT = (r && r.missingTables) ? r.missingTables.length : 0
  let missF = 0
  if (r && r.missingFields) {
    for (const k of TABLE_KEYS) missF += (r.missingFields[k] || []).length
  }
  if (isCreate) {
    return t('config.summaryCreate', { matched: TABLE_KEYS.length - missT, total: TABLE_KEYS.length })
  }
  if (missT || missF) {
    return t('config.summaryMissing', { tables: missT, fields: missF })
  }
  return t('config.summaryOk')
}

/** 配置初始化：判断状态 → 读表清单/已存配置 → 解析/自动识别 → 灌入 cfg → 拉数据 */
async function initConfig() {
  if (unmounted) return
  const seq = ++initSeq
  const isAlive = () => !unmounted && seq === initSeq
  const _t0 = performance.now()
  const _lap = (label) => devLog('[耗时] ' + label + '：' + Math.round(performance.now() - _t0) + 'ms')
  configLoading.value = true
  try {
    const dash = bitable && bitable.dashboard
    if (!dash) throw new Error('无 dashboard 模块')
    dashState.value = dash.state || 'View'
    devLog('[配置] 当前仪表盘状态：', dashState.value)

    // ⚡ 三路并行：可编辑性（异常保守默认只读） / 表清单 / 已存配置（Create 态按规范跳过 getConfig）
    const pReadOnly = withTimeout(bitable.base.isEditable(), 5000).then(v => !v).catch(() => true)
    const pMetas = withTimeout(bitable.base.getTableMetaList(), 10000).catch(() => [])
    const pSaved = dashState.value !== 'Create'
      ? withTimeout(dash.getConfig(), 10000).catch(() => null)
      : Promise.resolve(null)

    const [ro, metasRaw, conf] = await Promise.all([pReadOnly, pMetas, pSaved])
    if (!isAlive()) return
    _lap('表清单+配置读取完成（并行）')
    readOnly.value = ro
    const metas = metasRaw || []
    tableMetas.value = metas

    let saved = (conf && conf.customConfig) || null
    devLog('[配置] getConfig 返回：', conf && typeof conf, '| customConfig 类型：', typeof saved)
    if (typeof saved === 'string') {
      try { saved = JSON.parse(saved) } catch (_) { saved = null }
    }
    // 兼容多维表格创建副本：宿主会自动替换 dataConditions[0].tableId，优先用它校正主表 ID
    const condMainId = conf && Array.isArray(conf.dataConditions) && conf.dataConditions[0] && conf.dataConditions[0].tableId
    if (saved && typeof saved === 'object' && saved.tables && condMainId) {
      const condMeta = metas.find(m => m && m.id === condMainId)
      if (condMeta && (!saved.tables.private || saved.tables.private.id !== condMainId)) {
        saved = deepClone(saved)
        saved.tables.private = { id: condMeta.id, name: condMeta.name }
      }
    }
    savedConfig.value = saved

    const pre = (saved && typeof saved === 'object' && saved.tables)
      ? resolveConfig(saved, metas, {})
      : buildDraftConfig(metas, {})
    if (isConfigMode.value || !saved) {
      const needIds = [...new Set(TABLE_KEYS.map(k => pre.tables[k] && pre.tables[k].id).filter(Boolean))]
      await Promise.all(needIds.map(id => fetchFields(id)))
      if (!isAlive()) return
      _lap('字段清单读取完成（' + needIds.length + ' 张表）')
    } else {
      _lap('展示态跳过字段清单读取')
    }

    let r
    if (saved && typeof saved === 'object' && saved.tables) {
      r = resolveConfig(saved, metas, fieldListsByTableId)
      // 用规范化且已自愈（替换新 tableId / fieldId、清除已删表）后的配置作为面板草稿，避免复制模板后面板瘫痪
      draftConfig.value = toCustomConfig(r)
    } else {
      const draft = buildDraftConfig(metas, fieldListsByTableId)
      r = resolveConfig(draft, metas, fieldListsByTableId)
      draftConfig.value = toCustomConfig(r)
    }
    if (!isAlive()) return
    resolved.value = r
    applyResolved(r)
    configSummary.value = buildSummary(r, !saved)
    devLog('[配置] 展示态生效映射：', JSON.stringify({
      tables: Object.fromEntries(TABLE_KEYS.map(k => [k, cfg.tables[k].id || '(未配置)'])),
      privateFields: cfg.fields.private,
      missing: { tables: r.missingTables, fields: r.missingFields }
    }))
  } catch (e) {
    if (!isAlive()) return
    devWarn('配置初始化失败：', e && e.message)
    loadError.value = t('errors.cannotReadBase', { detail: t('errors.openInFeishu') })
    loading.value = false
    configLoading.value = false
    try { bitable.dashboard && bitable.dashboard.setRendered && bitable.dashboard.setRendered() } catch (_) {}
    return
  }
  if (!isAlive()) return
  configLoading.value = false
  _lap('配置解析完成（进入加载数据）')

  await loadData()
  if (!isAlive()) return
  _lap('首屏数据加载+渲染完成')
  try { bitable.dashboard.setRendered && bitable.dashboard.setRendered() } catch (_) {}
}

/** 配置面板实时编辑：直接用草稿（不做回退），即时预览 */
async function onDraftChange(newDraft) {
  // 换表时仅在旧表不再被任何其他逻辑表引用时才清缓存，避免误删共享表的字段清单
  if (draftConfig.value && newDraft) {
    const newUsedIds = new Set(
      TABLE_KEYS.map(k => newDraft.tables && newDraft.tables[k] && newDraft.tables[k].id).filter(Boolean)
    )
    for (const key of TABLE_KEYS) {
      const oldT = draftConfig.value.tables && draftConfig.value.tables[key]
      if (oldT && oldT.id && !newUsedIds.has(oldT.id)) delete fieldListsByTableId[oldT.id]
    }
  }
  draftConfig.value = newDraft
  applyResolved(newDraft)
  scheduleFastRender()
  // 新选的表若字段清单还没拉到，拉取后按默认候选重新自动匹配字段并同步回填草稿与预览
  const needFetch = []
  for (const key of TABLE_KEYS) {
    const t = newDraft && newDraft.tables ? newDraft.tables[key] : null
    if (t && t.id && !(fieldListsByTableId[t.id] && fieldListsByTableId[t.id].length)) needFetch.push(t.id)
  }
  if (needFetch.length) {
    await Promise.all([...new Set(needFetch)].map(id => fetchFields(id)))
    if (!unmounted && draftConfig.value === newDraft) {
      const r = resolveConfig(newDraft, tableMetas.value, fieldListsByTableId)
      resolved.value = r
      draftConfig.value = toCustomConfig(r)
      applyResolved(r)
      scheduleFastRender()
    }
  }
}

/** 确定：强约束已由面板拦截，这里灌入 → saveConfig → 回读校验（失败自动重试） → 刷新预览 */
async function onConfigConfirm(draft) {
  if (readOnly.value) return
  applyResolved(draft)
  configSaveWarn.value = ''
  const payload = toIConfig(draft)

  // 非 Create 态下，主表相同时原样沿用宿主 dataConditions，避免替换宿主内部条件
  if (dashState.value !== 'Create') {
    try {
      const cur = await withTimeout(bitable.dashboard.getConfig(), 8000)
      const curCond = cur && cur.dataConditions
      const ourMain = payload.dataConditions[0] && payload.dataConditions[0].tableId
      const hostMain = Array.isArray(curCond) && curCond[0] && curCond[0].tableId
      if (curCond && Array.isArray(curCond) && curCond.length && hostMain === ourMain) {
        payload.dataConditions = curCond
      }
    } catch (_) {}
  }
  devLog('[配置] saveConfig 入参：', JSON.stringify(payload))

  /** 提交一次并回读校验；返回 { ok, err, verified, back } */
  async function submitOnce() {
    let ok = false
    let err = ''
    try {
      ok = await bitable.dashboard.saveConfig(payload)
    } catch (e) {
      err = (e && e.message) || '未知错误'
      devWarn('保存配置失败：', err)
    }
    devLog('[配置] saveConfig 返回：', ok, err)
    if (!ok || err) return { ok, err, verified: false, back: null }
    let back = null
    let verified = false
    try {
      const conf = await withTimeout(bitable.dashboard.getConfig(), 8000)
      back = (conf && conf.customConfig) || null
      if (typeof back === 'string') { try { back = JSON.parse(back) } catch (_) { back = null } }
      verified = !!back && JSON.stringify(back) === JSON.stringify(payload.customConfig)
    } catch (e) {
      devWarn('[配置] 回读配置失败：', e && e.message)
    }
    devLog('[配置] 回读校验：', verified ? '一致' : '不一致', back)
    return { ok, err, verified, back }
  }

  let res = await submitOnce()
  if (res.ok && !res.err && !res.verified) {
    await new Promise(r => setTimeout(r, 500))
    res = await submitOnce()
  }

  if (!res.ok || res.err) {
    configSummary.value = t('config.saveFailed', { detail: res.err ? '：' + res.err : t('config.saveFailedRetry') })
    configSaveWarn.value = t('config.saveWarnFailed', { detail: res.err ? '：' + res.err : '' })
  } else if (!res.verified) {
    configSummary.value = t('config.saveSyncDelay')
    configSaveWarn.value = t('config.saveWarnSyncDelay')
  } else {
    const nm = (draft.fields.private && draft.fields.private.name && draft.fields.private.name.name) || t('config.unsetPlaceholder')
    const rl = (draft.fields.private && draft.fields.private.relation && draft.fields.private.relation.name) || t('config.unsetPlaceholder')
    configSummary.value = t('config.saveOk', { nameLabel: fieldLabel('private', 'name'), nm, relLabel: fieldLabel('private', 'relation'), rl })
    savedConfig.value = deepClone(draft)
  }
  await renderFromCache()
  try { await rebindWatchers() } catch (_) {}
}

/** 手动重新加载字段清单（字段下拉为空时的自救入口）：
    清缓存 → 重新拉全部表字段 → 按当前草稿重解析 → 刷新图谱 */
async function onReloadFields() {
  if (fieldsReloading.value) return
  fieldsReloading.value = true
  try {
    for (const tid of Object.keys(fieldListsByTableId)) delete fieldListsByTableId[tid]
    const ids = [...new Set(TABLE_KEYS.map(k => cfg.tables[k] && cfg.tables[k].id).filter(Boolean))]
    if (ids.length) await Promise.all(ids.map(id => fetchFields(id)))
    const base = draftConfig.value
    if (base) {
      const r = resolveConfig(base, tableMetas.value, fieldListsByTableId)
      resolved.value = r
      draftConfig.value = toCustomConfig(r)
      applyResolved(r)
      configSummary.value = buildSummary(r, !savedConfig.value)
    }
    await loadData()
  } catch (e) {
    devWarn('重新加载字段失败：', e && e.message)
    configSummary.value = t('config.reloadFailed', { detail: (e && e.message) || t('errors.unknownErr') })
  }
  fieldsReloading.value = false
}

async function bindTableWatchers(bindSeq = watcherBindSeq) {
  if (unmounted) return
  const ids = [cfg.tables.private.id, cfg.tables.events.id]
  const seen = new Set()
  const nextHandlers = []
  for (const tid of ids) {
    if (unmounted || bindSeq !== watcherBindSeq) break
    if (!tid || seen.has(tid)) continue
    seen.add(tid)
    try {
      const tbl = await bitable.base.getTableById(tid)
      if (unmounted || bindSeq !== watcherBindSeq) break
      nextHandlers.push(tbl.onRecordAdd(scheduleReload))
      nextHandlers.push(tbl.onRecordModify(scheduleReload))
      nextHandlers.push(tbl.onRecordDelete(scheduleReload))
    } catch (_) {}
  }
  if (unmounted || bindSeq !== watcherBindSeq) {
    nextHandlers.forEach(off => { try { off && off() } catch (_) {} })
    return
  }
  offHandlers.push(...nextHandlers)
}
/** 重新绑定监听（配置保存后表选择可能变化，带序列号防并发重复绑定） */
async function rebindWatchers() {
  const seq = ++watcherBindSeq
  offHandlers.forEach(off => { try { off && off() } catch (_) {} })
  offHandlers = []
  await bindTableWatchers(seq)
}

/** 收到/巡检到新配置时，若包含当前 tableMetas 中没有的新表 ID，先刷新一次表清单 */
async function ensureTableMetasForConfig(c) {
  if (!c || !c.tables) return
  const known = new Set((tableMetas.value || []).map(m => m && m.id).filter(Boolean))
  const hasUnknown = TABLE_KEYS.some(k => c.tables[k] && c.tables[k].id && !known.has(c.tables[k].id))
  if (hasUnknown) {
    try {
      const fresh = await withTimeout(bitable.base.getTableMetaList(), 8000)
      if (!unmounted && Array.isArray(fresh) && fresh.length) tableMetas.value = fresh
    } catch (_) {}
  }
}

let configPollTimer = null
let pollBusy = false
let lastPollApply = 0
function configSignature(c) {
  if (!c || typeof c !== 'object' || !c.tables) return ''
  const tables = {}
  for (const k of TABLE_KEYS) {
    const t = c.tables[k]
    tables[k] = t && t.id ? t.id : ''
  }
  const fields = {}
  for (const k of TABLE_KEYS) {
    fields[k] = {}
    const fm = (c.fields && c.fields[k]) || {}
    for (const lk of Object.keys(FIELD_DEFS[k])) {
      const f = fm[lk]
      fields[k][lk] = f && f.id ? f.id : ''
    }
  }
  return JSON.stringify({ tables, fields })
}
async function pollConfigOnce() {
  if (unmounted || pollBusy) return
  if (isConfigMode.value) return
  if (configLoading.value || loading.value) return
  if (Date.now() - lastPollApply < 10000) return
  pollBusy = true
  try {
    const conf = await withTimeout(bitable.dashboard.getConfig(), 6000)
    if (unmounted) return
    let c = conf && conf.customConfig
    if (typeof c === 'string') { try { c = JSON.parse(c) } catch (_) { c = null } }
    if (!c || typeof c !== 'object' || !c.tables) return
    if (configSignature(savedConfig.value) === configSignature(c)) return
    devLog('[配置] 巡检发现宿主配置已更新，自动应用')
    await ensureTableMetasForConfig(c)
    if (unmounted) return
    savedConfig.value = deepClone(c)
    const r = resolveConfig(c, tableMetas.value, fieldListsByTableId)
    resolved.value = r
    draftConfig.value = toCustomConfig(r)
    applyResolved(r)
    lastPollApply = Date.now()
    await renderFromCache()
    try { await rebindWatchers() } catch (_) {}
  } catch (_) {} finally {
    pollBusy = false
  }
}
function startConfigPoll() {
  if (unmounted || configPollTimer) return
  configPollTimer = setInterval(pollConfigOnce, 10000)
}

/** 订阅宿主「配置变更」事件（宿主主动推送时即时生效，巡检作为兜底） */
function bindConfigChange() {
  if (unmounted) return
  try {
    if (!bitable.dashboard || !bitable.dashboard.onConfigChange) return
    offConfigChange = bitable.dashboard.onConfigChange(async (ctx) => {
      if (unmounted) return
      try {
        let cfgIn = ctx && ctx.data && ctx.data.customConfig
        if (typeof cfgIn === 'string') { try { cfgIn = JSON.parse(cfgIn) } catch (_) { cfgIn = null } }
        if (!cfgIn || typeof cfgIn !== 'object' || !cfgIn.tables) return
        if (configSignature(savedConfig.value) === configSignature(cfgIn)) return
        devLog('[配置] 收到宿主配置变更推送，重新应用')
        await ensureTableMetasForConfig(cfgIn)
        if (unmounted) return
        savedConfig.value = deepClone(cfgIn)
        const r = resolveConfig(cfgIn, tableMetas.value, fieldListsByTableId)
        resolved.value = r
        draftConfig.value = toCustomConfig(r)
        applyResolved(r)
        configSummary.value = buildSummary(r, false)
        lastPollApply = Date.now()
        await renderFromCache()
        try { await rebindWatchers() } catch (_) {}
      } catch (e) {
        devWarn('应用宿主推送的配置失败：', e && e.message)
      }
    })
  } catch (e) {
    devWarn('当前环境不支持配置变更监听：', e && e.message)
  }
}

/** 订阅宿主「数据变更/全局筛选变更」事件（官方 Dashboard 插件必接生命周期） */
function bindDataChange() {
  if (unmounted) return
  try {
    if (!bitable.dashboard || !bitable.dashboard.onDataChange) return
    offDataChange = bitable.dashboard.onDataChange(() => {
      if (!unmounted) scheduleReload()
    })
  } catch (e) {
    devWarn('当前环境不支持 onDataChange 监听：', e && e.message)
  }
}

onMounted(async () => {
  unmounted = false
  await initLang(bitable)
  if (unmounted) return

  if (typeof ResizeObserver !== 'undefined' && graphViewRef.value) {
    let lastW = 0
    let lastH = 0
    graphResizeObserver = new ResizeObserver((entries) => {
      if (unmounted || loading.value) return
      const rect = entries[0] && entries[0].contentRect
      if (!rect) return
      const w = Math.round(rect.width)
      const h = Math.round(rect.height)
      if (!w || !h || (Math.abs(w - lastW) < 16 && Math.abs(h - lastH) < 16)) return
      lastW = w
      lastH = h
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        if (unmounted) return
        const inst = getActiveGraphInstance()
        if (inst) {
          inst.resetViewSize && inst.resetViewSize()
          fitView(inst)
        }
      }, 220)
    })
    graphResizeObserver.observe(graphViewRef.value)
  }

  await initConfig()
  if (unmounted) return

  bindConfigChange()
  bindDataChange()
  startConfigPoll()
  try { await rebindWatchers() } catch (e) {
    devWarn('当前环境不支持数据变更监听，不影响使用', e)
  }
})

onUnmounted(() => {
  unmounted = true
  initSeq++
  loadSeq++
  watcherBindSeq++
  if (graphResizeObserver) {
    graphResizeObserver.disconnect()
    graphResizeObserver = null
  }
  clearInterval(configPollTimer)
  configPollTimer = null
  try { offConfigChange && offConfigChange() } catch (_) {}
  offConfigChange = null
  try { offDataChange && offDataChange() } catch (_) {}
  offDataChange = null
  offHandlers.forEach(off => {
    try { off && off() } catch (_) {}
  })
  offHandlers = []
  clearTimeout(reloadTimer)
  clearTimeout(fastRenderTimer)
  clearTimeout(fitTimer)
  clearTimeout(resizeTimer)
  avatarUrlCache.clear()
  avatarInFlight.clear()
  avatarImgErrLogged.clear()
})
</script>

<style>
/* 字体声明已迁至 index.html（与 dist/fonts 同级，确保子路径部署下相对路径正确且无构建警告） */

/* ===== 全局与激活页样式（暗色主题） ===== */
* { box-sizing: border-box; margin: 0; padding: 0; }

.widget-root {
  width: 100vw;
  height: 100vh;
  font-family: 'Alibaba PuHuiTi 3.0', 'PingFang SC', 'Microsoft YaHei', sans-serif; /* 设计稿字体优先 */
  background: #050505; /* 与画布同底色（官网 Slot2 主题） */
  overflow: hidden;
}

/* ===== 布局：左侧图谱 + 右侧配置面板（Create/Config 状态） ===== */
.app-layout { display: flex; width: 100%; height: 100%; }

/* ===== 图谱视图 ===== */
/* position:relative：详情面板的 absolute 定位锚点 */
.graph-view { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; height: 100%; position: relative; }
.graph-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px 6px;
  background: #050505;
  border-bottom: 1px solid rgba(148, 163, 184, 0.15);
}
.graph-header .title { font-size: 15px; font-weight: 600; color: #e2e8f0; }
.graph-header .legend { font-size: 12px; color: #6b7a99; }

/* ===== 视图切换（右上角展开按钮组：私交图 / 人情账本） ===== */
.view-tabs {
  margin-left: auto; /* 靠右 */
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 16px;
  background: rgba(148, 163, 184, 0.12);
  border: 1px solid rgba(148, 163, 184, 0.2);
}
.vtab {
  padding: 4px 14px;
  border: none;
  border-radius: 13px;
  background: transparent;
  color: #8b9cc0;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s;
}
.vtab:hover { color: #e2e8f0; }
.vtab.active { background: #3b82f6; color: #fff; }

/* ===== 关系筛选栏（全宽，参考官网人物关系图示例） ===== */
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 16px;
  background: #050505;
  border-bottom: 1px solid rgba(148, 163, 184, 0.12);
}
.fbtn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border: 1px solid rgba(148, 163, 184, 0.25);
  border-radius: 14px;
  background: transparent;
  color: #8b9cc0;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s;
}
.fbtn .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.fbtn:hover { border-color: rgba(148, 163, 184, 0.5); color: #e2e8f0; }
.fbtn.active {
  background: rgba(59, 130, 246, 0.2);
  border-color: #3b82f6;
  color: #fff;
}

/* ===== 中心「我」节点：渐变大圆 ===== */
.me-node {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #334155, #0f172a);
  color: #fff;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 2px;
  border: 2px solid rgba(148, 163, 184, 0.6);
  box-shadow: 0 0 24px rgba(59, 130, 246, 0.25);
  /* 常驻呼吸光环：打开页面就能看到动画在跑 */
  animation: me-breath 3s ease-in-out infinite;
}
@keyframes me-breath {
  0%, 100% { box-shadow: 0 0 18px rgba(59, 130, 246, 0.25); border-color: rgba(148, 163, 184, 0.6); }
  50%      { box-shadow: 0 0 36px rgba(94, 160, 255, 0.7); border-color: rgba(56, 189, 248, 0.9); }
}

/* ===== 头像通用：图片填满圆形 ===== */
img.avatar {
  display: block;
  object-fit: cover; /* 裁剪填充，避免头像变形 */
}

/* ===== 头像占位符：无附件时用马卡龙纯色（低饱和）+ 姓名首字 ===== */
/* 颜色由 --pc-bg/--pc-tx 状态变量传入（按「关系」映射 MACARON_COLORS），浅底配深字 */
/* 首字带黑色小投影（低透明度 + 小模糊 + 轻扩散）：浅色底上也看得清 */
.avatar-ph {
  background: var(--pc-bg, #c3cbdc) !important;
  color: var(--pc-tx, #4d566b);
  text-shadow:
    0 1px 2px rgba(0, 0, 0, 0.30),
    0 0 3px rgba(0, 0, 0, 0.15);
}

/* 覆盖库给方形节点容器画的默认边框/底色——卡片圆角会露出容器直角，形成四角蓝色小块 */
/* isolation 让容器成为层叠上下文边界：选中光带(z-index:-1)垫在卡片背景后、不会漏到画布后面 */
.rel-node-shape-1 {
  border: none !important;
  background: transparent !important;
  box-shadow: none !important;
  isolation: isolate;
}
/* 选中/常态一并清除（双层容器都要处理），外观完全交给插槽卡片自绘 */
.rel-node-shape-1.rel-node-checked,
.rel-node-peel.rel-node-peel-checked {
  background-color: transparent !important;
  box-shadow: none !important;
  border: none !important;
  outline: none !important;
}
/* 库选中态的蓝色主题变量一并置透明，避免残留描边 */
.relation-graph {
  --rg-checked-item-bg-color: transparent;
}
/* 画布（官网 Slot2 同款 #050505 + 细青网格纹理）：库把背景色画在内层元素上，
   这里直接给根节点也铺同色底 + 网格，保证视觉一致 */
.graph-view .relation-graph {
  background-color: #050505;
  background-image:
    linear-gradient(rgba(0, 242, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0, 242, 255, 0.03) 1px, transparent 1px);
  background-size: 24px 24px;
}

/* ===== 连线文字：深色底衬 + 浅色字（贴合我们的画布底色） ===== */
/* 2.2 的线文字是 SVG <text>，不支持 CSS background；
   用 paint-order:stroke 先画一圈圆角描边当"背景色块"，颜色与画布一致 →
   文字像嵌在画布上、把线隔断，而不是浮着一块白底 */
.relation-graph .c-rg-line-text {
  paint-order: stroke fill;  /* 先描边后填充，描边垫在文字下方 */
  stroke: #050505 !important;   /* 画布同色底衬（对齐官网"文字有背景块"的阅读性） */
  stroke-width: 4px;         /* 收窄描边：相邻线文字靠近时也不容易盖到别人的字 */
  stroke-linejoin: round;
  fill: #b8c2d4 !important;  /* 浅色文字，暗底清晰 */
  font-weight: 600;
  letter-spacing: 2px;       /* 字距拉开一点：两个字不互相压盖 */
}

/* ===== 人物卡片（唯一模板，官网 Slot2 同款）：#1c1c24 底 / 无边框 / 10px 圆角 ===== */
/* 卡片没有实体边框：边缘就是 2px 流光带扫过的位置（同官网 .card-glow 结构），
   之前"3px 透明边框 + 内衬描边"的厚边观感已移除 */
.node-card {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 6px;    /* 纵向收紧：保证两行标签时名字也不被裁 */
  border: none;        /* 官网卡片无边框 */
  border-radius: 10px;
  background: #1c1c24; /* 官网 --bg-card */
  box-shadow: 0 0 10px rgba(0, 242, 255, 0.2); /* 官网卡片同款青色微光 */
  box-sizing: border-box;
  overflow: hidden;    /* 裁剪旋转光带方盘，只露出边缘 2px 一圈流光 */
  isolation: isolate;  /* 独立层叠上下文：光带/内衬/内容层级不与画布互相干扰 */
  transition: opacity 0.25s;
}
/* ===== 常驻流光（逐字复刻官网 .card-glow 方案，非点击触发） ===== */
/* 原理（同官网 Slot2 卡片）：200%×200% 的锥形渐变方盘绕卡片中心 8s 转一圈，
   两道细光（青 #00f2ff / 品红 #ff0055）扫过边缘；中部被 ::after 内衬面板盖住，
   只露 2px 边缘流光——transform 旋转动画，无 @property 兼容性问题 */
.node-card::before {
  content: '';
  position: absolute;
  top: -50%;
  left: -50%;
  width: 200%;
  height: 200%;
  background: conic-gradient(
    transparent 0deg, transparent 80deg,
    #00f2ff 100deg, transparent 105deg,
    transparent 260deg,
    #ff0055 280deg, transparent 285deg
  );
  animation: rg-rotate 8s linear infinite;
  z-index: 0;
}
/* 内衬面板（官网 .card-glow::after 同款：inset 2px + 8px 圆角，同色盖住光带中部） */
.node-card::after {
  content: '';
  position: absolute;
  inset: 2px;
  border-radius: 8px;
  background: #1c1c24;
  z-index: 1;
}
/* 全息装饰层（官网卡片同款元素）：上半部青色网格渐隐 + 底部渐变装饰线 */
.node-card .holo {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 50%;
  background:
    linear-gradient(rgba(0, 242, 255, 0.06) 1px, transparent 1px) 0 0 / 20px 20px,
    linear-gradient(90deg, rgba(0, 242, 255, 0.06) 1px, transparent 1px) 0 0 / 20px 20px;
  -webkit-mask-image: linear-gradient(#000, transparent);
  mask-image: linear-gradient(#000, transparent);
  opacity: 0.6;
  z-index: 1;
  pointer-events: none;
}
.node-card .holo::after {
  content: '';
  position: absolute;
  bottom: 4px;
  left: 12%;
  right: 12%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255, 0, 85, 0.5), transparent);
}
/* 头像/姓名/标签抬到内衬面板之上显示 */
.node-card > * { position: relative; z-index: 2; }
@keyframes rg-rotate {
  0%   { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
/* 选中态：呼吸光晕颜色随 --st-glow 状态色同步变化（青/黄/红），尺寸起伏做呼吸感 */
.node-card.checked,
.rel-node-checked .node-card {
  animation: rg-glow 1.6s ease-in-out infinite;
  z-index: 5;
}
@keyframes rg-glow {
  0%, 100% { box-shadow: 0 0 8px var(--st-glow, rgba(56, 189, 248, 0.4)); }
  50%      { box-shadow: 0 0 26px var(--st-glow, rgba(94, 160, 255, 0.9)); }
}
/* 筛选不匹配 → 盖黑色半透明遮罩保留在图中（75% 深度，内容隐约可见） */
/* ::after 已被流光内衬占用，遮罩改用模板里的 .dim-mask 子元素实现 */
.node-card .dim-mask { display: none; }
.node-card .dim-mask.on {
  display: block;
  position: absolute;
  inset: 0;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.75);
  z-index: 3;
  pointer-events: none;
}
.node-card .avatar {
  flex: none;
  width: 52px;         /* 收小头像：给两行标签留足空间，名字不再被裁 */
  height: 52px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--rc, #64748b);
  color: #fff;
  font-size: 22px;
  font-weight: 600;
  /* 头像光圈（官网 .avatar-box 同款：实线描边 + 同色外发光，按 52px 等比缩小） */
  /* 颜色走 --st 状态变量：青=来往频繁 / 黄=超90天 / 红=超180天或无记录 */
  border: 2px solid var(--st, #00f2ff);
  box-shadow: 0 0 10px var(--st-glow, rgba(0, 242, 255, 0.75)), 0 3px 8px rgba(0, 0, 0, 0.45);
}
.node-card .name {
  flex: none;          /* 姓名行高固定不被压缩 */
  max-width: 100%;
  font-size: 14px;
  font-weight: 600;
  color: #e2e8f0;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.node-card .tags {
  /* 两行打点：-webkit-box 行钳制对 inline-block 子元素生效，超出两行末尾自动显示省略号 */
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  max-width: 100%;
  line-height: 1.3;
  text-align: center;
}
.node-card .tag {
  display: inline-block;   /* 行内块：配合 line-clamp 实现自动换行 + 打点 */
  font-size: 9px;
  line-height: 1.1;
  padding: 2px 5px;
  border-radius: 7px;
  margin: 0 2px 3px 0;     /* 用 margin 代替 flex gap（-webkit-box 不支持 gap） */
  color: #7dd3fc;
  background: rgba(125, 211, 252, 0.12);
  border: 1px solid rgba(125, 211, 252, 0.2);
  white-space: nowrap;
}

/* ===== 来往详情面板（Figma 设计稿 1:1：292 宽 / 三色头 80 高 / 白底正文） ===== */
/* 在节点插槽内渲染：absolute 锚定节点容器，跟随卡片位置；画布缩放时随节点 transform 一起缩放 */
.detail-panel {
  position: absolute;
  top: calc(100% + 10px);      /* 紧贴人物卡片下方 10px */
  left: 50%;
  transform: translateX(-50%); /* 水平居中于卡片 */
  transform-origin: top center;
  width: 292px;
  border-radius: 12px;
  overflow: hidden;            /* 裁剪头像水印与头部圆角 */
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
  z-index: 50;
  text-align: left;            /* Figma 全部居左：覆盖 relation-graph 节点容器继承来的 text-align:center */
}
/* 选中节点整体抬层：保证展开的大面板浮在相邻卡片/连线之上 */
.relation-graph .rel-node-checked { z-index: 30 !important; }
/* 三色头部：蓝 #46A0F4 / 黄 #D8E42F / 红 #F46946（均取自 Figma） */
.dp-head {
  position: relative;
  height: 80px;                 /* Figma：头部固定高 80 */
  padding: 0 88px 0 21px;       /* Figma：左 21 / 右留 88px 给底图 */
  display: flex;
  flex-direction: column;
  justify-content: center;      /* 垂直居中 = 蓝卡绝对定位 title y9 / sub y43 的效果 */
  overflow: hidden;
}
.dp-ok .dp-head    { background: #46a0f4; }
.dp-warn .dp-head  { background: #d8e42f; }
.dp-stale .dp-head { background: #f46946; }
.dp-title {
  font-size: 24px;              /* Figma：24 ExtraBold */
  font-weight: 800;
  line-height: 34px;            /* Figma 文本框高 34 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-sub { font-size: 16px; line-height: 28px; } /* Figma：16 Regular，框高 28 */
.dp-sub b { font-weight: 800; }
.dp-ok .dp-title    { color: #fff; }
.dp-ok .dp-sub      { color: #b0d3f4; }
.dp-ok .dp-sub b    { color: #fff; }
.dp-warn .dp-title  { color: #3b3b3b; }
.dp-warn .dp-sub    { color: rgba(58, 58, 58, 0.78); } /* 提升黄底对比度，避免副标题过淡难辨 */
.dp-stale .dp-title { color: #fff; }
.dp-stale .dp-sub   { color: rgba(255, 255, 255, 0.5); }
/* 头部装饰底图：位置/尺寸/透明度按 Figma 各卡 1:1（蓝 92×72@右17 · 黄 64×67@右17 · 红 76×68@右10），比例与下载图一致 → 不变形 */
.dp-photo {
  position: absolute;
  object-fit: fill;             /* 蓝 = Figma STRETCH：图已按同比例裁剪下载，fill 不变形 */
  pointer-events: none;
}
.dp-ok .dp-photo    { top: 8px;  right: 17px; width: 92px; height: 72px; opacity: 0.5; }
.dp-warn .dp-photo  { top: 8px;  right: 17px; width: 64px; height: 67px; opacity: 0.6; }
.dp-stale .dp-photo { top: 12px; right: 10px; width: 76px; height: 68px; opacity: 0.5; }
/* 关闭按钮：头部右上角小圆钮（也可点画布空白关闭） */
.dp-close {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.18);
  color: rgba(255, 255, 255, 0.9);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  z-index: 2;
}
.dp-close:hover { background: rgba(0, 0, 0, 0.32); }
.dp-warn .dp-close { background: rgba(255, 255, 255, 0.4); color: #3b3b3b; }
/* 白底正文：可视区约 3 条事件（Figma 白底 238 高），超出滚动下滑浏览 */
.dp-body {
  background: #fff;
  max-height: 238px;            /* Figma：白底高 238（可视约 3 条），超出滚动 */
  overflow-y: auto;
  padding: 11px 22px 10px 21px; /* Figma：列表左 21 / 右 22 / 顶 11 */
}
/* 细滚动条（浅灰，不抢内容视觉） */
.dp-body::-webkit-scrollbar { width: 4px; }
.dp-body::-webkit-scrollbar-track { background: transparent; }
.dp-body::-webkit-scrollbar-thumb { background: #d9d9d9; border-radius: 2px; }
/* 事件条目：行1→内容→分割线 件间距 8；分割线到下条 12（Figma 列表 y11/y81/y173 实测间距） */
.dp-event { display: flex; flex-direction: column; gap: 8px; }
.dp-event + .dp-event { margin-top: 12px; }
.dp-row { display: flex; align-items: center; gap: 5px; } /* Figma：日期与胶囊同行间距 5 */
.dp-date { font-size: 13px; color: #a9a9a9; }             /* Figma：日期 13 Regular 灰 */
/* 事件类型胶囊：浅底 + 同系深字（配色映射见脚本 CHIP_STYLES） */
.dp-chip {
  display: inline-flex;
  align-items: center;
  height: 20px;                 /* Figma：胶囊高 20 */
  padding: 0 11px;
  border-radius: 11px;
  font-size: 12px;              /* Figma：胶囊字 12 */
  line-height: 1;
  white-space: nowrap;
}
.dp-content {
  font-size: 16px;              /* Figma：内容 16 SemiBold #3F3F3F */
  font-weight: 600;
  color: #3f3f3f;
  line-height: 1.7;             /* Figma 单行框高 27 ≈ 16×1.7 */
  word-break: break-word;
}
.dp-divider { display: block; height: 1px; background: #e9e9e9; }
/* 参与人行（Figma #21:222）：仅当事件有除本人以外的参与人时显示；前缀灰 / 名字蓝 13px SemiBold */
.dp-who { font-size: 13px; font-weight: 600; line-height: 1.4; color: #46a0f4; word-break: break-word; }
.dp-who .dp-who-label { color: #a9a9a9; }
/* 无记录：白底区只留一行高度（Figma #8:144：292×56，文字 16 居中），不撑大面板 */
.dp-empty { padding: 17px 0; text-align: center; color: #a9a9a9; font-size: 16px; line-height: 22px; }
/* 面板出现/收起动画：轻量下移淡入（translateX(-50%) 是面板常态居中位移，动画须带上） */
.dp-enter-active,
.dp-leave-active { transition: opacity 0.2s ease, transform 0.2s ease; }
.dp-enter-from,
.dp-leave-to { opacity: 0; transform: translateX(-50%) translateY(-8px); }

/* 客户悬停详情卡出现/收起动画（右下角定位，无居中位移） */
.cutip-enter-active,
.cutip-leave-active { transition: opacity 0.15s ease, transform 0.15s ease; }
.cutip-enter-from,
.cutip-leave-to { opacity: 0; transform: translateY(-6px); }

.loading,
.load-error {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  justify-content: center;
  color: #8b9cc0;
  font-size: 14px;
}
.load-error .retry { width: 120px; }

/* 字段映射告警条：配置了字段但数据里取不到值时的显式提示（深色画布上的琥珀色条） */
.mapping-warn {
  flex: none;
  margin: 8px 12px 0;
  padding: 8px 12px;
  background: rgba(138, 90, 0, 0.18);
  border: 1px solid rgba(255, 213, 145, 0.55);
  border-radius: 6px;
  color: #ffd591;
  font-size: 12px;
  line-height: 1.6;
  word-break: break-all;
}
/* 配置保存失败条：红色更醒目，提示"仪表盘不会更新" */
.mapping-warn.save-warn {
  background: rgba(245, 63, 63, 0.16);
  border-color: rgba(245, 63, 63, 0.6);
  color: #ffb4b4;
  cursor: pointer;
}

/* ============ 视图2「人情账本」 ============ */
/* 卡片沿用 Tab1 的 .node-card，只是把「人物标签」位置换成两行人情账金额；
   颜色统一蓝色系（覆盖 Tab1 按关系/状态传入的 --rc / --pc / --st 变量） */
.ledger-card {
  --rc: #2f6b8f;                          /* 头像底：统一蓝 */
  --pc-bg: #b9dcf5;                       /* 占位头像马卡龙：浅蓝底 */
  --pc-tx: #2b5c7d;                       /* 首字：深蓝 */
  --st: #00f2ff;                          /* 头像光圈：蓝 */
  --st-glow: rgba(0, 242, 255, 0.75);     /* 卡片光晕/选中呼吸灯：蓝 */
  gap: 4px;
}
.ledger-card .money {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  max-width: 100%;
  font-size: 10px;
  line-height: 1.35;
  text-align: center;
}
.ledger-card .money .mrow {
  display: block;
  white-space: nowrap;      /* 单行显示，超长才打点（金额位数多时的兜底） */
  overflow: hidden;
  text-overflow: ellipsis;
}
.ledger-card .money .mk { color: #8a9cb8; }            /* 说明文字：灰蓝 */
.ledger-card .money .mv { color: #4fc3ff; font-weight: 700; } /* 金额：亮蓝 */

/* ===== 账本连线：数据包流动（严格对齐官网 graph-line-animation-presets 的 Basic「Data Packet」） =====
   官网形态：一条细的常态线，上面只有一小段亮点沿线移动（不是整条虚线都在动）——
   · .c-rg-line-bg：库自带的 8px 底衬（默认 opacity .01），改成 2px 淡青常显 = 常态线（和流动段同粗）
   · .c-rg-line  ：线本体压成 2px，dasharray「14 + 186」= 一小段亮点 + 长空白，offset 无限循环 = 一颗数据包沿线跑
     负向偏移 = 朝箭头（送/收）方向流动；周期 200px 与 dasharray 总长一致，无缝循环 */
.relation-graph .lg-line .c-rg-line-bg {
  stroke: rgba(0, 242, 255, 0.25) !important;
  stroke-width: 2px !important;
  opacity: 1 !important;
  fill: none;
}
.relation-graph .lg-line .c-rg-line {
  stroke: #7ef3ff !important;
  stroke-width: 2px !important;
  stroke-linecap: round !important;
  /* 亮段+空白的周期缩短到原方案的 0.6 倍（14 186 → 8 112）：短线更短，光点间隔小、
     流动不至于"跑完就消失很久"，视觉上更连贯 */
  stroke-dasharray: 8 112;
  animation: lg-packet 1.2s linear infinite;
  filter: drop-shadow(0 0 3px rgba(0, 242, 255, 0.8));
}
@keyframes lg-packet { to { stroke-dashoffset: -120; } }
/* 几何方向被库反转的线（marker-start 持箭头）：动画倒放，让亮段仍朝逻辑 to 端（箭头端）流动 */
.relation-graph .lg-line.lg-rev .c-rg-line { animation-direction: reverse; }


/* 线上文字（「人情」字段全文）：背景框由 JS 插入的 <rect> 实现（见 syncLineTextBg），
   这里只负责字色——不再用 stroke 描边（描边会把相邻文字糊在一起） */
.relation-graph .lg-line .c-rg-line-text {
  fill: #dff3ff !important;
  font-weight: 600;
  letter-spacing: 0.5px;
}

/* ===== 账本往来详情面板（点卡片展开，同私交图架构；记录条目按 Figma 设计稿） ===== */
/* 头部按 Figma 用红色 #F46946；正文白底复用私交图 .dp-body（max-height 滚动） */
.ledger-panel { z-index: 30; }
.lp-head { background: #F46946; }
.lp-head .dp-sub { color: rgba(255, 255, 255, 0.6); }
.lp-head .dp-sub b { color: #fff; }
/* 记录分两组展示：Ta送我 / 我送Ta。
   ⚠️ 分割线严格按 Figma 30:2：只有【组与组之间】一条线（组内记录紧排无线，行距 8px），
   不要给每条记录后面都加线（用户两次纠正：不要一行一条）！ */
.ledger-panel .dp-body { padding-top: 12px; max-height: 258px; } /* Figma：白底面板高 258，顶部→组标题 12px */
.lp-group-title { font-size: 13px; line-height: 18px; color: #A9A9A9; margin: 0 0 10px; }
.lp-group-title + .lp-event { margin-top: 0; }
.lp-event + .lp-event { margin-top: 11px; } /* Figma：组内行顶距 32（实测行盒 21 + 11） */
.ledger-panel .dp-divider { margin: 10px 0 12px; } /* 组间分割线：上 10 下 12（Figma y106 → 标题 y118） */
/* 单条往来记录：人情全文（左，固定宽 188 同 Figma）+ 事由胶囊（右，Figma justify-content:flex-end） */
.lp-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; }
.lp-text {
  width: 188px; flex: none;                 /* Figma：人情文本框固定宽 188 → 胶囊自然贴行右端 */
  font-size: 16px; font-weight: 600; line-height: 24px; color: #3F3F3F;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.lp-chip {
  flex: none; min-width: 40px; height: 20px; padding: 0 6px; border-radius: 11px;
  font-size: 12px; line-height: 20px; text-align: center; box-sizing: border-box;
}

/* ============ 视图3「借贷关系」 ============ */
/* 人物卡片：复用账本蓝卡变量（.ledger-card），「标签位」换成借贷关系一行：
   有欠款（含"欠"字）红 / 已结清·无借贷往来蓝，与详情头部两色同口径 */
.loan-card .loan-txt {
  max-width: 100%;
  font-size: 12px; /* 用户反馈 10 太小放大（「已结清/我欠 Ta ¥x」一行） */
  line-height: 1.4;
  text-align: center;
  color: #4fc3ff;              /* 无欠款：亮蓝 */
  font-weight: 700;
  white-space: nowrap;         /* 单行显示，超长打点 */
  overflow: hidden;
  text-overflow: ellipsis;
}
.loan-card .loan-txt.debt { color: #f46946; } /* 有欠款：红 */

/* ===== 借贷详情面板（Figma 30:2 一比一：292 宽 / 头 80 / 白底正文 258） =====
   头部两色：有欠款红 #F46946（副行 = 借贷关系文本，金额 20 ExtraBold 白）/
             已结清·无借贷往来蓝 #46A0F4（副行整行 16 Regular 白 50%） */
.loan-panel { z-index: 30; }
.loan-head { padding: 0 21px; } /* 无装饰底图：右侧只留常规间距（Figma 副行框宽 245 = 292-21-26） */
.loan-head.lh-debt  { background: #F46946; }
.loan-head.lh-clear { background: #46A0F4; }
.loan-head .dp-title { color: #fff; }
.loan-head .dp-sub { line-height: 22px; color: rgba(255, 255, 255, 0.5); } /* Figma ts1：前缀 白 50% */
.loan-head .lb-amt { font-size: 20px; font-weight: 800; line-height: 28px; color: #fff; } /* Figma ts2：金额 20 ExtraBold 白 */

/* 正文：白底，内容宽 249（左 21 / 右 22）/ 顶 15；行距统一 7（Figma frame #60:43 column gap 7） */
.loan-body {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 15px 22px 20px 21px;
  max-height: 258px;           /* Figma：白底正文高 258，超出滚动 */
}
.lb-rec { display: flex; flex-direction: column; gap: 7px; min-width: 0; } /* 单条记录：头部行 + 三行明细，行距 7 */
.lb-ghead { display: flex; align-items: center; justify-content: space-between; min-width: 0; }
.lb-glabel { font-size: 16px; font-weight: 600; line-height: 22px; color: #727272; } /* Figma：头部左 = 方向 #727272 */
.lb-gtotal { font-size: 16px; font-weight: 600; line-height: 22px; color: #3F3F3F; flex: none; } /* Figma：头部右 = 该笔总金额（￥本金+利息）#3F3F3F */
.lb-row { display: flex; align-items: center; justify-content: space-between; min-width: 0; }
.lb-k { font-size: 12px; line-height: 17px; color: #A9A9A9; flex: none; } /* Figma：标签 12 Regular #A9A9A9 */
.lb-v {
  font-size: 12px; line-height: 17px; font-weight: 600; color: #3F3F3F;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}                                                                              /* Figma：金额 12 SemiBold #3F3F3F */
.lb-v.lb-date { font-weight: 400; } /* Figma：日期值为 Regular */
.loan-body .dp-divider { flex: none; margin: 0 0 2px; } /* 记录间分割线：上 7（容器 gap）/ 下 9（Figma：线 y116 → 下一条头部 y126）
  ⚠️ 必须 flex:none：正文是纵向 flex 且内容超高要滚动，默认 flex-shrink 会把无内容的 1px 线压成 0 高（线"消失"的根因） */
.loan-body .dp-empty { padding: 24px 0; }   /* 空态高度对齐 Figma 空白底 292×105（15+24+22+24+20=105） */

/* ============ 视图4「客户关系」 ============ */
/* 画布背景：对齐官网 node-resize-controls-and-styles 示例实测样式 ——
   白底 + radial-gradient(circle, #C5C5C5 1px, transparent) 点阵，15px × 15px 平铺 */
.customer-view { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.graph-view .customer-view .relation-graph {
  flex: 1;
  min-height: 0;
  background-color: #FFFFFF;
  background-image: radial-gradient(circle, #C5C5C5 1px, rgba(0, 0, 0, 0) 0px);
  background-size: 15px 15px;
  background-repeat: repeat;
}

/* 库给方形节点容器画的默认边框/底色清掉，外观完全交给插槽自绘 */
.customer-view .rel-node-shape-0,
.customer-view .rel-node-shape-0.rel-node-checked,
.customer-view .rel-node-peel.rel-node-peel-checked {
  border: none !important;
  background: transparent !important;
  box-shadow: none !important;
  outline: none !important;
}

/* 虚拟根节点的展开控件：expandHolderPosition:'hide' 档位在库 CSS 里没有对应规则
   （只定义了 top/bottom/left/right），会按默认样式渲染成画布顶部的 − 按钮 —— 手动隐藏 */
.customer-view .relation-graph .c-expand-positon-hide { display: none !important; }
/* 人物节点（联系人/私交）不显示收缩按钮：Figma 只有公司/部门有按钮。
   构图层把人物节点的 expandHolderPosition 设为 'top'（库的 'hide' 档位失效，见
   graph.js 注释），这里统一隐藏 top 档按钮 */
.customer-view .relation-graph .c-expand-positon-top { display: none !important; }

/* 节点包装层 rel-node-peel 自带 8px 四边 padding（库的拖拽热区），连接点锚定的是
   包装层外缘 → 线永远脱离视觉节点 8px（tb 档位 ±5 后是 13px）。客户视图里清零，
   让线的连接点精准贴住节点边框（箭头才能"粘在节点上"） */
.customer-view .relation-graph .rel-node-peel { padding: 0 !important; }

/* 展开/收缩按钮：Figma 用实心小圆（− 橙 #FFA931 / + 蓝 #6BAEFA，白色加减号，13×13），
   覆盖库默认的白字大蓝圆（库的加减号是内嵌白色 SVG 背景图，这里按色替换背景图） */
.customer-view .relation-graph .c-btn-open-close span {
  width: 13px !important;
  height: 13px !important;
  background-color: #FFA931 !important; /* − 收起：橙（Reduce-one） */
  background-size: 100% 100% !important;
  background-position: center !important;
  background-repeat: no-repeat !important;
}
.customer-view .relation-graph .c-btn-open-close span.c-collapsed {
  /* − 白色减号杠 */
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 13 13'%3E%3Cpath d='M3.6 6.5h5.8' stroke='white' stroke-width='1.7' stroke-linecap='round'/%3E%3C/svg%3E") !important;
}
.customer-view .relation-graph .c-btn-open-close span.c-expanded {
  /* + 展开：蓝（Add-one）+ 白色加号 */
  background-color: #6BAEFA !important;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 13 13'%3E%3Cpath d='M6.5 3.4v6.2M3.4 6.5h6.2' stroke='white' stroke-width='1.7' stroke-linecap='round'/%3E%3C/svg%3E") !important;
}
/* 按钮位置统一：无论节点高矮，一律挂在节点底边正下方 4px、水平居中
   （库默认 height:100% + margin-top:7 + margin-left:-8 + 底对齐，会漂移不居中） */
.customer-view .relation-graph .c-expand-positon-bottom {
  top: 100% !important;
  height: 0 !important;
  margin-top: 4px !important;
  margin-left: 0 !important;
  align-items: flex-start !important;
}

/* 线上「认识」文字：白字（底框胶囊由 JS 插入的 rect 实现，灰/蓝按线类型着色）；
   Figma：认识 10 SemiBold 无字距（2.2 的线文字字号继承 CSS，这里显式定为 10） */
.graph-view .customer-view .relation-graph .c-rg-line-text {
  paint-order: normal;
  stroke: none !important;
  fill: #FFFFFF !important;
  font-weight: 600;
  font-size: 10px !important;
  letter-spacing: normal;
}
/* 人际线虚线形态（Figma：dash 2,2 → 视觉取 3 3 更清晰） */
.customer-view .relation-graph .cu-line-co .c-rg-line,
.customer-view .relation-graph .cu-line-priv .c-rg-line {
  stroke-dasharray: 3 3 !important;
}

/* ===== 点击联系人高亮：直连线「Cyber Neon」流光 =====
   严格对齐官网 graph-line-animation-presets 示例 Style 01「Cyber Neon」的动画机制：
   · 双层虚线反向流动——bg 层（库自带 .c-rg-line-bg，常态近透明）往回跑（dashoffset 正向），
     前景层（.c-rg-line 线本体）往前跑（dashoffset 负向），两层交错 = 霓虹流光感；
   · 无缝循环：dashoffset 变化量必须等于 dasharray 总和（官网 10+30=40，本处 6+14=20），
     前景层初始偏移半个周期（官网 stroke-dashoffset: 20 → to -20；本处 10 → -10）；
   · 颜色沿用本视图线条色（用户定稿）：灰线 #A4A4A4（层级线/认识的客户）、蓝线 #6BAEFA
     （认识的私交）；官网白底黑布景上的白色 bg 层在白底画布上不可见 → 改为同色系半透明。
   ⚠️ 选择器必须压过上面 3 3 虚线规则（同为 !important，靠 .cu-hl-line 提高优先级 + 靠后声明） */
.customer-view .relation-graph .cu-hl-line .c-rg-line-bg {
  stroke-width: 2px !important;
  stroke-dasharray: 6 14 !important;
  opacity: 0.55 !important;
  animation: cu-flow-back 0.9s linear infinite;
}
.customer-view .relation-graph .cu-hl-line .c-rg-line {
  stroke-width: 2px !important;
  stroke-dasharray: 6 14 !important;
  stroke-dashoffset: 10; /* 官网同款：起始偏移半周期，往前流一个整周期，无缝 */
  animation: cu-flow-fwd 0.9s linear infinite;
}
@keyframes cu-flow-back { to { stroke-dashoffset: 20; } }  /* 0→20 = 一个 dasharray 周期 */
@keyframes cu-flow-fwd  { to { stroke-dashoffset: -10; } } /* 10→-10 = 变化 20，一个周期 */
/* 灰线（层级线 / 认识的客户）：灰流光 + 同色微光晕 */
.customer-view .relation-graph .cu-hl-line:not(.cu-line-priv) .c-rg-line-bg { stroke: rgba(164, 164, 164, 0.5) !important; }
.customer-view .relation-graph .cu-hl-line:not(.cu-line-priv) .c-rg-line {
  stroke: #A4A4A4 !important;
  filter: drop-shadow(0 0 2px rgba(164, 164, 164, 0.9));
}
/* 蓝线（认识的私交）：蓝流光 + 同色微光晕 */
.customer-view .relation-graph .cu-hl-line.cu-line-priv .c-rg-line-bg { stroke: rgba(107, 174, 250, 0.5) !important; }
.customer-view .relation-graph .cu-hl-line.cu-line-priv .c-rg-line {
  stroke: #6BAEFA !important;
  filter: drop-shadow(0 0 2px rgba(107, 174, 250, 0.9));
}

/* ===== 点击联系人高亮：相关节点发光（轻微呼吸） =====
   用 ::after 叠一层外扩光晕（不碰节点自身的 border/box-shadow 描边），轻微明暗呼吸；
   发光色与所属线色一致：公司/部门/联系人 = 灰，私交 = 蓝。
   ⚠️ 光晕强度取两版中间值（用户定稿：比第一版轻、比第二版明显）：模糊 7 / 扩散 2，
   inset 外扩 2px，呼吸幅度 0.3~0.85 —— 一圈清晰可见但不炸开的薄光 */
.cu-company.cu-glow,
.cu-dept.cu-glow { --glow-c: rgba(164, 164, 164, 0.8); }
.cu-node.cu-glow { --glow-c: rgba(164, 164, 164, 0.8); }
.cu-node.cu-priv.cu-glow { --glow-c: rgba(107, 174, 250, 0.85); }
.cu-company.cu-glow::after,
.cu-dept.cu-glow::after,
.cu-node.cu-glow::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;        /* 跟随胶囊/卡片圆角，光晕贴合外形 */
  box-shadow: 0 0 7px 2px var(--glow-c);
  animation: cu-glow-pulse 1.4s ease-in-out infinite;
  pointer-events: none;          /* 纯装饰层：不挡点击/悬停 */
}
@keyframes cu-glow-pulse {
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.85; }
}

/* ===== 公司节点：白底 + #3B3B3B 边框 6px 圆角 + 左置城市图标（Figma 168×42 同款比例） ===== */
.cu-company {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px 9px 10px;   /* Figma：上 10 / 右 14 / 下 9 / 左 10 */
  background: #FFFFFF;
  border: 1px solid #3B3B3B;
  border-radius: 6px;
  box-sizing: border-box;
}
.cu-co-icon { flex: none; width: 23px; height: 23px; display: flex; } /* 无阴影（用户确认 Figma 无阴影） */
.cu-co-icon :deep(svg), .cu-co-icon svg { width: 100%; height: 100%; display: block; }
.cu-co-name {
  font-size: 14px;
  font-weight: 600;
  color: #3A3A3A;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ===== 部门节点：白底 + #9F9F9F 边框胶囊（Figma 高 31，padding 6 16） ===== */
.cu-dept {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px;
  background: #FFFFFF;
  border: 1px solid #9F9F9F;
  border-radius: 6px;
  box-sizing: border-box;
}
.cu-dept-name { font-size: 12px; font-weight: 600; color: #6D6D6D; white-space: nowrap; }

/* ===== 联系人/私交节点：胶囊（Figma 高 37：白底 #F6F6F6 / 1.5px 描边 / 圆角 26.5） =====
   有头像 = 头像 37×37 全出血盖住胶囊左端 + 名字；无头像 = 名字圆（圆内显示名字前 3 字）+ 名字
   ⚠️ 描边用「外扩 box-shadow」而不是 border：border 的 1.5px 会被浏览器取整成 1px/2px
   （随缩放/DPR 浮动），此前头像用 -1.5px 负边距补偿 → 取整不一致导致头像恒偏上 0.5~1px。
   box-shadow 不占布局：内容盒 = 整个胶囊盒，头像框与胶囊框零补偿、任何缩放下都精确齐平 */
.cu-node {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding-right: 12px;
  background: #F6F6F6;
  box-shadow: 0 0 0 1.5px #A4A4A4; /* 外扩描边（跟随圆角）= Figma 1.5px 边框 */
  border-radius: 26.5px;
  box-sizing: border-box;
  position: relative;              /* 悬停详情卡的定位锚点 */
}
.cu-node.cu-priv { box-shadow: 0 0 0 1.5px #6BAEFA; }
/* 名字圆（无头像占位，对齐 Figma「名字圆」形态）：几何与头像完全一致（37×37 全出血），
   底色灰 #A4A4A4 / 私交蓝，圆内居中显示名字前 2 字（模板 slice 截整字，不会裁出半个字；
   白字 12/600 与节点名字同规格）。
   ⚠️ 双类选择器提高优先级：display:flex 必须压过 .cu-ct-avatar 的 display:block，
   否则文字会顶到圆的左上角（实测踩过） */
.cu-ct-avatar.cu-ct-ph {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #A4A4A4;
  color: #FFFFFF;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
  white-space: nowrap; /* 3 字名（36px）略宽于圆内容宽（34px）：禁止换行，居中后两端压圆边 ≤1px */
}
.cu-priv .cu-ct-avatar.cu-ct-ph { background: #6BAEFA; }
.cu-ct-avatar {
  flex: none;
  width: 37px;              /* Figma：头像 37×37 全出血，与胶囊同高 → 上下沿天然齐平 */
  height: 37px;
  align-self: flex-start;   /* 顶到胶囊盒顶端（描边已外扩为 box-shadow，内容盒 = 胶囊盒） */
  margin: 0;
  border-radius: 50%;
  object-fit: cover;
  border: none;
  /* 外圈描边与胶囊描边同规格（1.5px 同色）：头像圆与胶囊左端圆头同心同径，
     两个外扩描边完全重合 → 无缝融合，消除头像圆与胶囊框之间的细缝 */
  box-shadow: 0 0 0 1.5px #A4A4A4;
  display: block;
}
.cu-priv .cu-ct-avatar { box-shadow: 0 0 0 1.5px #6BAEFA; }
/* 名字标签：宽度贴合名字（Figma 胶囊 hug），上限 4 字符宽（3 字 + 全角省略号 = 48，
   另留 4px 冗余防临界裁切），超出打点 "..." */
.cu-ct-name {
  flex: none;
  max-width: 52px;         /* 4 字符宽上限（用户定稿：古丽娜扎尔 → 古丽娜...，4 字内全显） */
  font-size: 12px;
  font-weight: 600;
  color: #3A3A3A;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;  /* 超出 4 字符宽显示省略号 */
}

/* ===== 虚拟根：tree 布局建树用的公共根，不渲染任何内容 ===== */
.cu-root { width: 100%; height: 100%; }

/* ===== 悬停详情卡（仅客户联系人）：固定显示在人物节点右下侧，随视图缩放等比缩放 =====
   渲染在节点插槽内（同私交图详情面板架构）：absolute 锚定节点容器 → 位置固定跟随节点，
   画布缩放时随节点 transform 一起等比缩放。
   尺寸定稿：Figma 135 基础 × 1.36（用户要求 1.7 倍后再缩到 80%）——名字 16/600、行 14、标签 14/600 */
.cu-tooltip {
  position: absolute;
  top: calc(100% + 8px);       /* 节点下方 8px */
  left: calc(100% - 30px);     /* 左缘对齐节点右端往回 30px → 卡片出现在节点右下侧 */
  transform-origin: top left;
  z-index: 90;
  width: 184px;                /* 230 × 0.8 = 184 */
  padding: 14px 16px;          /* 17 20 × 0.8 ≈ 14 16 */
  display: flex;
  flex-direction: column;
  /* 间距不用 gap：精确控制各段（名字行→分割线 8 / 分割线→行 11 / 行间 6 / 行→标签 11） */
  background: #FFFFFF;
  border: 1px solid #DFDFDF;
  border-radius: 11px;         /* 14 × 0.8 ≈ 11 */
  box-shadow: 0 0 6px rgba(0, 0, 0, 0.1);
  pointer-events: none;        /* 卡片不挡鼠标：悬停移动/离开检测不受干扰 */
  text-align: left;
}
/* 悬停节点的节点容器抬层：保证详情卡浮在相邻节点/连线之上（:has 需 Chromium 105+） */
.customer-view .relation-graph .rel-node:has(.cu-tooltip) { z-index: 99; }
.cu-tt-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
/* 名字弹性占位（Figma #75:85 头行 space-between）：名字长时收缩打点，
   保证五瓣花不被挤出卡片右内边距（此前固定 80px 宽 + 花 78px 超出内容宽 150px → 花顶边） */
.cu-tt-name { flex: 1 1 auto; min-width: 0; font-size: 16px; font-weight: 600; color: #3A3A3A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } /* 20 × 0.8 = 16 */
.cu-tt-flowers { flex: none; display: flex; gap: 3px; } /* Figma 花间距 2 × 1.36 ≈ 3 */
.cu-flower { width: 14px; height: 14px; color: #DFDFDF; line-height: 0; } /* 10 × 1.36 ≈ 14 */
.cu-flower.on { color: #6BAEFA; }   /* 实心花 = 亲密度点亮（蓝，对齐 Figma 悬停卡） */
.cu-flower svg { width: 100%; height: 100%; display: block; }
.cu-tt-divider { height: 1px; background: #DFDFDF; margin: 8px 0 11px; } /* 10/14 × 0.8 ≈ 8/11 */
.cu-tt-row { display: flex; align-items: center; justify-content: space-between; gap: 11px; font-size: 14px; line-height: 19px; } /* 17/24 × 0.8 ≈ 14/19 */
.cu-tt-row + .cu-tt-row { margin-top: 6px; }  /* 7 × 0.8 ≈ 6：职务/爱好行间距 */
.cu-tt-row .k { color: #A4A4A4; flex: none; }
.cu-tt-row .v { color: #3A3A3A; font-weight: 400; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } /* Figma：值 Regular */
/* 爱好为多选（顿号分隔）时：值列换行展示，标签列顶对齐（飞书多维表多选字段，用户定稿） */
.cu-tt-row.wrap { align-items: flex-start; }
.cu-tt-row .v.wrap { flex: 1; min-width: 0; white-space: normal; word-break: break-all; line-height: 1.4; }
.cu-tt-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 14px; } /* Figma 卡片 gap 10 × 1.36 ≈ 14：行→标签 */
.cu-tt-tag {
  display: inline-flex;
  align-items: center;
  height: 23px;           /* 29 × 0.8 ≈ 23 */
  padding: 2px 8px;       /* 2 10 × 0.8 */
  border-radius: 11.5px;
  color: #FFFFFF;
  font-size: 14px;        /* 17 × 0.8 ≈ 14 */
  font-weight: 600;
  white-space: nowrap;
}

/* ===== 空状态（Figma 95:67 深色版，四视图统一：插画 + 提示文字） ===== */
.empty-state {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px; /* Figma：插画底 357 → 文字顶 369 */
}
.empty-state img { width: 75px; height: 99px; object-fit: cover; }
.empty-state p {
  font-size: 16px;
  font-weight: 600;
  line-height: 22px;
  color: #ffffff;
  text-align: center;
}

/* ===== 浮动工具栏深色可见性 & 小尺寸仪表盘卡片自适应 ===== */
/* relation-graph 2.2.11 实际工具栏类名为 .rel-toolbar，深色画布下提高缩放百分比文字对比度 */
.graph-view .rel-toolbar .c-current-zoom {
  color: #e2e8f0 !important;
  font-weight: 600;
}
.customer-view .rel-toolbar .c-current-zoom {
  color: #334155 !important;
}
.graph-header .title,
.graph-header .legend,
.vtab {
  white-space: nowrap;
}
.view-tabs {
  flex-shrink: 0;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}
.view-tabs::-webkit-scrollbar { display: none; }

@media (max-width: 600px) {
  .graph-header {
    gap: 8px;
    padding: 5px 10px;
  }
  .graph-header .legend { display: none; }
  .graph-header .title { font-size: 13px; }
  .vtab { padding: 3px 9px; font-size: 11px; }
  .filter-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    padding: 4px 10px;
    gap: 6px;
    scrollbar-width: none;
  }
  .filter-bar::-webkit-scrollbar { display: none; }
  .fbtn { flex: none; padding: 2px 9px; font-size: 11px; }
}

@media (max-height: 420px) {
  .graph-view .rel-toolbar {
    top: 6px !important;
    bottom: auto !important;
    right: 6px !important;
    transform: none !important;
    padding: 2px !important;
  }
  .graph-view .rel-toolbar .c-mb-button {
    height: 26px !important;
    font-size: 14px !important;
  }
  .graph-view .rel-toolbar .c-current-zoom {
    height: 16px !important;
    line-height: 16px !important;
  }
}
</style>
