<template>
  <div class="cfg-panel">
    <!-- 头部 -->
    <div class="cfg-header">
      <div class="cfg-title">{{ t('config.panelTitle') }}</div>
    </div>

    <!-- 只读提示 -->
    <div v-if="readOnly" class="cfg-readonly">
      {{ t('config.readOnlyTip') }}
    </div>

    <!-- 自动识别摘要（支持手动关闭） -->
    <div v-if="summary && summaryVisible" class="cfg-summary">
      <span class="cfg-summary-text">{{ summary }}</span>
      <span class="cfg-summary-close" :title="t('config.closeTip')" @click="summaryVisible = false">×</span>
    </div>

    <!-- 面板主体（滚动区） -->
    <div class="cfg-body">
      <!-- 一、字段映射配置（每张已识别的表一个分组；数据表选择收进下方「选择数据表」） -->
      <template v-for="key in tableKeys" :key="'f-' + key">
        <div class="cfg-section field-section" v-if="tableId(key)">
          <div class="cfg-section-title cfg-fold" @click="toggleFold(key)">
            <span class="fold-arrow" :class="{ open: !folded[key] }">▾</span>
            {{ t('config.fieldSectionTitle', { name: tableName(key) }) }}
          </div>

          <template v-if="!folded[key]">
            <!-- 字段清单没读到（接口失败/为空）时明确告知 + 提供重载入口 -->
            <div v-if="tableFieldsEmpty(key)" class="cfg-adv-warn">
              {{ t('config.tableFieldsEmptyWarn') }}
              <button class="cfg-reload-inline" :disabled="reloading" @click="$emit('reload-fields')">
                {{ reloading ? t('config.reloading') : t('config.reloadFields') }}
              </button>
            </div>
            <div
              v-for="(fd, lk) in fieldDefs[key]"
              :key="lk"
              class="cfg-row field-row"
              :class="{ 'field-missing': isMissing(key, lk), 'field-strong': isStrongViolation(key, lk) }"
            >
              <div class="cfg-label field-label">
                <span class="req" v-if="fd.required">*</span>
                {{ fieldLabel(key, lk) }}
                <span class="info-icon" @click.stop="toggleInfo(key, lk)" :title="t('config.viewFieldInfo')">ⓘ</span>
                <!-- ⓘ 说明弹层：贴在图标侧边弹出（绝对定位） -->
                <div v-if="infoKey === key + '|' + lk" class="cfg-info-box" @click.stop>
                  <div class="cfg-info-head">
                    <span>{{ t('config.fieldInfoTitle', { label: fieldLabel(key, lk) }) }}</span>
                    <span class="cfg-info-close" @click="infoKey = ''">×</span>
                  </div>
                  <div class="cfg-info-body">{{ fieldInfo(key, lk) }}</div>
                </div>
              </div>

              <FieldSelect
                :options="fieldOptions(key, lk)"
                :model-value="fieldId(key, lk)"
                :display-name="fieldName(key, lk)"
                :disabled="readOnly"
                :placeholder="t('config.unsetPlaceholder')"
                @update:model-value="onFieldChange(key, lk, $event)"
              />

              <!-- 缺失 / 类型不匹配 提示 -->
              <div v-if="isMissing(key, lk)" class="field-hint hint-miss">{{ t('config.hintMissing') }}</div>
              <div v-else-if="!fieldId(key, lk)" class="field-hint hint-miss">{{ t('config.hintUnset') }}</div>
              <div v-else-if="isStrongViolation(key, lk)" class="field-hint hint-strong">{{ t('config.hintStrong') }}</div>
              <div v-else-if="isWeakViolation(key, lk)" class="field-hint hint-weak">{{ t('config.hintWeak') }}</div>
            </div>
          </template>
        </div>
      </template>

      <!-- 二、选择数据表（默认收起；自动识别失败时自动展开提醒） -->
      <div class="cfg-section advanced-section">
        <div class="cfg-section-title cfg-fold" @click="advOpen = !advOpen">
          <span class="fold-arrow" :class="{ open: advOpen }">▾</span>
          {{ t('config.selectTablesTitle') }}
          <span v-if="unmatchedTables.length && tableMetas.length" class="adv-badge">{{ unmatchedTables.length }}</span>
        </div>
        <!-- 表清单未拉回时不展示提醒 -->
        <div v-if="unmatchedTables.length && tableMetas.length" class="cfg-adv-warn">
          {{ t('config.unmatchedWarn', { names: unmatchedNames }) }}
        </div>

        <template v-if="advOpen">
          <div v-for="key in tableKeys" :key="'t-' + key" class="cfg-row table-row">
            <div class="cfg-label">
              <span class="req" v-if="tableDefs[key].required">*</span>
              {{ tableLabel(key) }}
              <span class="info-icon" @click.stop="toggleTableInfo(key)" :title="t('config.viewTableInfo')">ⓘ</span>
              <!-- 表级 ⓘ 弹层 -->
              <div v-if="tInfoKey === key" class="cfg-info-box" @click.stop>
                <div class="cfg-info-head">
                  <span>{{ t('config.tableInfoTitle', { label: tableLabel(key) }) }}</span>
                  <span class="cfg-info-close" @click="tInfoKey = ''">×</span>
                </div>
                <div class="cfg-info-body">{{ tableInfo(key) }}</div>
              </div>
            </div>
            <FieldSelect
              :options="tableOptions"
              :model-value="tableId(key)"
              :display-name="tableName(key)"
              :disabled="readOnly"
              :placeholder="t('config.selectPlaceholder')"
              @update:model-value="onTableChange(key, $event)"
            />
          </div>
        </template>
      </div>
    </div>

    <!-- 报错放在确认区上方并限制最大高度可滚动，避免报错过多撑爆面板底部 -->
    <div v-if="confirmError" class="cfg-confirm-error">{{ confirmError }}</div>
    <!-- 底部操作（官方规范：配置表单底部预留约 70px 确认区） -->
    <div class="cfg-footer">
      <button
        class="cfg-btn cfg-btn-confirm"
        :disabled="!canConfirm"
        @click="onConfirm"
      >{{ t('config.confirm') }}</button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import FieldSelect from './FieldSelect.vue'
