# Flatsical 设计规范 v1

> 适用范围：现有 React 18 + 原生 CSS 代码库，不引入 UI 框架、不改 `src/types.ts` 的 `VaultData`、不改 `src/lib/vault.ts` 的 ZIP/JSON 格式。
> 实现方式：**令牌层 + 组件层 + 模块层**，现有类名尽量保留，通过变量与新增类渐进迁移。
> 可交互原型：`prototype/index.html`（同一份应用外壳，含「空状态 / 笔记 / 画布」三种屏幕，`#notes`、`#canvas`、`#empty` 直达）；`prototype/spec.html`（令牌与组件状态板）。

---

## 1. 设计原则

1. **内容优先**：任何常驻控件都必须证明自己比内容更重要；否则收进 hover、右键、`⋯` 菜单或命令面板。
2. **一个强调色**：颜色只表达状态（选中/链接/危险/成功），不做装饰。
3. **两套字重、七个字号**：靠字号 + 颜色 + 留白建立层级，不靠边框和阴影堆叠。
4. **就地操作**：与对象相关的操作出现在对象旁边（画布浮动工具条、行内 `⋯`），而不是固定面板。
5. **状态可见**：保存、导入、失败、撤销都必须有可感知、可恢复的反馈。

---

## 2. 设计令牌

### 2.1 色彩

浅色为默认主题（Notion 式暖中性），深色为等价映射（Obsidian 式低饱和）。**所有组件只允许引用语义令牌**，禁止再写十六进制。

```css
/* src/index.css —— 令牌层（替换现有 :root 第 1–20 行） */
:root {
  /* 表面 */
  --bg: #ffffff;
  --bg-subtle: #fbfbfa;
  --sidebar: #f7f7f5;
  --surface: #ffffff;          /* 卡片、弹层 */
  --surface-2: #f4f4f2;        /* 输入框、次级按钮 */
  --surface-3: #ececea;        /* hover 填充、选中块 */
  /* 描边 */
  --border: #e7e7e3;
  --border-strong: #d8d8d3;
  /* 文本 */
  --text: #2b2b28;
  --text-2: #5f5f5a;
  --text-3: #76766f;
  --text-4: #9a9a94;           /* 仅 placeholder / disabled */
  /* 强调与语义 */
  --accent: #3d63dd;
  --accent-hover: #3355c9;
  --accent-soft: rgba(61, 99, 221, 0.09);
  --on-accent: #ffffff;
  --success: #1f7a5c;
  --success-soft: rgba(31, 122, 92, 0.10);
  --warning: #9a6b12;
  --warning-soft: rgba(154, 107, 18, 0.12);
  --danger: #b93b3b;
  --danger-soft: rgba(185, 59, 59, 0.10);
  --focus-ring: rgba(61, 99, 221, 0.38);
  /* 交互填充 */
  --hover: rgba(15, 15, 15, 0.045);
  --active: rgba(15, 15, 15, 0.075);
  --selection: rgba(61, 99, 221, 0.18);
  /* 画布 */
  --canvas-bg: #fafaf9;
  --canvas-dot: #dededa;
  --edge: #b9b9b3;
  --edge-hover: #8b8b84;
  /* 字体 */
  --font: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB',
    'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif;
  --mono: ui-monospace, 'SFMono-Regular', 'Cascadia Code', 'Consolas', 'Menlo', monospace;
  /* 兼容层：旧类名无需立刻改 */
  --bg-soft: var(--bg-subtle);
  --panel: var(--sidebar);
  --panel-2: var(--surface-2);
  --panel-3: var(--surface-3);
  --border-soft: var(--border);
  --text-dim: var(--text-2);
  --muted: var(--text-3);
  --teal: var(--success);
  --shadow: var(--shadow-lg);
}

/* 深色主题：同一批语义名，只换值 */
html[data-theme='dark'] {
  --bg: #191919;
  --bg-subtle: #1c1c1c;
  --sidebar: #1f1f1f;
  --surface: #202020;
  --surface-2: #262626;
  --surface-3: #2e2e2e;
  --border: #303030;
  --border-strong: #3d3d3d;
  --text: #ededec;
  --text-2: #b5b5b0;
  --text-3: #8f8f8a;
  --text-4: #6e6e69;
  --accent: #8aa4ff;
  --accent-hover: #a1b6ff;
  --accent-soft: rgba(138, 164, 255, 0.14);
  --on-accent: #10131a;
  --success: #5fd0a0;
  --success-soft: rgba(95, 208, 160, 0.12);
  --warning: #e2b04a;
  --warning-soft: rgba(226, 176, 74, 0.14);
  --danger: #ef8080;
  --danger-soft: rgba(239, 128, 128, 0.12);
  --focus-ring: rgba(138, 164, 255, 0.45);
  --hover: rgba(255, 255, 255, 0.055);
  --active: rgba(255, 255, 255, 0.09);
  --selection: rgba(138, 164, 255, 0.22);
  --canvas-bg: #1a1a1a;
  --canvas-dot: #333330;
  --edge: #5a5a55;
  --edge-hover: #8a8a84;
}
```

