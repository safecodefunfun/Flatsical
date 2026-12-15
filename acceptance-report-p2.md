# Flatsical P2 最终独立验收报告

- 验收对象：`flatsical-p2.patch`（相对 `main` 共 56 个文件：27 修改 / 29 新增，+11069 / −2845）
- 基线：`main` @ `cb1d24d`（`fix: preserve IME composition text in controlled inputs`）
- Patch SHA-256：`a4bef3f8049409348c02404d0ab9bf2b96134fa91dc8da93a5ef633e587dfb8e`（与交接值一致）
- 设计依据：`flatsical-design/04-roadmap.md` P2 清单、`03-design-system.md`
- 验收日期：2026-12-15
- 结论：**P2 十项中 8 项通过、1 项部分通过、1 项不通过；P0/P1 三个严重缺陷已修复，数据兼容通过。建议先修复 4 个必修问题后再发布，不建议当前状态无条件上线。**

---

## 1. 结论摘要

### 1.1 P2 结果

| 结果 | 数量 | 项目 |
| --- | --- | --- |
| 通过 | 8 | P2-1、P2-2、P2-3、P2-4、P2-5、P2-7、P2-9、P2-10 |
| 部分通过 | 1 | P2-8（「森林绿」浅色对比度不足） |
| 不通过 | 1 | P2-6（默认「分栏」模式打印重复/裁切正文） |

### 1.2 发布判断

**不建议立即无条件发布。** 数据安全与 P0/P1 主链路已经达标，但仍有 4 个应先修的问题：

1. **D-16（一般）**：<1024px 时检查器遮罩盖住 Rail/底部标签栏，点击视图按钮只会关闭遮罩、不切视图。
2. **D-17（一般）**：无导图数据时进入导图视图，窄屏只出现遮罩没有抽屉，整屏变灰且内容不可点。
3. **D-18（一般）**：默认「分栏」模式打印/导出 PDF 会重复标题、裁掉正文；只有切到「阅读」才干净。
4. **D-19（一般）**：强调色「森林绿」浅色下小字对比度 4.13–4.40:1，低于 4.5:1 门槛。

D-22（开合面板重置画布视口）建议同批修复；D-20/D-21/D-23/D-24 可排后续。修完上述项并重跑本报告第 4/5 节的回归即可发布。

---

## 2. 环境与方法

| 项 | 值 |
| --- | --- |
| 系统 | Linux，Asia/Shanghai |
| Node / npm | v22.23.4 / 10.9.9 |
| 构建 | Vite 5.4.21 + TypeScript 严格模式 |
| 单测 | Vitest 2.1.9（仍为 `environment: 'node'`） |
| 浏览器 | Google Chrome 157.0.8103.38（headless，Playwright 驱动） |
| 无障碍扫描 | axe-core 4.14.1（WCAG 2.0/2.1 A + AA） |
| 验收副本 | `/tmp/p2verify/repo`（干净克隆 main 后应用 patch） |
| 测试脚本 | `/tmp/qa-tools/*.js`（仓库外临时脚本，未提交） |
| 视口 | 1440×900、1280×600、1200×600、900×800、768×800、600×800，另做 1440→768 动态缩放与 A4 打印 |

方法：干净检出 → 校验 SHA/应用 patch → `npm ci` → `npm run build` → `npm run test` → 生产预览 + 浏览器逐项验收 + axe + localStorage/导入导出专项。**未修改任何产品代码，未提交、未推送 git。**

---

## 3. Patch、构建与单测

### 3.1 Patch 应用

- `git apply --check` 通过，`git apply` 无冲突、无 fuzz。
- 56 个文件：27 个修改 + 29 个新增，+11069 / −2845。
- 受保护文件：
  - `src/types.ts` 相对 main **零 diff**；
  - `src/lib/vault.ts` 仅把 `sanitizeFileName` / `folderPath` 抽到 `src/lib/paths.ts` 并原样 re-export，导出逻辑与格式未变；
  - `package.json`、`vite.config.ts` **零 diff**。

### 3.2 安装、构建、单测

| 命令 | 结果 |
| --- | --- |
| `npm ci` | 成功，210 个包，约 3s |
| `npm run build` | **成功**，349 modules，1.81s，无 500 kB chunk 警告 |
| `npm run test` | **成功**，9 个文件 / **63 个测试全部通过**，1.49s |

