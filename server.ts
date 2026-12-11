import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import os from 'os';
import fs from 'fs/promises';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const PYTHON_BINARIES =
  process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];

/** 依次尝试可用的 Python 解释器；全部缺失时抛出 ENOENT，由调用方回退处理 */
async function execPythonScript(file: string) {
  let lastError: unknown;
  for (const bin of PYTHON_BINARIES) {
    try {
      return await execFileAsync(bin, [file], {
        timeout: 20000,
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', MPLBACKEND: 'Agg' },
      });
    } catch (err: unknown) {
      const execErr = err as { code?: unknown };
      if (execErr.code === 'ENOENT') {
        lastError = err;
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'SwiftChain QR' });
  });

  app.post('/api/ai/diagnose', async (req: Request, res: Response) => {
    const { focusType, snapshotSummary, userPrompt, model } = req.body ?? {};
    const selectedModel = model === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'gemini-3-flash';

    if (!snapshotSummary || typeof snapshotSummary !== 'string') {
      res.status(400).json({ error: '缺少供应链实时快照上下文，无法执行诊断。' });
      return;
    }

    const systemInstruction = `你是 SwiftChain QR（短周期需求感知与极速补货平台）的首席供应链快反调度专家。
请根据传入的实时 POS 流速、SKU 售罄率、断码明细、跨仓调拨运费毛利、合作工厂机动产能与四大核心节点（裁剪/上线/质检/出厂）延误数据，进行结构化诊断。
要求：
1. 必须使用简体中文，表达精准、专业、克制，直接给出量化判断。
2. 明确区分「超卖爆款追单」「内部库存闪电调拨」「滞销及时刹车」「节点异常催办」四类可执行调度动作。
3. 严禁编造输入上下文之外的虚构 SKU 编号。`;

    const contents = `诊断焦点：${focusType || '全盘爆款/滞销与瓶颈联合诊断'}
用户补充指令：${userPrompt || '请识别当前最紧急的断码转化流失、跨仓调拨冲突与工厂节点延误，并生成可一键执行的调度建议。'}

实时供应链上下文快照：
${snapshotSummary}`;

    if (selectedModel === 'deepseek-v4-pro') {
      const deepseekKey = process.env.DEEPSEEK_API_KEY;
      if (!deepseekKey) {
        res.status(503).json({
          error: 'DEEPSEEK_API_KEY 未配置，请在运行环境变量中设置有效的 DeepSeek 密钥，或点击右上角设置图标切换至 gemini 3 flash。',
        });
        return;
      }
      try {
        const dsRes = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${deepseekKey}`,
          },
          body: JSON.stringify({
            model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `${systemInstruction}\n请严格输出 JSON 对象，包含 summary(string), riskAlerts([{category,targetName,impactDetail}]), recommendations([{actionType:"transfer"|"chase"|"brake"|"expedite",skuCode,title,rationale,suggestedQty:number,expectedGain}]), governanceNote(string)。`,
              },
              { role: 'user', content: contents },
            ],
          }),
        });
        const dsData = (await dsRes.json()) as {
          choices?: { message?: { content?: string } }[];
          error?: { message?: string };
        };
        if (!dsRes.ok) {
          throw new Error(dsData.error?.message || `DeepSeek 服务返回状态 ${dsRes.status}`);
        }
        const rawText = dsData.choices?.[0]?.message?.content ?? '{}';
        const parsed = JSON.parse(rawText.trim());
        res.json(parsed);
        return;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'DeepSeek 问诊服务调用失败';
        console.error('DeepSeek diagnose error:', err);
        res.status(502).json({ error: `DeepSeek V4 Pro 调用异常：${message}` });
        return;
      }
    }

    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY 未配置，请在 Settings > Secrets 面板中设置有效的密钥后再调用 AI 问诊。',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: '100字以内的核心问诊摘要，指出最大风险点与预计挽回收益。',
              },
              riskAlerts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING, description: '如：断码转化流失 / 节点超时红灯 / 滞销积压风险' },
                    targetName: { type: Type.STRING, description: '涉及的款号或工厂节点名称' },
                    impactDetail: { type: Type.STRING, description: '具体的量化影响评估' },
                  },
                },
              },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    actionType: {
                      type: Type.STRING,
                      description: '必须是 transfer / chase / brake / expedite 之一',
                    },
                    skuCode: { type: Type.STRING, description: '对应的 SKU 编码或工厂批次号' },
                    title: { type: Type.STRING, description: '简短动作标题（不超过16字）' },
                    rationale: { type: Type.STRING, description: '数据依据与执行路径说明' },
                    suggestedQty: { type: Type.INTEGER, description: '建议调拨/追单/削减件数，若为催办填0' },
                    expectedGain: { type: Type.STRING, description: '预计挽回销售额或减少打折损失' },
                  },
                },
              },
              governanceNote: {
                type: Type.STRING,
                description: '一条结合快反原则的治理提示。',
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI 问诊服务调用失败';
      console.error('Gemini diagnose error:', err);
      res.status(502).json({ error: `AI 调度引擎调用异常：${message}` });
    }
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const { question, snapshotSummary, model, history } = req.body ?? {};
    const selectedModel = model === 'deepseek-v4-pro' ? 'deepseek-v4-pro' : 'gemini-3-flash';

    if (!question || typeof question !== 'string') {
      res.status(400).json({ error: '请输入需要问诊的问题。' });
      return;
    }

    const historyText = Array.isArray(history)
      ? history
          .slice(-6)
          .map(
            (m: { role?: string; text?: string }) =>
              `${m.role === 'user' ? '运营人员' : 'AI顾问'}：${m.text ?? ''}`
          )
          .join('\n')
      : '';

    const systemPrompt =
      '你是 SwiftChain QR 快反供应链调度顾问。请用简体中文、分条理、克制且具可执行性的语言回答用户的补货、调拨、滞销刹车或产线排期问题。控制篇幅在350字以内。';

    if (selectedModel === 'deepseek-v4-pro') {
      const deepseekKey = process.env.DEEPSEEK_API_KEY;
      if (!deepseekKey) {
        res.status(503).json({
          error: 'DEEPSEEK_API_KEY 未配置，请在运行环境变量中设置有效的 DeepSeek 密钥，或点击右上角设置图标切换至 gemini 3 flash。',
        });
        return;
      }
      try {
        const dsRes = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${deepseekKey}`,
          },
          body: JSON.stringify({
            model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: `实时库存与产能上下文：\n${snapshotSummary || '无'}${historyText ? `\n\n历史对话：\n${historyText}` : ''}\n\n运营人员当前提问：${question}`,
              },
            ],
          }),
        });
        const dsData = (await dsRes.json()) as {
          choices?: { message?: { content?: string } }[];
          error?: { message?: string };
        };
        if (!dsRes.ok) {
          throw new Error(dsData.error?.message || `DeepSeek 服务返回状态 ${dsRes.status}`);
        }
        res.json({
          answer: dsData.choices?.[0]?.message?.content ?? '未生成有效回答，请重试。',
          modelUsed: 'deepseek-v4-pro',
        });
        return;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'DeepSeek 对话异常';
        console.error('DeepSeek chat error:', err);
        res.status(502).json({ error: `DeepSeek V4 Pro 响应异常：${message}` });
        return;
      }
    }

    const ai = createAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY 未配置，请在 Settings > Secrets 面板中设置有效的密钥后再使用对话助手。',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `实时库存与产能上下文：\n${snapshotSummary || '无'}${historyText ? `\n\n近期对话：\n${historyText}` : ''}\n\n运营人员当前提问：${question}`,
        config: {
          systemInstruction: systemPrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({
        answer: response.text ?? '未生成有效回答，请重试。',
        modelUsed: 'gemini 3 flash',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI 对话异常';
      console.error('Gemini chat error:', err);
      res.status(502).json({ error: `AI 助手响应异常：${message}` });
    }
  });

  app.post('/api/python/run', async (req: Request, res: Response) => {
    const { code } = req.body ?? {};
    if (!code || typeof code !== 'string' || code.length > 30000) {
      res.status(400).json({ error: '代码内容无效或超出长度限制。' });
      return;
    }

    const tmpFile = path.join(
      os.tmpdir(),
      `swiftchain_qr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.py`
    );
    const startMs = Date.now();

    try {
      await fs.writeFile(tmpFile, code, 'utf8');
      const { stdout, stderr } = await execPythonScript(tmpFile);
      const durationMs = Date.now() - startMs;
      res.json({
        exitCode: 0,
        durationMs,
        stdout: stdout ?? '',
        stderr: stderr ?? '',
      });
    } catch (err: unknown) {
      const durationMs = Date.now() - startMs;
      const execErr = err as { code?: number | string; stdout?: string; stderr?: string; message?: string };
      if (execErr.code === 'ENOENT') {
        res.status(503).json({
          error: '运行环境未安装 Python 解释器，已切换为浏览器内置引擎执行。',
          fallback: 'browser-engine',
        });
        return;
      }
      res.status(200).json({
        exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
        durationMs,
        stdout: execErr.stdout ?? '',
        stderr: execErr.stderr || execErr.message || 'Python 执行失败',
      });
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SwiftChain QR server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