主题策略：

- `html[data-theme]` 三态：`light` / `dark` / 不设置（跟随 `prefers-color-scheme`）。
- 切换入口放在左下角用户区与顶栏 `⋯` 菜单；选择持久化到 `localStorage` 的 **UI 键**（例如 `flatsical:prefs`），**不写入 `flatsical:v1`**，避免影响数据快照兼容。
- 首屏防闪：在 `index.html` 的 `<head>` 内联 5 行脚本读取偏好并设置 `data-theme`。

### 2.2 字体层级（20 档 → 7 档）

```css
:root {
  --fs-caption: 11px;  --lh-caption: 1.45;  /* 时间戳、计数、快捷键 */
  --fs-meta: 12px;     --lh-meta: 1.5;      /* 面包屑、元信息、树副标题 */
  --fs-ui: 13px;       --lh-ui: 1.5;        /* 按钮、菜单、树行、控件 */
  --fs-body: 15px;     --lh-body: 1.75;     /* 正文、编辑器、预览、节点文本 */
  --fs-h3: 17px;       --lh-h3: 1.4;
  --fs-h2: 20px;       --lh-h2: 1.35;       /* 空状态标题、面板大标题 */
  --fs-title: 28px;    --lh-title: 1.25;    /* 页面标题 */
}
```

| 用途 | 令牌 | 字号/行高 | 字重 | 颜色 |
| --- | --- | --- | --- | --- |
| 页面标题（笔记/画布/导图） | `--fs-title` | 28 / 1.25 | 600 | `--text` |
| 正文 H2 | `--fs-h2` | 20 / 1.35 | 600 | `--text` |
| 正文 H3 | `--fs-h3` | 17 / 1.4 | 600 | `--text` |
| 正文 / 编辑器 | `--fs-body` | 15 / 1.75 | 400 | `--text` |
| 按钮、树行、菜单 | `--fs-ui` | 13 / 1.5 | 400–500 | `--text` / `--text-2` |
| 元信息、面包屑 | `--fs-meta` | 12 / 1.5 | 400 | `--text-3` |
| 时间、计数、`kbd` | `--fs-caption` | 11 / 1.45 | 500 | `--text-3` |

规则：

- **字重只用 400 / 500 / 600**，清除 620、650、680。
- 中文不加 `letter-spacing`；仅英文小节标题（如 `MANAGE`）可用 `0.06em`。
- 正文测量宽度 `--measure: 720px`，编辑器与预览同宽、同字号、同行高。
- 代码块、行内代码才用 `--mono`；**编辑区不再整体等宽**（可提供「等宽编辑」偏好作为可选）。

### 2.3 间距、圆角、阴影、动效

