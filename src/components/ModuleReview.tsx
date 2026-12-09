import React, { useState } from 'react';

type PeriodKey = 'promo' | 'weekly' | 'launch';

const PERIOD_DATA: Record<
  PeriodKey,
  {
    label: string;
    totalQrHours: number;
    totalMrpHours: number;
    recoveredRevenueWan: number;
    markdownSavedWan: number;
    stockoutDropPct: string;
    inventoryTurnDays: number;
    segments: { name: string; qrHours: number; mrpHours: number; note: string }[];
  }
> = {
  promo: {
    label: '12 月大促脉冲周期',
    totalQrHours: 72,
    totalMrpHours: 432,
    recoveredRevenueWan: 486.4,
    markdownSavedWan: 192.0,
    stockoutDropPct: '-68.5%',
    inventoryTurnDays: 14.2,
    segments: [
      { name: '01. 终端需求信号捕捉', qrHours: 2, mrpHours: 72, note: '直连 POS/直播流替代周报汇总' },
      { name: '02. 补货审批与锁单', qrHours: 3, mrpHours: 48, note: '异常驱动 Top 20 急单秒批' },
      { name: '03. 坯布备料与柔性生产', qrHours: 51, mrpHours: 264, note: '推式通用坯布 + 72h 机动工时' },
      { name: '04. 跨仓干线与末端履约', qrHours: 16, mrpHours: 48, note: '省际直发与内部闪电调拨协同' },
    ],
  },
  weekly: {
    label: '近 7 天常态滚动周期',
    totalQrHours: 80,
    totalMrpHours: 384,
    recoveredRevenueWan: 164.8,
    markdownSavedWan: 78.5,
    stockoutDropPct: '-61.2%',
    inventoryTurnDays: 16.5,
    segments: [
      { name: '01. 终端需求信号捕捉', qrHours: 4, mrpHours: 72, note: '每 2 小时滚动校准 EMA 流速' },
      { name: '02. 补货审批与锁单', qrHours: 4, mrpHours: 36, note: '双轨引擎自动核定调拨毛利' },
      { name: '03. 坯布备料与柔性生产', qrHours: 54, mrpHours: 228, note: '小批量 150 件起订滚动切线' },
      { name: '04. 跨仓干线与末端履约', qrHours: 18, mrpHours: 48, note: '区域分拨直达高缺口前置仓' },
    ],
  },
  launch: {
    label: '新品首周上新试水期',
    totalQrHours: 68,
    totalMrpHours: 480,
    recoveredRevenueWan: 235.0,
    markdownSavedWan: 146.2,
    stockoutDropPct: '-72.0%',
    inventoryTurnDays: 12.8,
    segments: [
      { name: '01. 终端需求信号捕捉', qrHours: 1.5, mrpHours: 96, note: '48 小时辨识真爆款 vs 滞销款' },
      { name: '02. 补货审批与锁单', qrHours: 2.5, mrpHours: 48, note: '滞销款首周即触发原料截断刹车' },
      { name: '03. 坯布备料与柔性生产', qrHours: 48, mrpHours: 288, note: '小单试水，验证后极速翻单' },
      { name: '04. 跨仓干线与末端履约', qrHours: 16, mrpHours: 48, note: '黄金尺码精准优先配货' },
    ],
  },
};

