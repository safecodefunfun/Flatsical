# Whimsical 无限画布逆向分析

- 分析日期：2026-12-14
- 分析对象：本机 Whimsical Linux 桌面端 `2026.15.3`，以及其加载的 `whimsical.com` 前端
- 分析工具：REA MCP / `rea-agents@6.7.0`（207 个 MCP 工具）、CDP 只读检查、静态语法与调用关系分析
- 结论范围：桌面外壳、画布渲染架构、视口与缩放模型、交互入口、Flatsical 可借鉴的优化路线
- 证据等级：**已观察**（REA/CDP 直接返回）、**静态确认**（发布包中的代码与默认值）、**推断**（由代码结构得出，尚未做完整动态验证）

> 本报告描述可互操作的行为与独立实现思路，不包含 Whimsical 的原始源码、文档正文、账号标识、Cookie、令牌或私人数据。不要把下载的发布包、source map 或运行时抓取直接提交到公开仓库。

## 1. 执行摘要

Whimsical 的桌面端并不是把完整编辑器打包在 `app.asar` 中。它是一个带受信源校验的 Electron 外壳，真正的工作区与画布从 `https://whimsical.com` 远程加载。

画布渲染的核心不是“每次把全部对象画到一个大 Canvas 上”，而是一个**视口驱动的分层 2D 渲染器**：

1. 将世界坐标划分为 `2048 × 2048` 逻辑像素的瓦片。
2. 根据视口和缩放计算可见瓦片网格，再扩展为约 `2` 倍视口的预热区域。
3. 瓦片保存绘制操作列表（sprites/ops），支持脏标记、按需重绘和视口裁剪。
4. 使用可复用的 `OffscreenCanvas` 缓存已绘制瓦片；默认最多缓存 `1024` 块。
5. 高像素倍率下可切换为直接绘制，并依据本机 Canvas 基准测试结果，在“缓存瓦片”和“直接绘制”之间动态升降级。
6. 主 Canvas 按 `devicePixelRatio` 设置实际像素尺寸，再通过 `scale/translate` 合成瓦片。
7. 缩放以一个正数 `zoom` 和视口偏移为核心；围绕锚点缩放时，保持锚点下的世界坐标不变。
8. 小地图按完整内容边界计算缩放，并用独立的低成本渲染循环绘制对象概览和当前视口框。

这些机制适合作为 Flatsical 超大画布优化的参考，但**不建议立刻把现有 React/SVG 节点全部重写为 Canvas**。应先完成视口裁剪、空间索引、缩放期间降级和渲染批处理，再根据性能测量决定是否引入瓦片层。

## 2. 分析环境与可复核证据

### 2.1 桌面端身份

REA `open_binary` 对 `/opt/Whimsical/resources/app.asar` 的观察：

| 字段 | 值 |
| --- | --- |
| 格式 | `asar` |
| SHA-256 | `92d37a3d9c4f0543a2fe4c11af54b18aa2cf061100ad3115f8f9348d27d09780` |
| 包名 | `whimsical` |
| 版本 | `2026.15.3` |
| Electron | `43.8.1`（CDP User-Agent 观察） |
| Chromium | `150.0.7871.250`（CDP 观察） |
| 入口 | `build/main.js` |
| preload | `build/preload.js` |

`package.json` 声明的运行时依赖只有 `@electron/fuses`、`@todesktop/runtime`、`electron-log` 和 `electron-store`，没有画布框架或本地文档数据库。

### 2.2 REA 实际完成的工作

- 通过 stdio 启动 REA MCP，并完成 `initialize` 与 `tools/list`。
- 调用 `open_binary` 识别 ASAR。
- 调用 `analyze_javascript_application` 对 ASAR 做不执行代码的静态图分析：
  - 相关文件 `1,019` 个；
  - 解析 JavaScript `708` 个；
  - AST 访问节点 `438,150` 个；
  - Electron 窗口 `2` 个；
  - preload 入口 `1` 个；
  - context bridge API `1` 个，暴露成员 `29` 个。
- 调用 `inspect_web_page` 获取脚本清单、页面结构和资源信息。
- 结合本地提取的 `build/main.js`、`build/preload.js` 做定向代码追踪。

REA 的全量语义图存在显式上限，应用图和语义图均为 `partial`。因此本报告只引用经过回查的具体代码位置，不把“图中未出现”解释为“功能不存在”。

### 2.3 当前前端资源

运行时观察到的主要画布相关包：

