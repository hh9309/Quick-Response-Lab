import React, { useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BookOpen,
  Calculator,
  Clock3,
  Cpu,
  Download,
  Factory,
  FolderKanban,
  Menu,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  INITIAL_CHASE_ORDERS,
  INITIAL_FACTORIES,
  INITIAL_MILESTONES,
  INITIAL_SKUS,
  INITIAL_TRANSFERS,
} from './data/qrDataset';
import {
  AiDiagnosisResponse,
  CaseStudy,
  ChaseOrderProposal,
  FlexibleFactory,
  MilestoneBatch,
  ModuleId,
  SkuItem,
  TransferProposal,
} from './types/qr';
import { calcDailyVelocityEMA, calcSellThroughRate, calcDynamicDOS } from './utils/qrMath';
import { ModuleAlgebra } from './components/ModuleAlgebra';
import { ModuleCases } from './components/ModuleCases';
import { ModuleRadar } from './components/ModuleRadar';
import { ModuleDualTrack } from './components/ModuleDualTrack';
import { ModuleCapacity } from './components/ModuleCapacity';
import { ModuleMilestones } from './components/ModuleMilestones';
import { ModuleReview } from './components/ModuleReview';
import { ModulePythonEngine } from './components/ModulePythonEngine';
import { ModuleAIAdvisor } from './components/ModuleAIAdvisor';
import { ModuleExportCenter } from './components/ModuleExportCenter';
import { ModuleKnowledge } from './components/ModuleKnowledge';

interface NavGroup {
  groupLabel: string;
  items: { id: ModuleId; index: string; title: string; icon: React.ReactNode }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupLabel: '感知与双轨调度',
    items: [
      { id: 'radar', index: '03', title: '售罄预警雷达', icon: <Activity className="w-4 h-4" /> },
      { id: 'dual_track', index: '04', title: '双轨敏捷补货', icon: <ArrowLeftRight className="w-4 h-4" /> },
      { id: 'capacity', index: '05', title: '柔性产能门户', icon: <Factory className="w-4 h-4" /> },
      { id: 'milestones', index: '06', title: '节点红灯追踪', icon: <Clock3 className="w-4 h-4" /> },
    ],
  },
  {
    groupLabel: '模型、案例与复盘',
    items: [
      { id: 'algebra', index: '01', title: '快反代数模型', icon: <Calculator className="w-4 h-4" /> },
      { id: 'cases', index: '02', title: '六大实战案例', icon: <FolderKanban className="w-4 h-4" /> },
      { id: 'review', index: '07', title: '时效损失复盘', icon: <TrendingUp className="w-4 h-4" /> },
    ],
  },
  {
    groupLabel: '仿真、问诊与导出',
    items: [
      { id: 'python_engine', index: '08', title: 'Python 仿真引擎', icon: <Cpu className="w-4 h-4" /> },
      { id: 'ai_advisor', index: '09', title: 'AI 问诊调度', icon: <Sparkles className="w-4 h-4" /> },
      { id: 'export_center', index: '10', title: '审批与报告导出', icon: <Download className="w-4 h-4" /> },
    ],
  },
  {
    groupLabel: '方法论底座',
    items: [
      { id: 'knowledge', index: '11', title: 'QR 知识导引', icon: <BookOpen className="w-4 h-4" /> },
    ],
  },
];