```css
:root {
  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-7: 32px; --space-8: 40px;
  --space-9: 48px; --space-10: 64px;

  --radius-xs: 4px;   /* 标签、kbd、小节按钮 */
  --radius-sm: 6px;   /* 按钮、输入、菜单项 */
  --radius-md: 8px;   /* 卡片、树选中块、节点 */
  --radius-lg: 12px;  /* 弹层、对话框、嵌入卡 */
  --radius-full: 999px;

  --shadow-sm: 0 1px 2px rgba(16, 24, 40, 0.06);
  --shadow-md: 0 4px 12px rgba(16, 24, 40, 0.08), 0 1px 2px rgba(16, 24, 40, 0.04);
  --shadow-lg: 0 16px 40px rgba(16, 24, 40, 0.14), 0 2px 6px rgba(16, 24, 40, 0.06);

  --dur-fast: 120ms;
  --dur-base: 180ms;
  --dur-slow: 240ms;
  --ease: cubic-bezier(0.2, 0, 0, 1);

  /* 尺寸 */
  --rail-w: 52px;
  --sidebar-w: 248px;
  --inspector-w: 280px;
  --topbar-h: 48px;
  --row-h: 30px;
  --control-h: 30px;
  --measure: 720px;

  /* 层级 */
  --z-base: 0; --z-sticky: 10; --z-panel: 20;
  --z-popover: 30; --z-modal: 40; --z-toast: 50;
}
html[data-theme='dark'] {
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.35);
  --shadow-md: 0 4px 12px rgba(0, 0, 0, 0.45);
  --shadow-lg: 0 18px 48px rgba(0, 0, 0, 0.55);
}
```

间距刻度统一为 4 的倍数：现有 `3px/5px/7px/9px/11px/13px` 全部就近吸附到 4/8/12。

### 2.4 画布节点色板

浅色用低饱和纸片色，深色用同色相低明度底；文本始终保证 ≥ 4.5:1。每个色三个令牌（底/边/字），形状共用。

| 颜色 | 浅色底 / 边 / 字 | 深色底 / 边 / 字 |
| --- | --- | --- |
| default | `#ffffff` / `#e2e2dd` / `#2b2b28` | `#222222` / `#3c3c3c` / `#ededec` |
| blue | `#e8f0ff` / `#c3d7f6` / `#1f3a66` | `#17263d` / `#2f5580` / `#cfe0ff` |
| green | `#e6f5ec` / `#bfe3ce` / `#1f5138` | `#12291f` / `#2f6448` / `#c9efd8` |
| yellow | `#fdf3da` / `#ecd6a7` / `#5c4514` | `#2f2815` / `#6b5a2a` / `#f4e3b8` |
| red | `#fbe9e9` / `#f0c6c7` / `#6e2626` | `#2f1a1c` / `#7a3a3e` / `#f6c9cb` |
| purple | `#eeeafb` / `#d5cbf2` / `#43307a` | `#241f33` / `#54487a` / `#ded4fb` |
| gray | `#f1f1ef` / `#dcdcd8` / `#4a4a45` | `#262626` / `#3a3a3a` / `#c9c9c4` |

实现方式（保持 `NodeColor` 类型不变）：

```css
.canvas-node { background: var(--node-bg); border-color: var(--node-border); color: var(--node-text); }
.canvas-node.color-blue { --node-bg: #e8f0ff; --node-border: #c3d7f6; --node-text: #1f3a66; }
html[data-theme='dark'] .canvas-node.color-blue {
  --node-bg: #17263d; --node-border: #2f5580; --node-text: #cfe0ff;
}
```

### 2.5 图标

- 统一使用 **16×16 线性 SVG**（`stroke: currentColor; stroke-width: 1.6; fill: none`），24×24 画布工具图标。
- 禁用字符图标（`◈ ▦ ◇ ▱ ⧉ ⌫ ↶ ↷ ⤢`）。
- 图标按钮必须有 `aria-label` 与 `title`；仅图标按钮的可点击区域 ≥ 28×28，画布内 ≥ 32×32。

---

## 3. 布局与导航

### 3.1 整体骨架

```
┌──────┬──────────────────────┬────────────────────────────────────┬──────────────┐
│ Rail │ Context Sidebar      │ Main                               │ Inspector    │
│ 52   │ 248（可折叠/拖宽）    │ flex                               │ 280（可收起） │
│      │                      │ ┌────────────────────────────────┐ │              │
│ 视图  │ 搜索 ⌘K              │ │ Topbar 48：面包屑 · 保存状态 · ⋯ │ │ 上下文        │
│ 导航  │ 树 / 列表            │ ├────────────────────────────────┤ │ （反链/属性）  │
│      │                      │ │ 视图内容                        │ │              │
│ 设置  │ 底部：保存状态        │ │                                │ │              │
└──────┴──────────────────────┴────────────────────────────────────┴──────────────┘
```

