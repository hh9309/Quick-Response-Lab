import React, { useMemo, useState } from 'react';
import { runShortCycleSimulation } from '../utils/qrMath';
import {
  runQrEngineLocally,
  type PythonChartPayload,
  type PythonRunResult,
} from '../utils/qrPythonEngine';
import { Copy, Check, Download, Play, RotateCcw, Terminal, BarChart2, Table2, Cpu } from 'lucide-react';

type RunResult = PythonRunResult;

function buildPythonSource(params: {
  baseDemand: number;
  pulseFactor: number;
  qrLeadDays: number;
  moq: number;
}): string {
  return `import math
import json
from dataclasses import dataclass
from typing import List

# --- Configurable Input Vector ---
BASE_DEMAND = ${params.baseDemand}
PULSE_GAMMA = ${params.pulseFactor.toFixed(2)}
QR_LEAD_DAYS = ${params.qrLeadDays.toFixed(1)}
MRP_LEAD_DAYS = 14.0
SAFETY_DAYS = 1.8
MOQ = ${params.moq}
UNIT_PRICE = 349.0

@dataclass
class SkuTelemetry:
    sku_code: str
    hourly_buckets: List[int]
    on_hand: int
    in_transit: int
    wip: int

def ema_daily_velocity(hourly_buckets: List[int], alpha: float = 0.35) -> int:
    """Short-cycle POS velocity via Exponential Moving Average (12 x 2h buckets)."""
    if not hourly_buckets:
        return 0
    ema = float(hourly_buckets[0])
    for val in hourly_buckets[1:]:
        ema = alpha * val + (1.0 - alpha) * ema
    return max(1, round(ema * 12))

def transfer_net_margin(unit_price: float, unit_cost: float, freight: float, markdown_rate: float = 0.32) -> float:
    """Net margin gain per unit from cross-warehouse lightning transfer."""
    return round((unit_price - unit_cost) - freight + unit_price * markdown_rate, 2)

def simulate_qr_vs_mrp(days: int = 21):
    qr_stock = round(BASE_DEMAND * 4.5)
    mrp_stock = qr_stock
    qr_pipe, mrp_pipe = [], []
    qr_out_tot, mrp_out_tot, dem_tot = 0, 0, 0
    rows = []

    for d in range(1, days + 1):
        qr_stock += sum(q for arr, q in qr_pipe if arr == d)
        mrp_stock += sum(q for arr, q in mrp_pipe if arr == d)

        if 6 <= d <= 11:
            wave = PULSE_GAMMA
        elif 12 <= d <= 15:
            wave = 1.0 + (PULSE_GAMMA - 1.0) * 0.35
        else:
            wave = 0.92 + ((d % 4) - 1.5) * 0.06

        demand = max(10, round(BASE_DEMAND * wave))
        dem_tot += demand

        qr_sold = min(qr_stock, demand)
        qr_out = demand - qr_sold
        qr_stock -= qr_sold
        qr_out_tot += qr_out

        mrp_sold = min(mrp_stock, demand)
        mrp_out = demand - mrp_sold
        mrp_stock -= mrp_sold
        mrp_out_tot += mrp_out

        qr_transit = sum(q for arr, q in qr_pipe if arr > d)
        qr_buf = round(demand * (QR_LEAD_DAYS + SAFETY_DAYS) * 1.05)
        gap = max(0, qr_buf - (qr_stock + qr_transit))
        if gap > 0:
            q_order = math.ceil(gap / MOQ) * MOQ
            qr_pipe.append((d + max(1, round(QR_LEAD_DAYS)), q_order))

        mrp_transit = sum(q for arr, q in mrp_pipe if arr > d)
        if d % 7 == 1:
            mrp_buf = round(BASE_DEMAND * (MRP_LEAD_DAYS + 5.0))
            m_gap = mrp_buf - (mrp_stock + mrp_transit)
            if m_gap > 0:
                m_moq = max(MOQ * 4, 400)
                mrp_pipe.append((d + max(4, round(MRP_LEAD_DAYS)), math.ceil(m_gap / m_moq) * m_moq))

        rows.append({
            "day": d,
            "demand": demand,
            "qr_inv": qr_stock,
            "mrp_inv": mrp_stock,
            "qr_stockout": qr_out,
            "mrp_stockout": mrp_out,
        })

    qr_sl = round((dem_tot - qr_out_tot) / dem_tot * 100, 1)
    mrp_sl = round((dem_tot - mrp_out_tot) / dem_tot * 100, 1)
    recovered = round(max(0, mrp_out_tot - qr_out_tot) * UNIT_PRICE)
    return rows, qr_sl, mrp_sl, recovered

def evaluate_transfers():
    candidates = [
        {"route": "WH-N -> WH-E", "sku": "SC-26W-8812", "qty": 180, "price": 469, "cost": 148, "freight": 8.5},
        {"route": "WH-S -> WH-E", "sku": "SC-26F-5503", "qty": 220, "price": 389, "cost": 132, "freight": 11.0},
        {"route": "WH-N -> WH-S", "sku": "SC-26W-4105", "qty": 140, "price": 239, "cost": 74, "freight": 7.4},
        {"route": "WH-S -> WH-W", "sku": "SC-26C-3308", "qty": 300, "price": 89, "cost": 31, "freight": 6.2},
    ]
    out = []
    for c in candidates:
        net_u = transfer_net_margin(c["price"], c["cost"], c["freight"])
        out.append({
            "route": c["route"],
            "sku": c["sku"],
            "qty": c["qty"],
            "freight_cny": round(c["qty"] * c["freight"]),
            "net_gain_cny": round(c["qty"] * net_u),
        })
    return out

def render_charts(rows, transfers):
    # All chart titles, legends, and axis labels are strictly in English
    try:
        import matplotlib.pyplot as plt
        days = [r["day"] for r in rows]
        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.5))

        ax1.plot(days, [r["qr_inv"] for r in rows], color="#0F766E", linewidth=2.2, label="QR Inventory")
        ax1.plot(days, [r["mrp_inv"] for r in rows], color="#64748B", linestyle="--", label="Traditional MRP")
        ax1.plot(days, [r["demand"] for r in rows], color="#D97706", alpha=0.85, label="Demand Pulse")
        ax1.set_title("21-Day Inventory Trajectory: SwiftChain QR vs Traditional MRP")
        ax1.set_xlabel("Simulation Day")
        ax1.set_ylabel("Units")
        ax1.legend()
        ax1.grid(alpha=0.25)

        routes = [t["route"] for t in transfers]
        x = range(len(routes))
        ax2.bar([i - 0.18 for i in x], [t["net_gain_cny"] for t in transfers], width=0.35, color="#0F766E", label="Net Margin Gain")
        ax2.bar([i + 0.18 for i in x], [t["freight_cny"] for t in transfers], width=0.35, color="#D97706", label="Linehaul Freight")
        ax2.set_xticks(list(x))
        ax2.set_xticklabels(routes)
        ax2.set_title("Cross-Warehouse Transfer Margin vs Linehaul Freight")
        ax2.set_xlabel("Transfer Route")
        ax2.set_ylabel("Amount (CNY)")
        ax2.legend()
        ax2.grid(axis="y", alpha=0.25)

        plt.tight_layout()
        plt.show()
    except ImportError:
        pass

if __name__ == "__main__":
    sample = SkuTelemetry("SC-26W-8812", [28, 32, 35, 41, 46, 52, 58, 63, 71, 68, 74, 79], 620, 180, 400)
    v_ema = ema_daily_velocity(sample.hourly_buckets)
    rows, qr_sl, mrp_sl, recovered = simulate_qr_vs_mrp(21)
    transfers = evaluate_transfers()

    print(f"[SwiftChain QR Engine] Sample EMA Velocity: {v_ema} units/day")
    print(f"QR Service Level: {qr_sl}% | MRP Service Level: {mrp_sl}% | Recovered Sales: CNY {recovered:,}")
    print("-" * 68)
    print(f"{'Route':<14} {'SKU':<14} {'Qty':>6} {'Freight(CNY)':>14} {'NetGain(CNY)':>14}")
    for t in transfers:
        print(f"{t['route']:<14} {t['sku']:<14} {t['qty']:>6} {t['freight_cny']:>14,} {t['net_gain_cny']:>14,}")

    payload = {
        "summary": {
            "v_ema_sample": v_ema,
            "qr_service_level": qr_sl,
            "mrp_service_level": mrp_sl,
            "recovered_cny": recovered,
        },
        "trajectory": rows,
        "transfers": transfers,
    }
    print("__CHART_JSON__=" + json.dumps(payload))
    render_charts(rows, transfers)
`;
}

