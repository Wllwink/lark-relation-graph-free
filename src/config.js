/**
 * config.js —— 配置模型与解析核心（纯逻辑，不依赖 SDK / Vue，便于单测）
 *
 * 职责：
 * 1. 定义 6 张数据表 + 各视图字段的逻辑字段清单（默认字段名、可接受类型、约束级别、说明）
 * 2. 首次自动识别：按表名/字段名候选预填（官方 checklist「初始化时遍历表结构自动填入」）
 * 3. 三级回退解析：保存的 ID → 保存的名称 → 默认名称候选（复制模板后 ID 失效自动自愈）
 * 4. 字段类型约束校验：强约束阻断保存 / 弱约束警告可保存
 * 5. 配置的序列化（customConfig）与 dataConditions 组装
 *
 * 数据结构约定：
 * - tableMetas:  [{ id, name, isSync }]                     （base.getTableMetaList()）
 * - fieldList:   [{ id, name, type }]                        （normalizeField 归一化后）
 * - fieldListsByTableId: { [tableId]: fieldList }
 * - draft/resolved 的 tables: { [tableKey]: { id, name } | null }
 * - draft/resolved 的 fields: { [tableKey]: { [logicalKey]: { id, name } | null } }
 */

import { t } from './i18n.js'

// ===== 字段类型（与 @lark-base-open/js-sdk FieldType 枚举对齐）=====
export const FIELD_TYPE = {
  NotSupport: 0, Text: 1, Number: 2, SingleSelect: 3, MultiSelect: 4,
  DateTime: 5, Checkbox: 7, User: 11, Phone: 13, Url: 15, Attachment: 17,
  SingleLink: 18, Lookup: 19, Formula: 20, DuplexLink: 21, Location: 22,
  GroupChat: 23, Object: 25,
  CreatedTime: 1001, ModifiedTime: 1002, CreatedUser: 1003, ModifiedUser: 1004,
  AutoNumber: 1005, Barcode: 99001, Progress: 99002, Currency: 99003,
  Rating: 99004, Email: 99005
}

// 字段类型 → 中文名（配置面板 Select 选项的类型标记、ⓘ 说明第一行用）
export const FIELD_TYPE_LABEL = {
  1: '文本', 2: '数字', 3: '单选', 4: '多选', 5: '日期', 7: '复选',
  11: '成员', 13: '电话', 15: '链接', 17: '附件', 18: '单向关联',
  19: '查找引用', 20: '公式', 21: '双向关联', 22: '地理位置',
  23: '群组', 25: '对象',
  99001: '条码', 99002: '进度', 99003: '货币', 99004: '评分', 99005: '邮箱',
  1001: '创建时间', 1002: '修改时间', 1003: '创建人', 1004: '修改人', 1005: '自动编号'
}

// 字符串形式字段类型兜底映射（部分点位 SDK 返回字符串而非枚举数字）
const FIELD_TYPE_STRING_MAP = {
  text: 1, number: 2, singleselect: 3, multiselect: 4, datetime: 5, checkbox: 7,
  user: 11, phone: 13, url: 15, attachment: 17, singlelink: 18, lookup: 19,
  formula: 20, duplexlink: 21, location: 22, groupchat: 23, object: 25,
  createdtime: 1001, modifiedtime: 1002, createduser: 1003, modifieduser: 1004,
  autonumber: 1005, barcode: 99001, progress: 99002, currency: 99003, rating: 99004, email: 99005
}

function normalizeFieldTypeValue(raw) {
  if (raw == null || raw === '') return undefined
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return undefined
    const num = Number(trimmed)
    if (Number.isFinite(num)) return num
    const mapped = FIELD_TYPE_STRING_MAP[trimmed.toLowerCase().replace(/[_\-\s]/g, '')]
    return mapped !== undefined ? mapped : undefined
  }
  return undefined
}

// 字段类型 → 多语言短标签（Select 里紧贴字段名的角标）
export function fieldTypeLabel(type) {
  const key = 'fieldTypes.' + type
  const val = t(key)
  return val !== key ? val : t('fieldTypes.other')
}