| 文件 | 字节数 | SHA-256（前 16 位） |
| --- | ---: | --- |
| `app.main-B10YNHCi.js` | 5,310,390 | `16733e3d6487d42f` |
| `guests-C1yuCwba.js` | 5,802,097 | `d23dcb8a0293e6aa` |
| `defineProperty-DmKMMLxS.js` | 2,338,272 | `84ba166b9f1f8990` |
| `highlight-Dt7G_2eL.js` | 1,556,858 | `d141a325ae399119` |
| `notifications-BcBDGOv7.js` | 3,984,235 | `75643c8816f40dec` |
| `views-BsgjTUT_.js` | 240,210 | `9f83d1ad99286e95` |

完整哈希、公开 URL 和代码锚点见 [证据清单](./whimsical-infinite-canvas-evidence.json)。这些哈希只对应本次分析的版本，不能用于断言后续版本仍有相同实现。

## 3. 桌面外壳与安全边界

### 3.1 远程入口

`build/main.js` 中可确认：

- 生产环境基础 URL 为 `https://whimsical.com`；开发包使用 `https://whi.dev:4443`。
- 已登录时主路径为 `<baseUrl>/a?window-id=...`，未登录时为 `<baseUrl>/login?window-id=...`。
- 实际工作区也可导航到 `/workspace...` 路径。
- 新窗口通过 `new-tab` 等路由和窗口边界状态管理。
- 页面导航与新窗口处理限制为受信 HTTP(S) 源，并存在白名单判断。

因此，无限画布的主要实现应到远程前端而不是 Electron 原生可执行文件中寻找。

### 3.2 preload 并非对所有页面开放

`build/preload.js` 从启动参数读取 `--whimsical-trusted-origin=`，只有 `location.origin` 与该值完全一致时才调用 `contextBridge.exposeInMainWorld("electronApi", ...)`。

暴露的 29 个成员主要覆盖：

- 窗口：全屏状态、界面缩放、新窗口、外部浏览器；
- 菜单与原生动作：菜单事件、菜单元数据、触控反馈、页面截图；
- 更新：检查结果、下载状态、重启安装；
- 账号：OAuth 数据回传、登录错误、用户状态；
- 同步：同步状态、关闭前确认、Dock/徽标；
- 导航：导航就绪、打开 Whimsical URL、URL 响应；
- MCP 客户端：检测与安装。

**没有观察到任意文件读写、任意命令执行或通用 Node 能力通过该 API 暴露给渲染页。** 这里只陈述本次静态观察，不构成完整安全审计。

## 4. 无限画布的坐标与视口模型

### 4.1 两套坐标

独立实现时至少需要区分：

- **世界坐标**：节点 `x/y/width/height`、连线端点和内容边界，不随相机变化。
- **屏幕/容器坐标**：指针位置、DOM 矩形、可见区域和瓦片索引。

Flatsical 当前采用常见仿射变换：

```text
screenX = worldX * scale + translateX
screenY = worldY * scale + translateY

worldX = (screenX - translateX) / scale
worldY = (screenY - translateY) / scale
```

Whimsical 的压缩代码使用 `zoom`、视口位置、容器尺寸等字段；其 UI 百分比显示为 `100 / zoom`，预设值 `2 / 1.43 / 1 / 0.66 / 0.5` 分别对应约 `50% / 70% / 100% / 150% / 200%`。因此这里的 `zoom` 更接近“缩放除数”，不能直接等同于 Flatsical 的 `scale`。

为避免混淆，Flatsical 后续代码应继续只使用明确的 `scale`：`scale = 1` 表示 100%。

### 4.2 围绕指针缩放

Whimsical 的 `SZa` / `xZa` 代码体现了锚点保持公式。用更直观的 `scale` 表示：

```text
world = (anchorScreen - oldTranslate) / oldScale
newTranslate = anchorScreen - world * newScale
```

等价的增量形式：

```text
newTranslate = anchorScreen
             - (anchorScreen - oldTranslate) * (newScale / oldScale)
```

Flatsical 的 `CanvasStage.tsx` 已在 wheel 和按钮缩放中使用这一模型，应保留。

### 4.3 缩放范围与适配

渲染器默认配置中直接可见：

```text
minScale = 0.01
maxScale = 4
```

这是**通用渲染层默认值**，不能直接等同于产品 UI 对所有文档开放的缩放范围。

产品界面中观察到：

