/**
 * 浏览器内置的 Python 兼容执行引擎。
 *
 * 静态部署（如 gh-pages）没有 Node 后端，/api/python/run 不可用。
 * 这里按模块 8 生成的 Python 脚本的同一套算法在浏览器内重算，
 * 并从用户编辑后的代码中解析常量与跨仓候选数据，保证：
 * - 滑块参数（BASE_DEMAND / PULSE_GAMMA / QR_LEAD_DAYS / MOQ）即时生效；
 * - 用户在编辑器内改动候选调拨行也能被识别；
 * - 部署后无需任何后端即可在项目内给出图表、数据表与控制台输出。
 */

export interface PythonChartPoint {
  day: number;
  demand: number;
  qr_inv: number;
  mrp_inv: number;
  qr_stockout: number;
  mrp_stockout: number;
}

export interface PythonTransferRow {
  route: string;
  sku: string;
  qty: number;
  freight_cny: number;
  net_gain_cny: number;
}

export interface PythonChartPayload {
  summary: {
    v_ema_sample: number;
    qr_service_level: number;
    mrp_service_level: number;
    recovered_cny: number;
  };
  trajectory: PythonChartPoint[];
  transfers: PythonTransferRow[];
}

export interface PythonRunResult {
  exitCode: number;
  durationMs: number;
  stdout: string;
  stderr: string;
  chartData: PythonChartPayload | null;
}

interface TransferCandidate {
  route: string;
  sku: string;
  qty: number;
  price: number;
  cost: number;
  freight: number;
}

const DEFAULT_CANDIDATES: TransferCandidate[] = [
  { route: 'WH-N -> WH-E', sku: 'SC-26W-8812', qty: 180, price: 469, cost: 148, freight: 8.5 },
  { route: 'WH-S -> WH-E', sku: 'SC-26F-5503', qty: 220, price: 389, cost: 132, freight: 11.0 },
  { route: 'WH-N -> WH-S', sku: 'SC-26W-4105', qty: 140, price: 239, cost: 74, freight: 7.4 },
  { route: 'WH-S -> WH-W', sku: 'SC-26C-3308', qty: 300, price: 89, cost: 31, freight: 6.2 },
];

const SAMPLE_BUCKETS = [28, 32, 35, 41, 46, 52, 58, 63, 71, 68, 74, 79];

/** 与 Python 内置 round 一致的「四舍六入五取偶」，避免与后端结果出现 1 件误差 */
function pyRound(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const floor = Math.floor(abs);
  const diff = abs - floor;
  let rounded: number;
  if (diff > 0.5) rounded = floor + 1;
  else if (diff < 0.5) rounded = floor;
  else rounded = floor % 2 === 0 ? floor : floor + 1;
  return sign * rounded;
}

function pyRoundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return pyRound(value * factor) / factor;
}

