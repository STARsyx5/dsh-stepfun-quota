window.__ModuleLoader__.load({
	id: "dsh-stepfun-quota",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		const react = require("react");
		const h = react.createElement;

		const API = "/api/dsh-stepfun-quota";
		const POLL_MS = 60000;
		const LEDGER_POLL_MS = 15000;
		const FORCE_COOLDOWN_MS = 3000;
		const CREDITS_PER_CNY = 1000000;

		const css = [
			".sfq_root{display:block;min-width:0;width:100%}",
			".sfq_root:is([data-dsh-claude-footer-hidden],[data-dsh-claude-footer-overlay]){display:block!important}",
			"[data-dsh-claude-part~=foot-area] [data-dsh-claude-part~=footer-actions]:has(.sfq_root){width:100%!important;height:auto!important;line-height:normal!important;font-size:inherit!important;position:static!important}",
			".sfq_box{display:flex;flex-direction:column;width:100%;box-sizing:border-box;padding:0 6px 6px}",
			".sfq_card{--sfq-brand:#00a9ff;--sfq-ds:#4d6bfe;display:flex;flex-direction:column;width:100%;box-sizing:border-box;padding:12px 13px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.09));border-radius:14px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1f1f1f);font:inherit;transition:border-color .12s ease,box-shadow .12s ease}",
			".sfq_card:hover{border-color:var(--dsw-alias-border-l2,rgba(0,0,0,.16));box-shadow:0 2px 10px rgba(0,0,0,.04)}",
			".sfq_hit{display:flex;flex-direction:column;width:100%;min-width:0;margin:0;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}",
			".sfq_hit:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#2f6feb);outline-offset:2px;border-radius:6px}",
			".sfq_hit[data-busy=\"1\"]{cursor:progress}",
			".sfq_hit[data-busy=\"1\"] .sfq_stat{opacity:.55}",
			".sfq_top{display:flex;align-items:center;gap:6px;width:100%;min-width:0}",
			".sfq_mark{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;color:var(--sfq-brand)}",
			".sfq_name{font-size:13px;font-weight:650;line-height:1.3;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-primary,#1f1f1f)}",
			".sfq_plan{margin-left:auto;max-width:58%;padding:1px 7px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary,#1f1f1f) 5%,transparent);font-size:10.5px;line-height:1.45;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_stat{display:flex;flex-direction:column;width:100%;min-width:0;margin-top:13px}",
			".sfq_statD{margin-top:11px}",
			".sfq_head{display:flex;align-items:baseline;gap:8px;width:100%;min-width:0}",
			".sfq_statLabel{flex:0 1 auto;min-width:0;font-size:12px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_pct{margin-left:auto;padding-left:8px;flex:0 0 auto;font-variant-numeric:tabular-nums;font-size:20px;font-weight:620;line-height:1.15;letter-spacing:-.02em;white-space:nowrap;color:var(--dsw-alias-label-primary,#1f1f1f)}",
			".sfq_pct[data-tone=warn]{color:var(--dsw-alias-state-warn-primary,#d99517)}",
			".sfq_pct[data-tone=bad]{color:var(--dsw-alias-state-error-primary,#d93025)}",
			".sfq_pct[data-tone=unknown]{color:var(--dsw-alias-label-tertiary,#9aa0a6);font-size:14px;font-weight:500;letter-spacing:0}",
			".sfq_bar{position:relative;display:block;height:5px;border-radius:999px;overflow:hidden;margin-top:6px;background:color-mix(in srgb,currentColor 14%,transparent);color:var(--sfq-brand)}",
			".sfq_statD .sfq_bar{color:var(--sfq-ds)}",
			".sfq_bar[data-tone=warn]{color:var(--dsw-alias-state-warn-primary,#d99517)}",
			".sfq_bar[data-tone=bad]{color:var(--dsw-alias-state-error-primary,#d93025)}",
			".sfq_bar[data-tone=unknown]{color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_fill{position:absolute;inset:0 auto 0 0;border-radius:999px;background:currentColor;transition:width .3s ease}",
			".sfq_foot{display:flex;align-items:baseline;gap:8px;width:100%;min-width:0;margin-top:5px}",
			".sfq_resetNote{font-size:11px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_money{margin-left:auto;padding-left:8px;font-variant-numeric:tabular-nums;font-size:11px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_note{display:block;margin-top:7px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_tiers{display:flex;flex-direction:column;gap:8px;width:100%;min-width:0;margin-top:11px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.07))}",
			".sfq_tierGroup{display:flex;flex-direction:column;gap:4px;width:100%;min-width:0}",
			".sfq_tierLine{display:flex;align-items:center;gap:5px;width:100%;min-width:0}",
			".sfq_tierScope{flex:0 0 auto;font-size:11px;line-height:1.4;white-space:nowrap;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_tierDot{flex:0 0 auto;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-warn-primary,#d99517)}",
			".sfq_tierDot[data-peak=\"0\"]{background:var(--dsw-alias-state-success-primary,#2fa66a)}",
			".sfq_tierName{flex:0 0 auto;font-size:11px;line-height:1.4;font-weight:600;white-space:nowrap;color:var(--dsw-alias-state-warn-primary,#d99517)}",
			".sfq_tierName[data-peak=\"0\"]{color:var(--dsw-alias-state-success-primary,#2fa66a)}",
			".sfq_tierLeft{flex:0 1 auto;min-width:0;font-size:11px;line-height:1.4;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_tierNext{flex:0 0 auto;margin-left:auto;padding-left:4px;font-size:11px;line-height:1.4;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_tierTrack{position:relative;display:block;width:100%;height:4px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,currentColor 20%,transparent);color:var(--dsw-alias-state-success-primary,#2fa66a)}",
			".sfq_tierTrack[data-peak=\"1\"]{color:var(--dsw-alias-state-warn-primary,#d99517)}",
			".sfq_tierFill{position:absolute;inset:0 auto 0 0;border-radius:999px;background:currentColor;transition:width .3s ease,background .3s ease}",
			".sfq_tierFlat{color:var(--dsw-alias-label-tertiary,#9aa0a6);font-size:11px;line-height:1.4}",
			".sfq_tierFlat .sfq_tierName{font-weight:500;color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_meta{display:flex;align-items:baseline;gap:8px;width:100%;min-width:0;margin-top:9px;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_metaSpend{flex:0 0 auto;font-variant-numeric:tabular-nums;white-space:nowrap}",
			".sfq_metaSep{flex:0 0 auto;opacity:.5}",
			".sfq_metaHit{flex:0 0 auto;font-variant-numeric:tabular-nums;white-space:nowrap}",
			".sfq_stamp{margin-left:auto;flex:0 0 auto;padding-left:4px;font-size:10.5px;white-space:nowrap;color:var(--dsw-alias-label-tertiary,#9aa0a6);opacity:.85}",
			".sfq_section{display:flex;flex-direction:column;gap:16px;width:100%;max-width:640px;box-sizing:border-box;font-family:var(--dsw-font-family,inherit);color:var(--dsw-alias-label-primary,#1f1f1f)}",
			".sfq_h2{margin:0;font-size:15px;font-weight:650;line-height:1.4}",
			".sfq_intro{margin:0;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_form{display:flex;flex-direction:column;gap:12px;padding:14px;border:1px solid var(--dsw-alias-settings-card-stroke,var(--dsw-alias-border-l1,rgba(0,0,0,.1)));border-radius:10px;background:var(--dsw-alias-settings-card-fill,var(--dsw-alias-bg-layer-1,#fff))}",
			".sfq_formTitle{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary,#1f1f1f)}",
			".sfq_field{display:flex;flex-direction:column;gap:5px;min-width:0}",
			".sfq_label{font-size:12px;font-weight:500;line-height:1.5;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_input{width:100%;box-sizing:border-box;height:32px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l1,rgba(0,0,0,.16)));border-radius:8px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f1f1f);font-family:inherit;font-size:13px;line-height:1.4}",
			".sfq_input::placeholder{color:var(--dsw-alias-label-tertiary,#9aa0a6)}",
			".sfq_input:focus{outline:2px solid var(--dsw-focus-ring-color,#2f6feb);outline-offset:-1px;border-color:transparent}",
			".sfq_hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#9aa0a6);word-break:break-word}",
			".sfq_actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
			".sfq_btn{display:inline-flex;align-items:center;justify-content:center;height:28px;padding:0 11px;border:1px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l1,rgba(0,0,0,.16)));border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#1f1f1f);font:inherit;font-size:12px;line-height:1;cursor:pointer;transition:background .12s ease,border-color .12s ease,color .12s ease}",
			".sfq_btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}",
			".sfq_btn:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#2f6feb);outline-offset:1px}",
			".sfq_btnPrimary{border-color:transparent;background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary,#2f6feb));color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:600}",
			".sfq_btnPrimary:hover{background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary,#2f6feb));color:var(--dsw-alias-label-primary-foreground,#fff)}",
			".sfq_btnDanger{color:var(--dsw-alias-state-error-primary,#d93025)}",
			".sfq_btn[disabled]{opacity:.5;cursor:default}",
			".sfq_check{display:flex;align-items:flex-start;gap:7px;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-primary,#1f1f1f);cursor:pointer}",
			".sfq_check input{margin:2px 0 0;flex:0 0 auto}",
			".sfq_notice{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_notice[data-tone=ok]{color:var(--dsw-alias-state-success-primary,#2fa66a)}",
			".sfq_notice[data-tone=bad]{color:var(--dsw-alias-state-error-primary,#d93025)}",
			".sfq_stats{display:flex;flex-direction:column;gap:4px}",
			".sfq_statRow{display:flex;align-items:baseline;gap:8px;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_statValue{margin-left:auto;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary,#1f1f1f)}",
			".sfq_route{display:flex;flex-direction:column;gap:1px;width:100%;min-width:0;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));border-radius:8px}",
			".sfq_routeMeta{font-size:11.5px;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary,#6b7280)}",
			".sfq_kv{display:flex;flex-direction:column;gap:4px;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,#6b7280)}",
		].join("");
		const tagId = "dsh-stepfun-quota/StepfunQuota.module.css";
		if (typeof document !== "undefined") {
			let tag = document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]");
			if (tag === null) {
				tag = document.createElement("style");
				tag.dataset.plugin = "dsh-stepfun-quota";
				tag.dataset.pluginCss = tagId;
				document.head.appendChild(tag);
			}
			if (tag.textContent !== css) tag.textContent = css;
		}

		/* ---------------------------------- dictionaries ---------------------------------- */

		const zh = {
			"quota.loading": "读取中…",
			"quota.updated": "刚刚更新",
			"quota.refreshing": "刷新中…",
			"quota.minutesAgo": "{n} 分钟前更新",
			"quota.updatedAt": "{time} 更新",
			"quota.mode": "订阅",
			"quota.total": "总剩余",
			"quota.deepseek": "DeepSeek 额度",
			"quota.leftWord": "剩余",
			"quota.resetIn": "{time}后重置",
			"quota.resetting": "即将重置",
			"quota.dsCap": "上限",
			"quota.dsLocal": "本机账本",
			"quota.dsUsed": "已用",
			"quota.today": "今日",
			"quota.cacheHit": "缓存命中率",
			"quota.cacheHitShort": "缓存",
			"quota.peak": "高峰",
			"quota.offPeak": "低谷",
			"quota.weekend": "周末",
			"quota.holiday": "节假日",
			"quota.left": "剩 {time}",
			"quota.turn": "{time} 转{name}",
			"quota.step5Old": "老套餐 · 无峰谷",
			"quota.step5OldHint": "Step 5 老套餐不受分时扣减影响；DeepSeek 仍按峰谷计费。",
			"quota.deepseekSchedule": "DeepSeek：周一至周五 09:00–12:00、14:00–18:00（北京时间），法定节假日全天低谷",
			"quota.step5Schedule": "Step 5（新套餐）：周一至周五 09:00–12:00、14:00–18:00（北京时间），高峰 2 倍扣减",
			"quota.missing": "未配置 Step API Key",
			"quota.missingHint": "在 设置 → StepFun 额度 中填写 Step API Key。",
			"quota.invalidKey": "API Key 无效",
			"quota.invalidKeyHint": "StepFun 拒绝了这个 Key，请检查或重新填写。",
			"quota.error": "读取失败",
			"quota.errorHint": "点一下卡片重试。",
			"quota.clickHint": "点击刷新",
			"quota.deepseekHint": "DeepSeek 的 10% 月度上限由本机 DSH 账本估算，不含其它设备或客户端的调用。",
			"quota.tokens": "tokens",
			"quota.calls": "{n} 次调用",
			"quota.hitNote": "缓存读 ÷ 全部输入",
			"quota.noCalls": "今日暂无本机调用",
			"quota.deepseekCapNote": "10% 月度上限",
			"quota.expires": "订阅到期 {time}",

			"settings.title": "StepFun 额度 / 用量",
			"settings.intro": "读取 StepFun Step Plan 官方用量接口；在侧栏显示总剩余额度与 DeepSeek 的 10% 月度额度。DeepSeek 的已用额度按本机 DSH 账本估算。",
			"settings.apiKey": "Step API Key",
			"settings.apiKeyHint": "保存在 ~/.dsh/dsh-stepfun-quota.json，仅本机可读。接口要求裸 Authorization（不是 Bearer）。",
			"settings.apiKeyPlaceholder": "粘贴 platform.stepfun.com 的 Step Plan API Key",
			"settings.saveKey": "保存 Key",
			"settings.keySaved": "已保存",
			"settings.keyMissing": "请填写 Step API Key",
			"settings.keyConfigured": "已配置：{hint}",
			"settings.keyNone": "尚未配置",
			"settings.clearKey": "清除 Key",
			"settings.clearConfirm": "确定清除已保存的 Step API Key？",
			"settings.clearDone": "已清除",
			"settings.oldPlan": "Step 5 老套餐（2026-10-15 前付费并保留权益）",
			"settings.oldPlanHint": "勾选后：Step 5 自身模型全天无峰谷；DeepSeek 依旧有峰谷时段。不勾选：Step 5 新套餐与 DeepSeek 都按峰谷扣减。",
			"settings.scheduleTitle": "峰谷时段（北京时间）",
			"settings.scheduleDeepseek": "DeepSeek V4.1 Flash：周一至周五 09:00–12:00、14:00–18:00；法定节假日全天低谷。",
			"settings.scheduleStep5New": "Step 5（新套餐）：同一时段高峰，Credit 按 2 倍扣减。",
			"settings.scheduleStep5Old": "Step 5（老套餐）：不受分时扣减影响，全天平价；DeepSeek 依旧有峰谷。",
			"settings.ledgerTitle": "本机账本",
			"settings.ledgerHint": "官方 usage 接口只有总额度，没有按模型明细；DeepSeek 的 10% 额度百分比来自本机 DSH 会话记录的 Step Plan 调用，按官方 Credit 价目现算。不含其它设备 / 客户端。",
			"settings.ledgerToday": "今日",
			"settings.ledgerCycle": "本周期",
			"settings.ledgerTokens": "tokens",
			"settings.ledgerCalls": "次调用",
			"settings.ledgerCredits": "Credit",
			"settings.ledgerDeepseek": "DeepSeek 已用",
			"settings.ledgerCache": "缓存命中率",
			"settings.resetLedger": "清空本机账本",
			"settings.resetConfirm": "确定清空本机账本？只影响这里的 DeepSeek 估算，不影响 StepFun 官方额度。",
			"settings.resetDone": "本机账本已清空",
			"settings.modelsTitle": "模型连接",
			"settings.modelsHint": "保存 Key 后，把 Step Plan 支持的对话模型写入 DSH 的 llm-pi-ai 路由（provider id: {routeId}），并保存到凭据 {env}。",
			"settings.modelsAuto": "保存 Key 后自动写入模型连接",
			"settings.modelsSync": "立即同步",
			"settings.modelsSyncing": "同步中…",
			"settings.modelsNone": "尚未写入模型连接。",
			"settings.modelsCount": "已写入 {n} 个模型",
			"settings.modelsServices": "configEditor：{a} · credentials：{b}",
			"settings.modelsLast": "上次同步：{status} · {message}",
			"settings.holidaysTitle": "额外节假日（可选）",
			"settings.holidaysHint": "追加到内置 2026–2027 国务院节假日表；逗号分隔 YYYY-MM-DD。",
			"settings.holidaysPlaceholder": "2027-01-01, 2027-02-05",
			"settings.saveHolidays": "保存节假日",
			"settings.saved": "已保存",
			"settings.failed": "保存失败"
		};

		const en = {
			"quota.loading": "Loading…",
			"quota.updated": "Just updated",
			"quota.refreshing": "Refreshing…",
			"quota.minutesAgo": "Updated {n} min ago",
			"quota.updatedAt": "Updated {time}",
			"quota.mode": "Subscription",
			"quota.total": "Total left",
			"quota.deepseek": "DeepSeek quota",
			"quota.leftWord": "left",
			"quota.resetIn": "Resets in {time}",
			"quota.resetting": "Resetting soon",
			"quota.dsCap": "Cap",
			"quota.dsLocal": "Local ledger",
			"quota.dsUsed": "Used",
			"quota.today": "Today",
			"quota.cacheHit": "Cache hit rate",
			"quota.cacheHitShort": "cache",
			"quota.peak": "Peak",
			"quota.offPeak": "Off-peak",
			"quota.weekend": "Weekend",
			"quota.holiday": "Holiday",
			"quota.left": "{time} left",
			"quota.turn": "{time} → {name}",
			"quota.step5Old": "Legacy plan · no peak tiers",
			"quota.step5OldHint": "Legacy Step 5 has no time tiers; DeepSeek still has peak and off-peak.",
			"quota.deepseekSchedule": "DeepSeek: Mon–Fri 09:00–12:00, 14:00–18:00 (Beijing); public holidays are off-peak all day",
			"quota.step5Schedule": "Step 5 (new plan): Mon–Fri 09:00–12:00, 14:00–18:00 (Beijing); peak charges 2× credits",
			"quota.missing": "Step API key missing",
			"quota.missingHint": "Set the Step API key in Settings → StepFun quota.",
			"quota.invalidKey": "Invalid API key",
			"quota.invalidKeyHint": "StepFun rejected this key. Check it and try again.",
			"quota.error": "Read failed",
			"quota.errorHint": "Click the card to retry.",
			"quota.clickHint": "Click to refresh",
			"quota.deepseekHint": "The 10% DeepSeek monthly cap is estimated from this machine's DSH ledger; other devices or clients are not included.",
			"quota.tokens": "tokens",
			"quota.calls": "{n} calls",
			"quota.hitNote": "cache read ÷ total input",
			"quota.noCalls": "No local calls today",
			"quota.deepseekCapNote": "10% monthly cap",
			"quota.expires": "Subscription ends {time}",

			"settings.title": "StepFun quota / usage",
			"settings.intro": "Reads the official StepFun Step Plan usage endpoint and shows the total remaining quota plus DeepSeek's 10% monthly quota. DeepSeek usage is estimated from this machine's DSH ledger.",
			"settings.apiKey": "Step API key",
			"settings.apiKeyHint": "Stored in ~/.dsh/dsh-stepfun-quota.json on this machine only. The endpoint requires a bare Authorization header (not Bearer).",
			"settings.apiKeyPlaceholder": "Paste a Step Plan API key from platform.stepfun.com",
			"settings.saveKey": "Save key",
			"settings.keySaved": "Saved",
			"settings.keyMissing": "Enter a Step API key",
			"settings.keyConfigured": "Configured: {hint}",
			"settings.keyNone": "Not configured",
			"settings.clearKey": "Clear key",
			"settings.clearConfirm": "Clear the saved Step API key?",
			"settings.clearDone": "Cleared",
			"settings.oldPlan": "Step 5 legacy plan (paid before 2026-10-15, rights retained)",
			"settings.oldPlanHint": "When checked: Step 5 has no time tiers all day, while DeepSeek still has peak and off-peak. When unchecked: new Step 5 and DeepSeek both use peak/off-peak.",
			"settings.scheduleTitle": "Peak hours (Beijing time)",
			"settings.scheduleDeepseek": "DeepSeek V4.1 Flash: Mon–Fri 09:00–12:00 and 14:00–18:00; public holidays are off-peak all day.",
			"settings.scheduleStep5New": "Step 5 (new plan): same peak windows, credits charged at 2×.",
			"settings.scheduleStep5Old": "Step 5 (legacy plan): no time tiers; DeepSeek still has peak and off-peak.",
			"settings.ledgerTitle": "Local ledger",
			"settings.ledgerHint": "The official usage endpoint only reports the total quota, not per-model detail. DeepSeek's 10% quota percentage comes from Step Plan calls recorded by this DSH installation, priced with the official credit rates. Other devices or clients are not included.",
			"settings.ledgerToday": "Today",
			"settings.ledgerCycle": "This cycle",
			"settings.ledgerTokens": "tokens",
			"settings.ledgerCalls": "calls",
			"settings.ledgerCredits": "credits",
			"settings.ledgerDeepseek": "DeepSeek used",
			"settings.ledgerCache": "Cache hit rate",
			"settings.resetLedger": "Clear local ledger",
			"settings.resetConfirm": "Clear the local ledger? This only affects the DeepSeek estimate here, not the official StepFun quota.",
			"settings.resetDone": "Local ledger cleared",
			"settings.modelsTitle": "Model connection",
			"settings.modelsHint": "After saving a key, write the supported chat models into DSH's llm-pi-ai route (provider id: {routeId}) and store the key under the credential {env}.",
			"settings.modelsAuto": "Write model connections automatically after saving a key",
			"settings.modelsSync": "Sync now",
			"settings.modelsSyncing": "Syncing…",
			"settings.modelsNone": "No model connection written yet.",
			"settings.modelsCount": "{n} models written",
			"settings.modelsServices": "configEditor: {a} · credentials: {b}",
			"settings.modelsLast": "Last sync: {status} · {message}",
			"settings.holidaysTitle": "Extra holidays (optional)",
			"settings.holidaysHint": "Appended to the built-in 2026–2027 Chinese public holiday list; comma-separated YYYY-MM-DD.",
			"settings.holidaysPlaceholder": "2027-01-01, 2027-02-05",
			"settings.saveHolidays": "Save holidays",
			"settings.saved": "Saved",
			"settings.failed": "Save failed"
		};

		/* ---------------------------------- formatting helpers ---------------------------------- */

		function tr(raw, key, vars) {
			let text;
			try { text = typeof raw === "function" ? raw(key) : undefined; } catch (error) { text = undefined; }
			if (typeof text !== "string" || text === "" || text === key) text = zh[key] !== undefined ? zh[key] : key;
			if (vars !== null && typeof vars === "object") {
				for (const name of Object.keys(vars)) text = text.split("{" + name + "}").join(String(vars[name]));
			}
			return text;
		}

		function makeT(raw) { return function (key, vars) { return tr(raw, key, vars); }; }

		async function requestJson(url) {
			const response = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
			const text = await response.text();
			let data;
			try { data = JSON.parse(text); } catch (error) { data = undefined; }
			if (response.ok === false) throw new Error(data && (data.message || data.error) ? String(data.message || data.error) : "HTTP " + String(response.status));
			if (data === undefined || data === null || typeof data !== "object") throw new Error("bad response");
			return data;
		}

		async function postJson(url, body) {
			const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) });
			const text = await response.text();
			let data;
			try { data = JSON.parse(text); } catch (error) { data = undefined; }
			if (response.ok === false) throw new Error(data && (data.message || data.error) ? String(data.message || data.error) : "HTTP " + String(response.status));
			return data === undefined ? {} : data;
		}

		function trimZeros(s) { return s.indexOf(".") === -1 ? s : s.replace(/0+$/, "").replace(/\.$/, ""); }

		function compact(n) {
			const v = Number(n);
			if (Number.isFinite(v) === false) return "—";
			const a = Math.abs(v);
			const one = (x) => trimZeros(x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
			if (a >= 1e9) return one(v / 1e9) + "B";
			if (a >= 1e6) return one(v / 1e6) + "M";
			if (a >= 1e3) return one(v / 1e3) + "K";
			return trimZeros(v.toFixed(2));
		}

		function moneyText(credits) {
			const v = (Number(credits) || 0) / CREDITS_PER_CNY;
			return "¥" + v.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
		}

		function tokenText(n) { return compact(n) + " " + "tokens"; }

		function pctText(p) {
			if (typeof p !== "number" || Number.isFinite(p) === false) return "—";
			if (p >= 99.95) return "100%";
			if (p <= 0) return "0%";
			return trimZeros(p.toFixed(1)) + "%";
		}

		function widthOf(p) {
			if (typeof p !== "number" || Number.isFinite(p) === false) return 0;
			return Math.max(0, Math.min(100, Math.round(p * 10) / 10));
		}

		function toneOfPercent(p) {
			if (typeof p !== "number" || Number.isFinite(p) === false) return "unknown";
			if (p <= 15) return "bad";
			if (p <= 35) return "warn";
			return "ok";
		}

		function hitTier(rate) {
			if (rate < 0.3) return "bad";
			if (rate < 0.6) return "low";
			if (rate < 0.85) return "mid";
			if (rate < 0.95) return "good";
			return "great";
		}

		function spanText(ms) {
			let s = Math.max(0, Math.floor(ms / 1000));
			const d = Math.floor(s / 86400); s -= d * 86400;
			const h = Math.floor(s / 3600); s -= h * 3600;
			const m = Math.floor(s / 60);
			if (d > 0) return d + "天 " + h + "时";
			if (h > 0) return h + "时 " + m + "分";
			if (m > 0) return m + "分";
			return Math.max(1, Math.floor(ms / 1000)) + "秒";
		}

		function clockText(ms) {
			return new Date(ms + 8 * 3600000).toISOString().slice(11, 16);
		}

		function updatedText(fetchedAt, nowMs, t) {
			if (typeof fetchedAt !== "number" || Number.isFinite(fetchedAt) === false) return t("quota.loading");
			const delta = nowMs - fetchedAt;
			if (delta < 45000) return t("quota.updated");
			if (delta < 3600000) return t("quota.minutesAgo", { n: Math.max(1, Math.round(delta / 60000)) });
			return t("quota.updatedAt", { time: clockText(fetchedAt) });
		}

		function tierNodes(label, phase, nowMs, t, scheduleText) {
			if (phase === null || phase === undefined) return null;
			const crossed = nowMs >= phase.toMs;
			const peak = crossed ? phase.nextPeak === true : phase.peak === true;
			const left = phase.toMs - nowMs;
			let name;
			if (peak) name = t("quota.peak");
			else if (crossed === false && phase.holiday === true) name = t("quota.holiday");
			else if (crossed === false && phase.weekend === true) name = t("quota.weekend");
			else name = t("quota.offPeak");
			const leftText = left > 0 ? t("quota.left", { time: spanText(left) }) : "";
			const nextName = phase.nextPeak === true ? t("quota.peak") : t("quota.offPeak");
			const nextText = left > 0 ? t("quota.turn", { time: clockText(phase.toMs), name: nextName }) : "";
			const span = phase.toMs - phase.fromMs;
			const fraction = span > 0 ? Math.max(0, Math.min(1, (nowMs - phase.fromMs) / span)) : 0;
			const width = String(Math.max(2, Math.round(fraction * 100))) + "%";
			return h("span", { className: "sfq_tierGroup", key: label },
				h("span", { className: "sfq_tierLine", title: scheduleText },
					h("span", { className: "sfq_tierScope" }, label),
					h("span", { className: "sfq_tierDot", "data-peak": peak ? "1" : "0" }),
					h("span", { className: "sfq_tierName", "data-peak": peak ? "1" : "0" }, name),
					leftText === "" ? null : h("span", { className: "sfq_tierLeft" }, leftText),
					nextText === "" ? null : h("span", { className: "sfq_tierNext" }, nextText)),
				h("span", { className: "sfq_tierTrack", "data-peak": peak ? "1" : "0" },
					h("span", { className: "sfq_tierFill", "data-peak": peak ? "1" : "0", style: { width: width } })));
		}


		/* ---------------------------------- sidebar widget ---------------------------------- */

		function StepfunQuota(props) {
			const t = makeT(props.t);
			const [usage, setUsage] = react.useState(undefined);
			const [ledger, setLedger] = react.useState(undefined);
			const [busy, setBusy] = react.useState(false);
			const [nowMs, setNowMs] = react.useState(Date.now());
			const lastForced = react.useRef(0);

			const loadUsage = react.useCallback(async (force) => {
				try {
					const next = await requestJson(API + "/usage" + (force === true ? "?refresh=1" : ""));
					setUsage(next);
				} catch (error) {
					setUsage({ ok: false, error: "network", message: String(error && error.message || error), fetchedAt: Date.now() });
				}
			}, []);

			const loadLedger = react.useCallback(async () => {
				try {
					const next = await requestJson(API + "/ledger");
					if (next && next.ledger) setLedger(next.ledger);
				} catch (error) { /* ledger is optional */ }
			}, []);

			react.useEffect(() => {
				void loadUsage(false);
				void loadLedger();
				const timer = window.setInterval(() => { if (document.visibilityState !== "hidden") void loadUsage(false); }, POLL_MS);
				const ledgerTimer = window.setInterval(() => { if (document.visibilityState !== "hidden") void loadLedger(); }, LEDGER_POLL_MS);
				const ticker = window.setInterval(() => { if (document.visibilityState !== "hidden") setNowMs(Date.now()); }, 1000);
				const onVisible = () => { if (document.visibilityState === "visible") { setNowMs(Date.now()); void loadUsage(false); void loadLedger(); } };
				const onChanged = () => { setNowMs(Date.now()); void loadUsage(true); void loadLedger(); };
				document.addEventListener("visibilitychange", onVisible);
				window.addEventListener("dsh-stepfun-quota:changed", onChanged);
				let source;
				try {
					source = new window.EventSource(API + "/stream");
					source.addEventListener("ledger", (event) => {
						try { const data = JSON.parse(event.data); if (data && data.ledger) setLedger(data.ledger); } catch (error) { /* ignore */ }
						void loadUsage(false);
					});
				} catch (error) { source = undefined; }
				return () => {
					window.clearInterval(timer);
					window.clearInterval(ledgerTimer);
					window.clearInterval(ticker);
					document.removeEventListener("visibilitychange", onVisible);
					window.removeEventListener("dsh-stepfun-quota:changed", onChanged);
					if (source) source.close();
				};
			}, [loadUsage, loadLedger]);

			react.useEffect(() => {
				if (usage === undefined || usage === null || usage.ok !== true) return undefined;
				const tiers = usage.tiers || {};
				const edges = [];
				if (tiers.deepseek && typeof tiers.deepseek.toMs === "number") edges.push(tiers.deepseek.toMs);
				if (tiers.step5 && typeof tiers.step5.toMs === "number") edges.push(tiers.step5.toMs);
				const future = edges.filter((n) => n > Date.now());
				if (future.length === 0) return undefined;
				const wait = Math.min.apply(null, future) - Date.now() + 1200;
				const timer = window.setTimeout(() => { void loadUsage(false); }, Math.max(80, wait));
				return () => window.clearTimeout(timer);
			}, [usage, loadUsage]);

			const refresh = () => {
				const now = Date.now();
				if (now - lastForced.current < FORCE_COOLDOWN_MS) return;
				lastForced.current = now;
				setBusy(true);
				Promise.all([loadUsage(true), loadLedger()]).then(() => setBusy(false), () => setBusy(false));
			};

			const loading = usage === undefined;
			const ok = loading === false && usage !== null && usage.ok === true;
			const totalPct = ok ? usage.remainingPercent : null;
			const totalTone = toneOfPercent(totalPct);
			const planName = ok && typeof usage.planName === "string" ? usage.planName : "";
			const stamp = busy ? t("quota.refreshing") : updatedText(usage && usage.fetchedAt, nowMs, t);

			const body = [];
			body.push(h("span", { className: "sfq_top", key: "top" },
				h("span", { className: "sfq_mark", "aria-hidden": "true" },
					h("svg", { width: 14, height: 14, viewBox: "0 0 16 16", focusable: "false" },
						h("rect", { x: 1, y: 10, width: 4, height: 4, rx: 1, fill: "currentColor" }),
						h("rect", { x: 6, y: 6, width: 4, height: 4, rx: 1, fill: "currentColor" }),
						h("rect", { x: 11, y: 2, width: 4, height: 4, rx: 1, fill: "currentColor" }))),
				h("span", { className: "sfq_name" }, "StepFun"),
				planName === "" ? null : h("span", { className: "sfq_plan", title: planName }, planName)
			));

			if (loading) {
				body.push(h("span", { className: "sfq_stat", key: "loading" },
					h("span", { className: "sfq_head" },
						h("span", { className: "sfq_statLabel" }, t("quota.total")),
						h("span", { className: "sfq_pct", "data-tone": "unknown" }, t("quota.loading")))));
			} else if (ok === false) {
				const code = usage && usage.error;
				let label = t("quota.error");
				let hint = usage && usage.message ? String(usage.message) : t("quota.errorHint");
				if (code === "missing-key") { label = t("quota.missing"); hint = t("quota.missingHint"); }
				else if (code === "invalid-key") { label = t("quota.invalidKey"); hint = t("quota.invalidKeyHint"); }
				body.push(h("span", { className: "sfq_stat", key: "err" },
					h("span", { className: "sfq_head" },
						h("span", { className: "sfq_statLabel" }, t("quota.total")),
						h("span", { className: "sfq_pct", "data-tone": code === "missing-key" ? "unknown" : "bad" }, label))));
				body.push(h("span", { className: "sfq_note", key: "errhint" }, hint));
			} else {
				const resetMs = Number(usage.resetsAtMs) || 0;
				const resetLine = resetMs > 0 ? (resetMs > nowMs ? t("quota.resetIn", { time: spanText(resetMs - nowMs) }) : t("quota.resetting")) : "";
				body.push(h("span", { className: "sfq_stat", key: "total" },
					h("span", { className: "sfq_head" },
						h("span", { className: "sfq_statLabel" }, t("quota.total")),
						h("span", { className: "sfq_pct", "data-tone": totalTone }, pctText(totalPct))),
					h("span", { className: "sfq_bar", "data-tone": totalTone },
						h("span", { className: "sfq_fill", style: { width: String(widthOf(totalPct)) + "%" } })),
					h("span", { className: "sfq_foot" },
						h("span", { className: "sfq_resetNote" }, resetLine),
						h("span", { className: "sfq_money" }, moneyText(usage.remainingCredits) + " / " + moneyText(usage.totalCredits)))
				));

				const ds = usage.deepseek || {};
				const dsTone = toneOfPercent(ds.remainingPercent);
				body.push(h("span", { className: "sfq_stat sfq_statD", key: "ds", title: t("quota.deepseekHint") },
					h("span", { className: "sfq_head" },
						h("span", { className: "sfq_statLabel" }, t("quota.deepseek")),
						h("span", { className: "sfq_pct", "data-tone": dsTone }, pctText(ds.remainingPercent))),
					h("span", { className: "sfq_bar", "data-tone": dsTone },
						h("span", { className: "sfq_fill", style: { width: String(widthOf(ds.remainingPercent)) + "%" } })),
					h("span", { className: "sfq_foot" },
						h("span", { className: "sfq_resetNote" }, t("quota.dsUsed") + " " + moneyText(ds.usedCredits) + " · " + t("quota.dsCap") + " " + moneyText(ds.capCredits)),
						h("span", { className: "sfq_money" }, t("quota.dsLocal")))
				));

				const tiers = usage.tiers || {};
				const tierChildren = [];
				const deepseekTier = tierNodes("DeepSeek", tiers.deepseek, nowMs, t, t("quota.deepseekSchedule"));
				if (deepseekTier) tierChildren.push(deepseekTier);
				if (tiers.step5) {
					const stepTier = tierNodes("Step 5", tiers.step5, nowMs, t, t("quota.step5Schedule"));
					if (stepTier) tierChildren.push(stepTier);
				} else {
					tierChildren.push(h("span", { className: "sfq_tierLine sfq_tierFlat", key: "step5-old", title: t("quota.step5OldHint") },
						h("span", { className: "sfq_tierScope" }, "Step 5"),
						h("span", { className: "sfq_tierName" }, t("quota.step5Old"))));
				}
				if (tierChildren.length > 0) body.push(h("span", { className: "sfq_tiers", key: "tiers" }, tierChildren));

				const today = usage.ledger && usage.ledger.today ? usage.ledger.today : null;
				if (today !== null && Number(today.calls) > 0) {
					const calls = Number(today.calls) || 0;
					const hit = typeof today.cacheHit === "number" && Number.isFinite(today.cacheHit)
						? Math.max(0, Math.min(1, today.cacheHit)) : null;
					const hitText = hit === null ? "" : (hit * 100).toFixed(1) + "%";
					const detail = t("quota.calls", { n: calls }) + " · " + tokenText(today.tokens) + (hit === null ? "" : " · " + t("quota.cacheHit") + " " + hitText);
					body.push(h("span", { className: "sfq_meta", key: "today", title: detail },
						h("span", { className: "sfq_metaSpend" }, t("quota.today") + " " + moneyText(today.credits)),
						hit === null ? null : h("span", { className: "sfq_metaSep", "aria-hidden": "true" }, "·"),
						hit === null ? null : h("span", { className: "sfq_metaHit" }, t("quota.cacheHitShort") + " " + hitText),
						h("span", { className: "sfq_stamp" }, stamp)));
				} else {
					body.push(h("span", { className: "sfq_meta", key: "meta" },
						h("span", { className: "sfq_stamp" }, stamp)));
				}
			}

			const dsPctForLabel = ok && usage.deepseek ? usage.deepseek.remainingPercent : null;
			const headTitle = ok
				? t("quota.total") + " " + pctText(totalPct) + " · " + t("quota.deepseek") + " " + pctText(dsPctForLabel) + " · " + t("quota.clickHint")
				: t("quota.clickHint") + " · " + t("quota.deepseekHint");
			return h("div", { className: "sfq_root", "data-dsh-claude-footer-overlay": "" },
				h("div", { className: "sfq_box" },
					h("div", { className: "sfq_card" },
						h("button", {
							type: "button",
							className: "sfq_hit",
							"data-busy": busy ? "1" : undefined,
							title: headTitle,
							"aria-label": headTitle,
							"aria-busy": busy,
							onClick: refresh
						}, body)
					)
				)
			);
		}


		/* ---------------------------------- settings section ---------------------------------- */

		function StepfunSettings(props) {
			const t = makeT(props.t);
			const [data, setData] = react.useState(undefined);
			const [apiKey, setApiKey] = react.useState("");
			const [holidays, setHolidays] = react.useState("");
			const [oldPlan, setOldPlan] = react.useState(false);
			const [autoSync, setAutoSync] = react.useState(true);
			const [notice, setNotice] = react.useState("");
			const [tone, setTone] = react.useState("ok");
			const [busy, setBusy] = react.useState(false);
			const [ledger, setLedger] = react.useState(undefined);
			const [models, setModels] = react.useState(undefined);

			const loadAll = react.useCallback(async () => {
				try {
					const next = await requestJson(API + "/settings");
					setData(next);
					setLedger(next.ledger);
					setOldPlan(next.settings.oldPlan === true);
					setAutoSync(next.settings.autoSync !== false);
					setHolidays((next.settings.extraHolidays || []).join(", "));
					try { setModels(await requestJson(API + "/models")); } catch (error) { setModels(undefined); }
				} catch (error) {
					setNotice(String(error && error.message || error));
					setTone("bad");
				}
			}, []);

			react.useEffect(() => { void loadAll(); }, [loadAll]);

			const savePatch = async (patch, messageKey) => {
				setBusy(true);
				try {
					const next = await postJson(API + "/settings", patch);
					setData(next);
					setLedger(next.ledger);
					setNotice(t(messageKey || "settings.saved"));
					setTone("ok");
					window.dispatchEvent(new CustomEvent("dsh-stepfun-quota:changed"));
					try { setModels(await requestJson(API + "/models")); } catch (error) { /* optional */ }
					return next;
				} catch (error) {
					setNotice(t("settings.failed") + "：" + String(error && error.message || error));
					setTone("bad");
					return undefined;
				} finally {
					setBusy(false);
				}
			};

			const saveKey = () => {
				const value = apiKey.trim();
				if (value === "") { setNotice(t("settings.keyMissing")); setTone("bad"); return; }
				void savePatch({ apiKey: value }).then((next) => { if (next) setApiKey(""); });
			};

			const clearKey = () => {
				if (window.confirm(t("settings.clearConfirm")) === false) return;
				void savePatch({ clearKey: true }, "settings.clearDone");
			};

			const onOldPlan = (checked) => {
				setOldPlan(checked);
				void savePatch({ oldPlan: checked });
			};

			const onAutoSync = (checked) => {
				setAutoSync(checked);
				void savePatch({ autoSync: checked });
			};

			const saveHolidays = () => {
				const list = holidays.split(/[\s,，;；]+/).map((item) => item.trim()).filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item));
				void savePatch({ extraHolidays: list });
			};

			const resetLedger = async () => {
				if (window.confirm(t("settings.resetConfirm")) === false) return;
				setBusy(true);
				try {
					const next = await postJson(API + "/ledger/reset", {});
					setLedger(next.ledger);
					setNotice(t("settings.resetDone"));
					setTone("ok");
					window.dispatchEvent(new CustomEvent("dsh-stepfun-quota:changed"));
				} catch (error) {
					setNotice(String(error && error.message || error));
					setTone("bad");
				} finally { setBusy(false); }
			};

			const syncModels = async () => {
				setBusy(true);
				try {
					const result = await postJson(API + "/models/sync", {});
					setNotice(result && result.report ? String(result.report.status) + " · " + String(result.report.message) : t("settings.saved"));
					setTone(result && result.ok === true ? "ok" : "bad");
					try { setModels(await requestJson(API + "/models")); } catch (error) { /* optional */ }
					void loadAll();
				} catch (error) {
					setNotice(String(error && error.message || error));
					setTone("bad");
				} finally { setBusy(false); }
			};

			if (data === undefined) {
				return h("div", { className: "sfq_section" },
					h("h2", { className: "sfq_h2" }, t("settings.title")),
					h("p", { className: "sfq_intro" }, t("settings.intro")),
					h("span", { className: "sfq_notice" }, t("quota.loading")));
			}

			const settings = data.settings || {};
			const statRow = (label, value) => h("div", { className: "sfq_statRow", key: label },
				h("span", null, label),
				h("span", { className: "sfq_statValue" }, value));
			const today = ledger && ledger.today ? ledger.today : null;
			const cycle = ledger && ledger.cycle ? ledger.cycle : null;
			const route = models && models.route ? models.route : null;
			const lastSync = settings.lastSync || null;
			const services = models && models.services ? models.services : null;

			const keyForm = h("div", { className: "sfq_form", key: "key" },
				h("div", { className: "sfq_formTitle" }, t("settings.apiKey")),
				h("span", { className: "sfq_hint" }, settings.hasKey ? t("settings.keyConfigured", { hint: settings.keyHint }) : t("settings.keyNone")),
				h("input", {
					className: "sfq_input", type: "password", value: apiKey,
					placeholder: t("settings.apiKeyPlaceholder"), autoComplete: "off", spellCheck: false,
					onChange: (event) => setApiKey(event.target.value)
				}),
				h("span", { className: "sfq_hint" }, t("settings.apiKeyHint")),
				h("div", { className: "sfq_actions" },
					h("button", { type: "button", className: "sfq_btn sfq_btnPrimary", disabled: busy, onClick: saveKey }, t("settings.saveKey")),
					settings.hasKey ? h("button", { type: "button", className: "sfq_btn sfq_btnDanger", disabled: busy, onClick: clearKey }, t("settings.clearKey")) : null
				)
			);

			const planForm = h("div", { className: "sfq_form", key: "plan" },
				h("div", { className: "sfq_formTitle" }, t("settings.scheduleTitle")),
				h("span", { className: "sfq_hint" }, t("settings.scheduleDeepseek")),
				h("span", { className: "sfq_hint" }, t("settings.scheduleStep5New")),
				h("span", { className: "sfq_hint" }, t("settings.scheduleStep5Old")),
				h("label", { className: "sfq_check" },
					h("input", { type: "checkbox", checked: oldPlan, disabled: busy, onChange: (event) => onOldPlan(event.target.checked) }),
					h("span", null, t("settings.oldPlan"))),
				h("span", { className: "sfq_hint" }, t("settings.oldPlanHint"))
			);

			const ledgerForm = h("div", { className: "sfq_form", key: "ledger" },
				h("div", { className: "sfq_formTitle" }, t("settings.ledgerTitle")),
				h("span", { className: "sfq_hint" }, t("settings.ledgerHint")),
				h("div", { className: "sfq_stats" },
					today === null ? null : statRow(t("settings.ledgerToday"), tokenText(today.tokens) + " · " + moneyText(today.credits) + " · " + String(today.calls) + " " + t("settings.ledgerCalls")),
					cycle === null ? null : statRow(t("settings.ledgerCycle"), tokenText(cycle.tokens) + " · " + moneyText(cycle.credits)),
					cycle === null ? null : statRow(t("settings.ledgerDeepseek"), moneyText(cycle.deepseekCredits) + " · " + String(cycle.deepseekCalls) + " " + t("settings.ledgerCalls")),
					today === null || typeof today.cacheHit !== "number" ? null : statRow(t("settings.ledgerCache"), (today.cacheHit * 100).toFixed(1) + "%")
				),
				h("div", { className: "sfq_actions" },
					h("button", { type: "button", className: "sfq_btn", disabled: busy, onClick: () => void resetLedger() }, t("settings.resetLedger")))
			);

			const holidaysForm = h("div", { className: "sfq_form", key: "holidays" },
				h("div", { className: "sfq_formTitle" }, t("settings.holidaysTitle")),
				h("span", { className: "sfq_hint" }, t("settings.holidaysHint")),
				h("input", { className: "sfq_input", value: holidays, placeholder: t("settings.holidaysPlaceholder"), onChange: (event) => setHolidays(event.target.value) }),
				h("div", { className: "sfq_actions" },
					h("button", { type: "button", className: "sfq_btn", disabled: busy, onClick: saveHolidays }, t("settings.saveHolidays")))
			);

			const modelsForm = h("div", { className: "sfq_form", key: "models" },
				h("div", { className: "sfq_formTitle" }, t("settings.modelsTitle")),
				h("span", { className: "sfq_hint" }, t("settings.modelsHint", { routeId: settings.routeId, env: settings.apiKeyEnv })),
				services === null ? null : h("span", { className: "sfq_hint" }, t("settings.modelsServices", { a: services.configEditor ? "✓" : "✗", b: services.credentials ? "✓" : "✗" })),
				h("label", { className: "sfq_check" },
					h("input", { type: "checkbox", checked: autoSync, disabled: busy, onChange: (event) => onAutoSync(event.target.checked) }),
					h("span", null, t("settings.modelsAuto"))),
				route === null
					? h("span", { className: "sfq_hint" }, t("settings.modelsNone"))
					: h("div", { className: "sfq_route" },
						h("span", { className: "sfq_routeMeta" }, String(route.displayName || "") + " · " + String(route.baseURL || "")),
						h("span", { className: "sfq_routeMeta" }, t("settings.modelsCount", { n: Array.isArray(route.models) ? route.models.length : 0 }) + " · " + (Array.isArray(route.models) ? route.models.join(", ") : ""))),
				lastSync === null ? null : h("span", { className: "sfq_hint" }, t("settings.modelsLast", { status: String(lastSync.status || ""), message: String(lastSync.message || "") })),
				h("div", { className: "sfq_actions" },
					h("button", { type: "button", className: "sfq_btn", disabled: busy, onClick: () => void syncModels() }, busy ? t("settings.modelsSyncing") : t("settings.modelsSync")))
			);

			return h("div", { className: "sfq_section" },
				h("h2", { className: "sfq_h2" }, t("settings.title")),
				h("p", { className: "sfq_intro" }, t("settings.intro")),
				keyForm,
				planForm,
				ledgerForm,
				modelsForm,
				holidaysForm,
				notice === "" ? null : h("span", { className: "sfq_notice", "data-tone": tone }, notice)
			);
		}

		const inject = ["slots", "locale"];

		function apply(ctx) {
			const namespace = "dsh-stepfun-quota";
			ctx.effect(() => ctx.locale.register(namespace, { zh: zh, en: en }), "dsh-stepfun-quota: dictionaries");
			ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
				name: "sidebar.footer.action",
				id: "dsh-stepfun-quota",
				order: 10,
				registrant: "dsh-stepfun-quota",
				locale: namespace
			}, StepfunQuota));
			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: "dsh-stepfun-quota",
				order: 41,
				label: () => "StepFun 额度",
				locale: namespace
			}, StepfunSettings));
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
