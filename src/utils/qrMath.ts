import { SimulationPoint, SimulationSummary, SkuItem } from '../types/qr';

/** 实时售罄率 STR = S_cum / (S_cum + I_onhand) */
export function calcSellThroughRate(soldQty: number, onHandQty: number): number {
  const total = soldQty + onHandQty;
  if (total <= 0) return 0;
  return Number(((soldQty / total) * 100).toFixed(1));
}

/** 指数移动平均流速 EMA */
export function calcDailyVelocityEMA(buckets: number[], alpha = 0.35): number {
  if (buckets.length === 0) return 0;
  let ema = buckets[0];
  for (let i = 1; i < buckets.length; i++) {
    ema = alpha * buckets[i] + (1 - alpha) * ema;
  }
  // 12 two-hour buckets represent 24h flow; convert avg bucket * 12 to daily run-rate
  return Math.max(1, Math.round(ema * 12));
}

/** 动态可售天数 DOS = (I_onhand + I_intransit) / v_EMA */
export function calcDynamicDOS(
  onHandQty: number,
  inTransitQty: number,
  dailyVelocity: number
): number {
  if (dailyVelocity <= 0) return 99.9;
  return Number(((onHandQty + inTransitQty) / dailyVelocity).toFixed(1));
}

/** 弹性缓冲水位 B_dyn = v_EMA * (L_QR + R_safe) * gamma_pulse */
export function calcElasticBuffer(
  dailyVelocity: number,
  leadTimeDays: number,
  safetyDays: number,
  pulseFactor: number
): number {
  return Math.round(dailyVelocity * (leadTimeDays + safetyDays) * pulseFactor);
}

/** 小批量滚动追单量 Q_chase = max(0, ceil_MOQ(B_dyn - (I_onhand + I_intransit + I_WIP))) */
export function calcMicroBatchChaseQty(
  bufferTarget: number,
  onHandQty: number,
  inTransitQty: number,
  wipQty: number,
  moq: number
): number {
  const netPosition = onHandQty + inTransitQty + wipQty;
  const rawGap = bufferTarget - netPosition;
  if (rawGap <= 0) return 0;
  const safeMoq = Math.max(1, moq);
  return Math.ceil(rawGap / safeMoq) * safeMoq;
}

/** 跨仓调拨单件净收益 = 吊牌边际毛利 - 跨仓干线运费 + 避免的季末折损 */
export function calcTransferNetMarginPerUnit(
  unitPrice: number,
  unitCost: number,
  freightPerUnit: number,
  expectedMarkdownLossRate = 0.32
): number {
  const normalMargin = unitPrice - unitCost;
  const avoidedMarkdownLoss = unitPrice * expectedMarkdownLossRate;
  return Number((normalMargin - freightPerUnit + avoidedMarkdownLoss).toFixed(1));
}

/** 获取单个 SKU 的核心代数计算快照 */
export function evaluateSkuAlgebra(sku: SkuItem, safetyDays = 2.0) {
  const str = calcSellThroughRate(sku.soldQty, sku.onHandQty);
  const dos = calcDynamicDOS(sku.onHandQty, sku.inTransitQty, sku.dailyVelocityEMA);
  const bufferTarget = calcElasticBuffer(
    sku.dailyVelocityEMA,
    sku.leadTimeDays,
    safetyDays,
    sku.pulseFactor
  );
  const chaseQty = calcMicroBatchChaseQty(
    bufferTarget,
    sku.onHandQty,
    sku.inTransitQty,
    sku.wipQty,
    sku.moq
  );
  return { str, dos, bufferTarget, chaseQty };
}

