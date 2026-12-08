<template>
  <div class="fs" :class="{ open: open, disabled: disabled }" ref="rootRef">
    <!-- 控件外观（模拟 Select）：只显示字段名，类型角标仅出现在下拉列表里 -->
    <div class="fs-control" @click.stop="toggle">
      <span class="fs-text" :class="{ ph: !shownName }">{{ shownName || effectivePlaceholder }}</span>
      <span class="fs-arrow">▾</span>
    </div>

    <!-- 下拉面板：顶部搜索框（官方 checklist 要求字段选择提供搜索能力） -->
    <div v-if="open" class="fs-menu" @click.stop>
      <input
        class="fs-search"
        v-model="kw"
        type="text"
        :placeholder="t('config.searchPlaceholder')"
        @keydown.stop="onKeydown"
      />
      <div class="fs-list">
        <div v-if="allowEmpty" class="fs-opt" :class="{ sel: !modelValue }" @mousedown.prevent.stop="pick('')">
          {{ effectivePlaceholder }}
        </div>
        <div
          v-for="o in filtered"
          :key="o.id"
          class="fs-opt"
          :class="{ sel: o.id === modelValue }"
          @mousedown.prevent.stop="pick(o.id)"
        >
          <span class="fs-name">{{ o.name }}</span>
          <span v-if="o.typeLabel" class="fs-type">{{ o.typeLabel }}</span>
        </div>
        <div v-if="!filtered.length && !(allowEmpty && !kw)" class="fs-empty">{{ t('config.noMatch') }}</div>
      </div>
    </div>
  </div>
</template>

<script>
/**
 * FieldSelect —— 可搜索的下拉选择组件（纯实现，无第三方依赖）
 * 用途：配置面板的数据表选择器 / 字段选择器（官方 UI 规范要求 Select 提供搜索能力）
 * 选项结构：{ id, name, typeLabel? }（typeLabel 为类型角标，如「文本」「单选」）
 */
import { t } from './i18n.js'

// 模块级「当前展开实例」注册表：打开任一下拉时确定性关闭其他已展开的下拉（互斥）
let currentOpen = null

export default {
  name: 'FieldSelect',
  props: {
    modelValue: { type: String, default: '' },
    options: { type: Array, default: () => [] },
    placeholder: { type: String, default: '' },
    // 选中项显示名：由父组件直接给出（不依赖 options 是否加载成功——
    // 字段清单接口失败时 options 为空，若依赖 options 查找会错误显示成「未配置」）
    displayName: { type: String, default: '' },
    allowEmpty: { type: Boolean, default: true },   // 是否提供「未配置/请选择」空选项
    disabled: { type: Boolean, default: false }
  },
  emits: ['update:modelValue'],
  data() {
    return { open: false, kw: '' }
  },
  computed: {
    effectivePlaceholder() {
      return this.placeholder || t('config.selectPlaceholder')
    },
    current() {
      return this.options.find(o => o.id === this.modelValue) || null
    },
    /** 控件上显示的文本：options 命中优先，其次父组件给的名称，最后空（显示占位） */
    shownName() {
      if (!this.modelValue) return ''
      if (this.current) return this.current.name
      return this.displayName || ''
    },
    filtered() {
      const k = this.kw.trim().toLowerCase()
      if (!k) return this.options
      return this.options.filter(o => (o.name || '').toLowerCase().includes(k))
    }
  },
  mounted() {
    // 点击组件外部（空白处）关闭下拉
    document.addEventListener('mousedown', this.onDocDown, true)
  },
  unmounted() {
    document.removeEventListener('mousedown', this.onDocDown, true)
    if (currentOpen === this) currentOpen = null
  },
  methods: {
    t,
    toggle() {
      if (this.disabled) return
      if (this.open) { this.open = false; if (currentOpen === this) currentOpen = null; return }
      // 关键交互：打开新的下拉前，先关掉别的下拉（不依赖事件冒泡时序，确定性互斥）
      if (currentOpen && currentOpen !== this) currentOpen.open = false
      this.open = true
      currentOpen = this
      this.kw = ''
    },
    pick(id) {
      this.$emit('update:modelValue', id || '')
      this.open = false
      if (currentOpen === this) currentOpen = null
    },
    onDocDown(e) {
      // 点任意下拉（含本组件的菜单内部）都不关闭；点真正的空白处才关。
      // 用 closest('.fs') 兜底：菜单若被 teleport/重排到根节点外，也不会误判为"外部点击"
      if (!this.open) return
      const t = e.target
      const inside = (this.$el && this.$el.contains(t)) || (t && t.closest && t.closest('.fs'))
      if (inside) return
      this.open = false
      if (currentOpen === this) currentOpen = null
    },
    onKeydown(e) {
      if (e.key === 'Escape') { this.open = false; if (currentOpen === this) currentOpen = null }
    }
  }
}
</script>

<style scoped>
.fs { position: relative; width: 100%; font-size: 13px; }
.fs.disabled { opacity: .55; pointer-events: none; }
.fs-control {
  height: 32px;
  border: 1px solid #d9dce1;
  border-radius: 6px;
  background: #fff;
  padding: 0 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  box-sizing: border-box;
  color: #1f2329;
}
.fs-control:hover { border-color: #b8c0cc; }
.fs.open .fs-control { border-color: #3370ff; }
.fs-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fs-text.ph { color: #a8abb2; }
.fs-arrow { color: #8f959e; font-size: 12px; flex: none; margin-left: 6px; }

.fs-menu {
  position: absolute;
  top: 36px;
  left: 0;
  width: 100%;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  box-shadow: 0 6px 20px rgba(31, 35, 41, 0.14);
  z-index: 30;
  overflow: hidden;
}
.fs-search {
  width: 100%;
  height: 30px;
  border: none;
  border-bottom: 1px solid #f0f1f3;
  outline: none;
  padding: 0 10px;
  font-size: 12px;
  box-sizing: border-box;
  color: #1f2329;
}
.fs-search::placeholder { color: #a8abb2; }
.fs-list { max-height: 180px; overflow-y: auto; padding: 4px 0; }
.fs-opt {
  padding: 6px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  color: #1f2329;
}
.fs-opt:hover { background: #f2f3f5; }
.fs-opt.sel { color: #3370ff; background: #f0f5ff; }
.fs-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fs-type {
  flex: none;
  font-size: 11px;
  color: #8f959e;
  background: #f2f3f5;
  border-radius: 4px;
  padding: 0 4px;
  line-height: 16px;
}
.fs-empty { padding: 10px; text-align: center; color: #a8abb2; font-size: 12px; }
</style>