构建产物：

| 文件 | 大小 | gzip |
| --- | --- | --- |
| `index-*.js`（主包） | 249.45 kB | 79.86 kB |
| `MarkdownPreview-*.js` | 173.89 kB | 53.22 kB |
| `vault-*.js`（JSZip/导入导出） | 101.70 kB | 32.49 kB |
| `CanvasModule-*.js` | 33.33 kB | 11.61 kB |
| `GraphView-*.js` | 13.08 kB | 5.61 kB |
| `MindMapModule-*.js` | 12.26 kB | 4.40 kB |
| `index-*.css` | 68.33 kB | 12.79 kB |

首屏阻塞 JS 从上一版单包 562.76 kB（177.09 gzip）降到 **423.34 kB（133.08 gzip）**；但空闲预取会在约 900ms 后把其余视图全部下载，见 R-01。

单测从 51 个/7 文件增至 **63 个/9 文件**：新增 `merge.test.ts`、`templates.test.ts`，扩充 graph/markdown/mindmap。仍未引入 DOM/组件测试或 E2E。

---

## 4. P2 十项验收

| 编号 | 项 | 验收标准 | 结论 | 证据 / 说明 |
| --- | --- | --- | --- | --- |
| **P2-1** | 画布小地图 + 缩放到选中 | >30 节点可全局导航；选中后可缩放到选中 | **通过** | 40 节点画布出现小地图；点击小地图右下角后视口 transform 由 `translate(48.9,164.2)` 变为 `translate(-331.3,-74.6)`；未选中时「缩放到选中」禁用，选中后 scale 0.513→1.8，节点中心与视口中心偏差 **0,0** |
| **P2-2** | 模板系统（便签墙/流程图/画布×笔记） | 首启 5 秒产出第一张图 | **通过** | 空画布显示 3 张模板卡；点「便签墙」一次生成 **6 节点** 并提示「已插入模板：便签墙」；模板为纯函数并有单测 |
| **P2-3** | 工作区记忆（滚动/视口/面板宽度） | 重启回到上次位置 | **通过** | 画布视口 reload 前后完全一致；笔记 textarea 滚动 900 在切换笔记与刷新后均为 900；侧栏宽度鼠标拖拽 248→309、刷新后 309；强调色/主题刷新后保持 |
| **P2-4** | 密度模式（舒适/紧凑） | 小屏一屏多显示约 20% 内容 | **通过（偏差）** | `data-density=compact` 生效并写入 `flatsical:prefs`；行高 30→27，600 高视口可见行 13→15（**+15.4%**），列表 scrollHeight 2494→2248（−9.9%）；未达 20%，见 D-23 |
| **P2-5** | 快捷键帮助面板 `?` | 替换常驻长句提示，可开关 | **通过** | Rail 帮助按钮与 `?` 均可打开；4 组（全局/画布/思维导图/关系图谱）22 行；焦点落在关闭按钮；Esc 与再按 `?` 都关闭；输入框内按 `?` 不误触发 |
| **P2-6** | 打印/PDF 样式 | 笔记可干净打印 | **不通过** | 「阅读」模式干净：外壳/工具栏 `display:none`，深色主题打印自动黑字白底；但**默认「分栏」模式**下同时打印原始 textarea 与渲染预览，原始正文又被 53px 高度裁切：实际 PDF 只剩标题 + `## 小节`，正文丢失；打印媒体截图可见标题重复。见 D-18 |
| **P2-7** | 图谱节点聚类/按文件夹着色 | 大知识库可读 | **通过** | 开关后 4 个分组着色（group-0/2/3/4），图例显示项目 Alpha 2、项目 Beta 2、子目录 1、未分类 1；单击打开笔记、双击居中不离开、Enter 打开、方向键移动、Delete 删除并可撤销 |
| **P2-8** | 主题强调色可选（≤6 色） | 6 套强调色可用且不破坏可读性 | **部分通过** | 6 个色板均应用成功，浅/深主题各自映射；按钮与分段选中态对比度合格；但浅色「森林绿」的 chip 与当前筛选按钮被 axe 判为 **4.13 / 4.40:1**（4 个节点），低于 4.5:1。见 D-19 |
| **P2-9** | 动效打磨 + reduced-motion | 顺滑但不喧闹；减弱动效下可操作 | **通过** | `prefers-reduced-motion: reduce` 下 transition/animation 实测 1e-06s，菜单/弹层动画禁用；开检查器、选节点、双击、删除撤销均正常 |
| **P2-10** | 导入向导（预览 + 冲突策略） | 大批量导入可控 | **通过** | 向导展示文件清单、解析统计、覆盖风险提示；JSON/ZIP 完整快照走覆盖导入；MD 冲突「保留两者/跳过同名/覆盖同名」结果分别为 9 篇 / 7 篇（内容保留）/ 7 篇（内容替换），Toast 汇总正确；同名文件夹会重复创建，见 D-20 |