// 数据表 / 字段 多语言展示名与说明（响应式跟随 currentLang）
export function tableLabel(key) {
  return t('tables.' + key + '.label')
}
export function tableInfo(key) {
  return t('tables.' + key + '.info')
}
export function fieldLabel(tableKey, lk) {
  return t('fields.' + tableKey + '.' + lk + '.label')
}
export function fieldInfo(tableKey, lk) {
  return t('fields.' + tableKey + '.' + lk + '.info')
}

// ===== 6 张数据表定义 =====
// hints：精确匹配候选（自动识别/回退用）；contains/excludes：表名包含/排除规则
// tableInfo：配置面板数据表选择器 ⓘ 图标的说明文案（需求文档 §6 原文）
export const TABLE_DEFS = {
  private: { key: 'private', label: '我的私交', required: true,  hints: ['我的私交', '私交', 'My Contacts', 'Contacts', '個人人脈'], contains: [], excludes: [], tableInfo: '插件的主表：一行记录 = 一个人脉节点，关系网以这张表为中心展开。请选择一个普通数据表。缺失时插件无法出图。' },
  events:  { key: 'events',  label: '来往记录', required: false, hints: ['来往记录', 'Interactions', '交流記録'],                   contains: [], excludes: [], tableInfo: '记录你与人脉之间的每次来往事件（吃饭、聚会、电话等）。用于私交详情面板的事件列表和「联系频率」状态灯。缺失时详情面板无事件区、节点无状态灯。' }
}
export const TABLE_KEYS = Object.keys(TABLE_DEFS)

// 旧版硬编码 tableId（三级回退的最后兜底：存量用户不炸，保留一个版本周期）
export const LEGACY_TABLE_IDS = {
  private: 'tblT065aymPOsh07',
  events:  'tblDYCuSiH7shAX1'
}

// ===== 字段定义 =====
// logicalKey 与 graph.js 字段常量 key 一一对应（构图层直接按同名 key 取值）
// types: 强匹配类型（FieldType 数值，唯一"正确"类型）；weakTypes: 弱匹配类型（可选可存，行内中性提示）
// 强/弱集合之外的类型不出现在下拉里（降低试错成本）
// required: 必填字段（未配置时阻断保存 + 红色提示）
// info: 配置面板 ⓘ 图标弹层文案
export const FIELD_DEFS = {
  private: {
    name:     { label: '姓名',     defaults: ['姓名/花名', '姓名'], types: [1],      weakTypes: [3, 20], required: true,  info: '【文本】\n一行文字，作为人脉节点的显示名。必填，缺失时私交视图无法出图。' },
    relation: { label: '关系',     defaults: ['关系'],             types: [3],      weakTypes: [1, 20], required: false, info: '【单选】\n你与该人脉的关系分类（如家人/朋友/同事），决定「我」到该人脉连线的文字与顶部筛选分组。缺失时连线无文字、该人脉不参与筛选。' },
    intimacy: { label: '亲密度',   defaults: ['亲密度'],           types: [99004],  weakTypes: [2, 20], required: false, info: '【评分】\n你与该人脉的亲密程度（1-5 星），控制连线粗细——越亲密线越粗。缺失时全部按默认线宽。' },
    coKnow:   { label: '共同认识', defaults: ['共同认识'],         types: [18, 21], weakTypes: [],      required: false, info: '【单向/双向关联】（关联到本表）\n记录该人脉还认识表里的哪些人，用于绘制人脉之间的「认识」连线。缺失时人脉之间没有连线，只保留以你为中心的星型结构。' },
    avatar:   { label: '头像',     defaults: ['头像/照片', '头像'], types: [17],    weakTypes: [],      required: false, info: '【附件】\n上传该人脉的照片，显示为节点的圆形头像。缺失时自动用姓名首字占位符代替，不影响出图。' },
    tag:      { label: '人物标签', defaults: ['人物标签'],         types: [4],      weakTypes: [1],     required: false, info: '【多选】\n该人脉的标签（如「健身」「投资」），显示在节点详情卡片的标签区。缺失时不显示标签区。' }
  },
  events: {
    person:  { label: '参与人',   defaults: ['参与人'],   types: [18, 21], weakTypes: [],  required: true,  info: '【单向/双向关联】（指向「我的私交」）\n标识这条事件属于哪位人脉，是事件与图谱关联的依据。必填，缺失时来往记录不参与出图。' },
    content: { label: '事件内容', defaults: ['事件内容'], types: [1],      weakTypes: [],  required: true,  info: '【文本】\n事件的描述（如「一起吃火锅」），在详情面板的事件列表中原文显示。必填。' },
    time:    { label: '事件时间', defaults: ['事件时间'], types: [5],      weakTypes: [],  required: false, info: '【日期】\n用于计算详情面板的联系频率状态灯（90 天/180 天）和事件排序。缺失时无状态灯、事件排到最后。' },
    type:    { label: '事件类型', defaults: ['事件类型'], types: [3],      weakTypes: [1], required: false, info: '【单选】\n详情面板事件前的胶囊文字（见面/聚会/电话等），文字原样显示、配色随机生成，不依赖选项值。缺失时不显示胶囊。' }
  }
}

