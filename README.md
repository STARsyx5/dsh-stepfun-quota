# StepFun 额度 / 用量（dsh-stepfun-quota）

DeepSeek Harness 的 StepFun Step Plan 侧栏挂件：在左侧栏用户区上方显示**两条百分比**——套餐总剩余，
以及 DeepSeek V4.1 Flash 的 10% 月度额度；同时标注峰谷时段，并可在设置页选择「新账号 / 老账号」。

> **安装**：在 DSH 侧栏打开 **插件 → 添加插件**，粘贴仓库地址
> `https://github.com/STARsyx5/dsh-stepfun-quota`，安装后点 **立即启用**。
> 命令行：`dsh plugin --profile <profile> add github:STARsyx5/dsh-stepfun-quota`。
> 完整步骤见 [安装](#安装)。

## 安装

**要求**：DSH `^0.3.0-rc.5`。

### 在 DSH 界面中安装（推荐）

1. 打开 DSH 左侧栏的 **插件 → 添加插件**（也可从下拉菜单选 **安装第三方插件**）。
2. 粘贴本仓库地址 `https://github.com/STARsyx5/dsh-stepfun-quota`，按提示完成安装。
3. 安装完成后点 **立即启用**；如果已关闭提示，在插件列表中找到 **StepFun 额度 / 用量** 并启用。
4. 打开 **设置 → StepFun 额度**，填写 Step API Key 并保存。额度卡片随后出现在侧栏用户区上方。

### 用命令行安装

`dsh plugin` 会把参数转发给 pnpm，必须用 `--profile` 指定要安装到的 profile：

```bash
dsh plugin --profile <profile> add github:STARsyx5/dsh-stepfun-quota
```

`<profile>` 换成目标 profile 名称（例如 `desktop`、`web`）。请确认 `dsh --version` 符合上面的版本要求；
若终端里的 DSH CLI 较旧（兼容性检查会拒绝安装），请改用 DSH 界面安装。

也可以从 [Releases](https://github.com/STARsyx5/dsh-stepfun-quota/releases/latest) 下载 `dsh-stepfun-quota.tgz`，
在 **添加插件** 里选择这个压缩包，或执行：

```bash
dsh plugin --profile <profile> add ./dsh-stepfun-quota.tgz
```

## 功能

- **总剩余**：StepFun 官方 `GET https://api.stepfun.com/step_plan/v1/usage` 的 subscription Credit 桶
- **DeepSeek 额度**：上限 = 套餐月度总额度 × 10%；默认按本机 DSH 账本 + 官方 Credit 价目现算，也可用官网显示的剩余百分比**预校对**，或在设置页切换**网页登录模式**直接用官网 Dashboard 的按模型用量
- **峰谷**：DeepSeek 永远有峰谷（法定节假日除外）；Step 5 新账号有峰谷；老账号的 Step 官方模型无峰谷，但 DeepSeek 仍有峰谷（设置页可选账号类型）
- **设置页**：接口密钥、模型连接、峰谷规则、额外节假日、DeepSeek 数据来源（本地估算 / 网页登录模式）、预校对、本机账本，按分组卡片呈现
- **模型连接**：保存 Key 后把 Step Plan 支持的对话模型写入 DSH 的 `llm-pi-ai` 路由（provider id: `stepfun-plan`）

## 界面预览

侧栏卡片（浅色 / 深色）：

![StepFun 额度卡片（浅色 / 深色）](docs/preview.png)

设置页：

![StepFun 额度设置页](docs/settings-preview.png)

> 预览图使用演示数据。

- 侧栏卡片突出**套餐剩余**与 **DeepSeek 剩余**两条百分比和进度条：StepFun 主色 `#00a9ff`，DeepSeek 蓝 `#4d6bfe`。
- 峰谷信息合并到一行，显示当前时段（低谷 / 高峰 / 周末 / 节假日）、剩余时间、下一档切换时间和进度条；DeepSeek 与 Step 5 档位一致时合并显示，不一致时分行展示。
- 卡片底部汇总今日 Credit 折算、缓存命中率与上次更新时间；点击卡片可手动刷新（带冷却与旋转反馈）。支持深色模式、窄侧栏、折叠态与 `prefers-reduced-motion`。
- 设置页按「接口密钥 / 模型连接」「账号类型 / 峰谷时段 / 额外节假日」「DeepSeek 数据来源 / 预校对 / 本机账本」分组：账号类型分段选择、滑动开关、双列账本统计、可折叠的模型详情、就地保存反馈、日期校验与失败重试。
- 总额度、剩余额度、`used_percent`、重置时间都直接来自官方 usage 接口。
- 公开的 API Key usage 接口**不提供按模型明细**，所以默认的 DeepSeek 已用额度由本机 DSH 账本（`llm/stream` 实时记账 + 会话日志回填）
  按官方 Credit 价目现算：`input×1 + cacheRead×0.02 + output×4`（低谷），高峰 ×2。
  它只覆盖**这台机器上的 DSH 调用**；其它设备、其它客户端（Claude Code / Codex / Magpie 等）的用量不在其中。
  侧栏的 DeepSeek 行有 hover 提示，设置页里也写明了这一点。也可切换到[网页登录模式](#网页登录模式可选默认关闭)读取官网 Dashboard 的按模型官方用量。
- 官方规则：DeepSeek V4.1 Flash 的月度使用上限为套餐月度总额度的 **10%**；Step 系列与 DeepSeek 共用套餐总余额，
  Step 调用不占 DeepSeek 额度。插件把 DeepSeek 已用 credit 夹在总额度已用之内（避免接口延迟造成的倒挂）。

## 峰谷时段（北京时间）

| 模型 | 时段 | 说明 |
| --- | --- | --- |
| DeepSeek V4.1 Flash | 周一至周五 09:00–12:00、14:00–18:00 | 高峰 Credit ×2；**法定节假日全天低谷** |
| Step 5（新账号） | 同上 | 高峰 Credit ×2；官方未给 Step 5 写节假日例外 |
| Step 官方模型（老账号） | 无 | 2026-10-15 前已付费并保留权益：不受分时扣减影响，全天平价 |
| 其它 Step 模型（新账号） | 无 | 全天统一价 |

**账号类型**在设置页选择（默认「新账号」）：选「老账号」后 `tiers.step5 = null`，卡片显示「老账号 · 无峰谷」，
而 DeepSeek 的峰谷条照常显示、倒计时每秒刷新。
老账号只影响 Step 官方模型，DeepSeek 始终按峰谷计费。
老账号指 2026-10-15 00:00（北京时间）前实际付费订阅 Step Plan、且调整生效时订阅仍有效的账号（详见[官方公告](https://platform.stepfun.com/docs/zh/announcements/step-plan-usage-adjustment)）。

内置 2026、2027 年国务院办公厅公布的法定节假日表（`lib/host/schedule.js` 的 `DEFAULT_HOLIDAYS`）。
设置页「额外节假日」可追加 `YYYY-MM-DD` 日期（逗号分隔）；保存时会校验格式，最多 200 个。

## 设置页

- **接口密钥**：默认不保存任何 Key，必须由用户在设置页自己填写；填写后保存在 `~/.dsh/dsh-stepfun-quota.json`（仅本机可读）。
  接口要求**裸** `Authorization: <key>`；官方文档写的 Bearer 在 Step Plan 端点实测会 401。
  顶部显示已配置的 Key 尾部提示，可就地保存 / 清除。
- **模型连接**：同步 Step Plan `/models` 里的对话模型（过滤语音等非聊天模型）到 `llm-pi-ai.providers.stepfun-plan`，
  Key 写入 DSH 凭据 `STEPFUN_STEP_PLAN_API_KEY`。提供「保存密钥后自动同步模型」开关、「立即同步」按钮和可展开的模型详情。
- **峰谷时段**：用「新账号 / 老账号」选择账号类型，并展示北京时间峰谷规则。老账号只影响 Step 官方模型（无峰谷），DeepSeek 始终按峰谷计费。
- **额外节假日**：追加到内置节假日表；保存时校验 `YYYY-MM-DD` 格式，最多 200 个日期。
- **DeepSeek 数据来源**：默认本地估算；可切换网页登录模式，直接在当前界面登录 StepFun 官网并自动读取官网 Dashboard 的按模型用量；也可手动填写 `web_id` 与 Cookie（见下文）。
- **DeepSeek 预校对**：填入官网显示的「DeepSeek 额度剩余」百分比（0–100），作为之后扣减本机新增用量的起点；可清除，周期或上限变化后自动失效。
- **本机账本**：双列展示今日 / 本周期 tokens、Credit 折算（¥）、DeepSeek 账本、缓存命中率；「清空本机账本」带确认。

## DeepSeek 剩余额度预校对

官方 usage 接口只有总额度，不提供 DeepSeek 的按模型明细。StepFun 用户中心的
「用量和费用 → 使用详情 → Step Plan」会显示「DeepSeek 额度剩余 XX%」（例如 96%）。

如果本机账本的估算有偏差（比如之前用过其它设备/客户端，或插件安装前已有调用），可以在
**设置 → StepFun 额度 → DeepSeek 剩余额度预校对** 直接填入官网显示的剩余百分比：

![DeepSeek 剩余额度预校对](docs/calibration-preview.png)

1. 打开 [StepFun 用户中心](https://platform.stepfun.com/account-overview) → 用量和费用 → 使用详情 → Step Plan。
2. 找到「DeepSeek 额度剩余」的百分比（例如 `96%`）。
3. 在设置页填入 `96` 并保存预校对。

预校对会按官网百分比换算成 Credit 并保存为起点：之后按本机新增的 DeepSeek 调用扣减，预校对之前的本机账本记录不会重复扣。
它只在本周期、且本月 DeepSeek 上限未变时生效；周期重置或上限变化后自动失效，需要重新预校对。
清除预校对会恢复为纯本机账本估算。预校对之后其它设备或客户端的用量仍无法计入。
生效时侧栏的 DeepSeek 行显示「已预校对」，hover 提示会注明校准时间。

## 网页登录模式（可选，默认关闭）

默认仍然是「本地估算」。如果希望直接用 StepFun 官网的按模型官方用量，可在
**设置 → StepFun 额度 → DeepSeek 数据来源** 选择 **网页登录模式**，然后点
**「在当前界面登录 StepFun 官网」**。设置页会嵌入官网登录页，登录后自动读取官网 Dashboard 的 DeepSeek 用量，无需再打开开发者工具复制 `web_id` 或 Cookie。

网页登录模式使用 platform.stepfun.com 的 Dashboard 接口（与官网页面发出的请求一致）：

- `GetStepPlanStatus`：当前订阅的 `activated_at` / `expired_at`
- `QueryStepPlanUsages`：当前订阅月的按小时记录（含模型、`credit_consumed`、`in_amount`、`out_amount`、`calls`）
- `QueryStepPlanRateLimit`：月总额度桶 `credit_buckets[].credit_total`

插件按订阅激活时刻锚定当前订阅月，汇总模型名含 `deepseek` 的 `credit_consumed`；
DeepSeek 上限 = 月总额度 × 10%。成功后侧栏的 DeepSeek 行显示「官网数据」；若登录态失效或请求失败，则显示错误并回退本机估算。
本地估算与预校对不受影响，可随时切回「本地估算（默认）」。

内嵌登录使用 DSH 桌面端提供的一个隔离网页分区，只用于本插件的 StepFun 登录；不读取或保存账号密码。
通过当前界面登录得到的官网快照保留 30 分钟；过期后再次打开登录窗口（同一 DSH 进程内登录态通常仍保留）或手动填 Cookie 即可刷新。

**手动填写（备用）：**

1. 用浏览器登录 [StepFun 用户中心](https://platform.stepfun.com/account-overview)。
2. 打开开发者工具（F12）→ Console，运行 `localStorage.getItem('web_id')`，复制返回值。
3. 在 Network 面板刷新页面，打开任意 `step.openapi.devcenter.Dashboard` 请求，复制 Request Headers 里的 `Cookie` 请求头整行。
4. 回到设置页展开「手动填写 web_id / Cookie（备用）」，填入后保存网页登录信息。

Cookie 含登录凭据，请勿分享；插件只把它保存在本机 `~/.dsh/dsh-stepfun-quota.json`，只发送给 `platform.stepfun.com`。
该 Dashboard 接口不是公开文档中的 API Key 接口（用 API Key 调用会 403 `api key not permitted for this method`），所以网页登录模式需要浏览器登录态。

## 打包 / 分发

- 维护者在仓库目录执行 `npm pack --pack-destination ..`，生成 `dsh-stepfun-quota-<version>.tgz`；
  上传到 GitHub Release 时使用附件名 `dsh-stepfun-quota.tgz`，上面的 Releases 链接会指向最新一版。
- 安装 tgz：在 DSH 的 **添加插件** 里选择该文件，或执行
  `dsh plugin --profile <profile> add ./dsh-stepfun-quota.tgz`。
- **包内不含任何 API Key**：默认 `apiKey` 为空，首次使用要在 **设置 → StepFun 额度** 自己输入 Step API Key。
  Key 只保存在本机 `~/.dsh/dsh-stepfun-quota.json`；`~/.dsh/dsh-stepfun-quota-ledger.json` 也是本机数据，都不进包。

## 路由

所有路由前缀 `/api/dsh-stepfun-quota`，仅接受同源回环请求。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/usage` | 官方 usage 快照 + 两条百分比 + 峰谷 phase；`?refresh=1` 强制刷新（3 秒下限） |
| GET | `/ledger` | 本机账本聚合（今日 / 本周期 / DeepSeek） |
| GET/POST | `/settings` | 读取 / 保存设置（apiKey、oldPlan、extraHolidays、autoSync、deepseekCalibration、deepseekSource、webSession；Cookie 不回传） |
| POST | `/ledger/reset` | 清空本机账本 |
| GET | `/stream` | SSE：账本变化时推 `ledger` 事件（400ms 合并） |
| GET | `/models` | 模型连接现状 |
| POST | `/models/sync` | 立即同步模型连接 |
| GET | `/health` | 健康检查 |

## 账本与回填

- `llm/stream` 监听器只看 `usage` chunk，不改流；按请求**开始时刻**判断峰谷。
- 只统计 Step Plan 的调用：`model` 带 `stepfun-plan/` 前缀，或 provider 名含 `stepfun` / `step_plan`。
- 本机账本存原始 token 桶，读取时按官方价目现算 Credit——切换账号类型后历史 Step 5 也会立即按新规则重算。
- 启动 1.5 秒后从 `~/.dsh/sessions/**/session.v4.jsonl.zstd` 回填：
  按 zstd 魔数切多帧，读取 `assistant/message` 的 `data.usage` 与 `data.message.source`。
  用 coverage（本进程 live 覆盖区间）与 `sessionId#seq` seen 键去重，反复启动不会重复记账。
- 账本文件：`~/.dsh/dsh-stepfun-quota-ledger.json`（保留 60 天）。
- 预校对保存在 settings 的 `deepseekCalibration`（`atMs` / `remainingCredits` / `capCredits` / `cycleEndMs`）；只计 `atMs` 之后、同一周期内且上限一致时的 DeepSeek 账本 Credit。
- 网页登录模式：`deepseekSource` 为 `web` 时，使用 platform.stepfun.com Dashboard 的官方模型明细覆盖 DeepSeek 的已用额度；Cookie 数据源成功结果缓存 5 分钟，内嵌登录捕获的快照缓存 30 分钟，失败结果缓存 15 秒后重试。设置变更会清空 Cookie 缓存，但保留内嵌登录捕获的快照。`webSession` 的 Cookie 只保存在本机设置文件中。

## 文件

- `lib/host/index.js` — host 插件：路由、usage 归一化、settings、账本、模型同步
- `lib/host/schedule.js` — 峰谷窗口、节假日、phase 边界、月份回退
- `lib/host/pricing.js` — StepFun Credit 价目、DeepSeek / Step 5 峰谷倍率、模型匹配
- `lib/host/ledger.js` — 本机账本（聚合、coverage、seen）
- `lib/host/backfill.js` — 会话日志回填（多帧 zstd）
- `lib/client.js` — 侧栏卡片 + 设置页 + 字典
- `locale/*.json` — 插件管理器显示用 meta
- `test/run.mjs` — 25 个离线单测（`node test/run.mjs`）

## 开发与测试

- `node test/run.mjs` — 25 个离线单测（回填测试需要 Node ≥ 22.15 的 `zlib.zstdDecompressSync`）。
- `node test/backfill-live-check.mjs` — 对本机 `~/.dsh/sessions` 做一次回填并打印汇总；可用 `DSH_SESSIONS_DIR` 指定会话目录。
- `node test/host-smoke.mjs` — 在线冒烟测试，会调用真实 StepFun 接口；需要设置 `STEPFUN_STEP_PLAN_API_KEY` 环境变量，设置与账本只写入临时目录。

## 官方规则来源

- 套餐与计费：https://platform.stepfun.com/docs/zh/step-plan/pricing
- 查询套餐用量：https://platform.stepfun.com/docs/zh/step-plan/usage
- API 定价：https://platform.stepfun.com/docs/zh/guides/pricing/details
- 套餐调整公告（老账号权益）：https://platform.stepfun.com/docs/zh/announcements/step-plan-usage-adjustment
- DeepSeek V4.1 Flash：https://platform.stepfun.com/docs/zh/guides/models/deepseek-v4-1-flash

## 已知限制

- DeepSeek 百分比默认是**本机账本估算**，不是 StepFun 官方按模型统计。可在设置页用官网显示的剩余百分比做预校对；预校对只修正起点，之后仍只扣本机新增调用，其它设备/客户端的用量不会计入。也可切换网页登录模式读取官网按模型明细；该模式依赖官网 Dashboard 接口与浏览器登录态，内嵌登录的官网快照保留 30 分钟，过期后重新打开登录窗口即可，接口字段变化时可能需要更新插件。
- 回填使用日志的写入时间（≈ 调用完成时刻）作为峰谷判定时刻；实时监听使用请求开始时刻（与官方扣费一致）。
  跨越峰谷边界的极少数调用可能差一档。
- 官方接口的 `quota.windows` 目前为空；本插件只用 `credit_buckets` 的 subscription 桶作为总剩余。
- 价目表是 2026-12 官方页面的快照（`MODEL_RATES`）；平台调价需同步改 `pricing.js`。
- Step 5 高峰没有套用「法定节假日」例外：官方只对 DeepSeek V4.1 Flash 写了这条例外。

## 许可

[MIT](LICENSE) © 2026 STARsyx5
