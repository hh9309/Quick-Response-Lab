import React, { useMemo, useState } from 'react';
import { LifecycleStage, SkuCategoryGroup, SkuItem } from '../types/qr';
import { evaluateSkuAlgebra } from '../utils/qrMath';

interface RadarAnalyticsChartsProps {
  skus: SkuItem[];
  filteredSkus: SkuItem[];
  activeCategory: 'all' | SkuCategoryGroup;
  activeLifecycle: 'all' | LifecycleStage;
  onSelectCategory: (cat: 'all' | SkuCategoryGroup) => void;
  onSelectLifecycle: (stage: 'all' | LifecycleStage) => void;
}

const CATEGORIES: SkuCategoryGroup[] = [
  '外套',
  '针织',
  '连衣裙',
  '裤装裙装',
  '鞋履',
  '短保饮品',
];

const LIFECYCLES: LifecycleStage[] = [
  '新品试水期',
  '爆款放量期',
  '平销稳态期',
  '衰退清尾期',
];

const LIFECYCLE_COLORS: Record<LifecycleStage, { stroke: string; fill: string; text: string }> = {
  新品试水期: { stroke: '#D97706', fill: 'rgba(217, 119, 6, 0.14)', text: 'text-amber-700' },
  爆款放量期: { stroke: '#BE123C', fill: 'rgba(190, 18, 60, 0.14)', text: 'text-rose-700' },
  平销稳态期: { stroke: '#0F766E', fill: 'rgba(15, 118, 110, 0.14)', text: 'text-teal-800' },
  衰退清尾期: { stroke: '#475569', fill: 'rgba(71, 85, 105, 0.14)', text: 'text-slate-700' },
};

const CATEGORY_COLORS: Record<SkuCategoryGroup, { stroke: string; fill: string }> = {
  外套: { stroke: '#0F766E', fill: 'rgba(15, 118, 110, 0.14)' },
  针织: { stroke: '#0369A1', fill: 'rgba(3, 105, 161, 0.14)' },
  连衣裙: { stroke: '#BE123C', fill: 'rgba(190, 18, 60, 0.14)' },
  裤装裙装: { stroke: '#475569', fill: 'rgba(71, 85, 105, 0.14)' },
  鞋履: { stroke: '#D97706', fill: 'rgba(217, 119, 6, 0.14)' },
  短保饮品: { stroke: '#15803D', fill: 'rgba(21, 128, 61, 0.14)' },
};

interface AggregatedStat {
  key: string;
  count: number;
  avgStr: number;
  avgDos: number;
  avgVelocity: number;
  avgPulse: number;
  alertRatio: number;
}

function aggregateItems(items: SkuItem[]): Omit<AggregatedStat, 'key'> {
  if (items.length === 0) {
    return { count: 0, avgStr: 0, avgDos: 0, avgVelocity: 0, avgPulse: 0, alertRatio: 0 };
  }
  const evals = items.map((s) => ({ s, m: evaluateSkuAlgebra(s) }));
  const avgStr = Number(
    (evals.reduce((acc, e) => acc + e.m.str, 0) / evals.length).toFixed(1)
  );
  const avgDos = Number(
    (evals.reduce((acc, e) => acc + e.m.dos, 0) / evals.length).toFixed(1)
  );
  const avgVelocity = Math.round(
    evals.reduce((acc, e) => acc + e.s.dailyVelocityEMA, 0) / evals.length
  );
  const avgPulse = Number(
    (evals.reduce((acc, e) => acc + e.s.pulseFactor, 0) / evals.length).toFixed(2)
  );
  const alertCount = evals.filter(
    (e) => e.s.signal === 'hot' || e.s.signal === 'size_out'
  ).length;
  const alertRatio = Math.round((alertCount / evals.length) * 100);
  return {
    count: items.length,
    avgStr,
    avgDos,
    avgVelocity,
    avgPulse,
    alertRatio,
  };
}

