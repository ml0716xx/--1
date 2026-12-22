/* ==========================================================================
   运营数据 · 策略仿真配置的示意数据
   --------------------------------------------------------------------------
   与 operationSimData.ts 的分工：
     · operationSimData.ts 由 scripts/export_sim_data.py 从仿真结果与真实报表生成；
     · 本文件是仿真「配置项」的示意数据，不对应报表导出，单独维护。
   真实环境里这两类数据都来自后端：
     · 公共参数由「策略配置 · 公共配置」按月落库，同月可能有多条修改记录，
       仿真默认取该月最早的一条；
     · 传输给大数据的当月初始 SOC 取当月第一笔 SOC 采样，不用上月月末值。
   数值与公共配置的默认口径对齐：超限 470 kW、逆流 10 kW、
   SOC 上限 98% / 下限 5.1%。
   ========================================================================== */

export interface CommonParamRecord {
  /** 账期月份，格式 YYYY-MM */
  month: string;
  /** 该条公共参数的保存时间，YYYY-MM-DD HH:mm */
  at: string;
  /** 超限阈值（kW）；超容阈值与超限阈值业务上二选一，原型按超限阈值举例 */
  overLimit: number;
  /** 逆流阈值（kW） */
  reverseFlow: number;
  /** SOC 上限（%） */
  socUpper: number;
  /** SOC 下限（%） */
  socLower: number;
}

/** 示意历史：每个月保留两条，取数时按 at 取当月最早一条 */
export const COMMON_PARAM_HISTORY: CommonParamRecord[] = [
  { month: '2026-07', at: '2026-07-01 08:30', overLimit: 470, reverseFlow: 10, socUpper: 98, socLower: 5.1 },
  { month: '2026-07', at: '2026-07-16 14:20', overLimit: 485, reverseFlow: 10, socUpper: 98, socLower: 5.1 },
  { month: '2026-08', at: '2026-08-01 09:05', overLimit: 470, reverseFlow: 10, socUpper: 98, socLower: 5.1 },
  { month: '2026-08', at: '2026-08-18 10:40', overLimit: 480, reverseFlow: 12, socUpper: 96, socLower: 6 },
  { month: '2026-09', at: '2026-09-01 08:10', overLimit: 470, reverseFlow: 10, socUpper: 98, socLower: 5.1 },
];

/** 取当月最早一条公共参数；没有记录时回退到默认口径（at 标记为「默认口径」） */
export function getEarliestCommonParams(month: string): CommonParamRecord {
  const rows = COMMON_PARAM_HISTORY.filter(r => r.month === month)
    .sort((a, b) => a.at.localeCompare(b.at));
  return rows[0] ?? {
    month,
    at: '默认口径',
    overLimit: 470,
    reverseFlow: 10,
    socUpper: 98,
    socLower: 5.1,
  };
}

/**
 * 当月第一笔 SOC 采样：推送给大数据作为当月初始 SOC。
 *
 * 2026-12-22 起「仿真配置」界面不再展示这一栏，当前没有界面消费者；
 * 保留是因为「传大数据取当月第一笔」仍是下发口径（原型里用于说明数据来源），不是孤儿代码。
 */
export interface MonthFirstSoc {
  month: string;
  at: string;
  soc: number;
}

export const MONTH_FIRST_SOC: MonthFirstSoc[] = [
  { month: '2026-07', at: '2026-07-01 00:00', soc: 15.0 },
  { month: '2026-08', at: '2026-08-01 00:00', soc: 18.4 },
  { month: '2026-09', at: '2026-09-01 00:00', soc: 12.6 },
];

/** 取当月第一笔 SOC；没有记录时返回 null（调用方按「当月暂无采样」处理） */
export function getMonthFirstSoc(month: string): MonthFirstSoc | null {
  return MONTH_FIRST_SOC.find(r => r.month === month) ?? null;
}
