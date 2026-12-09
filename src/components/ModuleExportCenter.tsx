import React, { useMemo, useState } from 'react';
import { CASE_STUDIES } from '../data/qrDataset';
import {
  CaseStudy,
  ChaseOrderProposal,
  MilestoneBatch,
  SkuItem,
  TransferProposal,
} from '../types/qr';
import { evaluateSkuAlgebra, runShortCycleSimulation } from '../utils/qrMath';
import {
  Download,
  FileText,
  Printer,
  CheckSquare,
  FileJson,
  Eye,
} from 'lucide-react';

interface ModuleExportCenterProps {
  skus: SkuItem[];
  transfers: TransferProposal[];
  chaseOrders: ChaseOrderProposal[];
  milestones: MilestoneBatch[];
}

export const ModuleExportCenter: React.FC<ModuleExportCenterProps> = ({
  skus,
  transfers,
  chaseOrders,
  milestones,
}) => {
  const [activeDocTab, setActiveDocTab] = useState<'top20' | 'delays' | 'cases' | 'report'>('cases');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(CASE_STUDIES[0].id);
  const [reportViewStyle, setReportViewStyle] = useState<'formatted' | 'markdown'>('formatted');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const activeCase = useMemo(
    () => CASE_STUDIES.find((c) => c.id === selectedCaseId) ?? CASE_STUDIES[0],
    [selectedCaseId]
  );

  const activeCaseSim = useMemo(
    () =>
      runShortCycleSimulation({
        days: 21,
        baseDemand: activeCase.simulationPreset.dailyDemand,
        pulseFactor: activeCase.simulationPreset.pulseFactor,
        qrLeadDays: activeCase.simulationPreset.qrLeadDays,
        mrpLeadDays: activeCase.simulationPreset.mrpLeadDays,
        safetyDays: activeCase.simulationPreset.safetyDays,
        moq: activeCase.simulationPreset.moq,
        unitPrice: 349,
      }),
    [activeCase]
  );

  const urgentRows = useMemo(() => {
    const rows: {
      rank: number;
      type: string;
      code: string;
      title: string;
      qty: number;
      routeOrFactory: string;
      impact: string;
      status: string;
    }[] = [];

    transfers.forEach((t) => {
      rows.push({
        rank: 0,
        type: '内部闪电调拨',
        code: t.skuCode,
        title: t.skuName,
        qty: t.qty,
        routeOrFactory: `${t.fromWarehouseName} → ${t.toWarehouseName}`,
        impact: `净收益 +¥${t.netGain.toLocaleString()} (${t.etaHours}h达)`,
        status:
          t.status === 'pending'
            ? '待批示'
            : t.status === 'approved'
              ? '已批准'
              : '已发运',
      });
    });

    chaseOrders.forEach((c) => {
      rows.push({
        rank: 0,
        type: c.mode === 'micro_chase' ? '小批量滚动追单' : '滞销及时刹车',
        code: c.skuCode,
        title: c.skuName,
        qty: c.suggestedQty,
        routeOrFactory: c.targetFactoryName,
        impact: c.mode === 'micro_chase' ? `当前 DOS ${c.currentDos} 天` : '截断后续备料',
        status: c.status === 'pending' ? '待拍板' : c.status === 'locked' ? '已锁单' : '已刹车',
      });
    });

    skus.forEach((s) => {
      const m = evaluateSkuAlgebra(s);
      if (s.signal === 'hot' || s.signal === 'size_out') {
        rows.push({
          rank: 0,
          type: '终端断码补齐',
          code: s.skuCode,
          title: s.name,
          qty: m.chaseQty,
          routeOrFactory: `${s.channel} · 缺口补齐`,
          impact: `售罄率 ${m.str}% · DOS ${m.dos} 天`,
          status: '雷达预警',
        });
      }
    });

    return rows.slice(0, 20).map((r, i) => ({ ...r, rank: i + 1 }));
  }, [transfers, chaseOrders, skus]);

  // 6-Section Structured Case Report (Markdown)
  const caseMarkdownReport = useMemo(() => {
    const totalMrpH = activeCase.timelineSteps.reduce((s, t) => s + t.mrpHours, 0);
    const totalQrH = activeCase.timelineSteps.reduce((s, t) => s + t.qrHours, 0);
    const speedup = (totalMrpH / Math.max(1, totalQrH)).toFixed(1);
    const redBatches = milestones.filter((m) => m.redLightAlert);
    const totalTransferGain = transfers.reduce((acc, t) => acc + t.netGain, 0);

    return `# SwiftChain QR 实战案例快反时效复盘报告：${activeCase.title}

适用行业：${activeCase.industry} ｜ 报告生成时间：${new Date().toLocaleString('zh-CN')}

## 一、案例背景与核心业务痛点诊断
- **触发痛点**：${activeCase.triggerPain}
- **标杆结果**：交付周期从 **${activeCase.leadTimeBefore}** 压缩至 **${activeCase.leadTimeAfter}**，售罄率提升 **${activeCase.sellThroughLift}**，季末折扣率降低 **${activeCase.markdownReduction}**，累计挽回 GMV **${activeCase.recoveredGmv}**。

## 二、短周期参数基准与快反机制设计
- **核心响应机制**：${activeCase.qrMechanism}
- **基础配置向量**：日均基准需求 ${activeCase.simulationPreset.dailyDemand} 件/天 · 脉冲系数 ${activeCase.simulationPreset.pulseFactor}× · QR 交期 ${activeCase.simulationPreset.qrLeadDays} 天（对比 MRP ${activeCase.simulationPreset.mrpLeadDays} 天）· 最小起订量 MOQ ${activeCase.simulationPreset.moq} 件 · 安全缓冲 ${activeCase.simulationPreset.safetyDays} 天。

## 三、四段式全链路响应周期拆解
| 响应环节 | 传统 MRP 耗时 (h) | SwiftChain QR 耗时 (h) | 耗时压缩比 |
| --- | ---: | ---: | ---: |
${activeCase.timelineSteps
  .map(
    (s) =>
      `| ${s.phase} | ${s.mrpHours}h | ${s.qrHours}h | ${(s.mrpHours / Math.max(0.5, s.qrHours)).toFixed(1)}× |`
  )
  .join('\n')}
| **全链路合计** | **${totalMrpH}h** | **${totalQrH}h** | **${speedup}×** |

## 四、21 天库存演化与机会损失量化对比
- **现货满足率对比**：QR 模式 **${activeCaseSim.qrServiceLevel}%** vs 传统 MRP **${activeCaseSim.mrpServiceLevel}%**
- **库存周转天数对比**：QR 模式 **${activeCaseSim.qrTurnoverDays} 天** vs 传统 MRP **${activeCaseSim.mrpTurnoverDays} 天**
- **单款 21 天量化收益**：挽回缺货销售额 **¥${activeCaseSim.recoveredSalesYuan.toLocaleString()}**，减少季末打折折损 **¥${activeCaseSim.markdownSavedYuan.toLocaleString()}**。

## 五、Top 急单审批与节点红灯联动执行台账
- 当前调度池待拍板/已执行指令共计 **${urgentRows.length}** 项，其中跨仓闪电调拨预计净收益 **¥${totalTransferGain.toLocaleString()}**。
- 当前节点里程碑红灯（超时 > 4h）批次：**${redBatches.length}** 笔。
${urgentRows
  .slice(0, 6)
  .map((r) => `- #${String(r.rank).padStart(2, '0')} [${r.type}] ${r.code} ${r.title} · ${r.qty} 件（${r.impact} · ${r.status}）`)
  .join('\n')}

## 六、实施边界与快反治理落地建议
1. **信号去噪与起量确认**：直连终端 POS 与订单流，避免多级分销牛鞭效应放大脉冲噪声。
2. **推拉解耦与通用件前置**：通用坯布/标准包材提前按水位备货，色码装配严格由 72 小时终端动销拉动。
3. **滞销刹车与产能透明**：首周动销不及预期即果断截断未上线备料，同时锁定合作工厂 7/14 天机动工时并监控 4 小时超时红灯。
`;
  }, [activeCase, activeCaseSim, urgentRows, milestones, transfers]);

  const triggerDownload = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice(`已生成并下载文件：${filename}`);
  };

  const exportUrgentCsv = () => {
    const header = ['序号', '调度类型', '款号', '品名', '数量', '调拨路径/协作工厂', '量化影响', '审批状态'];
    const lines = urgentRows.map((r) =>
      [r.rank, r.type, r.code, r.title, r.qty, r.routeOrFactory, r.impact, r.status]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [header.join(','), ...lines].join('\n');
    triggerDownload('swiftchain_qr_top20_approvals.csv', csv, 'text/csv;charset=utf-8');
  };

  const downloadCaseRawCsv = (c: CaseStudy) => {
    const sim = runShortCycleSimulation({
      days: 21,
      baseDemand: c.simulationPreset.dailyDemand,
      pulseFactor: c.simulationPreset.pulseFactor,
      qrLeadDays: c.simulationPreset.qrLeadDays,
      mrpLeadDays: c.simulationPreset.mrpLeadDays,
      safetyDays: c.simulationPreset.safetyDays,
      moq: c.simulationPreset.moq,
      unitPrice: 349,
    });
    const metaSection = [
      ['案例编号', '案例标题', '所属行业', '日均需求', '脉冲系数', 'QR交期(天)', 'MRP交期(天)', 'MOQ', '安全天数'],
      [
        c.id,
        c.title,
        c.industry,
        c.simulationPreset.dailyDemand,
        c.simulationPreset.pulseFactor,
        c.simulationPreset.qrLeadDays,
        c.simulationPreset.mrpLeadDays,
        c.simulationPreset.moq,
        c.simulationPreset.safetyDays,
      ],
      [],
      ['天数(Day)', '终端需求(件)', 'QR期末库存(件)', 'MRP期末库存(件)', 'QR缺货(件)', 'MRP缺货(件)'],
      ...sim.points.map((p) => [p.day, p.demand, p.qrInventory, p.mrpInventory, p.qrStockout, p.mrpStockout]),
    ];
    const csv =
      '\uFEFF' +
      metaSection
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
    triggerDownload(`${c.id}_raw_data.csv`, csv, 'text/csv;charset=utf-8');
  };

  const downloadCaseRawJson = (c: CaseStudy) => {
    const sim = runShortCycleSimulation({
      days: 21,
      baseDemand: c.simulationPreset.dailyDemand,
      pulseFactor: c.simulationPreset.pulseFactor,
      qrLeadDays: c.simulationPreset.qrLeadDays,
      mrpLeadDays: c.simulationPreset.mrpLeadDays,
      safetyDays: c.simulationPreset.safetyDays,
      moq: c.simulationPreset.moq,
      unitPrice: 349,
    });
    const payload = {
      caseInfo: {
        id: c.id,
        title: c.title,
        industry: c.industry,
        triggerPain: c.triggerPain,
        qrMechanism: c.qrMechanism,
        leadTimeBefore: c.leadTimeBefore,
        leadTimeAfter: c.leadTimeAfter,
        sellThroughLift: c.sellThroughLift,
        markdownReduction: c.markdownReduction,
        recoveredGmv: c.recoveredGmv,
      },
      simulationPreset: c.simulationPreset,
      timelineSteps: c.timelineSteps,
      simulationSummary: {
        qrServiceLevel: sim.qrServiceLevel,
        mrpServiceLevel: sim.mrpServiceLevel,
        qrTurnoverDays: sim.qrTurnoverDays,
        mrpTurnoverDays: sim.mrpTurnoverDays,
        recoveredSalesYuan: sim.recoveredSalesYuan,
        markdownSavedYuan: sim.markdownSavedYuan,
      },
      dailySeries: sim.points,
    };
    triggerDownload(
      `${c.id}_raw_data.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const exportMarkdown = () => {
    triggerDownload(
      `${activeCase.id}_review_report.md`,
      caseMarkdownReport,
      'text/markdown;charset=utf-8'
    );
  };

  const exportPdfPrint = () => {
    setExportNotice('已调用系统打印视图，请在打印对话框中选择「另存为 PDF」。');
    window.print();
  };

  const totalMrpH = activeCase.timelineSteps.reduce((s, t) => s + t.mrpHours, 0);
  const totalQrH = activeCase.timelineSteps.reduce((s, t) => s + t.qrHours, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            10. 急单审批、调拨单与快反报告导出
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            六大案例原始数据下载、Top 20 急单清单与六章复盘报告中心
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            支持就六大实战案例逐一导出原始 CSV / JSON 数据集，并在线预览与导出结构化 6 章节快反复盘报告。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            onClick={exportUrgentCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            导出审批清单 CSV
          </button>
          <button
            type="button"
            onClick={exportMarkdown}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            导出案例报告 MD
          </button>
          <button
            type="button"
            onClick={exportPdfPrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            打印 / 另存 PDF
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-800 flex items-center gap-2 print:hidden">
          <CheckSquare className="w-4 h-4 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* Document Slice Switcher */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full overflow-x-auto print:hidden">
        {(
          [
            ['cases', '六大案例原始数据下载 (6)'],
            ['report', '六章节快反报告在线预览'],
            ['top20', `Top ${urgentRows.length} 急单/调拨审批清单`],
            ['delays', `节点延误台账 (${milestones.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveDocTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeDocTab === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: 6 Cases Raw Data Download Matrix */}
      {activeDocTab === 'cases' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {CASE_STUDIES.map((item, idx) => {
            const isSelected = item.id === activeCase.id;
            return (
              <div
                key={item.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between transition-colors ${
                  isSelected ? 'border-teal-700 ring-1 ring-teal-700/15' : 'border-slate-200/80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>0{idx + 1}. {item.industry}</span>
                    <span className="font-mono text-teal-800 font-medium">
                      {item.leadTimeBefore} → {item.leadTimeAfter}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-slate-900">{item.title}</h3>
                  <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
                    需求 {item.simulationPreset.dailyDemand} 件/天 · 脉冲 {item.simulationPreset.pulseFactor}× · MOQ {item.simulationPreset.moq}
                  </div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {item.triggerPain}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadCaseRawCsv(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    原始数据 CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadCaseRawJson(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    原始数据 JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCaseId(item.id);
                      setActiveDocTab('report');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-teal-800 rounded-md hover:bg-teal-900 transition-colors whitespace-nowrap ml-auto"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    预览报告
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: 6-Section Case Report Online Preview */}
      {activeDocTab === 'report' && (
        <div className="space-y-4">
          {/* Case Switcher & Preview Style Bar */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">切换报告案例：</span>
              <select
                value={selectedCaseId}
                onChange={(e) => setSelectedCaseId(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-teal-700"
              >
                {CASE_STUDIES.map((c, idx) => (
                  <option key={c.id} value={c.id}>
                    0{idx + 1}. {c.title}（{c.industry}）
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => downloadCaseRawCsv(activeCase)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100"
              >
                <Download className="w-3 h-3" />
                下载本案 CSV
              </button>
              <button
                type="button"
                onClick={() => downloadCaseRawJson(activeCase)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100"
              >
                <FileJson className="w-3 h-3" />
                下载本案 JSON
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
              <button
                type="button"
                onClick={() => setReportViewStyle('formatted')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  reportViewStyle === 'formatted'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                排版预览
              </button>
              <button
                type="button"
                onClick={() => setReportViewStyle('markdown')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  reportViewStyle === 'markdown'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Markdown 源码
              </button>
            </div>
          </div>

          {reportViewStyle === 'markdown' ? (
            <div className="bg-white border border-slate-200/80 rounded-xl p-6">
              <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
                {caseMarkdownReport}
              </pre>
            </div>
          ) : (
            <article className="bg-white border border-slate-200/80 rounded-xl p-6 sm:p-8 space-y-8">
              {/* Report Title */}
              <div className="border-b border-slate-200 pb-5">
                <div className="text-xs text-teal-800 font-medium">
                  SwiftChain QR 快反时效复盘报告 · {activeCase.industry}
                </div>
                <h3 className="mt-1 text-xl font-semibold text-slate-900">
                  {activeCase.title} — 六章节全链路分析与落地评估
                </h3>
                <div className="mt-2 text-xs text-slate-500 font-mono">
                  案例编号：{activeCase.id.toUpperCase()} · 报告章节：共 6 部分 · 数据基准：21 天短周期仿真
                </div>
              </div>

              {/* Section 1 */}
              <section className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  一、案例背景与核心业务痛点诊断
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {activeCase.triggerPain}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs">
                  <div>
                    <span className="text-slate-500">交付周期压缩</span>
                    <div className="mt-1 font-mono font-semibold text-teal-800">
                      {activeCase.leadTimeBefore} → {activeCase.leadTimeAfter}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">售罄率提升</span>
                    <div className="mt-1 font-mono font-semibold text-slate-900">
                      {activeCase.sellThroughLift}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">季末折扣降幅</span>
                    <div className="mt-1 font-mono font-semibold text-slate-900">
                      {activeCase.markdownReduction}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">累计挽回 GMV</span>
                    <div className="mt-1 font-mono font-semibold text-teal-800">
                      {activeCase.recoveredGmv}
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 2 */}
              <section className="space-y-2 pt-5 border-t border-slate-100">
                <h4 className="text-sm font-semibold text-slate-900">
                  二、短周期参数基准与快反机制设计
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {activeCase.qrMechanism}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-xs font-mono tabular-nums">
                  <div className="p-2.5 bg-slate-50 rounded-lg">
                    <div className="text-slate-500 font-sans">日均基准需求</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {activeCase.simulationPreset.dailyDemand} 件/天
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg">
                    <div className="text-slate-500 font-sans">脉冲系数 γ</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {activeCase.simulationPreset.pulseFactor}×
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg">
                    <div className="text-slate-500 font-sans">QR / MRP 交期</div>
                    <div className="mt-1 font-semibold text-teal-800">
                      {activeCase.simulationPreset.qrLeadDays}d / {activeCase.simulationPreset.mrpLeadDays}d
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg">
                    <div className="text-slate-500 font-sans">最小起订 MOQ</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {activeCase.simulationPreset.moq} 件
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 rounded-lg">
                    <div className="text-slate-500 font-sans">安全缓冲天数</div>
                    <div className="mt-1 font-semibold text-slate-900">
                      {activeCase.simulationPreset.safetyDays} 天
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 3 */}
              <section className="space-y-3 pt-5 border-t border-slate-100">
                <h4 className="text-sm font-semibold text-slate-900">
                  三、四段式全链路响应周期拆解
                </h4>
                <div className="overflow-x-auto border border-slate-100 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                        <th className="py-2 px-3">响应阶段</th>
                        <th className="py-2 px-3 text-right">传统 MRP 耗时</th>
                        <th className="py-2 px-3 text-right">SwiftChain QR 耗时</th>
                        <th className="py-2 px-3 text-right">提速倍数</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {activeCase.timelineSteps.map((st) => (
                        <tr key={st.phase}>
                          <td className="py-2 px-3 font-sans font-medium text-slate-900">{st.phase}</td>
                          <td className="py-2 px-3 text-right text-slate-500">{st.mrpHours}h</td>
                          <td className="py-2 px-3 text-right font-semibold text-teal-800">{st.qrHours}h</td>
                          <td className="py-2 px-3 text-right text-slate-700">
                            {(st.mrpHours / Math.max(0.5, st.qrHours)).toFixed(1)}×
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50/70 font-semibold">
                        <td className="py-2 px-3 font-sans text-slate-900">全链路合计</td>
                        <td className="py-2 px-3 text-right text-slate-600">{totalMrpH}h</td>
                        <td className="py-2 px-3 text-right text-teal-800">{totalQrH}h</td>
                        <td className="py-2 px-3 text-right text-slate-900">
                          {(totalMrpH / Math.max(1, totalQrH)).toFixed(1)}×
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 4 */}
              <section className="space-y-3 pt-5 border-t border-slate-100">
                <h4 className="text-sm font-semibold text-slate-900">
                  四、21 天库存演化与机会损失量化对比
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500">QR 现货满足率</span>
                    <div className="mt-1 font-mono text-base font-semibold text-teal-800">
                      {activeCaseSim.qrServiceLevel}%
                    </div>
                    <span className="text-slate-400">MRP {activeCaseSim.mrpServiceLevel}%</span>
                  </div>
                  <div>
                    <span className="text-slate-500">QR 平均周转天数</span>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-900">
                      {activeCaseSim.qrTurnoverDays} 天
                    </div>
                    <span className="text-slate-400">MRP {activeCaseSim.mrpTurnoverDays} 天</span>
                  </div>
                  <div>
                    <span className="text-slate-500">挽回缺货销售额</span>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-900">
                      ¥{activeCaseSim.recoveredSalesYuan.toLocaleString()}
                    </div>
                    <span className="text-slate-400">21 天单款仿真收益</span>
                  </div>
                  <div>
                    <span className="text-slate-500">减少季末打折损失</span>
                    <div className="mt-1 font-mono text-base font-semibold text-slate-900">
                      ¥{activeCaseSim.markdownSavedYuan.toLocaleString()}
                    </div>
                    <span className="text-slate-400">降低尾货积压折损</span>
                  </div>
                </div>
              </section>

              {/* Section 5 */}
              <section className="space-y-3 pt-5 border-t border-slate-100">
                <h4 className="text-sm font-semibold text-slate-900">
                  五、Top 急单审批与节点红灯联动执行摘要
                </h4>
                <p className="text-xs text-slate-600">
                  当前平台待批示/已锁单急单及调拨共计 {urgentRows.length} 项，其中重点优先调度序列如下：
                </p>
                <div className="overflow-x-auto border border-slate-100 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                        <th className="py-2 px-3">序号</th>
                        <th className="py-2 px-3">类型</th>
                        <th className="py-2 px-3">款号与品名</th>
                        <th className="py-2 px-3 text-right">件数</th>
                        <th className="py-2 px-3">量化影响</th>
                        <th className="py-2 px-3 text-right">状态</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {urgentRows.slice(0, 5).map((r) => (
                        <tr key={`${r.rank}-${r.code}`}>
                          <td className="py-2 px-3 font-mono text-slate-500">#{String(r.rank).padStart(2, '0')}</td>
                          <td className="py-2 px-3 text-slate-800">{r.type}</td>
                          <td className="py-2 px-3">
                            <span className="font-mono text-slate-500 mr-1.5">{r.code}</span>
                            <span className="text-slate-900">{r.title}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{r.qty}</td>
                          <td className="py-2 px-3 text-teal-800 font-mono">{r.impact}</td>
                          <td className="py-2 px-3 text-right text-slate-700">{r.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 6 */}
              <section className="space-y-2 pt-5 border-t border-slate-100">
                <h4 className="text-sm font-semibold text-slate-900">
                  六、实施边界与快反治理落地建议
                </h4>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 list-disc pl-5">
                  <li>坚持终端 POS 直连流速感知，绕开层级订货放大噪声，确保在 48 小时起量窗口内锁定首轮翻单。</li>
                  <li>落实通用坯布推式备货与差异化色码拉式响应的解耦边界，单次滚动追单量严格按工厂 MOQ 对齐。</li>
                  <li>执行首周滞销果断刹车机制与 4 小时工序红灯异常驱动审批，避免低动销备料与节点延误吞噬快反收益。</li>
                </ul>
              </section>
            </article>
          )}
        </div>
      )}

      {/* Tab 3: Top 20 Urgent Approvals */}
      {activeDocTab === 'top20' && (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-4">序号</th>
                  <th className="py-2.5 px-3">调度类型</th>
                  <th className="py-2.5 px-3">SKU 与品名</th>
                  <th className="py-2.5 px-3 text-right">件数</th>
                  <th className="py-2.5 px-3">路径 / 工厂</th>
                  <th className="py-2.5 px-3">量化影响</th>
                  <th className="py-2.5 px-4 text-right">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {urgentRows.map((row) => (
                  <tr key={`${row.rank}-${row.code}`} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                      #{String(row.rank).padStart(2, '0')}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">{row.type}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">{row.title}</div>
                      <div className="text-[11px] font-mono text-slate-500">{row.code}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.qty.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{row.routeOrFactory}</td>
                    <td className="py-2.5 px-3 text-teal-800 font-mono">{row.impact}</td>
                    <td className="py-2.5 px-4 text-right font-medium text-slate-700">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Milestone Delay Ledger */}
      {activeDocTab === 'delays' && (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-4">排产批次</th>
                  <th className="py-2.5 px-3">款号与品名</th>
                  <th className="py-2.5 px-3">协作工厂</th>
                  <th className="py-2.5 px-3 text-right">最大延误</th>
                  <th className="py-2.5 px-4 text-right">异常处置结论</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {milestones.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-slate-900">{m.batchCode}</td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">{m.skuName}</div>
                      <div className="text-[11px] font-mono text-slate-500">{m.skuCode}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600">{m.factoryName}</td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                        m.maxDelayHours > 4 ? 'text-rose-700' : 'text-slate-700'
                      }`}
                    >
                      +{m.maxDelayHours}h
                    </td>
                    <td className="py-3 px-4 text-right text-slate-700">
                      {m.resolvedAction || (m.redLightAlert ? '红灯待批示' : '节点正常')}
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