---

## 5. P0/P1 与上一轮缺陷回归

### 5.1 上一轮缺陷逐项结论

| 编号 | 上一轮问题 | 本轮结论 | 证据 |
| --- | --- | --- | --- |
| D-01 | 图谱鼠标点击不打开笔记 | **已修复** | 单击节点 240ms 后进入知识库并打开对应笔记；双击居中且留在图谱；根级 pointer capture 已改为节点自身捕获 |
| D-02 | 笔记正文 Tab 焦点陷阱 | **已修复** | 正文内 Tab 后焦点到 Rail 按钮，Shift+Tab 到顶部图标按钮；不再插入空格 |
| D-03 | 浅色多处对比度 <4.5 | **已修复（默认蓝）** | 笔记/画布/导图/图谱 × 浅/深 8 个组合 axe `color-contrast` 均为 **0**；新增森林绿强调色例外见 D-19 |
| D-04 | 画布删除无撤销 Toast | **已修复** | 删除节点出现「已删除 1 个节点与 1 条连线 撤销」，撤销恢复 41/41 节点；连线删除同样走撤销；笔记删除时画布 `noteId` 解绑并可随撤销恢复为 `n1` |
| D-05 | 知识库空状态入口不足 | **已修复** | 空库首屏出现「新建笔记 / 导入 Markdown / 新建画布」等 4 个按钮；画布空状态 3 模板 |
| D-06 | 图谱缺 Delete/方向键 | **已修复** | 方向键改变节点 transform；Delete 删除后节点 3→2 并出现撤销，撤销恢复 3/3 |
| D-07 | 嵌套交互 / 名称不一致 | **基本修复** | 画布/图谱/笔记 axe 未再报 `nested-interactive` / `label-content-name-mismatch`；导图 `.zoom-value` 仍报 1 处名称不匹配（D-21） |
| D-08 | 触控目标 <44px | **已修复** | 600px 下 Rail、顶栏、树行操作、画布工具、缩放控件实测均 **44×44** |
| D-09 | 窗口缩放后画布裁切 | **已修复** | 40 节点画布 1440→768 后 40/40 节点均在视口内，无裁切；但触发 fitView 有副作用，见 D-22 |
| D-10 | 新手引导文案与手势矛盾 | **已修复** | 种子笔记改为「滚轮平移画布……按住 Ctrl/⌘ 再滚轮才是缩放」 |
| D-11 | 顶栏可点区域 5 个 | **已达标** | 顶栏 `button` 数量为 **4**，面包屑改为非按钮文本 |
| D-12 | 笔记正文起点未达约 120px | **轻微未达** | 1440×800 首段顶部实测 **y=164px**（上一轮 194px，已改善 30px） |
| D-13 | 图谱缺摘要/双击 | **已实现** | 选中节点右侧摘要含连接/反链/字数/标签/摘要与「打开笔记」「居中聚焦」；双击居中 |
| D-14 | 非法快照静默覆盖 | **已修复** | 损坏 JSON 与 `version:2` 均出现 `role=alert` 提示；原文写入 `flatsical:v1:corrupt`，可「导出原始快照」且内容逐字一致 |
| D-15 | 单 JS chunk 562.76 kB | **已修复** | 主包 249.45 kB；画布/导图/图谱/vault 拆分；慢网切换显示「正在载入视图…」并在 458ms 内完成 |

### 5.2 P1 关键链路回归