- `+` / `=` 放大；
- `-` 缩小；
- `0` 或 `Cmd/Ctrl+0` 重置缩放；
- `1` 适配全部内容；
- `2` 适配当前选择；
- 菜单还提供 `50% / 70% / 100% / 150% / 200%`。

适配内容的另一段代码使用：

```text
scale = min(
  (viewportWidth  - 2 * padding) / contentWidth,
  (viewportHeight - 2 * padding) / contentHeight
)
```

并将内容中心与视口中心对齐。小地图也采用相同的“可用尺寸 / 内容尺寸”取最小比例思路。

## 5. 渲染架构：分层、瓦片与按需绘制

### 5.1 已确认的默认配置

`guests-C1yuCwba.js` 中瓦片渲染器默认对象：

```text
tiled = true
tileSize = 2048
minTileSize = 128
forceDirectDrawScaleThreshold = 0.5
maxCachedTiles = 1024
warmViewportRatio = 2
rebalanceInterval = 500
delayedDirtyRedraw = false
```

通用渲染循环另有：

```text
redrawDelayTicks = 3
redrawBudget = 10 ms
fontLoadTimeoutMs = 500
autoResize = true
```

这些是默认值，运行时可由上层配置覆盖。

### 5.2 瓦片索引与空间范围

每个瓦片以 `"x,y"` 字符串为键，保存：

- 整数网格坐标 `pos`；
- 世界坐标矩形 `rect = { x: tx * tileSize, y: ty * tileSize, width: tileSize, height: tileSize }`；
- 待绘制的 `sprites`；
- `dirty`、`direct`、`needsReestimate`；
- 绘制成本估计 `drawCostMs` / `estimatedCostUs`；
- 可选的 `canvas`、`ctx`、`adjustedPixelScale` 和 `bleedPx`。

给定世界矩形后，网格范围为：

```text
minX = floor(rect.x / tileSize)
minY = floor(rect.y / tileSize)
maxX = floor((rect.x + rect.width) / tileSize)
maxY = floor((rect.y + rect.height) / tileSize)
```

视口变化时：

1. 由 `viewportRect`、`viewportScale`、CSS 尺寸和 DPR 计算 `visibleTileGrid`。
2. 若 `warmViewportRatio > 1`，向四周扩展 `ceil((ratio - 1) * count / 2)` 个瓦片，形成 `warmTileGrid`。
3. 若目标网格中的瓦片数少于现有瓦片总数，就按网格坐标遍历；否则遍历瓦片 Map 并测试是否在网格内。这是在避免“遍历所有缓存”和“遍历所有格子”中更贵的一种。
4. 只对可见/预热范围内的脏瓦片执行重绘。

### 5.3 瓦片缓存池与边缘 bleed

缓存 Canvas 不是每次新建：

- 相同尺寸的 Canvas 放入 `offscreenCanvasPool`；
- 取出后调用 `resetTransform()`；
- 尺寸变化时清空池；
- Canvas 上下文丢失时删除缓存引用、减少计数并标记 dirty；
- 瓦片缓存默认增加 `2px` bleed，绘制时裁剪掉边缘，以减少缩放拼接缝隙。

瓦片的实际后备像素尺寸并不始终等于 `2048`：

```text
canvasSize = clamp(
  round(tileSize * pixelScale),
  minTileSize,
  round(tileSize * forceDirectDrawScaleThreshold * max(devicePixelRatio, 1e-6))
)
adjustedPixelScale = canvasSize / tileSize
```

因此应把 `2048` 理解为世界空间中的逻辑瓦片大小，而不是每块固定占用 `2048 × 2048` 显存。

### 5.4 缓存与直接绘制的动态选择

代码中 `pixelScale / devicePixelRatio > forceDirectDrawScaleThreshold` 时倾向直接绘制；否则使用缓存。

缓存再平衡每 `500ms` 可触发一次：

1. 根据绘制操作估算每块瓦片的 CPU 成本；
2. 按估计成本排序；
3. 结合 `maxCachedTiles` 决定缓存或直接绘制；
4. 对高成本瓦片优先缓存，对接近简单合成成本的瓦片降级为直接绘制；
5. 通过 `dirty` 和 `scheduleComposite()` 驱动更新。

成本基准包含矩形、文本、路径、图片、裁剪、阴影和瓦片合成等操作。结果以 `unidraw-calibration` 为键保存在 `localStorage`，并绑定：

- `version`；
- `userAgent`；
- `devicePixelRatio`。

环境变化后缓存结果会失效。

### 5.5 帧预算与渐进重绘