export const RadarAnalyticsCharts: React.FC<RadarAnalyticsChartsProps> = ({
  skus,
  filteredSkus,
  activeCategory,
  activeLifecycle,
  onSelectCategory,
  onSelectLifecycle,
}) => {
  const [radarDimension, setRadarDimension] = useState<'lifecycle' | 'category'>('lifecycle');
  const [barDimension, setBarDimension] = useState<'category' | 'lifecycle'>('category');
  const [chartScope, setChartScope] = useState<'all' | 'filtered'>('all');
  const [focusedSeries, setFocusedSeries] = useState<string | null>(null);

  const sourceSkus = chartScope === 'filtered' ? filteredSkus : skus;

  const categoryStats = useMemo(
    () =>
      CATEGORIES.map((cat) => ({
        key: cat,
        ...aggregateItems(sourceSkus.filter((s) => s.categoryGroup === cat)),
      })),
    [sourceSkus]
  );

  const lifecycleStats = useMemo(
    () =>
      LIFECYCLES.map((stage) => ({
        key: stage,
        ...aggregateItems(sourceSkus.filter((s) => s.lifecycleStage === stage)),
      })),
    [sourceSkus]
  );

  const activeBarData = barDimension === 'category' ? categoryStats : lifecycleStats;
  const maxBarDos = Math.max(15, ...activeBarData.map((d) => Math.min(60, d.avgDos)));

  // Radar Chart Geometry (5 normalized axes)
  const radarAxes = [
    { label: '平均售罄率 STR', getVal: (d: AggregatedStat) => Math.min(1, d.avgStr / 100) },
    { label: '消费流速 v_EMA', getVal: (d: AggregatedStat) => Math.min(1, d.avgVelocity / 850) },
    { label: '断码/爆款紧迫度', getVal: (d: AggregatedStat) => Math.min(1, d.alertRatio / 100) },
    { label: '脉冲波峰系数 γ', getVal: (d: AggregatedStat) => Math.min(1, d.avgPulse / 1.6) },
    {
      label: '库龄积压度 (DOS)',
      getVal: (d: AggregatedStat) => Math.min(1, d.avgDos / 45),
    },
  ];

  const radarSeries = (radarDimension === 'lifecycle' ? lifecycleStats : categoryStats).filter(
    (d) => d.count > 0
  );

  const cx = 175;
  const cy = 135;
  const radius = 86;

  const getAxisPoint = (axisIdx: number, ratio: number) => {
    const angle = -Math.PI / 2 + (axisIdx * 2 * Math.PI) / radarAxes.length;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  return (
    <div className="space-y-6">
      {/* Analytics View Toolbar */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            多维结构化分析图表：品类 × 生命周期售罄率与 DOS 分布
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            点击柱状图分组或交叉矩阵单元格，可直接联动过滤当前品类与生命周期切片
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setChartScope('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              chartScope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            全盘 SKU 对比 ({skus.length})
          </button>
          <button
            type="button"
            onClick={() => setChartScope('filtered')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              chartScope === 'filtered' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            仅统计当前筛选 ({filteredSkus.length})
          </button>
        </div>
      </div>

      {/* Main 2-Column Charts: Grouped Bar Chart + Multi-Axis Radar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Grouped Bar Chart (STR % vs DOS Days) */}
        <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                售罄率（STR）与平均可售天数（DOS）分组柱状对比图
              </h4>
              <div className="mt-1 flex items-center gap-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-teal-700 inline-block rounded-xs" />
                  平均售罄率 STR (%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-amber-600 inline-block rounded-xs" />
                  平均可售天数 DOS (天)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
              <button
                type="button"
                onClick={() => setBarDimension('category')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  barDimension === 'category'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                按品类分布
              </button>
              <button
                type="button"
                onClick={() => setBarDimension('lifecycle')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  barDimension === 'lifecycle'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                按生命周期
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 600 250"
              className="w-full h-60 select-none"
              role="img"
              aria-label="售罄率与DOS分组柱状对比图"
            >
              {/* Horizontal Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = 24 + (1 - t) * 180;
                return (
                  <g key={t}>
                    <line x1="42" y1={y} x2="558" y2={y} stroke="#E2E8F0" strokeWidth="1" />
                    <text
                      x="36"
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {Math.round(t * 100)}%
                    </text>
                    <text
                      x="564"
                      y={y + 3}
                      textAnchor="start"
                      className="fill-amber-700/80 text-[10px] font-mono"
                    >
                      {Math.round(t * maxBarDos)}d
                    </text>
                  </g>
                );
              })}

              {activeBarData.map((d, idx) => {
                const groupW = 516 / activeBarData.length;
                const centerX = 42 + groupW * idx + groupW / 2;
                const barW = Math.min(24, groupW * 0.28);
                const strH = (Math.min(100, d.avgStr) / 100) * 180;
                const dosH = (Math.min(maxBarDos, d.avgDos) / maxBarDos) * 180;

                const isSelectedGroup =
                  (barDimension === 'category' && activeCategory === d.key) ||
                  (barDimension === 'lifecycle' && activeLifecycle === d.key);

                return (
                  <g
                    key={d.key}
                    onClick={() => {
                      if (barDimension === 'category') {
                        const cat = d.key as SkuCategoryGroup;
                        onSelectCategory(activeCategory === cat ? 'all' : cat);
                      } else {
                        const st = d.key as LifecycleStage;
                        onSelectLifecycle(activeLifecycle === st ? 'all' : st);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {isSelectedGroup && (
                      <rect
                        x={centerX - barW - 8}
                        y={16}
                        width={barW * 2 + 20}
                        height={216}
                        rx={6}
                        fill="#0F766E"
                        fillOpacity={0.06}
                      />
                    )}

                    {/* STR Bar */}
                    <rect
                      x={centerX - barW - 2}
                      y={204 - strH}
                      width={barW}
                      height={Math.max(2, strH)}
                      rx={2}
                      fill="#0F766E"
                    />
                    {d.count > 0 && (
                      <text
                        x={centerX - barW / 2 - 2}
                        y={199 - strH}
                        textAnchor="middle"
                        className="fill-teal-900 text-[9px] font-mono"
                      >
                        {d.avgStr}%
                      </text>
                    )}

                    {/* DOS Bar */}
                    <rect
                      x={centerX + 2}
                      y={204 - dosH}
                      width={barW}
                      height={Math.max(2, dosH)}
                      rx={2}
                      fill="#D97706"
                    />
                    {d.count > 0 && (
                      <text
                        x={centerX + barW / 2 + 2}
                        y={199 - dosH}
                        textAnchor="middle"
                        className="fill-amber-800 text-[9px] font-mono"
                      >
                        {d.avgDos}d
                      </text>
                    )}

                    <text
                      x={centerX}
                      y={222}
                      textAnchor="middle"
                      className={`text-[10px] ${
                        isSelectedGroup ? 'fill-teal-900 font-semibold' : 'fill-slate-700'
                      }`}
                    >
                      {d.key}
                    </text>
                    <text
                      x={centerX}
                      y={235}
                      textAnchor="middle"
                      className="fill-slate-400 text-[9px] font-mono"
                    >
                      {d.count}款
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>左轴：平均售罄率 STR (%) · 右轴：平均动态可售天数 DOS (天)</span>
            <span>点击柱组可快速切换筛选</span>
          </div>
        </div>

        {/* Right: Multi-Axis Polar Radar Chart */}
        <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">五维快反健康度雷达对比</h4>
              <p className="text-xs text-slate-500 mt-0.5">悬停或点击图例聚焦单一维度剖面</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => {
                  setRadarDimension('lifecycle');
                  setFocusedSeries(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  radarDimension === 'lifecycle'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                生命周期
              </button>
              <button
                type="button"
                onClick={() => {
                  setRadarDimension('category');
                  setFocusedSeries(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  radarDimension === 'category'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                商品品类
              </button>
            </div>
          </div>

          <svg
            viewBox="0 0 350 270"
            className="w-full h-64 select-none"
            role="img"
            aria-label="五维快反雷达对比图"
          >
            {/* Concentric polygons */}
            {[0.25, 0.5, 0.75, 1].map((ring) => {
              const pts = radarAxes
                .map((_, i) => {
                  const p = getAxisPoint(i, ring);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polygon
                  key={ring}
                  points={pts}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              );
            })}

            {/* Axis Spokes & Labels */}
            {radarAxes.map((axis, i) => {
              const outer = getAxisPoint(i, 1);
              const labelPos = getAxisPoint(i, 1.24);
              return (
                <g key={axis.label}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={outer.x}
                    y2={outer.y}
                    stroke="#CBD5E1"
                    strokeWidth="1"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 3}
                    textAnchor="middle"
                    className="fill-slate-600 text-[10px]"
                  >
                    {axis.label}
                  </text>
                </g>
              );
            })}

            {/* Series Polygons */}
            {radarSeries.map((series) => {
              const colorSet =
                radarDimension === 'lifecycle'
                  ? LIFECYCLE_COLORS[series.key as LifecycleStage]
                  : CATEGORY_COLORS[series.key as SkuCategoryGroup];
              const isDimmed = focusedSeries !== null && focusedSeries !== series.key;
              const pts = radarAxes
                .map((axis, i) => {
                  const ratio = Math.max(0.08, axis.getVal(series));
                  const p = getAxisPoint(i, ratio);
                  return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polygon
                  key={series.key}
                  points={pts}
                  fill={colorSet.fill}
                  stroke={colorSet.stroke}
                  strokeWidth={focusedSeries === series.key ? 2.5 : 1.75}
                  opacity={isDimmed ? 0.15 : 1}
                  className="transition-opacity"
                />
              );
            })}
          </svg>

          {/* Interactive Legend */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            {radarSeries.map((series) => {
              const colorSet =
                radarDimension === 'lifecycle'
                  ? LIFECYCLE_COLORS[series.key as LifecycleStage]
                  : CATEGORY_COLORS[series.key as SkuCategoryGroup];
              const isFocused = focusedSeries === series.key;
              return (
                <button
                  key={series.key}
                  type="button"
                  onMouseEnter={() => setFocusedSeries(series.key)}
                  onMouseLeave={() => setFocusedSeries(null)}
                  onClick={() =>
                    setFocusedSeries((prev) => (prev === series.key ? null : series.key))
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] rounded-md border transition-colors whitespace-nowrap ${
                    isFocused
                      ? 'border-slate-400 bg-slate-50 font-semibold text-slate-900'
                      : 'border-slate-200/80 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs inline-block"
                    style={{ backgroundColor: colorSet.stroke }}
                  />
                  <span>{series.key}</span>
                  <span className="font-mono text-slate-400">
                    {series.avgStr}%/{series.avgDos}d
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Category × Lifecycle Cross Distribution Matrix */}
      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              品类 × 生命周期阶段交叉分布切片矩阵（售罄率 STR / 可售天数 DOS）
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              点击任意有数据的交叉单元格，可一键叠加过滤该品类与生命周期阶段
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-4">品类 \ 生命周期</th>
                {LIFECYCLES.map((stage) => (
                  <th key={stage} className="py-2.5 px-3 text-center">
                    {stage}
                  </th>
                ))}
                <th className="py-2.5 px-4 text-right">品类汇总</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {CATEGORIES.map((cat) => {
                const rowSummary = aggregateItems(sourceSkus.filter((s) => s.categoryGroup === cat));
                return (
                  <tr key={cat} className="hover:bg-slate-50/40">
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {cat}
                    </td>
                    {LIFECYCLES.map((stage) => {
                      const cellItems = sourceSkus.filter(
                        (s) => s.categoryGroup === cat && s.lifecycleStage === stage
                      );
                      const cell = aggregateItems(cellItems);
                      const isCellActive =
                        activeCategory === cat && activeLifecycle === stage;
                      if (cell.count === 0) {
                        return (
                          <td key={stage} className="py-3 px-3 text-center text-slate-300 font-mono">
                            —
                          </td>
                        );
                      }
                      const cellTone =
                        cell.avgStr >= 75 && cell.avgDos < 3
                          ? 'bg-rose-50/70 text-rose-900 border-rose-200'
                          : cell.avgDos > 25
                            ? 'bg-slate-100 text-slate-800 border-slate-200'
                            : 'bg-teal-50/50 text-teal-900 border-teal-200/80';
                      return (
                        <td key={stage} className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              if (isCellActive) {
                                onSelectCategory('all');
                                onSelectLifecycle('all');
                              } else {
                                onSelectCategory(cat);
                                onSelectLifecycle(stage);
                              }
                            }}
                            className={`w-full px-2.5 py-2 rounded-lg border text-center transition-colors ${cellTone} ${
                              isCellActive ? 'ring-2 ring-teal-700/40' : 'hover:opacity-90'
                            }`}
                          >
                            <div className="font-mono tabular-nums font-semibold">
                              {cell.avgStr}% · {cell.avgDos}d
                            </div>
                            <div className="text-[11px] opacity-75 mt-0.5">
                              {cell.count} 款 · {cell.avgVelocity} 件/天
                            </div>
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {rowSummary.count > 0 ? (
                        <span className="text-slate-700">
                          {rowSummary.avgStr}% · {rowSummary.avgDos}d
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Size-Level Shortage & Daily Sales Exposure Ranking Chart */}
      {(() => {
        const sizeRisks = sourceSkus
          .flatMap((sku) =>
            sku.sizes
              .filter((sz) => sz.status === 'out' || sz.status === 'low')
              .map((sz) => ({
                key: `${sku.skuCode}-${sz.size}`,
                skuCode: sku.skuCode,
                skuName: sku.name,
                category: sku.categoryGroup,
                size: sz.size,
                onHand: sz.onHand,
                dailyVelocity: sz.dailyVelocity,
                dos: sz.dos,
                status: sz.status,
                dailyRiskGmv: Math.round(sz.dailyVelocity * sku.unitPrice),
              }))
          )
          .sort((a, b) => b.dailyRiskGmv - a.dailyRiskGmv)
          .slice(0, 8);

        const maxRiskGmv = Math.max(1000, ...sizeRisks.map((r) => r.dailyRiskGmv));

        return (
          <div className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  分尺码/规格断码缺口与日均销售风险敞口排行（Top {sizeRisks.length}）
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  按断码/偏低尺码的日均流速 × 吊牌单价测算潜在日流失 GMV，直观指导优先补码顺序
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-rose-600 inline-block rounded-xs" />
                  断码告急 (DOS &lt; 0.5d)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-amber-500 inline-block rounded-xs" />
                  库存偏低
                </span>
              </div>
            </div>

            {sizeRisks.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                当前筛选范围内的 SKU 暂无断码或偏低尺码缺口。
              </div>
            ) : (
              <div className="space-y-2.5">
                {sizeRisks.map((item) => {
                  const pct = Math.max(8, Math.round((item.dailyRiskGmv / maxRiskGmv) * 100));
                  const isOut = item.status === 'out';
                  return (
                    <div key={item.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs">
                      <div className="sm:col-span-4 flex items-center justify-between gap-2">
                        <div className="truncate">
                          <span className="font-mono font-medium text-slate-900">
                            {item.skuCode}
                          </span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-semibold text-teal-800">{item.size}</span>
                          <span className="ml-1.5 text-[11px] text-slate-500">
                            ({item.category})
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                          余 {item.onHand}件 / {item.dos}d
                        </span>
                      </div>

                      <div className="sm:col-span-6 h-5 bg-slate-100 rounded-sm overflow-hidden flex items-center">
                        <div
                          className={`h-full rounded-sm transition-all ${
                            isOut ? 'bg-rose-600/85' : 'bg-amber-500/85'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="sm:col-span-2 text-right font-mono tabular-nums">
                        <span className={isOut ? 'font-semibold text-rose-700' : 'text-amber-800'}>
                          ¥{item.dailyRiskGmv.toLocaleString()}/天
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