| 项 | 结论 | 证据 |
| --- | --- | --- |
| P1-1 命令面板 | 通过 | Ctrl+K → 输入「主验收」→ Enter 打开笔记；Esc 可关 |
| P1-3 `/` 菜单与双链预览 | 通过 | `/` 菜单 7 项可键盘插入；双链 hover 300ms 出现标题 + 摘要 + 反链数 |
| P1-6 导图撤销 | 通过 | Delete 主题 3→2，Toast 撤销后恢复 3/3；三节点布局无重叠 |
| P1-7 响应式 | 通过（有缺陷） | 600/768 四视图均无横向滚动；600 底部标签栏 56px；但检查器遮罩会挡住导航（D-16） |
| 数据/导入导出 | 通过 | 见第 7 节 |

---

## 6. 新缺陷列表

级别定义：**阻塞** = 无法使用/数据丢失；**严重** = 核心验收项失败；**一般** = 可绕过或明显体验/规范问题；**轻微** = 打磨项。

| ID | 级别 | 缺陷 | 复现步骤 | 预期 | 实际 |
| --- | --- | --- | --- | --- | --- |
| **D-16** | **一般** | <1024px 检查器遮罩挡住 Rail/底部标签栏 | 1. 视口设为 768×800 或 600×800；2. 进入思维导图（检查器默认展开）；3. 点 Rail 的「关系图谱」或底部标签 | 切换视图 | 命中元素为 `.inspector-scrim`（z-index 29，Rail 为 20），只关闭检查器，视图不变；600px 下底部标签栏视觉可见但点击被吞 |
| **D-17** | **一般** | 无导图数据时窄屏只有遮罩、没有抽屉 | 1. Vault 的 `mindmaps: []`；2. 600/768px 进入思维导图 | 不显示遮罩，或显示空状态抽屉 | 整屏变灰、内容不可点击；`MindMapModule` 空状态提前 return，不渲染 `MindMapInspector`，但 `AppShell` 仍按 `inspectorOpen.mindmap` 渲染遮罩 |
| **D-18** | **一般** | 默认「分栏」模式打印重复/裁切正文 | 1. 打开笔记保持默认「分栏」；2. Ctrl+P 或 Playwright `page.pdf()`；3. 查看打印预览/PDF | 只输出一份完整正文 | 同时打印 textarea 原始 Markdown 与渲染预览；textarea 高 53px，原始正文被裁切；实际 PDF 只剩标题与 `## 小节`，正文缺失。切到「阅读」模式才正常 |
| **D-19** | **一般** | 强调色「森林绿」浅色对比度不足 | 1. 浅色主题；2. 强调色选「森林绿」；3. 打开带 `#标签` 的笔记并运行 axe | 小字 ≥4.5:1 | `.chip-accent` 4.13/4.40:1，`[aria-current="page"]` 4.13:1，共 4 个节点；其余 5 套强调色与深色森林绿均 0 违规 |
| **D-20** | 轻微 | Markdown 导入同名文件夹不合并 | 1. 已有文件夹「文件夹甲」；2. 导入 frontmatter `folder: 文件夹甲` 的 md；3. 确认导入 | 合并到现有文件夹或生成「文件夹甲 2」 | 新增第二个同名文件夹「文件夹甲」（`folder_import_*`），重复导入会继续增加；数据仍有效 |
| **D-21** | 轻微 | 导图缩放按钮可访问名称与可见文本不一致 | 导图视图运行 axe | 名称包含可见百分比 | `.zoom-value` 的 `aria-label="重置为 100%"`，可见文本为当前百分比，报 `label-content-name-mismatch`（WCAG 2.5.3） |
| **D-22** | **一般** | 开合检查器/调整窗口会重置画布视口 | 1. 画布平移/缩放到任意位置；2. 点「展开面板」；3. 观察画布并读 `flatsical:prefs.canvasViewports` | 保持当前平移/缩放，或仅在内容被裁切时适配 | transform 由 `translate(-156,46.8) scale(0.96)` 变为 `translate(22,242.4) scale(0.68)`，并把 fit 后的视口写回偏好，用户原位置丢失 |
| **D-23** | 轻微 | 密度模式未达「多显示 20%」 | 1. 1200×600、80 篇笔记；2. 切换舒适→紧凑；3. 数可见行 | 约 +20% | 13→15 行（+15.4%），scrollHeight −9.9% |
| **D-24** | 轻微 | 笔记正文起点仍高于目标 | 1440×800 阅读模式量首段 y | 约 120px | 实测 164px（较上轮 194px 改善） |

---

## 7. 数据兼容与持久化专项

### 7.1 通过项

