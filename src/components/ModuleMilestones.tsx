import React, { useState } from 'react';
import { MilestoneBatch } from '../types/qr';
import { AlertOctagon, CheckCircle2, Clock, ArrowRight } from 'lucide-react';

interface ModuleMilestonesProps {
  milestones: MilestoneBatch[];
  onResolveException: (batchId: string, actionNote: string) => void;
}

export const ModuleMilestones: React.FC<ModuleMilestonesProps> = ({
  milestones,
  onResolveException,
}) => {
  const [filterRedOnly, setFilterRedOnly] = useState(false);

  const redLightCount = milestones.filter((m) => m.redLightAlert && !m.resolvedAction).length;
  const visible = filterRedOnly ? milestones.filter((m) => m.redLightAlert) : milestones;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            06. 关键节点里程碑与异常红灯追踪器
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            裁剪 · 上线 · 质检 · 出厂四大核心节点超时预警与异常驱动审批
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            任一核心工序滞留超过 4 小时自动亮起红灯，集中调度精力处理高风险急单瓶颈。
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setFilterRedOnly(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              !filterRedOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            全部排产批次 ({milestones.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterRedOnly(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filterRedOnly ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            红灯异常队列 ({redLightCount})
          </button>
        </div>
      </div>

      {/* Summary Alert Strip */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AlertOctagon
            className={`w-5 h-5 shrink-0 ${redLightCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}
          />
          <div className="text-xs sm:text-sm text-slate-700">
            {redLightCount > 0 ? (
              <span>
                当前有 <strong className="font-mono text-rose-700">{redLightCount}</strong> 笔翻单批次触发「超时 &gt; 4h 红灯」，请优先批示加开夜班或分流质检工位。
              </span>
            ) : (
              <span>所有核心节点超时红灯已完成异常处置，全盘按短周期计划推进。</span>
            )}
          </div>
        </div>
        <span className="text-xs font-mono text-slate-500 shrink-0">
          红灯阈值：Delay &gt; 4.0h
        </span>
      </div>

      {/* Visualization 4a: 4-Stage Gantt Delay Distribution */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              四段式工序（裁剪 / 上线 / 质检 / 出厂）延误甘特对比轴
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              横向拆解各批次在四大关键工序的延误时长分布，红灯超 4 小时工序自动标红警示
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-600 shrink-0">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-teal-700 inline-block rounded-xs" />
              正常 / 已完成
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-amber-500 inline-block rounded-xs" />
              轻度延误 (≤4h)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-rose-600 inline-block rounded-xs" />
              红灯滞留 (&gt;4h)
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {milestones.map((batch) => (
            <div key={batch.id} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center text-xs">
              <div className="lg:col-span-3">
                <div className="font-mono font-medium text-slate-900">{batch.batchCode}</div>
                <div className="text-[11px] text-slate-500 truncate">{batch.factoryName}</div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-4 gap-1.5">
                {batch.stages.map((st) => {
                  const isRed = !batch.resolvedAction && (st.state === 'delayed' || st.delayHours > 4);
                  const isAmber = !isRed && !batch.resolvedAction && st.delayHours > 0;
                  const barBg = isRed
                    ? 'bg-rose-600/85 text-white'
                    : isAmber
                      ? 'bg-amber-500/85 text-white'
                      : st.state === 'completed' || batch.resolvedAction
                        ? 'bg-teal-700/85 text-white'
                        : 'bg-slate-200 text-slate-700';
                  return (
                    <div
                      key={st.key}
                      className={`px-2 py-1.5 rounded-sm flex items-center justify-between text-[11px] ${barBg}`}
                      title={`${st.label} · 计划 ${st.plannedAt} / 实际 ${st.actualOrEta}`}
                    >
                      <span className="truncate">{st.label}</span>
                      <span className="font-mono ml-1 shrink-0">
                        {st.delayHours > 0 ? `+${st.delayHours}h` : '准时'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="lg:col-span-2 text-right font-mono tabular-nums">
                {batch.resolvedAction ? (
                  <span className="text-emerald-700 font-medium">已平抑处置</span>
                ) : batch.maxDelayHours > 4 ? (
                  <span className="text-rose-700 font-semibold">峰值 +{batch.maxDelayHours}h</span>
                ) : (
                  <span className="text-slate-600">峰值 +{batch.maxDelayHours}h</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Milestone Batch Pipelines */}
      <div className="space-y-4">
        {visible.map((batch) => (
          <div
            key={batch.id}
            className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                  <span>{batch.batchCode}</span>
                  <span>·</span>
                  <span>{batch.skuCode}</span>
                  <span>·</span>
                  <span>{batch.factoryName}</span>
                  <span>·</span>
                  <span>{batch.qty} 件</span>
                </div>
                <h3 className="mt-1 text-base font-semibold text-slate-900">
                  {batch.skuName}
                </h3>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {batch.redLightAlert && !batch.resolvedAction ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                    <AlertOctagon className="w-4 h-4" />
                    红灯超时 +{batch.maxDelayHours}h
                  </span>
                ) : batch.resolvedAction ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    {batch.resolvedAction}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    节点履约正常
                  </span>
                )}
              </div>
            </div>

            {/* 4-Stage Visual Stepper */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {batch.stages.map((st, idx) => {
                const isDelayed = st.state === 'delayed' || st.delayHours > 4;
                const isDone = st.state === 'completed';
                const cardStyle = isDelayed && !batch.resolvedAction
                  ? 'border-rose-300 bg-rose-50/40'
                  : isDone
                    ? 'border-emerald-200 bg-emerald-50/30'
                    : 'border-slate-200 bg-slate-50/50';
                return (
                  <div key={st.key} className={`p-3.5 rounded-lg border ${cardStyle}`}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">
                        0{idx + 1}. {st.label}
                      </span>
                      {isDelayed && !batch.resolvedAction ? (
                        <span className="font-mono text-rose-700 font-medium">
                          +{st.delayHours}h
                        </span>
                      ) : isDone ? (
                        <span className="text-emerald-700 font-medium">已完成</span>
                      ) : st.state === 'in_progress' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Clock className="w-3 h-3" /> 进行中
                        </span>
                      ) : (
                        <span className="text-slate-400">待排入</span>
                      )}
                    </div>
                    <div className="mt-2 space-y-0.5 text-[11px] font-mono text-slate-500">
                      <div>计划：{st.plannedAt}</div>
                      <div className={isDelayed && !batch.resolvedAction ? 'text-rose-700 font-medium' : ''}>
                        实际/预估：{st.actualOrEta}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Exception-Driven Actions */}
            {batch.redLightAlert && !batch.resolvedAction && (
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  异常驱动审批队列：建议立即启动备用工位或空运干线接驳以追平 4 小时以上延误
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onResolveException(batch.id, '已批准并行分流至二线质检')
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    分流备用产线
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onResolveException(batch.id, '已下发加急催办与直发专车锁定')
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800 transition-colors whitespace-nowrap"
                  >
                    立即催办并锁专车
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
