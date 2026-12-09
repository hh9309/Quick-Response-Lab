import React, { useState } from 'react';

type SliceId = 'slice1' | 'slice2' | 'slice3' | 'slice4';

export const ModuleKnowledge: React.FC = () => {
  const [activeSlice, setActiveSlice] = useState<'all' | SliceId>('all');

  const showSlice = (id: SliceId) => activeSlice === 'all' || activeSlice === id;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            11. 快速反应（QR）与敏捷补货知识导引模块
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            四大快反方法论知识切片与双轨策略执行边界
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            系统沉淀短周期需求感知、推拉结合底座、全链路时效拆解及常见治理陷阱，指导一线精准调度。
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto shrink-0">
          {(
            [
              ['all', '全部四大切片'],
              ['slice1', '切片一 · 信号传导'],
              ['slice2', '切片二 · 双轨矩阵'],
              ['slice3', '切片三 · 时效拆解'],
              ['slice4', '切片四 · 治理陷阱'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveSlice(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeSlice === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 切片一：核心逻辑与信号传导机制 */}
      {showSlice('slice1') && (
        <section className="bg-white border border-slate-200/80 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-medium text-teal-800">知识切片一</span>
              <h3 className="text-lg font-semibold text-slate-900">
                核心逻辑与信号传导机制
              </h3>
            </div>
            <span className="text-xs text-slate-500">以快制变 · 遏制牛鞭效应</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-6 space-y-4 text-sm text-slate-700 leading-relaxed">
              <div>
                <h4 className="font-semibold text-slate-900">1. 以快制变而非以量压库</h4>
                <p className="mt-1 text-slate-600">
                  传统 MRP 依赖长周期预测与高安全库存缓冲不确定性；快速反应（QR）通过缩短信息传递、决策审批与制造周转时间，让补货节奏贴近真实终端消费流速。
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900">2. 遏制牛鞭效应</h4>
                <p className="mt-1 text-slate-600">
                  通过直连终端 POS 与订单流，绕开多级渠道层层放大与延迟的订货信号，区分真实爆款起量、短期促销脉冲与随机噪声。
                </p>
              </div>
            </div>

            {/* SVG Bullwhip vs Direct POS Signal Visualization */}
            <div className="lg:col-span-6 bg-slate-50/70 border border-slate-200/70 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-700 mb-3">
                信号传导对比切片：多级渠道牛鞭放大 vs 直连终端 POS 流速
              </div>
              <svg viewBox="0 0 460 150" className="w-full h-36" role="img" aria-label="牛鞭效应与直连POS信号对比图">
                {/* Traditional Bullwhip amplified wave */}
                <path
                  d="M 20 85 Q 55 75, 90 95 T 160 65 T 230 115 T 300 40 T 370 125 T 440 30"
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
                {/* Direct POS smoothed EMA wave */}
                <path
                  d="M 20 85 Q 90 80, 160 72 T 300 62 T 440 58"
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="2.5"
                />
                <text x="20" y="22" className="fill-slate-500 text-[10px]">
                  虚线：多级分销层级放大波动（牛鞭效应导致误判与积压）
                </text>
                <text x="20" y="140" className="fill-teal-800 text-[10px] font-medium">
                  实线：SwiftChain QR 直连 POS 真实消费流速（平稳追踪爆款起量）
                </text>
              </svg>
            </div>
          </div>
        </section>
      )}

      {/* 切片二：双轨补货策略与推拉快反底座 */}
      {showSlice('slice2') && (
        <section className="bg-white border border-slate-200/80 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-medium text-teal-800">知识切片二</span>
              <h3 className="text-lg font-semibold text-slate-900">
                双轨补货策略与推拉快反底座对比矩阵
              </h3>
            </div>
            <span className="text-xs text-slate-500">内部闪电调拨 · 小批量追单 · 推拉结合</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 bg-slate-50/70">
                  <th className="py-3 px-4 w-40">响应机制</th>
                  <th className="py-3 px-4">核心触发条件</th>
                  <th className="py-3 px-4">运作方式与周转特征</th>
                  <th className="py-3 px-4">适用场景与关键约束</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700 leading-relaxed">
                <tr>
                  <td className="py-3.5 px-4 font-semibold text-teal-800 align-top">
                    内部闪电调拨
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    区域/门店出现“A 仓滞销 + B 仓断码/缺货”
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    测算调拨运费与边际毛利后跨仓/跨店调货，零新增生产实现极速补齐
                  </td>
                  <td className="py-3.5 px-4 align-top text-slate-600">
                    适合多仓多店网络；需控制跨区物流成本与调拨频次
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-semibold text-teal-800 align-top">
                    小批量滚动追单
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    实时售罄超预期或可售天数跌破动态阈值
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    结合工厂最短交期按日/按周滚动下发小批量补货单，降低单次押注风险
                  </td>
                  <td className="py-3.5 px-4 align-top text-slate-600">
                    适合快反柔性产线；依赖通用坯布/辅料前置备货与起订量控制
                  </td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-semibold text-teal-800 align-top">
                    推拉结合底座
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    通用底料推式备货 + 差异化后道拉式响应
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    通用坯布、标准包材提前推式备货，染色/印花/尺码装配按实时销量拉动
                  </td>
                  <td className="py-3.5 px-4 align-top text-slate-600">
                    适合多色多码 SKU；需平衡通用件呆滞风险与快反交期压缩
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Push-Pull Decoupling Point Visual */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs">
              <div className="font-semibold text-slate-900">推式底座（Push）</div>
              <p className="mt-1 text-slate-600">通用素坯布、标准拉链纽扣、常规吊牌包材按 14 天水位前置备齐。</p>
            </div>
            <div className="p-3.5 rounded-lg bg-teal-50/50 border border-teal-200/80 text-xs">
              <div className="font-semibold text-teal-900">延迟解耦点（Decoupling）</div>
              <p className="mt-1 text-teal-800">以终端 POS 72 小时真实动销为指令开关，锁定颜色、印花与尺码配比。</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/70 text-xs">
              <div className="font-semibold text-slate-900">拉式快反（Pull）</div>
              <p className="mt-1 text-slate-600">72 小时柔性切线裁剪缝制，直发断码仓与高转化直播前置仓。</p>
            </div>
          </div>
        </section>
      )}

      {/* 切片三：全链路时效拆解与关键节点管控 */}
      {showSlice('slice3') && (
        <section className="bg-white border border-slate-200/80 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-medium text-teal-800">知识切片三</span>
              <h3 className="text-lg font-semibold text-slate-900">
                全链路时效拆解与关键节点管控
              </h3>
            </div>
            <span className="text-xs text-slate-500">四段式响应周期 · 异常驱动管理</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            {[
              { step: '01. 信号捕捉', target: '≤ 2 小时', desc: '直连 POS 与电商订单流，过滤脉冲噪声。' },
              { step: '02. 补货审批', target: '≤ 3 小时', desc: '聚焦 Top 20 急单/调拨，避免常规款低效审批。' },
              { step: '03. 备料生产', target: '48–64 小时', desc: '盯紧裁剪、上线、质检、出厂，超时 4h 亮红灯。' },
              { step: '04. 干线配送', target: '12–24 小时', desc: '区域仓直发与跨仓调拨双轨并进。' },
            ].map((item) => (
              <div key={item.step} className="p-4 rounded-lg border border-slate-200/80 bg-slate-50/40">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">{item.step}</span>
                  <span className="font-mono text-teal-800 font-medium">{item.target}</span>
                </div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-700 pt-2">
            <div>
              <h4 className="font-semibold text-slate-900">四段式响应周期</h4>
              <p className="mt-1 text-slate-600 leading-relaxed">
                整体反应速度取决于信号捕捉、补货审批、工厂备料生产与干线配送四段耗时；单点审批或质检滞留会吞噬整个短周期优势。
              </p>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900">异常驱动管理</h4>
              <p className="mt-1 text-slate-600 leading-relaxed">
                聚焦“今日必须拍板的 Top 20 急单/调拨”与节点超时红灯，避免在低波动常规 SKU 上消耗调度精力。
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 切片四：常见实施陷阱与治理要点 */}
      {showSlice('slice4') && (
        <section className="bg-white border border-slate-200/80 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <span className="text-xs font-medium text-teal-800">知识切片四</span>
              <h3 className="text-lg font-semibold text-slate-900">
                常见实施陷阱与治理要点
              </h3>
            </div>
            <span className="text-xs text-slate-500">防踏空 · 敢刹车 · 保真实产能</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg border border-slate-200/80 space-y-2">
              <div className="text-xs font-mono text-rose-700 font-medium">陷阱 01 · 时效踏空</div>
              <h4 className="text-sm font-semibold text-slate-900">追单过晚错失窗口</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                仅靠日终或周报汇总才发现爆款，等翻单成品入库时流行周期或促销热度已过，反而造成尾货积压。
              </p>
              <div className="pt-2 border-t border-slate-100 text-xs text-teal-800">
                治理：2 小时级高频雷达 + 48 小时起量期即触发首轮翻单锁产。
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200/80 space-y-2">
              <div className="text-xs font-mono text-rose-700 font-medium">陷阱 02 · 沉没成本谬误</div>
              <h4 className="text-sm font-semibold text-slate-900">滞销刹车不果断</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                首周动销明显偏弱时仍执行原定后续备料或追单，导致滞销款越补越深、折扣损失扩大。
              </p>
              <div className="pt-2 border-t border-slate-100 text-xs text-teal-800">
                治理：设定滞销刹车阈值，未上线备料一刀截断转入通用坯布池。
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200/80 space-y-2">
              <div className="text-xs font-mono text-rose-700 font-medium">陷阱 03 · 排产黑盒</div>
              <h4 className="text-sm font-semibold text-slate-900">产能虚报与节点失真</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                工厂机动产能未实时同步或工序汇报滞后，导致急单排产冲突与交付失约。
              </p>
              <div className="pt-2 border-t border-slate-100 text-xs text-teal-800">
                治理：7/14 天机动工时在线抢单锁定 + 裁剪/上线/质检/出厂 4h 超时红灯。
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
