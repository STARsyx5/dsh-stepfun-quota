# StepFun 额度 / 用量

在 DSH 左侧栏用户区上方显示 StepFun Step Plan 的额度卡片：

- **套餐剩余**百分比（来自官方 `/step_plan/v1/usage` 的 subscription Credit 桶）
- **DeepSeek 10% 月度额度**百分比（默认本机 DSH 账本按官方 Credit 价目估算；可在设置页用当前实际剩余**预校对**）
- **峰谷时段标注**：DeepSeek 永远有峰谷（法定节假日除外）；Step 5 新套餐有峰谷，打开「老套餐」开关后 Step 5 无峰谷、DeepSeek 仍有峰谷
- 今日 Credit 折算 / 缓存命中率 / 上次更新时间，点卡片手动刷新；支持深色模式、窄侧栏与折叠态
- 设置页：接口密钥、模型连接、峰谷时段、额外节假日、DeepSeek 预校对、本机账本，按分组卡片呈现

![侧栏卡片预览](preview.png)

![设置页预览](settings-preview.png)

![DeepSeek 剩余额度预校对](calibration-preview.png)

安装后在 **设置 → StepFun 额度** 填 Step API Key 即可。接口要求裸 Authorization（不是 Bearer）。

## DeepSeek 剩余额度预校对

在 **设置 → StepFun 额度 → DeepSeek 剩余额度预校对** 填入当前实际剩余（¥）后，插件以它为起点，只扣该时刻之后本机新增的 DeepSeek 调用。预校对在同一周期且上限未变时生效；周期重置或上限变化后自动失效。清除预校对会恢复为本机账本估算。官方接口没有按模型明细，可在 StepFun 用户中心「用量和费用 → 使用详情 → Step Plan」查看 DeepSeek V4.1 Flash 的已用 Credit 来算出剩余（1 元 = 1,000,000 Credit）。

## 注意

DeepSeek 的 10% 已用量默认来自**本机 DSH 会话与 llm/stream 账本**，官方 usage 接口不提供按模型明细；
预校对只能修正起点，之后仍只扣本机新增调用，其它设备或客户端的用量不计入。具体规则、路由和安装方式见包内 README。