function parseNumberConst(source: string, name: string, fallback: number): number {
  const match = source.match(new RegExp(`^\\s*${name}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`, 'm'));
  if (!match) return fallback;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseCandidates(source: string): TransferCandidate[] {
  const match = source.match(/candidates\s*=\s*(\[[\s\S]*?\n\s*\])/);
  if (!match) return DEFAULT_CANDIDATES;
  try {
    const parsed = JSON.parse(match[1]) as TransferCandidate[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CANDIDATES;
    return parsed.filter(
      (c) => c && typeof c.route === 'string' && Number.isFinite(Number(c.qty))
    );
  } catch {
    return DEFAULT_CANDIDATES;
  }
}

function emaDailyVelocity(buckets: number[], alpha = 0.35): number {
  if (buckets.length === 0) return 0;
  let ema = buckets[0];
  for (let i = 1; i < buckets.length; i++) {
    ema = alpha * buckets[i] + (1 - alpha) * ema;
  }
  return Math.max(1, pyRound(ema * 12));
}

function transferNetMargin(price: number, cost: number, freight: number, markdownRate = 0.32): number {
  return pyRoundTo(price - cost - freight + price * markdownRate, 2);
}

const comma = (n: number) => Math.round(n).toLocaleString('en-US');
const padR = (s: string, w: number) => s.padEnd(w, ' ');
const padL = (s: string, w: number) => s.padStart(w, ' ');

export function runQrEngineLocally(source: string, days = 21): PythonRunResult {
  const startedAt = Date.now();

  if (!source.includes('BASE_DEMAND') || !source.includes('MOQ')) {
    return {
      exitCode: 1,
      durationMs: Date.now() - startedAt,
      stdout: '',
      stderr:
        '当前为静态部署环境（无后端 Python 解释器），内置引擎仅支持本模块的仿真脚本：请保留 BASE_DEMAND / MOQ 等参数常量后重试，或点击「下载 .py」在本地 Python 环境运行任意代码。',
      chartData: null,
    };
  }

  const baseDemand = parseNumberConst(source, 'BASE_DEMAND', 650);
  const pulseGamma = parseNumberConst(source, 'PULSE_GAMMA', 1.55);
  const qrLeadDays = parseNumberConst(source, 'QR_LEAD_DAYS', 3);
  const mrpLeadDays = parseNumberConst(source, 'MRP_LEAD_DAYS', 14);
  const safetyDays = parseNumberConst(source, 'SAFETY_DAYS', 1.8);
  const moq = Math.max(1, parseNumberConst(source, 'MOQ', 150));
  const unitPrice = parseNumberConst(source, 'UNIT_PRICE', 349);

  let qrStock = pyRound(baseDemand * 4.5);
  let mrpStock = qrStock;
  const qrPipe: { arrivalDay: number; qty: number }[] = [];
  const mrpPipe: { arrivalDay: number; qty: number }[] = [];

  let qrOutTotal = 0;
  let mrpOutTotal = 0;
  let demandTotal = 0;
  const trajectory: PythonChartPoint[] = [];

  for (let d = 1; d <= days; d++) {
    for (const order of qrPipe) if (order.arrivalDay === d) qrStock += order.qty;
    for (const order of mrpPipe) if (order.arrivalDay === d) mrpStock += order.qty;

    let wave: number;
    if (d >= 6 && d <= 11) wave = pulseGamma;
    else if (d >= 12 && d <= 15) wave = 1 + (pulseGamma - 1) * 0.35;
    else wave = 0.92 + ((d % 4) - 1.5) * 0.06;

    const demand = Math.max(10, pyRound(baseDemand * wave));
    demandTotal += demand;

    const qrSold = Math.min(qrStock, demand);
    const qrOut = demand - qrSold;
    qrStock -= qrSold;
    qrOutTotal += qrOut;

    const mrpSold = Math.min(mrpStock, demand);
    const mrpOut = demand - mrpSold;
    mrpStock -= mrpSold;
    mrpOutTotal += mrpOut;

    const qrTransit = qrPipe
      .filter((o) => o.arrivalDay > d)
      .reduce((acc, o) => acc + o.qty, 0);
    const qrBuffer = pyRound(demand * (qrLeadDays + safetyDays) * 1.05);
    const gap = Math.max(0, qrBuffer - (qrStock + qrTransit));
    if (gap > 0) {
      const qty = Math.ceil(gap / moq) * moq;
      qrPipe.push({ arrivalDay: d + Math.max(1, pyRound(qrLeadDays)), qty });
    }

    const mrpTransit = mrpPipe
      .filter((o) => o.arrivalDay > d)
      .reduce((acc, o) => acc + o.qty, 0);
    if (d % 7 === 1) {
      const mrpBuffer = pyRound(baseDemand * (mrpLeadDays + 5));
      const mrpGap = mrpBuffer - (mrpStock + mrpTransit);
      if (mrpGap > 0) {
        const mrpMoq = Math.max(moq * 4, 400);
        mrpPipe.push({
          arrivalDay: d + Math.max(4, pyRound(mrpLeadDays)),
          qty: Math.ceil(mrpGap / mrpMoq) * mrpMoq,
        });
      }
    }

    trajectory.push({
      day: d,
      demand,
      qr_inv: qrStock,
      mrp_inv: mrpStock,
      qr_stockout: qrOut,
      mrp_stockout: mrpOut,
    });
  }

  const qrServiceLevel = pyRoundTo(((demandTotal - qrOutTotal) / demandTotal) * 100, 1);
  const mrpServiceLevel = pyRoundTo(((demandTotal - mrpOutTotal) / demandTotal) * 100, 1);
  const recovered = pyRound(Math.max(0, mrpOutTotal - qrOutTotal) * unitPrice);

  const transfers: PythonTransferRow[] = parseCandidates(source).map((c) => {
    const price = Number(c.price);
    const cost = Number(c.cost);
    const freight = Number(c.freight);
    const qty = Number(c.qty);
    return {
      route: c.route,
      sku: c.sku,
      qty,
      freight_cny: pyRound(qty * freight),
      net_gain_cny: pyRound(qty * transferNetMargin(price, cost, freight)),
    };
  });

  const vEmaSample = emaDailyVelocity(SAMPLE_BUCKETS);

  const stdoutLines: string[] = [
    `[SwiftChain QR Engine] Sample EMA Velocity: ${vEmaSample} units/day`,
    `QR Service Level: ${qrServiceLevel.toFixed(1)}% | MRP Service Level: ${mrpServiceLevel.toFixed(
      1
    )}% | Recovered Sales: CNY ${comma(recovered)}`,
    '-'.repeat(68),
    `${padR('Route', 14)} ${padR('SKU', 14)} ${padL('Qty', 6)} ${padL('Freight(CNY)', 14)} ${padL(
      'NetGain(CNY)',
      14
    )}`,
    ...transfers.map(
      (t) =>
        `${padR(t.route, 14)} ${padR(t.sku, 14)} ${padL(String(t.qty), 6)} ${padL(
          comma(t.freight_cny),
          14
        )} ${padL(comma(t.net_gain_cny), 14)}`
    ),
  ];

  return {
    exitCode: 0,
    durationMs: Date.now() - startedAt,
    stdout: stdoutLines.join('\n'),
    stderr: '',
    chartData: {
      summary: {
        v_ema_sample: vEmaSample,
        qr_service_level: qrServiceLevel,
        mrp_service_level: mrpServiceLevel,
        recovered_cny: recovered,
      },
      trajectory,
      transfers,
    },
  };
}
