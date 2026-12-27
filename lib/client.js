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
		const WEB_CAPTURE_SCRIPT = String.raw`(async () => {
			const planPath = '/api/step.openapi.devcenter.Dashboard/GetStepPlanStatus';
			const usagePath = '/api/step.openapi.devcenter.Dashboard/QueryStepPlanUsages';
			const ratePath = '/api/step.openapi.devcenter.Dashboard/QueryStepPlanRateLimit';
			let webId = '';
			try {
				const raw = localStorage.getItem('web_id') || '""';
				try { const parsed = JSON.parse(raw); webId = parsed === null || parsed === undefined ? '' : String(parsed); } catch (error) { webId = String(raw); }
			} catch (error) {}
			const headers = {
				'content-type': 'application/json',
				'connect-protocol-version': '1',
				'oasis-appid': '10300',
				'oasis-platform': 'web',
				'oasis-webid': webId
			};
			const post = async (path, body) => {
				try {
					const response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body || {}), credentials: 'include' });
					const text = await response.text();
					let data = null;
					try { data = JSON.parse(text); } catch (error) {}
					if (response.ok === false || data === null || typeof data !== 'object') {
						const message = data && typeof data === 'object' ? (data.message || (data.error && data.error.message) || ('HTTP ' + String(response.status))) : ('HTTP ' + String(response.status));
						return { ok: false, status: response.status, message: String(message) };
					}
					return { ok: true, status: response.status, data };
				} catch (error) { return { ok: false, status: 0, message: String(error && error.message || error) }; }
			};
			const plan = await post(planPath, {});
			if (plan.ok !== true) return { ok: false, step: 'plan', message: plan.message };
			const sub = plan.data && plan.data.subscription ? plan.data.subscription : null;
			const startMs = Number(sub && sub.activated_at) * 1000;
			const expiryMs = Number(sub && sub.expired_at) * 1000;
			if (!(startMs > 0) || !(expiryMs > startMs)) return { ok: false, step: 'plan', message: '官网订阅状态缺少起止时间' };
			const records = [];
			for (let page = 1; page <= 20; page += 1) {
				const usage = await post(usagePath, { startTime: String(startMs), toTime: String(Date.now()), page, pageSize: 2000, granularHour: 1 });
				if (usage.ok !== true) return { ok: false, step: 'usage', message: usage.message };
				const recs = usage.data && Array.isArray(usage.data.records) ? usage.data.records : [];
				if (recs.length === 0) break;
				const first = recs[0] || {};
				let modelKey = null;
				for (const key of Object.keys(first)) if (/^(model|model_name|modelname|model_id|modelid|model_type|modeltype|model_code|model_key|modelkey)$/i.test(key)) { modelKey = key; break; }
				if (modelKey === null) for (const key of Object.keys(first)) if (/model/i.test(key) && typeof first[key] !== 'object') { modelKey = key; break; }
				if (modelKey === null) return { ok: false, step: 'usage', message: '官网用量明细缺少模型字段' };
				for (const rec of recs) {
					if (rec === null || typeof rec !== 'object') continue;
					const model = rec[modelKey] === null || rec[modelKey] === undefined ? '' : String(rec[modelKey]);
					if (/deepseek/i.test(model) === false) continue;
					records.push({ from_time: rec.from_time, model, credit_consumed: rec.credit_consumed, calls: rec.calls, in_amount: rec.in_amount, out_amount: rec.out_amount });
				}
				if (recs.length < 2000) break;
			}
			const rate = await post(ratePath, {});
			if (rate.ok !== true) return { ok: false, step: 'rate', message: rate.message };
			const rateData = rate.data && rate.data.plan_credit_rate_limit ? rate.data.plan_credit_rate_limit : {};
			const buckets = Array.isArray(rateData.credit_buckets) ? rateData.credit_buckets : [];
			let cookie = '';
			try { cookie = document.cookie; } catch (error) {}
			return {
				ok: true,
				webId,
				cookie,
				planStatus: { subscription: { activated_at: sub.activated_at, expired_at: sub.expired_at } },
				usage: { records },
				rateLimit: { plan_credit_rate_limit: { credit_buckets: buckets.map((bucket) => ({ credit_total: bucket.credit_total, credit_residual: bucket.credit_residual })) } }
			};
		})()`;

		const css = `
			.sfq_root, .sfq_section {
				--sfq-brand: #00a9ff;
				--sfq-ds: #4d6bfe;
				--sfq-ink: var(--dsw-alias-label-primary, #182132);
				--sfq-muted: var(--dsw-alias-label-secondary, #606b7b);
				--sfq-surface: var(--dsw-alias-bg-layer-1, #fff);
				--sfq-line: color-mix(in srgb, var(--sfq-ink) 11%, transparent);
				--sfq-soft: color-mix(in srgb, var(--sfq-ink) 3.5%, transparent);
				--sfq-accent: var(--dsw-alias-state-business-primary, #365bdd);
				--sfq-green: #17ac78;
				--sfq-amber: #e89926;
				--sfq-error: var(--dsw-alias-state-error-primary, #cd3737);
				--sfq-success: color-mix(in srgb, var(--sfq-green) 65%, var(--sfq-ink));
				width: 100%;
				min-width: 0;
				font: 13px/1.5 var(--dsw-font-family, system-ui, sans-serif);
				font-variant-numeric: tabular-nums;
				color: var(--sfq-ink);
				text-align: left;
				white-space: normal;
				overflow-wrap: anywhere;
			}
			:is(.sfq_root, .sfq_section), :is(.sfq_root, .sfq_section) * { box-sizing: border-box; }
			:is(.sfq_root, .sfq_section) :focus-visible {
				outline: 2px solid var(--dsw-focus-ring-color, var(--sfq-accent));
				outline-offset: 2px;
			}
			.sfq_root { display: block; padding: 0 6px 6px; container-type: inline-size; }
			.sfq_root:is([data-dsh-claude-footer-hidden],[data-dsh-claude-footer-overlay]) { display: block !important; }
			[data-dsh-claude-part~=foot-area] [data-dsh-claude-part~=footer-actions]:has(.sfq_root) {
				width: 100% !important;
				height: auto !important;
				line-height: normal !important;
				font-size: inherit !important;
				position: static !important;
			}
			.sfq_card {
				display: flex;
				flex-direction: column;
				align-items: stretch;
				width: 100%;
				margin: 0;
				--sfq-gutter: 13px;
				padding: 12px var(--sfq-gutter) 0;
				border: 1px solid var(--sfq-line);
				border-radius: 15px;
				background: var(--sfq-surface);
				color: inherit;
				font: inherit;
				text-align: inherit;
				white-space: normal;
				cursor: pointer;
				box-shadow: 0 2px 5px rgba(25, 43, 72, .035);
				transition: border-color .18s, box-shadow .18s;
			}
			.sfq_card:hover {
				border-color: color-mix(in srgb, var(--sfq-brand) 35%, var(--sfq-line));
				box-shadow: 0 3px 12px rgba(25, 67, 117, .08);
			}
			.sfq_top, .sfq_head, .sfq_foot, .sfq_tierLine, .sfq_timing, .sfq_meta, .sfq_row {
				display: flex;
				align-items: center;
				gap: 6px;
			}
			.sfq_mark {
				display: inline-flex;
				flex: none;
				align-items: center;
				justify-content: center;
				width: 21px;
				height: 21px;
				color: white;
				background: var(--sfq-brand);
				border-radius: 6px;
			}
			.sfq_name { flex: none; font-size: 14px; font-weight: 700; letter-spacing: -.025em; }
			.sfq_plan {
				font-size: 11px;
				padding: 1px 6px;
				background: var(--sfq-soft);
				border-radius: 5px;
				color: var(--sfq-muted);
				overflow: hidden;
				text-overflow: ellipsis;
				white-space: nowrap;
			}
			.sfq_refresh { margin-left: auto; flex: none; color: var(--sfq-muted); transition: color .18s; }
			.sfq_refresh path { transform-origin: center; transition: transform .2s; }
			.sfq_card:hover .sfq_refresh { color: var(--sfq-accent); }
			.sfq_card:hover .sfq_refresh path { transform: rotate(35deg); }
			.sfq_card:active .sfq_refresh path { transform: rotate(90deg); }
			.sfq_card[aria-busy=true] { cursor: progress; }
			.sfq_card[aria-busy=true] .sfq_refresh path { animation: sfq_spin 1s linear infinite; }
			@keyframes sfq_spin { to { transform: rotate(360deg); } }

			.sfq_stat { --sfq-bar: var(--sfq-brand); margin-top: 13px; }
			.sfq_statD { --sfq-bar: var(--sfq-ds); }
			.sfq_head, .sfq_foot { justify-content: space-between; flex-wrap: wrap; gap: 2px 5px; }
			.sfq_head { font-size: 12px; font-weight: 550; }
			.sfq_pct { font-size: 21px; line-height: 1.1; font-weight: 650; letter-spacing: -.035em; }
			.sfq_unit { font-size: 13px; margin-left: 1px; letter-spacing: 0; }
			.sfq_stat[data-tone=bad] { --sfq-bar: var(--sfq-error); }
			.sfq_stat[data-tone=warn] { --sfq-bar: var(--sfq-amber); }
			.sfq_stat[data-tone=unknown] { --sfq-bar: var(--sfq-muted); }
			.sfq_stat[data-tone=warn] .sfq_pct { color: color-mix(in srgb, var(--sfq-amber) 68%, var(--sfq-ink)); }
			.sfq_stat[data-tone=bad] .sfq_pct, .sfq_notice[data-tone=bad] { color: var(--sfq-error); }
			.sfq_bar {
				display: block;
				overflow: hidden;
				height: 6px;
				border-radius: 6px;
				margin: 6px 0 4px;
				background: color-mix(in srgb, var(--sfq-bar) 15%, transparent);
			}
			.sfq_fill {
				display: block;
				height: 100%;
				border-radius: inherit;
				background: var(--sfq-bar);
				transform-origin: left;
				transition: transform .35s, background .25s;
			}
			.sfq_foot, .sfq_tiers, .sfq_meta { font-size: 11px; line-height: 1.45; color: var(--sfq-muted); }
			.sfq_money { color: var(--sfq-ink); font-weight: 500; }
			.sfq_tiers { display: grid; gap: 8px; margin-top: 12px; padding: 10px 0; border-top: 1px solid var(--sfq-line); }
			.sfq_tierGroup { --sfq-bar: var(--sfq-green); }
			.sfq_tierGroup[data-peak=true] { --sfq-bar: var(--sfq-amber); }
			.sfq_tierLine, .sfq_meta { flex-wrap: wrap; gap: 3px 6px; }
			.sfq_tierScope { color: var(--sfq-ink); font-weight: 550; font-size: 11.5px; }
			.sfq_tierName {
				display: inline-flex;
				align-items: center;
				gap: 4px;
				color: color-mix(in srgb, var(--sfq-bar) 65%, var(--sfq-ink));
				font-weight: 600;
			}
			.sfq_tierName::before, .sfq_status::before {
				content: "";
				width: 6px;
				height: 6px;
				flex: none;
				border-radius: 50%;
				background: var(--sfq-bar, currentColor);
			}
			.sfq_timing { gap: 9px; margin-top: 3px; }
			.sfq_timing .sfq_bar { flex: 1; height: 3px; margin: 0; }
			.sfq_end { margin-left: auto; }
			.sfq_meta {
				background: var(--sfq-soft);
				border-radius: 0 0 14px 14px;
				margin: 0 calc(-1 * var(--sfq-gutter));
				padding: 8px var(--sfq-gutter);
				gap: 3px 10px;
			}
			.sfq_meta b { color: var(--sfq-ink); font-weight: 600; }
			@container (max-width: 225px) {
				.sfq_card { --sfq-gutter: 9px; }
				.sfq_stat { margin-top: 10px; }
				.sfq_pct { font-size: 18px; }
				.sfq_meta { column-gap: 6px; }
			}
			.sfq_root[data-compact] { width: 48px; padding: 0 4px 6px; }
			.sfq_root[data-compact] .sfq_card { padding: 7px 5px; border-radius: 10px; }
			.sfq_root[data-compact] .sfq_top { justify-content: center; }
			.sfq_root[data-compact] .sfq_stat { margin-top: 4px; pointer-events: none; }
			.sfq_root[data-compact] .sfq_bar { height: 3px; margin: 0; }
			.sfq_root[data-compact] :is(.sfq_name, .sfq_plan, .sfq_refresh, .sfq_head, .sfq_foot, .sfq_tiers, .sfq_meta, .sfq_message) { display: none; }
			.sfq_root[data-compact] .sfq_card[aria-busy=true] .sfq_mark { animation: sfq_pulse .75s ease-in-out infinite alternate; }
			.sfq_root[data-compact] .sfq_card:has(.sfq_message strong) .sfq_mark { background: var(--sfq-muted); }
			.sfq_message { display: grid; gap: 4px; padding: 13px 0; }
			.sfq_skeleton { display: block; height: 6px; border-radius: 6px; background: var(--sfq-line); animation: sfq_pulse 1s ease-in-out infinite alternate; }
			@keyframes sfq_pulse { to { opacity: .35; } }

			.sfq_section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; max-width: 680px; container-type: inline-size; }
			.sfq_h2 { margin: 0; font-size: 19px; font-weight: 650; letter-spacing: -.02em; }
			.sfq_intro { margin: 4px 0 0; line-height: 1.65; color: var(--sfq-muted); }
			.sfq_form {
				background: var(--dsw-alias-settings-card-fill, var(--sfq-surface));
				border: 1px solid var(--dsw-alias-settings-card-stroke, var(--sfq-line));
				border-radius: 14px;
				padding: 0 18px;
			}
			.sfq_group { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 16px 0; }
			.sfq_group + .sfq_group { border-top: 1px solid var(--sfq-line); }
			.sfq_row { flex-wrap: wrap; gap: 8px; justify-content: space-between; }
			.sfq_formTitle { margin: 0; display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; }
			.sfq_formTitle svg { flex: none; color: var(--sfq-accent); }
			.sfq_status { display: inline-flex; align-items: center; gap: 5px; color: var(--sfq-muted); font-size: 12px; }
			.sfq_status[data-ready=true], .sfq_notice[data-tone=ok] { color: var(--sfq-success); }
			.sfq_hint, .sfq_notice, .sfq_details { font-size: 12px; line-height: 1.6; color: var(--sfq-muted); }
			.sfq_details summary { cursor: pointer; width: fit-content; }
			.sfq_details summary:hover { color: var(--sfq-ink); }
			.sfq_details > div { padding-top: 5px; overflow-wrap: anywhere; }
			.sfq_input {
				flex: 1 1 180px;
				min-width: 0;
				height: 35px;
				padding: 0 11px;
				border: 1px solid var(--dsw-alias-border-l3, var(--sfq-line));
				border-radius: 8px;
				background: var(--dsw-alias-bg-base, var(--sfq-surface));
				color: inherit;
				font: inherit;
				transition: border-color .18s;
			}
			.sfq_input::placeholder { color: var(--dsw-alias-label-tertiary, var(--sfq-muted)); }
			.sfq_input:hover { border-color: var(--sfq-muted); }
			.sfq_input:focus { outline-offset: 0; border-color: transparent; }
			.sfq_input[aria-invalid=true] { border-color: var(--sfq-error); }
			.sfq_textarea { flex: 1 1 100%; min-height: 62px; height: auto; padding: 8px 11px; font-family: ui-monospace, "Cascadia Code", Consolas, monospace; line-height: 1.5; resize: vertical; }
			.sfq_loginBox { display: flex; flex-direction: column; gap: 8px; margin: 4px 0 2px; }
			.sfq_loginHost { display: block; width: 100%; height: 480px; overflow: hidden; border: 1px solid var(--sfq-line); border-radius: 10px; background: #fff; }
			.sfq_webview { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
			.sfq_btn {
				display: inline-flex;
				align-items: center;
				justify-content: center;
				min-height: 34px;
				padding: 5px 13px;
				border: 1px solid var(--dsw-alias-border-l3, var(--sfq-line));
				border-radius: 8px;
				background: transparent;
				color: inherit;
				font: inherit;
				font-weight: 500;
				cursor: pointer;
				transition: background .18s, transform .18s, opacity .18s;
			}
			.sfq_btn:enabled:hover { background: var(--sfq-soft); }
			.sfq_btn:enabled:active { transform: translateY(1px); }
			.sfq_btn.sfq_btnPrimary { border-color: transparent; background: var(--sfq-ink); color: var(--sfq-surface); }
			.sfq_btn.sfq_btnPrimary:enabled:hover { background: color-mix(in srgb, var(--sfq-ink) 82%, var(--sfq-surface)); }
			.sfq_btnDanger { font-size: 12px; min-height: 26px; color: color-mix(in srgb, var(--sfq-error) 75%, var(--sfq-ink)); border: 0; padding: 3px 6px; }
			.sfq_btnDanger:enabled:hover { background: color-mix(in srgb, var(--sfq-error) 8%, transparent); }
			.sfq_btn.sfq_btnLink { min-height: 0; padding: 0; border: 0; background: transparent; color: var(--sfq-accent); font-size: 12px; }
			.sfq_btn.sfq_btnLink:enabled:hover { background: transparent; text-decoration: underline; }
			.sfq_link { color: var(--sfq-accent); text-decoration: none; font-size: 12px; }
			.sfq_link:hover { text-decoration: underline; }
			.sfq_btn:disabled, .sfq_check input:disabled { opacity: .55; cursor: default; }
			.sfq_check { display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer; }
			.sfq_check input {
				appearance: none;
				display: flex;
				flex: none;
				margin: 0;
				width: 34px;
				height: 20px;
				padding: 3px;
				border: 0;
				border-radius: 12px;
				background: color-mix(in srgb, var(--sfq-ink) 26%, transparent);
				cursor: pointer;
				transition: background .18s;
			}
			.sfq_check input::before { content: ""; width: 14px; height: 14px; border-radius: 50%; background: white; transition: transform .18s; }
			.sfq_check input:checked { background: var(--sfq-accent); }
			.sfq_check input:checked::before { transform: translateX(14px); }
			.sfq_account { display: grid; gap: 8px; }
			.sfq_accountLabel { font-size: 13px; font-weight: 600; }
			.sfq_seg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
			.sfq_segBtn {
				position: relative; display: grid; gap: 2px; align-content: start; padding: 8px 10px 8px 30px;
				border: 1px solid var(--dsw-alias-border-l3, var(--sfq-line)); border-radius: 9px;
				cursor: pointer; transition: border-color .18s, background .18s;
			}
			.sfq_segBtn:has(input:checked) { border-color: var(--sfq-accent); background: color-mix(in srgb, var(--sfq-accent) 9%, transparent); }
			.sfq_segBtn:has(input:disabled) { opacity: .55; cursor: default; }
			.sfq_segBtn input { position: absolute; left: 10px; top: 11px; width: 13px; height: 13px; margin: 0; accent-color: var(--sfq-accent); }
			.sfq_segLabel { font-size: 13px; font-weight: 600; }
			.sfq_segHint { font-size: 11px; line-height: 1.5; color: var(--sfq-muted); }
			.sfq_rules { display: grid; gap: 4px; background: var(--sfq-soft); border-radius: 9px; padding: 10px 12px; }
			.sfq_stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 20px; }
			.sfq_statValue { display: block; font-size: 21px; font-weight: 600; line-height: 1.4; letter-spacing: -.025em; }
			@container (max-width: 390px) {
				.sfq_form { padding: 0 12px; }
				.sfq_stats { gap: 12px; }
				.sfq_seg { grid-template-columns: 1fr; }
				.sfq_statValue { font-size: 18px; }
				.sfq_row .sfq_input { flex-basis: 150px; }
				.sfq_stats .sfq_hint { text-wrap: balance; }
			}
			@media (prefers-reduced-motion: reduce) {
				.sfq_root *, .sfq_section *, .sfq_check input::before { animation: none !important; transition: none !important; }
			}
		`;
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
			"quota.total": "套餐剩余",
			"quota.deepseek": "DeepSeek 剩余",
			"quota.resetIn": "{time}后重置",
			"quota.resetting": "即将重置",
			"quota.dsLocal": "本机估算",
			"quota.dsUsed": "已用",
			"quota.today": "今日",
			"quota.cacheHit": "缓存命中率",
			"quota.cacheHitShort": "缓存",
			"quota.peak": "高峰",
			"quota.offPeak": "低谷",
			"quota.weekend": "周末低谷",
			"quota.holiday": "节假日低谷",
			"quota.left": "剩 {time}",
			"quota.turn": "{time} 转{name}",
			"quota.step5Old": "老账号 · 无峰谷",
			"quota.step5OldHint": "老账号的 Step 官方模型不受分时扣减影响；DeepSeek 仍按峰谷计费。",
			"quota.deepseekSchedule": "DeepSeek：周一至周五 09:00–12:00、14:00–18:00（北京时间），法定节假日全天低谷",
			"quota.step5Schedule": "Step 5（新账号）：周一至周五 09:00–12:00、14:00–18:00（北京时间），高峰 2 倍扣减",
			"quota.missing": "尚未配置密钥",
			"quota.missingHint": "前往「设置 → StepFun 额度」填写密钥。",
			"quota.invalidKey": "密钥无效",
			"quota.invalidKeyHint": "请在「设置 → StepFun 额度」检查或更换密钥。",
			"quota.error": "读取失败",
			"quota.errorHint": "点一下卡片重试。",
			"quota.clickHint": "点击刷新",
			"quota.deepseekHint": "DeepSeek 每月上限为套餐总额的 10%。已用量仅根据本机 DSH 调用估算。",
			"quota.calls": "{n} 次调用",
			"quota.hitNote": "缓存读 ÷ 全部输入",
			"quota.noCalls": "今日暂无本机调用",
			"quota.days": "{d}天 {h}时",
			"quota.hours": "{h}时 {m}分",
			"quota.minutes": "{m}分",
			"quota.seconds": "{s}秒",
			"quota.dsCalibrated": "已预校对",
			"quota.deepseekHintCalibrated": "以 {time} 的预校对为起点，之后只扣本机 DSH 新增的 DeepSeek 调用。",
			"quota.dsWeb": "官网数据",
			"quota.deepseekHintWeb": "来自 StepFun 官网 Dashboard 的 DeepSeek 用量（{time}）。",
			"quota.deepseekHintWebError": "官网数据获取失败，当前回退本机估算：{message}",

			"settings.title": "StepFun 额度与用量",
			"settings.intro": "套餐余额来自 StepFun 官方接口。DeepSeek 月度上限为套餐总额的 10%，默认由本机账本估算，可预校对或切换网页登录模式。",
			"settings.apiKey": "接口密钥",
			"settings.apiKeyHint": "密钥仅保存在本机的 ~/.dsh/dsh-stepfun-quota.json",
			"settings.apiKeyPlaceholder": "粘贴 Step Plan 密钥",
			"settings.saveKey": "保存密钥",
			"settings.keySaved": "已保存",
			"settings.keyMissing": "请先填写密钥",
			"settings.keyConfigured": "已配置  {hint}",
			"settings.keyNone": "尚未配置",
			"settings.clearKey": "清除密钥",
			"settings.clearConfirm": "确定清除已保存的密钥？",
			"settings.clearDone": "已清除",
			"settings.accountType": "账号类型",
			"settings.accountTypeHint": "以首次付费订阅 Step Plan 的时间为准：2026-10-15 前已付费并保留权益的是老账号；不确定时选「新账号」。",
			"settings.accountNew": "新账号",
			"settings.accountNewHint": "Step 5 与 DeepSeek 都有峰谷，高峰 2 倍扣减",
			"settings.accountOld": "老账号",
			"settings.accountOldHint": "2026-10-15 前付费并保留权益：Step 官方模型无峰谷，DeepSeek 仍有峰谷",
			"settings.scheduleTitle": "峰谷时段（北京时间）",
			"settings.scheduleDeepseek": "DeepSeek：周一至周五 09:00–12:00、14:00–18:00 高峰 2 倍扣减；法定节假日全天低谷。",
			"settings.scheduleStep5New": "Step 5（新账号）：同一时段高峰 2 倍扣减，法定节假日也按高峰计费。",
			"settings.scheduleStep5Old": "Step 官方模型（老账号）：全天平价，无峰谷。",
			"settings.ledgerTitle": "本机账本",
			"settings.ledgerHint": "仅统计本机 DSH 的 Step Plan 调用，按官方单价折算。其他设备和客户端的用量未计入。",
			"settings.ledgerToday": "今日",
			"settings.ledgerCycle": "本周期",
			"settings.ledgerDeepseek": "本周期 DeepSeek 账本",
			"settings.ledgerCache": "今日缓存命中率",
			"settings.resetLedger": "清空本机账本",
			"settings.resetConfirm": "确定清空本机账本？只影响这里的 DeepSeek 估算，不影响 StepFun 官方额度。",
			"settings.resetDone": "本机账本已清空",
			"settings.modelsTitle": "模型连接",
			"settings.modelsHint": "同步会将 Step Plan 对话模型写入 llm-pi-ai 路由 {routeId}，将密钥保存到凭据 {env}。",
			"settings.modelsAuto": "保存密钥后自动同步模型",
			"settings.modelsSync": "立即同步",
			"settings.modelsSyncing": "同步中…",
			"settings.modelsNone": "尚未同步模型",
			"settings.modelsCount": "已同步 {n} 个模型",
			"settings.modelsServices": "configEditor：{a} · credentials：{b}",
			"settings.modelsLast": "上次同步：{status} · {message}",
			"settings.holidaysTitle": "额外节假日（可选）",
			"settings.holidaysHint": "已内置 2026–2027 年法定节假日。可追加 DeepSeek 全天低谷日期，多个日期用逗号分隔。",
			"settings.holidaysPlaceholder": "2027-01-01, 2027-02-05",
			"settings.saveHolidays": "保存节假日",
			"settings.saved": "已保存",
			"settings.failed": "保存失败",
			"settings.retry": "重新加载",
			"settings.saving": "保存中…",
			"settings.invalidDate": "请按 YYYY-MM-DD 格式填写有效日期。「{day}」无效。",
			"settings.tooManyDates": "最多可填写 200 个日期。",
			"settings.calibrationTitle": "DeepSeek 剩余额度预校对",
			"settings.calibrationHint": "在 StepFun 用户中心 →「用量和费用 → 使用详情 → Step Plan」查看「DeepSeek 额度剩余」的百分比（例如 96%），填在下面。",
			"settings.calibrationOfficial": "打开 StepFun 用户中心",
			"settings.calibrationLimit": "本月上限 {cap} · 本机账本本周期 {ledger}",
			"settings.calibrationCurrent": "当前显示：剩余 {remaining}（{percent}）",
			"settings.calibrationUseEstimate": "填入当前估算",
			"settings.calibrationLabel": "当前剩余百分比（%）",
			"settings.calibrationPlaceholder": "例如 96",
			"settings.calibrationSave": "保存预校对",
			"settings.calibrationSaved": "已保存预校对",
			"settings.calibrationClear": "清除预校对",
			"settings.calibrationClearConfirm": "清除预校对后，DeepSeek 剩余会恢复为本机账本估算。确定清除？",
			"settings.calibrationCleared": "已清除预校对，恢复为本机账本估算",
			"settings.calibrationInvalid": "请输入 0 到 100 之间的百分比，例如 96。",
			"settings.calibrationTooHigh": "百分比不能超过 100。",
			"settings.calibrationNeedUsage": "需要先填写有效的 Step API Key，并成功读取当前额度后才能预校对。",
			"settings.calibrationActive": "已预校对：剩余 {remaining}（{percent}） · {time}",
			"settings.calibrationAdded": "校准后本机新增 {amount} · {n} 次调用",
			"settings.calibrationStaleCycle": "上次预校对属于上一个周期，已失效。请重新预校对。",
			"settings.calibrationStaleCap": "本月 DeepSeek 上限已变化，上次预校对已失效。请重新预校对。",
			"settings.calibrationNote": "预校对按官网的剩余百分比换算为 Credit 并保存为起点；之后仍只扣本机新增调用，其他设备或客户端的用量不计入。周期重置或额度上限变化后自动失效。",
			"settings.sourceTitle": "DeepSeek 数据来源",
			"settings.sourceLocal": "本地估算（默认）",
			"settings.sourceLocalHint": "本机 DSH 账本 + 官方 Credit 价目",
			"settings.sourceWeb": "网页登录模式",
			"settings.sourceWebHint": "官网 Dashboard 的按模型用量",
			"settings.sourceHint": "默认使用本机估算。网页登录模式会调用 platform.stepfun.com 的 Dashboard 接口，按官网的 DeepSeek 模型明细直接计算。",
			"settings.sourceSwitched": "数据来源已切换",
			"settings.webTitle": "网页登录信息",
			"settings.webHint": "网页登录模式需要 platform.stepfun.com 的登录态。推荐直接在当前界面登录；也可在下方手动填写 web_id 和 Cookie。Cookie 只保存在本机，并且只用于请求 platform.stepfun.com。",
			"settings.webIdLabel": "官网 web_id",
			"settings.webIdPlaceholder": "粘贴 localStorage 里的 web_id",
			"settings.webCookieLabel": "官网 Cookie",
			"settings.webCookiePlaceholder": "粘贴 platform.stepfun.com 的 Cookie 请求头",
			"settings.webCookieConfigured": "已保存 Cookie {hint}",
			"settings.webCookieMissing": "尚未保存 Cookie",
			"settings.webSessionSave": "保存网页登录信息",
			"settings.webSessionSaved": "网页登录信息已保存",
			"settings.webSessionCleared": "网页登录信息已清除，数据来源已切回本地估算",
			"settings.webClear": "清除网页登录信息",
			"settings.webClearConfirm": "确定清除官网 web_id 和 Cookie？数据来源会切回本地估算。",
			"settings.webMissing": "请先填写 web_id 和 Cookie。",
			"settings.webHelpSummary": "如何获取 web_id 和 Cookie？",
			"settings.webHelpStep1": "1. 用浏览器打开 platform.stepfun.com 并登录用户中心。",
			"settings.webHelpStep2": "2. 按 F12 打开开发者工具，在 Console 运行 localStorage.getItem('web_id')，复制结果（可带引号）。",
			"settings.webHelpStep3": "3. 在 Network 里刷新页面，点任意 step.openapi.devcenter.Dashboard 请求，复制 Request Headers 的 Cookie 整行。",
			"settings.webHelpStep4": "4. 保存网页登录信息后刷新额度；显示「官网数据」即成功。",
			"settings.webHelpWarning": "Cookie 含登录凭据，请勿分享；只保存在本机设置文件，只发送给 platform.stepfun.com。",
			"settings.webConnected": "官网数据已连接：DeepSeek 剩余 {percent}（已用 {used} / 上限 {cap}）· {time}",
			"settings.webFailed": "官网数据获取失败：{message}",
			"settings.webWaiting": "官网数据读取中…",
			"settings.webNeedUsage": "需要先填写有效的 Step API Key 并成功读取当前套餐额度。",
			"settings.webLoginOpen": "在当前界面登录 StepFun 官网",
			"settings.webLoginRefresh": "重新读取官网数据",
			"settings.webLoginClose": "关闭登录窗口",
			"settings.webLoginRead": "已登录，立即读取官网数据",
			"settings.webLoginReading": "正在读取官网数据…",
			"settings.webLoginLoading": "正在加载官网登录页…",
			"settings.webLoginAutoHint": "在下方窗口登录后会自动读取官网 Dashboard 的 DeepSeek 用量；不会读取或保存你的账号密码。",
			"settings.webLoginUnsupported": "当前界面不支持内嵌官网登录，请使用下方的手动填写方式。",
			"settings.webLoginStillWaiting": "还没有检测到登录成功。请在下方窗口完成登录后再试。",
			"settings.webLoginCaptured": "已读取官网数据：DeepSeek 剩余 {percent} · {time}",
			"settings.webLoginFailed": "读取官网数据失败：{message}",
			"settings.webLoginFrameLabel": "StepFun 官网登录窗口",
			"settings.webLoginWait": "等待登录…",
			"settings.webLoginSnapshotNote": "官网数据快照保留 30 分钟；过期后重新打开登录窗口即可再次读取。",
			"settings.webManualSummary": "手动填写 web_id / Cookie（备用）"
		};

		const en = {
			"quota.loading": "Loading…",
			"quota.updated": "Just updated",
			"quota.refreshing": "Refreshing…",
			"quota.minutesAgo": "Updated {n} min ago",
			"quota.updatedAt": "Updated {time}",
			"quota.total": "Plan left",
			"quota.deepseek": "DeepSeek left",
			"quota.resetIn": "Resets in {time}",
			"quota.resetting": "Resetting soon",
			"quota.dsLocal": "Local estimate",
			"quota.dsUsed": "Used",
			"quota.today": "Today",
			"quota.cacheHit": "Cache hit rate",
			"quota.cacheHitShort": "cache",
			"quota.peak": "Peak",
			"quota.offPeak": "Off-peak",
			"quota.weekend": "Weekend off-peak",
			"quota.holiday": "Holiday off-peak",
			"quota.left": "{time} left",
			"quota.turn": "{time} → {name}",
			"quota.step5Old": "Old account · no peak tiers",
			"quota.step5OldHint": "Old accounts bill Step official models at a flat rate; DeepSeek still has peak and off-peak.",
			"quota.deepseekSchedule": "DeepSeek: Mon–Fri 09:00–12:00, 14:00–18:00 (Beijing); public holidays are off-peak all day",
			"quota.step5Schedule": "Step 5 (new account): Mon–Fri 09:00–12:00, 14:00–18:00 (Beijing); peak charges 2× credits",
			"quota.missing": "API key missing",
			"quota.missingHint": "Enter your key in Settings → StepFun quota.",
			"quota.invalidKey": "Invalid API key",
			"quota.invalidKeyHint": "StepFun rejected this key. Check it and try again.",
			"quota.error": "Read failed",
			"quota.errorHint": "Click the card to retry.",
			"quota.clickHint": "Click to refresh",
			"quota.deepseekHint": "Monthly cap: 10% of your plan. Usage is estimated from local DSH calls only.",
			"quota.calls": "{n} calls",
			"quota.hitNote": "cache read ÷ total input",
			"quota.noCalls": "No local calls today",
			"quota.days": "{d}d {h}h",
			"quota.hours": "{h}h {m}m",
			"quota.minutes": "{m}m",
			"quota.seconds": "{s}s",
			"quota.dsCalibrated": "Calibrated",
			"quota.deepseekHintCalibrated": "Calibrated from the remaining quota you entered at {time}; only new local DSH DeepSeek calls are subtracted.",
			"quota.dsWeb": "Official data",
			"quota.deepseekHintWeb": "DeepSeek usage from the StepFun website Dashboard ({time}).",
			"quota.deepseekHintWebError": "Official data fetch failed; falling back to the local estimate: {message}",

			"settings.title": "StepFun quota and usage",
			"settings.intro": "StepFun reports your plan balance. DeepSeek has a 10% monthly cap and is estimated locally by default; calibrate it or switch to website login mode below.",
			"settings.apiKey": "Step API key",
			"settings.apiKeyHint": "Stored locally in ~/.dsh/dsh-stepfun-quota.json",
			"settings.apiKeyPlaceholder": "Paste your Step Plan API key",
			"settings.saveKey": "Save key",
			"settings.keySaved": "Saved",
			"settings.keyMissing": "Enter a Step API key",
			"settings.keyConfigured": "Configured  {hint}",
			"settings.keyNone": "Not configured",
			"settings.clearKey": "Clear key",
			"settings.clearConfirm": "Clear the saved Step API key?",
			"settings.clearDone": "Cleared",
			"settings.accountType": "Account type",
			"settings.accountTypeHint": "Based on when the account first paid for Step Plan: old accounts paid before 2026-10-15 and kept their benefits. Choose New account if unsure.",
			"settings.accountNew": "New account",
			"settings.accountNewHint": "Step 5 and DeepSeek both have peak hours; peak charges 2× credits",
			"settings.accountOld": "Old account",
			"settings.accountOldHint": "Paid before 2026-10-15 and kept benefits: Step official models are flat, DeepSeek still has peak hours",
			"settings.scheduleTitle": "Peak hours (Beijing time)",
			"settings.scheduleDeepseek": "DeepSeek: Mon–Fri 09:00–12:00 and 14:00–18:00 charge 2× at peak; public holidays are off-peak all day.",
			"settings.scheduleStep5New": "Step 5 (new account): charges 2× in the same windows, including weekday holidays.",
			"settings.scheduleStep5Old": "Step official models (old account): flat rate all day, no peak tiers.",
			"settings.ledgerTitle": "Local ledger",
			"settings.ledgerHint": "Estimates cover Step Plan calls from this DSH installation only, priced at official rates.",
			"settings.ledgerToday": "Today",
			"settings.ledgerCycle": "This cycle",
			"settings.ledgerDeepseek": "DeepSeek ledger this cycle",
			"settings.ledgerCache": "Cache hit rate today",
			"settings.resetLedger": "Clear local ledger",
			"settings.resetConfirm": "Clear the local ledger? This only affects the DeepSeek estimate here, not the official StepFun quota.",
			"settings.resetDone": "Local ledger cleared",
			"settings.modelsTitle": "Model connection",
			"settings.modelsHint": "After saving a key, write the supported chat models into DSH's llm-pi-ai route (provider id: {routeId}) and store the key under the credential {env}.",
			"settings.modelsAuto": "Sync models when saving the key",
			"settings.modelsSync": "Sync now",
			"settings.modelsSyncing": "Syncing…",
			"settings.modelsNone": "No models synced yet",
			"settings.modelsCount": "{n} models synced",
			"settings.modelsServices": "configEditor: {a} · credentials: {b}",
			"settings.modelsLast": "Last sync: {status} · {message}",
			"settings.holidaysTitle": "Extra holidays (optional)",
			"settings.holidaysHint": "Extra off-peak days for DeepSeek beyond the built-in 2026–2027 calendar. Separate dates with commas.",
			"settings.holidaysPlaceholder": "2027-01-01, 2027-02-05",
			"settings.saveHolidays": "Save holidays",
			"settings.saved": "Saved",
			"settings.failed": "Save failed",
			"settings.retry": "Retry",
			"settings.saving": "Saving…",
			"settings.invalidDate": "Invalid date: {day}. Use YYYY-MM-DD.",
			"settings.tooManyDates": "Enter up to 200 dates.",
			"settings.calibrationTitle": "DeepSeek remaining quota calibration",
			"settings.calibrationHint": "In StepFun's account center → Usage & billing → Usage details → Step Plan, read the DeepSeek quota remaining percentage (for example 96%) and enter it below.",
			"settings.calibrationOfficial": "Open StepFun account center",
			"settings.calibrationLimit": "Monthly cap {cap} · local ledger this cycle {ledger}",
			"settings.calibrationCurrent": "Currently shown: {remaining} left ({percent})",
			"settings.calibrationUseEstimate": "Use current estimate",
			"settings.calibrationLabel": "Current remaining percentage (%)",
			"settings.calibrationPlaceholder": "e.g. 96",
			"settings.calibrationSave": "Save calibration",
			"settings.calibrationSaved": "Calibration saved",
			"settings.calibrationClear": "Clear calibration",
			"settings.calibrationClearConfirm": "Clearing the calibration restores the local ledger estimate. Continue?",
			"settings.calibrationCleared": "Calibration cleared; using the local ledger estimate again",
			"settings.calibrationInvalid": "Enter a percentage between 0 and 100, e.g. 96.",
			"settings.calibrationTooHigh": "Percentage cannot exceed 100.",
			"settings.calibrationNeedUsage": "Add a valid Step API key and successfully read the quota before calibrating.",
			"settings.calibrationActive": "Calibrated: {remaining} left ({percent}) · {time}",
			"settings.calibrationAdded": "{amount} added on this machine since calibration · {n} calls",
			"settings.calibrationStaleCycle": "The previous calibration was for an earlier cycle and is no longer active. Calibrate again.",
			"settings.calibrationStaleCap": "The DeepSeek monthly cap changed, so the previous calibration is no longer active. Calibrate again.",
			"settings.calibrationNote": "Calibration converts the official remaining percentage to Credits as the starting point; afterwards only new local calls are subtracted. Usage from other devices or clients is not included. It expires when the cycle resets or the cap changes.",
			"settings.sourceTitle": "DeepSeek data source",
			"settings.sourceLocal": "Local estimate (default)",
			"settings.sourceLocalHint": "Local DSH ledger + official Credit rates",
			"settings.sourceWeb": "Website login mode",
			"settings.sourceWebHint": "Per-model usage from the official Dashboard",
			"settings.sourceHint": "Uses the local estimate by default. Website login mode calls the platform.stepfun.com Dashboard API and uses its DeepSeek model usage directly.",
			"settings.sourceSwitched": "Data source switched",
			"settings.webTitle": "Website login",
			"settings.webHint": "Website login mode needs a platform.stepfun.com session. Recommended: sign in directly in this window below; you can also fill web_id and Cookie manually. The cookie is stored only on this machine and sent only to platform.stepfun.com.",
			"settings.webIdLabel": "Website web_id",
			"settings.webIdPlaceholder": "Paste the web_id from localStorage",
			"settings.webCookieLabel": "Website Cookie",
			"settings.webCookiePlaceholder": "Paste the Cookie request header from platform.stepfun.com",
			"settings.webCookieConfigured": "Cookie saved {hint}",
			"settings.webCookieMissing": "No cookie saved",
			"settings.webSessionSave": "Save website login",
			"settings.webSessionSaved": "Website login saved",
			"settings.webSessionCleared": "Website login cleared; data source switched back to the local estimate",
			"settings.webClear": "Clear website login",
			"settings.webClearConfirm": "Clear the website web_id and Cookie? The data source will switch back to the local estimate.",
			"settings.webMissing": "Enter both web_id and Cookie first.",
			"settings.webHelpSummary": "How to get web_id and Cookie",
			"settings.webHelpStep1": "1. Open platform.stepfun.com in a browser and sign in.",
			"settings.webHelpStep2": "2. Open DevTools (F12), run localStorage.getItem('web_id') in the Console, and copy the result.",
			"settings.webHelpStep3": "3. In Network, refresh and open any step.openapi.devcenter.Dashboard request; copy the Cookie request header.",
			"settings.webHelpStep4": "4. Save the website login and refresh the quota; it is working when the sidebar says Official data.",
			"settings.webHelpWarning": "The Cookie contains login credentials. It is stored only in the local settings file and sent only to platform.stepfun.com.",
			"settings.webConnected": "Official data connected: DeepSeek has {percent} left ({used} used / {cap} cap) · {time}",
			"settings.webFailed": "Official data fetch failed: {message}",
			"settings.webWaiting": "Loading official data…",
			"settings.webNeedUsage": "Enter a valid Step API key and load the current quota first.",
			"settings.webLoginOpen": "Sign in to the StepFun website here",
			"settings.webLoginRefresh": "Refresh official data",
			"settings.webLoginClose": "Close login window",
			"settings.webLoginRead": "I'm signed in — read official data now",
			"settings.webLoginReading": "Reading official data…",
			"settings.webLoginLoading": "Loading the StepFun sign-in page…",
			"settings.webLoginAutoHint": "After you sign in below, the official Dashboard DeepSeek usage is read automatically. Your password is never read or stored.",
			"settings.webLoginUnsupported": "This interface cannot embed the StepFun sign-in page; use the manual web_id / Cookie fields below.",
			"settings.webLoginStillWaiting": "Login was not detected yet. Finish signing in below and try again.",
			"settings.webLoginCaptured": "Official data loaded: {percent} DeepSeek remaining · {time}",
			"settings.webLoginFailed": "Could not read official data: {message}",
			"settings.webLoginFrameLabel": "StepFun website sign-in window",
			"settings.webLoginWait": "Waiting for sign-in…",
			"settings.webLoginSnapshotNote": "The official snapshot stays valid for 30 minutes; reopen sign-in to refresh it after it expires.",
			"settings.webManualSummary": "Manual web_id / Cookie (fallback)"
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

		function spanText(ms, t) {
			const seconds = Math.max(1, Math.floor(ms / 1000));
			const d = Math.floor(seconds / 86400);
			const h = Math.floor(seconds / 3600) % 24;
			const m = Math.floor(seconds / 60) % 60;
			if (d > 0) return t("quota.days", { d, h });
			if (h > 0) return t("quota.hours", { h, m });
			if (m > 0) return t("quota.minutes", { m });
			return t("quota.seconds", { s: seconds });
		}

		function clockText(ms) {
			return new Date(ms + 8 * 3600000).toISOString().slice(11, 16);
		}

		function dateTimeText(ms) {
			if (typeof ms !== "number" || Number.isFinite(ms) === false) return "";
			return new Date(ms + 8 * 3600000).toISOString().slice(5, 16).replace("T", " ");
		}

		function updatedText(fetchedAt, nowMs, t) {
			if (typeof fetchedAt !== "number" || Number.isFinite(fetchedAt) === false) return t("quota.loading");
			const delta = nowMs - fetchedAt;
			if (delta < 45000) return t("quota.updated");
			if (delta < 3600000) return t("quota.minutesAgo", { n: Math.max(1, Math.round(delta / 60000)) });
			return t("quota.updatedAt", { time: clockText(fetchedAt) });
		}

		function progress(percent) {
			return h("span", { className: "sfq_bar", "aria-hidden": true },
				h("span", { className: "sfq_fill", style: { transform: "scaleX(" + widthOf(percent) / 100 + ")" } }));
		}

		function quotaStat({ label, percent, amount, limit, note, hint, local }) {
			const value = pctText(percent);
			return h("span", {
				className: local ? "sfq_stat sfq_statD" : "sfq_stat",
				key: label, title: hint, "data-tone": toneOfPercent(percent)
			},
				h("span", { className: "sfq_head" }, label,
					h("span", { className: "sfq_pct" }, value === "—" ? value : value.slice(0, -1),
						value === "—" ? null : h("span", { className: "sfq_unit" }, "%"))),
				progress(percent),
				h("span", { className: "sfq_foot" },
					h("span", null, h("span", { className: "sfq_money" }, amount), " / " + moneyText(limit)),
					h("span", null, note)));
		}

		function tierNodes(label, phase, nowMs, t, scheduleText) {
			if (!phase) return null;
			const left = phase.toMs - nowMs;
			const peak = left > 0 ? phase.peak : phase.nextPeak;
			let name = t(peak ? "quota.peak" : "quota.offPeak");
			if (!peak && left > 0) {
				if (phase.holiday) name = t("quota.holiday");
				else if (phase.weekend) name = t("quota.weekend");
			}
			const span = phase.toMs - phase.fromMs;
			const elapsed = span > 0 ? (nowMs - phase.fromMs) / span : 0;
			const nextName = t(phase.nextPeak ? "quota.peak" : "quota.offPeak");
			return h("span", { className: "sfq_tierGroup", key: label, "data-peak": peak, title: scheduleText },
				h("span", { className: "sfq_tierLine" },
					h("span", { className: "sfq_tierScope" }, label),
					h("span", { className: "sfq_tierName" }, name),
					left > 0 && h("span", { className: "sfq_end" }, t("quota.left", { time: spanText(left, t) }))),
				left > 0 && h("span", { className: "sfq_timing" },
					progress(elapsed * 100),
					t("quota.turn", { time: clockText(phase.toMs), name: nextName })));
		}

		function schedule(tiers, nowMs, t) {
			const { deepseek, step5 } = tiers;
			const dsHint = t("quota.deepseekSchedule");
			const stepHint = t("quota.step5Schedule");
			// 节假日或边界不同时，两个模型各自展示计费时段。
			const shared = deepseek && step5 && ["peak", "nextPeak", "fromMs", "toMs", "weekend", "holiday"]
				.every((field) => deepseek[field] === step5[field]);
			if (shared) {
				return tierNodes("DeepSeek / Step 5", deepseek, nowMs, t, dsHint + "\n" + stepHint);
			}
			return [
				tierNodes("DeepSeek", deepseek, nowMs, t, dsHint),
				step5 ? tierNodes("Step 5", step5, nowMs, t, stepHint)
					: h("span", { className: "sfq_tierLine", key: "step5-old", title: t("quota.step5OldHint") },
						h("span", { className: "sfq_tierScope" }, "Step 5"), t("quota.step5Old"))
			];
		}

		function icon(path, className, size = 17) {
			return h("svg", {
				className, width: size, height: size, viewBox: "0 0 24 24", fill: "none",
				stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round",
				"aria-hidden": true, focusable: "false"
			}, h("path", { d: path }));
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
			const planName = ok ? usage.planName : "";
			const stamp = busy ? t("quota.refreshing") : updatedText(usage?.fetchedAt, nowMs, t);
			const compactView = props.wide === false;
			let summary = t("quota.loading");
			const body = [
				h("span", { className: "sfq_top", key: "top" },
					h("span", { className: "sfq_mark", "aria-hidden": true },
						h("svg", { width: 15, height: 15, viewBox: "0 0 16 16", fill: "currentColor" },
							h("rect", { x: 1, y: 11, width: 4, height: 4, rx: 1 }),
							h("rect", { x: 6, y: 6, width: 4, height: 4, rx: 1 }),
							h("rect", { x: 11, y: 1, width: 4, height: 4, rx: 1 }))),
					h("span", { className: "sfq_name" }, "StepFun"),
					planName ? h("span", { className: "sfq_plan", title: planName }, planName) : null,
					icon("M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4l2-2m0 5v-5h-5", "sfq_refresh", 15))
			];

			if (loading) {
				body.push(h("span", { className: "sfq_message", key: "loading" },
					h("span", { className: "sfq_hint" }, t("quota.loading")),
					h("span", { className: "sfq_skeleton" })));
			} else if (!ok) {
				const code = usage?.error;
				let label = t("quota.error");
				let hint = usage?.message || t("quota.errorHint");
				if (code === "missing-key") { label = t("quota.missing"); hint = t("quota.missingHint"); }
				if (code === "invalid-key") { label = t("quota.invalidKey"); hint = t("quota.invalidKeyHint"); }
				summary = label + " · " + hint;
				body.push(h("span", { className: "sfq_message", key: "error" },
					h("strong", { className: "sfq_notice", "data-tone": code === "missing-key" ? undefined : "bad" }, label),
					h("span", { className: "sfq_hint" }, String(hint))));
			} else {
				const resetMs = Number(usage.resetsAtMs) || 0;
				const resetLine = resetMs > nowMs ? t("quota.resetIn", { time: spanText(resetMs - nowMs, t) })
					: resetMs > 0 ? t("quota.resetting") : "";
				body.push(quotaStat({
					label: t("quota.total"), percent: totalPct,
					amount: moneyText(usage.remainingCredits), limit: usage.totalCredits, note: resetLine
				}));
				const ds = usage.deepseek || {};
				summary = t("quota.total") + " " + pctText(totalPct) + " · " + t("quota.deepseek") + " " + pctText(ds.remainingPercent);
				const webMode = ds.source === "web";
				body.push(quotaStat({
					label: t("quota.deepseek"), percent: ds.remainingPercent,
					amount: t("quota.dsUsed") + " " + moneyText(ds.usedCredits), limit: ds.capCredits,
					note: webMode ? t("quota.dsWeb") : ds.calibration ? t("quota.dsCalibrated") : t("quota.dsLocal"),
					hint: webMode ? t("quota.deepseekHintWeb", { time: dateTimeText(ds.web ? ds.web.atMs : 0) })
						: ds.webError ? t("quota.deepseekHintWebError", { message: ds.webError })
						: ds.calibration ? t("quota.deepseekHintCalibrated", { time: dateTimeText(ds.calibration.atMs) }) : t("quota.deepseekHint"),
					local: true
				}));
				body.push(h("span", { className: "sfq_tiers", key: "tiers" }, schedule(usage.tiers || {}, nowMs, t)));

				const latest = ledger && (!usage.ledger || ledger.at > usage.ledger.at) ? ledger : usage.ledger;
				const today = latest?.today;
				const hit = today?.cacheHit;
				const hitText = Number.isFinite(hit) ? pctText(Math.max(0, Math.min(1, hit)) * 100) : "";
				const detail = today ? t("quota.calls", { n: today.calls }) + " · " + tokenText(today.tokens) : "";
				body.push(h("span", { className: "sfq_meta", key: "today", title: detail },
					today?.calls > 0
						? h("span", null, t("quota.today") + " ", h("b", null, moneyText(today.credits)))
						: h("span", null, t("quota.noCalls")),
					hitText && h("span", { title: t("quota.cacheHit") }, t("quota.cacheHitShort") + " ", h("b", null, hitText)),
					h("span", { className: "sfq_end" }, stamp)));
			}

			const title = "StepFun · " + summary + " · " + t("quota.clickHint");
			return h("div", { className: "sfq_root", "data-dsh-claude-footer-overlay": "", "data-compact": compactView || undefined },
				h("button", {
					type: "button", className: "sfq_card", onClick: refresh,
					title, "aria-busy": busy || loading,
					"aria-label": compactView ? title : undefined, "aria-description": t("quota.clickHint")
				}, body));
		}

		/* ---------------------------------- settings section ---------------------------------- */

		function StepfunSettings(props) {
			const t = makeT(props.t);
			const [data, setData] = react.useState();
			const [apiKey, setApiKey] = react.useState("");
			const [holidays, setHolidays] = react.useState("");
			const [notice, setNotice] = react.useState(null);
			const [pending, setPending] = react.useState("");
			const [models, setModels] = react.useState();
			const modelRequest = react.useRef(0);
			const [usage, setUsage] = react.useState(undefined);
			const [calibrationValue, setCalibrationValue] = react.useState("");
			const [webId, setWebId] = react.useState("");
			const [webCookie, setWebCookie] = react.useState("");
			const [webLoginOpen, setWebLoginOpen] = react.useState(false);
			const [webLoginReady, setWebLoginReady] = react.useState(false);
			const [webLoginBusy, setWebLoginBusy] = react.useState(false);
			const [webLoginNotice, setWebLoginNotice] = react.useState(null);
			const webLoginHost = react.useRef(null);
			const webLoginView = react.useRef(null);
			const webLoginBusyRef = react.useRef(false);
			const usageRequest = react.useRef(0);
			const usageReady = usage !== undefined && usage !== null && usage.ok === true && usage.deepseek && usage.deepseek.capCredits > 0;
			const busy = pending !== "";

			const loadModels = react.useCallback(async () => {
				const request = ++modelRequest.current;
				try {
					const next = await requestJson(API + "/models");
					if (request === modelRequest.current) setModels(next);
				} catch (error) {
					if (request === modelRequest.current) setModels({ error: String(error.message || error) });
				}
			}, []);

			const loadUsageSnapshot = react.useCallback(async () => {
				const request = ++usageRequest.current;
				try {
					const next = await requestJson(API + "/usage");
					if (request === usageRequest.current) setUsage(next);
				} catch (error) {
					if (request === usageRequest.current) setUsage({ ok: false, error: "network", message: String(error.message || error) });
				}
			}, []);

			const loadAll = react.useCallback(async () => {
				setNotice(null);
				try {
					const next = await requestJson(API + "/settings");
					setHolidays((next.settings.extraHolidays || []).join(", "));
					setWebId((next.settings.webSession && next.settings.webSession.webId) || "");
					setWebCookie("");
					setData(next);
					void loadUsageSnapshot();
					await loadModels();
				} catch (error) {
					setNotice({ group: "load", text: String(error.message || error), tone: "bad" });
				}
			}, [loadModels, loadUsageSnapshot]);

			react.useEffect(() => { void loadAll(); }, [loadAll]);
			const captureWebLogin = async (automatic) => {
				const view = webLoginView.current;
				if (!view) {
					if (automatic !== true) setWebLoginNotice({ tone: "bad", text: t("settings.webLoginStillWaiting") });
					return false;
				}
				if (webLoginBusyRef.current) return false;
				webLoginBusyRef.current = true;
				setWebLoginBusy(true);
				try {
					const raw = await view.executeJavaScript(WEB_CAPTURE_SCRIPT, true);
					if (!raw || raw.ok !== true) {
						if (automatic !== true) setWebLoginNotice({ tone: "info", text: t("settings.webLoginStillWaiting") });
						return false;
					}
					const saved = await postJson(API + "/web-login/capture", raw);
					if (!saved || saved.ok !== true) throw new Error(saved && saved.message ? String(saved.message) : "capture failed");
					setWebLoginNotice({ tone: "ok", text: t("settings.webLoginCaptured", { percent: pctText(saved.remainingPercent), time: dateTimeText(saved.at) }) });
					if (raw.webId) setWebId(String(raw.webId));
					await loadUsageSnapshot();
					void loadAll();
					return true;
				} catch (error) {
					if (automatic !== true) setWebLoginNotice({ tone: "bad", text: t("settings.webLoginFailed", { message: String(error && error.message || error) }) });
					return false;
				} finally {
					webLoginBusyRef.current = false;
					setWebLoginBusy(false);
				}
			};

			react.useEffect(() => {
				if (webLoginOpen !== true) return undefined;
				const host = webLoginHost.current;
				const bridge = window.dshDesktop && window.dshDesktop.browser;
				if (!host || !bridge || typeof bridge.acquire !== "function") {
					setWebLoginNotice({ tone: "bad", text: t("settings.webLoginUnsupported") });
					return undefined;
				}
				let disposed = false;
				let lease = null;
				let view = null;
				let unsubscribe = null;
				setWebLoginReady(false);
				setWebLoginNotice(null);
				(async () => {
					try {
						const reservation = await bridge.acquire("dsh-stepfun-quota-login");
						if (disposed) { try { await bridge.release(reservation.lease); } catch (error) {} return; }
						lease = reservation.lease;
						view = document.createElement("webview");
						view.className = "sfq_webview";
						view.setAttribute("name", reservation.lease);
						view.setAttribute("partition", reservation.partition);
						view.setAttribute("allowpopups", "");
						view.setAttribute("src", "about:blank#" + reservation.lease);
						view.addEventListener("dom-ready", () => {
							if (disposed) return;
							try { Promise.resolve(view.loadURL("https://platform.stepfun.com/account-overview")).catch((error) => { if (!disposed) setWebLoginNotice({ tone: "bad", text: String(error && error.message || error) }); }); } catch (error) {}
						}, { once: true });
						view.addEventListener("did-stop-loading", () => {
							if (disposed) return;
							try { if (/^https:\/\/platform\.stepfun\.com\//i.test(view.getURL())) setWebLoginReady(true); } catch (error) {}
						});
						if (typeof bridge.onOpenRequested === "function") {
							unsubscribe = bridge.onOpenRequested(reservation.lease, (url) => {
								try { if (/^https:\/\//i.test(url)) void view.loadURL(url).catch(() => {}); } catch (error) {}
							});
						}
						host.appendChild(view);
						webLoginView.current = view;
					} catch (error) {
						if (!disposed) setWebLoginNotice({ tone: "bad", text: String(error && error.message || error) });
					}
				})();
				return () => {
					disposed = true;
					try { if (unsubscribe) unsubscribe(); } catch (error) {}
					try { if (view && view.parentNode) view.parentNode.removeChild(view); } catch (error) {}
					webLoginView.current = null;
					if (lease !== null) { try { Promise.resolve(bridge.release(lease)).catch(() => {}); } catch (error) {} }
				};
			}, [webLoginOpen]);

			react.useEffect(() => {
				if (webLoginOpen !== true || webLoginReady !== true) return undefined;
				let stopped = false;
				let timer = null;
				const attempt = async () => {
					if (stopped || webLoginBusyRef.current) return;
					try {
						const ok = await captureWebLogin(true);
						if (ok === true) {
							stopped = true;
							if (timer !== null) clearInterval(timer);
						}
					} catch (error) { /* still waiting for sign-in */ }
				};
				timer = setInterval(attempt, 4000);
				const first = setTimeout(attempt, 1200);
				return () => {
					stopped = true;
					if (timer !== null) clearInterval(timer);
					clearTimeout(first);
				};
			}, [webLoginOpen, webLoginReady]);

			react.useEffect(() => {
				if (data && data.settings.deepseekSource !== "web" && webLoginOpen === true) setWebLoginOpen(false);
			}, [data, webLoginOpen]);

			const feedback = (group) => notice?.group === group
				? h("div", { className: "sfq_notice", role: notice.tone === "bad" ? "alert" : "status", "data-tone": notice.tone }, notice.text)
				: null;
			const header = h("header", null,
				h("h2", { className: "sfq_h2" }, t("settings.title")),
				h("p", { className: "sfq_intro" }, t("settings.intro")));

			if (!data) {
				return h("div", { className: "sfq_section" }, header,
					notice ? h("div", { className: "sfq_row" }, feedback("load"),
						h("button", { type: "button", className: "sfq_btn", onClick: loadAll }, t("settings.retry")))
						: h("div", { className: "sfq_group", role: "status" }, t("quota.loading"), h("div", { className: "sfq_skeleton" })));
			}

			const { settings, ledger } = data;
			const run = async (group, action) => {
				setPending(group);
				setNotice(null);
				try {
					const message = await action();
					setNotice({ group, text: message, tone: "ok" });
				} catch (error) {
					setNotice({ group, text: String(error.message || error), tone: "bad" });
				} finally {
					setPending("");
				}
			};

			const savePatch = (group, patch, messageKey = "settings.saved") => run(group, async () => {
				const next = await postJson(API + "/settings", patch);
				setData(next);
				if (group === "key") setApiKey("");
				if (group === "holidays") setHolidays(next.settings.extraHolidays.join(", "));
				if (group === "calibration") setCalibrationValue("");
				if (group === "webSession") {
					setWebCookie("");
					setWebId((next.settings.webSession && next.settings.webSession.webId) || "");
				}
				if (group === "key" || group === "calibration" || group === "oldPlan" || group === "source" || group === "webSession") void loadUsageSnapshot();
				window.dispatchEvent(new CustomEvent("dsh-stepfun-quota:changed"));
				void loadModels();
				return t(messageKey);
			});

			const saveKey = (event) => {
				event.preventDefault();
				const value = apiKey.trim();
				if (!value) {
					setNotice({ group: "key", text: t("settings.keyMissing"), tone: "bad" });
					return;
				}
				void savePatch("key", { apiKey: value }, "settings.keySaved");
			};

			const clearKey = () => {
				if (window.confirm(t("settings.clearConfirm"))) {
					void savePatch("key", { clearKey: true }, "settings.clearDone");
				}
			};

			const saveHolidays = (event) => {
				event.preventDefault();
				const list = holidays.split(/[\s,，;；]+/).filter(Boolean);
				const invalid = list.find((day) => {
					if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return true;
					const date = new Date(day);
					return !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day;
				});
				if (invalid || list.length > 200) {
					const text = invalid ? t("settings.invalidDate", { day: invalid }) : t("settings.tooManyDates");
					setNotice({ group: "holidays", text, tone: "bad" });
					return;
				}
				void savePatch("holidays", { extraHolidays: list });
			};

			const saveCalibration = (event) => {
				event.preventDefault();
				if (usageReady !== true) {
					setNotice({ group: "calibration", text: t("settings.calibrationNeedUsage"), tone: "bad" });
					return;
				}
				const raw = calibrationValue.trim().replace(/[%％,\s]/g, "");
				if (raw === "" || /^(?:\d+\.?\d*|\.\d+)$/.test(raw) === false) {
					setNotice({ group: "calibration", text: t("settings.calibrationInvalid"), tone: "bad" });
					return;
				}
				const percent = Number(raw);
				if (Number.isFinite(percent) === false || percent < 0) {
					setNotice({ group: "calibration", text: t("settings.calibrationInvalid"), tone: "bad" });
					return;
				}
				if (percent > 100) {
					setNotice({ group: "calibration", text: t("settings.calibrationTooHigh"), tone: "bad" });
					return;
				}
				void savePatch("calibration", { deepseekCalibration: { remainingPercent: percent } }, "settings.calibrationSaved");
			};

			const fillCalibrationEstimate = () => {
				if (usageReady !== true) return;
				setCalibrationValue(trimZeros(Number(usage.deepseek.remainingPercent).toFixed(1)));
				setNotice(null);
			};

			const clearCalibration = () => {
				if (!window.confirm(t("settings.calibrationClearConfirm"))) return;
				void savePatch("calibration", { deepseekCalibration: null }, "settings.calibrationCleared");
			};

			const saveWebSession = (event) => {
				event.preventDefault();
				const id = webId.trim();
				const cookie = webCookie.trim();
				if (id === "" || (cookie === "" && settings.webSession.hasCookie !== true)) {
					setNotice({ group: "webSession", text: t("settings.webMissing"), tone: "bad" });
					return;
				}
				const patch = { webSession: { webId: id } };
				if (cookie !== "") patch.webSession.cookie = cookie;
				void savePatch("webSession", patch, "settings.webSessionSaved");
			};

			const openWebLogin = () => {
				const bridge = window.dshDesktop && window.dshDesktop.browser;
				if (!bridge || typeof bridge.acquire !== "function") {
					setWebLoginNotice({ tone: "bad", text: t("settings.webLoginUnsupported") });
					return;
				}
				setWebLoginNotice(null);
				setWebLoginOpen(true);
				setTimeout(() => { try { if (webLoginHost.current) webLoginHost.current.scrollIntoView({ block: "nearest" }); } catch (error) {} }, 300);
			};

			const closeWebLogin = () => {
				setWebLoginOpen(false);
				setWebLoginReady(false);
				setWebLoginNotice(null);
			};

			const clearWebSession = () => {
				if (!window.confirm(t("settings.webClearConfirm"))) return;
				setWebLoginOpen(false);
				setWebLoginNotice(null);
				void savePatch("webSession", { clearWebSession: true, deepseekSource: "local" }, "settings.webSessionCleared");
			};

			const resetLedger = () => {
				if (!window.confirm(t("settings.resetConfirm"))) return;
				void run("ledger", async () => {
					const result = await postJson(API + "/ledger/reset", {});
					setData({ ...data, ledger: result.ledger });
					void loadUsageSnapshot();
					window.dispatchEvent(new CustomEvent("dsh-stepfun-quota:changed"));
					return t("settings.resetDone");
				});
			};

			const syncModels = () => run("sync", async () => {
				const result = await postJson(API + "/models/sync", {});
				modelRequest.current++;
				if (result.models) setModels(result.models);
				else await loadModels();
				if (!result.ok) throw new Error(result.report?.message || t("settings.failed"));
				return result.report?.message || t("settings.saved");
			});

			const title = (key, path) => h("h3", { className: "sfq_formTitle" }, icon(path), t(key));
			const hint = (text) => h("div", { className: "sfq_hint" }, text);
			const toggle = (key, field) => h("label", { className: "sfq_check" }, t(key),
				h("input", {
					type: "checkbox", role: "switch", checked: settings[field], disabled: busy,
					onChange: (event) => void savePatch(field, { [field]: event.target.checked })
				}));
			const invalid = (group) => notice?.group === group && notice.tone === "bad";
			const keyForm = h("form", { className: "sfq_group", onSubmit: saveKey },
				h("div", { className: "sfq_row" },
					title("settings.apiKey", "M14 13a6 6 0 1 0-3-3L3 18v3h4v-3h3v-3l2-2zM17 7h.01"),
					h("span", { className: "sfq_status", "data-ready": settings.hasKey },
						settings.hasKey ? t("settings.keyConfigured", { hint: settings.keyHint }) : t("settings.keyNone"))),
				h("div", { className: "sfq_row" },
					h("input", {
						className: "sfq_input", type: "password", value: apiKey, readOnly: busy,
						"aria-label": t("settings.apiKey"), "aria-invalid": invalid("key"),
						placeholder: t("settings.apiKeyPlaceholder"), autoComplete: "off", spellCheck: false,
						onChange: (event) => { setApiKey(event.target.value); setNotice(null); }
					}),
					h("button", { type: "submit", className: "sfq_btn sfq_btnPrimary", disabled: busy },
						t(pending === "key" ? "settings.saving" : "settings.saveKey"))),
				h("div", { className: "sfq_row" }, hint(t("settings.apiKeyHint")),
					settings.hasKey && h("button", { type: "button", className: "sfq_btn sfq_btnDanger", disabled: busy, onClick: clearKey }, t("settings.clearKey"))),
				feedback("key"));

			const route = models?.route;
			const services = models?.services;
			const lastSync = models?.settings?.lastSync || settings.lastSync;
			const modelsForm = h("div", { className: "sfq_group" },
				h("div", { className: "sfq_row" },
					title("settings.modelsTitle", "M8 12h8m-6-6H8a6 6 0 0 0 0 12h2m4 0h2a6 6 0 0 0 0-12h-2"),
					h("button", { type: "button", className: "sfq_btn", disabled: busy || !settings.hasKey, onClick: syncModels },
						t(pending === "sync" ? "settings.modelsSyncing" : "settings.modelsSync"))),
				toggle("settings.modelsAuto", "autoSync"),
				feedback("autoSync"),
				models?.error && h("div", { className: "sfq_notice", "data-tone": "bad" }, models.error),
				h("details", {
					className: "sfq_details",
					onToggle: (event) => { if (event.currentTarget.open) void loadModels(); }
				},
					h("summary", null, route ? t("settings.modelsCount", { n: route.models?.length || 0 })
						: t(!models ? "quota.loading" : models.error ? "settings.modelsTitle" : "settings.modelsNone")),
					hint(t("settings.modelsHint", { routeId: settings.routeId, env: settings.apiKeyEnv })),
					services && hint(t("settings.modelsServices", { a: services.configEditor ? "✓" : "✗", b: services.credentials ? "✓" : "✗" })),
					route && hint([route.displayName, route.baseURL].filter(Boolean).join(" · ")),
					route && hint((route.models || []).join(", ")),
					lastSync && hint(t("settings.modelsLast", lastSync))),
				feedback("sync"));

			const accountOption = (old, labelKey, hintKey) => h("label", { className: "sfq_segBtn" },
				h("input", {
					type: "radio", name: "sfq-account-type", checked: settings.oldPlan === old, disabled: busy,
					onChange: () => { if (settings.oldPlan !== old) void savePatch("oldPlan", { oldPlan: old }); }
				}),
				h("span", { className: "sfq_segLabel" }, t(labelKey)),
				h("span", { className: "sfq_segHint" }, t(hintKey)));
			const planForm = h("div", { className: "sfq_group" },
				title("settings.scheduleTitle", "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2"),
				h("div", { className: "sfq_account" },
					h("div", { className: "sfq_accountLabel" }, t("settings.accountType")),
					h("div", { className: "sfq_seg", role: "radiogroup", "aria-label": t("settings.accountType") },
						accountOption(false, "settings.accountNew", "settings.accountNewHint"),
						accountOption(true, "settings.accountOld", "settings.accountOldHint")),
					hint(t("settings.accountTypeHint"))),
				feedback("oldPlan"),
				h("div", { className: "sfq_rules" },
					hint(t("settings.scheduleDeepseek")),
					hint(t(settings.oldPlan ? "settings.scheduleStep5Old" : "settings.scheduleStep5New"))));

			const holidaysForm = h("form", { className: "sfq_group", onSubmit: saveHolidays },
				title("settings.holidaysTitle", "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18"),
				hint(t("settings.holidaysHint")),
				h("div", { className: "sfq_row" },
					h("input", {
						className: "sfq_input", value: holidays, placeholder: t("settings.holidaysPlaceholder"), readOnly: busy,
						"aria-label": t("settings.holidaysTitle"), "aria-invalid": invalid("holidays"),
						onChange: (event) => { setHolidays(event.target.value); setNotice(null); }
					}),
					h("button", { type: "submit", className: "sfq_btn", disabled: busy },
						t(pending === "holidays" ? "settings.saving" : "settings.saveHolidays"))),
				feedback("holidays"));

			const stat = (key, value, note) => h("div", null,
				h("span", { className: "sfq_hint" }, t(key)),
				h("span", { className: "sfq_statValue" }, value), hint(note));
			const today = ledger?.today;
			const cycle = ledger?.cycle;
			const dsUsage = usageReady === true ? usage.deepseek : undefined;
			const calibration = dsUsage ? dsUsage.calibration : null;
			const calibrationStale = dsUsage ? dsUsage.calibrationStale : null;
			const hasCalibration = settings.deepseekCalibration !== null && settings.deepseekCalibration !== undefined;
			const webSession = settings.webSession || { hasCookie: false, cookieHint: "", webId: "" };
			const webInfo = dsUsage ? dsUsage.web : null;
			const webError = dsUsage ? dsUsage.webError : null;
			const sourceOption = (value, labelKey, hintKey) => h("label", { className: "sfq_segBtn" },
				h("input", {
					type: "radio", name: "sfq-deepseek-source", checked: settings.deepseekSource === value, disabled: busy,
					onChange: () => { if (settings.deepseekSource !== value) void savePatch("source", { deepseekSource: value }, "settings.sourceSwitched"); }
				}),
				h("span", { className: "sfq_segLabel" }, t(labelKey)),
				h("span", { className: "sfq_segHint" }, t(hintKey)));
			const sourceStatus = settings.deepseekSource === "web"
				? (usage === undefined ? hint(t("quota.loading"))
					: usageReady !== true ? hint(t("settings.webNeedUsage"))
					: webInfo ? h("div", { className: "sfq_notice", "data-tone": "ok" }, t("settings.webConnected", { percent: pctText(dsUsage.remainingPercent), used: moneyText(dsUsage.usedCredits), cap: moneyText(dsUsage.capCredits), time: dateTimeText(webInfo.atMs) }))
					: webError ? h("div", { className: "sfq_notice", "data-tone": "bad" }, t("settings.webFailed", { message: webError }))
					: hint(t("settings.webWaiting")))
				: null;
			const sourceForm = h("div", { className: "sfq_group" },
				title("settings.sourceTitle", "M4 7h16M4 12h16M4 17h10"),
				h("div", { className: "sfq_seg", role: "radiogroup", "aria-label": t("settings.sourceTitle") },
					sourceOption("local", "settings.sourceLocal", "settings.sourceLocalHint"),
					sourceOption("web", "settings.sourceWeb", "settings.sourceWebHint")),
				hint(t("settings.sourceHint")),
				sourceStatus,
				feedback("source"));
			const canEmbedLogin = typeof window !== "undefined" && window.dshDesktop && window.dshDesktop.browser && typeof window.dshDesktop.browser.acquire === "function";
			const webForm = settings.deepseekSource === "web" ? h("form", { className: "sfq_group", onSubmit: saveWebSession },
				title("settings.webTitle", "M12 3a5 5 0 0 0-5 5v3H6a1 1 0 0 0-1 1v8h14v-8a1 1 0 0 0-1-1h-1V8a5 5 0 0 0-5-5z"),
				hint(t("settings.webHint")),
				h("div", { className: "sfq_row" },
					h("button", { type: "button", className: "sfq_btn sfq_btnPrimary", disabled: busy || webLoginBusy || canEmbedLogin !== true, onClick: openWebLogin },
						t(webLoginOpen ? "settings.webLoginRefresh" : "settings.webLoginOpen")),
					webLoginOpen && h("button", { type: "button", className: "sfq_btn", disabled: webLoginBusy, onClick: closeWebLogin }, t("settings.webLoginClose"))),
				hint(canEmbedLogin ? t("settings.webLoginAutoHint") : t("settings.webLoginUnsupported")),
				webLoginNotice && h("div", { className: "sfq_notice", role: webLoginNotice.tone === "bad" ? "alert" : "status", "data-tone": webLoginNotice.tone }, webLoginNotice.text),
				webLoginOpen && h("div", { className: "sfq_loginBox" },
					h("div", { ref: webLoginHost, className: "sfq_loginHost", "aria-label": t("settings.webLoginFrameLabel") }),
					h("div", { className: "sfq_row" },
						h("button", { type: "button", className: "sfq_btn", disabled: webLoginBusy || webLoginReady !== true, onClick: () => void captureWebLogin(false) },
							t(webLoginBusy ? "settings.webLoginReading" : "settings.webLoginRead")),
						h("span", { className: "sfq_hint" }, t(webLoginReady ? "settings.webLoginWait" : "settings.webLoginLoading"))),
					hint(t("settings.webLoginSnapshotNote"))),
				h("details", { className: "sfq_details" },
					h("summary", null, t("settings.webManualSummary")),
					h("div", { className: "sfq_row" },
						h("span", { className: "sfq_status", "data-ready": webSession.hasCookie },
							webSession.hasCookie ? t("settings.webCookieConfigured", { hint: webSession.cookieHint }) : t("settings.webCookieMissing")),
						h("a", { className: "sfq_link", href: "https://platform.stepfun.com/account-overview", target: "_blank", rel: "noreferrer noopener" }, t("settings.calibrationOfficial"))),
					h("div", { className: "sfq_row" },
						h("input", {
							className: "sfq_input", value: webId, readOnly: busy,
							"aria-label": t("settings.webIdLabel"), "aria-invalid": invalid("webSession"),
							placeholder: t("settings.webIdPlaceholder"), autoComplete: "off", spellCheck: false,
							onChange: (event) => { setWebId(event.target.value); setNotice(null); }
						})),
					h("div", { className: "sfq_row" },
						h("textarea", {
							className: "sfq_input sfq_textarea", value: webCookie, readOnly: busy, rows: 2,
							"aria-label": t("settings.webCookieLabel"), "aria-invalid": invalid("webSession"),
							placeholder: t("settings.webCookiePlaceholder"), autoComplete: "off", spellCheck: false,
							onChange: (event) => { setWebCookie(event.target.value); setNotice(null); }
						})),
					h("div", { className: "sfq_row" },
						h("button", { type: "submit", className: "sfq_btn sfq_btnPrimary", disabled: busy },
							t(pending === "webSession" ? "settings.saving" : "settings.webSessionSave")),
						webSession.hasCookie && h("button", { type: "button", className: "sfq_btn sfq_btnDanger", disabled: busy, onClick: clearWebSession }, t("settings.webClear"))),
					h("details", { className: "sfq_details" },
						h("summary", null, t("settings.webHelpSummary")),
						hint(t("settings.webHelpStep1")),
						hint(t("settings.webHelpStep2")),
						hint(t("settings.webHelpStep3")),
						hint(t("settings.webHelpStep4")),
						hint(t("settings.webHelpWarning")))),
				feedback("webSession")) : null;
			const calibrationForm = h("form", { className: "sfq_group", onSubmit: saveCalibration },
				title("settings.calibrationTitle", "M4 18v-6m4 6V8m4 10v-4m4 4V5M3 21h18"),
				hint(t("settings.calibrationHint")),
				h("div", null, h("a", { className: "sfq_link", href: "https://platform.stepfun.com/account-overview", target: "_blank", rel: "noreferrer noopener" }, t("settings.calibrationOfficial"))),
				usage === undefined ? hint(t("quota.loading"))
					: usageReady !== true ? h(react.Fragment, null, hint(t("settings.calibrationNeedUsage")), usage.message ? hint(String(usage.message)) : null)
					: h(react.Fragment, null,
						hint(t("settings.calibrationLimit", { cap: moneyText(dsUsage.capCredits), ledger: moneyText(dsUsage.ledgerCredits) })),
						calibration
							? h("div", { className: "sfq_notice", "data-tone": "ok" }, t("settings.calibrationActive", { remaining: moneyText(dsUsage.remainingCredits), percent: pctText(dsUsage.remainingPercent), time: dateTimeText(calibration.atMs) }))
							: calibrationStale
								? h("div", { className: "sfq_notice", "data-tone": "bad" }, t(calibrationStale === "cap" ? "settings.calibrationStaleCap" : "settings.calibrationStaleCycle"))
								: hint(t("settings.calibrationCurrent", { remaining: moneyText(dsUsage.remainingCredits), percent: pctText(dsUsage.remainingPercent) })),
						calibration && hint(t("settings.calibrationAdded", { amount: moneyText(calibration.addedCredits), n: calibration.addedCalls })),
						h("div", { className: "sfq_row" },
							h("input", {
								className: "sfq_input", value: calibrationValue, readOnly: busy,
								inputMode: "decimal", autoComplete: "off", spellCheck: false,
								"aria-label": t("settings.calibrationLabel"), "aria-invalid": invalid("calibration"),
								placeholder: t("settings.calibrationPlaceholder"),
								onChange: (event) => { setCalibrationValue(event.target.value); setNotice(null); }
							}),
							h("button", { type: "submit", className: "sfq_btn sfq_btnPrimary", disabled: busy },
								t(pending === "calibration" ? "settings.saving" : "settings.calibrationSave")),
						h("div", { className: "sfq_row" },
							h("button", { type: "button", className: "sfq_btn sfq_btnLink", disabled: busy || usageReady !== true, onClick: fillCalibrationEstimate }, t("settings.calibrationUseEstimate")),
							hasCalibration && h("button", { type: "button", className: "sfq_btn sfq_btnDanger", disabled: busy, onClick: clearCalibration }, t("settings.calibrationClear")))),
						hint(t("settings.calibrationNote"))),
				feedback("calibration"));
			const ledgerForm = h("div", { className: "sfq_group" },
				h("div", { className: "sfq_row" },
					title("settings.ledgerTitle", "M3 3v17h18M8 15v-4m5 4V5m5 10V8"),
					h("button", { type: "button", className: "sfq_btn sfq_btnDanger", disabled: busy, onClick: resetLedger }, t("settings.resetLedger"))),
				feedback("ledger"),
				h("div", { className: "sfq_stats" },
					today && stat("settings.ledgerToday", moneyText(today.credits), tokenText(today.tokens) + " · " + t("quota.calls", { n: today.calls })),
					cycle && stat("settings.ledgerCycle", moneyText(cycle.credits), tokenText(cycle.tokens) + " · " + t("quota.calls", { n: cycle.calls })),
					cycle && stat("settings.ledgerDeepseek", moneyText(cycle.deepseekCredits),
						tokenText(cycle.deepseekTokens) + " · " + t("quota.calls", { n: cycle.deepseekCalls })),
					today && stat("settings.ledgerCache", Number.isFinite(today.cacheHit) ? pctText(today.cacheHit * 100) : "—", t("quota.hitNote"))),
				hint(t("settings.ledgerHint")));

			return h("div", { className: "sfq_section" }, header,
				h("section", { className: "sfq_form" }, keyForm, modelsForm),
				h("section", { className: "sfq_form" }, planForm, holidaysForm),
				h("section", { className: "sfq_form" }, sourceForm, webForm, settings.deepseekSource === "web" ? null : calibrationForm, ledgerForm));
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