- **`flatsical:v1` 结构不变**：顶层键仍为 `data / activeNoteId / activeCanvasId / activeMindMapId / view`；`data` 为 `version / folders / notes / canvases / mindmaps`；节点、连线（含 `edges.label`）字段未变。
- **UI 偏好隔离**：`flatsical:prefs` 仅含 `theme / sidebarOpen / inspectorOpen / expandedFolderIds / mindmapDirection / density / accent / sidebarWidth / inspectorWidth / canvasViewports / noteScroll`，不含任何笔记/画布数据。
- **旧快照兼容**：缺少 `mindmaps`、`activeMindMapId` 的快照可加载，笔记正常显示；⌘S 后写回的 `mindmaps` 为 `[]`，无告警。
- **非法快照**：损坏 JSON 与 `version:2` 都触发 `role=alert`；原文完整写入 `flatsical:v1:corrupt`；「导出原始快照」下载内容与原字符串逐字一致；载入示例数据不崩溃。
- **prefs 异常**：`flatsical:prefs` 为非法 JSON 时回退默认主题/蓝强调色/舒适密度，侧栏 248px，无崩溃；宽度越界在读取时 clamp 到 200–360 / 240–400。
- **导出 JSON**：顶层 `version/folders/notes/canvases/mindmaps` 完整，与内存数据一致。
- **导出 ZIP**：包含 `notes/`（6）、`canvases/`（1）、`mindmaps/`（1）、`flatsical-vault.json`、`README.md`；frontmatter 仍为 `id/title/folder/tags/created/updated`；ZIP 内 JSON 与单独导出的 JSON **深度相等**。
- **导入覆盖**：JSON/ZIP 完整快照先展示覆盖警告，确认后整体替换；MD 合并导入 frontmatter 标题/标签保留。
- **冲突策略**：保留两者 6→9 篇；跳过同名 6→7 篇且原正文不变；覆盖同名 6→7 篇且正文替换为导入内容。
- **刷新持久化**：笔记正文、视图、主题、强调色、侧栏宽度、检查器状态、画布视口、笔记滚动位置均保持。
- **容量控制**：视口记忆最多 24 条、笔记滚动 80 条，避免偏好无限增长。
- **受保护文件**：`src/types.ts` 零 diff；`vault.ts` 仅移动辅助函数并 re-export，ZIP/JSON 导出格式未变。

### 7.2 风险

- 非法快照只有 **一个** `flatsical:v1:corrupt` 槽位，连续两次损坏会覆盖前一次备份。
- 未测试真实 localStorage 配额耗尽、超大知识库（数千笔记/大画布）与多标签页并发写入。
- MD 导入未做文件夹按名合并（D-20），长期重复导入会产生同名文件夹。

---

## 8. 本轮新增风险专项

| 风险 | 结论 | 说明 |
| --- | --- | --- |
| 懒加载视图切换 | **可用** | 慢网（200 KB/s、300ms 延迟）下点击画布出现 `role=status`「正在载入视图…」，458ms 内渲染出节点；本地缓存命中的切换无等待 |
| 空闲预取 | **有代价** | 900ms 后无条件预取 Canvas/Graph/MindMap 三个 chunk；首屏阻塞 JS 虽降至 423.34 kB，但约 1s 后总下载量回到约 583.71 kB（187.19 gzip）。低端/计量网络建议改为 `requestIdleCallback` 或进入相关视图前预取（R-01） |
| 主包体积与首屏 | **改善** | index 249.45 kB（79.86 gzip），首屏 FCP 112ms（本地 preview），无 500 kB 警告；仍保留 173.89 kB 的 MarkdownPreview 在首屏链路 |
| 导入覆盖与文件夹合并 | **覆盖正确，文件夹有缺陷** | 覆盖/跳过/保留策略均正确；同名文件夹重复创建（D-20） |
| 视口/滚动/面板宽度持久化 | **通过，但有副作用** | 三者均能恢复；开合面板会 fitView 并覆盖记忆（D-22） |
| 打印隐藏外壳 | **阅读模式通过** | Rail/侧栏/顶栏/工具条/缩放/小地图均隐藏；深色打印黑字白底；分栏模式失败（D-18） |
| reduce-motion 下交互 | **通过** | 动画/过渡近似为 0，菜单、检查器、节点选择、双击编辑、删除撤销均可用 |
| 无损数据模型 | **通过** | 未改 `VaultData`，未改 ZIP/JSON 导出格式 |