- **Left Rail（新增）**：4 个主视图图标（知识库/画布/导图/图谱）+ 底部主题、帮助、设置。选中态 = 左侧 3px 强调条 + `--accent-soft` 底。
- **Context Sidebar**：每个视图一份内容（笔记树 / 画布列表 / 导图列表 / 图谱筛选），同一套壳：`标题 + 新建 + ⋯`、`搜索`、`列表`、`底部状态`。
- **Topbar 降级为页头**：只放面包屑、保存状态、面板开关、`⋯`（导入/导出/设置）；视图计数从顶栏移除，放到侧栏标题右侧。
- **Inspector 可收起**：默认在 ≥1280px 展开，1024–1279 收起为 40px 图标条，<1024 变为覆盖式抽屉。
- **命令入口**：`⌘K`（全局命令面板），侧栏搜索框右侧显示 `⌘K`。

### 3.2 断点

| 断点 | 行为 |
| --- | --- |
| ≥1440 | 四区完整显示，笔记正文居中 720 |
| 1200–1439 | Inspector 可展开但默认收起；侧栏 240 |
| 1024–1199 | Inspector 覆盖式；侧栏可折叠为 rail-only |
| 768–1023 | 侧栏抽屉 + 遮罩；主区全宽；画布工具条缩为图标 |
| <768 | Rail 变底部标签栏；顶栏只保留面包屑 + `⋯`；笔记默认单栏编辑 |

### 3.3 四个视图的信息架构

**知识库（notes）**

```
Topbar：知识库 / 开始 / 欢迎使用 Flatsical        已保存 ✓   [面板] ⋯
Sidebar：开始(3)  未分类  标签(#入门 3)
Main：面包屑 → 标题 → 元信息（文件夹下拉 · 更新时间 · 字数 · 标签 · 阅读/编辑切换）
      正文（720px）
      背景链接区块（可折叠，带上下文片段）
Inspector：上下文（反链/出链/关联画布，默认只展开反链）
```

- 取消第二条工具栏；「添加到画布 / 插入嵌入 / 插入双链 / 删除」进入标题 `⋯` 菜单与 `/` 命令。
- 阅读/编辑切换放在元信息右端；`分栏` 仅在 ≥1200px 可选。
- 反链从右栏移到正文末尾（Obsidian 式），右栏保留「上下文」供快速跳转。

**画布（canvas）**

```
Topbar：画布 / Flatsical 总览     已保存 ✓   [面板] ⋯
Sidebar：画布列表（节点数/连线数，hover ⋯）
Main：无限画布（点阵网格）
      左上浮动工具条：5 形状 · ⌘Z/⌘⇧Z
      选中浮动工具条：6 色 · 形状 · 关联笔记 · 复制 · 删除
      右键菜单、连线中点 +
      右下：− 100% + ⤢（缩放到选中）
Inspector：节点/连线属性（文本、形状、颜色、关联笔记、位置尺寸折叠）
```

**导图（mindmap）**

```
Main：左上工具条（添加子主题 / 同级 / 折叠 / 布局方向 / 导出）
      右下缩放；底部不再常驻快捷键长句，改为 ? 帮助浮层
Inspector：主题文本、层级信息、子主题列表、样式（分支色）、快捷键
```

**图谱（graph）**

```
Main 顶部筛选条：搜索笔记 · 标签筛选 · 范围（全部/当前笔记 1–2 跳）· 显示孤立笔记
      画布：可缩放/平移，节点可拖拽，点击打开，双击聚焦
右侧：选中笔记摘要 + 反链数 + 打开按钮
```

---

## 4. 核心组件与状态清单

### 4.1 原子组件

