# StepFun 额度 / 用量

在 DSH 左侧栏用户区上方显示 StepFun Step Plan 的额度卡片：

- **套餐剩余**百分比（来自官方 `/step_plan/v1/usage` 的 subscription Credit 桶）
- **DeepSeek 10% 月度额度**百分比（默认本机 DSH 账本按官方 Credit 价目估算；可在设置页用官网剩余百分比**预校对**，或切换**网页登录模式**使用官网 Dashboard 的按模型用量）
- **峰谷时段标注**：DeepSeek 永远有峰谷（法定节假日除外）；Step 5 新账号有峰谷；在设置页选择「老账号」后 Step 官方模型无峰谷、DeepSeek 仍有峰谷
- 今日 Credit 折算 / 缓存命中率 / 上次更新时间，点卡片手动刷新；支持深色模式、窄侧栏与折叠态
- 设置页：接口密钥、模型连接、账号类型（新账号 / 老账号）、峰谷时段、额外节假日、DeepSeek 数据来源（本地估算 / 网页登录模式）、DeepSeek 预校对、本机账本，按分组卡片呈现

![侧栏卡片预览](preview.png)

![设置页预览](settings-preview.png)

![DeepSeek 剩余额度预校对](calibration-preview.png)

安装后在 **设置 → StepFun 额度** 填 Step API Key 即可。接口要求裸 Authorization（不是 Bearer）。

## DeepSeek 剩余额度预校对

在 **设置 → StepFun 额度 → DeepSeek 剩余额度预校对** 填入官网「用量和费用 → 使用详情 → Step Plan」显示的「DeepSeek 额度剩余」百分比（0–100，例如 96）后，插件会按当前本月上限换算成 Credit 并以它为起点，只扣该时刻之后本机新增的 DeepSeek 调用。预校对在同一周期且上限未变时生效；周期重置或上限变化后自动失效。清除预校对会恢复为本机账本估算。

## 网页登录模式（可选）

在 **设置 → StepFun 额度 → DeepSeek 数据来源** 选择「网页登录模式」，点 **「在当前界面登录 StepFun 官网」**，在设置页内嵌的官网登录页登录即可；登录后插件会自动读取官网 Dashboard 的按模型 DeepSeek 用量。也可以展开「手动填写 web_id / Cookie（备用）」。插件会调用官网 Dashboard 的 `GetStepPlanStatus`、`QueryStepPlanUsages`、`QueryStepPlanRateLimit`，按当前订阅月汇总 DeepSeek 模型的官方 Credit，并以月总额度 × 10% 为上限。成功后侧栏显示「官网数据」；失败会显示错误并回退本机估算。内嵌登录得到的官网快照保留 30 分钟，过期后可重新打开登录窗口。默认仍为「本地估算」，可随时切回。

## 注意

DeepSeek 的 10% 已用量默认来自**本机 DSH 会话与 llm/stream 账本**；公开 API Key usage 接口不提供按模型明细，可用官网剩余百分比预校对，或切换网页登录模式直接读取官网 Dashboard 的按模型官方用量。预校对只修正起点，之后仍只扣本机新增调用，其它设备或客户端的用量不计入。具体规则、路由和安装方式见包内 README。