---

## 9. 性能与视觉观察

- 首屏（本地 preview）：DCL 44ms、load 45ms、FCP 112ms。
- 慢网懒加载：加载态可见，画布 458ms 完成渲染，未出现空白页或错误。
- 40 节点画布：小地图、跳转、缩放到选中、拖动/滚轮/缩放均流畅；未做精确 long task 统计。
- 视觉：外壳、排版、双主题、导图色条、图谱摘要与图例整体成立；主要视觉问题是窄屏遮罩（D-16/D-17）与打印分栏（D-18）。
- 1440 笔记正文 720px 居中、反链在文末；600px 单栏编辑与底部标签栏正常；600/768 四视图无横向滚动。

### 关键截图

| 说明 | 截图 |
| --- | --- |
| 笔记 1440（分栏、720 正文） | ![notes-1440](acceptance-artifacts-p2/p2-notes-1440.png) |
| 笔记深色 | ![notes-dark](acceptance-artifacts-p2/p2-notes-dark.png) |
| 笔记 600（底部标签栏） | ![notes-600](acceptance-artifacts-p2/p2-notes-600.png) |
| 画布 40 节点 + 小地图 | ![canvas-minimap](acceptance-artifacts-p2/p2-canvas-minimap.png) |
| 缩放到选中 | ![zoom-selection](acceptance-artifacts-p2/p2-canvas-zoom-selection.png) |
| 画布模板空状态 | ![templates](acceptance-artifacts-p2/p2-canvas-templates.png) |
| 模板应用结果 | ![template-applied](acceptance-artifacts-p2/p2-canvas-template-applied.png) |
| 画布删除撤销 Toast | ![canvas-undo](acceptance-artifacts-p2/p2-canvas-undo-toast.png) |
| 窗口缩到 768 后自动适配 | ![canvas-768](acceptance-artifacts-p2/p2-canvas-768.png) |
| 开合面板后视口被重置（D-22） | ![panel-reset](acceptance-artifacts-p2/p2-canvas-panel-reset.png) |
| 快捷键面板 | ![shortcuts](acceptance-artifacts-p2/p2-shortcuts.png) |
| 紧凑密度（600 高，15 行） | ![density](acceptance-artifacts-p2/p2-density-compact-rows.png) |
| 阅读模式打印（干净） | ![print-notes](acceptance-artifacts-p2/p2-print-notes.png) |
| 深色主题打印（黑字白底） | ![print-dark](acceptance-artifacts-p2/p2-print-dark.png) |
| 分栏打印重复/裁切（D-18，A4 宽度） | ![print-split](acceptance-artifacts-p2/p2-print-split-794.png) |
| 图谱按文件夹着色 | ![graph-colors](acceptance-artifacts-p2/p2-graph-folder-colors.png) |
| 图谱双击居中 + 摘要 | ![graph-dblclick](acceptance-artifacts-p2/p2-graph-doubleclick.png) |
| 导入向导（文件树/统计/冲突） | ![import-wizard](acceptance-artifacts-p2/p2-import-wizard.png) |
| 导入后同名文件夹重复（D-20） | ![import-conflict](acceptance-artifacts-p2/p2-import-conflict.png) |
| 非法快照提示 + 导出原始快照 | ![corrupt](acceptance-artifacts-p2/p2-corrupt-alert.png) |
| 600 图谱响应式 | ![responsive-600](acceptance-artifacts-p2/p2-responsive-600.png) |
| 768 导图检查器遮罩挡住 Rail（D-16） | ![mindmap-768](acceptance-artifacts-p2/p2-768-mindmap-inspector.png) |
| 600 导图抽屉与底部标签栏（点击被遮罩拦截） | ![mindmap-600](acceptance-artifacts-p2/p2-mindmap-600-inspector.png) |
| 知识库空状态 | ![empty-notes](acceptance-artifacts-p2/p2-empty-notes.png) |
| 慢网懒加载 | ![lazy](acceptance-artifacts-p2/p2-lazy-slow.png) |
| 紫罗兰深色 | ![violet](acceptance-artifacts-p2/p2-violet-dark.png) |

---

## 10. 未覆盖 / 无法验证的风险