| 组件 | 变体 | 状态 | 规格 |
| --- | --- | --- | --- |
| Button | primary / secondary / ghost / danger / icon | default / hover / **active** / **focus-visible** / disabled / loading | 高 30；圆角 6；水平内边距 12；图标间距 6；loading 时左侧 14px 旋转指示 |
| IconButton | sm(28) / md(32) | 同上 + `aria-pressed`（切换类） | 方形 6 圆角；选中用 `--accent-soft` + `--accent` |
| Input / Search | default / error | default / hover / focus / disabled / 有值（清除按钮） | 高 30；圆角 6；`--surface-2` 底；focus 用 `--focus-ring` 2px 外环 |
| Select | inline / full | default / open / disabled | 与 Input 同高；箭头 12px |
| Segmented | 2–4 段 | default / hover / active / focus | 高 28；选中 `--surface` + `--shadow-sm` |
| Tag / Chip | neutral / accent / removable | default / hover / active | 高 22；11px；圆角 full |
| Kbd | — | — | 11px；圆角 4；下边框 2px |
| Tooltip | top / right | closed / open（400ms 延迟） | 12px；`--surface` 底；`--shadow-md` |
| Checkbox / Radio | — | default / checked / focus / disabled | 16px；accent 填充 |
| Divider | horizontal / vertical | — | 1px `--border` |
| Avatar / Logo | — | — | 20 / 24 / 52 |

### 4.2 结构组件

| 组件 | 状态与要点 |
| --- | --- |
| RailItem | default / hover / **active** / focus / tooltip；active 有 3px 左条 |
| SidebarHeader | 标题 + 计数 + 新建 + `⋯`；计数用 11px 灰字 |
| TreeRow（文件夹/笔记） | default / hover（`--hover`）/ active（`--accent-soft` + 500 字重）/ focus / renaming（内联输入）/ drag-over（2px 顶部插入线） |
| TreeRowAction | 默认隐藏，hover/focus/长按出现；`⋯` 菜单含重命名、移动、删除 |
| ListItem（画布/导图） | default / hover / active / focus；两行结构（标题 + 11px 元信息） |
| EmptyState | 图标 28 + 标题 20 + 说明 13 + 主按钮 + 次按钮 + 快捷键提示；三种场景文案见 §6 |
| Panel / Card | 圆角 12；边框 1px；`--shadow-sm`；无渐变 |
| InspectorSection | 标题行可点击折叠（chevron 旋转）；默认展开规则见 §3.3 |
| Accordion | 折叠动效 180ms；`aria-expanded` |
| Dialog | 宽 400；圆角 12；`--shadow-lg`；标题 17 + 说明 13 + 右对齐按钮；**焦点陷阱 + Esc 关闭 + 初始焦点在取消** |
| ContextMenu | 宽 208；圆角 8；项高 28；危险项红色；分组分隔线；键盘 ↑↓/Enter/Esc；视口边缘翻转 |
| Toast | 底部居中；圆角 8；`--shadow-lg`；可带一个操作按钮（撤销）；4s；`role="status"`；最多 1 条 |
| CommandPalette | 宽 560；顶部输入；分组结果；选中行 `--surface-3`；底部键位提示 |
| SlashMenu | 宽 240；挂在光标下方；过滤输入；Enter 插入；Esc 关闭 |
| Tooltip / HoverPreview | 链接悬停 300ms 显示标题 + 摘要 + 反链数 |
| SaveStatus | `保存中…`（spin）/`已保存`（check）/`保存失败`（danger + 操作） |
| CanvasToolbar | 图标组 + 分隔线；高 36；`--surface` + `--shadow-md`；不随画布缩放 |
| SelectionToolbar | 浮在选区上方 8px；多选时简化 |
| ZoomControl | `− 100% + ⤢`；百分比点击弹菜单（50/100/200/适配/缩放到选中） |
| CanvasNode | 形状 5 × 颜色 7 × 状态 6（default / hover / selected / connect-target / editing / dimmed） |
| Edge | default / hover / selected / preview / labelled；命中区 ≥ 16px |
| Anchor | 11px 圆；不随缩放变小（用 `calc(11px / var(--zoom))` 反向补偿）或改用 12px 屏幕像素覆盖层 |
| ResizeHandle | 8px 方块；四角；不随缩放变小 |
| MiniMap | >30 节点出现；右下角 160×100；可点击跳转 |
| GraphNode | default / hover / active / dimmed / selected；直观半径编码度数 |
| GraphFilterBar | 搜索 + 标签多选 + 范围切换 + 孤立开关 |
| BacklinkItem | 标题 + 命中片段（最多 2 行）+ 来源路径 |

### 4.3 交互状态统一规范

