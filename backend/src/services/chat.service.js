import crypto from 'crypto';
import prisma from '../config/prisma.js';
import { requestChat } from '../integrations/aiClient.js';
import { getJakartaDateString, getJakartaDayRange } from '../utils/date.js';
import { INFERENCE_TYPES, ROLES, STOCK_STATUS } from '../utils/constants.js';
import * as ingredientRepository from '../repositories/ingredient.repository.js';
import * as orderRepository from '../repositories/order.repository.js';
import * as inferenceLogRepository from '../repositories/inferenceLog.repository.js';

function computeStockStatus(currentStock, minStock, criticalStock) {
  const current = Number(currentStock);
  const min = Number(minStock);
  const critical = Number(criticalStock);

  if (current <= critical) return STOCK_STATUS.KRITIS;
  if (current <= min) return STOCK_STATUS.WASPADA;
  return STOCK_STATUS.AMAN;
}

/**
 * Menyusun objek ChatContext real-time dari database sesuai kontrak ai-service.yaml.
 * Data omzet (todayRevenue, todayOrders, topMenu) hanya disertakan untuk OWNER, karena data yang sama
 * di endpoint /recaps juga khusus OWNER. EMPLOYEE hanya menerima data stok.
 */
async function buildChatContext({ role }) {
  const isOwner = role === ROLES.OWNER;
  const todayStr = getJakartaDateString(new Date());
  const { start, end } = getJakartaDayRange(todayStr);

  const [ingredients, todayOrders] = await Promise.all([
    ingredientRepository.findAllActive(),
    isOwner ? orderRepository.findCompletedSummaryInRange(start, end) : Promise.resolve([]),
  ]);

  const stock = [...ingredients]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((ing) => ({
      code: ing.code,
      name: ing.name,
      unit: ing.unit,
      currentStock: Number(ing.currentStock),
      minStock: Number(ing.minStock),
      criticalStock: Number(ing.criticalStock),
      status: computeStockStatus(ing.currentStock, ing.minStock, ing.criticalStock),
    }));

  if (!isOwner) {
    return { asOf: new Date().toISOString(), stock };
  }

  let todayRevenue = 0;
  const menuQtyMap = new Map();

  for (const order of todayOrders) {
    todayRevenue += order.totalAmount;
    for (const item of order.items) {
      const menuName = item.menuItem?.name || 'Menu';
      menuQtyMap.set(menuName, (menuQtyMap.get(menuName) || 0) + item.quantity);
    }
  }

  const topMenu = Array.from(menuQtyMap.entries())
    .map(([name, totalQty]) => ({ name, totalQty }))
    .sort((a, b) => b.totalQty - a.totalQty)
    .slice(0, 5);

  let forecast = null;
  try {
    const latestForecast = await prisma.inferenceLog.findFirst({
      where: {
        type: INFERENCE_TYPES.FORECAST,
        status: 'SUCCESS',
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        requestPayload: true,
        responsePayload: true,
        createdAt: true,
      },
    });

    if (latestForecast) {
      const response = latestForecast.responsePayload ?? {};
      forecast = {
        targetDate: response.targetDate ?? latestForecast.requestPayload?.targetDate ?? null,
        generatedAt: latestForecast.createdAt,
        predictions: Array.isArray(response.predictions) ? response.predictions : [],
      };
    }
  } catch {
    // Chat tetap tersedia saat riwayat forecast tidak dapat diakses.
  }

  return {
    asOf: new Date().toISOString(),
    stock,
    todayRevenue,
    todayOrders: todayOrders.length,
    topMenu,
    forecast,
  };
}

/**
 * Mengambil maksimal 6 giliran terakhir (3 pasang user+assistant) dari InferenceLog.
 */
async function getRecentSessionTurns(sessionId, userId) {
  const recentLogs = await inferenceLogRepository.findRecentSuccessfulBySession(
    INFERENCE_TYPES.CHAT,
    sessionId,
    userId,
    3
  );

  const turns = [];
  for (const log of recentLogs.reverse()) {
    const userMsg = log.requestPayload?.message;
    const assistantMsg = log.responsePayload?.answer;
    if (userMsg) {
      turns.push({ role: 'user', content: userMsg });
    }
    if (assistantMsg) {
      turns.push({ role: 'assistant', content: assistantMsg });
    }
  }

  return turns.slice(-6);
}

/**
 * Meneruskan pesan chat ke FastAPI dengan context & history, lalu menyimpan InferenceLog.
 */
export async function sendChatMessage({ userId, role, message, sessionId }) {
  const activeSessionId = sessionId || `sess-${crypto.randomUUID()}`;
  const [history, context] = await Promise.all([
    getRecentSessionTurns(activeSessionId, userId),
    buildChatContext({ role }),
  ]);

  const requestPayload = {
    message,
    sessionId: activeSessionId,
    history,
    context,
  };

  try {
    const { data: aiResponse, latencyMs } = await requestChat(requestPayload);

    const log = await inferenceLogRepository.create({
      type: INFERENCE_TYPES.CHAT,
      sessionId: activeSessionId,
      userId,
      requestPayload,
      responsePayload: aiResponse,
      modelName: aiResponse.provider || 'GEMINI',
      latencyMs,
      status: 'SUCCESS',
    });

    return {
      sessionId: activeSessionId,
      answer: aiResponse.answer,
      intent: aiResponse.intent ?? null,
      refused: Boolean(aiResponse.refused),
      sources: Array.isArray(aiResponse.sources) ? aiResponse.sources : [],
      provider: aiResponse.provider || 'GEMINI',
      latencyMs,
      inferenceLogId: log.id,
    };
  } catch (err) {
    await inferenceLogRepository.create({
      type: INFERENCE_TYPES.CHAT,
      sessionId: activeSessionId,
      userId,
      requestPayload,
      responsePayload: {},
      modelName: 'GEMINI',
      latencyMs: err.latencyMs || 0,
      status: 'FAILED',
      errorMessage: err.upstreamDetail || err.message,
    });

    throw err;
  }
}

/**
 * Mengambil riwayat percakapan chat dari InferenceLog.
 */
export async function getChatHistory({ userId, sessionId }) {
  const logs = await prisma.inferenceLog.findMany({
    where: {
      type: INFERENCE_TYPES.CHAT,
      userId,
      sessionId,
      status: 'SUCCESS',
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      sessionId: true,
      userId: true,
      requestPayload: true,
      responsePayload: true,
      modelName: true,
      latencyMs: true,
      status: true,
      errorMessage: true,
      createdAt: true,
    },
  });

  return logs.map((log) => ({
    id: log.id,
    type: INFERENCE_TYPES.CHAT,
    sessionId: log.sessionId,
    userId: log.userId,
    question: log.requestPayload?.message ?? '',
    answer: log.responsePayload?.answer ?? '',
    intent: log.responsePayload?.intent ?? '',
    refused: Boolean(log.responsePayload?.refused),
    sources: Array.isArray(log.responsePayload?.sources)
      ? log.responsePayload.sources
      : [],
    provider: log.modelName,
    modelVersion: log.responsePayload?.modelVersion ?? null,
    latencyMs: log.latencyMs,
    success: log.status === 'SUCCESS',
    errorCode: log.errorMessage ?? null,
    createdAt: log.createdAt,
  }));
}