1. **浏览器覆盖**：仅 Chrome 157 headless；Firefox/Safari 的 `print`、pointer capture、HTML5 拖拽、IME 未验证。
2. **真实设备**：无真实触屏/触控板/iPad；44px 为静态量取，未做真机点击热区验证。
3. **读屏软件**：仅 axe 静态扫描，未用 VoiceOver/NVDA 验证播报顺序；D-21 为 axe 结果。
4. **打印**：用 `emulateMedia('print')` + `page.pdf()` 验证，未在 macOS/Windows 真实打印对话框、不同纸张与缩放比例下核对。
5. **大数据**：未测数千笔记、1000+ 节点图谱、超大画布、localStorage 真实配额耗尽；40 节点画布与 80 篇笔记为合成数据。
6. **多标签页/多窗口**：产品无同步，未验证并发写覆盖。
7. **全键盘树操作**：未完整只用键盘走通「新建文件夹→移动→重命名→删除」；长按菜单未在真机验证。
8. **像素级视觉**：未与 `prototype/` 做逐像素 diff，以截图与量取为主。
9. **仓库内无 E2E**：所有浏览器脚本在仓库外，CI 无法复现本次回归；新增 63 个单测仍只覆盖 lib/store。
10. **P2-2 三模板**：仅实点「便签墙」；流程图为单测覆盖，画布×笔记在无笔记时禁用逻辑未做浏览器点击验证。
11. **D-20 文件夹重复**：仅验证 MD 导入路径，ZIP/Markdown 组合导入未穷举。
12. **prefs 限额**：24/80 条截断逻辑只做代码核对，未构造超量数据实测。

---

## 11. 发布建议

### 11.1 建议

**不建议当前状态无条件发布**；作为 P2 加固版，**修完以下 4 项后可以发布**：

| 优先级 | 项 | 理由 |
| --- | --- | --- |
| P0（发布前必修） | D-18 分栏打印 | P2-6 验收项直接失败，用户导出 PDF 会丢正文 |
| P0（发布前必修） | D-16 / D-17 窄屏遮罩 | 移动端主视图切换被拦截、空导图整屏变灰，属明显可用性回归 |
| P1（建议同批） | D-19 森林绿对比度 | 破坏 P0-1 既定的 4.5:1 门槛；一行令牌调整即可 |
| P1（建议同批） | D-22 视口重置 | 每次开合面板都丢失画布位置，影响 P2-3「工作区记忆」的信任感 |
| P2（可后续） | D-20 文件夹重复 | 数据有效，但长期使用会产生同名文件夹 |
| P3（可后续） | D-21 / D-23 / D-24 | 轻微 a11y/打磨项 |

### 11.2 依据

- **数据安全通过**：`VaultData`、ZIP/JSON/MD 导出格式未变；非法快照、旧快照、prefs 损坏均有兜底；导入三策略结果正确。
- **P0/P1 主链路通过**：图谱点击/键盘、笔记 Tab、双主题对比度、撤销 Toast、空状态、600px 触控、resize 适配均已修复。
- **P2 整体完成度高**：10 项中 8 项通过；剩余问题集中在打印、移动端遮罩和一个强调色的 a11y，不涉及数据丢失。
- **修复成本低、回归面明确**：D-16/D-17/D-18/D-19 均为局部 CSS/条件渲染问题；修完重跑本报告第 4/5 节脚本即可确认。

---

## 12. 可复现性

- 干净副本：`git clone /workspace/Flatsical-nt3galzg /tmp/p2verify/repo && git apply <patch>`
- 构建/测试：`npm ci && npm run build && npm run test`
- 浏览器脚本（仓库外）：`/tmp/qa-tools/t1-core.js`、`t2-canvas.js`、`t3-data.js`、`t4-regression.js`、`t5-edge.js`、`t6-accent.js`、`t7-mindmap-inspector.js`、`t8-print-split.js`、`t9-touch.js`、`t10-data.js`
- 结果 JSON：`acceptance-artifacts-p2/t1-results.json` … `t6-results.json`
- 打印证据：`acceptance-artifacts-p2/p2-print-split-794.png`；另在 `/tmp/qa-tools/artifacts/print-split.pdf`、`print-preview.pdf` 生成实际 PDF，前者正文缺失、后者完整。

本次验收未修改产品代码，未提交、未推送任何 git 变更；工作区 `main` @ `cb1d24d` 保持干净，仅新增本报告与 `acceptance-artifacts-p2/` 未跟踪文件。