| 状态 | 视觉 | 备注 |
| --- | --- | --- |
| hover | 背景 `--hover`（行）/ 边框 `--border-strong`（卡） | 120ms |
| active/pressed | 背景 `--active`；缩放 0.98 仅用于按钮 | 80ms |
| focus-visible | `box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--focus-ring)` | 键盘才显示 |
| selected | `--accent-soft` 底 + `--accent` 前景 + 3px 左条 / 节点 1.5px 边框 | 不使用外发光 |
| disabled | 文字 `--text-4`，背景 `--surface-2`，`cursor: not-allowed`，无 hover | 不用 opacity 全局降透明（会连带文字糊） |
| dragging | `--shadow-md` + 轻微上浮 1px + `cursor: grabbing` | 画布节点 |
| connecting | 目标整卡描边 `--accent` + 4 个锚点常显 | 明确「会连到这」 |
| loading | 图标按钮替换为 14px 旋转圈，保留宽度防跳动 | 导入/导出 |

---

## 5. 关键界面规格

### 5.1 笔记视图

| 元素 | 规格 |
| --- | --- |
| 页面容器 | `max-width: var(--measure); margin: 0 auto; padding: 40px 32px 120px` |
| 面包屑 | 12px `--text-3`；最后一级 `--text-2`；可点击回上级 |
| 标题 | 28/1.25，600，无输入框边框；`::placeholder` 用 `--text-4` |
| 元信息行 | 12px；文件夹下拉（无边框、hover 显示 `--surface-2`）、更新时间、字数、标签；右端阅读/编辑切换 |
| H2/H3 | 20/17；上间距 28/22，下间距 10/8 |
| 段落 | 15/1.75；段间距 12 |
| 引用 | 2px 左边框 `--border-strong`，文字 `--text-2`，无底色 |
| 行内代码 | `--surface-2` 底 + `--border` 边 + 4 圆角，0.88em |
| 双链 | `--accent` + 1px 下划线（透明度 35%）；hover 下划线不透明 |
| 未创建双链 | `--text-3` + 虚线；hover 提示「点击创建」 |
| 画布嵌入卡 | 圆角 8；边框 `--border`；缩略图高 110；底部只保留「打开画布」按钮，源码行移除 |
| 反链区块 | 标题 13/600 + 计数；每条：标题 13 + 片段 12 `--text-3`（2 行截断）；空态一行提示 |
| 编辑器 | 与预览同字号行高；语法标记 `--text-4`（`#`、`**`、`[[`）；无行号 |

### 5.2 画布视图

| 元素 | 规格 |
| --- | --- |
| 背景 | 单一点阵：24px 间距、`--canvas-dot` 1px；缩放到 <60% 时点阵隐藏，避免摩尔纹 |
| 节点 | 圆角 8（rounded 12、ellipse 50%）；内边距 12；文本 15/1.5；`--shadow-sm`；hover 边框 `--border-strong`；selected 1.5px `--accent` |
| 便签 | 圆角 4；浅黄底 + 轻投影；左上角折角装饰可省略 |
| 文本节点 | 无底色无边框；20/1.35 600 |
| 锚点 | 11px 屏幕像素（反向缩放补偿），hover 时 4 个出现；目标节点 drag 时 4 个常显 |
| 连线 | 2px `--edge`；hover `--edge-hover`；selected `--accent` 2px + 箭头同色；曲率半径 12 的正交/贝塞尔路由 |
| 连线标签 | 中点胶囊白底 11px；hover 显示编辑铅笔 |
| 浮动工具条 | 距顶 16、距左 16；高 36；图标 18；组间 8px 分隔 |
| 缩放控件 | 距右下 16；高 32 |
| 手势提示 | 不常驻长句；左下角 `?` 图标按钮 → 快捷键浮层 |

### 5.3 导图 / 图谱

- 导图：节点高度随文本（1–3 行，超出省略）；编辑态不少于 2 行高度；分支色仅用于左侧 3px 色条或连线，不整块染色。
- 图谱：节点半径 6–18 按度数；标签仅在缩放 >80% 或 hover 时显示，避免文字互相覆盖；提供局部图谱与筛选。

---

## 6. 反馈、空状态与容错

### 6.1 保存状态

| 状态 | 文案 | 视觉 |
| --- | --- | --- |
| idle | `已保存` | `--text-3` + ✓ |
| saving | `保存中…` | 12px 旋转圈 |
| saved | `已保存 · 刚刚` | `--text-3`；10s 后回到 idle |
| error | `本地存储不可用，修改未保存` | `--danger` + 「导出备份」按钮，常驻不消失 |

