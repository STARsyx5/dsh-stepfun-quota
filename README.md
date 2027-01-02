# StepFun 额度 / 用量（dsh-stepfun-quota）

DeepSeek Harness 的 StepFun Step Plan 侧栏挂件：在左侧栏用户区上方显示**两条百分比**——套餐总剩余，
以及 DeepSeek V4.1 Flash 的 10% 月度额度；同时标注峰谷时段，并可在设置页选择「新账号 / 老账号」。

> **安装**：在 DSH 侧栏打开 **插件 → 添加插件**，粘贴仓库地址
> `https://github.com/STARsyx5/dsh-stepfun-quota`，安装后点 **立即启用**。
> 命令行：`dsh plugin --profile <profile> add github:STARsyx5/dsh-stepfun-quota`。
> 完整步骤见 [安装](#安装)。

## 安装

**要求**：DSH `^0.3.0-rc.5 || ^0.4.0-rc.1`。

### 在 DSH 界面中安装（推荐）

1. 打开 DSH 左侧栏的 **插件 → 添加插件**（也可从下拉菜单选 **安装第三方插件**）。
2. 粘贴本仓库地址 `https://github.com/STARsyx5/dsh-stepfun-quota`，按提示完成安装。
3. 安装完成后点 **立即启用**；如果已关闭提示，在插件列表中找到 **StepFun 额度 / 用量** 并启用。
4. 打开 **设置 → StepFun 额度 → 密钥与模型**，填写 Step API Key 并保存。额度卡片随后出现在侧栏用户区上方。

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
- **设置页**分为「用量概览」「密钥与模型」「账号与计费」。首次配置时自动打开密钥页，已有密钥时默认显示概览。
- **模型连接**：保存 Key 后把 Step Plan 支持的对话模型写入 DSH 的 `llm-pi-ai` 路由（provider id: `stepfun-plan`）。在「已同步模型」里可选择显示/隐藏模型，并调整显示名称、上下文窗口、最大输出、图片输入等参数。

## 界面预览

侧栏卡片（浅色 / 深色）：

![StepFun 额度卡片（浅色 / 深色）](docs/preview.png)

设置页：

![StepFun 额度设置页](docs/settings-preview.png)

> 预览图使用演示数据。

- 侧栏卡片突出**套餐剩余**与 **DeepSeek 剩余**两条百分比和进度条：StepFun 主色 `#00a9ff`，DeepSeek 蓝 `#4d6bfe`。
- 峰谷信息合并到一行，显示当前时段（低谷 / 高峰 / 周末 / 节假日）、剩余时间、下一档切换时间和进度条；DeepSeek 与 Step 5 档位一致时合并显示，不一致时分行展示。
- 卡片底部汇总今日 Credit 折算、缓存命中率与上次更新时间；点击卡片可手动刷新（带冷却与旋转反馈）。支持深色模式、窄侧栏、折叠态与 `prefers-reduced-motion`。
- 用量概览并排显示套餐和 DeepSeek 剩余比例，窄窗口下自动上下排列。两组金额均为剩余值和上限。将鼠标悬停在侧栏的 DeepSeek 行可查看已用金额与数据来源。
- 套餐额度和重置时间来自官方用量接口。缺少 `used_percent` 时按剩余额度与总额度推算比例。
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
  展开「已同步 N 个模型」后可勾选显示/隐藏模型，并调整显示名称、上下文窗口、最大输出和图片输入；至少保留一个可见模型，最大输出不能超过上下文窗口。隐藏模型不会出现在 DSH 的模型选择器中，重新同步仍会保留显示与参数偏好；「恢复默认」可清除全部调整。
- **峰谷时段**：用「新账号 / 老账号」选择账号类型，并展示北京时间峰谷规则。老账号只影响 Step 官方模型（无峰谷），DeepSeek 始终按峰谷计费。
- **额外节假日**：追加到内置节假日表；保存时校验 `YYYY-MM-DD` 格式，最多 200 个日期。
- **DeepSeek 数据来源**：默认本地估算。切换到官网登录模式后，插件自动读取各模型用量，也可手动填写 `web_id` 与 Cookie（见下文）。
- **DeepSeek 预校对**：填入官网显示的「DeepSeek 额度剩余」百分比（0–100），作为之后扣减本机新增用量的起点；可清除，周期或上限变化后自动失效。
- **本机账本**展示今日与本周期的调用量、折算金额和缓存命中率。确认清空后，重启时只回填清空之后的日志。

### 模型显示与参数

同步后展开「已同步 N 个模型」即可管理模型：

- **显示/隐藏**：隐藏的模型会从 `llm-pi-ai.providers.<routeId>.models` 中移除，不出现在 DSH 模型选择器里；至少保留一个可见模型。
- **参数**：可修改显示名称、上下文窗口、最大输出和是否支持图片输入。数值留空使用 StepFun 接口返回的默认值，最大输出不能超过上下文窗口。
- **保存与恢复**：偏好保存在本机设置的 `modelPrefs`（`catalog`、`hidden`、`overrides`）。重新同步会刷新模型目录但保留显示与参数偏好；点击「恢复默认」清除全部调整。

## DeepSeek 剩余额度预校对

官方 usage 接口只有总额度，不提供 DeepSeek 的按模型明细。StepFun 用户中心的
「用量和费用 → 使用详情 → Step Plan」会显示「DeepSeek 额度剩余 XX%」（例如 96%）。

如果本机账本的估算有偏差（比如之前用过其它设备/客户端，或插件安装前已有调用），可以在
**设置 → StepFun 额度 → 用量概览 → 本机估算** 下展开「用官网剩余百分比预校对」，填入官网显示的剩余百分比。

![DeepSeek 剩余额度预校对](docs/calibration-preview.png)

1. 打开 [StepFun 用户中心](https://platform.stepfun.com/account-overview) → 用量和费用 → 使用详情 → Step Plan。
2. 找到「DeepSeek 额度剩余」的百分比（例如 `96%`）。
3. 在设置页填入 `96` 并保存预校对。

预校对会按官网百分比换算成 Credit 并保存为起点：之后按本机新增的 DeepSeek 调用扣减，预校对之前的本机账本记录不会重复扣。
它只在本周期、且本月 DeepSeek 上限未变时生效；周期重置或上限变化后自动失效，需要重新预校对。
清除预校对会恢复为纯本机账本估算。预校对之后其它设备或客户端的用量仍无法计入。
生效时侧栏的 DeepSeek 行显示「已预校对」，hover 提示会注明校准时间。

## 网页登录模式（可选，默认关闭）

打开 **设置 → StepFun 额度 → 用量概览**，在「DeepSeek 数据来源」中选择 **官网用量**，点击 **登录 StepFun 官网**。在安装了 Edge 或 Chrome 的 Windows 桌面端，插件会打开独立的官网窗口。完成登录并通过验证后，窗口自动关闭。

- 看到「登录会话已保存在本机，重启后自动复用」后，插件会在启动时恢复登录。如果短期凭据过期，插件会用原会话调用官网 `RefreshToken` 接口，重试原查询并保存验证通过的新凭据。官网确认会话失效且无法续期时才提示重新登录。
- 网络中断或官网暂时不可用时，插件保留已保存的会话，暂时显示已预校对的余额或本机估算，随后自动重试。
- 内嵌登录作为备用方式。如果只能读取本期用量，插件会保留带时间的「官网快照」，重启后仍可查看，跨周期自动失效。点击「连接官网会话」或手动填写登录信息即可启用自动更新。
- 「清除登录信息」会删除插件保存的会话和快照，切回「本机估算」。

网页登录模式使用 platform.stepfun.com 的 Dashboard 接口（与官网页面发出的请求一致）：

- `GetStepPlanStatus`：当前订阅的 `activated_at` / `expired_at`
- `QueryStepPlanUsages`：当前订阅月的按小时记录（含模型、`credit_consumed`、`in_amount`、`out_amount`、`calls`）
- `QueryStepPlanRateLimit`：月总额度桶 `credit_buckets[].credit_total`

插件按订阅激活时刻锚定当前订阅月，汇总模型名含 `deepseek` 的 `credit_consumed`；
DeepSeek 上限 = 月总额度 × 10%。成功后侧栏的 DeepSeek 行显示「官网数据」。内嵌登录使用 DSH 桌面端提供的隔离网页分区。

**手动填写（备用）：**

1. 用浏览器登录 [StepFun 用户中心](https://platform.stepfun.com/account-overview)。
2. 打开开发者工具（F12）→ Console，运行 `localStorage.getItem('web_id')`，复制返回值。
3. 在 Network 面板刷新页面，打开任意 `step.openapi.devcenter.Dashboard` 请求，复制 Request Headers 里的 `Cookie` 请求头整行。
4. 回到设置页展开「手动填写 web_id / Cookie（备用）」，填入后保存网页登录信息。

Cookie 含登录凭据。插件把验证通过的会话以明文保存在本机 `~/.dsh/dsh-stepfun-quota.json`，仅用于请求 `platform.stepfun.com`。请勿分享该文件。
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
| POST | `/web-login/start` | 打开独立官网窗口，验证并在本机保存登录会话，只返回保存状态 |
| POST | `/web-login/capture` | 验证内嵌登录会话并返回 `sessionSaved`。需要快照时返回当期起点 `snapshotStartMs`，供内嵌页读取明细后再提交 |
| POST | `/ledger/reset` | 清空本机账本 |
| GET | `/stream` | SSE：账本变化时推 `ledger` 事件（400ms 合并） |
| GET | `/models` | 模型目录、显示/隐藏与参数覆盖、当前模型连接 |
| POST | `/models/sync` | 立即同步模型连接（应用显示/隐藏与参数偏好） |
| POST | `/models/preferences` | 保存模型显示/隐藏与参数覆盖（`hidden`、`overrides`；或 `reset: true`） |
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
- 选择官网用量后，成功的用量查询缓存 5 分钟。登录会话独立保存，跨周期可继续使用。`deepseek.webErrorCode` 中，`web-login-invalid` 表示官网拒绝登录会话，`web-source-error` 表示用量读取异常，15 秒后可再次请求。

## 文件

- `lib/host/index.js` — host 插件：路由、usage 归一化、settings、账本、模型同步
- `lib/host/schedule.js` — 峰谷窗口、节假日、phase 边界、月份回退
- `lib/host/pricing.js` — StepFun Credit 价目、DeepSeek / Step 5 峰谷倍率、模型匹配
- `lib/host/ledger.js` — 本机账本（聚合、coverage、seen）
- `lib/host/backfill.js` — 会话日志回填（多帧 zstd）
- `lib/client.js` — 侧栏卡片 + 设置页 + 字典
- `locale/*.json` — 插件管理器显示用 meta
- `test/run.mjs` — 离线测试，覆盖会话重启、额度统计、预校对和日志回填

## 开发与测试

- `npm test` 运行离线测试（回填测试需要 Node ≥ 22.15 的 `zlib.zstdDecompressSync`）。
- `node test/backfill-live-check.mjs` — 对本机 `~/.dsh/sessions` 做一次回填并打印汇总；可用 `DSH_SESSIONS_DIR` 指定会话目录。
- `node test/host-smoke.mjs` — 在线冒烟测试，会调用真实 StepFun 接口；需要设置 `STEPFUN_STEP_PLAN_API_KEY` 环境变量，设置与账本只写入临时目录。

## 官方规则来源

- 套餐与计费：https://platform.stepfun.com/docs/zh/step-plan/pricing
- 查询套餐用量：https://platform.stepfun.com/docs/zh/step-plan/usage
- API 定价：https://platform.stepfun.com/docs/zh/guides/pricing/details
- 套餐调整公告（老账号权益）：https://platform.stepfun.com/docs/zh/announcements/step-plan-usage-adjustment
- DeepSeek V4.1 Flash：https://platform.stepfun.com/docs/zh/guides/models/deepseek-v4-1-flash

## 已知限制

- DeepSeek 默认按本机账本估算。预校对只修正起点，之后仅扣本机新增调用。跨设备用量需选择「官网用量」。独立窗口支持官网使用的 `HttpOnly` Cookie，内嵌页受宿主浏览器分区限制。
- 回填使用日志的写入时间（≈ 调用完成时刻）作为峰谷判定时刻；实时监听使用请求开始时刻（与官方扣费一致）。
  跨越峰谷边界的极少数调用可能差一档。
- 官方接口的 `quota.windows` 目前为空；本插件只用 `credit_buckets` 的 subscription 桶作为总剩余。
- 价目表是 2026-12 官方页面的快照（`MODEL_RATES`）；平台调价需同步改 `pricing.js`。
- Step 5 高峰没有套用「法定节假日」例外：官方只对 DeepSeek V4.1 Flash 写了这条例外。

## 许可

[MIT](LICENSE) © 2026 STARsyx5
