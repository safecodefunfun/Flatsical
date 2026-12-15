# Flatsical 界面与体验诊断

> 诊断对象：Flatsical `main` @ `cb1d24d`（React 18 + 原生 CSS + Zustand，纯前端本地优先）。
> 诊断方式：逐文件阅读 `src/App.tsx`、`src/components/*`、`src/modules/*`、`src/store/*`、`src/index.css`（2433 行），并对样式表中的字号、圆角、阴影、颜色、z-index、焦点规则做脚本统计与对比度计算。
> 本文只描述**现状**，改版方案见 `03-design-system.md` 与 `04-roadmap.md`，可交互原型见 `prototype/`。

---

## 0. 结论摘要

当前产品的能力密度不低（画布 + 笔记 + 双链 + 导图 + 图谱 + 导入导出都已可用），但**界面把「能力」直接摊在了屏幕上，没有做取舍与分级**。具体表现为五个系统性问题：

1. **层级缺失**：同一屏里并存 3 个导航层、2 条工具栏、5 组总是展开的检查器信息，用户第一眼不知道从哪里开始。
2. **视觉噪音**：130 个硬编码颜色、20 档字号、16 种圆角、17 处阴影、9 档 z-index；渐变、发光、双网格叠在深色底上，读起来像「开发者调试面板」而不是文档工具。
3. **可读性不足**：正文/元信息大量使用 10–11.5px 与低对比灰（最低 2.58:1），中文在深色底上尤其糊。
4. **反馈与容错薄弱**：7 处 `window.confirm`、toast 2.6 秒自动消失且不可撤销、localStorage 写失败被静默吞掉、笔记/导图没有撤销。
5. **手感与预期不符**：滚轮一律缩放（触控板无法双指平移）、无双击即输入、无右键菜单、无对齐吸附、锚点与缩放手柄随画布缩放而变小。

如果只允许改三件事，优先顺序是：**收敛视觉令牌与字体→重排笔记视图的信息层级→重做画布的手势与选择工具**。

---

## 1. 信息架构与导航

