/**
 * i18n.js —— 轻量级响应式多语言引擎（中 / 英 / 日，零外部依赖）
 *
 * 语言自动识别优先级：
 * 1. 开发模式 URL 参数 ?lang=zh|en|ja（方便本地快速切换测试三语）
 * 2. 飞书宿主 bitable.bridge.getLanguage()（自动跟随飞书客户端语言）
 * 3. 浏览器 navigator.language 兜底
 *
 * 映射规则（对齐 @lark-base-open/js-sdk Language 枚举）：
 * - zh / zh-CN / zh-TW / zh-HK → 'zh'
 * - ja / ja-JP                 → 'ja'
 * - en 及其他语言               → 'en'
 */
import { ref } from 'vue'

export function normalizeLang(raw) {
  const s = String(raw || '').trim().toLowerCase()
  if (s.startsWith('zh')) return 'zh'
  if (s.startsWith('ja')) return 'ja'
  if (s) return 'en'
  return 'zh'
}

function detectInitialLang() {
  if (import.meta.env && import.meta.env.DEV && typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search).get('lang')
    if (q) return normalizeLang(q)
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return normalizeLang(navigator.language)
  }
  return 'zh'
}

export const currentLang = ref(detectInitialLang())

/** 读取当前语言并同步 document lang/title */
export function setLang(raw) {
  const code = normalizeLang(raw)
  currentLang.value = code
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code === 'zh' ? 'zh-CN' : code
    document.title = t('app.title')
  }
  return code
}

/** 启动时向飞书宿主查询客户端语言（开发模式带 ?lang= 时尊重 URL 参数） */
export async function initLang(bitable) {
  if (import.meta.env && import.meta.env.DEV && typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search).get('lang')
    if (q) return setLang(q)
  }
  try {
    if (bitable && bitable.bridge && bitable.bridge.getLanguage) {
      const lang = await Promise.race([
        bitable.bridge.getLanguage(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
      ])
      if (lang) return setLang(lang)
    }
  } catch (_) {}
  return setLang(currentLang.value)
}