渲染器不是每帧同步重绘全部内容，而是：

- 使用 `requestAnimationFrame` 让出主线程；
- 用 `redrawBudget` 限制单轮绘制耗时；
- 未完成时返回 `Partial`，下一帧继续；
- 视口或像素倍率变化时重置已重绘计数；
- 图片加载、字体加载会触发对应瓦片失效；
- 合成阶段优先 `drawImage(cachedTile)`，缓存不可用时才回放绘制操作。

这意味着“平移/缩放时保持响应”与“静止后逐步恢复清晰”是设计的一部分。

### 5.6 多图层与对象裁剪

渲染状态中存在 `layers`、`predraw`、`composite` 等结构；对象绘制前会按视口做可见性判断。瓦片只保存与其空间范围相关的 sprites，而不是每个对象都在每块瓦片里完整绘制。

合理的独立分层方式是：

1. 背景网格；
2. 连线；
3. 节点/形状；
4. 文本与图片；
5. 选择框、锚点、拖拽预览；
6. 多人光标、评论等覆盖层；
7. 小地图与 HUD（不参与世界变换）。

具体层数及每层职责未在本次运行时完整验证，以上仅作为实现建议，不声称与 Whimsical 完全一致。

## 6. 交互与产品行为

### 6.1 已从界面字符串和处理器引用确认

- 空白区域平移；
- 滚轮/触控板缩放；
- 空格或抓手模式参与平移；
- 框选、Shift 多选；
- 双击空白创建对象；
- 双击节点编辑；
- 拖拽、缩放、连线；
- 复制、粘贴、删除、撤销、重做；
- 吸附网格开关；
- 适应内容、适应选择、实际大小；
- 小地图及当前视口矩形；
- 缩放时显示比例；
- 演示/评论/协作指针等模式。

本次没有完整验证触控板 pinch、惯性、空格按住时的光标变化和具体手势优先级，不应把它们写成已复刻结论。

### 6.2 小地图

小地图实现包含：

- 独立的 `drawTileOverview` / `drawOverview` 类低成本绘制路径；
- 默认 `updateInterval = 250ms`；
- `redrawBudget = 2ms`；
- 按内容边界和 padding 计算 overview scale；
- 单独的 `viewportRectElements` 表示当前视口；
- 点击/导航回调用于跳转视口。

因此小地图不应复用主画布的高成本节点渲染。

## 7. 数据、协同与持久化的边界

静态包中可以确认存在 WebSocket、CRDT/Yjs 相关字符串、IndexedDB 与同步状态接口，但本次没有取得可验证的文档操作协议或消息序列。

所以不能据此声称：

- 它一定使用 Yjs 作为唯一文档模型；
- 已还原其操作转换/冲突解决算法；
- 已还原私有 API、二进制编码或鉴权流程；
- 本地存储格式可直接兼容。

Flatsical 是本地优先应用，无需照搬协同协议。若未来加入协同，应独立设计明确的文档 schema、操作日志和冲突解决策略，而不是依赖私有接口。

## 8. 对 Flatsical 的差距评估

本次对照的是当前工作区中的 `CanvasStage.tsx` 与 `geometry.ts`；该文件在分析时有未提交修改，因此这里是架构建议，不代表某个已提交版本的固定状态。

### 8.1 已经具备

- 世界坐标与屏幕坐标转换；
- 指针锚定 wheel 缩放；
- 以视口中心进行按钮缩放；
- 内容边界与 fit-to-view；
- 节点、连线、选择和拖拽；
- 背景网格随 transform 变化；
- localStorage 自动保存；
- 画布与笔记关联。

### 8.2 主要差距

当前 JSX 直接遍历 `canvas.edges` 和 `canvas.nodes`，没有看到空间索引或视口剔除；所有节点位于同一个 CSS transform 世界层。节点一多，成本会来自：

- 不可见节点仍创建 React/DOM；
- 任意节点更新导致较大范围重渲染；
- 缩放时所有文本、边框、锚点和阴影一起变换；
- 连线路径每次重新计算；
- `nodesBounds` 每次适配都遍历全部节点；
- localStorage 全量快照随文档增大；
- 缩略图与主画布可能重复渲染完整内容。

## 9. 推荐实施路线

### P0：先量化，避免过早重写

记录 100 / 500 / 1,000 / 5,000 节点下的：

- `nodes` 与 `edges` DOM 数量；
- 首次打开耗时；
- 平移/缩放帧时间与长任务；
- 拖拽时的 React render 次数；
- localStorage 写入耗时与快照大小。