import {
  TABLE_KEYS, TABLE_DEFS, FIELD_DEFS,
  tableLabel, tableInfo, fieldLabel, fieldInfo,
  matchField, fieldTypeLabel, isTypeListed, checkFieldType, deepClone
} from './config.js'
import { t, currentLang } from './i18n.js'

const props = defineProps({
  tableMetas: { type: Array, default: () => [] },
  fieldListsByTableId: { type: Object, default: () => ({}) },
  draft: { type: Object, default: null },
  readOnly: { type: Boolean, default: false },
  summary: { type: String, default: '' },
  reloading: { type: Boolean, default: false }
})
const emit = defineEmits(['update:draft', 'confirm', 'reload-fields'])

const tableKeys = TABLE_KEYS
const tableDefs = TABLE_DEFS
const fieldDefs = FIELD_DEFS

// ⚠️ 这些 ref 必须声明在下方 watch 之前：watch 带 immediate:true 会在 setup 阶段同步执行，
//    回调里引用 advOpen，若声明在后会触发暂时性死区 ReferenceError（实测导致面板挂载失败）
const advOpen = ref(false)      // 「选择数据表」折叠状态
const folded = ref({})          // 每张表字段区的折叠状态
const infoKey = ref('')         // 'tableKey|logicalKey' 字段ⓘ弹层
const tInfoKey = ref('')        // tableKey 表ⓘ弹层
const confirmError = ref('')
const summaryVisible = ref(true) // 顶部自动识别摘要显隐（支持手动关闭）

// 摘要内容变化时重新显示（如确认保存后的「配置已保存」）
watch(() => props.summary, (nv) => { if (nv) summaryVisible.value = true })

// 本地可编辑草稿（deep copy props.draft，避免直接改父组件对象）
const form = ref(null)
watch(
  () => props.draft,
  (nv) => {
    form.value = deepClone(nv || emptyDraft())
    // 自动识别失败/缺失时自动展开「选择数据表」提醒用户修正；
    // ⚠️ 表清单未拉回（tableMetas 为空）时不展开，避免打开面板瞬间误判"全部未识别"
    if (nv && props.tableMetas.length) {
      const metaIds = new Set(props.tableMetas.map(m => m && m.id).filter(Boolean))
      const miss = TABLE_KEYS.filter(k => {
        const tid = nv.tables && nv.tables[k] && nv.tables[k].id
        return !tid || !metaIds.has(tid)
      })
      if (miss.length) advOpen.value = true
    }
  },
  { immediate: true, deep: true }
)

function emptyDraft() {
  const tables = {}; const fields = {}
  for (const k of TABLE_KEYS) { tables[k] = null; fields[k] = {} }
  return { version: 1, tables, fields }
}

function cloneAndEmit() {
  emit('update:draft', deepClone(form.value))
}