const MESSAGES = {
  zh: {
    app: {
      title: '人脉图谱',
      me: '我',
      unnamed: '(未命名)',
      unnamedCompany: '(未命名公司)',
      unknown: '(未知)',
      ungrouped: '未分组',
      contactEdge: '人脉',
      knowEdge: '认识',
      loading: '正在加载图谱…',
      retry: '重试',
      emptyData: '请添加可展示的数据',
      closeDetail: '关闭详情',
      sep: '、'
    },
    views: {
      social: '私交关系',
      ledger: '人情账本',
      loan: '借贷关系',
      customer: '客户关系',
      socialLegend: '线越粗 = 亲密度越高',
      filterAll: '全部'
    },
    social: {
      visitCountPrefix: '来往 ',
      visitCountSuffix: ' 次',
      warnSub: '超过 90 天没来往',
      staleSub: '超过 180 天没有来往',
      noRecordSub: '暂无来往记录',
      defaultEventType: '来往',
      participantsLabel: '参与人：',
      emptyEvents: '没有来往记录'
    },
    ledger: {
      receivedLabel: '收到的人情账：',
      sentLabel: '送出的人情账：',
      groupReceived: 'Ta送我',
      groupSent: '我送Ta',
      otherReason: '其他',
      emptyEvents: '没有往来记录',
      fallbackIcon: '情'
    },
    loan: {
      noLoan: '无借贷往来',
      settled: '已结清',
      iOwePrefix: '我欠 Ta ',
      theyOwePrefix: 'Ta 欠我 ',
      iLent: '我借 Ta',
      theyLent: 'Ta 借我',
      principal: '本金',
      interest: '利息',
      date: '日期'
    },
    customer: {
      title: '职务',
      hobby: '爱好'
    },
    errors: {
      noBitableEnv: '无法连接到飞书多维表格环境或读取数据表超时，请确认在飞书多维表格仪表盘中打开本插件',
      missingTableConfig: '尚未配置「{names}」数据表，请在右侧选择后预览',
      missingTableView: '尚未配置「{names}」数据表，请点击卡片右上角「配置」选择数据表',
      missingSingleTable: '未配置「{name}」数据表',
      cannotReadBase: '无法读取多维表格数据（{detail}）',
      openInFeishu: '请在飞书多维表格的仪表盘中打开本插件',
      renderFailed: '图谱渲染失败：{detail}',
      switchRenderFailed: '视图渲染失败：{detail}',
      unknownErr: '未知错误',
      ledgerReadFailed: '人情账本读取失败',
      loanReadFailed: '借贷表读取失败',
      customerReadFailed: '客户关系表读取失败',
      nameFieldUnset: '尚未配置「姓名」字段，节点将显示为未命名。请打开右侧配置选择姓名字段。',
      nameFieldMissing: '配置的姓名字段「{name}」在当前数据表里不存在（可能已删除/改名）。请重新配置姓名字段。',
      nameFieldEmpty: '配置的姓名字段「{name}」在 {count} 条记录里都是空值，节点将显示为未命名。请换一个有数据的字段。'
    },
    config: {
      panelTitle: '配置数据表',
      readOnlyTip: '当前为只读访问，无法修改配置，仅可预览已生效的图表。',
      closeTip: '关闭提示',
      fieldSectionTitle: '【{name}】字段配置',
      tableFieldsEmptyWarn: '未能读取到该表的字段列表，下拉暂时为空。请点下方「重新加载字段」；若仍为空，请在飞书中确认该表可访问。',
      reloading: '加载中…',
      reloadFields: '重新加载字段',
      viewFieldInfo: '查看字段说明',
      viewTableInfo: '查看数据表说明',
      fieldInfoTitle: '{label} 字段说明',
      tableInfoTitle: '{label} · 数据表说明',
      unsetPlaceholder: '未配置',
      selectPlaceholder: '请选择',
      hintMissing: '字段已不存在，需重新选择',
      hintUnset: '未配置，需配置后才能保存',
      hintStrong: '类型不符合要求，需修正后才能保存',
      hintWeak: '类型与常规用法不同，可正常保存和显示',
      selectTablesTitle: '选择数据表',
      unmatchedWarn: '{names}未自动识别，请展开后在下方手动选择。',
      confirm: '确定',
      errUnset: '以下字段未配置，无法保存：{list}',
      errDup: '以下配置重复指向同一个字段，请分别选择不同字段：{list}',
      errStrong: '以下字段类型不符合要求，请修正后保存：{list}',
      summaryCreate: '首次配置：已自动识别 {matched}/{total} 张数据表，请确认表与字段映射。',
      summaryMissing: '已读取上次配置；缺失 {tables} 张表、{fields} 个字段（已标红），请检查。',
      summaryOk: '已读取上次配置，全部表与字段均正常。',
      saveFailed: '配置保存失败{detail}',
      saveFailedRetry: '，请重试',
      saveWarnFailed: '配置未能保存，请稍后重试{detail}',
      saveSyncDelay: '配置同步延迟，请再点一次「确定」完成保存',
      saveWarnSyncDelay: '检测到配置尚未同步生效，请再点击一次「确定」或刷新仪表盘后重试。',
      saveOk: '配置已保存并校验通过（{nameLabel} → {nm}，{relLabel} → {rl}）',
      reloadFailed: '字段清单重新加载失败：{detail}',
      searchPlaceholder: '输入关键词搜索',
      noMatch: '无匹配项'
    },
    fieldTypes: {
      1: '文本', 2: '数字', 3: '单选', 4: '多选', 5: '日期', 7: '复选',
      11: '成员', 13: '电话', 15: '链接', 17: '附件', 18: '单向关联',
      19: '查找引用', 20: '公式', 21: '双向关联', 22: '地理位置',
      23: '群组', 25: '对象',
      99001: '条码', 99002: '进度', 99003: '货币', 99004: '评分', 99005: '邮箱',
      1001: '创建时间', 1002: '修改时间', 1003: '创建人', 1004: '修改人', 1005: '自动编号',
      other: '其他'
    },
    tables: {
      private: { label: '我的私交', info: '插件的主表：一行记录 = 一个人脉节点，关系网以这张表为中心展开。请选择一个普通数据表。缺失时插件无法出图。\n如需配套成品多维表模板或进阶交流，可查看帮助文档或联系开发者：蜂小格' },
      events: { label: '来往记录', info: '记录你与人脉之间的每次来往事件（吃饭、聚会、电话等）。用于私交详情面板的事件列表和「联系频率」状态灯。缺失时详情面板无事件区、节点无状态灯。' }
    },
    fields: {
      private: {
        name: { label: '姓名', info: '【文本】\n一行文字，作为人脉节点的显示名。必填，缺失时私交视图无法出图。' },
        relation: { label: '关系', info: '【单选】\n你与该人脉的关系分类（如家人/朋友/同事），决定「我」到该人脉连线的文字与顶部筛选分组。缺失时连线无文字、该人脉不参与筛选。' },
        intimacy: { label: '亲密度', info: '【评分】\n你与该人脉的亲密程度（1-5 星），控制连线粗细——越亲密线越粗。缺失时全部按默认线宽。' },
        coKnow: { label: '共同认识', info: '【单向/双向关联】（关联到本表）\n记录该人脉还认识表里的哪些人，用于绘制人脉之间的「认识」连线。缺失时人脉之间没有连线，只保留以你为中心的星型结构。' },
        avatar: { label: '头像', info: '【附件】\n上传该人脉的照片，显示为节点的圆形头像。缺失时自动用姓名首字占位符代替，不影响出图。' },
        tag: { label: '人物标签', info: '【多选】\n该人脉的标签（如「健身」「投资」），显示在节点详情卡片的标签区。缺失时不显示标签区。' }
      },
      events: {
        person: { label: '参与人', info: '【单向/双向关联】（指向「我的私交」）\n标识这条事件属于哪位人脉，是事件与图谱关联的依据。必填，缺失时来往记录不参与出图。' },
        content: { label: '事件内容', info: '【文本】\n事件的描述（如「一起吃火锅」），在详情面板的事件列表中原文显示。必填。' },
        time: { label: '事件时间', info: '【日期】\n用于计算详情面板的联系频率状态灯（90 天/180 天）和事件排序。缺失时无状态灯、事件排到最后。' },
        type: { label: '事件类型', info: '【单选】\n详情面板事件前的胶囊文字（见面/聚会/电话等），文字原样显示、配色随机生成，不依赖选项值。缺失时不显示胶囊。' }
      }
    }
  },

  en: {
    app: {
      title: 'Relationship Graph',
      me: 'Me',
      unnamed: '(Unnamed)',
      unnamedCompany: '(Unnamed Co.)',
      unknown: '(Unknown)',
      ungrouped: 'Ungrouped',
      contactEdge: 'Contact',
      knowEdge: 'Knows',
      loading: 'Loading graph…',
      retry: 'Retry',
      emptyData: 'Please add data to display',
      closeDetail: 'Close',
      sep: ', '
    },
    views: {
      social: 'Contacts',
      ledger: 'Gift Ledger',
      loan: 'Loans',
      customer: 'Clients',
      socialLegend: 'Thicker line = Higher closeness',
      filterAll: 'All'
    },
    social: {
      visitCountPrefix: '',
      visitCountSuffix: ' interactions',
      warnSub: 'Over 90 days since last contact',
      staleSub: 'Over 180 days since last contact',
      noRecordSub: 'No interaction records',
      defaultEventType: 'Event',
      participantsLabel: 'With: ',
      emptyEvents: 'No interaction records'
    },
    ledger: {
      receivedLabel: 'Received: ',
      sentLabel: 'Given: ',
      groupReceived: 'Received',
      groupSent: 'Given',
      otherReason: 'Other',
      emptyEvents: 'No gift records',
      fallbackIcon: '🎁'
    },
    loan: {
      noLoan: 'No loan records',
      settled: 'Settled',
      iOwePrefix: 'I owe ',
      theyOwePrefix: 'Owes me ',
      iLent: 'I lent',
      theyLent: 'Lent to me',
      principal: 'Principal',
      interest: 'Interest',
      date: 'Date'
    },
    customer: {
      title: 'Title',
      hobby: 'Hobbies'
    },
    errors: {
      noBitableEnv: 'Unable to connect to Lark Base or timed out. Please open this plugin inside a Lark Base Dashboard.',
      missingTableConfig: 'Table "{names}" is not configured yet. Please select it in the right panel.',
      missingTableView: 'Table "{names}" is not configured yet. Click "Configure" at the top-right of the card.',
      missingSingleTable: 'Table "{name}" is not configured',
      cannotReadBase: 'Failed to read Base data ({detail})',
      openInFeishu: 'Please open this plugin in a Lark Base Dashboard',
      renderFailed: 'Failed to render graph: {detail}',
      switchRenderFailed: 'Failed to render view: {detail}',
      unknownErr: 'Unknown error',
      ledgerReadFailed: 'Failed to load gift ledger table',
      loanReadFailed: 'Failed to load loan table',
      customerReadFailed: 'Failed to load client tables',
      nameFieldUnset: '"Name" field is not configured; nodes will show as unnamed. Please select it on the right.',
      nameFieldMissing: 'Configured Name field "{name}" does not exist in this table (deleted or renamed). Please re-select.',
      nameFieldEmpty: 'Configured Name field "{name}" is empty across all {count} records. Please choose a populated field.'
    },
    config: {
      panelTitle: 'Configure Tables',
      readOnlyTip: 'Read-only access. You can preview the chart, but cannot modify settings.',
      closeTip: 'Dismiss',
      fieldSectionTitle: '[{name}] Field Mapping',
      tableFieldsEmptyWarn: 'Failed to load fields for this table. Click "Reload Fields" below or check table permissions.',
      reloading: 'Loading…',
      reloadFields: 'Reload Fields',
      viewFieldInfo: 'Field help',
      viewTableInfo: 'Table help',
      fieldInfoTitle: '{label} · Info',
      tableInfoTitle: '{label} · Table Info',
      unsetPlaceholder: 'Unset',
      selectPlaceholder: 'Select',
      hintMissing: 'Field no longer exists. Please re-select.',
      hintUnset: 'Required before saving',
      hintStrong: 'Field type mismatch. Please fix before saving.',
      hintWeak: 'Unusual field type, still works and can be saved.',
      selectTablesTitle: 'Select Tables',
      unmatchedWarn: '{names} not auto-detected. Expand below to select manually.',
      confirm: 'Confirm',
      errUnset: 'Unset fields cannot be saved: {list}',
      errDup: 'Duplicate field mappings detected. Choose distinct fields: {list}',
      errStrong: 'Invalid field types. Please fix before saving: {list}',
      summaryCreate: 'Initial setup: auto-detected {matched}/{total} tables. Please verify mappings.',
      summaryMissing: 'Loaded saved settings; {tables} table(s) and {fields} field(s) missing (highlighted).',
      summaryOk: 'Loaded saved settings. All tables and fields are valid.',
      saveFailed: 'Failed to save settings{detail}',
      saveFailedRetry: ', please retry',
      saveWarnFailed: 'Could not save settings. Please try again{detail}',
      saveSyncDelay: 'Sync delayed. Please click "Confirm" again to save.',
      saveWarnSyncDelay: 'Settings have not synced yet. Click "Confirm" again or refresh the dashboard.',
      saveOk: 'Settings saved and verified ({nameLabel} → {nm}, {relLabel} → {rl})',
      reloadFailed: 'Failed to reload fields: {detail}',
      searchPlaceholder: 'Search fields…',
      noMatch: 'No matches'
    },
    fieldTypes: {
      1: 'Text', 2: 'Number', 3: 'Single Select', 4: 'Multi Select', 5: 'Date', 7: 'Checkbox',
      11: 'Person', 13: 'Phone', 15: 'URL', 17: 'Attachment', 18: 'Single Link',
      19: 'Lookup', 20: 'Formula', 21: 'Duplex Link', 22: 'Location',
      23: 'Group', 25: 'Object',
      99001: 'Barcode', 99002: 'Progress', 99003: 'Currency', 99004: 'Rating', 99005: 'Email',
      1001: 'Created Time', 1002: 'Modified Time', 1003: 'Created By', 1004: 'Modified By', 1005: 'Auto Number',
      other: 'Other'
    },
    tables: {
      private: { label: 'My Contacts', info: 'Main table: each row represents a contact node in your relationship graph. Required.' },
      events: { label: 'Interactions', info: 'Logs interactions (meals, calls, meetups) for the contact detail panel and 90/180-day status indicator.' }
    },
    fields: {
      private: {
        name: { label: 'Name', info: '[Text]\nDisplay name for each contact node. Required.' },
        relation: { label: 'Relationship', info: '[Single Select]\nCategory (e.g. Family, Friend, Client) shown on edges from "Me" and in the top filter bar.' },
        intimacy: { label: 'Closeness', info: '[Rating]\n1–5 rating controlling edge thickness.' },
        coKnow: { label: 'Mutual Contacts', info: '[Single/Duplex Link] (self-linked)\nDraws "Knows" edges between contacts who know each other.' },
        avatar: { label: 'Avatar', info: '[Attachment]\nProfile photo for contact nodes. Falls back to initials when empty.' },
        tag: { label: 'Tags', info: '[Multi Select]\nTags displayed on contact cards.' }
      },
      events: {
        person: { label: 'Participants', info: '[Single/Duplex Link] (to My Contacts)\nLinks each interaction event to contacts. Required.' },
        content: { label: 'Event Content', info: '[Text]\nDescription of the interaction shown in the detail panel. Required.' },
        time: { label: 'Event Date', info: '[Date]\nUsed to compute 90/180-day status indicators and sort events.' },
        type: { label: 'Event Type', info: '[Single Select]\nCategory badge shown beside each event.' }
      }
    }
  },

  ja: {
    app: {
      title: '人脈マップ',
      me: '自分',
      unnamed: '(名称未設定)',
      unnamedCompany: '(会社名未設定)',
      unknown: '(不明)',
      ungrouped: '未分類',
      contactEdge: '知人',
      knowEdge: '面識',
      loading: 'マップを読み込み中…',
      retry: '再試行',
      emptyData: '表示できるデータを追加してください',
      closeDetail: '閉じる',
      sep: '・'
    },
    views: {
      social: '個人人脈',
      ledger: '贈答台帳',
      loan: '貸借関係',
      customer: '顧客関係',
      socialLegend: '線が太いほど親密度が高い',
      filterAll: 'すべて'
    },
    social: {
      visitCountPrefix: '交流 ',
      visitCountSuffix: ' 回',
      warnSub: '90日以上交流なし',
      staleSub: '180日以上交流なし',
      noRecordSub: '交流記録なし',
      defaultEventType: '交流',
      participantsLabel: '参加者：',
      emptyEvents: '交流記録はありません'
    },
    ledger: {
      receivedLabel: '受取合計：',
      sentLabel: '贈呈合計：',
      groupReceived: '受取',
      groupSent: '贈呈',
      otherReason: 'その他',
      emptyEvents: '贈答記録はありません',
      fallbackIcon: '🎁'
    },
    loan: {
      noLoan: '貸借記録なし',
      settled: '精算済み',
      iOwePrefix: '借入残 ',
      theyOwePrefix: '貸付残 ',
      iLent: '貸付',
      theyLent: '借入',
      principal: '元金',
      interest: '利息',
      date: '日付'
    },
    customer: {
      title: '役職',
      hobby: '趣味'
    },
    errors: {
      noBitableEnv: 'Lark Base に接続できないかタイムアウトしました。Lark Base のダッシュボード内で開いてください。',
      missingTableConfig: 'テーブル「{names}」が未設定です。右側のパネルから選択してください。',
      missingTableView: 'テーブル「{names}」が未設定です。カード右上の「設定」から選択してください。',
      missingSingleTable: 'テーブル「{name}」が未設定です',
      cannotReadBase: 'Base データを読み込めません（{detail}）',
      openInFeishu: 'Lark Base のダッシュボード内で開いてください',
      renderFailed: 'グラフ描画に失敗しました：{detail}',
      switchRenderFailed: 'ビュー描画に失敗しました：{detail}',
      unknownErr: '不明なエラー',
      ledgerReadFailed: '贈答台帳テーブルの読み込みに失敗しました',
      loanReadFailed: '貸借テーブルの読み込みに失敗しました',
      customerReadFailed: '顧客テーブルの読み込みに失敗しました',
      nameFieldUnset: '「氏名」フィールドが未設定のため名称未設定と表示されます。右側で選択してください。',
      nameFieldMissing: '設定された氏名フィールド「{name}」が見つかりません（削除または名称変更）。再設定してください。',
      nameFieldEmpty: '設定された氏名フィールド「{name}」は全 {count} 件が空です。値のあるフィールドを選択してください。'
    },
    config: {
      panelTitle: 'データテーブル設定',
      readOnlyTip: '閲覧専用のため設定を変更できません。適用済みグラフのみ閲覧可能です。',
      closeTip: '閉じる',
      fieldSectionTitle: '【{name}】フィールド設定',
      tableFieldsEmptyWarn: 'このテーブルのフィールド一覧を取得できませんでした。下の「フィールド再読込」を押してください。',
      reloading: '読込中…',
      reloadFields: 'フィールド再読込',
      viewFieldInfo: 'フィールド説明',
      viewTableInfo: 'テーブル説明',
      fieldInfoTitle: '{label} フィールド説明',
      tableInfoTitle: '{label} · テーブル説明',
      unsetPlaceholder: '未設定',
      selectPlaceholder: '選択してください',
      hintMissing: 'フィールドが存在しません。再選択してください',
      hintUnset: '保存前に設定が必要です',
      hintStrong: 'フィールド型が一致しません。修正してください',
      hintWeak: '通常の型と異なりますが、保存・表示できます',
      selectTablesTitle: 'データテーブル選択',
      unmatchedWarn: '{names}を自動認識できませんでした。展開して手動で選択してください。',
      confirm: '確定',
      errUnset: '未設定のフィールドがあるため保存できません：{list}',
      errDup: '同一フィールドが重複割り当てされています：{list}',
      errStrong: 'フィールド型が要件を満たしていません：{list}',
      summaryCreate: '初回設定：{matched}/{total} 個のテーブルを自動認識しました。設定を確認してください。',
      summaryMissing: '前回設定を読込済：テーブル {tables} 件、フィールド {fields} 件が不足しています。',
      summaryOk: '前回設定を読み込みました。すべてのテーブルとフィールドは正常です。',
      saveFailed: '設定の保存に失敗しました{detail}',
      saveFailedRetry: '。再試行してください',
      saveWarnFailed: '設定を保存できませんでした。時間をおいて再試行してください{detail}',
      saveSyncDelay: '同期が遅延しています。もう一度「確定」を押してください。',
      saveWarnSyncDelay: '設定の反映が遅延しています。再度「確定」を押すかダッシュボードを更新してください。',
      saveOk: '設定を保存・検証しました（{nameLabel} → {nm}、{relLabel} → {rl}）',
      reloadFailed: 'フィールド再読込に失敗しました：{detail}',
      searchPlaceholder: 'キーワードで検索',
      noMatch: '該当なし'
    },
    fieldTypes: {
      1: 'テキスト', 2: '数値', 3: '単一選択', 4: '複数選択', 5: '日付', 7: 'チェック',
      11: 'メンバー', 13: '電話', 15: 'URL', 17: '添付', 18: '単方向リンク',
      19: 'ルックアップ', 20: '数式', 21: '双方向リンク', 22: '場所',
      23: 'グループ', 25: 'オブジェクト',
      99001: 'バーコード', 99002: '進捗', 99003: '通貨', 99004: '評価', 99005: 'メール',
      1001: '作成日時', 1002: '更新日時', 1003: '作成者', 1004: '更新者', 1005: '自動採番',
      other: 'その他'
    },
    tables: {
      private: { label: '個人人脈', info: 'メインテーブル：1レコード＝1名の人物ノードとして人脈マップの基準になります。必須。' },
      events: { label: '交流記録', info: '食事・電話・面会などの交流履歴。詳細パネルおよび90/180日ステータス灯に使用します。' }
    },
    fields: {
      private: {
        name: { label: '氏名', info: '【テキスト】\n人物ノードの表示名。必須。' },
        relation: { label: '関係', info: '【単一選択】\n家族・友人・取引先などの分類。リンク文字と上部フィルタに使用します。' },
        intimacy: { label: '親密度', info: '【評価】\n1〜5の評価値。線の太さに反映されます。' },
        coKnow: { label: '共通の知人', info: '【リンク】（本テーブル参照）\n人物同士の「面識」リンクを描画します。' },
        avatar: { label: 'アイコン', info: '【添付】\n人物写真。未設定時は頭文字アイコンを表示します。' },
        tag: { label: 'タグ', info: '【複数選択】\nカードに表示する人物タグ。' }
      },
      events: {
        person: { label: '参加者', info: '【リンク】（個人人脈参照）\nイベントに紐づく人物。必須。' },
        content: { label: '内容', info: '【テキスト】\n交流内容の説明。必須。' },
        time: { label: '日時', info: '【日付】\n90/180日ステータス灯の計算と並び替えに使用します。' },
        type: { label: '種別', info: '【単一選択】\n各イベントに表示するバッジ文字列。' }
      }
    }
  }
}

function getPath(obj, path) {
  let cur = obj
  for (const k of String(path).split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = cur[k]
  }
  return cur
}

/** 响应式翻译函数（在 Vue 模板/computed 中读取 currentLang.value 自动建立依赖） */
export function t(key, params) {
  const lang = currentLang.value
  let val = getPath(MESSAGES[lang], key)
  if (val === undefined) val = getPath(MESSAGES.zh, key)
  if (typeof val !== 'string') return String(key)
  if (!params) return val
  return val.replace(/\{(\w+)\}/g, (_, k) => (params[k] !== undefined ? String(params[k]) : ''))
}
