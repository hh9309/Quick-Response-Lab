import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AiDiagnosisResponse,
  ChaseOrderProposal,
  MilestoneBatch,
  SkuItem,
  TransferProposal,
} from '../types/qr';
import { evaluateSkuAlgebra } from '../utils/qrMath';
import {
  Sparkles,
  Send,
  CheckCircle2,
  AlertCircle,
  Play,
  Settings,
  X,
  Check,
  MessageSquare,
  Trash2,
  Eye,
  EyeOff,
} from 'lucide-react';

type LlmModelId = 'gemini-3-flash' | 'deepseek-v4-pro';

interface ModelOption {
  id: LlmModelId;
  label: string;
  apiModelId: string;
  endpoint: string;
  keyPlaceholder: string;
}

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEEPSEEK_CHAT_URL = 'https://api.deepseek.com/chat/completions';

const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'gemini-3-flash',
    label: 'Gemini 3 Flash',
    apiModelId: 'gemini-3-flash-preview',
    endpoint: 'generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: '输入 Gemini API-Key（AIza...）',
  },
  {
    id: 'deepseek-v4-pro',
    label: 'DeepSeek-V4-Pro',
    apiModelId: 'deepseek-chat',
    endpoint: 'api.deepseek.com/chat/completions',
    keyPlaceholder: '输入 DeepSeek API-Key（sk-...）',
  },
];

const MODEL_STORAGE_KEY = 'swiftchain_qr_confirmed_model';
const API_KEY_STORAGE_PREFIX = 'swiftchain_llm_api_key_';

const readSessionKey = (model: LlmModelId): string => {
  try {
    return sessionStorage.getItem(API_KEY_STORAGE_PREFIX + model) ?? '';
  } catch {
    return '';
  }
};

const STARTER_QUESTIONS = [
  '为什么 SC-26W-1190 必须立即执行滞销刹车？',
  '对比当前待审跨仓调拨方案的运费与毛利净收益',
  '哪些爆款 SKU 正在发生断码转化流失，优先追单还是调拨？',
];

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  modelLabel?: string;
}

interface ModuleAIAdvisorProps {
  skus: SkuItem[];
  transfers: TransferProposal[];
  chaseOrders: ChaseOrderProposal[];
  milestones: MilestoneBatch[];
  onApplyRecommendation: (rec: AiDiagnosisResponse['recommendations'][number]) => string;
}

