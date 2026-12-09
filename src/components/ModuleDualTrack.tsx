import React, { useMemo, useState } from 'react';
import { ChaseOrderProposal, SkuItem, TransferProposal } from '../types/qr';
import { WAREHOUSES } from '../data/qrDataset';
import { ArrowLeftRight, Layers, Check, CheckCheck, PauseOctagon } from 'lucide-react';

interface ModuleDualTrackProps {
  skus: SkuItem[];
  transfers: TransferProposal[];
  chaseOrders: ChaseOrderProposal[];
  onApproveTransfer: (id: string) => void;
  onLockChaseOrder: (id: string) => void;
  onBrakeOrder: (id: string) => void;
  onBatchApproveDualTrack: () => void;
}

export const ModuleDualTrack: React.FC<ModuleDualTrackProps> = ({
  skus,
  transfers,
  chaseOrders,
  onApproveTransfer,
  onLockChaseOrder,
  onBrakeOrder,
  onBatchApproveDualTrack,
}) => {
  const [activeTrack, setActiveTrack] = useState<'both' | 'transfer' | 'chase'>('both');

  const totalTransferGain = transfers.reduce((sum, t) => sum + t.netGain, 0);
  const pendingTransfers = transfers.filter((t) => t.status === 'pending').length;
  const pendingMicroChase = chaseOrders.filter(
    (c) => c.status === 'pending' && c.mode === 'micro_chase'
  ).length;
  const pendingBrake = chaseOrders.filter(
    (c) => c.status === 'pending' && c.mode === 'brake_cut'
  ).length;
  const totalBatchPending = pendingTransfers + pendingMicroChase;

  // Focus SKUs for the Multi-Warehouse Inventory Heatmap (SKUs involved in transfers or top alerts)
  const matrixSkus = useMemo(() => {
    const transferSkuIds = new Set(transfers.map((t) => t.skuId));
    const prioritized = skus.filter(
      (s) => transferSkuIds.has(s.id) || s.signal === 'hot' || s.signal === 'brake'
    );
    return (prioritized.length > 0 ? prioritized : skus).slice(0, 6);
  }, [skus, transfers]);

  const warehouseIndex = useMemo(() => {
    const map = new Map<string, number>();
    WAREHOUSES.forEach((w, idx) => map.set(w.id, idx));
    return map;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            04. 双轨敏捷补货与跨仓调拨引擎
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            内部库存 24 小时闪电调拨 × 小批量滚动追单协同
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            优先通过“A 仓滞销转 B 仓断码”实现零新增生产盘活，不足部分再触发柔性产线滚动追单或滞销刹车。
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          {(
            [
              ['both', '双轨并行视图'],
              ['transfer', '轨一：闪电调拨'],
              ['chase', '轨二：滚动追单与刹车'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTrack(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTrack === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Dual Track Flow Slice */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div>
            <div className="text-xs text-slate-500">全网调拨预期净收益</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-teal-800">
              ¥{totalTransferGain.toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              已扣除跨区干线运费，计入避免季末折损收益
            </div>
          </div>

          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 rounded-lg border border-slate-200/60">
            <div>
              <div className="text-xs font-medium text-slate-700">轨一 · 24h 内部闪电调拨</div>
              <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                待审批调拨单 {pendingTransfers} 笔
              </div>
            </div>
            <ArrowLeftRight className="w-5 h-5 text-teal-700 shrink-0" />
          </div>

          <div className="flex items-center justify-between px-4 py-3 bg-slate-50 rounded-lg border border-slate-200/60">
            <div>
              <div className="text-xs font-medium text-slate-700">轨二 · 小批量追单 / 刹车</div>
              <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                待审追单 {pendingMicroChase} 笔 · 待刹车 {pendingBrake} 笔
              </div>
            </div>
            <Layers className="w-5 h-5 text-slate-700 shrink-0" />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-600">
            {totalBatchPending > 0 ? (
              <span>
                当前共有{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {pendingTransfers}
                </strong>{' '}
                笔待审批跨仓调拨与{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {pendingMicroChase}
                </strong>{' '}
                笔待锁定小批量追单（滞销刹车指令需单独人工确认）。
              </span>
            ) : (
              <span className="text-emerald-700 font-medium">
                所有待处理跨仓调拨与小批量追单已完成一键审核签发。
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onBatchApproveDualTrack}
            disabled={totalBatchPending === 0}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              totalBatchPending > 0
                ? 'bg-teal-800 text-white hover:bg-teal-900'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <CheckCheck className="w-4 h-4 shrink-0" />
            {totalBatchPending > 0
              ? `一键批量审核通过 (${totalBatchPending})`
              : '调拨与追单已全部审核'}
          </button>
        </div>
      </div>

      {/* Visualization 1: Multi-Warehouse Heatmap Matrix + Directed Transfer Flow Topology */}
      {(activeTrack === 'both' || activeTrack === 'transfer') && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          {/* Warehouse Stock Heatmap */}
          <div className="xl:col-span-6 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                全网四仓库存水位热力矩阵（实时同步）
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                透视华东、华南、华北、西南分仓现货与在途分布，快速辨识可调出富余仓与低库存告急仓
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 bg-slate-50/60">
                    <th className="py-2 px-3">重点 SKU</th>
                    {WAREHOUSES.map((w) => (
                      <th key={w.id} className="py-2 px-2 text-center whitespace-nowrap">
                        {w.region}仓
                      </th>
                    ))}
                    <th className="py-2 px-3 text-right whitespace-nowrap">在途</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {matrixSkus.map((sku) => {
                    const vals = WAREHOUSES.map((w) => sku.warehouseStocks[w.id] ?? 0);
                    const avg = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
                    return (
                      <tr key={sku.id}>
                        <td className="py-2 px-3 font-sans">
                          <div className="font-mono text-[11px] font-medium text-slate-900">
                            {sku.skuCode}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[130px]">
                            {sku.name}
                          </div>
                        </td>
                        {WAREHOUSES.map((w) => {
                          const qty = sku.warehouseStocks[w.id] ?? 0;
                          const isShort = sku.signal !== 'brake' && qty < avg * 0.72;
                          const isSurplus = qty > avg * 1.25;
                          const tone = isShort
                            ? 'bg-rose-50/90 text-rose-800 border-rose-200'
                            : isSurplus
                              ? 'bg-teal-50/80 text-teal-900 border-teal-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200/70';
                          return (
                            <td key={w.id} className="py-1.5 px-1.5 text-center">
                              <div className={`px-2 py-1.5 rounded-md border text-[11px] ${tone}`}>
                                <div className="font-semibold">{qty}</div>
                                <div className="text-[9px] font-sans opacity-80">
                                  {isShort ? '缺口' : isSurplus ? '可调出' : '平稳'}
                                </div>
                              </div>
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-right text-teal-800 font-medium">
                          {sku.inTransitQty}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-teal-50 border border-teal-300 rounded-xs inline-block" />
                富余可调出仓
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-rose-50 border border-rose-300 rounded-xs inline-block" />
                断码低水位缺口仓
              </span>
              <span className="ml-auto">批准调拨后自动扣减源仓并计入全网在途</span>
            </div>
          </div>

          {/* Directed Cross-Warehouse Transfer Flow SVG */}
          <div className="xl:col-span-6 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  跨仓闪电调拨有向流向图（24h 盘活路径）
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  连线粗细映射调拨件数，实线为已签发执行，虚线为待审提案
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-0.5 bg-teal-700 inline-block" />
                  已签发
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-0.5 border-b-2 border-dashed border-amber-600 inline-block" />
                  待审批
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 460 225"
              className="w-full h-56 select-none"
              role="img"
              aria-label="跨仓调拨有向流向图"
            >
              <text x="58" y="16" textAnchor="middle" className="fill-slate-400 text-[10px]">
                调出仓（源仓）
              </text>
              <text x="402" y="16" textAnchor="middle" className="fill-slate-400 text-[10px]">
                调入仓（缺口目标仓）
              </text>

              {/* Flow Curves */}
              {transfers.map((tr, idx) => {
                const fromIdx = warehouseIndex.get(tr.fromWarehouseId) ?? 0;
                const toIdx = warehouseIndex.get(tr.toWarehouseId) ?? 0;
                const y1 = 44 + fromIdx * 48;
                const y2 = 44 + toIdx * 48;
                const x1 = 108;
                const x2 = 352;
                const offset = (idx - (transfers.length - 1) / 2) * 14;
                const c1x = 185;
                const c2x = 275;
                const midX = 230 + offset * 0.4;
                const midY = (y1 + y2) / 2 + offset * 0.55;
                const isDone = tr.status !== 'pending';
                const strokeColor = isDone ? '#0F766E' : '#D97706';
                const strokeW = Math.max(2, Math.min(6, tr.qty / 65));

                return (
                  <g key={tr.id}>
                    <path
                      d={`M ${x1} ${y1} C ${c1x} ${y1 + offset * 0.4}, ${c2x} ${y2 + offset * 0.4}, ${x2} ${y2}`}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={strokeW}
                      strokeOpacity={0.82}
                      strokeDasharray={isDone ? undefined : '5 3'}
                    />
                    <rect
                      x={midX - 54}
                      y={midY - 9}
                      width="108"
                      height="18"
                      rx="4"
                      fill="#FFFFFF"
                      stroke={strokeColor}
                      strokeWidth="0.8"
                      strokeOpacity={0.65}
                    />
                    <text
                      x={midX}
                      y={midY + 3}
                      textAnchor="middle"
                      className="fill-slate-800 text-[9px] font-mono font-medium"
                    >
                      {tr.skuCode.slice(-4)} · {tr.qty}件 (+¥{(tr.netGain / 1000).toFixed(1)}k)
                    </text>
                  </g>
                );
              })}

              {/* Warehouse Nodes Left & Right */}
              {WAREHOUSES.map((w, idx) => {
                const y = 44 + idx * 48;
                const outQty = transfers
                  .filter((t) => t.fromWarehouseId === w.id)
                  .reduce((s, t) => s + t.qty, 0);
                const inQty = transfers
                  .filter((t) => t.toWarehouseId === w.id)
                  .reduce((s, t) => s + t.qty, 0);
                return (
                  <g key={w.id}>
                    {/* Left Source Node */}
                    <rect
                      x="8"
                      y={y - 16}
                      width="100"
                      height="32"
                      rx="6"
                      fill={outQty > 0 ? '#F0FDFA' : '#F8FAFC'}
                      stroke={outQty > 0 ? '#0F766E' : '#CBD5E1'}
                      strokeWidth="1"
                    />
                    <text x="58" y={y - 2} textAnchor="middle" className="fill-slate-900 text-[10px] font-medium">
                      {w.region}仓
                    </text>
                    <text x="58" y={y + 10} textAnchor="middle" className="fill-slate-500 text-[9px] font-mono">
                      调出 {outQty} 件
                    </text>

                    {/* Right Target Node */}
                    <rect
                      x="352"
                      y={y - 16}
                      width="100"
                      height="32"
                      rx="6"
                      fill={inQty > 0 ? '#FFFBEB' : '#F8FAFC'}
                      stroke={inQty > 0 ? '#D97706' : '#CBD5E1'}
                      strokeWidth="1"
                    />
                    <text x="402" y={y - 2} textAnchor="middle" className="fill-slate-900 text-[10px] font-medium">
                      {w.region}仓
                    </text>
                    <text x="402" y={y + 10} textAnchor="middle" className="fill-slate-500 text-[9px] font-mono">
                      调入 {inQty} 件
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                累计规划跨仓盘活 {transfers.reduce((s, t) => s + t.qty, 0).toLocaleString()} 件
              </span>
              <span className="font-mono text-teal-800">
                已签发 {transfers.filter((t) => t.status !== 'pending').length} / {transfers.length} 笔
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Track A: Lightning Transfers */}
      {(activeTrack === 'both' || activeTrack === 'transfer') && (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                轨一：跨仓库存闪电调拨队列（运费-毛利实时测算）
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                自动匹配“高库存滞销仓 → 断码缺货仓”，确保单件调拨净增益大于干线成本 5 倍以上
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {transfers.map((tr) => {
              const freightCostTotal = Math.round(tr.qty * tr.freightPerUnit);
              const marginTotal = Math.round(tr.qty * tr.unitMargin);
              const freightRatio = Math.min(40, (freightCostTotal / Math.max(1, marginTotal)) * 100);
              return (
                <div
                  key={tr.id}
                  className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center hover:bg-slate-50/60 transition-colors"
                >
                  <div className="lg:col-span-4">
                    <div className="text-xs font-mono text-slate-500">
                      {tr.skuCode} · 时效 {tr.etaHours}h 达
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {tr.skuName}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">
                      {tr.fromWarehouseName} → <strong className="text-teal-800">{tr.toWarehouseName}</strong>
                    </div>
                  </div>

                  <div className="lg:col-span-4 space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-500">调拨 {tr.qty} 件 · 运费 ¥{tr.freightPerUnit}/件</span>
                      <span className="font-mono tabular-nums font-medium text-teal-800">
                        净收益 +¥{tr.netGain.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-sm overflow-hidden flex">
                      <div
                        className="bg-amber-500/80 h-full"
                        style={{ width: `${freightRatio}%` }}
                        title="干线运费占比"
                      />
                      <div
                        className="bg-teal-700 h-full"
                        style={{ width: `${100 - freightRatio}%` }}
                        title="净增边际毛利"
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>干线成本 ¥{freightCostTotal.toLocaleString()}</span>
                      <span>盘活毛利 ¥{marginTotal.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="lg:col-span-4 flex items-center justify-end gap-3">
                    {tr.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => onApproveTransfer(tr.id)}
                        className="px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap"
                      >
                        批准 24h 闪电调拨
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <Check className="w-4 h-4" />
                        已签发调拨指令
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Track B: Rolling Micro-Batch Chase & Brake */}
      {(activeTrack === 'both' || activeTrack === 'chase') && (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              轨二：小批量滚动追单与滞销及时刹车清单
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              结合通用坯布齐套率与工厂最短交期下发小批量补货，并对低动销款执行未上线原料截断
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-4">SKU 与目标协作工厂</th>
                  <th className="py-2.5 px-3 text-right">当前 DOS</th>
                  <th className="py-2.5 px-3 text-right">弹性缓冲水位</th>
                  <th className="py-2.5 px-3 text-right">建议追单/削减量</th>
                  <th className="py-2.5 px-3 text-right">通用坯布齐套</th>
                  <th className="py-2.5 px-4 text-right">调度审批</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {chaseOrders.map((co) => (
                  <tr key={co.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{co.skuName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {co.skuCode} · {co.targetFactoryName} · 交期 {co.leadDays} 天
                      </div>
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                        co.mode === 'brake_cut' ? 'text-slate-600' : 'text-rose-700'
                      }`}
                    >
                      {co.currentDos} 天
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {co.dynamicBuffer.toLocaleString()} 件
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                      {co.mode === 'micro_chase' ? (
                        <span className="text-teal-800">+{co.suggestedQty.toLocaleString()} 件</span>
                      ) : (
                        <span className="text-rose-700">-{co.suggestedQty.toLocaleString()} 件 (刹车)</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {co.fabricReadyPct}%
                    </td>
                    <td className="py-3 px-4 text-right">
                      {co.status === 'pending' ? (
                        co.mode === 'micro_chase' ? (
                          <button
                            type="button"
                            onClick={() => onLockChaseOrder(co.id)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap"
                          >
                            锁定柔性翻单
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onBrakeOrder(co.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors whitespace-nowrap"
                          >
                            <PauseOctagon className="w-3.5 h-3.5" />
                            执行滞销刹车
                          </button>
                        )
                      ) : (
                        <span className="text-emerald-700 font-medium">
                          {co.status === 'locked' ? '已锁单排产' : '已截断止损'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
