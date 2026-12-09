import React, { useMemo, useState } from 'react';
import {
  LifecycleStage,
  SkuCategoryGroup,
  SkuItem,
  SkuSignalStatus,
} from '../types/qr';
import { evaluateSkuAlgebra } from '../utils/qrMath';
import {
  Search,
  Activity,
  AlertTriangle,
  Flame,
  PauseCircle,
  CheckCircle2,
  RotateCcw,
  X,
  BarChart3,
  ListFilter,
} from 'lucide-react';
import { RadarAnalyticsCharts } from './RadarAnalyticsCharts';

interface ModuleRadarProps {
  skus: SkuItem[];
  onSimulatePulse: () => void;
  onTriggerAction: (skuId: string, targetModule: 'dual_track' | 'ai_advisor') => void;
}

const CATEGORY_OPTIONS: ('all' | SkuCategoryGroup)[] = [
  'all',
  '外套',
  '针织',
  '连衣裙',
  '裤装裙装',
  '鞋履',
  '短保饮品',
];

const LIFECYCLE_OPTIONS: ('all' | LifecycleStage)[] = [
  'all',
  '新品试水期',
  '爆款放量期',
  '平销稳态期',
  '衰退清尾期',
];

const SIGNAL_META: Record<
  SkuSignalStatus,
  { label: string; colorClass: string; icon: React.ReactNode }