// ===== 工具：字段元数据归一化（兼容 getCategories / getFieldList / getFieldMetaList 的返回形状）=====
export function normalizeField(f) {
  if (!f || typeof f !== 'object') return null
  const id = f.fieldId || f.id
  const name = f.fieldName || f.name
  const rawType = f.fieldType !== undefined ? f.fieldType : f.type
  const type = normalizeFieldTypeValue(rawType)
  if (!id || !name) return null
  return { id, name, type }
}
export function normalizeFieldList(list) {
  return (list || []).map(normalizeField).filter(Boolean)
}

/** 深拷贝（配置数据为纯 JSON：无循环引用/函数/undefined，用 JSON 克隆最稳妥，兼容无 structuredClone 的旧 WebView） */
export function deepClone(obj) {
  if (obj == null) return obj
  return JSON.parse(JSON.stringify(obj))
}

/** 建立 fieldId → field、fieldName → field 的双索引 */
function indexFields(fieldList) {
  const byId = {}
  const byName = {}
  for (const f of fieldList) {
    if (f.id) byId[f.id] = f
    if (f.name) byName[f.name] = f
  }
  return { byId, byName }
}

// ===== 表匹配 =====
/** 按表定义自动匹配一张表（精确 hints → 包含 contains（排除 excludes）） */
export function matchTable(def, tableMetas) {
  const list = tableMetas || []
  // 1. 精确匹配 hints
  for (const h of def.hints) {
    const hit = list.find(m => m && m.name && m.name === h)
    if (hit) return { id: hit.id, name: hit.name }
  }
  // 2. 包含匹配（含所有 contains，且不含任何 excludes）
  if (def.contains && def.contains.length) {
    const hit = list.find(m => {
      const nm = (m && m.name) || ''
      if (!nm) return false
      const okContains = def.contains.every(c => nm.includes(c))
      const okExcludes = (def.excludes || []).every(x => !nm.includes(x))
      return okContains && okExcludes
    })
    if (hit) return { id: hit.id, name: hit.name }
  }
  return null
}

// ===== 字段匹配 =====
/** 按字段定义匹配一个字段（默认名候选按顺序取第一个命中；优先类型合法的字段，防同名异类型误配） */
export function matchField(def, fieldList) {
  const list = fieldList || []
  for (const d of def.defaults) {
    const validHit = list.find(f => f && f.name === d && isTypeListed(def, f.type))
    if (validHit) return { id: validHit.id, name: validHit.name }
  }
  const { byName } = indexFields(list)
  for (const d of def.defaults) {
    if (byName[d]) return { id: byName[d].id, name: byName[d].name }
  }
  return null
}

/** 字段类型约束：返回 'ok'（强匹配） | 'weak'（弱匹配，警告可保存） | 'strong'（完全不匹配，阻断保存） */
export function checkFieldType(def, type) {
  if (!def) return 'ok'
  const t = normalizeFieldTypeValue(type)
  if (t === undefined) return 'ok' // 类型未知不在此阻断（缺失字段单独标红）
  if ((def.types || []).includes(t)) return 'ok'
  if ((def.weakTypes || []).includes(t)) return 'weak'
  return 'strong'
}