export const ModuleReview: React.FC = () => {
  const [period, setPeriod] = useState<PeriodKey>('promo');
  const data = PERIOD_DATA[period];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            07. QR 全链路时效与机会损失复盘台
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            四段式响应耗时拆解与缺货/折损双向收益量化
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            精确归因信号捕捉、审批、生产与干线四段耗时，量化快反模式挽回的缺货销售额与减少的季末打折损失。
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          {(Object.keys(PERIOD_DATA) as PeriodKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                period === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {PERIOD_DATA[key].label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 KPI Slices */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <div className="text-xs text-slate-500">QR 全链路总响应耗时</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-teal-800">
            {data.totalQrHours} 小时
          </div>
          <div className="mt-1 text-xs text-slate-500">
            传统 MRP 基准 {data.totalMrpHours} 小时（提速{' '}
            {(data.totalMrpHours / data.totalQrHours).toFixed(1)}×）
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <div className="text-xs text-slate-500">挽回断码缺货销售额</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            ¥{data.recoveredRevenueWan} 万
          </div>
          <div className="mt-1 text-xs text-slate-500">
            黄金码缺货率同比 {data.stockoutDropPct}
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <div className="text-xs text-slate-500">减少季末打折损失</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            ¥{data.markdownSavedWan} 万
          </div>
          <div className="mt-1 text-xs text-slate-500">
            来自滞销刹车与跨仓调拨盘活
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-5">
          <div className="text-xs text-slate-500">快反库存周转天数</div>
          <div className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {data.inventoryTurnDays} 天
          </div>
          <div className="mt-1 text-xs text-slate-500">
            轻资产高频滚动替代高安全库存
          </div>
        </div>
      </div>

      {/* Stacked Waterfall Bar Comparison */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-6 space-y-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            四段式响应周期结构拆解（比例条形切片）
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            传统模式耗时大头沉积在“信号滞后等待”与“大批量排产排队”，QR 通过实时直连与柔性工时锁定予以压缩
          </p>
        </div>

        {/* Visual Stacked Comparison Bars */}
        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700">传统长周期 MRP 模式（合计 {data.totalMrpHours}h）</span>
              <span className="font-mono text-slate-500">{(data.totalMrpHours / 24).toFixed(1)} 天</span>
            </div>
            <div className="h-7 w-full bg-slate-100 rounded-md overflow-hidden flex text-[11px] font-mono text-white">
              {data.segments.map((seg, idx) => {
                const w = (seg.mrpHours / data.totalMrpHours) * 100;
                const bg = ['bg-slate-500', 'bg-slate-600', 'bg-slate-400', 'bg-slate-700'][idx % 4];
                return (
                  <div
                    key={seg.name}
                    className={`${bg} flex items-center justify-center border-r border-white/30 last:border-none`}
                    style={{ width: `${w}%` }}
                    title={`${seg.name}: ${seg.mrpHours}h`}
                  >
                    {w > 12 ? `${seg.mrpHours}h` : ''}
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-teal-800">SwiftChain QR 快反模式（合计 {data.totalQrHours}h）</span>
              <span className="font-mono text-teal-800 font-semibold">{(data.totalQrHours / 24).toFixed(1)} 天</span>
            </div>
            <div className="h-7 w-full bg-slate-100 rounded-md overflow-hidden flex text-[11px] font-mono text-white">
              {data.segments.map((seg, idx) => {
                const w = (seg.qrHours / data.totalMrpHours) * 100;
                const bg = ['bg-teal-600', 'bg-teal-700', 'bg-teal-800', 'bg-emerald-700'][idx % 4];
                return (
                  <div
                    key={seg.name}
                    className={`${bg} flex items-center justify-center border-r border-white/30 last:border-none`}
                    style={{ width: `${Math.max(1.5, w)}%` }}
                    title={`${seg.name}: ${seg.qrHours}h`}
                  >
                    {w > 6 ? `${seg.qrHours}h` : ''}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4 Segment Detail Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
          {data.segments.map((seg) => (
            <div key={seg.name} className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-900">{seg.name}</div>
              <div className="flex items-baseline gap-2 font-mono text-xs">
                <span className="text-teal-800 font-semibold">QR {seg.qrHours}h</span>
                <span className="text-slate-400">vs MRP {seg.mrpHours}h</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">{seg.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Visualization 4b: Bidirectional Opportunity Loss & Value Recovery Waterfall Chart */}
      {(() => {
        const netTotalWan = Number((data.recoveredRevenueWan + data.markdownSavedWan).toFixed(1));
        const maxVal = Math.max(100, netTotalWan * 1.15);
        const hScale = (val: number) => (val / maxVal) * 135;
        const baseY = 172;

        const hRev = hScale(data.recoveredRevenueWan);
        const hSave = hScale(data.markdownSavedWan);
        const hTotal = hScale(netTotalWan);

        return (
          <div className="bg-white border border-slate-200/80 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  双向现金流收益瀑布图：挽回断码缺货销售 + 压缩季末打折折损
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  量化「{data.label}」下 SwiftChain QR 相比传统计划模式的双向净增收益贡献（单位：万元）
                </p>
              </div>
              <div className="text-xs font-mono text-teal-800 font-semibold shrink-0">
                合计净增贡献 +¥{netTotalWan} 万
              </div>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 640 215"
                className="w-full h-56 select-none"
                role="img"
                aria-label="QR双向收益瀑布图"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = baseY - t * 135;
                  return (
                    <g key={t}>
                      <line x1="56" y1={y} x2="595" y2={y} stroke="#E2E8F0" strokeWidth="1" />
                      <text
                        x="48"
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        ¥{Math.round(maxVal * t)}w
                      </text>
                    </g>
                  );
                })}

                {/* Step 1: MRP Opportunity Loss Baseline (0 reference) */}
                <rect x="95" y={baseY - 4} width="76" height="4" rx="2" fill="#94A3B8" />
                <text x="133" y={baseY - 12} textAnchor="middle" className="fill-slate-600 text-[11px] font-mono">
                  基准 ¥0w
                </text>
                <text x="133" y="192" textAnchor="middle" className="fill-slate-700 text-[11px]">
                  传统 MRP 基准
                </text>

                {/* Connector 1 -> 2 */}
                <line x1="171" y1={baseY} x2="225" y2={baseY} stroke="#CBD5E1" strokeDasharray="3 3" />

                {/* Step 2: Recovered Out-of-Stock GMV */}
                <rect
                  x="225"
                  y={baseY - hRev}
                  width="76"
                  height={Math.max(4, hRev)}
                  rx="3"
                  fill="#0F766E"
                />
                <text
                  x="263"
                  y={baseY - hRev - 8}
                  textAnchor="middle"
                  className="fill-teal-900 text-[11px] font-mono font-semibold"
                >
                  +¥{data.recoveredRevenueWan}w
                </text>
                <text x="263" y="192" textAnchor="middle" className="fill-slate-700 text-[11px]">
                  挽回断码缺货
                </text>

                {/* Connector 2 -> 3 */}
                <line
                  x1="301"
                  y1={baseY - hRev}
                  x2="355"
                  y2={baseY - hRev}
                  stroke="#CBD5E1"
                  strokeDasharray="3 3"
                />

                {/* Step 3: Markdown Loss Avoided (floating step) */}
                <rect
                  x="355"
                  y={baseY - hRev - hSave}
                  width="76"
                  height={Math.max(4, hSave)}
                  rx="3"
                  fill="#059669"
                />
                <text
                  x="393"
                  y={baseY - hRev - hSave - 8}
                  textAnchor="middle"
                  className="fill-emerald-800 text-[11px] font-mono font-semibold"
                >
                  +¥{data.markdownSavedWan}w
                </text>
                <text x="393" y="192" textAnchor="middle" className="fill-slate-700 text-[11px]">
                  减少季末折损
                </text>

                {/* Connector 3 -> 4 */}
                <line
                  x1="431"
                  y1={baseY - hRev - hSave}
                  x2="485"
                  y2={baseY - hRev - hSave}
                  stroke="#CBD5E1"
                  strokeDasharray="3 3"
                />

                {/* Step 4: Net Combined Gain */}
                <rect
                  x="485"
                  y={baseY - hTotal}
                  width="76"
                  height={Math.max(4, hTotal)}
                  rx="3"
                  fill="#134E4A"
                />
                <text
                  x="523"
                  y={baseY - hTotal - 8}
                  textAnchor="middle"
                  className="fill-slate-900 text-[11px] font-mono font-semibold"
                >
                  ¥{netTotalWan}w
                </text>
                <text x="523" y="192" textAnchor="middle" className="fill-slate-900 text-[11px] font-semibold">
                  QR 综合净增益
                </text>
              </svg>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