const tableId = (key) => (form.value && form.value.tables[key] ? form.value.tables[key].id : '')
const fieldId = (key, lk) => {
  const f = form.value && form.value.fields[key] ? form.value.fields[key][lk] : null
  return f && f.id ? f.id : ''
}
/** 选中字段的显示名（不依赖字段清单是否加载成功） */
const fieldName = (key, lk) => {
  const f = form.value && form.value.fields[key] ? form.value.fields[key][lk] : null
  return f && f.name ? f.name : ''
}
/** 某张表的字段清单是否为空（接口失败/未返回） */
const tableFieldsEmpty = (key) => {
  const tid = tableId(key)
  if (!tid) return false
  const list = props.fieldListsByTableId[tid]
  return !list || !list.length
}

function toggleFold(key) { folded.value[key] = !folded.value[key] }
function toggleInfo(key, lk) {
  const k = key + '|' + lk
  infoKey.value = infoKey.value === k ? '' : k
  tInfoKey.value = ''
}
function toggleTableInfo(key) {
  tInfoKey.value = tInfoKey.value === key ? '' : key
  infoKey.value = ''
}

// 点击面板其他区域关闭弹层
function onDocClick() { infoKey.value = ''; tInfoKey.value = '' }
onMounted(() => document.addEventListener('click', onDocClick))
onUnmounted(() => document.removeEventListener('click', onDocClick))

// 数据表选项（可搜索下拉用）
const tableOptions = computed(() =>
  (props.tableMetas || []).map(m => ({ id: m.id, name: m.name, typeLabel: '' }))
)

// 判断某张已选表是否仍存在于当前多维表格（被删除的表视为缺失，避免误报字段拉取失败）
function tableExists(key) {
  const tid = tableId(key)
  if (!tid) return false
  if (!props.tableMetas.length) return true
  return props.tableMetas.some(m => m && m.id === tid)
}

// 未自动识别或已失效的表（高级设置角标 + 提醒）
const unmatchedTables = computed(() => TABLE_KEYS.filter(k => !tableId(k) || !tableExists(k)))
const unmatchedNames = computed(() =>
  unmatchedTables.value.map(k => (currentLang.value === 'en' ? '"' + tableLabel(k) + '"' : '「' + tableLabel(k) + '」')).join(t('app.sep'))
)

// 可选字段列表（按行过滤）：强匹配（类型在主集合）+ 弱匹配（弱兼容别名集）展示，
// 完全不匹配的类型不展示（isTypeListed 把关）；行内提示与保存时强约束校验兜底
function fieldOptions(key, lk) {
  const tid = tableId(key)
  const list = (props.fieldListsByTableId[tid] || [])
  const fd = fieldDefs[key][lk]
  const filtered = list.filter(f => isTypeListed(fd, f.type))
  // 当前已选字段即使不在展示集合里（历史遗留选择）也要能显示出来
  const cur = fieldId(key, lk)
  if (cur && !filtered.some(f => f.id === cur)) {
    const f = list.find(x => x.id === cur)
    if (f) filtered.unshift(f)
  }
  return filtered.map(f => ({ id: f.id, name: f.name, typeLabel: fieldTypeLabel(f.type) }))
}

// 字段配置标题里的表名：跟随当前实际选择的数据表（选了「abc」表就显示【abc】字段配置）
const tableName = (key) => {
  const tObj = form.value && form.value.tables[key]
  return (tObj && tObj.name) || tableLabel(key)
}

// —— 校验辅助 ——
function isMissing(key, lk) {
  // 表字段清单拉取失败/为空时，不把已选字段误判成「字段已不存在」
  if (tableFieldsEmpty(key)) return false
  const f = form.value && form.value.fields[key] ? form.value.fields[key][lk] : null
  return !!f && !!f.id && !fieldExists(key, f.id)
}
function fieldExists(key, fid) {
  const tid = tableId(key)
  const list = props.fieldListsByTableId[tid] || []
  return list.some(x => x.id === fid)
}
function fieldTypeOf(key, fid) {
  const tid = tableId(key)
  const list = props.fieldListsByTableId[tid] || []
  const f = list.find(x => x.id === fid)
  return f ? f.type : undefined
}
function isStrongViolation(key, lk) {
  const fid = fieldId(key, lk)
  if (!fid) return false
  const fd = fieldDefs[key][lk]
  return checkFieldType(fd, fieldTypeOf(key, fid)) === 'strong'
}
function isWeakViolation(key, lk) {
  const fid = fieldId(key, lk)
  if (!fid) return false
  const fd = fieldDefs[key][lk]
  return checkFieldType(fd, fieldTypeOf(key, fid)) === 'weak'
}

