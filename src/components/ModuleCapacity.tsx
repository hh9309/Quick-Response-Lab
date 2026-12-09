import React, { useState } from 'react';
import { FlexibleFactory, SkuItem } from '../types/qr';
import { Factory, Lock, CheckCircle2, AlertCircle } from 'lucide-react';

interface ModuleCapacityProps {
  factories: FlexibleFactory[];
  skus: SkuItem[];
  onReserveCapacity: (
    factoryId: string,
    dayOffset: number,
    hours: number,
    skuCode: string,
    qty: number
  ) => void;
}

export const ModuleCapacity: React.FC<ModuleCapacityProps> = ({
  factories,
  skus,
  onReserveCapacity,
}) => {
  const [selectedFactoryId, setSelectedFactoryId] = useState(factories[0]?.id ?? '');
  const [selectedDayOffset, setSelectedDayOffset] = useState(2);
  const [reserveSkuCode, setReserveSkuCode] = useState(skus[0]?.skuCode ?? '');
  const [reserveQty, setReserveQty] = useState(300);
  const [recentBookingMsg, setRecentBookingMsg] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const activeFactory = factories.find((f) => f.id === selectedFactoryId) ?? factories[0];
  const selectedSlot = activeFactory?.slots7d.find((s) => s.dayOffset === selectedDayOffset);
  const maxGreigeStock = Math.max(
    10000,
    ...factories.map((f) => Math.max(f.greigeFabricStockMeters, f.greigeFabricRequiredAlert))
  );

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFactory || !selectedSlot) return;
    setBookingError(null);
    setRecentBookingMsg(null);

    if (!Number.isFinite(reserveQty) || reserveQty < activeFactory.minBatchMoq) {
      setBookingError(
        `排产件数不能低于「${activeFactory.name}」最小起订量 MOQ（${activeFactory.minBatchMoq} 件）。`
      );
      return;
    }

    const hoursNeeded = Math.max(20, Math.round(reserveQty * 0.25));
    if (hoursNeeded > selectedSlot.availableHours) {
      setBookingError(
        `${selectedSlot.label} 档期仅剩 ${selectedSlot.availableHours}h 可用工时，无法容纳本次所需 ${hoursNeeded}h（建议拆单或切换至后续可用档期）。`
      );
      return;
    }

    onReserveCapacity(
      activeFactory.id,
      selectedDayOffset,
      hoursNeeded,
      reserveSkuCode,
      reserveQty
    );
    setRecentBookingMsg(
      `已为 ${reserveSkuCode} 锁定「${activeFactory.name}」${selectedSlot.label} 机动工时 ${hoursNeeded} 小时（${reserveQty} 件极速翻单）`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            05. 柔性产能与快速翻单协同门户
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            未来 7 / 14 天机动产线工时与通用坯布水位协同
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            实时透视合作工厂可抢占机动工时、推式备料通用坯布及标准包材余量，支持一键锁定排产窗口。
          </p>
        </div>
      </div>

      {/* Visualization 3: 7-Day Capacity Heatmap Gantt Matrix + Greige Fabric Safety Gauge */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              合作工厂未来 7 天机动工时热力甘特矩阵（点击单元格直达锁产）
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              直观对比 4 家工厂 T+1 至 T+7 剩余工时占比与产能瓶颈窗口，点击任意单元格自动填入下方排产目标
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500 bg-slate-50/60">
                  <th className="py-2 px-3">合作工厂</th>
                  {factories[0]?.slots7d.map((s) => (
                    <th key={s.dayOffset} className="py-2 px-1.5 text-center font-mono">
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {factories.map((fac) => (
                  <tr key={fac.id}>
                    <td className="py-2 px-3 font-sans">
                      <div className="font-medium text-slate-900 whitespace-nowrap">
                        {fac.name.slice(0, 8)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        MOQ {fac.minBatchMoq} · {fac.fastTurnHours}h
                      </div>
                    </td>
                    {fac.slots7d.map((slot) => {
                      const freePct = Math.round(
                        (slot.availableHours / Math.max(1, slot.totalHours)) * 100
                      );
                      const isCellSelected =
                        activeFactory?.id === fac.id && selectedDayOffset === slot.dayOffset;
                      const tone =
                        freePct > 55
                          ? 'bg-teal-50/90 text-teal-900 border-teal-200'
                          : freePct > 25
                            ? 'bg-amber-50/90 text-amber-900 border-amber-200'
                            : 'bg-rose-50/90 text-rose-800 border-rose-200';
                      return (
                        <td key={slot.dayOffset} className="py-1.5 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedFactoryId(fac.id);
                              setSelectedDayOffset(slot.dayOffset);
                              setBookingError(null);
                            }}
                            className={`w-full px-1.5 py-1.5 rounded-md border transition-colors ${tone} ${
                              isCellSelected ? 'ring-2 ring-teal-700/50 font-semibold' : ''
                            }`}
                          >
                            <div className="text-[11px]">{slot.availableHours}h</div>
                            <div className="text-[9px] opacity-75">{freePct}%</div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-teal-50 border border-teal-300 rounded-xs inline-block" />
              富余可抢单 (&gt;55%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-amber-50 border border-amber-300 rounded-xs inline-block" />
              紧张排期 (26%–55%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-rose-50 border border-rose-300 rounded-xs inline-block" />
              接近满载 (≤25%)
            </span>
          </div>
        </div>

        {/* Greige Fabric vs Alert Threshold Bar Chart */}
        <div className="xl:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              通用坯布前置备料水位 vs 安全警戒线
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              推式通用坯布余量对比 72h 翻单警戒线，提前预警底料缺口工厂
            </p>
          </div>

          <div className="space-y-4 my-4">
            {factories.map((fac) => {
              const stockPct = Math.min(
                100,
                Math.round((fac.greigeFabricStockMeters / maxGreigeStock) * 100)
              );
              const alertPct = Math.min(
                100,
                Math.round((fac.greigeFabricRequiredAlert / maxGreigeStock) * 100)
              );
              const isTight = fac.greigeFabricStockMeters < fac.greigeFabricRequiredAlert * 1.3;
              return (
                <div key={fac.id} className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-800">{fac.name}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      <strong className={isTight ? 'text-amber-700' : 'text-teal-800'}>
                        {fac.greigeFabricStockMeters.toLocaleString()}m
                      </strong>{' '}
                      / 警戒 {fac.greigeFabricRequiredAlert.toLocaleString()}m
                    </span>
                  </div>
                  <div className="relative h-4 bg-slate-100 rounded-sm overflow-hidden">
                    <div
                      className={`h-full rounded-sm ${isTight ? 'bg-amber-500' : 'bg-teal-700'}`}
                      style={{ width: `${stockPct}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-rose-600"
                      style={{ left: `${alertPct}%` }}
                      title={`安全警戒线 ${fac.greigeFabricRequiredAlert} 米`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-0.5 h-3 bg-rose-600 inline-block" />
              竖线标记为 72 小时快反坯布安全警戒线
            </span>
            <span className="font-mono">推式底料实时水位</span>
          </div>
        </div>
      </div>

      {/* Factory Cards & 7-Day Capacity Heatmap Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {factories.map((fac) => {
          const isSelected = fac.id === activeFactory?.id;
          const fabricPct = Math.min(
            100,
            Math.round((fac.greigeFabricStockMeters / (fac.greigeFabricRequiredAlert * 3)) * 100)
          );
          return (
            <div
              key={fac.id}
              onClick={() => setSelectedFactoryId(fac.id)}
              className={`bg-white border rounded-xl p-5 cursor-pointer transition-colors ${
                isSelected
                  ? 'border-teal-700 ring-1 ring-teal-700/15'
                  : 'border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Factory className="w-4 h-4 text-teal-800" />
                    <h3 className="text-base font-semibold text-slate-900">{fac.name}</h3>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {fac.location} · {fac.specialty}
                  </div>
                </div>
                <div className="text-right font-mono text-xs shrink-0">
                  <div className="font-semibold text-teal-800">{fac.fastTurnHours}h 快反</div>
                  <div className="text-slate-500">MOQ {fac.minBatchMoq} 件</div>
                </div>
              </div>

              {/* 7-day slot bars */}
              <div className="mt-5">
                <div className="flex justify-between text-xs text-slate-500 mb-2">
                  <span>未来 7 天机动工时（剩余 / 总工时）</span>
                  <span className="font-mono tabular-nums">
                    14 天可用 {fac.available14dHours.toLocaleString()} h · 准交率 {fac.onTimeRate}%
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {fac.slots7d.map((slot) => {
                    const freeRatio = slot.availableHours / Math.max(1, slot.totalHours);
                    return (
                      <div key={slot.dayOffset} className="text-center">
                        <div className="h-16 bg-slate-100 rounded-md flex items-end p-1 overflow-hidden">
                          <div
                            className={`w-full rounded-xs transition-all ${
                              freeRatio > 0.5
                                ? 'bg-teal-700'
                                : freeRatio > 0.25
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                            }`}
                            style={{ height: `${Math.max(10, Math.round(freeRatio * 100))}%` }}
                          />
                        </div>
                        <div className="mt-1 text-[11px] font-medium text-slate-700">{slot.label}</div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-500">
                          {slot.availableHours}h
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Greige Fabric & Packaging Buffers */}
              <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>通用坯布前置水位</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {fac.greigeFabricStockMeters.toLocaleString()} 米
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        fac.greigeFabricStockMeters < fac.greigeFabricRequiredAlert * 1.3
                          ? 'bg-amber-500'
                          : 'bg-teal-700'
                      }`}
                      style={{ width: `${fabricPct}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-slate-600 mb-1">
                    <span>标准辅料/包材库存</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {fac.packagingBufferUnits.toLocaleString()} 套
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-slate-600" style={{ width: '82%' }} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Reorder Slot Lock Console */}
      {activeFactory && (
        <form
          onSubmit={handleBook}
          className="bg-white border border-slate-200/80 rounded-xl p-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-teal-800">极速翻单抢单与排产锁定</div>
              <h3 className="text-base font-semibold text-slate-900">
                当前锁定目标：{activeFactory.name}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 flex-1 max-w-3xl">
              <label className="block text-xs">
                <span className="text-slate-500">翻单款号</span>
                <select
                  value={reserveSkuCode}
                  onChange={(e) => setReserveSkuCode(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                >
                  {skus.map((s) => (
                    <option key={s.id} value={s.skuCode}>
                      {s.skuCode} · {s.name.slice(0, 10)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-slate-500">切入档期</span>
                <select
                  value={selectedDayOffset}
                  onChange={(e) => {
                    setSelectedDayOffset(Number(e.target.value));
                    setBookingError(null);
                  }}
                  className="mt-1 w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-teal-700"
                >
                  {activeFactory.slots7d.map((s) => (
                    <option key={s.dayOffset} value={s.dayOffset}>
                      {s.label}（可用 {s.availableHours}h）
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-slate-500">小批量排产件数</span>
                <input
                  type="number"
                  min={activeFactory.minBatchMoq}
                  step={50}
                  value={reserveQty}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setReserveQty(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                    setBookingError(null);
                  }}
                  className="mt-1 w-full px-2.5 py-2 font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  立即抢单锁产
                </button>
              </div>
            </div>
          </div>

          {bookingError && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bookingError}</span>
            </div>
          )}

          {recentBookingMsg && (
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{recentBookingMsg}</span>
            </div>
          )}
        </form>
      )}
    </div>
  );
};