export const ModulePythonEngine: React.FC = () => {
  const [baseDemand, setBaseDemand] = useState(650);
  const [pulseFactor, setPulseFactor] = useState(1.55);
  const [qrLeadDays, setQrLeadDays] = useState(3.0);
  const [moq, setMoq] = useState(150);
  const [copied, setCopied] = useState(false);

  const generatedCode = useMemo(
    () => buildPythonSource({ baseDemand, pulseFactor, qrLeadDays, moq }),
    [baseDemand, pulseFactor, qrLeadDays, moq]
  );

  const [codeDraft, setCodeDraft] = useState<string>(() =>
    buildPythonSource({ baseDemand: 650, pulseFactor: 1.55, qrLeadDays: 3.0, moq: 150 })
  );
  const [isCustomCode, setIsCustomCode] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [engineMode, setEngineMode] = useState<'server' | 'local'>('server');
  const [outputTab, setOutputTab] = useState<'charts' | 'table' | 'console'>('charts');

  const activeCode = isCustomCode ? codeDraft : generatedCode;

  const sweepResults = useMemo(() => {
    const scenarios = [
      { label: '当前设定', qrLead: qrLeadDays, pulse: pulseFactor, batchMoq: moq },
      { label: '极速 48h 产线', qrLead: 2.0, pulse: pulseFactor, batchMoq: 100 },
      { label: '高脉冲大促 1.85×', qrLead: qrLeadDays, pulse: 1.85, batchMoq: moq },
      { label: '宽松 MOQ 300 件', qrLead: qrLeadDays, pulse: pulseFactor, batchMoq: 300 },
    ];
    return scenarios.map((sc) => ({
      ...sc,
      result: runShortCycleSimulation({
        days: 21,
        baseDemand,
        pulseFactor: sc.pulse,
        qrLeadDays: sc.qrLead,
        mrpLeadDays: 14,
        safetyDays: 1.8,
        moq: sc.batchMoq,
        unitPrice: 349,
      }),
    }));
  }, [baseDemand, pulseFactor, qrLeadDays, moq]);

  const activeSim = sweepResults[0].result;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = activeCode;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPy = () => {
    const blob = new Blob([activeCode], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'swiftchain_qr_engine.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetCode = () => {
    setCodeDraft(generatedCode);
    setIsCustomCode(false);
  };

  const applyResult = (result: RunResult, mode: 'server' | 'local') => {
    setEngineMode(mode);
    setRunResult(result);
    if (result.exitCode !== 0) {
      setOutputTab('console');
    } else {
      setOutputTab(result.chartData ? 'charts' : 'console');
    }
  };

  /** 静态部署无后端时，用浏览器内置 Python 兼容引擎在项目内直接算出结果 */
  const runWithLocalEngine = (): boolean => {
    const local = runQrEngineLocally(activeCode);
    applyResult(local, 'local');
    return local.exitCode === 0;
  };

  const handleRunCode = async () => {
    setRunning(true);
    try {
      const res = await fetch('/api/python/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: activeCode }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        runWithLocalEngine();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        if (runWithLocalEngine()) return;
        applyResult(
          {
            exitCode: 1,
            durationMs: 0,
            stdout: '',
            stderr: data.error || '代码运行失败',
            chartData: null,
          },
          'server'
        );
        return;
      }

      const rawStdout: string = data.stdout ?? '';
      let chartData: PythonChartPayload | null = null;
      const cleanedLines: string[] = [];

      for (const line of rawStdout.split('\n')) {
        if (line.startsWith('__CHART_JSON__=')) {
          try {
            chartData = JSON.parse(line.slice('__CHART_JSON__='.length)) as PythonChartPayload;
          } catch {
            // ignore malformed json marker
          }
        } else {
          cleanedLines.push(line);
        }
      }

      const exitCode = data.exitCode ?? 0;
      const stderr: string = data.stderr ?? '';
      // 后端存在但缺少 Python 解释器时，同样回退到内置引擎
      if (exitCode !== 0 && /not found|ENOENT|spawn .* ENOENT|无法找到|不是内部或外部命令/i.test(stderr)) {
        if (runWithLocalEngine()) return;
      }

      applyResult(
        {
          exitCode,
          durationMs: data.durationMs ?? 0,
          stdout: cleanedLines.join('\n').trim(),
          stderr,
          chartData,
        },
        'server'
      );
    } catch {
      runWithLocalEngine();
    } finally {
      setRunning(false);
    }
  };

  // Chart SVG Helpers for Python Output Window (English labels)
  const traj = runResult?.chartData?.trajectory ?? [];
  const maxTrajVal = Math.max(
    100,
    ...traj.map((p) => Math.max(p.qr_inv, p.mrp_inv, p.demand))
  );
  const transferList = runResult?.chartData?.transfers ?? [];
  const maxTransferVal = Math.max(
    1000,
    ...transferList.map((t) => Math.max(t.net_gain_cny, t.freight_cny))
  );

  const buildPolyline = (vals: number[], w: number, h: number, padX: number, padY: number) =>
    vals
      .map((v, i) => {
        const x = padX + (i / Math.max(1, vals.length - 1)) * (w - padX * 2);
        const y = padY + (h - padY * 2) * (1 - v / maxTrajVal);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            08. Python 短周期感知与快反仿真引擎
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            实时流速测算、跨仓运费-毛利优化与批量参数校验台
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            调整参数实时运行 4 组敏感性校验，支持直接在项目内运行 Python 代码并输出英文图例与数据表；静态部署环境自动切换浏览器内置引擎，同样可直接出图。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRunCode}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? '正在运行...' : '运行代码'}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制代码'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            下载 .py
          </button>
        </div>
      </div>

      {/* Parameter Sweep Controls + Batch Verification Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Play className="w-4 h-4 text-teal-800" />
            <span>仿真参数输入向量</span>
          </div>

          <label className="block text-xs">
            <div className="flex justify-between mb-1">
              <span className="text-slate-600">日均基准流速 (BASE_DEMAND)</span>
              <span className="font-mono tabular-nums font-medium">{baseDemand}</span>
            </div>
            <input
              type="range"
              min={200}
              max={1200}
              step={50}
              value={baseDemand}
              onChange={(e) => setBaseDemand(Number(e.target.value))}
              className="w-full accent-teal-800"
            />
          </label>

          <label className="block text-xs">
            <div className="flex justify-between mb-1">
              <span className="text-slate-600">脉冲系数 (PULSE_GAMMA)</span>
              <span className="font-mono tabular-nums font-medium">{pulseFactor.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={2.0}
              step={0.05}
              value={pulseFactor}
              onChange={(e) => setPulseFactor(Number(e.target.value))}
              className="w-full accent-teal-800"
            />
          </label>

          <label className="block text-xs">
            <div className="flex justify-between mb-1">
              <span className="text-slate-600">QR 交期 (QR_LEAD_DAYS)</span>
              <span className="font-mono tabular-nums font-medium">{qrLeadDays.toFixed(1)} 天</span>
            </div>
            <input
              type="range"
              min={1.5}
              max={6.0}
              step={0.5}
              value={qrLeadDays}
              onChange={(e) => setQrLeadDays(Number(e.target.value))}
              className="w-full accent-teal-800"
            />
          </label>

          <label className="block text-xs">
            <div className="flex justify-between mb-1">
              <span className="text-slate-600">最小起订量 (MOQ)</span>
              <span className="font-mono tabular-nums font-medium">{moq} 件</span>
            </div>
            <input
              type="range"
              min={50}
              max={400}
              step={50}
              value={moq}
              onChange={(e) => setMoq(Number(e.target.value))}
              className="w-full accent-teal-800"
            />
          </label>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 flex justify-between">
            <span>当前组现货满足率</span>
            <span className="font-mono tabular-nums font-semibold text-teal-800">
              {activeSim.qrServiceLevel}%
            </span>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              多组参数批量校验矩阵（21 天模拟输出对比）
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-4">仿真参数组合</th>
                  <th className="py-2.5 px-3 text-right">交期 / MOQ</th>
                  <th className="py-2.5 px-3 text-right">QR 满足率</th>
                  <th className="py-2.5 px-3 text-right">MRP 对比</th>
                  <th className="py-2.5 px-3 text-right">QR 周转天数</th>
                  <th className="py-2.5 px-4 text-right">净挽回销售 + 减损</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sweepResults.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-medium text-slate-900">{row.label}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.qrLead}d / {row.batchMoq}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                      {row.result.qrServiceLevel}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">
                      {row.result.mrpServiceLevel}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {row.result.qrTurnoverDays} 天
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      ¥{(row.result.recoveredSalesYuan + row.result.markdownSavedYuan).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Python Code Editor + Execution Output Window */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left: Editable Standalone Python Script */}
        <div className="xl:col-span-6 bg-slate-900 text-slate-100 rounded-xl overflow-hidden border border-slate-800 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span className="font-mono">swiftchain_qr_engine.py</span>
            <div className="flex items-center gap-2">
              {isCustomCode && (
                <button
                  type="button"
                  onClick={handleResetCode}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-300 hover:text-white border border-slate-700 rounded-md"
                >
                  <RotateCcw className="w-3 h-3" />
                  同步滑块参数
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-slate-200 hover:text-white bg-slate-800 border border-slate-700 rounded-md"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                {copied ? '已复制' : '复制代码'}
              </button>
              <button
                type="button"
                onClick={handleRunCode}
                disabled={running}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-teal-700 hover:bg-teal-600 rounded-md disabled:opacity-60"
              >
                <Play className="w-3 h-3" />
                {running ? '运行中...' : '运行代码'}
              </button>
            </div>
          </div>

          <textarea
            value={activeCode}
            onChange={(e) => {
              setIsCustomCode(true);
              setCodeDraft(e.target.value);
            }}
            spellCheck={false}
            aria-label="Python 仿真代码编辑器"
            className="w-full flex-1 min-h-[380px] p-4 bg-slate-900 text-slate-200 font-mono text-xs leading-relaxed focus:outline-none resize-y"
          />
        </div>

        {/* Right: Output Window (Charts, Table & Console) */}
        <div className="xl:col-span-6 bg-white border border-slate-200/80 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Terminal className="w-4 h-4 text-teal-800" />
              <span>输出窗口</span>
              {runResult && (
                <span
                  className={`font-mono text-[11px] font-normal ${
                    runResult.exitCode === 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  · {runResult.exitCode === 0 ? '运行成功' : `异常退出 (${runResult.exitCode})`} ·{' '}
                  {runResult.durationMs}ms
                </span>
              )}
              {runResult && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 bg-slate-100 rounded"
                  title={
                    engineMode === 'local'
                      ? '静态部署环境无 Node 后端，已由浏览器内置 Python 兼容引擎执行并直接出图'
                      : '由 Node 后端 Python 解释器执行'
                  }
                >
                  <Cpu className="w-2.5 h-2.5" />
                  {engineMode === 'local' ? '内置引擎' : 'Python 后端'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setOutputTab('charts')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  outputTab === 'charts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <BarChart2 className="w-3 h-3" />
                图输出
              </button>
              <button
                type="button"
                onClick={() => setOutputTab('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  outputTab === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Table2 className="w-3 h-3" />
                数据表
              </button>
              <button
                type="button"
                onClick={() => setOutputTab('console')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  outputTab === 'console' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Terminal className="w-3 h-3" />
                控制台
              </button>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between">
            {!runResult ? (
              <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center px-6">
                <Terminal className="w-7 h-7 text-slate-300 mb-3" />
                <div className="text-sm font-medium text-slate-800">
                  点击「运行代码」在项目内执行 Python 仿真
                </div>
                <p className="mt-1 text-xs text-slate-500 max-w-sm">
                  执行后将在输出窗口展示英文图标题/图例/坐标轴的可视化图表、跨仓调拨毛利优化表及标准输出日志；部署环境无后端时由浏览器内置引擎直接计算，无需外部 Python。
                </p>
                <button
                  type="button"
                  onClick={handleRunCode}
                  disabled={running}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  立即运行代码
                </button>
              </div>
            ) : outputTab === 'charts' ? (
              runResult.chartData ? (
                <div className="space-y-5">
                  {/* Chart 1: 21-Day Inventory Trajectory (All English Labels) */}
                  <div className="border border-slate-100 rounded-lg p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-900">
                        21-Day Inventory Trajectory: SwiftChain QR vs Traditional MRP
                      </span>
                      <div className="flex items-center gap-3 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 bg-teal-700 inline-block" /> QR Inventory
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 bg-slate-500 inline-block border-b border-dashed border-slate-500" />{' '}
                          Traditional MRP
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 bg-amber-600 inline-block" /> Demand Pulse
                        </span>
                      </div>
                    </div>

                    <svg viewBox="0 0 520 155" className="w-full h-36 select-none">
                      {[0, 0.5, 1].map((t) => {
                        const y = 14 + (1 - t) * 110;
                        return (
                          <g key={t}>
                            <line x1="42" y1={y} x2="500" y2={y} stroke="#E2E8F0" strokeWidth="1" />
                            <text
                              x="37"
                              y={y + 3}
                              textAnchor="end"
                              className="fill-slate-400 text-[9px] font-mono"
                            >
                              {Math.round(maxTrajVal * t)}
                            </text>
                          </g>
                        );
                      })}
                      <path
                        d={buildPolyline(
                          traj.map((p) => p.demand),
                          520,
                          155,
                          42,
                          14
                        )}
                        fill="none"
                        stroke="#D97706"
                        strokeWidth="1.5"
                      />
                      <path
                        d={buildPolyline(
                          traj.map((p) => p.mrp_inv),
                          520,
                          155,
                          42,
                          14
                        )}
                        fill="none"
                        stroke="#64748B"
                        strokeWidth="1.8"
                        strokeDasharray="4 3"
                      />
                      <path
                        d={buildPolyline(
                          traj.map((p) => p.qr_inv),
                          520,
                          155,
                          42,
                          14
                        )}
                        fill="none"
                        stroke="#0F766E"
                        strokeWidth="2.2"
                      />
                      <text x="270" y="148" textAnchor="middle" className="fill-slate-500 text-[9px]">
                        Simulation Day (D1 - D21)
                      </text>
                      <text
                        x="12"
                        y="70"
                        textAnchor="middle"
                        transform="rotate(-90 12 70)"
                        className="fill-slate-500 text-[9px]"
                      >
                        Units
                      </text>
                    </svg>
                  </div>

                  {/* Chart 2: Cross-Warehouse Transfer Margin vs Linehaul Freight (All English Labels) */}
                  <div className="border border-slate-100 rounded-lg p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Cross-Warehouse Transfer Margin vs Linehaul Freight
                      </span>
                      <div className="flex items-center gap-3 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 bg-teal-700 inline-block rounded-xs" /> Net Margin Gain
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 bg-amber-600 inline-block rounded-xs" /> Linehaul Freight
                        </span>
                      </div>
                    </div>

                    <svg viewBox="0 0 520 140" className="w-full h-32 select-none">
                      {[0, 0.5, 1].map((t) => {
                        const y = 14 + (1 - t) * 90;
                        return (
                          <g key={t}>
                            <line x1="48" y1={y} x2="500" y2={y} stroke="#E2E8F0" strokeWidth="1" />
                            <text
                              x="42"
                              y={y + 3}
                              textAnchor="end"
                              className="fill-slate-400 text-[9px] font-mono"
                            >
                              {Math.round((maxTransferVal * t) / 1000)}k
                            </text>
                          </g>
                        );
                      })}
                      {transferList.map((tr, i) => {
                        const groupW = 452 / Math.max(1, transferList.length);
                        const cx = 48 + groupW * i + groupW / 2;
                        const gainH = (tr.net_gain_cny / maxTransferVal) * 90;
                        const freightH = (tr.freight_cny / maxTransferVal) * 90;
                        return (
                          <g key={tr.route}>
                            <rect
                              x={cx - 18}
                              y={104 - gainH}
                              width="16"
                              height={Math.max(2, gainH)}
                              rx="2"
                              fill="#0F766E"
                            />
                            <rect
                              x={cx + 2}
                              y={104 - freightH}
                              width="16"
                              height={Math.max(2, freightH)}
                              rx="2"
                              fill="#D97706"
                            />
                            <text x={cx} y="118" textAnchor="middle" className="fill-slate-600 text-[9px] font-mono">
                              {tr.route}
                            </text>
                          </g>
                        );
                      })}
                      <text x="275" y="134" textAnchor="middle" className="fill-slate-500 text-[9px]">
                        Transfer Route (Amount in CNY)
                      </text>
                    </svg>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500 py-10 text-center">
                  本次代码输出未包含结构化图形数据，请切换至「控制台」查看原始文本输出。
                </div>
              )
            ) : outputTab === 'table' ? (
              <div className="space-y-4">
                {runResult.chartData && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-2.5 bg-slate-50 rounded-lg">
                        <div className="text-slate-500">EMA Velocity</div>
                        <div className="mt-1 font-mono font-semibold text-slate-900">
                          {runResult.chartData.summary.v_ema_sample} u/d
                        </div>
                      </div>
                      <div className="p-2.5 bg-slate-50 rounded-lg">
                        <div className="text-slate-500">QR Service Level</div>
                        <div className="mt-1 font-mono font-semibold text-teal-800">
                          {runResult.chartData.summary.qr_service_level}%
                        </div>
                      </div>
                      <div className="p-2.5 bg-slate-50 rounded-lg">
                        <div className="text-slate-500">MRP Service Level</div>
                        <div className="mt-1 font-mono font-semibold text-slate-700">
                          {runResult.chartData.summary.mrp_service_level}%
                        </div>
                      </div>
                      <div className="p-2.5 bg-slate-50 rounded-lg">
                        <div className="text-slate-500">Recovered Sales</div>
                        <div className="mt-1 font-mono font-semibold text-slate-900">
                          ¥{runResult.chartData.summary.recovered_cny.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-slate-100 rounded-lg">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                            <th className="py-2 px-3">Transfer Route</th>
                            <th className="py-2 px-3">SKU</th>
                            <th className="py-2 px-3 text-right">Qty</th>
                            <th className="py-2 px-3 text-right">Freight (CNY)</th>
                            <th className="py-2 px-3 text-right">Net Gain (CNY)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {transferList.map((row) => (
                            <tr key={row.route}>
                              <td className="py-2 px-3 text-slate-800">{row.route}</td>
                              <td className="py-2 px-3 text-slate-600">{row.sku}</td>
                              <td className="py-2 px-3 text-right">{row.qty}</td>
                              <td className="py-2 px-3 text-right text-amber-700">
                                {row.freight_cny.toLocaleString()}
                              </td>
                              <td className="py-2 px-3 text-right font-semibold text-teal-800">
                                {row.net_gain_cny.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {runResult.stdout && (
                  <pre className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 whitespace-pre-wrap overflow-x-auto max-h-80">
                    {runResult.stdout}
                  </pre>
                )}
                {runResult.stderr && (
                  <pre className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs font-mono text-rose-800 whitespace-pre-wrap overflow-x-auto max-h-48">
                    {runResult.stderr}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