// 确定可用：非只读 且 主表（我的私交）已选
const canConfirm = computed(() => {
  if (props.readOnly) return false
  return !!tableId('private')
})

// —— 事件 ——
function onTableChange(key, tid) {
  if (!form.value.tables[key]) form.value.tables[key] = {}
  if (!tid) {
    form.value.tables[key] = null
    form.value.fields[key] = {}
  } else {
    const m = props.tableMetas.find(x => x.id === tid)
    form.value.tables[key] = { id: tid, name: m ? m.name : '' }
    // 换表后自动识别该表字段：清单已缓存直接匹配；未缓存时置为空对象 {}（不填 null），
    // 让父组件 onDraftChange 异步拉完字段后自动匹配并回填
    const fl = props.fieldListsByTableId[tid] || []
    if (fl.length) {
      const fmap = {}
      for (const [lk, fd] of Object.entries(fieldDefs[key])) {
        fmap[lk] = matchField(fd, fl)
      }
      form.value.fields[key] = fmap
    } else {
      form.value.fields[key] = {}
    }
  }
  confirmError.value = ''
  cloneAndEmit()
}

function onFieldChange(key, lk, fid) {
  if (!form.value.fields[key]) form.value.fields[key] = {}
  const fl = props.fieldListsByTableId[tableId(key)] || []
  const f = fl.find(x => x.id === fid)
  form.value.fields[key][lk] = f ? { id: f.id, name: f.name } : null
  confirmError.value = ''
  cloneAndEmit()
}

function onConfirm() {
  confirmError.value = ''
  const sep = t('app.sep')
  // 一、未配置阻断：已配置的表里存在任何未配置/已失效字段 → 无法保存（保持 34 个字段全填规则）
  const unset = []
  for (const key of TABLE_KEYS) {
    if (!tableId(key)) continue
    for (const lk of Object.keys(fieldDefs[key])) {
      if (!fieldId(key, lk) || isMissing(key, lk)) {
        unset.push(tableLabel(key) + ' · ' + fieldLabel(key, lk))
      }
    }
  }
  if (unset.length) {
    confirmError.value = t('config.errUnset', { list: unset.join(sep) })
    return
  }
  // 二、重复映射阻断：同一张表里两个逻辑字段指向了同一个物理字段
  const dup = []
  for (const key of TABLE_KEYS) {
    if (!tableId(key)) continue
    const used = {}
    for (const lk of Object.keys(fieldDefs[key])) {
      const fid = fieldId(key, lk)
      if (!fid) continue
      ;(used[fid] = used[fid] || []).push(fieldLabel(key, lk))
    }
    for (const labels of Object.values(used)) {
      if (labels.length > 1) dup.push(tableLabel(key) + ' · ' + labels.join(' / '))
    }
  }
  if (dup.length) {
    confirmError.value = t('config.errDup', { list: dup.join(sep) })
    return
  }
  // 三、强约束阻断：选中了强/弱集合之外的类型 → 无法保存
  const viols = []
  for (const key of TABLE_KEYS) {
    if (!tableId(key)) continue
    for (const lk of Object.keys(fieldDefs[key])) {
      if (isStrongViolation(key, lk)) {
        viols.push(tableLabel(key) + ' · ' + fieldLabel(key, lk))
      }
    }
  }
  if (viols.length) {
    confirmError.value = t('config.errStrong', { list: viols.join(sep) })
    return
  }
  emit('confirm', deepClone(form.value))
}
</script>

<style scoped>
.cfg-panel {
  width: 340px;
  flex: none;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  border-left: 1px solid #e5e6eb;
  font-size: 13px;
  color: #1f2329;
  box-sizing: border-box;
  height: 100%;
}
.cfg-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid #f0f1f3;
}
.cfg-title { font-size: 15px; font-weight: 600; }

