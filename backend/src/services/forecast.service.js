import prisma from '../config/prisma.js';
import { requestForecast } from '../integrations/aiClient.js';
import ApiError from '../utils/ApiError.js';
import { getJakartaDateString, getJakartaDayRange } from '../utils/date.js';
import { CHANNELS, INFERENCE_TYPES } from '../utils/constants.js';
import * as ingredientRepository from '../repositories/ingredient.repository.js';
import * as stockRepository from '../repositories/stock.repository.js';
import * as orderRepository from '../repositories/order.repository.js';
import * as inferenceLogRepository from '../repositories/inferenceLog.repository.js';

function addDaysToDateString(dateStr, days) {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export async function buildForecastPayload(historyDays = 14, requestedTargetDate) {
  const activeIngredients = await ingredientRepository.findAllActive();

  const todayStr = getJakartaDateString(new Date());
  const nextDay = addDaysToDateString(todayStr, 1);
  if (requestedTargetDate && requestedTargetDate !== nextDay) {
    throw ApiError.badRequest(`targetDate hanya mendukung H+1 (${nextDay})`);
  }
  const startDateStr = addDaysToDateString(todayStr, -(historyDays - 1));
  const { start } = getJakartaDayRange(startDateStr);
  const { end } = getJakartaDayRange(todayStr);

  // Kontrak AI mensyaratkan minimal satu bahan. Tidak ada data lain yang perlu
  // diambil jika semua bahan sudah nonaktif.
  if (activeIngredients.length === 0) {
    return {
      targetDate: requestedTargetDate || nextDay,
      ingredients: [],
      history: [],
    };
  }

  // Ambil seluruh mutasi pemakaian (SALE) dan order COMPLETED dalam rentang waktu
  const [saleMovements, orders] = await Promise.all([
    stockRepository.findSaleMovementsInRange(start, end),
    orderRepository.findCompletedChannelsInRange(start, end),
  ]);

  // Kelompokkan pemakaian bahan per tanggal WIB
  const usageByDate = new Map();
  for (const mov of saleMovements) {
    const dateKey = getJakartaDateString(mov.createdAt);
    if (!usageByDate.has(dateKey)) {
      usageByDate.set(dateKey, new Map());
    }
    const dayMap = usageByDate.get(dateKey);
    const used = Math.abs(Number(mov.quantity));
    dayMap.set(mov.ingredientId, (dayMap.get(mov.ingredientId) || 0) + used);
  }

  // Hitung porsi qty penjualan Shopee Food (shopeeShare) per tanggal WIB
  const channelQtyByDate = new Map();
  for (const order of orders) {
    const dateKey = getJakartaDateString(order.createdAt);
    if (!channelQtyByDate.has(dateKey)) {
      channelQtyByDate.set(dateKey, { totalQty: 0, shopeeQty: 0 });
    }
    const entry = channelQtyByDate.get(dateKey);
    const orderQty = order.items.reduce((sum, item) => sum + item.quantity, 0);
    entry.totalQty += orderQty;
    if (order.channel === CHANNELS.SHOPEE_FOOD) {
      entry.shopeeQty += orderQty;
    }
  }

  // Kirim seluruh tanggal kalender agar tanggal terakhir selalu hari ini dan
  // hari tanpa transaksi tetap tercatat sebagai pemakaian nol.
  const allDates = Array.from({ length: historyDays }, (_, index) =>
    addDaysToDateString(startDateStr, index)
  );

  const history = allDates.map((dateStr) => {
    const dayUsageMap = usageByDate.get(dateStr) || new Map();
    const usage = activeIngredients.map((ing) => ({
      ingredientId: ing.id,
      usedStock: Number((dayUsageMap.get(ing.id) || 0).toFixed(2)),
    }));

    const ch = channelQtyByDate.get(dateStr);
    const shopeeShare =
      ch && ch.totalQty > 0
        ? Number((ch.shopeeQty / ch.totalQty).toFixed(4))
        : null;

    return {
      date: dateStr,
      usage,
      shopeeShare,
    };
  });

  const ingredients = activeIngredients.map((ing) => ({
    ingredientId: ing.id,
    ingredientCode: ing.code,
    currentStock: Number(ing.currentStock),
    minStock: Number(ing.minStock),
    criticalStock: Number(ing.criticalStock),
  }));

  return {
    targetDate: requestedTargetDate || nextDay,
    ingredients,
    history,
  };
}

export async function generateForecast({ userId, targetDate }) {
  const requestPayload = await buildForecastPayload(14, targetDate);

  if (requestPayload.ingredients.length === 0) {
    return {
      targetDate: requestPayload.targetDate,
      warnings: ['Tidak ada bahan aktif untuk dibuatkan perkiraan.'],
      modelVersion: null,
      selectedModel: null,
      metrics: null,
      modelComparison: [],
      predictions: [],
      skipped: [],
      latencyMs: 0,
    };
  }

  try {
    const { data: aiResponse, latencyMs } = await requestForecast(requestPayload);

    const log = await inferenceLogRepository.create({
      type: INFERENCE_TYPES.FORECAST,
      userId,
      requestPayload,
      responsePayload: aiResponse,
      modelName: aiResponse.selectedModel || aiResponse.modelVersion || 'forecast-v1',
      latencyMs,
      status: 'SUCCESS',
    });

    return {
      ...aiResponse,
      latencyMs,
      inferenceLogId: log.id,
    };
  } catch (err) {
    await inferenceLogRepository.create({
      type: INFERENCE_TYPES.FORECAST,
      userId,
      requestPayload,
      responsePayload: {},
      modelName: 'forecast-v1',
      latencyMs: err.latencyMs || 0,
      status: 'FAILED',
      errorMessage: err.upstreamDetail || err.message,
    });

    throw err;
  }
}

export async function getForecastHistory({ page = 1, limit = 10 }) {
  const skip = (page - 1) * limit;

  const logs = await prisma.inferenceLog.findMany({
    where: { type: INFERENCE_TYPES.FORECAST },
    orderBy: { createdAt: 'desc' },
    skip,
    take: limit,
    select: {
      id: true,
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
    type: INFERENCE_TYPES.FORECAST,
    sessionId: null,
    userId: log.userId,
    question: null,
    answer: null,
    intent: null,
    refused: false,
    sources: [],
    provider: log.modelName,
    modelVersion: log.responsePayload?.modelVersion ?? null,
    latencyMs: log.latencyMs,
    success: log.status === 'SUCCESS',
    errorCode: null,
    createdAt: log.createdAt,
  }));
}