> = {
  hot: {
    label: '超卖爆款',
    colorClass: 'text-rose-700',
    icon: <Flame className="w-3.5 h-3.5 text-rose-600" />,
  },
  size_out: {
    label: '断码预警',
    colorClass: 'text-amber-700',
    icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />,
  },
  brake: {
    label: '滞销刹车',
    colorClass: 'text-slate-700',
    icon: <PauseCircle className="w-3.5 h-3.5 text-slate-600" />,
  },
  nominal: {
    label: '稳态运行',
    colorClass: 'text-emerald-700',
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />,
  },
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const HighlightText: React.FC<{ text: string; tokens: string[] }> = ({ text, tokens }) => {
  if (tokens.length === 0) return <>{text}</>;
  const ordered = [...tokens].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${ordered.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = ordered.some((t) => part.toLowerCase() === t.toLowerCase());
        return isMatch ? (
          <mark
            key={idx}
            className="bg-amber-200/80 text-slate-900 rounded-xs px-0.5 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
};

export const ModuleRadar: React.FC<ModuleRadarProps> = ({
  skus,
  onSimulatePulse,
  onTriggerAction,
}) => {
  const [filterSignal, setFilterSignal] = useState<'all' | SkuSignalStatus>('all');
  const [selectedCategories, setSelectedCategories] = useState<SkuCategoryGroup[]>([]);
  const [selectedLifecycles, setSelectedLifecycles] = useState<LifecycleStage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSkuId, setSelectedSkuId] = useState<string>(skus[0]?.id ?? '');
  const [viewMode, setViewMode] = useState<'monitor' | 'charts'>('monitor');

  const searchTokens = useMemo(
    () =>
      Array.from(
        new Set(
          searchQuery
            .trim()
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean)
        )
      ),
    [searchQuery]
  );

  const enriched = useMemo(
    () =>
      skus.map((sku) => ({
        sku,
        metrics: evaluateSkuAlgebra(sku),
      })),
    [skus]
  );

  const matchesSearch = (sku: SkuItem, tokens: string[]) => {
    if (tokens.length === 0) return true;
    const haystack = [
      sku.skuCode,
      sku.name,
      sku.category,
      sku.categoryGroup,
      sku.lifecycleStage,
      sku.channel,
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  };

  const filtered = useMemo(
    () =>
      enriched.filter(({ sku }) => {
        if (filterSignal !== 'all' && sku.signal !== filterSignal) return false;
        if (
          selectedCategories.length > 0 &&
          !selectedCategories.includes(sku.categoryGroup)
        ) {
          return false;
        }
        if (
          selectedLifecycles.length > 0 &&
          !selectedLifecycles.includes(sku.lifecycleStage)
        ) {
          return false;
        }
        return matchesSearch(sku, searchTokens);
      }),
    [enriched, filterSignal, selectedCategories, selectedLifecycles, searchTokens]
  );

  const filteredIdSet = useMemo(
    () => new Set(filtered.map((item) => item.sku.id)),
    [filtered]
  );

  const hasActiveFilter =
    filterSignal !== 'all' ||
    selectedCategories.length > 0 ||
    selectedLifecycles.length > 0 ||
    searchTokens.length > 0;

  const resetAllFilters = () => {
    setFilterSignal('all');
    setSelectedCategories([]);
    setSelectedLifecycles([]);
    setSearchQuery('');
  };

  const toggleCategory = (cat: 'all' | SkuCategoryGroup) => {
    if (cat === 'all') {
      setSelectedCategories([]);
      return;
    }
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleLifecycle = (stage: 'all' | LifecycleStage) => {
    if (stage === 'all') {
      setSelectedLifecycles([]);
      return;
    }
    setSelectedLifecycles((prev) =>
      prev.includes(stage) ? prev.filter((s) => s !== stage) : [...prev, stage]
    );
  };

  const selected =
    filtered.find((item) => item.sku.id === selectedSkuId) ??
    filtered[0] ??
    enriched.find((item) => item.sku.id === selectedSkuId) ??
    enriched[0];

  const counts = useMemo(() => {
    const scope = filtered;
    const hot = scope.filter((e) => e.sku.signal === 'hot').length;
    const sizeOut = scope.filter((e) => e.sku.signal === 'size_out').length;
    const brake = scope.filter((e) => e.sku.signal === 'brake').length;
    const avgDos =
      scope.length === 0
        ? '0.0'
        : (
            scope.reduce((acc, e) => acc + Math.min(30, e.metrics.dos), 0) /
            scope.length
          ).toFixed(1);
    return { hot, sizeOut, brake, avgDos, total: scope.length };
  }, [filtered]);

  // Cross-filtered counts so users see live availability when combining dimensions
  const categoryCounts = useMemo(() => {
    const base = skus.filter((sku) => {
      if (filterSignal !== 'all' && sku.signal !== filterSignal) return false;
      if (selectedLifecycles.length > 0 && !selectedLifecycles.includes(sku.lifecycleStage)) {
        return false;
      }
      return matchesSearch(sku, searchTokens);
    });
    const map: Record<string, number> = { all: base.length };
    base.forEach((s) => {
      map[s.categoryGroup] = (map[s.categoryGroup] ?? 0) + 1;
    });
    return map;
  }, [skus, filterSignal, selectedLifecycles, searchTokens]);

  const lifecycleCounts = useMemo(() => {
    const base = skus.filter((sku) => {
      if (filterSignal !== 'all' && sku.signal !== filterSignal) return false;
      if (selectedCategories.length > 0 && !selectedCategories.includes(sku.categoryGroup)) {
        return false;
      }
      return matchesSearch(sku, searchTokens);
    });
    const map: Record<string, number> = { all: base.length };
    base.forEach((s) => {
      map[s.lifecycleStage] = (map[s.lifecycleStage] ?? 0) + 1;
    });
    return map;
  }, [skus, filterSignal, selectedCategories, searchTokens]);

  const velMax = Math.max(10, ...(selected?.sku.hourlyVelocity ?? [10]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            03. 高频销售感知与售罄预警雷达
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            终端 POS、电商订单与仓配出库实时流速感知
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            支持按品类、生命周期阶段与预警信号多维下钻，实时追踪 EMA 流速、断码缺口与滞销刹车款。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('monitor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'monitor'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              实时雷达与明细
            </button>
            <button
              type="button"
              onClick={() => setViewMode('charts')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'charts'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              图表分析视图
            </button>
          </div>

          <button
            type="button"
            onClick={onSimulatePulse}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            注入新一轮 POS 销售脉冲
          </button>
        </div>
      </div>

      {/* Multi-Dimensional Joint Filter Card */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Multi-token Search Input */}
          <div className="relative flex-1 max-w-lg">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入款号、品名、品类、生命周期或渠道（支持空格多关键词组合高亮）..."
              className="w-full pl-8 pr-8 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="清空搜索词"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
            <span>
              联合筛选命中{' '}
              <strong className="font-mono tabular-nums text-slate-900">{filtered.length}</strong> /{' '}
              <span className="font-mono tabular-nums">{skus.length}</span> 款 SKU
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50/80 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                重置联合筛选
              </button>
            )}
          </div>
        </div>

        {/* Category (Multi-Select) & Lifecycle Stage (Multi-Select) Joint Filter Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 pt-3 border-t border-slate-100">
          {/* Category Dimension */}
          <div className="xl:col-span-6 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                商品品类（支持多选叠加）
              </span>
              <span className="text-[11px] text-slate-400">
                {selectedCategories.length === 0
                  ? '全品类'
                  : `已选 ${selectedCategories.length} 个品类`}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {CATEGORY_OPTIONS.map((cat) => {
                const isActive =
                  cat === 'all'
                    ? selectedCategories.length === 0
                    : selectedCategories.includes(cat);
                const count = categoryCounts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border text-left flex items-center justify-between gap-1 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-50/80 border-teal-700 text-teal-900'
                        : 'bg-slate-50/60 border-slate-200/80 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate">{cat === 'all' ? '全部品类' : cat}</span>
                    <span className="font-mono tabular-nums text-[11px] opacity-75 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lifecycle Stage Dimension */}
          <div className="xl:col-span-6 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                生命周期阶段（支持多选叠加）
              </span>
              <span className="text-[11px] text-slate-400">
                {selectedLifecycles.length === 0
                  ? '全生命周期'
                  : `已选 ${selectedLifecycles.length} 个阶段`}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {LIFECYCLE_OPTIONS.map((stage) => {
                const isActive =
                  stage === 'all'
                    ? selectedLifecycles.length === 0
                    : selectedLifecycles.includes(stage);
                const count = lifecycleCounts[stage] ?? 0;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => toggleLifecycle(stage)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border text-left flex items-center justify-between gap-1 transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-50/80 border-teal-700 text-teal-900'
                        : 'bg-slate-50/60 border-slate-200/80 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate">{stage === 'all' ? '全部阶段' : stage}</span>
                    <span className="font-mono tabular-nums text-[11px] opacity-75 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Signal Filter + Quick Joint Scenario Presets + Active Joint Summary */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              预警信号：
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-fit max-w-full">
              {(
                [
                  ['all', '全部信号'],
                  ['hot', '超卖爆款'],
                  ['size_out', '断码预警'],
                  ['brake', '滞销刹车'],
                  ['nominal', '稳态运行'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterSignal(key)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filterSignal === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400 mr-1 whitespace-nowrap">联合场景快选：</span>
            <button
              type="button"
              onClick={() => {
                setSelectedCategories(['外套', '连衣裙', '针织']);
                setSelectedLifecycles(['爆款放量期']);
                setFilterSignal('all');
              }}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:border-teal-700 hover:text-teal-900 transition-colors whitespace-nowrap"
            >
              服饰核心爆款放量
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCategories([]);
                setSelectedLifecycles(['新品试水期']);
                setFilterSignal('all');
              }}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:border-teal-700 hover:text-teal-900 transition-colors whitespace-nowrap"
            >
              新品首周试水测款
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCategories([]);
                setSelectedLifecycles(['衰退清尾期']);
                setFilterSignal('brake');
              }}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:border-teal-700 hover:text-teal-900 transition-colors whitespace-nowrap"
            >
              衰退清尾刹车截断
            </button>
          </div>
        </div>

        {/* Active Joint Filter Conditions Bar */}
        {hasActiveFilter && (
          <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200/70 rounded-lg flex flex-wrap items-center gap-2 text-xs text-slate-700">
            <span className="text-slate-500 font-medium">已生效联合过滤：</span>
            {selectedCategories.length > 0 && (
              <span className="font-mono text-teal-900 bg-white border border-teal-200 px-2 py-0.5 rounded-md">
                品类={selectedCategories.join('+')}
              </span>
            )}
            {selectedLifecycles.length > 0 && (
              <span className="font-mono text-teal-900 bg-white border border-teal-200 px-2 py-0.5 rounded-md">
                阶段={selectedLifecycles.join('+')}
              </span>
            )}
            {filterSignal !== 'all' && (
              <span className="font-mono text-slate-800 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                信号={SIGNAL_META[filterSignal].label}
              </span>
            )}
            {searchTokens.length > 0 && (
              <span className="font-mono text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                高亮词={searchTokens.join(' / ')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Clean 4-column Summary Strip (reflecting filtered slice) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-4">
          <div className="text-xs text-slate-500">超卖爆款追单信号</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-rose-700">
              {counts.hot} 款
            </span>
            <span className="text-xs text-slate-500">售罄率 ≥ 78%</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-4">
          <div className="text-xs text-slate-500">黄金尺码/规格断码预警</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-amber-700">
              {counts.sizeOut} 款
            </span>
            <span className="text-xs text-slate-500">局部 DOS &lt; 0.5 天</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-4">
          <div className="text-xs text-slate-500">滞销及时刹车指令</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {counts.brake} 款
            </span>
            <span className="text-xs text-slate-500">截断后续备料</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-xl p-4">
          <div className="text-xs text-slate-500">当前筛选组 DOS 均值</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono tabular-nums text-teal-800">
              {counts.avgDos} 天
            </span>
            <span className="text-xs text-slate-500">样本 {counts.total} 款</span>
          </div>
        </div>
      </div>

      {viewMode === 'charts' ? (
        <RadarAnalyticsCharts
          skus={skus}
          filteredSkus={filtered.map((item) => item.sku)}
          activeCategory={selectedCategories.length === 1 ? selectedCategories[0] : 'all'}
          activeLifecycle={selectedLifecycles.length === 1 ? selectedLifecycles[0] : 'all'}
          onSelectCategory={(cat) =>
            setSelectedCategories(cat === 'all' ? [] : [cat])
          }
          onSelectLifecycle={(stage) =>
            setSelectedLifecycles(stage === 'all' ? [] : [stage])
          }
        />
      ) : (
        <>
          {/* Quadrant Scatter Radar + Selected SKU Size/Velocity Slice */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Scatter Quadrant */}
        <div className="lg:col-span-6 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                SKU 售罄率（STR）× 动态可售天数（DOS）四象限雷达
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                匹配当前筛选条件的 SKU 高亮显示，未匹配项自动淡出作为背景参照
              </p>
            </div>
          </div>

          <svg
            viewBox="0 0 460 220"
            className="w-full h-56 select-none"
            role="img"
            aria-label="售罄率与可售天数散点图"
          >
            {/* Axes */}
            <line x1="48" y1="18" x2="48" y2="188" stroke="#CBD5E1" strokeWidth="1" />
            <line x1="48" y1="188" x2="438" y2="188" stroke="#CBD5E1" strokeWidth="1" />

            {/* Threshold Guides: STR = 70%, DOS = 10d */}
            <line
              x1={48 + 0.7 * 380}
              y1="18"
              x2={48 + 0.7 * 380}
              y2="188"
              stroke="#E2E8F0"
              strokeDasharray="4 4"
            />
            <line
              x1="48"
              y1={188 - (10 / 40) * 165}
              x2="438"
              y2={188 - (10 / 40) * 165}
              stroke="#E2E8F0"
              strokeDasharray="4 4"
            />

            {/* Quadrant Highlights */}
            <rect
              x={48 + 0.7 * 380}
              y={188 - (10 / 40) * 165}
              width={0.3 * 380}
              height={(10 / 40) * 165}
              fill="#E11D48"
              fillOpacity={0.04}
            />
            <text x={320} y={178} className="fill-rose-700 text-[10px]">
              爆款极速追单区
            </text>
            <text x={58} y={32} className="fill-slate-500 text-[10px]">
              滞销刹车截断区
            </text>

            {/* Axis Labels */}
            <text x="240" y="210" textAnchor="middle" className="fill-slate-500 text-[10px]">
              实时售罄率 STR (%)
            </text>
            <text
              x="16"
              y="105"
              textAnchor="middle"
              transform="rotate(-90 16 105)"
              className="fill-slate-500 text-[10px]"
            >
              DOS (天)
            </text>

            {enriched.map(({ sku, metrics }) => {
              const cx = 48 + (Math.min(98, metrics.str) / 100) * 380;
              const cy = 188 - (Math.min(38, metrics.dos) / 40) * 165;
              const isMatched = filteredIdSet.has(sku.id);
              const isSel = selected?.sku.id === sku.id;
              const fill =
                sku.signal === 'hot'
                  ? '#BE123C'
                  : sku.signal === 'size_out'
                    ? '#D97706'
                    : sku.signal === 'brake'
                      ? '#475569'
                      : '#0F766E';
              return (
                <g
                  key={sku.id}
                  onClick={() => setSelectedSkuId(sku.id)}
                  className="cursor-pointer"
                  opacity={isMatched ? 1 : 0.2}
                >
                  {isSel && isMatched && (
                    <circle cx={cx} cy={cy} r={11} fill={fill} fillOpacity={0.16} />
                  )}
                  <circle cx={cx} cy={cy} r={isSel ? 6 : 4.5} fill={fill} />
                  {isMatched && (
                    <text
                      x={cx + 8}
                      y={cy + 3}
                      className="fill-slate-700 text-[9px] font-mono"
                    >
                      {sku.skuCode.slice(-4)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected SKU Detail Slice */}
        {selected && (
          <div className="lg:col-span-6 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 font-mono">
                    <HighlightText text={selected.sku.skuCode} tokens={searchTokens} /> ·{' '}
                    <HighlightText text={selected.sku.categoryGroup} tokens={searchTokens} /> ·{' '}
                    <HighlightText text={selected.sku.lifecycleStage} tokens={searchTokens} /> ·{' '}
                    <HighlightText text={selected.sku.channel} tokens={searchTokens} />
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    <HighlightText text={selected.sku.name} tokens={searchTokens} />
                  </h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                    SIGNAL_META[selected.sku.signal].colorClass
                  }`}
                >
                  {SIGNAL_META[selected.sku.signal].icon}
                  {SIGNAL_META[selected.sku.signal].label}
                </span>
              </div>

              {/* 24h Hourly Flow Sparkbar */}
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>近 24 小时终端 POS 出库脉冲（每 2 小时切片）</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    EMA 日流速 {selected.sku.dailyVelocityEMA} 件/天
                  </span>
                </div>
                <div className="grid grid-cols-12 gap-1.5 items-end h-16 pt-2">
                  {selected.sku.hourlyVelocity.map((v, i) => (
                    <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className={`w-full rounded-xs ${
                          selected.sku.signal === 'brake' ? 'bg-slate-400' : 'bg-teal-700/80'
                        }`}
                        style={{ height: `${Math.max(12, (v / velMax) * 100)}%` }}
                        title={`时段 ${i + 1}: ${v} 件`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Size-Level Heatmap Slice */}
              <div className="mt-4 pt-3 border-t border-slate-100">
                <div className="text-xs text-slate-500 mb-2">
                  分尺码/规格库存健康度与断码扫描
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {selected.sku.sizes.map((sz) => {
                    const tone =
                      sz.status === 'out'
                        ? 'bg-rose-50/80 border-rose-200 text-rose-800'
                        : sz.status === 'low'
                          ? 'bg-amber-50/70 border-amber-200 text-amber-800'
                          : sz.status === 'overstock'
                            ? 'bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-emerald-50/60 border-emerald-200 text-emerald-800';
                    const stateLabel =
                      sz.status === 'out'
                        ? '断码告急'
                        : sz.status === 'low'
                          ? '偏低'
                          : sz.status === 'overstock'
                            ? '积压'
                            : '充足';
                    return (
                      <div key={sz.size} className={`p-2 rounded-lg border text-xs ${tone}`}>
                        <div className="flex items-center justify-between font-medium">
                          <span>{sz.size}</span>
                          <span>{stateLabel}</span>
                        </div>
                        <div className="mt-1 font-mono tabular-nums text-[11px]">
                          {sz.onHand}件 · {sz.dos}天
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                建议追单/调节量：
                <strong className="font-mono text-slate-900">{selected.metrics.chaseQty}</strong> 件
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTriggerAction(selected.sku.id, 'dual_track')}
                  className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap"
                >
                  前往双轨调拨/追单
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerAction(selected.sku.id, 'ai_advisor')}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  AI 专项问诊
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dense Multi-Dimension Table */}
      <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-2.5 px-4">款号 / 商品名称</th>
                <th className="py-2.5 px-3">品类</th>
                <th className="py-2.5 px-3">生命周期阶段</th>
                <th className="py-2.5 px-3">主渠道</th>
                <th className="py-2.5 px-3 text-right">日均流速</th>
                <th className="py-2.5 px-3 text-right">实时售罄率</th>
                <th className="py-2.5 px-3 text-right">现货 / 在途</th>
                <th className="py-2.5 px-3 text-right">动态 DOS</th>
                <th className="py-2.5 px-3">感知状态</th>
                <th className="py-2.5 px-4 text-right">建议动作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    <div>当前品类、生命周期与搜索组合下暂无匹配的 SKU 记录。</div>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      清除全部筛选条件
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map(({ sku, metrics }) => {
                  const meta = SIGNAL_META[sku.signal];
                  const isRowSel = selected?.sku.id === sku.id;
                  return (
                    <tr
                      key={sku.id}
                      onClick={() => setSelectedSkuId(sku.id)}
                      className={`cursor-pointer transition-colors ${
                        isRowSel ? 'bg-teal-50/40' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">
                          <HighlightText text={sku.name} tokens={searchTokens} />
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          <HighlightText text={sku.skuCode} tokens={searchTokens} /> ·{' '}
                          <HighlightText text={sku.category} tokens={searchTokens} />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        <HighlightText text={sku.categoryGroup} tokens={searchTokens} />
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        <HighlightText text={sku.lifecycleStage} tokens={searchTokens} />
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        <HighlightText text={sku.channel} tokens={searchTokens} />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                        {sku.dailyVelocityEMA} 件/天
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {metrics.str}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {sku.onHandQty} / {sku.inTransitQty}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                          metrics.dos < 2.5
                            ? 'text-rose-700'
                            : metrics.dos > 25
                              ? 'text-slate-500'
                              : 'text-slate-900'
                        }`}
                      >
                        {metrics.dos} 天
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${meta.colorClass}`}>
                          {meta.icon}
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <span className="font-mono text-teal-800">
                          {sku.signal === 'brake'
                            ? '截断在制备料'
                            : metrics.chaseQty > 0
                              ? `追单 ${metrics.chaseQty} 件`
                              : '维持监测'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

