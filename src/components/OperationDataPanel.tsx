import React, { useState, useMemo } from 'react';
import {
  Sparkles, RefreshCw, Calendar, CheckCircle2,
  Wallet, ArrowUpRight, ArrowDownRight, Activity,
  Sun, BatteryCharging, Cpu, Gauge, Send, AlertTriangle, RotateCcw
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  SIM_META, KPI_CARDS, MONEY_ROWS, MONTHLY_ROWS, PRICE_MONTH,
  PRICE_MODE,
  TOU_TIERS, CASE_DAY_DATES, CASE_DAY_ROWS, CASE_DAY_CURVES,
  CYCLE_ROWS, CYCLE_TOTAL, DAILY_HEADERS, DAILY_UNITS, DAILY_ROWS, DAILY_TOTAL,
  PARAM_ROWS
} from './operationSimData';
import {
  getEarliestCommonParams, getMonthFirstSoc
} from './operationSimConfigData';
import {
  SIM_SCENARIOS, VIEW_META, COPY, MONEY_NOTE,
  WHY_ITEMS, MONTHLY_NOTE, MONTHLY_FOOTNOTE,
  CASE_DAY_TEXT, DAILY_TEXT, CYCLE_TEXT, PRICE_TEXT, PRICE_ROWS,
  TOU_LABELS,
  CAPACITY_ITEMS, COL_LABELS, PUSH_COPY, PV_CHECK,
  SIM_CONFIG_TEXT, SimParamKey, PvDataMode,
} from './operationSimCopy';
import { PushReportModal } from './PushReportModal';
import { PvCheckModal } from './PvCheckModal';

/* ==========================================================================
   运营数据 · 策略仿真
   --------------------------------------------------------------------------
   三层结构，便于标准化拓展：
     1. 数据层  operationSimData.ts —— 由母版 Excel 导出，只放数字；
     2. 文案层  operationSimCopy.ts —— 全部对外表述 + 场景注册表；
     3. 视图层  本文件 —— 只负责排版与交互，不含业务文案。
   换站点 / 换月份 / 新增仿真场景时，只改前两层，本文件无需改动。
   指标口径：全部电量取报表表计原值，两侧同口径，不做折算。
   ========================================================================== */

/** 取文案键：把「储能收益 (元)」归一为「储能收益」 */
const copyKey = (item: string) => item.replace(/\s*\([^)]*\)\s*$/, '').trim();

/** 每日明细末组为率类指标（自发自用率），保留 2 位小数，其余组 1 位 */
const DAILY_RATE_GROUP = DAILY_HEADERS.length - 1;


/** 金额/电量：千分位，默认 2 位小数 */
const nf = (v: number | null | undefined, d = 2) => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return v.toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d });
};

/** 带符号偏差 */
const sf = (v: number | null | undefined, d = 2, suffix = '%') => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return (v > 0 ? '+' : '') + nf(v, d) + suffix;
};

/** 涨红跌绿：仿真更高的项用红色，更低的用绿色（与母版一致） */
const toneOf = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
const TONE_TEXT: Record<string, string> = {
  up: 'text-red-600',
  down: 'text-emerald-600',
  flat: 'text-gray-500',
};
const TONE_BG: Record<string, string> = {
  up: 'bg-red-500',
  down: 'bg-emerald-500',
  flat: 'bg-gray-300',
  base: 'bg-slate-500',
};
const TONE_SOFT: Record<string, string> = {
  up: 'bg-red-50 text-red-700 border-red-200',
  down: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  flat: 'bg-gray-50 text-gray-600 border-gray-200',
};

/** KPI 卡按单位决定小数位（新增单位务必在此登记，否则会被取整成 0 位小数） */
const decimalsFor = (unit: string) => {
  if (unit === '元/kWh') return 3;
  if (unit === '次/日') return 2;
  if (unit === '次') return 1;
  if (unit === '%') return 2;
  return 0;
};
/** 卡片读数小数位：综合度电成本量级小，3 位看不出对比，固定 4 位 */
const kpiDecimals = (c: { name: string; unit: string }) =>
  c.name === '综合度电成本' ? 4 : decimalsFor(c.unit);

/* ---------- 分时档位色带（档位与电价取自数据层，颜色与中文名在此配） ---------- */
const TOU_COLORS: Record<string, string> = {
  valley: '#34d399',
  flat: '#60a5fa',
  shoulder: '#fbbf24',
  peak: '#f87171',
};


