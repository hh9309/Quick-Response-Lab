import React, { useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal, RotateCcw, ArrowRight } from 'lucide-react';
import {
  calcDynamicDOS,
  calcElasticBuffer,
  calcMicroBatchChaseQty,
  calcSellThroughRate,
  runShortCycleSimulation,
} from '../utils/qrMath';

interface ModuleAlgebraProps {
  initialPreset?: {
    dailyDemand: number;
    pulseFactor: number;
    qrLeadDays: number;
    mrpLeadDays: number;
    moq: number;
    safetyDays: number;
  };
  onJumpToModule: (id: 'dual_track' | 'python_engine') => void;
}

export const ModuleAlgebra: React.FC<ModuleAlgebraProps> = ({
  initialPreset,
  onJumpToModule,
}) => {
  const [soldQty, setSoldQty] = useState(3840);
  const [onHandQty, setOnHandQty] = useState(620);
  const [inTransitQty, setInTransitQty] = useState(180);
  const [wipQty, setWipQty] = useState(400);
  const [dailyVelocity, setDailyVelocity] = useState(initialPreset?.dailyDemand ?? 720);
  const [qrLeadDays, setQrLeadDays] = useState(initialPreset?.qrLeadDays ?? 3.5);
  const [mrpLeadDays, setMrpLeadDays] = useState(initialPreset?.mrpLeadDays ?? 14);
  const [safetyDays, setSafetyDays] = useState(initialPreset?.safetyDays ?? 2.0);
  const [pulseFactor, setPulseFactor] = useState(initialPreset?.pulseFactor ?? 1.45);
  const [moq, setMoq] = useState(initialPreset?.moq ?? 150);

  useEffect(() => {
    if (!initialPreset) return;
    setDailyVelocity(initialPreset.dailyDemand);
    setQrLeadDays(initialPreset.qrLeadDays);
    setMrpLeadDays(initialPreset.mrpLeadDays);
    setSafetyDays(initialPreset.safetyDays);
    setPulseFactor(initialPreset.pulseFactor);
    setMoq(initialPreset.moq);
  }, [initialPreset]);

  const str = useMemo(() => calcSellThroughRate(soldQty, onHandQty), [soldQty, onHandQty]);
  const dos = useMemo(
    () => calcDynamicDOS(onHandQty, inTransitQty, dailyVelocity),
    [onHandQty, inTransitQty, dailyVelocity]
  );
  const dynamicBuffer = useMemo(
    () => calcElasticBuffer(dailyVelocity, qrLeadDays, safetyDays, pulseFactor),
    [dailyVelocity, qrLeadDays, safetyDays, pulseFactor]
  );
  const chaseQty = useMemo(
    () => calcMicroBatchChaseQty(dynamicBuffer, onHandQty, inTransitQty, wipQty, moq),
    [dynamicBuffer, onHandQty, inTransitQty, wipQty, moq]
  );

  const sim = useMemo(
    () =>
      runShortCycleSimulation({
        days: 21,
        baseDemand: dailyVelocity,
        pulseFactor,
        qrLeadDays,
        mrpLeadDays,
        safetyDays,
        moq,
        unitPrice: 349,
      }),
    [dailyVelocity, pulseFactor, qrLeadDays, mrpLeadDays, safetyDays, moq]
  );

  const maxInv = useMemo(
    () =>
      Math.max(
        100,
        ...sim.points.map((p) => Math.max(p.qrInventory, p.mrpInventory, p.demand * 2))
      ),
    [sim.points]
  );

  const chartWidth = 680;
  const chartHeight = 220;
  const padX = 36;
  const padY = 20;
  const plotW = chartWidth - padX * 2;
  const plotH = chartHeight - padY * 2;

  const toPath = (values: number[]) =>
    values
      .map((val, idx) => {
        const x = padX + (idx / Math.max(1, values.length - 1)) * plotW;
        const y = padY + plotH - (val / maxInv) * plotH;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

  const resetDefaults = () => {
    setSoldQty(3840);
    setOnHandQty(620);
    setInTransitQty(180);
    setWipQty(400);
    setDailyVelocity(720);
    setQrLeadDays(3.5);
    setMrpLeadDays(14);
    setSafetyDays(2.0);
    setPulseFactor(1.45);
    setMoq(150);
  };

  return (
    <div className="space-y-6">
      {/* Header Slice */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            01. 快反代数与短周期补货模型引擎
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            形式化快反决策公式与弹性缓冲仿真
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            以实时消费流速替代静态月度预测，动态测算售罄率、可售天数与小批量滚动追单量。
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            恢复基准参数
          </button>
          <button
            type="button"
            onClick={() => onJumpToModule('dual_track')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap shrink-0"
          >
            应用至双轨补货引擎
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Formal Formula Slices */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>指标 01 · 实时售罄率</span>
              <span className="font-mono">STR</span>
            </div>
            <div className="mt-3 text-3xl font-semibold font-mono tabular-nums text-slate-900">
              {str}%
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="font-mono text-xs text-slate-600">
              STR = S_cum / (S_cum + I_onhand)
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {str >= 78 ? '触发超卖爆款追单区（≥ 78%）' : str <= 25 ? '进入滞销预警区（≤ 25%）' : '处于健康动销区间'}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>指标 02 · 动态可售天数</span>
              <span className="font-mono">DOS</span>
            </div>
            <div className="mt-3 text-3xl font-semibold font-mono tabular-nums text-slate-900">
              {dos} 天
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="font-mono text-xs text-slate-600">
              DOS = (I_onhand + I_transit) / v_EMA
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {dos < qrLeadDays ? '已跌破快反交期，存在断码风险' : '可覆盖当前短周期交付窗口'}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>指标 03 · 弹性缓冲水位</span>
              <span className="font-mono">B_dyn</span>
            </div>
            <div className="mt-3 text-3xl font-semibold font-mono tabular-nums text-teal-800">
              {dynamicBuffer.toLocaleString()} 件
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="font-mono text-xs text-slate-600">
              B_dyn = v_EMA × (L_QR + R_safe) × γ
            </div>
            <div className="mt-1 text-xs text-slate-500">
              脉冲系数 γ = {pulseFactor.toFixed(2)} 自动放大波峰缓冲
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>指标 04 · 滚动追单量</span>
              <span className="font-mono">Q_chase</span>
            </div>
            <div className="mt-3 text-3xl font-semibold font-mono tabular-nums text-slate-900">
              {chaseQty.toLocaleString()} 件
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="font-mono text-xs text-slate-600">
              Q = max(0, ⌈B_dyn - I_net⌉_MOQ)
            </div>
            <div className="mt-1 text-xs text-slate-500">
              按最小起订量 {moq} 件对齐柔性排产批次
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Parameter Sliders + Live Curve Slice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <SlidersHorizontal className="w-4 h-4 text-teal-800" />
            <span>短周期参数实时校准台</span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600">实时日均流速 (v_EMA)</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">{dailyVelocity} 件/天</span>
              </div>
              <input
                type="range"
                min={100}
                max={1500}
                step={20}
                value={dailyVelocity}
                onChange={(e) => setDailyVelocity(Number(e.target.value))}
                className="w-full accent-teal-800 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600">大促/爆款脉冲系数 (γ_pulse)</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">{pulseFactor.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={2.0}
                step={0.05}
                value={pulseFactor}
                onChange={(e) => setPulseFactor(Number(e.target.value))}
                className="w-full accent-teal-800 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600">柔性快反交期 (L_QR)</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">{qrLeadDays.toFixed(1)} 天</span>
              </div>
              <input
                type="range"
                min={1.0}
                max={7.0}
                step={0.5}
                value={qrLeadDays}
                onChange={(e) => setQrLeadDays(Number(e.target.value))}
                className="w-full accent-teal-800 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600">安全缓冲天数 (R_safe)</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">{safetyDays.toFixed(1)} 天</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={4.0}
                step={0.5}
                value={safetyDays}
                onChange={(e) => setSafetyDays(Number(e.target.value))}
                className="w-full accent-teal-800 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
              <label className="block">
                <span className="text-xs text-slate-500">当前现货</span>
                <input
                  type="number"
                  min={0}
                  value={onHandQty}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setOnHandQty(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">在途 / WIP</span>
                <input
                  type="number"
                  min={0}
                  value={inTransitQty + wipQty}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    const total = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
                    setInTransitQty(Math.round(total * 0.4));
                    setWipQty(Math.round(total * 0.6));
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">最小起订 MOQ</span>
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={moq}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setMoq(Number.isFinite(parsed) ? Math.max(50, parsed) : 50);
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                21 天库存水位演化切片：SwiftChain QR 滚动追单 vs 传统长周期 MRP（{mrpLeadDays} 天）
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                第 6–11 天模拟脉冲需求爆发，观测库存平滑度与断货抑制表现（测算基准单价 ¥349/件）
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-teal-700 inline-block" />
                QR 弹性库存
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-slate-400 inline-block border-b border-dashed border-slate-500" />
                传统 MRP 库存
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-amber-500/25 border border-amber-500/60 inline-block rounded-xs" />
                脉冲需求波
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-56 select-none"
              role="img"
              aria-label="QR与MRP库存演化对比图"
            >
              {/* Promo pulse zone */}
              <rect
                x={padX + (5 / 20) * plotW}
                y={padY}
                width={(5 / 20) * plotW}
                height={plotH}
                fill="#F59E0B"
                fillOpacity={0.07}
              />
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padY + plotH * (1 - t);
                return (
                  <g key={t}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={padX + plotW}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth={1}
                    />
                    <text
                      x={padX - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {Math.round(maxInv * t)}
                    </text>
                  </g>
                );
              })}

              {/* Demand area */}
              <path
                d={`${toPath(sim.points.map((p) => p.demand))} L ${padX + plotW} ${padY + plotH} L ${padX} ${padY + plotH} Z`}
                fill="#F59E0B"
                fillOpacity={0.12}
              />
              <path
                d={toPath(sim.points.map((p) => p.demand))}
                fill="none"
                stroke="#D97706"
                strokeWidth={1.5}
              />

              {/* MRP curve */}
              <path
                d={toPath(sim.points.map((p) => p.mrpInventory))}
                fill="none"
                stroke="#94A3B8"
                strokeWidth={2}
                strokeDasharray="5 4"
              />

              {/* QR curve */}
              <path
                d={toPath(sim.points.map((p) => p.qrInventory))}
                fill="none"
                stroke="#0F766E"
                strokeWidth={2.5}
              />

              {sim.points
                .filter((_, idx) => idx % 4 === 0 || idx === sim.points.length - 1)
                .map((p) => {
                  const idx = p.day - 1;
                  const x = padX + (idx / 20) * plotW;
                  return (
                    <text
                      key={p.day}
                      x={x}
                      y={chartHeight - 4}
                      textAnchor="middle"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      D{p.day}
                    </text>
                  );
                })}
            </svg>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 mt-2 border-t border-slate-100 text-xs">
            <div>
              <span className="text-slate-500">QR 现货满足率</span>
              <div className="mt-1 font-mono tabular-nums text-base font-semibold text-teal-800">
                {sim.qrServiceLevel}%
              </div>
              <span className="text-slate-400">MRP 对比 {sim.mrpServiceLevel}%</span>
            </div>
            <div>
              <span className="text-slate-500">QR 平均周转天数</span>
              <div className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900">
                {sim.qrTurnoverDays} 天
              </div>
              <span className="text-slate-400">MRP 对比 {sim.mrpTurnoverDays} 天</span>
            </div>
            <div>
              <span className="text-slate-500">挽回缺货销售额</span>
              <div className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900">
                ¥{sim.recoveredSalesYuan.toLocaleString()}
              </div>
              <span className="text-slate-400">21 天单款增量</span>
            </div>
            <div>
              <span className="text-slate-500">减少尾货折损</span>
              <div className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900">
                ¥{sim.markdownSavedYuan.toLocaleString()}
              </div>
              <span className="text-slate-400">避免季末 35% 折扣</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
