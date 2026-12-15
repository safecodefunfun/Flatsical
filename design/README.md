# Flatsical 界面与体验改版设计包

本目录是独立的设计交付物，**不参与应用构建、不修改 `src/` 源码**，也不改动 `src/types.ts` 的 `VaultData` 与 `src/lib/vault.ts` 的导入导出格式。

## 目录

| 文件 | 内容 |
| --- | --- |
| `01-diagnosis.md` | 现状诊断：70 余条问题，逐条注明文件/行号与可用性影响，附量化数据（字号/圆角/颜色/对比度） |
| `02-benchmark.md` | Notion / Obsidian / Whimsical 的长处提炼、映射方案与「刻意不照搬」清单 |
| `03-design-system.md` | 设计规范：设计令牌（可直接粘进 `src/index.css`）、明暗主题、布局导航、组件状态、交互与无障碍、迁移映射 |
| `04-roadmap.md` | P0 / P1 / P2 改造清单：落地文件、预期效果、验收标准、依赖顺序与风险 |
| `prototype/index.html` | 高保真静态原型：同一外壳下的「空状态 / 笔记 / 画布」三种屏幕，含明暗主题、命令面板、右键菜单等可交互演示 |
| `prototype/spec.html` | 令牌与组件状态板：色彩、字体、间距、圆角、阴影、按钮/输入/树/菜单/反馈、节点色板、对比度校验 |
| `prototype/styles.css` | 原型共用样式（即设计令牌的可执行版本） |
| `prototype/proto.js` | 原型交互脚本（主题切换、屏幕切换、命令面板、右键菜单等，仅用于演示） |

## 打开方式

直接双击 `prototype/index.html`，或从 `prototype/spec.html` 进入。无需安装依赖、无需启动服务。

- `index.html#empty`：应用外壳 + 空状态
- `index.html#notes`：笔记视图（阅读 / 编辑 / 分栏三态）
- `index.html#canvas`：画布视图（含选中工具条、右键菜单、属性面板）
- 底部居中的「原型」小胶囊：悬停展开屏幕切换；左下角月亮图标切换明暗主题
- `⌘K` / `Ctrl+K`：命令面板；`⌘\`：收起侧栏；`Esc`：关闭浮层

## 建议阅读顺序

1. 先看 `prototype/index.html` 的三个屏幕，建立目标感；
2. 读 `01-diagnosis.md`，对照现状与证据；
3. 读 `03-design-system.md`，确认令牌与组件状态；
4. 按 `04-roadmap.md` 的 P0 → P1 顺序排期；
5. 需要解释「为什么这样借鉴」时查 `02-benchmark.md`。

## 实现约束（给前端）

- 只使用现有 React + 原生 CSS + Zustand，不引入 UI 框架；
- 数据模型与导出格式保持不变；UI 偏好（主题、面板宽度、展开状态）另存 `flatsical:prefs`，不写入 `flatsical:v1`；
- 原型中的图标为内联 SVG，接入时建议抽成 `src/components/Icon.tsx`（约 30 个 16/24px 线性图标），不要继续使用 `◈ ▦ ◇ ▱ ⧉ ⌫` 等字符图标。