实现要点：`savePersistedState` 返回 `boolean`，`bindPersistence` 通过回调上抛状态；不要吞掉异常。

### 6.2 Toast 与撤销

- 位置：底部居中、距底 24；宽度自适应，最大 480。
- 时长：默认 4s；带「撤销」时 6s；hover 暂停计时。
- 撤销覆盖：删除笔记/文件夹/画布/导图、批量删除节点、导入覆盖（导入前先自动生成 JSON 快照到内存，可撤销）。
- 删除笔记后画布节点的 `noteId` 需要恢复，因此撤销应基于「操作前的 VaultData 快照」，不是仅恢复单条记录。

### 6.3 确认对话框

仅在**不可撤销且影响大**时使用（如清空知识库、覆盖导入）。文案结构：标题（动词 + 对象）、说明（后果 + 是否可恢复）、主按钮（危险色，动词明确）、次按钮（取消，初始焦点）。
普通删除改为「直接删除 + 6s 撤销 Toast」，减少确认疲劳。

### 6.4 空状态

| 场景 | 内容 |
| --- | --- |
| 知识库无笔记 | 标题「写下第一篇笔记」；说明一句（本地保存、支持双链）；主按钮「新建笔记」；次按钮「导入 Markdown」；下方「最近编辑」列表与 `⌘K` 提示 |
| 有笔记未选中 | 「选择一篇笔记，或新建一篇」+ 最近 5 篇列表（不是「开始记录」） |
| 搜索无结果 | 「没有找到 “关键词”」+「清除筛选」+「新建同名笔记」 |
| 画布为空 | 标题 + 三张模板卡（便签墙 / 流程图 / 画布×笔记）+ 一行手势提示 |
| 导图为空 | 模板卡 + 最近导图列表 |
| 图谱为空 | 说明「图谱由 [[双链]] 生成」+ 示例示意 + 「去写第一篇笔记」 |
| 反链为空 | 「还没有其他笔记引用本篇。试试在别的笔记里写 [[本笔记标题]]」 |

### 6.5 加载与错误

- 导入/导出：按钮内联 loading + 文案「正在打包…」；>2s 追加「大知识库可能需要几秒」。
- 导入失败：Toast 变体 danger（4s）+ 详情可展开（错误原因）。
- 数据损坏：`loadPersistedState` 校验失败时，不静默重置，弹出对话框「本地数据无法读取」+「导出原始 localStorage 内容」+「使用示例数据启动」。

---

## 7. 无障碍规范

- 正文对比度 ≥ 4.5:1；大字号/图形 ≥ 3:1；禁用态允许 3:1（但需 `aria-disabled`）。
- 所有交互元素可 Tab 到达，有 `:focus-visible`；弹层焦点陷阱与返回。
- 图标按钮 `aria-label`；切换按钮 `aria-pressed`；折叠 `aria-expanded`；Toast `role="status"`；保存失败 `role="alert"`。
- 画布节点 `role="button" tabindex="0"`，`Enter` 编辑、`Delete` 删除、方向键移动（Shift 加速 10px）；锚点提供菜单「连接到…」作为非拖拽替代。
- 图谱节点可聚焦（`tabindex`），`Enter` 打开。
- 支持 `prefers-reduced-motion: reduce`：关闭位移与缩放动效，仅保留透明度变化。
- 最小点击目标 28×28（桌面）、44×44（触屏）。

**全局键位（建议）**

