export type ModuleId =
  | 'radar'
  | 'dual_track'
  | 'capacity'
  | 'milestones'
  | 'algebra'
  | 'cases'
  | 'review'
  | 'python_engine'
  | 'ai_advisor'
  | 'export_center'
  | 'knowledge';

export type SkuSignalStatus = 'hot' | 'size_out' | 'brake' | 'nominal';

export type SkuCategoryGroup = '外套' | '针织' | '连衣裙' | '裤装裙装' | '鞋履' | '短保饮品';

export type LifecycleStage = '新品试水期' | '爆款放量期' | '平销稳态期' | '衰退清尾期';

export interface SizeBreakdown {
  size: string;
  onHand: number;
  dailyVelocity: number;
  dos: number;
  status: 'ok' | 'low' | 'out' | 'overstock';
}

export interface SkuItem {
  id: string;
  skuCode: string;
  name: string;
  category: string;
  categoryGroup: SkuCategoryGroup;
  lifecycleStage: LifecycleStage;
  channel: '抖音直播' | '天猫旗舰' | '线下门店' | '全渠道';
  unitPrice: number;
  unitCost: number;
  soldQty: number;
  onHandQty: number;
  inTransitQty: number;
  wipQty: number;
  hourlyVelocity: number[]; // last 12 two-hour buckets
  dailyVelocityEMA: number;
  leadTimeDays: number;
  moq: number;
  pulseFactor: number; // promotional / trend multiplier
  signal: SkuSignalStatus;
  warehouseStocks: Record<string, number>; // warehouseId -> qty
  sizes: SizeBreakdown[];
  actionTaken?: string;
}

export interface WarehouseNode {
  id: string;
  name: string;
  region: string;
  avgOutboundHours: number;
}

export interface TransferProposal {
  id: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  qty: number;
  freightPerUnit: number;
  unitMargin: number;
  netGain: number;
  etaHours: number;
  status: 'pending' | 'approved' | 'dispatched';
}

export interface ChaseOrderProposal {
  id: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  targetFactoryId: string;
  targetFactoryName: string;
  suggestedQty: number;
  dynamicBuffer: number;
  currentDos: number;
  leadDays: number;
  fabricReadyPct: number;
  mode: 'micro_chase' | 'brake_cut';
  status: 'pending' | 'locked' | 'braked';
}

export interface FactoryDaySlot {
  dayOffset: number; // +1..+7
  label: string;
  availableHours: number;
  totalHours: number;
}

export interface FlexibleFactory {
  id: string;
  name: string;
  location: string;
  specialty: string;
  minBatchMoq: number;
  fastTurnHours: number;
  greigeFabricStockMeters: number;
  greigeFabricRequiredAlert: number;
  packagingBufferUnits: number;
  onTimeRate: number;
  slots7d: FactoryDaySlot[];
  available14dHours: number;
}

export type MilestoneStageKey = 'cutting' | 'sewing' | 'qc' | 'dispatch';

export interface MilestoneStage {
  key: MilestoneStageKey;
  label: string;
  plannedAt: string;
  actualOrEta: string;
  delayHours: number;
  state: 'completed' | 'in_progress' | 'delayed' | 'pending';
}

export interface MilestoneBatch {
  id: string;
  batchCode: string;
  skuCode: string;
  skuName: string;
  factoryName: string;
  qty: number;
  priority: 'urgent' | 'high' | 'normal';
  stages: MilestoneStage[];
  maxDelayHours: number;
  redLightAlert: boolean;
  resolvedAction?: string;
}

export interface CaseStudy {
  id: string;
  title: string;
  industry: string;
  triggerPain: string;
  qrMechanism: string;
  leadTimeBefore: string;
  leadTimeAfter: string;
  sellThroughLift: string;
  markdownReduction: string;
  recoveredGmv: string;
  simulationPreset: {
    dailyDemand: number;
    pulseFactor: number;
    qrLeadDays: number;
    mrpLeadDays: number;
    moq: number;
    safetyDays: number;
  };
  timelineSteps: { phase: string; mrpHours: number; qrHours: number }[];
}

export interface SimulationPoint {
  day: number;
  demand: number;
  qrInventory: number;
  mrpInventory: number;
  qrStockout: number;
  mrpStockout: number;
}

export interface SimulationSummary {
  points: SimulationPoint[];
  qrServiceLevel: number;
  mrpServiceLevel: number;
  qrAvgInventory: number;
  mrpAvgInventory: number;
  qrTurnoverDays: number;
  mrpTurnoverDays: number;
  recoveredSalesYuan: number;
  markdownSavedYuan: number;
}

export interface AiDiagnosisResponse {
  summary: string;
  riskAlerts: {
    category: string;
    targetName: string;
    impactDetail: string;
  }[];
  recommendations: {
    actionType: 'transfer' | 'chase' | 'brake' | 'expedite';
    skuCode: string;
    title: string;
    rationale: string;
    suggestedQty: number;
    expectedGain: string;
  }[];
  governanceNote: string;
}