/**
 * 下拉展示判断（需求：只展示「强匹配」与「弱匹配」，完全不匹配的不展示，降低试错成本）：
 * 强匹配 = 类型在 def.types；弱匹配 = 类型在 def.weakTypes；其余不展示
 */
export function isTypeListed(def, type) {
  if (!def) return true
  const t = normalizeFieldTypeValue(type)
  if (t === undefined) return true
  if ((def.types || []).includes(t)) return true
  return (def.weakTypes || []).includes(t)
}

// ===== 首次自动识别（Create 状态）=====
/**
 * 生成完整草稿配置（表 + 字段全部自动识别填入）
 * @param {Array} tableMetas
 * @param {Object} fieldListsByTableId  { [tableId]: normalizedFieldList }
 * @returns { { version, tables, fields } }
 */
export function buildDraftConfig(tableMetas, fieldListsByTableId = {}) {
  const tables = {}
  const fields = {}
  for (const key of TABLE_KEYS) {
    const def = TABLE_DEFS[key]
    // 表名候选匹配失败 → 旧版硬编码 ID 兜底（老用户表名不完全一致时首次识别不至于全部落空，
    // 与 resolveConfig 的第 4 级回退保持对称）
    let t = matchTable(def, tableMetas)
    if (!t && LEGACY_TABLE_IDS[key]) {
      const hit = (tableMetas || []).find(m => m && m.id === LEGACY_TABLE_IDS[key])
      if (hit) t = { id: hit.id, name: hit.name }
    }
    tables[key] = t
    fields[key] = {}
    if (t) {
      const fl = fieldListsByTableId[t.id] || []
      for (const [lk, fd] of Object.entries(FIELD_DEFS[key])) {
        fields[key][lk] = matchField(fd, fl)
      }
    }
  }
  return { version: 1, tables, fields }
}

// ===== 三级回退解析（View / Config 状态读取已存配置后调用）=====
/**
 * 解析已存配置：每张表、每个字段按「ID → 名称 → 默认候选 → 旧硬编码 ID」回退。
 * @param {Object|null} saved   customConfig 里存的结构（或 null）
 * @param {Array} tableMetas
 * @param {Object} fieldListsByTableId
 * @returns { { version, tables:{key:{id,name,missing}}, fields:{key:{logical:{id,name,missing}}}, missingTables:[], missingFields:{key:[logical]} } }
 */