/** 模块 8 & 模块 1：对比传统长周期 MRP 与 SwiftChain QR 短周期滚动补货仿真 */
export function runShortCycleSimulation(params: {
  days?: number;
  baseDemand: number;
  pulseFactor: number;
  qrLeadDays: number;
  mrpLeadDays: number;
  safetyDays: number;
  moq: number;
  unitPrice?: number;
}): SimulationSummary {
  const days = params.days ?? 21;
  const unitPrice = params.unitPrice ?? 299;
  const initialStock = Math.round(params.baseDemand * 4.5);

  let qrStock = initialStock;
  let mrpStock = initialStock;
  const qrPipeline: { arrivalDay: number; qty: number }[] = [];
  const mrpPipeline: { arrivalDay: number; qty: number }[] = [];

  let qrTotalStockout = 0;
  let mrpTotalStockout = 0;
  let totalDemand = 0;
  let qrInvSum = 0;
  let mrpInvSum = 0;

  const points: SimulationPoint[] = [];

  for (let d = 1; d <= days; d++) {
    // Receive arrivals
    for (const order of qrPipeline) {
      if (order.arrivalDay === d) qrStock += order.qty;
    }
    for (const order of mrpPipeline) {
      if (order.arrivalDay === d) mrpStock += order.qty;
    }

    // Demand pulse on days 6-11 (promotion / viral surge)
    const wave =
      d >= 6 && d <= 11
        ? params.pulseFactor
        : d >= 12 && d <= 15
          ? 1 + (params.pulseFactor - 1) * 0.35
          : 0.92 + ((d % 4) - 1.5) * 0.06;

    const demand = Math.max(10, Math.round(params.baseDemand * wave));
    totalDemand += demand;

    // QR fulfillment
    const qrSold = Math.min(qrStock, demand);
    const qrStockout = demand - qrSold;
    qrStock -= qrSold;
    qrTotalStockout += qrStockout;
    qrInvSum += qrStock;

    // MRP fulfillment
    const mrpSold = Math.min(mrpStock, demand);
    const mrpStockout = demand - mrpSold;
    mrpStock -= mrpSold;
    mrpTotalStockout += mrpStockout;
    mrpInvSum += mrpStock;

    // QR triggers micro-batch daily based on dynamic EMA + pulse
    const qrInTransit = qrPipeline
      .filter((o) => o.arrivalDay > d)
      .reduce((acc, o) => acc + o.qty, 0);
    const qrBuffer = calcElasticBuffer(demand, params.qrLeadDays, params.safetyDays, 1.05);
    const qrOrder = calcMicroBatchChaseQty(qrBuffer, qrStock, qrInTransit, 0, params.moq);
    if (qrOrder > 0) {
      qrPipeline.push({ arrivalDay: d + Math.max(1, Math.round(params.qrLeadDays)), qty: qrOrder });
    }

    // MRP triggers only once per week with rigid forecast & large MOQ
    const mrpInTransit = mrpPipeline
      .filter((o) => o.arrivalDay > d)
      .reduce((acc, o) => acc + o.qty, 0);
    if (d % 7 === 1) {
      const mrpTarget = Math.round(params.baseDemand * (params.mrpLeadDays + 5));
      const mrpGap = mrpTarget - (mrpStock + mrpInTransit);
      if (mrpGap > 0) {
        const mrpMoq = Math.max(params.moq * 4, 400);
        const qty = Math.ceil(mrpGap / mrpMoq) * mrpMoq;
        mrpPipeline.push({
          arrivalDay: d + Math.max(4, Math.round(params.mrpLeadDays)),
          qty,
        });
      }
    }

    points.push({
      day: d,
      demand,
      qrInventory: qrStock,
      mrpInventory: mrpStock,
      qrStockout,
      mrpStockout,
    });
  }

  const qrServiceLevel = Number((((totalDemand - qrTotalStockout) / totalDemand) * 100).toFixed(1));
  const mrpServiceLevel = Number((((totalDemand - mrpTotalStockout) / totalDemand) * 100).toFixed(1));
  const qrAvgInventory = Math.round(qrInvSum / days);
  const mrpAvgInventory = Math.round(mrpInvSum / days);
  const avgDailyDemand = totalDemand / days;
  const qrTurnoverDays = Number((qrAvgInventory / avgDailyDemand).toFixed(1));
  const mrpTurnoverDays = Number((mrpAvgInventory / avgDailyDemand).toFixed(1));

  const recoveredUnits = Math.max(0, mrpTotalStockout - qrTotalStockout);
  const recoveredSalesYuan = Math.round(recoveredUnits * unitPrice);
  const endOverstockDiff = Math.max(0, points[points.length - 1].mrpInventory - points[points.length - 1].qrInventory);
  const markdownSavedYuan = Math.round(endOverstockDiff * unitPrice * 0.35);

  return {
    points,
    qrServiceLevel,
    mrpServiceLevel,
    qrAvgInventory,
    mrpAvgInventory,
    qrTurnoverDays,
    mrpTurnoverDays,
    recoveredSalesYuan,
    markdownSavedYuan,
  };
}