const MODULE_TITLES: Record<ModuleId, string> = {
  algebra: '01. 快反代数与短周期补货模型引擎',
  cases: '02. 六大快速反应实战案例库',
  radar: '03. 高频销售感知与售罄预警雷达',
  dual_track: '04. 双轨敏捷补货与跨仓调拨引擎',
  capacity: '05. 柔性产能与快速翻单协同门户',
  milestones: '06. 关键节点里程碑与异常红灯追踪器',
  review: '07. QR 全链路时效与机会损失复盘台',
  python_engine: '08. Python 短周期感知与快反仿真引擎',
  ai_advisor: '09. AI 爆款/滞销问诊与调度助手',
  export_center: '10. 急单审批、调拨单与快反报告导出',
  knowledge: '11. 快速反应（QR）与敏捷补货知识导引',
};

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('radar');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Shared live supply chain state across all 11 modules
  const [skus, setSkus] = useState<SkuItem[]>(INITIAL_SKUS);
  const [transfers, setTransfers] = useState<TransferProposal[]>(INITIAL_TRANSFERS);
  const [chaseOrders, setChaseOrders] = useState<ChaseOrderProposal[]>(INITIAL_CHASE_ORDERS);
  const [factories, setFactories] = useState<FlexibleFactory[]>(INITIAL_FACTORIES);
  const [milestones, setMilestones] = useState<MilestoneBatch[]>(INITIAL_MILESTONES);
  const [algebraPreset, setAlgebraPreset] = useState<CaseStudy['simulationPreset'] | undefined>(
    undefined
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Module 3: Inject live POS pulse
  const handleSimulatePulse = () => {
    setSkus((prev) =>
      prev.map((sku) => {
        const boost =
          sku.signal === 'hot'
            ? 1.15
            : sku.signal === 'size_out'
              ? 1.1
              : sku.signal === 'brake'
                ? 0.88
                : 1.02;
        const lastBucket = sku.hourlyVelocity[sku.hourlyVelocity.length - 1] || 10;
        const nextBucket = Math.max(1, Math.round(lastBucket * boost));
        const nextHourly = [...sku.hourlyVelocity.slice(1), nextBucket];
        const nextVel = calcDailyVelocityEMA(nextHourly);
        const deltaSold = Math.max(2, Math.round(nextBucket * 0.7));
        const nextOnHand = Math.max(15, sku.onHandQty - deltaSold);
        const ratio = sku.onHandQty > 0 ? nextOnHand / sku.onHandQty : 0;
        const nextWarehouseStocks = Object.fromEntries(
          Object.entries(sku.warehouseStocks).map(([whId, qty]) => [
            whId,
            Math.max(0, Math.round(qty * ratio)),
          ])
        );
        const nextSold = sku.soldQty + deltaSold;
        const str = calcSellThroughRate(nextSold, nextOnHand);
        const dos = calcDynamicDOS(nextOnHand, sku.inTransitQty, nextVel);
        const nextSignal =
          str >= 80 && dos < 2.5
            ? 'hot'
            : dos < 3.0
              ? 'size_out'
              : dos > 30
                ? 'brake'
                : 'nominal';
        return {
          ...sku,
          soldQty: nextSold,
          onHandQty: nextOnHand,
          warehouseStocks: nextWarehouseStocks,
          hourlyVelocity: nextHourly,
          dailyVelocityEMA: nextVel,
          signal: nextSignal,
        };
      })
    );
    notify('已同步新一轮终端 POS 与直播实时出库脉冲，EMA 流速与预警状态已重算。');
  };

  // Module 4 handlers (syncing transfer/chase/brake back to SKU radar inventory)
  const applyTransferToSkus = (
    skuList: SkuItem[],
    transfer: TransferProposal
  ): SkuItem[] =>
    skuList.map((sku) => {
      if (sku.id !== transfer.skuId && sku.skuCode !== transfer.skuCode) return sku;
      const fromAvail = sku.warehouseStocks[transfer.fromWarehouseId] ?? 0;
      const moved = Math.min(transfer.qty, fromAvail);
      return {
        ...sku,
        onHandQty: Math.max(0, sku.onHandQty - moved),
        inTransitQty: sku.inTransitQty + moved,
        warehouseStocks: {
          ...sku.warehouseStocks,
          [transfer.fromWarehouseId]: Math.max(0, fromAvail - moved),
        },
        actionTaken: `已调拨 ${moved} 件至 ${transfer.toWarehouseName}`,
      };
    });

  const applyChaseToSkus = (
    skuList: SkuItem[],
    order: ChaseOrderProposal
  ): SkuItem[] =>
    skuList.map((sku) => {
      if (sku.id !== order.skuId && sku.skuCode !== order.skuCode) return sku;
      if (order.mode === 'micro_chase') {
        return {
          ...sku,
          wipQty: sku.wipQty + order.suggestedQty,
          actionTaken: `已锁单追单 +${order.suggestedQty} 件`,
        };
      }
      return {
        ...sku,
        wipQty: Math.max(0, sku.wipQty - order.suggestedQty),
        actionTaken: `已滞销刹车截断 -${order.suggestedQty} 件`,
      };
    });

  const handleApproveTransfer = (id: string) => {
    const target = transfers.find((t) => t.id === id && t.status === 'pending');
    if (!target) return;
    setTransfers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'approved' } : t))
    );
    setSkus((prev) => applyTransferToSkus(prev, target));
    notify(`已签发 ${target.skuCode} 24 小时跨仓闪电调拨指令（${target.qty} 件），在途与分仓库存已同步更新。`);
  };

  const handleLockChaseOrder = (id: string) => {
    const target = chaseOrders.find((c) => c.id === id && c.status === 'pending');
    if (!target) return;
    setChaseOrders((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: 'locked' } : c))
    );
    setSkus((prev) => applyChaseToSkus(prev, target));
    notify(`已锁定 ${target.skuCode} 柔性产线排期（+${target.suggestedQty} 件），感知雷达在制库存已同步。`);
  };

  const handleBrakeOrder = (id: string) => {
    const target = chaseOrders.find((c) => c.id === id && c.status === 'pending');
    if (!target) return;
    setChaseOrders((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: 'braked' } : c))
    );
    setSkus((prev) => applyChaseToSkus(prev, target));
    notify(`已对 ${target.skuCode} 执行滞销及时刹车，未上线坯布与后续追单已截断。`);
  };

  const handleBatchApproveDualTrack = () => {
    const pendingTransfersList = transfers.filter((t) => t.status === 'pending');
    const pendingChaseList = chaseOrders.filter(
      (c) => c.status === 'pending' && c.mode === 'micro_chase'
    );
    if (pendingTransfersList.length === 0 && pendingChaseList.length === 0) {
      notify('当前暂无待审核的跨仓调拨与小批量追单指令。');
      return;
    }
    setTransfers((prev) =>
      prev.map((t) => (t.status === 'pending' ? { ...t, status: 'approved' } : t))
    );
    setChaseOrders((prev) =>
      prev.map((c) =>
        c.status === 'pending' && c.mode === 'micro_chase' ? { ...c, status: 'locked' } : c
      )
    );
    setSkus((prev) => {
      let updated = prev;
      for (const tr of pendingTransfersList) {
        updated = applyTransferToSkus(updated, tr);
      }
      for (const co of pendingChaseList) {
        updated = applyChaseToSkus(updated, co);
      }
      return updated;
    });
    notify(
      `已一键批量审核通过 ${pendingTransfersList.length} 笔跨仓调拨与 ${pendingChaseList.length} 笔小批量追单，感知雷达在途与在制库存已同步更新。`
    );
  };

  // Module 5 handler
  const handleReserveCapacity = (
    factoryId: string,
    dayOffset: number,
    hours: number,
    skuCode: string,
    qty: number
  ) => {
    setFactories((prev) =>
      prev.map((fac) => {
        if (fac.id !== factoryId) return fac;
        return {
          ...fac,
          available14dHours: Math.max(0, fac.available14dHours - hours),
          slots7d: fac.slots7d.map((s) =>
            s.dayOffset === dayOffset
              ? { ...s, availableHours: Math.max(0, s.availableHours - hours) }
              : s
          ),
        };
      })
    );
    notify(`已为 ${skuCode} 抢占 T+${dayOffset} 机动工时（${qty} 件极速翻单）。`);
  };

  // Module 6 handler
  const handleResolveException = (batchId: string, actionNote: string) => {
    setMilestones((prev) =>
      prev.map((m) =>
        m.id === batchId ? { ...m, resolvedAction: actionNote, redLightAlert: false } : m
      )
    );
    notify(`红灯异常批次已完成批示：${actionNote}`);
  };

  // Module 2 -> Module 1 preset loader
  const handleLoadCaseScenario = (
    preset: CaseStudy['simulationPreset'],
    title: string
  ) => {
    setAlgebraPreset(preset);
    setActiveModule('algebra');
    notify(`已载入实战案例「${title}」参数至快反代数引擎。`);
  };

  // Module 9 AI Recommendation One-Click Apply
  const handleApplyRecommendation = (
    rec: AiDiagnosisResponse['recommendations'][number]
  ): string => {
    if (rec.actionType === 'transfer') {
      const pending =
        transfers.find((t) => t.status === 'pending' && t.skuCode === rec.skuCode) ??
        transfers.find((t) => t.status === 'pending');
      if (pending) {
        handleApproveTransfer(pending.id);
        return `已批准调拨 ${pending.skuCode}`;
      }
      return '调拨队列已同步';
    }
    if (rec.actionType === 'chase') {
      const pending =
        chaseOrders.find(
          (c) => c.status === 'pending' && c.mode === 'micro_chase' && c.skuCode === rec.skuCode
        ) ?? chaseOrders.find((c) => c.status === 'pending' && c.mode === 'micro_chase');
      if (pending) {
        handleLockChaseOrder(pending.id);
        return `已锁单 ${pending.skuCode}`;
      }
      return '追单排产已同步';
    }
    if (rec.actionType === 'brake') {
      const pending =
        chaseOrders.find(
          (c) => c.status === 'pending' && c.mode === 'brake_cut' && c.skuCode === rec.skuCode
        ) ?? chaseOrders.find((c) => c.status === 'pending' && c.mode === 'brake_cut');
      if (pending) {
        handleBrakeOrder(pending.id);
        return `已刹车 ${pending.skuCode}`;
      }
      return '滞销刹车已执行';
    }
    const red =
      milestones.find(
        (m) =>
          m.redLightAlert &&
          !m.resolvedAction &&
          (m.batchCode === rec.skuCode || m.skuCode === rec.skuCode)
      ) ?? milestones.find((m) => m.redLightAlert && !m.resolvedAction);
    if (red) {
      handleResolveException(red.id, 'AI 协同催办与备用工位分流');
      return `已处置 ${red.batchCode}`;
    }
    return '节点状态已更新';
  };

  const selectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FA] text-slate-900">
      {/* Three-Zone Top Header Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between gap-8 print:hidden">
        {/* Zone 1: Brand Wordmark (single line, no clutter) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((o) => !o)}
            className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
            aria-label="展开模块导航"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => selectModule('radar')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SwiftChain QR
          </button>
        </div>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => selectModule('radar')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              activeModule === 'radar' ? 'text-teal-800 border-teal-700' : 'border-transparent'
            }`}
          >
            感知雷达
          </button>
          <button
            type="button"
            onClick={() => selectModule('dual_track')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              activeModule === 'dual_track' ? 'text-teal-800 border-teal-700' : 'border-transparent'
            }`}
          >
            双轨补货
          </button>
          <button
            type="button"
            onClick={() => selectModule('capacity')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              activeModule === 'capacity' ? 'text-teal-800 border-teal-700' : 'border-transparent'
            }`}
          >
            柔性产能
          </button>
          <button
            type="button"
            onClick={() => selectModule('ai_advisor')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              activeModule === 'ai_advisor' ? 'text-teal-800 border-teal-700' : 'border-transparent'
            }`}
          >
            AI 问诊
          </button>
          <button
            type="button"
            onClick={() => selectModule('knowledge')}
            className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
              activeModule === 'knowledge' ? 'text-teal-800 border-teal-700' : 'border-transparent'
            }`}
          >
            知识导引
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => selectModule('export_center')}
            className="px-3.5 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap shrink-0"
          >
            导出审批清单
          </button>
        </div>
      </header>

      {/* Main Workspace Canvas: 256px Sidebar + Main Viewport */}
      <div className="flex-1 flex relative">
        {/* Left Sidebar Navigation */}
        <aside
          className={`${
            mobileNavOpen ? 'fixed inset-y-14 left-0 z-20 block' : 'hidden'
          } lg:block w-64 shrink-0 bg-white border-r border-slate-200/80 overflow-y-auto print:hidden`}
        >
          <div className="p-4 space-y-6">
            {NAV_GROUPS.map((group) => (
              <div key={group.groupLabel}>
                <div className="px-3 mb-2 text-[11px] font-medium text-slate-400">
                  {group.groupLabel}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = activeModule === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectModule(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs rounded-lg transition-colors text-left ${
                          isActive
                            ? 'bg-teal-50/80 text-teal-900 font-semibold'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                        }`}
                      >
                        <span className={isActive ? 'text-teal-800' : 'text-slate-400'}>
                          {item.icon}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">{item.index}</span>
                        <span className="truncate">{item.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-5 sm:p-7 lg:p-8 max-w-[1320px]">
          {/* Contextual Breadcrumb */}
          <div className="mb-4 flex items-center justify-between gap-4 text-xs text-slate-500 print:hidden">
            <div>
              <span>SwiftChain QR</span>
              <span className="mx-2">/</span>
              <span className="text-slate-800 font-medium">{MODULE_TITLES[activeModule]}</span>
            </div>
          </div>

          {toastMessage && (
            <div className="mb-5 px-4 py-2.5 bg-white border border-teal-200 rounded-lg text-xs text-teal-900 shadow-xs flex items-center justify-between print:hidden">
              <span>{toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="text-slate-400 hover:text-slate-600 ml-4"
              >
                关闭
              </button>
            </div>
          )}

          {activeModule === 'algebra' && (
            <ModuleAlgebra
              initialPreset={algebraPreset}
              onJumpToModule={(id) => selectModule(id)}
            />
          )}
          {activeModule === 'cases' && (
            <ModuleCases onLoadScenario={handleLoadCaseScenario} />
          )}
          {activeModule === 'radar' && (
            <ModuleRadar
              skus={skus}
              onSimulatePulse={handleSimulatePulse}
              onTriggerAction={(_, targetModule) => selectModule(targetModule)}
            />
          )}
          {activeModule === 'dual_track' && (
            <ModuleDualTrack
              skus={skus}
              transfers={transfers}
              chaseOrders={chaseOrders}
              onApproveTransfer={handleApproveTransfer}
              onLockChaseOrder={handleLockChaseOrder}
              onBrakeOrder={handleBrakeOrder}
              onBatchApproveDualTrack={handleBatchApproveDualTrack}
            />
          )}
          {activeModule === 'capacity' && (
            <ModuleCapacity
              factories={factories}
              skus={skus}
              onReserveCapacity={handleReserveCapacity}
            />
          )}
          {activeModule === 'milestones' && (
            <ModuleMilestones
              milestones={milestones}
              onResolveException={handleResolveException}
            />
          )}
          {activeModule === 'review' && <ModuleReview />}
          {activeModule === 'python_engine' && <ModulePythonEngine />}
          {activeModule === 'ai_advisor' && (
            <ModuleAIAdvisor
              skus={skus}
              transfers={transfers}
              chaseOrders={chaseOrders}
              milestones={milestones}
              onApplyRecommendation={handleApplyRecommendation}
            />
          )}
          {activeModule === 'export_center' && (
            <ModuleExportCenter
              skus={skus}
              transfers={transfers}
              chaseOrders={chaseOrders}
              milestones={milestones}
            />
          )}
          {activeModule === 'knowledge' && <ModuleKnowledge />}
        </main>
      </div>
    </div>
  );
}
