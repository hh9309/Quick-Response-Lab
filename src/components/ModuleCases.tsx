import React, { useState } from 'react';
import { CASE_STUDIES } from '../data/qrDataset';
import { CaseStudy } from '../types/qr';
import { Play, CheckCircle2 } from 'lucide-react';

interface ModuleCasesProps {
  onLoadScenario: (preset: CaseStudy['simulationPreset'], title: string) => void;
}

export const ModuleCases: React.FC<ModuleCasesProps> = ({ onLoadScenario }) => {
  const [selectedId, setSelectedId] = useState<string>(CASE_STUDIES[0].id);
  const [loadedCaseId, setLoadedCaseId] = useState<string | null>(null);

  const activeCase = CASE_STUDIES.find((c) => c.id === selectedId) ?? CASE_STUDIES[0];
  const maxHours = Math.max(
    1,
    ...activeCase.timelineSteps.map((s) => Math.max(s.mrpHours, s.qrHours))
  );

  const handleLoad = (c: CaseStudy) => {
    setLoadedCaseId(c.id);
    onLoadScenario(c.simulationPreset, c.title);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            02. 六大快速反应实战案例库
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            典型快时尚、直播大促与短保场景快反切片
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            点击任意实战场景切片即可审阅全链路耗时压缩对比，并一键载入快反代数与仿真模型。
          </p>
        </div>
      </div>

      {/* 6 Sliced Case Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {CASE_STUDIES.map((item, idx) => {
          const isSelected = item.id === activeCase.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`text-left p-5 rounded-xl border transition-colors flex flex-col justify-between ${
                isSelected
                  ? 'bg-white border-teal-700 ring-1 ring-teal-700/20'
                  : 'bg-white border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>0{idx + 1}. {item.industry}</span>
                  <span className="font-mono text-teal-800 font-medium">
                    {item.leadTimeBefore} → {item.leadTimeAfter}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {item.triggerPain}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  售罄提升 <strong className="font-mono text-slate-900">{item.sellThroughLift}</strong>
                </span>
                <span className="text-slate-500">
                  挽回 GMV <strong className="font-mono text-teal-800">{item.recoveredGmv}</strong>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Case Deep Visualization Slice */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <div className="text-xs text-slate-500">
              实战场景拆解 · {activeCase.industry}
            </div>
            <h3 className="mt-1 text-xl font-semibold text-slate-900">
              {activeCase.title}
            </h3>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-500">核心业务痛点</div>
              <p className="mt-1 text-slate-700 leading-relaxed">{activeCase.triggerPain}</p>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">SwiftChain QR 响应机制</div>
              <p className="mt-1 text-slate-700 leading-relaxed">{activeCase.qrMechanism}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">交期压缩</div>
              <div className="mt-1 text-sm font-mono font-semibold text-teal-800">
                {activeCase.leadTimeAfter}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">折扣减少</div>
              <div className="mt-1 text-sm font-mono font-semibold text-slate-900">
                {activeCase.markdownReduction}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">挽回销售额</div>
              <div className="mt-1 text-sm font-mono font-semibold text-slate-900">
                {activeCase.recoveredGmv}
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleLoad(activeCase)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 transition-colors whitespace-nowrap"
            >
              {loadedCaseId === activeCase.id ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  已载入快反代数模型
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  载入该案例参数至代数模型
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-sm font-semibold text-slate-900">
                四段式响应周期小时级对比（传统计划模式 vs SwiftChain QR）
              </h4>
              <span className="text-xs text-slate-500 font-mono">单位：小时 (h)</span>
            </div>

            <div className="space-y-4">
              {activeCase.timelineSteps.map((step) => {
                const mrpPct = Math.max(4, (step.mrpHours / maxHours) * 100);
                const qrPct = Math.max(2, (step.qrHours / maxHours) * 100);
                return (
                  <div key={step.phase} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{step.phase}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        传统 {step.mrpHours}h / QR <strong className="text-teal-800">{step.qrHours}h</strong>
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-slate-300 rounded-sm"
                          style={{ width: `${mrpPct}%` }}
                        />
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-teal-700 rounded-sm"
                          style={{ width: `${qrPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              模型预设参数：日均需求 {activeCase.simulationPreset.dailyDemand} 件 · 脉冲系数{' '}
              {activeCase.simulationPreset.pulseFactor}× · MOQ {activeCase.simulationPreset.moq} 件
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