export function resolveConfig(saved, tableMetas, fieldListsByTableId = {}) {
  const list = tableMetas || []
  const byId = {}
  const byName = {}
  for (const m of list) {
    if (m && m.id) byId[m.id] = m
    if (m && m.name) byName[m.name] = m
  }
  const savedTables = (saved && saved.tables) || {}
  const savedFields = (saved && saved.fields) || {}

  const tables = {}
  const fields = {}
  const missingTables = []
  const missingFields = {}

  for (const key of TABLE_KEYS) {
    const def = TABLE_DEFS[key]
    // ⚠️ 区分「用户明确清空」（hasT && st === null）与「配置缺失 / 旧表已删改名」：
    //    只有明确清空（null）才跳过自动回填；旧配置非空但 ID/名称均失效时，继续走默认候选与旧 ID 自愈
    const hasT = Object.prototype.hasOwnProperty.call(savedTables, key)
    const st = hasT ? savedTables[key] : null
    const explicitClearT = hasT && st === null

    // --- 表回退 ---
    let t = null
    // 1. 保存的 ID 在当前表列表存在
    if (st && st.id && byId[st.id]) t = { id: st.id, name: byId[st.id].name }
    // 2. 保存的表名精确命中
    if (!t && st && st.name && byName[st.name]) t = { id: byName[st.name].id, name: st.name }
    // 3+4. 默认候选 / 旧硬编码 ID 兜底：非明确清空时触发自愈（复制模板/改名后可恢复）
    if (!t && !explicitClearT) t = matchTable(def, list)
    if (!t && !explicitClearT && LEGACY_TABLE_IDS[key] && byId[LEGACY_TABLE_IDS[key]]) {
      t = { id: LEGACY_TABLE_IDS[key], name: byId[LEGACY_TABLE_IDS[key]].name }
    }
    if (!t) {
      missingTables.push(key)
      tables[key] = { id: '', name: '', missing: true }
      fields[key] = {}
      continue
    }

    tables[key] = { id: t.id, name: t.name, missing: false }
    const fl = fieldListsByTableId[t.id] || []
    // ⚠️ 字段清单为空 ≠ 字段被删除：可能是接口超时/失败。此时必须信任已存配置，
    //    绝不能把 name 清空（否则整张图变成"未命名"，表现为"配置不生效"）
    const flKnown = fl.length > 0
    const idx = indexFields(fl)
    const sf = savedFields[key] || {}

    // --- 字段回退（同上：null = 用户明确清空，不回填） ---
    const fmap = {}
    const missList = []
    for (const [lk, fd] of Object.entries(FIELD_DEFS[key])) {
      const hasF = Object.prototype.hasOwnProperty.call(sf, lk)
      const sv = hasF ? sf[lk] : null
      const explicitClearF = hasF && sv === null
      if (!flKnown) {
        // 清单未知：按已存配置原样使用（缺失项才记 missing，供提示）
        if (sv && sv.id) {
          fmap[lk] = { id: sv.id, name: sv.name || '', missing: false }
        } else {
          missList.push(lk)
          fmap[lk] = { id: '', name: '', missing: true }
        }
        continue
      }
      let f = null
      // 1. 保存的字段 ID 存在
      if (sv && sv.id && idx.byId[sv.id]) f = { id: sv.id, name: idx.byId[sv.id].name }
      // 2. 保存的字段名精确命中
      if (!f && sv && sv.name && idx.byName[sv.name]) f = { id: idx.byName[sv.name].id, name: sv.name }
      // 3. 默认名称候选命中：非用户明确清空时触发自愈
      if (!f && !explicitClearF) f = matchField(fd, fl)
      if (!f) {
        missList.push(lk)
        fmap[lk] = { id: '', name: '', missing: true }
      } else {
        fmap[lk] = { id: f.id, name: f.name, missing: false }
      }
    }
    fields[key] = fmap
    if (missList.length) missingFields[key] = missList
  }

  return { version: (saved && saved.version) || 1, tables, fields, missingTables, missingFields }
}

// ===== 序列化（保存用）=====
/** 解析结果 → 可保存的 customConfig（只存 id + name，不存记录数据/图片） */
export function toCustomConfig(resolvedOrDraft) {
  const tables = {}
  const fields = {}
  for (const key of TABLE_KEYS) {
    const t = resolvedOrDraft.tables[key]
    tables[key] = t && t.id ? { id: t.id, name: t.name } : null
    fields[key] = {}
    const fmap = resolvedOrDraft.fields[key] || {}
    for (const [lk, f] of Object.entries(fmap)) {
      fields[key][lk] = f && f.id ? { id: f.id, name: f.name } : null
    }
  }
  return { version: (resolvedOrDraft.version) || 1, tables, fields }
}

/** 组装 saveConfig 入参：主表 tableId 写入 dataConditions（官方硬性要求），其余进 customConfig */
export function toIConfig(resolvedOrDraft) {
  const custom = toCustomConfig(resolvedOrDraft)
  const main = custom.tables.private
  const dataConditions = main && main.id ? [{ tableId: main.id }] : []
  return { dataConditions, customConfig: custom }
}

// ===== 运行时便捷访问 =====
/** resolved 字段 → 纯字段名对象（key 与 graph.js 四组常量对齐，直接传给 build 函数） */
export function plainFieldNames(resolved, tableKey) {
  const out = {}
  const fmap = resolved.fields[tableKey] || {}
  for (const [lk, f] of Object.entries(fmap)) {
    out[lk] = f && f.name ? f.name : ''
  }
  return out
}