| 快捷键 | 行为 |
| --- | --- |
| `⌘K` | 命令面板 / 全局搜索 |
| `⌘O` | 快速切换笔记 |
| `⌘\` | 收起/展开侧栏 |
| `⌘⇧\` | 收起/展开检查器 |
| `Alt+1/2/3/4` | 切换知识库/画布/导图/图谱 |
| `⌘S` | 立即保存（并 toast「已保存」） |
| `?` | 快捷键帮助 |
| `Esc` | 关闭浮层 / 取消选择 |
| 画布：`空格+拖拽` | 平移 |
| 画布：`⌘/Ctrl+滚轮` | 缩放（滚轮本身平移） |
| 画布：`⌘A` / `⌘D` / `⌘C` / `⌘V` / `Delete` | 全选/复制/复制/粘贴/删除 |

---

## 8. 迁移映射（不改数据模型）

| 现有文件/类 | 改造方式 |
| --- | --- |
| `src/index.css` `:root`（L1–20） | 替换为 §2 令牌层；旧变量名保留别名 |
| `src/index.css` 所有硬编码色 | 按「表面/文本/描边/语义」替换为令牌；用脚本统计保证 0 残留 |
| `src/App.tsx` | 增加 `AppShell`：`<Rail/><ContextSidebar/><Main/><Inspector/>`；`TopBar` 移入 `Main` 作为页头 |
| `src/components/TopBar.tsx` | 拆分：`AppHeader`（面包屑/保存状态/面板开关/⋯）+ `Brand`（移除「画布 × 知识库」副标）；导入导出进入 `⋯` 菜单 |
| `src/components/Sidebar.tsx` | 拆为 `ContextSidebar`（壳）+ `NoteTree` + `FolderRow` + `NoteRow`；操作改 `⋯` 菜单；展开状态入 store |
| `src/components/MindMapSidebar.tsx` | 复用 `ContextSidebar` 壳；模板入口移到空状态 |
| `src/modules/notes/NotesModule.tsx` | 拆 `NoteHeader` / `NoteEditor` / `BacklinksPanel` / `NoteContextPanel`；删 `note-toolbar` |
| `src/components/MarkdownPreview.tsx` | 双链 hover 预览；未创建链接可创建；嵌入卡去掉源码行 |
| `src/modules/canvas/CanvasModule.tsx` | 页头并入 `AppHeader`；画布标题改可点击重命名（不常驻输入框） |
| `src/modules/canvas/CanvasStage.tsx` | 手势改造（wheel 平移、⌘+wheel 缩放、空格平移）；新增 `SelectionToolbar`、`CanvasContextMenu`、`GuideLayer`、`MiniMap`；锚点/手柄屏幕像素补偿 |
| `src/modules/canvas/CanvasInspector.tsx` | 改为 `PropertiesPanel`：分组折叠、节点文本与形状就地编辑优先；保留关联笔记 |
| `src/modules/mindmap/MindMapStage.tsx` | 增加 `?` 帮助浮层、布局方向、历史；节点高度自适应 |
| `src/modules/graph/GraphView.tsx` | 增加 `GraphFilterBar`、缩放平移、局部图谱、可聚焦节点 |
| `src/store/useStore.ts` | 新增 UI 状态（面板开关、折叠集合、视口）与通用历史/撤销；**不改 `VaultData`** |
| `src/store/storage.ts` | `savePersistedState` 返回状态；新增 `flatsical:prefs` 读写（UI 偏好） |
| `index.html` | 内联主题初始化脚本；`<meta name="color-scheme" content="light dark">` |

**CSS 文件组织建议（可选）**

```
src/styles/tokens.css       /* §2 */
src/styles/base.css        /* reset、滚动条、焦点、字体 */
src/styles/components.css  /* 按钮/输入/树/菜单/弹层/Toast */
src/styles/canvas.css      /* 画布与导图舞台 */
src/index.css              /* @import 上述文件 + 模块样式（保持入口不变） */
```

---

## 9. 设计验收清单

- [ ] 全局只有一套强调色；组件内无硬编码颜色（可用 grep 校验）。
- [ ] 字号 ≤ 7 档、圆角 ≤ 5 种、阴影 ≤ 3 级 + 焦点环。
- [ ] 所有按钮/输入/树行有 hover、focus-visible、disabled 三态。
- [ ] 任何删除都可在 6s 内撤销；保存失败有常驻告警。
- [ ] 笔记正文在浅色/深色下对比度均 ≥ 4.5:1，行宽 60–72 字符。
- [ ] 画布：触控板双指平移、⌘+滚轮缩放、双击即输入、右键有菜单、20% 缩放仍可连线。
- [ ] 只用键盘可完成：切视图（Alt+1..4）→ 搜索（⌘K）→ 打开笔记（Enter）→ 编辑 → 保存（⌘S）。
- [ ] `prefers-reduced-motion` 下无位移动画。