.cfg-readonly {
  margin: 12px 16px 0;
  padding: 8px 10px;
  background: #fff7e6;
  border: 1px solid #ffe1a8;
  border-radius: 6px;
  color: #8a5a00;
  font-size: 12px;
}
.cfg-summary {
  margin: 12px 16px 0;
  padding: 8px 10px;
  background: #e8f3ff;
  border: 1px solid #bcdcff;
  border-radius: 6px;
  color: #1f4e8c;
  font-size: 12px;
  line-height: 1.5;
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.cfg-summary-text { flex: 1; }
.cfg-summary-close {
  flex: none;
  cursor: pointer;
  color: #6ea0d8;
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
}
.cfg-summary-close:hover { color: #1f4e8c; }

.cfg-body {
  flex: 1;
  overflow-y: auto;
  padding: 4px 16px 16px;
}
.cfg-section { margin-top: 16px; }
.cfg-section-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 8px;
  color: #1f2329;
}
.cfg-fold { cursor: pointer; user-select: none; }
.fold-arrow {
  display: inline-block;
  transition: transform .15s;
  transform: rotate(-90deg);
  color: #8f959e;
}
.fold-arrow.open { transform: rotate(0); }

/* 高级设置区 */
.advanced-section {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px dashed #e5e6eb;
}
.adv-badge {
  display: inline-block;
  min-width: 16px;
  text-align: center;
  font-size: 11px;
  font-weight: normal;
  color: #fff;
  background: #f53f3f;
  border-radius: 8px;
  padding: 0 4px;
  margin-left: 4px;
}
.cfg-adv-warn {
  margin-bottom: 10px;
  padding: 8px 10px;
  background: #fff7e6;
  border: 1px solid #ffe1a8;
  border-radius: 6px;
  color: #8a5a00;
  font-size: 12px;
  line-height: 1.5;
}
.cfg-reload-inline {
  display: block;
  margin-top: 6px;
  height: 26px;
  padding: 0 10px;
  border: 1px solid #ffd591;
  border-radius: 4px;
  background: #fff;
  color: #8a5a00;
  font-size: 12px;
  cursor: pointer;
}
.cfg-reload-inline:hover:not(:disabled) { background: #fff7e6; }
.cfg-reload-inline:disabled { opacity: .6; cursor: not-allowed; }

.cfg-row { margin-bottom: 10px; }
.cfg-label {
  position: relative;   /* 表级 ⓘ 弹层的定位锚点 */
  font-size: 12px;
  color: #4e5969;
  margin-bottom: 4px;
}
.req { color: #f53f3f; margin-right: 2px; }

.field-row { padding: 8px; border-radius: 6px; }
.field-missing { background: #fff1f0; }
.field-strong { background: #fff1f0; }
.field-label {
  position: relative;   /* 字段 ⓘ 弹层的定位锚点 */
  display: flex;
  align-items: center;
  gap: 2px;
}
.info-icon {
  cursor: pointer;
  color: #8f959e;
  font-size: 12px;
  margin-left: 2px;
}
.info-icon:hover { color: #3370ff; }

/* ⓘ 弹层：贴在图标侧边弹出（面板宽 340，弹层 250px 从标签左缘起不会越界） */
.cfg-info-box {
  position: absolute;
  top: 20px;
  left: 0;
  width: 250px;
  z-index: 40;
  padding: 10px;
  background: #ffffff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  box-shadow: 0 6px 20px rgba(31, 35, 41, 0.16);
}
.cfg-info-head {
  display: flex;
  justify-content: space-between;
  font-weight: 600;
  font-size: 12px;
  margin-bottom: 6px;
}
.cfg-info-close { cursor: pointer; color: #8f959e; }
.cfg-info-body { font-size: 12px; color: #4e5969; line-height: 1.6; white-space: pre-wrap; }

.field-hint { font-size: 11px; margin-top: 3px; }
.hint-miss { color: #f53f3f; }
.hint-strong { color: #f53f3f; }
.hint-weak { color: #8f959e; } /* 弱不匹配：中性灰说明，不造成"出错"观感 */

/* 底部操作区：按钮 34px + 上下内边距 ≈ 70px（官方规范预留确认区） */
.cfg-footer {
  display: flex;
  gap: 10px;
  padding: 17px 16px;
  border-top: 1px solid #f0f1f3;
  min-height: 68px;
  box-sizing: border-box;
}
.cfg-btn {
  flex: 1;
  height: 34px;
  border-radius: 6px;
  border: none;
  font-size: 13px;
  cursor: pointer;
}
.cfg-btn-confirm { background: #3370ff; color: #fff; }
.cfg-btn-confirm:hover:not(:disabled) { background: #2b5fd9; }
.cfg-btn:disabled { opacity: .5; cursor: not-allowed; }
.cfg-confirm-error {
  padding: 8px 16px;
  color: #f53f3f;
  background: #fff2f0;
  border-top: 1px solid #ffccc7;
  font-size: 12px;
  line-height: 1.5;
  max-height: 76px;
  overflow-y: auto;
}
</style>