若没有明显性能问题，不必引入 Canvas。

### P1：保留 React/SVG，先做视口裁剪

1. 根据当前 `translate/scale/viewport` 计算可见世界矩形。
2. 为节点建立均匀网格空间索引；节点移动时更新网格。
3. 只渲染可见矩形加 `overscan` 内的节点及与矩形相交的边。
4. 选中、拖拽、正在编辑和连线预览对象始终保留。
5. 边的可见性同时考虑两端点和贝塞尔包围盒，避免长连线被错误剔除。
6. 将 transform 状态与文档数据状态分离；平移/缩放尽量直接更新 CSS 变量或 transform，避免每帧重渲染整个节点列表。

验收：平移时 DOM 数量与可见对象同量级；缩放锚点不变；长连线、选择和编辑状态不丢失。

### P2：降低每帧计算与 React 开销

- 用 `React.memo` 隔离单个节点，props 只传稳定回调和必要字段；
- 拖动期间直接修改被拖节点的 transform，结束后一次性提交文档位置；
- 缓存边的几何计算，按节点版本/位置失效；
- 对静态文本使用 `content-visibility` 或等价的渲染跳过策略；
- 缩放过程中隐藏锚点、手柄、复杂阴影和完整文本细节，结束后恢复；
- 使用 `requestAnimationFrame` 合并 wheel/pointer 事件；
- 将背景网格位置更新与节点世界 transform 合并，避免额外布局。

### P3：缩略图和小地图独立渲染

- 缩略图只绘制简化矩形与连线路径，不挂载文本编辑器和交互控件；
- 小地图使用单独的 Canvas/SVG 视图，限制更新频率；
- 视口框由相机状态直接计算，不遍历节点。

### P4：只有 P1–P3 仍不足时，再引入瓦片 Canvas

适合的触发条件是：数千节点、大量图片/复杂路径、DOM 合成成为明确瓶颈。

独立实现可采用简化版策略：

```text
逻辑瓦片大小：先从 512 或 1024 开始压测，不照搬 2048
预热范围：1.5–2 倍视口
缓存上限：按设备内存与实测设置，而不是固定 1024
重绘预算：8–12 ms/帧
每块瓦片：dirty、sprites、canvas、lastScale、lastDpr
合成：主 Canvas 或独立图层 drawImage
降级：高缩放/交互中直接绘制简化内容，静止后重绘清晰瓦片
```

不必第一版就实现基于本机基准测试的成本排序；先做 LRU 与可见性优先级即可。

### P5：持久化优化

当单画布达到较大规模时，再考虑：

- 按画布拆分存储键；
- 防抖与空闲时写入；
- 只保存文档数据，不保存相机以外的临时 UI 状态；
- 使用 IndexedDB 保存图片/快照，localStorage 只保留轻量索引；
- 导入导出继续保持可读 Markdown/JSON。

## 10. 本次未完成的验证

以下项目没有足够证据，不能作为确定结论：

1. **具体文档内的完整交互验证未完成。** 工作区首页观察成功；打开一个现有文档后，`items.get` 返回 200、脚本无异常，但界面长期停留在 Loading，未出现 Canvas。未获得实时相机数值，因此没有声称实测其平移惯性、缩放曲线或触摸手势。
2. **source map 未取得。** 页面声明的 `mapmaker.whimsical.net` 在当前网络下 DNS 解析失败，代理 TLS 握手也失败。函数名主要来自字符串、导出表和代码结构，除产品 UI 文案外，内部名称均不应视为 Whimsical 原始命名。
3. **协同协议未还原。** 没有导出私人消息、文档快照或 WebSocket 负载。
4. **默认值不等于线上最终配置。** 已确认的是发布包中的默认参数；远端实验配置、设备能力和文档类型可能覆盖它们。
5. **未进行绕过鉴权、付费限制或私有 API 访问。** 也未修改 Whimsical 文档数据。

## 11. 结论

Whimsical 无限画布的核心优势并不是“无限坐标”本身，而是把无限空间限制为当前视口内的少量工作：空间索引、瓦片化、缓存复用、脏标记、渐进重绘和交互期降级。

Flatsical 已具备正确的坐标变换和基本交互，下一步最高性价比的工作是**让渲染量跟随视口，而不是跟随文档总对象数**。这与 Whimsical 的架构方向一致，同时能保留现有 React 节点编辑、Markdown 关联和本地数据模型，避免不必要的整体重写。