| 编号 | 问题 | 证据 | 对可用性的影响 | 级别 |
| --- | --- | --- | --- | --- |
| IA-01 | 视图切换（知识库/画布/导图/图谱）做成顶栏「Tab 组」，但每个视图内部又有独立的侧栏标题，形成两层同级导航 | [TopBar.tsx](../src/components/TopBar.tsx#L104-L129)、[Sidebar.tsx](../src/components/Sidebar.tsx#L160-L172)、[MindMapSidebar.tsx](../src/components/MindMapSidebar.tsx#L14-L41) | 用户需要在两处判断「我在哪」；顶栏 Tab 与内容没有从属关系，视觉上却像文档标签页 | P0 |
| IA-02 | 54px 高的顶栏同时承担品牌、导航、视图计数、本地徽章、导入、导出 6 种职责，导航与数据管理没有分组 | [TopBar.tsx](../src/components/TopBar.tsx#L96-L176)、[index.css](../src/index.css#L91-L101) | 高频导航与低频的数据管理混在一起，导入/导出被误认为主操作 | P1 |
| IA-03 | 笔记视图有「侧栏 + 正文 + 检查器」三列常驻，1024px 宽屏下正文只剩约 484px | [index.css](../src/index.css#L337-L345)、[index.css](../src/index.css#L1126-L1133)、[NotesModule.tsx](../src/modules/notes/NotesModule.tsx#L352-L358) | 写作区域被信息面板挤压；检查器内容（创作时间、字数、标签）大多是「看一眼就够」的信息 | P0 |
| IA-04 | 检查器 5 个分组全部常驻展开，其中「标签」与笔记头部 meta 行的标签完全重复 | [NotesModule.tsx](../src/modules/notes/NotesModule.tsx#L86-L125)、[NotesModule.tsx](../src/modules/notes/NotesModule.tsx#L323-L342) | 右侧 286px 长期被次要信息占据，却没有「折叠/关闭」入口 | P0 |
| IA-05 | 画布视图实际是「画布列表侧栏 254 + 画布 + 属性检查器 286」，1280px 屏幕只剩约 740px 可画 | [CanvasModule.tsx](../src/modules/canvas/CanvasModule.tsx#L44-L68)、[index.css](../src/index.css#L337-L345) | 画布是空间型任务，侧栏比例过高；缩放后可用区域更小 | P0 |
| IA-06 | 没有全局命令入口：搜索框只在知识库侧栏存在，画布/导图/图谱视图无法搜索；切换视图没有任何快捷键 | [Sidebar.tsx](../src/components/Sidebar.tsx#L174-L192)；全仓仅两处 `keydown`：[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L438-L538)、[MindMapStage.tsx](../src/modules/mindmap/MindMapStage.tsx#L132-L169) | 熟练用户必须离开当前视图、点两次才能找内容；产品没有「专家通道」 | P1 |
| IA-07 | 搜索只覆盖笔记标题/正文，不覆盖画布、导图、命令；结果只有「N 条搜索结果」一行，无分类、无高亮、无最近记录 | [Sidebar.tsx](../src/components/Sidebar.tsx#L216-L229)、[markdown.ts](../src/lib/markdown.ts#L189-L207) | 知识库越大越难找到东西，与 Obsidian 的「快速切换」差距明显 | P1 |
| IA-08 | 视图切换会丢失上下文：文件夹展开状态是组件内 `useState`，切走再回来全部重置；画布缩放/平移也不持久化 | [Sidebar.tsx](../src/components/Sidebar.tsx#L32-L35)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L119-L120) | 每次切视图都要重新展开、重新找位置，打断心流 | P1 |
| IA-09 | 「未分类」分区在没有任何笔记时仍渲染标题和「暂无笔记」，标签筛选后也仍显示 | [Sidebar.tsx](../src/components/Sidebar.tsx#L242-L243) | 空区域制造噪音，让侧栏看起来「东西很多但没内容」 | P2 |
| IA-10 | 删除画布后自动跳到第一篇画布，没有说明；最后一篇画布不可删除且按钮直接隐藏 | [Sidebar.tsx](../src/components/Sidebar.tsx#L337-L351)、[useStore.ts](../src/store/useStore.ts#L364-L378) | 用户不知道「我删的东西去哪了」，也无法理解为什么有时没有删除按钮 | P2 |
| IA-11 | 笔记、画布、导图、图谱四套侧栏结构相似但实现各写一遍，标题/计数/新建按钮位置略有差异 | [Sidebar.tsx](../src/components/Sidebar.tsx#L278-L357)、[MindMapSidebar.tsx](../src/components/MindMapSidebar.tsx) | 同一动作在不同视图位置不同，学一遍不能迁移；维护成本高 | P1 |

---

## 2. 排版与视觉

| 编号 | 问题 | 证据 | 对可用性的影响 | 级别 |
| --- | --- | --- | --- | --- |
| VI-01 | 编辑区用等宽 13px / 1.75，预览区用无衬线 14.5px / 1.78，同一篇文档在两种模式下字形、字号、行宽都跳变 | [index.css](../src/index.css#L846-L859)、[index.css](../src/index.css#L877-L883) | 分栏模式下左右两边「同一段文字长得不一样」，无法对照校对 | P0 |
| VI-02 | 没有加载任何字体文件（`index.html` 无 `@font-face`/link），却在字体栈首位声明 Inter；中文实际落回系统默认 | [index.html](../index.html)、[index.css](../src/index.css#L17-L19) | 不同系统显示差异大，字重/字距不可控；「Inter 设计」只是名义 | P1 |
| VI-03 | 字号共 20 档（9.5、10、10.5、11、11.5、12、12.5、13、14、14.5、15、16、16.5、17、18、19、20、25、27、42px），相邻档位差 0.5px | 统计数据见 §3；典型如 [index.css](../src/index.css#L1684-L1700)（9.5px 节点徽标） | 没有节奏感，视觉上「哪都不一样」；0.5px 差异在中文里等于不可辨识 | P0 |
| VI-04 | 大量 10–11.5px 的说明文字搭配低对比灰，实测对比度 2.58:1–4.13:1，低于 AA 4.5:1 | [index.css](../src/index.css#L535-L553)、[index.css](../src/index.css#L1903-L1915)、[index.css](../src/index.css#L861-L863)；对比度明细见 §3 | 时间戳、节点数、快捷键提示基本看不清，等于无效信息 | P0 |
| VI-05 | 圆角 16 种（2/4/5/6/7/8/9/10/11/12/14/18px/50%/999px/0/局部四角） | 统计见 §3；对比 [index.css](../src/index.css#L241-L263) 与 [index.css](../src/index.css#L1565-L1573) | 同类元素（按钮 8、输入 8、菜单 10、面板 11、节点 8/18）圆角不一致，显得随意 | P1 |
| VI-06 | 阴影 17 处硬编码，没有层级语义；深色底上用「大范围柔和黑」表达层级，实际几乎不可见 | [index.css](../src/index.css#L16)、[index.css](../src/index.css#L1795)、[index.css](../src/index.css#L2118) | 弹层/画布节点/检查器之间没有可感知的层次，只能靠边框区分 | P1 |
| VI-07 | 装饰性渐变/发光过多：顶栏渐变、主按钮渐变、导图模板卡渐变、导图根节点渐变+彩色投影、画布双网格叠加 | [index.css](../src/index.css#L98)、[index.css](../src/index.css#L248-L252)、[index.css](../src/index.css#L1948)、[index.css](../src/index.css#L2112-L2119)、[index.css](../src/index.css#L1473-L1475) | 与 Notion 式的「克制」背道而驰；注意力被底色和光晕抢走 | P1 |
| VI-08 | 画布网格同时叠加「24px 点阵」与「120px 细线」，且随缩放同步缩放，20% 时点阵间距只有 4.8px | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L556-L561)、[index.css](../src/index.css#L1473-L1475) | 缩小后出现摩尔纹/脏灰底，白色节点边缘发虚 | P1 |
| VI-09 | 只有深色主题，无 `prefers-color-scheme`、无主题切换；所有颜色写死在样式中 | [index.css](../src/index.css#L1-L20) | 白天/投屏/打印场景不可用；无法满足用户对 Notion 浅色工作区的预期 | P0 |
| VI-10 | 图标语言混乱：`◈ ▦ ◇ ▱ ⌘ × ⧉ ⌫ ↶ ↷ ⤢` 混用几何字符、键盘符号与字母，且没有统一描边粗细 | [TopBar.tsx](../src/components/TopBar.tsx#L99)、[Sidebar.tsx](../src/components/Sidebar.tsx#L168)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L739-L764)、[MindMapSidebar.tsx](../src/components/MindMapSidebar.tsx#L56) | 同一个「画布」在不同位置是 ▦/◇/⌘；用户无法形成图标记忆 | P1 |
| VI-11 | 便签在深色主题使用 `#4d3f13 → #3a2f10` 暗黄渐变 + 黄边，与「纸片」隐喻相反 | [index.css](../src/index.css#L1580-L1583) | 便签看起来像警告块，而不是可书写的纸 | P1 |
| VI-12 | 标题区「知识库 / 文件夹 / 编辑于 X」与正文同级弱化处理（11.5px），文件名层级不足 | [NotesModule.tsx](../src/modules/notes/NotesModule.tsx#L67-L72)、[index.css](../src/index.css#L710-L723) | 长文档滚动后不知道自己在哪篇、哪个目录 | P2 |

---

## 3. 组件与状态

| 编号 | 问题 | 证据 | 对可用性的影响 | 级别 |
| --- | --- | --- | --- | --- |
| CP-01 | 缺少 `:focus-visible` 规范：全文件仅 3 处 `:focus`（都只改边框色），按钮完全没有键盘焦点样式 | [index.css](../src/index.css#L383-L385)、[index.css](../src/index.css#L1276-L1278)、统计见 §3 | 键盘/读屏用户无法判断焦点在哪，Tab 走查等于盲走 | P0 |
| CP-02 | 图标按钮没有 `aria-label`（只有 `title`），如 `+`、`▱`、`×`、`⌫`、`↶`、`⤢` | [Sidebar.tsx](../src/components/Sidebar.tsx#L164-L170)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L733-L780) | 读屏只能念出符号；移动端长按看不到 `title`，等于无标签 | P0 |
| CP-03 | 按钮只有 hover / disabled(opacity .4) 两态，没有 active、selected、loading、danger-confirm 的统一定义 | [index.css](../src/index.css#L230-L289)、[index.css](../src/index.css#L52-L59) | 操作反馈弱，危险操作无法在视觉上「先确认再执行」 | P1 |
| CP-04 | 树行操作按钮默认 `opacity: 0`，仅 hover 出现；触屏与键盘用户永远看不到 | [index.css](../src/index.css#L503-L521) | 触控设备无法删除/新建子笔记；可发现性极差 | P1 |
| CP-05 | 树行混用行内 `paddingLeft`（10 + depth*12 / 26 + depth*12）与图标尺寸，缩进与展开箭头不对齐 | [Sidebar.tsx](../src/components/Sidebar.tsx#L39)、[Sidebar.tsx](../src/components/Sidebar.tsx#L101) | 多级目录视觉对不齐，扫描困难 | P2 |
| CP-06 | 分段控件（编辑/分栏/预览）只有 11.5px 文字、3px 内边距，点击目标高度约 23px | [index.css](../src/index.css#L787-L809) | 低于 32px 触控最小尺寸，误触率高 | P2 |
| CP-07 | 色彩选择器是 7 个 21px 圆点，只有 hover 无名称提示；节点形状选择器 3 列小卡 + 10px 文字 | [CanvasInspector.tsx](../src/modules/canvas/CanvasInspector.tsx#L106-L132)、[index.css](../src/index.css#L1337-L1383) | 无法快速判断「这个蓝是哪个蓝」，色盲用户无辅助信息 | P2 |
| CP-08 | z-index 9 个互不相关的魔法数字（2/3/4/5/10/20/30/31/100） | 统计见 §3；[index.css](../src/index.css#L196)、[index.css](../src/index.css#L2344) | 新增浮层（右键菜单、命令面板）时极易被遮挡 | P2 |
| CP-09 | 弹层没有统一的浮层容器：导出菜单用 `menu-backdrop` 固定遮罩 + 绝对定位，位置随按钮漂移 | [TopBar.tsx](../src/components/TopBar.tsx#L151-L174)、[index.css](../src/index.css#L188-L226) | 菜单与触发点关系不稳定，窄屏会溢出视口 | P2 |

---

## 4. 反馈与容错

| 编号 | 问题 | 证据 | 对可用性的影响 | 级别 |
| --- | --- | --- | --- | --- |
| FB-01 | 删除笔记/文件夹/画布/导图、覆盖导入共 7 处使用原生 `window.confirm`，不可撤销 | [Sidebar.tsx](../src/components/Sidebar.tsx#L77)、[Sidebar.tsx](../src/components/Sidebar.tsx#L111)、[Sidebar.tsx](../src/components/Sidebar.tsx#L258)、[Sidebar.tsx](../src/components/Sidebar.tsx#L343)、[NotesModule.tsx](../src/modules/notes/NotesModule.tsx#L172)、[MindMapSidebar.tsx](../src/components/MindMapSidebar.tsx#L94)、[TopBar.tsx](../src/components/TopBar.tsx#L77) | 视觉断裂（系统弹窗）；确认文案不说明后果（例如删除笔记会解除画布节点关联）；删完无法恢复 | P0 |
| FB-02 | 笔记没有撤销/重做，删除只能靠事前确认；画布有 60 步历史但只覆盖画布 | [useStore.ts](../src/store/useStore.ts#L398-L440)、[useStore.ts](../src/store/useStore.ts#L275-L291) | 一次误删/误改就永久丢失，用户不敢编辑 | P0 |
| FB-03 | Toast 固定 2.6 秒、底部居中、`pointer-events: none`，无操作按钮、无 `role="status"` | [useStore.ts](../src/store/useStore.ts#L230-L237)、[App.tsx](../src/App.tsx#L21)、[index.css](../src/index.css#L2338-L2353) | 长文案读不完；无法「撤销删除」；读屏不播报 | P0 |
| FB-04 | localStorage 写入失败被静默吞掉，界面仍显示「本地优先」，没有保存状态或失败提示 | [storage.ts](../src/store/storage.ts#L100-L116)、[TopBar.tsx](../src/components/TopBar.tsx#L132-L134) | 隐私模式/配额满时用户以为数据安全，实际刷新即丢——最严重的数据信任问题 | P0 |
| FB-05 | 「本地自动保存」只是标题下方的一行静态文字，没有任何保存中/已保存/失败的状态变化 | [CanvasModule.tsx](../src/modules/canvas/CanvasModule.tsx#L55-L57) | 用户不知道改动有没有落盘 | P1 |
| FB-06 | 导入/导出只把按钮置灰，没有进度、没有大文件耗时提示；ZIP 导出在慢设备上可能数秒无响应 | [TopBar.tsx](../src/components/TopBar.tsx#L27-L94) | 用户重复点击或以为卡死 | P1 |
| FB-07 | 空状态只有「◇ + 两行说明 + 一个按钮」，没有最近内容、模板、导入入口、快捷键提示 | [NotesModule.tsx](../src/modules/notes/NotesModule.tsx#L17-L29)、[index.css](../src/index.css#L667-L693) | 首次打开不知道能做什么，产品价值（双链/画布联动）完全靠用户自己发现 | P0 |
| FB-08 | 搜索 0 结果没有「没有找到」的空状态，只显示「0 条搜索结果」 | [Sidebar.tsx](../src/components/Sidebar.tsx#L216-L229) | 用户会怀疑搜索坏了 | P2 |
| FB-09 | 笔记视图的空状态文案「开始记录你的想法」在「有笔记但未选中」时也会出现（activeNoteId 为 null） | [NotesModule.tsx](../src/modules/notes/NotesModule.tsx#L347-L358) | 明明有笔记却让你新建，造成重复创建 | P1 |

---

## 5. 画布手势与手感

| 编号 | 问题 | 证据 | 对可用性的影响 | 级别 |
| --- | --- | --- | --- | --- |
| CV-01 | 滚轮/触控板双指滚动被无条件解释为缩放，且 `preventDefault`，无法用触控板平移 | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L178-L199) | 触控板用户（Mac 主力人群）完全无法自然移动画布，只能按住拖动 | P0 |
| CV-02 | 双击空白处创建便签后只选中、不进入输入态，文本是占位「新便签」 | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L293-L308)、[useStore.ts](../src/store/useStore.ts#L442-L462) | 「双击创建→立刻打字」的肌肉记忆失效，用户要先双击节点再双击一次 | P0 |
| CV-03 | 双击判定用 320ms 硬编码 + 位移 <8px 自己实现，与系统双击速度不一致 | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L223-L237)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L299-L308) | 手慢的用户双击总被当成两次单击（先清选择，再平移） | P1 |
| CV-04 | 右键被 `preventDefault` 后没有任何替代菜单（空白处与节点上都无反应） | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L555)、[MindMapStage.tsx](../src/modules/mindmap/MindMapStage.tsx#L215) | 违背 Notion/Obsidian/Whimsical 用户的第一反射；常用操作只能跨屏找按钮 | P0 |
| CV-05 | 没有框选、没有对齐辅助线、没有吸附；新增节点永远落在视口中心，连续添加会完全重叠 | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L540-L542)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L217-L221) | 排布成本极高，画布很快变成一堆叠在一起的卡片 | P1 |
| CV-06 | 锚点（11px 圆）与缩放手柄（11px 方块）挂在 world 容器内，随画布缩放一起缩小；20% 时不足 2.2px | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L622-L707)、[index.css](../src/index.css#L1707-L1784) | 缩小后无法连线/缩放节点，必须放大再操作 | P0 |
| CV-07 | 连线预览只有虚线，没有「落点吸附高亮 + 目标锚点提示」；目标节点仅描边变青 | [index.css](../src/index.css#L1523-L1528)、[index.css](../src/index.css#L1556-L1559) | 松手前不知道会连到哪、连到哪个方向 | P1 |
| CV-08 | 连线 `label` 字段存在但 UI 完全没用：不能加标签、不渲染标签 | [types.ts](../src/types.ts#L31-L36)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L583-L600)、[CanvasInspector.tsx](../src/modules/canvas/CanvasInspector.tsx#L52-L87) | 流程图上「这条线是什么意思」无法表达 | P1 |
| CV-09 | 节点文本溢出直接 `overflow: hidden`，无省略号、无自适应高度；长文本被无声截断 | [index.css](../src/index.css#L1642-L1659)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L681) | 用户以为文字丢了，反复放大字号或缩短内容 | P1 |
| CV-10 | 选中节点后所有编辑（文字/形状/颜色/关联笔记）都在右侧检查器，画布上没有就地工具条 | [CanvasInspector.tsx](../src/modules/canvas/CanvasInspector.tsx#L89-L200) | 视线在画布与右栏之间来回跳，破坏空间任务的连贯性 | P1 |
| CV-11 | 选中态叠加「1.5px 边框 + 1.5px 外发光 + 阴影 + z-index」，多选时没有整体包围框 | [index.css](../src/index.css#L1550-L1554)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L615-L636) | 选中反馈过重但不确定「选中了哪些」；多选后无法整体缩放 | P1 |
| CV-12 | 画布视图有 3 组浮层（左上形状工具+撤销、左下提示、右下缩放）同时压在内容上；命令提示文字 10.5px 且低对比 | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L720-L785)、[index.css](../src/index.css#L1786-L1936) | 画布可用面积进一步缩小，提示又看不清 | P1 |
| CV-13 | 缩放范围 20%–250%，没有 400% 精修；缩放百分比按钮点按行为是「重置 100%」而非菜单 | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L201-L215)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L767-L781) | 大画布看不清细节，小画布无法全局纵览；按钮语义反直觉 | P2 |
| CV-14 | 切换画布时自动 `fitView`，但编辑已有画布时也强制重排视图；相机位置不记忆 | [CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L169-L175) | 回来找不到刚才在看的区域 | P2 |
| CV-15 | 没有小地图、没有「缩放至选中」、没有键盘移动节点（方向键） | 全文件无相关实现 | 大画布导航成本高；纯键盘用户无法移动节点 | P2 |
| CV-16 | 种子文档写「也可按住空格拖动」，但代码没有空格平移实现 | [seed.ts](../src/lib/seed.ts#L48-L53)、[CanvasStage.tsx](../src/modules/canvas/CanvasStage.tsx#L293-L319) | 文档承诺的行为不存在，用户会认为软件有 bug | P1 |

---

## 6. 思维导图与图谱

| 编号 | 问题 | 证据 | 对可用性的影响 | 级别 |
| --- | --- | --- | --- | --- |
| MM-01 | 导图删除节点没有确认也没有撤销，`Delete` 直接级联删除整棵子树 | [MindMapStage.tsx](../src/modules/mindmap/MindMapStage.tsx#L151-L155)、[useStore.ts](../src/store/useStore.ts#L746) | 误按一次就丢失大量结构，用户不敢用快捷键 | P0 |
| MM-02 | 导图没有历史（撤销/重做）、没有对齐/换行/备注/关联笔记能力 | [useStore.ts](../src/store/useStore.ts#L667-L760) | 导图只能算「能用的树」，无法承担真正的思考工具角色 | P1 |
| MM-03 | 节点尺寸由固定 `widthAt/heightAt` 决定，长文本固定两行截断，编辑态却是全高 textarea | [mindmap.ts](../src/lib/mindmap.ts#L117-L176)、[index.css](../src/index.css#L2133-L2141) | 输入时与阅读时布局跳变，长主题被截断 | P1 |
| MM-04 | 分支配色写死 5 组，且深色专用，无浅色主题映射；根节点用渐变+投影 | [index.css](../src/index.css#L2032-L2123) | 换到浅色主题会直接不可用；视觉优先级被颜色抢走 | P1 |
| MM-05 | 导图侧栏模板卡片与「+」新建按钮做同一件事，且模板卡片比「我的导图」列表更显眼 | [MindMapSidebar.tsx](../src/components/MindMapSidebar.tsx#L17-L39) | 两个入口、同一结果，第一眼不知道差别 | P2 |
| GR-01 | 图谱是固定 960×620 的 SVG `viewBox`，随容器拉伸，标签 10.5px 固定；无缩放/平移 | [GraphView.tsx](../src/modules/graph/GraphView.tsx#L5-L6)、[GraphView.tsx](../src/modules/graph/GraphView.tsx#L57)、[index.css](../src/index.css#L2278-L2330) | 大屏字被放大失真、小屏字糊；节点多时无法聚焦局部 | P1 |
| GR-02 | 无筛选（标签/文件夹/孤立笔记）、无搜索、无局部图谱；悬停只高亮相邻节点 | [GraphView.tsx](../src/modules/graph/GraphView.tsx#L33-L45) | 笔记一多就是「毛线球」，图谱从洞察工具退化为装饰 | P1 |
| GR-03 | 图谱节点是 `<g>`，不可聚焦、无键盘操作、无 `role`/`aria`；点击即跳转，但种子文档写「双击节点跳转」 | [GraphView.tsx](../src/modules/graph/GraphView.tsx#L83-L111)、[seed.ts](../src/lib/seed.ts#L81-L87) | 键盘用户无法使用；文档与实现再次不一致 | P2 |
| GR-04 | 图谱只统计笔记，不含画布/导图节点；孤立笔记只显示数量，不能点击查看 | [GraphView.tsx](../src/modules/graph/GraphView.tsx#L41) | 用户以为「图谱 = 全部知识」，实际只是笔记子集 | P2 |

---

## 7. 无障碍与响应式

| 编号 | 问题 | 证据 | 对可用性的影响 | 级别 |
| --- | --- | --- | --- | --- |
| A11Y-01 | 多个图标按钮缺 `aria-label`、图标用字符、无 `title` 之外的语义（见 CP-02） | 见 CP-02 | 读屏不可用 | P0 |
| A11Y-02 | 焦点不可见（见 CP-01）；`outline: none` 出现在几乎全部输入控件 | [index.css](../src/index.css#L311-L320)、[index.css](../src/index.css#L372-L381) | 键盘用户无法操作 | P0 |
| A11Y-03 | 对比度不达标：`#566274/#0c1016` 3.08:1、`#5c697c/#131a24` 3.14:1、placeholder `#4c5870/#0e141d` 2.58:1 | 见 §8 | 视觉疲劳、低视力用户不可读 | P0 |
| A11Y-04 | 无 `prefers-reduced-motion`；hover 过渡 0.15s 尚可，但弹层/Toast 动画无降级 | [index.css](../src/index.css#L2355-L2364) | 前庭敏感用户不适 | P2 |
| A11Y-05 | 窄屏策略是「直接隐藏检查器」，信息不可访问；<760px 仍是三列并排 | [index.css](../src/index.css#L2395-L2413)、[index.css](../src/index.css#L2415-L2433) | 平板/小笔记本上功能残缺 | P1 |
| A11Y-06 | Toast 无 `role="status"`/`aria-live`；动态保存状态无播报（保存状态目前也没有） | [App.tsx](../src/App.tsx#L21) | 读屏用户收不到操作结果 | P1 |

---

## 8. 量化数据（脚本统计 `src/index.css`）

| 指标 | 现状 | 建议目标 |
| --- | --- | --- |
| 字号档位 | **20 档**：9.5 / 10 / 10.5 / 11 / 11.5 / 12 / 12.5 / 13 / 14 / 14.5 / 15 / 16 / 16.5 / 17 / 18 / 19 / 20 / 25 / 27 / 42 | 8 档（11/12/13/15/17/20/28/44） |
| 圆角取值 | **16 种** | 5 种（4/6/8/12/999） |
| 硬编码颜色 | **130 个十六进制值** | 全部走令牌，组件内 0 个硬编码 |
| 阴影声明 | **17 处**，无层级语义 | 3 级 + 1 焦点环 |
| z-index 档位 | **9 个**：2/3/4/5/10/20/30/31/100 | 6 档：0/10/20/30/40/50 |
| 焦点样式 | **3 处**（均为 `:focus` 改边框），无 `:focus-visible` | 全局 `:focus-visible` 焦点环 |
| 原生确认框 | **7 处** `window.confirm` | 0 处（统一 Dialog + 撤销） |
| 主题 | 仅深色，无切换 | 浅色/深色/跟随系统 |

对比度实测（WCAG AA 正文要求 ≥ 4.5:1，大字 ≥ 3:1）：

| 前景 / 背景 | 比值 | 用途 | 判定 |
| --- | --- | --- | --- |
| `#e7ecf3` / `#131a24` | 14.73:1 | 主文本 | 通过 |
| `#b6c1d0` / `#0c1016` | 10.47:1 | 次级文本 | 通过 |
| `#8895a8` / `#131a24` | 5.75:1 | 弱文本 | 通过 |
| `#71809a` / `#0c1016` | 4.77:1 | chip 文本 | 勉强通过 |
| `#6e7c91` / `#131a24` | 4.13:1 | 树展开箭头 | 不通过 |
| `#66748a` / `#131a24` | 3.69:1 | 面包屑 | 不通过 |
| `#5d6a7d` / `#131a24` | 3.18:1 | 分区标题 | 不通过 |
| `#5c697c` / `#131a24` | 3.14:1 | 画布列表元信息 | 不通过 |
| `#566478` / `#0c1118` | 3.15:1 | 画布手势提示 | 不通过 |
| `#566274` / `#0c1016` | 3.08:1 | 笔记时间 | 不通过 |
| `#4c5870` / `#0e141d` | 2.58:1 | 输入框 placeholder | 不通过 |

---

## 9. 与三款参照产品的差距矩阵

| 维度 | Notion | Obsidian | Whimsical | Flatsical 现状 | 差距性质 |
| --- | --- | --- | --- | --- | --- |
| 排版克制 | 单列、固定行宽、极少强调色 | 正文优先、可换主题 | 画布元素轻、留白足 | 多列挤压、20 档字号、渐变多 | 系统性 |
| 信息层级 | 页面 → 块 → 属性三层 | 文件树 + 标签 + 反链 | 画布 + 浮动工具 | 导航/工具栏/检查器同级 | 结构性 |
| 快速访问 | ⌘K 搜索、最近访问 | ⌘O 快速切换、命令面板 | 模板与空白引导 | 仅侧栏搜索 | 缺失 |
| 知识组织 | 数据库视图 | 双链/反链/局部图谱 | 画布关系 | 双链已有，反链在右栏、图谱不可交互 | 半成品 |
| 画布手感 | 无画布 | Canvas 插件 | 连线/吸附/右键/选择工具 | 连线可用，缺吸附/右键/就地编辑 | 半成品 |
| 状态与反馈 | 保存状态、撤销 toast | 编辑历史、文件恢复 | 操作即时反馈 | confirm + 2.6s toast | 缺失 |
| 容错 | 回收站 | 文件历史/快照 | 撤销 | 无回收站、无笔记撤销、存储失败静默 | 风险 |

**一句话定位每个视图的核心问题：**

- 知识库：**能写，但读不进去**——层级被工具栏和检查器切碎，排版不统一。
- 画布：**能画，但不像画布**——手势反直觉、就地编辑缺失、缩放后控件不可用。
- 导图：**能长，但不敢改**——删除不可逆、无历史。
- 图谱：**能看，但看不出信息**——不可缩放筛选，只是静止的图。

---

## 10. 诊断后的设计目标（可验收）

1. 首屏 3 秒内能回答三个问题：我在哪、这里有什么、下一步做什么。
2. 笔记正文在任何主题下对比度 ≥ 4.5:1，正文行宽 60–72 字符，字体档位 ≤ 8。
3. 画布用触控板可平移、双击即输入、右键有菜单、缩放到 20% 仍可连线。
4. 所有破坏性操作可撤销，所有结果有可感知反馈，保存失败必须显性告警。
5. 视觉上只保留一个强调色、一套图标、一套圆角/阴影阶梯；装饰性渐变全部移除。