/* ============================ 子视图 1：收益差额构成 ============================ */
function MoneyView() {
  const [L1, L2, L3, L4] = COPY.bridgeRows;
  /** 桥图数字全部取数据层（不写死），柱高量程按数量级向上取整 */
  const totalRow = MONEY_ROWS.find(r => copyKey(r.item) === '总收益');
  const stRow = MONEY_ROWS.find(r => copyKey(r.item) === '储能收益');
  const pvRow = MONEY_ROWS.find(r => copyKey(r.item) === '光伏收益');
  const baseReal = Number(totalRow?.real ?? 0);
  const baseSim = Number(totalRow?.sim ?? 0);
  const bridge = [
    { label: L1, value: baseReal, tone: 'base' as const },
    { label: L2, value: stRow?.diff ?? 0, tone: 'up' as const, delta: true },
    { label: L3, value: pvRow?.diff ?? 0, tone: 'down' as const, delta: true },
    { label: L4, value: baseSim, tone: 'base' as const },
  ];
  const MAX = Math.max(50000, Math.ceil(baseSim / 50000) * 50000);
  const DELTA_MAX = Math.max(10000, Math.ceil(Math.abs(stRow?.diff ?? 0) / 10000) * 10000);
  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900 text-sm flex items-center space-x-2">
            <Wallet size={15} className="text-blue-600" />
            <span>{COPY.bridgeTitle}</span>
          </h3>
          <span className="text-[11px] text-gray-400">{COPY.moneyUnitLine}</span>
        </div>

        <div className="space-y-2.5">
          {bridge.map((b, idx) => {
            const isDelta = !!b.delta;
            // 基准柱与差额柱量程不同，不按同一标尺比柱高（说明里已交代）
            const denom = isDelta ? DELTA_MAX : MAX;
            const widthPct = Math.abs(b.value) / denom * 100;
            return (
              <div key={idx} className="flex items-center space-x-3">
                <span className="w-24 shrink-0 text-xs text-gray-500 text-right">{b.label}</span>
                <div className="flex-1 h-6 bg-gray-50 rounded-md relative overflow-hidden border border-gray-100">
                  <div
                    className={`h-full rounded-md ${TONE_BG[b.tone]} ${isDelta ? 'opacity-90' : 'opacity-100'}`}
                    style={{ width: `${Math.max(widthPct, 0.6)}%` }}
                  />
                </div>
                <span className={`w-28 shrink-0 text-xs font-mono font-bold text-right ${isDelta ? TONE_TEXT[b.tone] : 'text-gray-800'}`}>
                  {isDelta ? sf(b.value, 0, '') : nf(b.value, 0)}
                </span>
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-gray-500 leading-relaxed bg-gray-50 rounded-lg p-3 border border-gray-100">
          {COPY.bridgeNote}
        </p>
      </div>

      {/* 分项对比 */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900 text-sm">{COPY.moneyTableTitle}</h3>
          <span className="text-[11px] text-gray-400">{COPY.moneyUnitHint}</span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-gray-50/70 text-gray-500">
              <th className="text-left px-5 py-2.5 font-semibold">项目</th>
              <th className="text-right px-3 py-2.5 font-semibold">{COL_LABELS.actual}</th>
              <th className="text-right px-3 py-2.5 font-semibold">{COL_LABELS.sim}</th>
              <th className="text-right px-3 py-2.5 font-semibold">差额</th>
              <th className="text-left px-5 py-2.5 font-semibold">说明</th>
            </tr>
          </thead>
          <tbody>
            {MONEY_ROWS.map(r => {
              const key = copyKey(r.item);
              // 合计行单独着色（不再按「最后一行」判断，末行已换成总收益）
              const isTotal = key === '总收益';
              const tone = isTotal ? 'flat' : toneOf(r.diff);
              return (
                <tr key={r.item} className={`border-t border-gray-100 ${isTotal ? 'bg-blue-50/40' : ''}`}>
                  <td className="px-5 py-3 font-semibold text-gray-800 whitespace-nowrap">{r.item}</td>
                  <td className="px-3 py-3 text-right font-mono text-gray-700">
                    {nf(r.real as number, 2)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-gray-700">
                    {nf(r.sim as number, 2)}
                  </td>
                  <td className={`px-3 py-3 text-right font-mono font-bold ${isTotal ? TONE_TEXT.flat : TONE_TEXT[tone]}`}>
                    {isTotal ? '+' + nf(r.diff, 3) : sf(r.diff, 2, '')}
                  </td>
                  <td className="px-5 py-3 text-gray-500 leading-relaxed">{MONEY_NOTE[key]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 收益增量来源 */}
      <div>
        <div className="flex items-center space-x-2 mb-2">
          <span className="w-1 h-3.5 bg-slate-400 rounded-full" />
          <h3 className="text-xs font-bold text-gray-700">{COPY.whyTitle}</h3>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {WHY_ITEMS.map(r => (
            <div key={r.no} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
              <div className="flex items-center space-x-2">
                <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold ${TONE_SOFT[r.tone]}`}>
                  {r.no}
                </span>
                <span className="font-bold text-gray-900 text-sm">{r.title}</span>
                <span className={`font-mono font-black text-sm ${TONE_TEXT[r.tone]}`}>{r.amount}</span>
              </div>
              <div>
                <div className="text-[11px] font-bold text-gray-400 mb-1">量价分解</div>
                <p className="text-xs text-gray-600 leading-relaxed whitespace-pre-line">{r.evidence}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}

/* ============================ 子视图 2：月度指标对比 ============================ */
function MonthlyView() {
  const rowSpan = useMemo(() => {
    const m: Record<string, number> = {};
    MONTHLY_ROWS.forEach(r => { m[r.cat] = (m[r.cat] || 0) + 1; });
    return m;
  }, []);

  return (
    <div className="space-y-4">
      {/* 电价口径条已按 2026-10-20 领导要求去掉；电价类指标仍在下方表格内逐行给出 */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-bold text-gray-900 text-sm">月度指标对比（{SIM_META.period.split(' ~ ')[0].slice(0, 7)}）</h3>
          <span className="text-[11px] text-gray-400">偏差 =（仿真 − 实际运行）÷ 实际运行；效率类指标的绝对差以 pp（百分点）计</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[900px]">
            <thead>
              <tr className="bg-gray-50/70 text-gray-500">
                <th className="text-left px-4 py-2.5 font-semibold w-[68px]">类别</th>
                <th className="text-left px-3 py-2.5 font-semibold w-[168px]">指标</th>
                <th className="text-right px-3 py-2.5 font-semibold">{COL_LABELS.actual}</th>
                <th className="text-right px-3 py-2.5 font-semibold">{COL_LABELS.sim}</th>
                <th className="text-right px-3 py-2.5 font-semibold">绝对差</th>
                <th className="text-right px-3 py-2.5 font-semibold">相对差</th>
                <th className="text-left px-4 py-2.5 font-semibold">说明</th>
              </tr>
            </thead>
            <tbody>
              {MONTHLY_ROWS.map((r, idx) => {
                const firstOfCat = idx === 0 || MONTHLY_ROWS[idx - 1].cat !== r.cat;
                const isEff = r.pp;
                // 母版「相对差」列存的已是百分数（如 31.77 表示 31.77%），不再 ×100
                const relPct = r.rel;
                const tone = r.abs === 0 ? 'flat' : toneOf(r.abs);
                const dec = r.cat === '效率类' ? 2 : (r.cat === '收益类' ? 2 : 2);
                return (
                  <tr key={r.name} className="border-t border-gray-100 hover:bg-gray-50/60">
                    {firstOfCat && (
                      <td rowSpan={rowSpan[r.cat]} className="px-4 py-3 text-gray-500 font-semibold align-top bg-gray-50/40">
                        {r.cat}
                      </td>
                    )}
                    <td className="px-3 py-3 text-gray-800 font-medium">{r.name}</td>
                    <td className="px-3 py-3 text-right font-mono text-gray-700">{nf(r.real, dec)}</td>
                    <td className="px-3 py-3 text-right font-mono text-gray-700">{nf(r.sim, dec)}</td>
                    <td className={`px-3 py-3 text-right font-mono font-bold ${TONE_TEXT[tone]}`}>
                      {isEff ? sf(r.abs, 2, 'pp') : sf(r.abs, 2, '')}
                    </td>
                    <td className={`px-3 py-3 text-right font-mono font-bold ${TONE_TEXT[tone]}`}>
                      {relPct === null ? '—' : sf(relPct, 1, '%')}
                    </td>
                    <td className="px-4 py-3 text-gray-500 leading-relaxed">{MONTHLY_NOTE[r.name]}</td>
                  </tr>
                );
              })}

              {/* 电价类：购电/售电为站点价格基准（两侧同值），加权电价为仿真侧读数 */}
              {PRICE_ROWS.map((r, i) => (
                <tr key={r.name} className="border-t border-gray-100 hover:bg-gray-50/60">
                  {i === 0 && (
                    <td
                      rowSpan={PRICE_ROWS.length}
                      className="px-4 py-3 text-gray-500 font-semibold align-top bg-gray-50/40"
                    >
                      {PRICE_TEXT.groupLabel}
                    </td>
                  )}
                  <td className="px-3 py-3 text-gray-800 font-medium whitespace-nowrap">{r.name}</td>
                  <td className="px-3 py-3 text-right font-mono text-gray-700 whitespace-nowrap">{r.real}</td>
                  <td className="px-3 py-3 text-right font-mono text-gray-700 whitespace-nowrap">{r.sim}</td>
                  <td className={`px-3 py-3 text-right font-mono font-bold ${TONE_TEXT[r.tone]}`}>{r.diff}</td>
                  <td className={`px-3 py-3 text-right font-mono font-bold ${TONE_TEXT[r.tone]}`}>{r.rel}</td>
                  <td className="px-4 py-3 text-gray-500 leading-relaxed">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/50 text-[11px] text-gray-500 leading-relaxed">
          {MONTHLY_FOOTNOTE}
        </div>
      </div>

      {/* 每日对比明细 */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-bold text-gray-900 text-sm">{DAILY_TEXT.title}</h3>
        </div>
        <div className="overflow-auto max-h-[560px]">
          <table className="text-[11px] border-collapse min-w-[1780px]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gray-100 text-gray-600">
                <th rowSpan={2} className="px-3 py-2 border border-gray-200 font-semibold sticky left-0 bg-gray-100 z-20">日期</th>
                {DAILY_HEADERS.map((h, i) => (
                  <th key={h} colSpan={3} className="px-2 py-1.5 border border-gray-200 font-semibold text-center whitespace-nowrap">
                    {h} <span className="text-gray-400 font-normal">({DAILY_UNITS[i]})</span>
                  </th>
                ))}
                <th colSpan={3} className="px-2 py-1.5 border border-gray-200 font-semibold text-center whitespace-nowrap bg-blue-50 text-blue-800">
                  {CYCLE_TEXT.header} <span className="text-blue-400 font-normal">({CYCLE_TEXT.unit})</span>
                </th>
              </tr>
              <tr className="bg-gray-50 text-gray-500">
                {DAILY_HEADERS.map(h => (
                  <React.Fragment key={h}>
                    <th className="px-2 py-1 border border-gray-200 font-normal whitespace-nowrap">{COL_LABELS.actual}</th>
                    <th className="px-2 py-1 border border-gray-200 font-normal whitespace-nowrap">{COL_LABELS.sim}</th>
                    <th className="px-2 py-1 border border-gray-200 font-normal whitespace-nowrap">偏差%</th>
                  </React.Fragment>
                ))}
                <th className="px-2 py-1 border border-gray-200 font-normal whitespace-nowrap bg-blue-50/60">{COL_LABELS.actual}</th>
                <th className="px-2 py-1 border border-gray-200 font-normal whitespace-nowrap bg-blue-50/60">{COL_LABELS.sim}</th>
                <th className="px-2 py-1 border border-gray-200 font-normal whitespace-nowrap bg-blue-50/60">偏差%</th>
              </tr>
            </thead>
            <tbody>
              {DAILY_ROWS.map((row, ri) => {
                const date = row[0] as string;
                const cyc = CYCLE_ROWS[ri];
                return (
                  <tr key={date} className="hover:bg-blue-50/40">
                    <td className="px-3 py-1.5 border border-gray-200 font-mono text-gray-700 whitespace-nowrap sticky left-0 bg-white z-10">{date}</td>
                    {DAILY_HEADERS.map((h, g) => {
                      const sim = row[1 + g * 3] as number | null;
                      const real = row[2 + g * 3] as number | null;
                      const dev = row[3 + g * 3] as number | null;
                      return (
                        <React.Fragment key={h}>
                          <td className="px-2 py-1.5 border border-gray-200 text-right font-mono text-gray-700">{nf(real, g === DAILY_RATE_GROUP ? 2 : 1)}</td>
                          <td className="px-2 py-1.5 border border-gray-200 text-right font-mono text-gray-700">{nf(sim, g === DAILY_RATE_GROUP ? 2 : 1)}</td>
                          <td className={`px-2 py-1.5 border border-gray-200 text-right font-mono font-semibold ${dev === null ? 'text-gray-300' : TONE_TEXT[toneOf(dev)]}`}>
                            {dev === null ? '—' : sf(dev, 2, '')}
                          </td>
                        </React.Fragment>
                      );
                    })}
                    <td className="px-2 py-1.5 border border-gray-200 text-right font-mono font-semibold text-gray-800 bg-blue-50/30">{nf(cyc?.real ?? 0, 2)}</td>
                    <td className="px-2 py-1.5 border border-gray-200 text-right font-mono font-semibold text-gray-800 bg-blue-50/30">{nf(cyc?.sim ?? 0, 2)}</td>
                    <td className={`px-2 py-1.5 border border-gray-200 text-right font-mono font-semibold bg-blue-50/30 ${cyc?.dev === null || cyc?.dev === undefined ? 'text-gray-300' : TONE_TEXT[toneOf(cyc.dev)]}`}>
                      {cyc?.dev === null || cyc?.dev === undefined ? '—' : sf(cyc.dev, 2, '')}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-yellow-50 font-bold">
                <td className="px-3 py-2 border border-gray-200 whitespace-nowrap sticky left-0 bg-yellow-50 z-10">
                  {(DAILY_TOTAL[0] as string)}
                </td>
                {DAILY_HEADERS.map((h, g) => (
                  <React.Fragment key={h}>
                    <td className="px-2 py-2 border border-gray-200 text-right font-mono text-gray-800">{nf(DAILY_TOTAL[2 + g * 3] as number, g === DAILY_RATE_GROUP ? 2 : 1)}</td>
                    <td className="px-2 py-2 border border-gray-200 text-right font-mono text-gray-800">{nf(DAILY_TOTAL[1 + g * 3] as number, g === DAILY_RATE_GROUP ? 2 : 1)}</td>
                    <td className={`px-2 py-2 border border-gray-200 text-right font-mono ${TONE_TEXT[toneOf((DAILY_TOTAL[3 + g * 3] as number) || 0)]}`}>
                      {DAILY_TOTAL[3 + g * 3] === null ? '—' : sf(DAILY_TOTAL[3 + g * 3] as number, 2, '')}
                    </td>
                  </React.Fragment>
                ))}
                <td className="px-2 py-2 border border-gray-200 text-right font-mono text-gray-800 bg-yellow-100">{nf(CYCLE_TOTAL.real, 2)}</td>
                <td className="px-2 py-2 border border-gray-200 text-right font-mono text-gray-800 bg-yellow-100">{nf(CYCLE_TOTAL.sim, 2)}</td>
                <td className={`px-2 py-2 border border-gray-200 text-right font-mono bg-yellow-100 ${TONE_TEXT[toneOf(CYCLE_TOTAL.dev ?? 0)]}`}>
                  {CYCLE_TOTAL.dev === null ? '—' : sf(CYCLE_TOTAL.dev, 2, '')}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="px-5 py-2.5 border-t border-gray-100 bg-gray-50/50 text-[11px] text-gray-500 flex items-center justify-between flex-wrap gap-2">
          <span>
            {DAILY_TEXT.devNote}<span className="text-red-600 font-semibold">{DAILY_TEXT.devUp}</span>、
            <span className="text-emerald-600 font-semibold">{DAILY_TEXT.devDown}</span>。
          </span>
          <span>{DAILY_TEXT.cycleNote}</span>
        </div>
      </div>
    </div>
  );
}

/* ============================ 子视图 3：典型日 ============================ */
function DayView() {
  /** 案例日切换：默认取数据层第一个案例日（储能收益差最大） */
  const [date, setDate] = useState<string>(CASE_DAY_DATES[0]);
  const curve = CASE_DAY_CURVES[date] ?? [];
  /** 电价曲线：购电取该 15min 的结算价（market 逐点变价 / tou 档位价），售电取余电上网单价（水平线） */
  const chartData = useMemo(
    () =>
      curve.map(p => ({
        ...p,
        buyPrice: p.buy ?? TOU_TIERS.find(t => t.key === p.tier)?.price ?? null,
        sellPrice: PRICE_MONTH.sale,
      })),
    [curve],
  );
  /** 档位标签：市场化电价没有档位，统一显示「市场化」 */
  const tierLabel = (tier: string) => (PRICE_MODE === 'market' ? '市场化' : `${TOU_LABELS[tier]}段`);
  const rows = CASE_DAY_ROWS[date] ?? [];
  /** 指标拆两卡：名称含「元」的归金额侧（含收益与元/kWh 电价），其余归电量侧（含次数与率） */
  const kwhRows = rows.filter(r => !r.name.includes('元'));
  const moneyRows = rows.filter(r => r.name.includes('元'));
  /** 案例日表的取值精度：电价 4 位、率类 0 位、其余 2 位 */
  const decOf = (name: string) => (name.includes('电价') ? 4 : name.includes('率') ? 0 : 2);

  const pw = (v: number) => (v === 0 ? '0.0' : (v > 0 ? '+' : '') + v.toFixed(1));
  const pwTag = (v: number) => (v < 0 ? CASE_DAY_TEXT.pwState.charge : v > 0 ? CASE_DAY_TEXT.pwState.discharge : CASE_DAY_TEXT.pwState.idle);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-start justify-between flex-wrap gap-3">
          <div>
            <h3 className="font-bold text-gray-900 text-sm">{CASE_DAY_TEXT.chartTitle} · {date}</h3>
          </div>
          <div className="flex items-center space-x-1.5 flex-wrap">
            <span className="text-[11px] text-gray-400">{CASE_DAY_TEXT.switchLabel}：</span>
            {CASE_DAY_DATES.map(d => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                  d === date ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-500 border-gray-200 hover:border-blue-300'
                }`}
              >
                {d.slice(5)}
                <span className={`ml-1 text-[10px] font-normal ${d === date ? 'text-blue-100' : 'text-gray-400'}`}>
                  {CASE_DAY_TEXT.tags[d]}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 pt-4">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 20, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="time" hide />
                <YAxis
                  yAxisId="left"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 10, fill: '#9ca3af' }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: '#9ca3af' }}
                  axisLine={false}
                  tickLine={false}
                  width={38}
                />
                <Tooltip
                  content={({ active, payload, label }: any) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload;
                    return (
                      <div className="bg-white p-3 border border-gray-200 shadow-xl rounded-lg text-xs space-y-1">
                        <div className="font-bold text-gray-800">
                          {label}　<span className="text-gray-400 font-normal">{tierLabel(p.tier)}</span>
                        </div>
                        <div className="flex items-center justify-between space-x-4">
                          <span className="text-gray-500">{CASE_DAY_TEXT.legend.realPower}</span>
                          <span className="font-mono font-bold text-slate-500">
                            {pw(p.real)} kW
                            <span className="ml-1 text-[10px] font-normal text-gray-400">{pwTag(p.real)}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between space-x-4">
                          <span className="text-gray-500">{CASE_DAY_TEXT.legend.simPower}</span>
                          <span className="font-mono font-bold text-blue-600">
                            {pw(p.sim)} kW
                            <span className="ml-1 text-[10px] font-normal text-gray-400">{pwTag(p.sim)}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between space-x-4">
                          <span className="text-gray-500">SOC</span>
                          <span className="font-mono font-bold text-gray-800">
                            {p.socReal.toFixed(1)} % <span className="text-gray-300">/</span> {p.socSim.toFixed(1)} %
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 11, paddingTop: 4 }}
                  formatter={(v: string) => <span className="text-gray-600">{v}</span>}
                />
                <Line yAxisId="left" type="stepAfter" dataKey="real" name={CASE_DAY_TEXT.legend.realPower} stroke="#94a3b8" strokeWidth={2} dot={false} />
                <Line yAxisId="left" type="stepAfter" dataKey="sim" name={CASE_DAY_TEXT.legend.simPower} stroke="#2f5cff" strokeWidth={2} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="socReal" name={CASE_DAY_TEXT.legend.realSoc} stroke="#cbd5e1" strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="socSim" name={CASE_DAY_TEXT.legend.simSoc} stroke="#f59e0b" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 电价曲线：与主图共用时间轴，购电按档位走阶梯、售电为水平线 */}
        <div className="px-5 pt-3">
          <div className="flex items-center space-x-2 mb-1">
            <span className="w-1 h-3 bg-slate-400 rounded-full" />
            <span className="text-[11px] font-bold text-gray-700">
              {PRICE_TEXT.stripTitle} · {PRICE_TEXT.unit}
            </span>
          </div>
          <div className="h-32 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 4, right: 58, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis
                  dataKey="time"
                  tick={{ fontSize: 10, fill: '#9ca3af' }}
                  axisLine={{ stroke: '#e5e7eb' }}
                  tickLine={false}
                  interval={7}
                />
                <YAxis
                  yAxisId="price"
                  domain={[0.2, 1.2]}
                  ticks={[0.4, 0.8, 1.2]}
                  tickFormatter={(v: number) => v.toFixed(1)}
                  tick={{ fontSize: 10, fill: '#9ca3af' }}
                  axisLine={false}
                  tickLine={false}
                  width={46}
                />
                {/* 右边界靠 margin-right 58 预留（20 边距 + 38 的 SOC 轴宽），保证与主图绘图区对齐 */}
                <Tooltip
                  content={({ active, payload, label }: any) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload;
                    return (
                      <div className="bg-white p-2.5 border border-gray-200 shadow-xl rounded-lg text-xs space-y-1">
                        <div className="font-bold text-gray-800">
                          {label}　<span className="text-gray-400 font-normal">{tierLabel(p.tier)}</span>
                        </div>
                        <div className="flex items-center justify-between space-x-4">
                          <span className="text-gray-500">{CASE_DAY_TEXT.legend.buyPrice}</span>
                          <span className="font-mono font-bold text-slate-700">
                            {p.buyPrice === null ? '—' : p.buyPrice.toFixed(4)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between space-x-4">
                          <span className="text-gray-500">{CASE_DAY_TEXT.legend.sellPrice}</span>
                          <span className="font-mono font-bold text-sky-600">
                            {p.sellPrice === null ? '—' : p.sellPrice.toFixed(4)}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Line
                  yAxisId="price"
                  /* 分时电价走阶梯；市场化电价逐 15min 变价，用折线 */
                  type={PRICE_MODE === 'market' ? 'monotone' : 'stepAfter'}
                  dataKey="buyPrice"
                  name={CASE_DAY_TEXT.legend.buyPrice}
                  stroke="#334155"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="price"
                  type="monotone"
                  dataKey="sellPrice"
                  name={CASE_DAY_TEXT.legend.sellPrice}
                  stroke="#0ea5e9"
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 图例：档位色带已由电价折线取代（时间轴与档位水平都由下方电价图给出） */}
        <div className="px-5 pb-4 pt-1">
          <div className="flex items-center space-x-4 flex-wrap">
            <span className="flex items-center space-x-1.5 text-[11px] text-gray-500">
              <span className="w-4 h-0.5 bg-slate-400" /><span>{CASE_DAY_TEXT.legend.realPower}{CASE_DAY_TEXT.powerNote}</span>
            </span>
            <span className="flex items-center space-x-1.5 text-[11px] text-gray-500">
              <span className="w-4 h-0.5 bg-blue-600" /><span>{CASE_DAY_TEXT.legend.simPower}{CASE_DAY_TEXT.powerNote}</span>
            </span>
            <span className="flex items-center space-x-1.5 text-[11px] text-gray-500">
              <span className="w-4 h-0.5 bg-amber-500" style={{ borderTop: '1px dashed' }} /><span>SOC</span>
            </span>
            <span className="flex items-center space-x-1.5 text-[11px] text-gray-500">
              <span className="w-4 h-0.5 bg-slate-700" /><span>{CASE_DAY_TEXT.legend.buyPrice}</span>
            </span>
            <span className="flex items-center space-x-1.5 text-[11px] text-gray-500">
              <span className="w-4 h-0.5 bg-sky-500" style={{ borderTop: '1px dashed' }} /><span>{CASE_DAY_TEXT.legend.sellPrice}</span>
            </span>
          </div>
        </div>
      </div>

      {/* 案例日指标拆两卡：左电量与效率、右收益与电价，脚注随各自卡片 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {[
          { key: 'kwh', title: CASE_DAY_TEXT.energyTitle, list: kwhRows, note: CYCLE_TEXT.caseNote },
          { key: 'money', title: CASE_DAY_TEXT.moneyTitle, list: moneyRows, note: CASE_DAY_TEXT.priceNote },
        ].map(g => (
          <div key={g.key} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-bold text-gray-900 text-sm">{g.title}</h3>
              <span className="text-[11px] text-gray-400">{date}</span>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gray-50/70 text-gray-500">
                  <th className="text-left px-4 py-2 font-semibold">{COL_LABELS.item}</th>
                  <th className="text-right px-3 py-2 font-semibold">{COL_LABELS.actual}</th>
                  <th className="text-right px-3 py-2 font-semibold">{COL_LABELS.sim}</th>
                  <th className="text-right px-4 py-2 font-semibold">{COL_LABELS.diff}</th>
                </tr>
              </thead>
              <tbody>
                {g.list.map(r => {
                  const isCycle = r.name.startsWith(CYCLE_TEXT.label);
                  return (
                    <tr key={r.name} className={`border-t border-gray-100 ${isCycle ? 'bg-blue-50/40' : ''}`}>
                      <td className={`px-4 py-2 ${isCycle ? 'font-bold text-gray-800' : 'text-gray-700'}`}>{r.name}</td>
                      <td className={`px-3 py-2 text-right font-mono ${r.real === null ? 'text-gray-300' : 'text-gray-700'}`}>
                        {nf(r.real, decOf(r.name))}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-gray-700">{nf(r.sim, decOf(r.name))}</td>
                      <td className={`px-4 py-2 text-right font-mono font-bold ${r.diff === 0 ? 'text-gray-400' : TONE_TEXT[toneOf(r.diff ?? 0)]}`}>
                        {r.diff === null ? '—' : r.diff === 0 ? '0' : sf(r.diff, 2, '')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {g.note && (
              <div className="px-5 py-2.5 border-t border-gray-100 bg-gray-50/50 text-[11px] text-gray-500 leading-relaxed">
                {g.note}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================================ 主面板 ================================ */
/** 子视图顺序在此固定，名称与提示统一取文案层 VIEW_META */
const SIM_VIEWS: { id: string; label: string; hint: string }[] = (
  ['money', 'monthly', 'day'] as const
).map(id => ({ id, ...VIEW_META[id] }));

/** 各类设备容量的取值键与展示名在文案层（CAPACITY_ITEMS），此处按 index 配图标与配色 */
const CAPACITY_ICONS = [Sun, BatteryCharging, Cpu, Gauge];
const CAPACITY_TONES = [
  'bg-amber-50 text-amber-600',
  'bg-purple-50 text-purple-600',
  'bg-indigo-50 text-indigo-600',
  'bg-sky-50 text-sky-600',
];

export function OperationDataPanel({ station }: { station?: any }) {
  const [view, setView] = useState<string>('money');
  const [running, setRunning] = useState(false);
  /** 仿真不是必选项：未运行时本页只展示设备容量与原始运行指标 */
  const [simulated, setSimulated] = useState(false);
  /** 当前场景：默认取场景注册表中第一个可用场景 */
  const [scenarioId, setScenarioId] = useState<string>(
    SIM_SCENARIOS.find(s => s.status === 'ready')?.id ?? SIM_SCENARIOS[0].id,
  );

  /**
   * 仿真配置：按数据区间所属月份取默认值。
   * · 公共参数默认加载「公共配置」该月最早一条，本次可临时改，恢复默认回到该条；
   * · 光伏数据模式默认真实数据；
   * · 当月初始 SOC 不允许手填，固定取当月第一笔 SOC 采样（传大数据用）。
   */
  const simMonth = SIM_META.period.slice(0, 7);
  const defaultParams = useMemo(() => getEarliestCommonParams(simMonth), [simMonth]);
  const [simParams, setSimParams] = useState<Record<SimParamKey, string>>(() => ({
    overLimit: String(defaultParams.overLimit),
    reverseFlow: String(defaultParams.reverseFlow),
    socUpper: String(defaultParams.socUpper),
    socLower: String(defaultParams.socLower),
  }));
  const resetSimParams = () => setSimParams({
    overLimit: String(defaultParams.overLimit),
    reverseFlow: String(defaultParams.reverseFlow),
    socUpper: String(defaultParams.socUpper),
    socLower: String(defaultParams.socLower),
  });
  const [pvMode, setPvMode] = useState<PvDataMode>('actual');
  const firstSoc = useMemo(() => getMonthFirstSoc(simMonth), [simMonth]);

  /** 推送仿真报告：弹窗内先选模块、先看效果，确认后才下发 */
  const [pushOpen, setPushOpen] = useState(false);
  /** 推送结果提示 */
  const [toast, setToast] = useState<string | null>(null);
  /** 光伏数据校对的每日对比弹层 */
  const [pvOpen, setPvOpen] = useState(false);

  /**
   * 光伏数据校对：仿真的光伏发电量是后面所有对比的输入，输入对不上，结论就不用看。
   * 差额率超阈值的日子单独标出来，让人一眼知道是哪几天把总账拉偏的。
   * ?pvcheck=fail 是原型演示开关：把仿真侧按差额放大到 2%，连同每日明细一起放大，
   * 保证告警条与弹层里的数字自洽，不会出现「说明超过 1% 但数只有 0.02%」这种演示事故。
   */
  const pvCheck = useMemo(() => {
    const forceFail =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('pvcheck') === 'fail';

    const idx = DAILY_HEADERS.indexOf('光伏发电量');

    /* 逐日先算，再用逐日结果合计：演示态的抖动只作用在日粒度上，
       合计由日数据加出来，保证告警条、弹层汇总、每日明细三处永远对得上。 */
    const rows = DAILY_ROWS.map((r, i) => {
      const real = Number(r[1 + idx * 3 + 1]) || 0;
      const base = Number(r[1 + idx * 3]) || 0;
      /* 演示用：模拟上游光伏输入偏小，偏差在 -4%~0 之间按日分布，不是整齐的 -2% */
      const factor = forceFail ? 0.96 + ((i * 13) % 7) * 0.006 : 1;
      const sim = base * factor;
      const diff = sim - real;
      return { date: String(r[0]), real, sim, diff, rate: real ? (diff / real) * 100 : null };
    });

    const sum = (k: 'real' | 'sim') => rows.reduce((acc, r) => acc + r[k], 0);
    const total = { real: sum('real'), sim: sum('sim'), diff: 0, rate: null as number | null };
    total.diff = total.sim - total.real;
    total.rate = total.real ? (total.diff / total.real) * 100 : null;

    const fail = Math.abs(total.rate ?? 0) > PV_CHECK.threshold || forceFail;
    return { total, rows, fail };
  }, []);

  const active = SIM_VIEWS.find(v => v.id === view) || SIM_VIEWS[0];
  const scenario = SIM_SCENARIOS.find(s => s.id === scenarioId) ?? SIM_SCENARIOS[0];

  const runSim = () => {
    setRunning(true);
    window.setTimeout(() => {
      setRunning(false);
      setSimulated(true);
    }, 1400);
  };

  const handlePushed = (sectionIds: string[]) => {
    setPushOpen(false);
    setToast(`${PUSH_COPY.toastTitle}（${sectionIds.length} ${PUSH_COPY.selectedUnit}）`);
    window.setTimeout(() => setToast(null), 2800);
  };

  return (
    <div className="space-y-4">
      {/* 顶部：站点与数据区间 */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-5 py-4">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="flex items-start space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center shrink-0">
              <Activity size={19} className="text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2 flex-wrap">
                <h2 className="font-black text-gray-900 text-base">{COPY.panelTitle}</h2>
              </div>
              <div className="text-[11px] text-gray-500 mt-1">
                {SIM_META.station}　·　{COPY.periodLabel} {SIM_META.period}（{SIM_META.days} 天）
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <div className="flex items-center space-x-1.5 border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white">
              <Calendar size={12} className="text-gray-400" />
              <span className="text-xs font-mono text-gray-700">2026-08</span>
            </div>
            {simulated && (
              <button
                type="button"
                onClick={() => setSimulated(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-500 hover:text-gray-800 hover:bg-gray-50 transition"
              >
                {COPY.collapse}
              </button>
            )}
            <button
              type="button"
              onClick={runSim}
              disabled={running}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition border ${
                running
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-sm'
              }`}
            >
              {running ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
              <span>{running ? COPY.running : simulated ? COPY.rerun : scenario.name}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 一、各类设备容量 */}
      <div>
        <div className="flex items-center space-x-2 mb-2">
          <span className="w-1 h-3.5 bg-slate-400 rounded-full" />
          <h3 className="text-xs font-bold text-gray-700">{COPY.capacityTitle}</h3>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {CAPACITY_ITEMS.map((it, i) => {
            const row = PARAM_ROWS.find(p => p.k === it.key);
            const Icon = CAPACITY_ICONS[i];
            const m = it.key.match(/\(([^)]+)\)/);
            return (
              <div key={it.key} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-start space-x-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${CAPACITY_TONES[i]}`}>
                  <Icon size={17} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-gray-500 font-semibold">{it.label}</div>
                  <div className="text-lg font-black font-mono text-gray-800 mt-0.5">
                    {row?.v}
                    {m && <span className="text-[10px] font-normal text-gray-400 ml-1">{m[1]}</span>}
                  </div>
                  <div className="text-[10px] text-gray-400 mt-1 leading-snug">{row?.d}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 二、原始运行指标 */}
      <div>
        <div className="flex items-center space-x-2 mb-2">
          <span className="w-1 h-3.5 bg-slate-400 rounded-full" />
          <h3 className="text-xs font-bold text-gray-700">{COPY.standardTitle}</h3>
          <span className="text-[11px] text-gray-400">{SIM_META.period} · {COPY.standardHint}</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {KPI_CARDS.map(c => (
            <div key={c.name} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
              <div className="text-[11px] text-gray-500 font-semibold">{c.name}</div>
              <div className="text-lg font-black font-mono mt-1 text-gray-800">
                {nf(c.real, kpiDecimals(c))}
                <span className="text-[10px] font-normal text-gray-400 ml-1">{c.unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 三、仿真场景：按需触发，未运行不影响上方原始指标 */}
      <div>
        <div className="flex items-center space-x-2 mb-2">
          <span className="w-1 h-3.5 bg-blue-400 rounded-full" />
          <h3 className="text-xs font-bold text-gray-700">{COPY.simSectionTitle}</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SIM_SCENARIOS.map(s => {
            const isReady = s.status === 'ready';
            const isActive = s.id === scenarioId;
            return (
              <button
                key={s.id}
                type="button"
                disabled={!isReady || running}
                onClick={() => {
                  setScenarioId(s.id);
                  runSim();
                }}
                className={`text-left bg-white p-4 rounded-xl border shadow-sm transition ${
                  isActive && isReady ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'
                } ${isReady ? 'hover:border-blue-300' : 'opacity-60 cursor-not-allowed'}`}
              >
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-gray-800">{s.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                      isReady
                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                        : 'bg-gray-100 border-gray-200 text-gray-500'
                    }`}
                  >
                    {isReady ? COPY.scenarioReady : COPY.scenarioPlanned}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">{s.desc}</p>
                <div className="text-[10px] text-gray-400 mt-1.5">
                  {COPY.benchmarkLabel}：{s.benchmark}
                </div>
              </button>
            );
          })}
        </div>

        {/* 仿真配置：公共参数 / 光伏数据 / 当月初始 SOC */}
        <div className="mt-3 bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-3.5">
          <div className="flex items-center space-x-2 flex-wrap">
            <span className="text-xs font-bold text-gray-800">{SIM_CONFIG_TEXT.title}</span>
            <span className="text-[11px] text-gray-400">{SIM_CONFIG_TEXT.hint}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-3">
            {/* 公共参数：默认取当月最早一条 */}
            <div className="lg:col-span-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-600">{SIM_CONFIG_TEXT.commonTitle}</span>
                <button
                  type="button"
                  onClick={resetSimParams}
                  className="flex items-center space-x-1 text-[10px] font-bold text-gray-500 hover:text-gray-800 hover:bg-gray-50 border border-gray-200 rounded-md px-1.5 py-0.5 transition"
                >
                  <RotateCcw size={11} />
                  <span>{SIM_CONFIG_TEXT.reset}</span>
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SIM_CONFIG_TEXT.params.map(f => (
                  <label key={f.key} className="block">
                    <span className="text-[10px] text-gray-400 block mb-1">{f.label}</span>
                    <span className="flex items-center space-x-1 rounded-lg border border-gray-200 bg-white px-2 py-1.5 focus-within:border-blue-400">
                      <input
                        type="number"
                        value={simParams[f.key]}
                        onChange={e => setSimParams(prev => ({ ...prev, [f.key]: e.target.value }))}
                        className="w-full min-w-0 text-xs font-bold font-mono text-gray-800 outline-none bg-transparent"
                      />
                      <span className="text-[10px] text-gray-400 shrink-0">{f.unit}</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="mt-1.5 text-[10px] text-gray-400">
                {defaultParams.at === '默认口径'
                  ? SIM_CONFIG_TEXT.fallbackNote
                  : SIM_CONFIG_TEXT.defaultNote(simMonth, defaultParams.at)}
              </div>
            </div>

            {/* 光伏数据模式：月度真实 / 月度理论 */}
            <div className="lg:col-span-3 lg:border-l lg:border-gray-100 lg:pl-4">
              <span className="text-[11px] font-bold text-gray-600">{SIM_CONFIG_TEXT.pvTitle}</span>
              <div className="mt-2 space-y-1.5">
                {SIM_CONFIG_TEXT.pvModes.map(m => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setPvMode(m.key)}
                    className={`w-full flex items-center space-x-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      pvMode === m.key
                        ? 'border-blue-400 bg-blue-50 text-blue-700'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      pvMode === m.key ? 'border-blue-500' : 'border-gray-300'
                    }`}>
                      {pvMode === m.key && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                    </span>
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
              <div className="mt-1.5 text-[10px] text-gray-400">{SIM_CONFIG_TEXT.pvDefaultNote}</div>
            </div>

            {/* 传输给大数据的当月初始 SOC：固定取当月第一笔 SOC 采样 */}
            <div className="lg:col-span-3 lg:border-l lg:border-gray-100 lg:pl-4">
              <span className="text-[11px] font-bold text-gray-600">{SIM_CONFIG_TEXT.socTitle}</span>
              <div className="mt-1.5 flex items-baseline space-x-1">
                <span className="text-lg font-black font-mono text-gray-800">
                  {firstSoc ? nf(firstSoc.soc, 1) : '—'}
                </span>
                {firstSoc && <span className="text-[10px] text-gray-400">%</span>}
              </div>
              <div className="mt-1 text-[10px] text-gray-400">
                {firstSoc ? SIM_CONFIG_TEXT.socSource(firstSoc.at) : SIM_CONFIG_TEXT.socEmpty}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 四、仿真结果：未运行时给入口，运行后展示效果 */}
      {!simulated ? (
        <div className="bg-white rounded-xl border border-dashed border-gray-300 px-6 py-11 flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center mb-3">
            <Sparkles size={22} className="text-blue-500" />
          </div>
          <div className="text-sm font-bold text-gray-800 mb-4">{COPY.emptyTitle}</div>
          <button
            type="button"
            onClick={runSim}
            disabled={running}
            className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg font-bold text-xs transition border ${
              running
                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-sm'
            }`}
          >
            {running ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            <span>{running ? COPY.running : COPY.emptyAction}</span>
          </button>
        </div>
      ) : (
        <>
          {/* 仿真效果 */}
          <div>
            <div className="flex items-center space-x-2 mb-2">
              <span className="w-1 h-3.5 bg-blue-500 rounded-full" />
              <h3 className="text-xs font-bold text-gray-700">{COPY.simTitle}</h3>
              <span className="ml-auto px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                {SIM_META.version}
              </span>
              <button
                type="button"
                onClick={() => setPushOpen(true)}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition border bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-sm"
              >
                <Send size={13} />
                <span>{PUSH_COPY.action}</span>
              </button>
            </div>
            {/* 光伏数据校对：输入对不上，后面 8 张卡和三个子视图都白看，所以放在卡片之前 */}
            {pvCheck.fail ? (
              <div className="mb-3 flex items-start gap-3 px-4 py-3 rounded-xl border border-amber-300 bg-amber-50">
                <AlertTriangle size={16} className="text-amber-600 mt-px shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-amber-900">{PV_CHECK.failTitle}</div>
                  <div className="text-[11px] text-amber-700 mt-0.5">
                    {PV_CHECK.diffLabel} {sf(pvCheck.total.diff, 0, '')} {PV_CHECK.unit}
                    <span className="mx-1 text-amber-400">·</span>
                    {PV_CHECK.rateLabel} {sf(pvCheck.total.rate, 2)}
                    <span className="mx-1 text-amber-400">·</span>
                    已超过 {PV_CHECK.threshold}% 阈值
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPvOpen(true)}
                  className="shrink-0 flex items-center space-x-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white transition"
                >
                  <span>{PV_CHECK.action}</span>
                  <ArrowUpRight size={12} />
                </button>
              </div>
            ) : (
              <div className="mb-3 flex items-center gap-2 px-1">
                <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                <span className="text-[11px] font-bold text-gray-700">{PV_CHECK.passLabel}</span>
                <span className="text-[11px] text-gray-400 font-mono">
                  {PV_CHECK.diffLabel} {sf(pvCheck.total.diff, 0, '')} {PV_CHECK.unit}
                  <span className="mx-1 text-gray-300">·</span>
                  {PV_CHECK.rateLabel} {sf(pvCheck.total.rate, 2)}
                </span>
                <button
                  type="button"
                  onClick={() => setPvOpen(true)}
                  className="ml-auto text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline transition"
                >
                  {PV_CHECK.action}
                </button>
              </div>
            )}
            {/* 8 张卡：4 列两行。7 列会让每张过窄，指标名与数值挤在一起 */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {KPI_CARDS.map(c => {
                const dec = kpiDecimals(c);
                const tone = c.dir === 'up' ? 'up' : 'down';
                return (
                  <div key={c.name} className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    {/* 两行版式：指标名 + 涨跌标记同行，仿真值 + 实际值同行 */}
                    <div className="flex items-center justify-between">
                      <div className="text-[11px] text-gray-500 font-semibold">{c.name}</div>
                      <div className="flex items-center space-x-0.5">
                        {c.dir === 'up' ? <ArrowUpRight size={11} className="text-red-500" /> : <ArrowDownRight size={11} className="text-emerald-500" />}
                        <span className={`text-[11px] font-bold font-mono ${TONE_TEXT[tone]}`}>{c.dev}</span>
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between mt-1.5">
                      <div className={`text-lg font-black font-mono ${TONE_TEXT[tone]}`}>
                        {nf(c.sim, dec)}
                        <span className="text-[10px] font-normal text-gray-400 ml-1">{c.unit}</span>
                      </div>
                      <div className="text-[10px] text-gray-400 font-mono whitespace-nowrap">
                        实际 {nf(c.real, dec)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 子视图导航 */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-1.5 flex items-center space-x-1 overflow-x-auto">
            {SIM_VIEWS.map((v, i) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                title={v.hint}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                  view === v.id ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <span className={`w-4 h-4 rounded text-[9px] flex items-center justify-center font-black ${
                  view === v.id ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-500'
                }`}>{i + 1}</span>
                <span>{v.label}</span>
              </button>
            ))}
          </div>

          {view === 'money' && <MoneyView />}
          {view === 'monthly' && <MonthlyView />}
          {view === 'day' && <DayView />}
        </>
      )}

      {/* 推送仿真报告：选择模块 → 预览用户端效果 → 下发
          按需挂载，每次打开都回到默认全选，不带上次的勾选残留 */}
      {pushOpen && (
        <PushReportModal
          isOpen
          onClose={() => setPushOpen(false)}
          onPushed={handlePushed}
        />
      )}

      {/* 光伏数据校对：每日对比 */}
      <PvCheckModal
        open={pvOpen}
        onClose={() => setPvOpen(false)}
        rows={pvCheck.rows}
        total={pvCheck.total}
        threshold={PV_CHECK.threshold}
        nf={nf}
        sf={sf}
      />

      {/* 推送结果提示 */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] flex items-center space-x-2.5 px-4 py-3 rounded-xl bg-gray-900 text-white shadow-2xl">
          <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-bold">{toast}</span>
        </div>
      )}
    </div>
  );
}

export default OperationDataPanel;
