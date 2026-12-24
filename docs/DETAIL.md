# StepFun 额度 / 用量

在 DSH 左侧栏用户区上方显示 StepFun Step Plan 的额度卡片：

- **总剩余**百分比（来自官方 `/step_plan/v1/usage` 的 subscription Credit 桶）
- **DeepSeek 10% 月度额度**百分比（本机 DSH 账本按官方 Credit 价目估算）
- **峰谷时段标注**：DeepSeek 永远有峰谷（法定节假日除外）；Step 5 新套餐有峰谷，勾选「老套餐」后 Step 5 无峰谷、DeepSeek 仍有峰谷
- 今日 tokens / Credit 折算 / 缓存命中率（本机账本）
- 设置页：API Key、老套餐开关、峰谷说明、账本清空、额外节假日、模型连接同步

安装后在 **设置 → StepFun 额度** 填 Step API Key 即可。接口要求裸 Authorization（不是 Bearer）。

## 注意

DeepSeek 的 10% 已用量来自**本机 DSH 会话与 llm/stream 账本**，官方 usage 接口不提供按模型明细，
所以其它设备或客户端的用量不计入。具体规则、路由和安装方式见包内 README。