export const ModuleAIAdvisor: React.FC<ModuleAIAdvisorProps> = ({
  skus,
  transfers,
  chaseOrders,
  milestones,
  onApplyRecommendation,
}) => {
  const [confirmedModel, setConfirmedModel] = useState<LlmModelId>(() => {
    try {
      const saved = localStorage.getItem(MODEL_STORAGE_KEY);
      if (saved === 'deepseek-v4-pro' || saved === 'gemini-3-flash') {
        return saved;
      }
    } catch {
      // ignore storage access issues
    }
    return 'deepseek-v4-pro';
  });

  const [apiKeys, setApiKeys] = useState<Record<LlmModelId, string>>(() => ({
    'gemini-3-flash': readSessionKey('gemini-3-flash'),
    'deepseek-v4-pro': readSessionKey('deepseek-v4-pro'),
  }));

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftModel, setDraftModel] = useState<LlmModelId>(confirmedModel);
  const [draftApiKey, setDraftApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelNotice, setModelNotice] = useState<string | null>(null);

  const [focusType, setFocusType] = useState('全盘爆款断码流失、节点瓶颈与滞销刹车联合问诊');
  const [userPrompt, setUserPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<AiDiagnosisResponse | null>(null);
  const [appliedLogs, setAppliedLogs] = useState<Record<number, string>>({});

  // Interactive LLM Q&A Dialog state
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [qaDialogExpanded, setQaDialogExpanded] = useState(false);
  const chatViewportRef = useRef<HTMLDivElement | null>(null);

  const activeModelMeta =
    MODEL_OPTIONS.find((m) => m.id === confirmedModel) ?? MODEL_OPTIONS[0];

  useEffect(() => {
    if (chatViewportRef.current) {
      chatViewportRef.current.scrollTop = chatViewportRef.current.scrollHeight;
    }
  }, [chatMessages, chatLoading]);

  const snapshotSummary = useMemo(() => {
    const skuLines = skus.map((s) => {
      const m = evaluateSkuAlgebra(s);
      const outSizes = s.sizes
        .filter((sz) => sz.status === 'out')
        .map((sz) => sz.size)
        .join(',');
      return `- ${s.skuCode} (${s.name}): 状态=${s.signal}, 日流速=${s.dailyVelocityEMA}, 售罄率=${m.str}%, DOS=${m.dos}天, 建议追单=${m.chaseQty}, 断码=${outSizes || '无'}`;
    });
    const transferLines = transfers.map(
      (t) =>
        `- 调拨单 ${t.id}: ${t.skuCode} 从 ${t.fromWarehouseName} -> ${t.toWarehouseName}, ${t.qty}件, 净收益¥${t.netGain}, 状态=${t.status}`
    );
    const milestoneLines = milestones.map(
      (mb) =>
        `- 批次 ${mb.batchCode} (${mb.skuCode} @ ${mb.factoryName}): 最大延误=${mb.maxDelayHours}h, 红灯=${mb.redLightAlert}, 处置=${mb.resolvedAction || '未处置'}`
    );
    return `【SKU 实时雷达】\n${skuLines.join('\n')}\n\n【待审跨仓调拨】\n${transferLines.join('\n')}\n\n【生产节点里程碑】\n${milestoneLines.join('\n')}`;
  }, [skus, transfers, milestones]);

  const openModelSettings = () => {
    setDraftModel(confirmedModel);
    setDraftApiKey(apiKeys[confirmedModel] ?? '');
    setShowApiKey(false);
    setSettingsOpen(true);
  };

  const handleConfirmModel = () => {
    const key = draftApiKey.trim();
    if (!key) return;
    setConfirmedModel(draftModel);
    setApiKeys((prev) => {
      const next = { ...prev, [draftModel]: key };
      try {
        sessionStorage.setItem(API_KEY_STORAGE_PREFIX + draftModel, key);
      } catch {
        // ignore session storage errors
      }
      return next;
    });
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, draftModel);
    } catch {
      // ignore storage errors
    }
    const chosen = MODEL_OPTIONS.find((m) => m.id === draftModel);
    setModelNotice(`已确认大模型：${chosen?.label ?? draftModel}，API-Key 已保存至当前浏览器会话。`);
    setSettingsOpen(false);
    setErrorMsg(null);
  };

  const callModelText = async (params: {
    systemInstruction: string;
    userContent: string;
    jsonMode?: boolean;
  }): Promise<string> => {
    const apiKey = (apiKeys[confirmedModel] ?? '').trim();
    if (!apiKey) {
      throw new Error('尚未配置 API-Key：请在「大模型设置」中录入密钥，未配置前禁止调用。');
    }

    if (confirmedModel === 'deepseek-v4-pro') {
      const res = await fetch(DEEPSEEK_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: activeModelMeta.apiModelId,
          ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: params.systemInstruction },
            { role: 'user', content: params.userContent },
          ],
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        choices?: { message?: { content?: string } }[];
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        throw new Error(data?.error?.message || `DeepSeek 接口返回状态 ${res.status}`);
      }
      const text = data?.choices?.[0]?.message?.content ?? '';
      if (!text) throw new Error('DeepSeek 未返回有效内容，请重试。');
      return text;
    }

    const url = `${GEMINI_API_BASE}/models/${activeModelMeta.apiModelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: params.systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: params.userContent }] }],
        generationConfig: params.jsonMode ? { responseMimeType: 'application/json' } : {},
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini 接口返回状态 ${res.status}`);
    }
    const text =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) throw new Error('Gemini 未返回有效内容，请重试。');
    return text;
  };

  const extractDiagnosisJson = (raw: string): AiDiagnosisResponse => {
    const trimmed = raw.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1] : trimmed;
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start === -1 || end === -1) {
      throw new Error('大模型未返回合法的结构化 JSON，请重试或切换模型。');
    }
    return JSON.parse(candidate.slice(start, end + 1)) as AiDiagnosisResponse;
  };

  const runDiagnosis = async () => {
    if (!(apiKeys[confirmedModel] ?? '').trim()) {
      setErrorMsg('尚未配置 API-Key：请先在「大模型设置」中录入密钥，未配置前禁止调用。');
      openModelSettings();
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setAppliedLogs({});
    try {
      const raw = await callModelText({
        systemInstruction: `你是 SwiftChain QR（短周期需求感知与极速补货平台）的首席供应链快反调度专家。
请根据传入的实时 POS 流速、SKU 售罄率、断码明细、跨仓调拨运费毛利、合作工厂机动产能与四大核心节点（裁剪/上线/质检/出厂）延误数据，进行结构化诊断。
要求：
1. 必须使用简体中文，表达精准、专业、克制，直接给出量化判断。
2. 明确区分「超卖爆款追单」「内部库存闪电调拨」「滞销及时刹车」「节点异常催办」四类可执行调度动作。
3. 严禁编造输入上下文之外的虚构 SKU 编号。
请严格输出 JSON 对象，包含 summary(string), riskAlerts([{category,targetName,impactDetail}]), recommendations([{actionType:"transfer"|"chase"|"brake"|"expedite",skuCode,title,rationale,suggestedQty:number,expectedGain}]), governanceNote(string)。`,
        userContent: `诊断焦点：${focusType || '全盘爆款/滞销与瓶颈联合诊断'}
用户补充指令：${userPrompt || '请识别当前最紧急的断码转化流失、跨仓调拨冲突与工厂节点延误，并生成可一键执行的调度建议。'}

实时供应链上下文快照：
${snapshotSummary}`,
        jsonMode: true,
      });
      setDiagnosis(extractDiagnosisJson(raw));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : '网络请求异常，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || chatLoading) return;

    if (!(apiKeys[confirmedModel] ?? '').trim()) {
      setChatMessages((prev) => [
        ...prev,
        { role: 'user', text: question },
        {
          role: 'assistant',
          text: '尚未配置 API-Key：请先在「大模型设置」中录入密钥，未配置前禁止调用。',
          modelLabel: activeModelMeta.label,
        },
      ]);
      setChatInput('');
      openModelSettings();
      return;
    }

    const historySnapshot = chatMessages.map((m) => ({ role: m.role, text: m.text }));
    setChatMessages((prev) => [...prev, { role: 'user', text: question }]);
    setChatInput('');
    setChatLoading(true);
    setErrorMsg(null);

    try {
      const historyText = historySnapshot
        .slice(-6)
        .map((m) => `${m.role === 'user' ? '运营人员' : 'AI顾问'}：${m.text}`)
        .join('\n');
      const answer = await callModelText({
        systemInstruction:
          '你是 SwiftChain QR 快反供应链调度顾问。请用简体中文、分条理、克制且具可执行性的语言回答用户的补货、调拨、滞销刹车或产线排期问题。控制篇幅在350字以内。',
        userContent: `实时库存与产能上下文：\n${snapshotSummary || '无'}${historyText ? `\n\n历史对话：\n${historyText}` : ''}\n\n运营人员当前提问：${question}`,
      });
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: answer,
          modelLabel: activeModelMeta.label,
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '大模型对话异常';
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `调用失败：${msg}`,
          modelLabel: activeModelMeta.label,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendQuestion(chatInput);
  };

  const renderQaDialogContent = (isModal: boolean) => (
    <div
      className={`bg-white border border-slate-200/80 rounded-xl overflow-hidden flex flex-col ${
        isModal ? 'h-[78vh] max-h-[680px]' : ''
      }`}
    >
      {/* Dialog Header */}
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-teal-800 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-900">大模型问答对话框</h3>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-mono text-teal-800 font-medium">
            {activeModelMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {chatMessages.length > 0 && (
            <button
              type="button"
              onClick={() => setChatMessages([])}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空对话
            </button>
          )}
          <button
            type="button"
            onClick={openModelSettings}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5 text-slate-500" />
            切换大模型
          </button>
          {isModal ? (
            <button
              type="button"
              onClick={() => setQaDialogExpanded(false)}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
              aria-label="收起问答窗口"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setQaDialogExpanded(true)}
              className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-white border border-teal-200 rounded-md hover:bg-teal-50/50 transition-colors whitespace-nowrap shrink-0"
            >
              独立窗口对话
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Conversation Viewport */}
      <div
        ref={isModal ? undefined : chatViewportRef}
        className={`p-5 space-y-3.5 overflow-y-auto bg-slate-50/30 ${
          isModal ? 'flex-1' : 'min-h-[240px] max-h-[380px]'
        }`}
      >
        {chatMessages.length === 0 ? (
          <div className="space-y-4">
            <div className="p-4 bg-white border border-slate-200/80 rounded-lg text-xs text-slate-600 leading-relaxed">
              <div className="font-medium text-slate-900 mb-1">
                当前已挂载实时供应链快照（{activeModelMeta.label}
                {apiKeys[confirmedModel]?.trim() ? ' 就绪' : ' · 未配置 API-Key'}）
              </div>
              支持结合当前 {skus.length} 款 SKU 实时流速、{transfers.length} 笔跨仓调拨提案与{' '}
              {milestones.length} 个生产节点状态回答补货、断码归因与滞销刹车问题。请直接在下方输入问题或点击快捷提问：
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuestion(q)}
                  disabled={chatLoading}
                  className="p-3 text-left text-xs text-slate-700 bg-white border border-slate-200/80 rounded-lg hover:border-teal-600 hover:text-teal-900 transition-colors leading-relaxed"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chatMessages.map((msg, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-lg text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-white border border-slate-200 text-slate-900 ml-10'
                  : 'bg-teal-50/60 border border-teal-200/70 text-slate-800 mr-10 whitespace-pre-line'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-medium mb-1 text-slate-500">
                <span>
                  {msg.role === 'user'
                    ? '供应链调度员'
                    : `大模型回答（${msg.modelLabel ?? activeModelMeta.label}）`}
                </span>
                <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
              </div>
              {msg.text}
            </div>
          ))
        )}

        {chatLoading && (
          <div className="p-3.5 rounded-lg text-xs bg-teal-50/40 border border-teal-100 text-teal-800 mr-10">
            正在通过 {activeModelMeta.label} 解析实时供应链快照并生成回答...
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleChatSubmit}
        className="p-4 bg-white border-t border-slate-100 flex gap-2.5"
      >
        <input
          type="text"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder={`向 ${activeModelMeta.label} 提问：例如 SC-26W-8812 断码优先追单还是华北调拨？`}
          className="flex-1 px-3.5 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
        />
        <button
          type="submit"
          disabled={chatLoading || !chatInput.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          {chatLoading ? '回答生成中...' : '发送提问'}
        </button>
      </form>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Module Header with Rightmost Model Settings Gear Icon */}
      <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <p className="text-xs font-medium text-teal-800 tracking-wide">
            09. AI 爆款/滞销问诊与调度助手
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900 tracking-tight">
            基于实时供应链快照的智能断码归因与一键执行调度台
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            自动识别断码转化流失、工厂节点延误与跨仓调拨冲突，生成可直接回写至生产与调拨队列的执行指令。
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 pt-1">
          <span className="hidden sm:inline text-xs text-slate-500">
            当前模型：
            <strong className="font-mono text-slate-800 font-medium">
              {activeModelMeta.label}
            </strong>
          </span>
          <button
            type="button"
            onClick={openModelSettings}
            aria-label="设置大模型"
            title="设置大模型"
            className="inline-flex items-center gap-1.5 p-2 text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-teal-800 hover:border-teal-700 transition-colors shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {modelNotice && (
        <div className="px-4 py-2.5 bg-teal-50/60 border border-teal-200 rounded-lg text-xs text-teal-900 flex items-center justify-between">
          <span>{modelNotice}</span>
          <button
            type="button"
            onClick={() => setModelNotice(null)}
            className="text-teal-700 hover:text-teal-900 ml-4 whitespace-nowrap shrink-0"
          >
            关闭
          </button>
        </div>
      )}

      {/* Diagnosis Control Panel */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <label className="md:col-span-4 block text-xs">
            <span className="text-slate-600 font-medium">问诊诊断焦点</span>
            <select
              value={focusType}
              onChange={(e) => setFocusType(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-teal-700"
            >
              <option value="全盘爆款断码流失、节点瓶颈与滞销刹车联合问诊">
                全盘爆款断码、节点瓶颈与滞销联合问诊
              </option>
              <option value="重点诊断直播爆款断码转化流失与跨仓闪电调拨优先级">
                专项：直播爆款断码流失与闪电调拨优先级
              </option>
              <option value="重点诊断工厂超过4小时红灯节点延误与柔性产线分流方案">
                专项：工厂红灯节点延误与产线分流方案
              </option>
              <option value="重点排查首周滞销款积压风险与未上线原料刹车金额">
                专项：滞销款刹车截断与季末折损控制
              </option>
            </select>
          </label>

          <label className="md:col-span-6 block text-xs">
            <span className="text-slate-600 font-medium">附加调度约束（可选）</span>
            <input
              type="text"
              value={userPrompt}
              onChange={(e) => setUserPrompt(e.target.value)}
              placeholder="例如：优先保证抖音直播间 SC-26W-8812 在华东仓 24 小时内不断码..."
              className="mt-1.5 w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </label>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={runDiagnosis}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {loading ? '正在深度诊断...' : '生成调度问诊'}
            </button>
          </div>
        </div>

        <div className="text-xs text-slate-500 flex flex-wrap gap-4 pt-1">
          <span>已挂载实时 SKU：{skus.length} 款</span>
          <span>·</span>
          <span>待审调拨：{transfers.filter((t) => t.status === 'pending').length} 笔</span>
          <span>·</span>
          <span>待审追单/刹车：{chaseOrders.filter((c) => c.status === 'pending').length} 笔</span>
          <span>·</span>
          <span>
            红灯批次：{milestones.filter((m) => m.redLightAlert && !m.resolvedAction).length} 笔
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{errorMsg}</div>
        </div>
      )}

      {/* Structured AI Diagnosis Output + One-Click Apply */}
      {diagnosis && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
            <div>
              <div className="text-xs font-medium text-teal-800">AI 问诊结论摘要</div>
              <p className="mt-2 text-sm text-slate-800 leading-relaxed">{diagnosis.summary}</p>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="text-xs font-medium text-slate-500">核心风险点识别</div>
              {diagnosis.riskAlerts?.map((alert, i) => (
                <div
                  key={i}
                  className="p-3 bg-slate-50 rounded-lg border border-slate-200/60 text-xs"
                >
                  <div className="flex items-center justify-between font-medium text-slate-900">
                    <span>{alert.category}</span>
                    <span className="font-mono text-rose-700">{alert.targetName}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{alert.impactDetail}</p>
                </div>
              ))}
            </div>

            {diagnosis.governanceNote && (
              <div className="pt-3 border-t border-slate-100 text-xs text-slate-600">
                <span className="font-medium text-slate-800">治理提示：</span>
                {diagnosis.governanceNote}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                可一键执行的补货、调拨与刹车建议
              </h3>
              <span className="text-xs text-slate-500">点击执行将直接同步更新平台业务状态</span>
            </div>

            <div className="space-y-3">
              {diagnosis.recommendations?.map((rec, idx) => {
                const appliedMsg = appliedLogs[idx];
                const typeText =
                  rec.actionType === 'transfer'
                    ? '内部闪电调拨'
                    : rec.actionType === 'chase'
                      ? '小批量滚动追单'
                      : rec.actionType === 'brake'
                        ? '滞销及时刹车'
                        : '节点红灯催办';
                return (
                  <div
                    key={idx}
                    className="p-4 border border-slate-200/80 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-teal-800">{typeText}</span>
                        <span>·</span>
                        <span className="font-mono">{rec.skuCode}</span>
                        {rec.suggestedQty > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-mono font-medium text-slate-900">
                              {rec.suggestedQty} 件
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{rec.title}</div>
                      <p className="text-xs text-slate-600">{rec.rationale}</p>
                      <div className="text-xs text-emerald-700 font-medium">
                        预期收益：{rec.expectedGain}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {appliedMsg ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          {appliedMsg}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const resultMsg = onApplyRecommendation(rec);
                            setAppliedLogs((prev) => ({ ...prev, [idx]: resultMsg }));
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          一键执行调度
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Always-Visible Interactive LLM Q&A Dialog */}
      {renderQaDialogContent(false)}

      {/* Expanded Q&A Modal Dialog */}
      {qaDialogExpanded && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="大模型问答独立对话框"
        >
          <div className="w-full max-w-3xl shadow-xl">{renderQaDialogContent(true)}</div>
        </div>
      )}

      {/* LLM Model Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="设置大模型"
        >
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-teal-800" />
                <h3 className="text-sm font-semibold text-slate-900">
                  大模型设置（浏览器直连调用）
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="关闭设置窗口"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <div className="text-xs font-medium text-slate-700 mb-2.5">
                  1. 手工输入 API-Key（必填，未配置前禁止调用）
                </div>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={draftApiKey}
                    onChange={(e) => setDraftApiKey(e.target.value)}
                    placeholder={
                      MODEL_OPTIONS.find((m) => m.id === draftModel)?.keyPlaceholder ??
                      '输入 API-Key'
                    }
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full px-3.5 py-2.5 pr-11 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    aria-label={showApiKey ? '隐藏 API-Key' : '显示 API-Key'}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-700"
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-700 mb-2.5">2. 选择大模型</div>
                <div className="space-y-2.5">
                  {MODEL_OPTIONS.map((option) => {
                    const selected = draftModel === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setDraftModel(option.id);
                          setDraftApiKey(apiKeys[option.id] ?? '');
                        }}
                        className={`w-full text-left p-3.5 rounded-lg border transition-colors flex items-start justify-between gap-3 ${
                          selected
                            ? 'border-teal-700 bg-teal-50/50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">
                            {option.label}
                          </div>
                          <p className="mt-1 text-[11px] font-mono text-slate-500 leading-relaxed break-all">
                            {option.apiModelId} · {option.endpoint}
                          </p>
                        </div>
                        {selected && (
                          <Check className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200/70 rounded-lg text-xs text-slate-600 leading-relaxed">
                安全提示：API-Key 仅保存于当前浏览器会话（sessionStorage），由浏览器直接向所选模型官方接口发起
                HTTPS 请求，不会经过或存储于第三方服务器。
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmModel}
                disabled={!draftApiKey.trim()}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-800 rounded-lg hover:bg-teal-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                3. 确认大模型
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
