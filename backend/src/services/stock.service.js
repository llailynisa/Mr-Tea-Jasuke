import prisma from '../config/prisma.js';
import env from '../config/env.js';
import { requestStockRisk } from '../integrations/aiClient.js';
import ApiError from '../utils/ApiError.js';
import { buildForecastPayload } from './forecast.service.js';
import {
  ERROR_CODES,
  INFERENCE_TYPES,
  MOVEMENT_TYPES,
  ORDER_STATUS,
  STOCK_STATUS,
} from '../utils/constants.js';
import { getJakartaDayRange } from '../utils/date.js';
import { formatIngredient } from './ingredient.service.js';
import * as ingredientRepository from '../repositories/ingredient.repository.js';
import * as shiftRepository from '../repositories/shift.repository.js';
import * as stockRepository from '../repositories/stock.repository.js';
import * as inferenceLogRepository from '../repositories/inferenceLog.repository.js';

export function formatLowStockItem(ingredient) {
  const formatted = formatIngredient(ingredient);
  return {
    id: formatted.id,
    code: formatted.code,
    name: formatted.name,
    unit: formatted.unit,
    currentStock: formatted.currentStock,
    minStock: formatted.minStock,
    criticalStock: formatted.criticalStock,
    status: formatted.status,
  };
}

export function formatStockMovement(movement) {
  return {
    id: movement.id,
    ingredientId: movement.ingredientId,
    ingredientName: movement.ingredient?.name ?? null,
    type: movement.type,
    quantity: Number(movement.quantity),
    orderId: movement.orderId ?? null,
    shiftId: movement.shiftId ?? null,
    note: movement.note ?? null,
    createdById: movement.createdById,
    createdAt: movement.createdAt,
  };
}

export async function getStockStatus() {
  const rows = await ingredientRepository.findAllActive();
  return rows.map(formatIngredient);
}

export async function getLowStockItems() {
  const rows = await ingredientRepository.findAllActive();

  return rows
    .map(formatIngredient)
    .filter((item) => item.isLow)
    .map((item) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      currentStock: item.currentStock,
      minStock: item.minStock,
      criticalStock: item.criticalStock,
      status: item.status,
    }));
}

export async function getStockRisk({ userId }) {
  if (!env.features.stockRiskModel) {
    throw new ApiError({
      statusCode: 404,
      message: 'Fitur prediksi risiko stok tidak aktif',
      code: ERROR_CODES.FEATURE_DISABLED,
    });
  }

  const requestPayload = await buildForecastPayload();
  if (requestPayload.ingredients.length === 0) {
    return [];
  }

  try {
    const { data: aiResponse, latencyMs } = await requestStockRisk(requestPayload);
    const validRiskLevels = new Set(['AMAN', 'WASPADA', 'KRITIS']);
    const validResponse =
      Array.isArray(aiResponse) &&
      aiResponse.every(
        (item) =>
          item &&
          Number.isInteger(item.ingredientId) &&
          item.ingredientId > 0 &&
          validRiskLevels.has(item.riskLevel) &&
          typeof item.probability === 'number' &&
          Number.isFinite(item.probability) &&
          item.probability >= 0 &&
          item.probability <= 1
      );

    if (!validResponse) {
      throw new ApiError({
        statusCode: 503,
        message: 'Format respons prediksi risiko stok tidak valid',
        code: ERROR_CODES.AI_UNAVAILABLE,
      });
    }

    await inferenceLogRepository.create({
      type: INFERENCE_TYPES.STOCK_RISK,
      userId,
      requestPayload,
      responsePayload: aiResponse,
      modelName: aiResponse[0]?.modelVersion || 'risk-v1',
      latencyMs,
      status: 'SUCCESS',
    });

    return aiResponse;
  } catch (err) {
    await inferenceLogRepository.create({
      type: INFERENCE_TYPES.STOCK_RISK,
      userId,
      requestPayload,
      responsePayload: {},
      modelName: 'risk-v1',
      latencyMs: err.latencyMs || 0,
      status: 'FAILED',
      errorMessage: err.upstreamDetail || err.message,
    });

    throw err;
  }
}

export async function recordIncomingStock({ items, userId }) {
  const openShift = await shiftRepository.findLatestOpen();

  if (!openShift) {
    throw ApiError.conflict(
      'Tidak ada shift yang sedang OPEN. Buka shift terlebih dahulu sebelum mencatat barang masuk.',
      ERROR_CODES.SHIFT_NOT_OPEN
    );
  }

  const uniqueIngredientIds = [...new Set(items.map((item) => item.ingredientId))];
  const ingredients = await ingredientRepository.findFullActiveByIds(uniqueIngredientIds);

  if (ingredients.length !== uniqueIngredientIds.length) {
    const foundIds = new Set(ingredients.map((ing) => ing.id));
    const missingIds = uniqueIngredientIds.filter((id) => !foundIds.has(id));
    throw ApiError.notFound(`Bahan baku tidak ditemukan atau tidak aktif: ID ${missingIds.join(', ')}`);
  }

  return stockRepository.runInTransaction(async (tx) => {
    // Kunci shift agar barang masuk tidak terlewat oleh perhitungan tutup shift yang sedang berjalan
    const shiftLocked = await shiftRepository.lockOpenById(openShift.id, tx);
    if (!shiftLocked) {
      throw ApiError.conflict(
        'Tidak ada shift yang sedang OPEN. Buka shift terlebih dahulu sebelum mencatat barang masuk.',
        ERROR_CODES.SHIFT_NOT_OPEN
      );
    }

    const results = [];
    // Urut berdasarkan id bahan agar urutan lock konsisten antar transaksi
    const sortedItems = [...items].sort((a, b) => a.ingredientId - b.ingredientId);

    for (const item of sortedItems) {
      await ingredientRepository.incrementStock(item.ingredientId, item.quantity, tx);

      const movement = await stockRepository.createMovement(
        {
          ingredientId: item.ingredientId,
          type: MOVEMENT_TYPES.INCOMING,
          quantity: item.quantity,
          shiftId: openShift.id,
          note: item.note?.trim() ? item.note.trim() : null,
          createdById: userId,
        },
        true,
        tx
      );

      results.push(formatStockMovement(movement));
    }

    return results;
  });
}

export async function listStockMovements({ ingredientId, date, type, page = 1, limit = 20 } = {}) {
  const where = {};

  if (ingredientId) {
    where.ingredientId = ingredientId;
  }

  if (type) {
    where.type = type;
  }

  if (date) {
    const { start, end } = getJakartaDayRange(date);
    where.createdAt = {
      gte: start,
      lte: end,
    };
  }

  const { total, movements } = await stockRepository.findMovements(where, {
    skip: (page - 1) * limit,
    take: limit,
  });
  return {
    items: movements.map(formatStockMovement),
    pagination: { page, limit, total },
  };
}

export async function getDailyStockSummary({ date } = {}) {
  const targetDateStr = date || getJakartaDateString(new Date());
  const dateObj = new Date(`${targetDateStr}T00:00:00.000Z`);

  const [ingredients, shifts] = await Promise.all([
    ingredientRepository.findAllActive(),
    shiftRepository.findByDateDetailed(dateObj),
  ]);

  const summary = ingredients.map((ing) => {
    const countsForIng = shifts
      .map((s) => s.stockCounts.find((sc) => sc.ingredientId === ing.id))
      .filter(Boolean);

    if (countsForIng.length === 0) {
      const current = Number(ing.currentStock);
      return {
        ingredientId: ing.id,
        code: ing.code,
        name: ing.name,
        unit: ing.unit,
        openingStock: current,
        incomingStock: 0,
        usedStock: 0,
        expectedStock: current,
        physicalStock: current,
        difference: 0,
      };
    }

    const openingStock = Number(countsForIng[0].openingStock);
    const incomingStock = Number(
      countsForIng.reduce((sum, c) => sum + Number(c.incomingStock), 0).toFixed(2)
    );
    const usedStock = Number(
      countsForIng.reduce((sum, c) => sum + Number(c.usedStock), 0).toFixed(2)
    );
    const expectedStock = Number((openingStock + incomingStock - usedStock).toFixed(2));
    const physicalStock = Number(countsForIng[countsForIng.length - 1].physicalStock);
    const difference = Number(
      countsForIng.reduce((sum, c) => sum + Number(c.difference), 0).toFixed(2)
    );

    return {
      ingredientId: ing.id,
      code: ing.code,
      name: ing.name,
      unit: ing.unit,
      openingStock,
      incomingStock,
      usedStock,
      expectedStock,
      physicalStock,
      difference,
    };
  });

  return {
    date: targetDateStr,
    shiftsCount: shifts.length,
    items: summary,
  };
}

export async function listDailyStock({ date, ingredientId }) {
  const day = new Date(`${date}T00:00:00.000Z`);
  const { start, end } = getJakartaDayRange(date);
  const shifts = await prisma.shift.findMany({
    where: { date: day },
    include: {
      stockCounts: {
        include: { ingredient: true },
        orderBy: { ingredientId: 'asc' },
      },
    },
    orderBy: [{ shiftNumber: 'asc' }, { id: 'asc' }],
  });
  if (shifts.length === 0) return [];

  const ingredients = await prisma.ingredient.findMany({
    where: {
      isActive: true,
      ...(ingredientId ? { id: ingredientId } : {}),
    },
    orderBy: { id: 'asc' },
  });
  const shiftIds = shifts.map((shift) => shift.id);
  const movements = await prisma.stockMovement.findMany({
    where: {
      shiftId: { in: shiftIds },
      createdAt: { gte: start, lte: end },
      ...(ingredientId ? { ingredientId } : {}),
    },
  });

  const completedOrderIds = new Set(
    (await prisma.order.findMany({
      where: { shiftId: { in: shiftIds }, status: ORDER_STATUS.COMPLETED },
      select: { id: true },
    })).map((order) => order.id)
  );
  const movementTotals = new Map();
  for (const movement of movements) {
    const totals = movementTotals.get(movement.ingredientId) ?? { incoming: 0, used: 0, net: 0 };
    const quantity = Number(movement.quantity);
    totals.net += quantity;
    if (movement.type === MOVEMENT_TYPES.INCOMING) totals.incoming += quantity;
    if (
      movement.type === MOVEMENT_TYPES.SALE &&
      movement.orderId != null &&
      completedOrderIds.has(movement.orderId)
    ) totals.used += Math.abs(quantity);
    movementTotals.set(movement.ingredientId, totals);
  }

  const firstCounts = new Map();
  const lastCounts = new Map();
  for (const shift of shifts) {
    for (const count of shift.stockCounts) {
      if (!firstCounts.has(count.ingredientId)) firstCounts.set(count.ingredientId, count);
      lastCounts.set(count.ingredientId, { count, shift });
    }
  }

  // Stok fisik penutupan hari sebelumnya menjadi stok awal hari, bila tersedia.
  const previousClosedShift = await prisma.shift.findFirst({
    where: { status: 'CLOSED', date: { lt: day } },
    orderBy: [{ date: 'desc' }, { shiftNumber: 'desc' }, { id: 'desc' }],
    include: { stockCounts: true },
  });
  const previousPhysical = new Map(
    (previousClosedShift?.stockCounts ?? []).map((count) => [count.ingredientId, Number(count.physicalStock)])
  );

  return ingredients.map((ingredient) => {
    const totals = movementTotals.get(ingredient.id) ?? { incoming: 0, used: 0, net: 0 };
    const firstCount = firstCounts.get(ingredient.id);
    const lastEntry = lastCounts.get(ingredient.id);
    const openingStock = firstCount
      ? Number(firstCount.openingStock)
      : previousPhysical.get(ingredient.id) ?? Number((Number(ingredient.currentStock) - totals.net).toFixed(2));
    const closingStockSystem = Number((openingStock + totals.incoming - totals.used).toFixed(2));
    const closingStockPhysical = lastEntry?.shift.status === 'CLOSED'
      ? Number(lastEntry.count.physicalStock)
      : null;
    const difference = closingStockPhysical == null
      ? null
      : Number((closingStockPhysical - closingStockSystem).toFixed(2));
    const currentStock = closingStockPhysical ?? closingStockSystem;

    let status = STOCK_STATUS.AMAN;
    if (currentStock <= Number(ingredient.criticalStock)) status = STOCK_STATUS.KRITIS;
    else if (currentStock <= Number(ingredient.minStock)) status = STOCK_STATUS.WASPADA;

    return {
      date,
      ingredientId: ingredient.id,
      ingredientCode: ingredient.code,
      ingredientName: ingredient.name,
      unit: ingredient.unit,
      openingStock,
      incomingStock: Number(totals.incoming.toFixed(2)),
      usedStock: Number(totals.used.toFixed(2)),
      closingStockSystem,
      closingStockPhysical,
      difference,
      status,
      dataSource: ingredient.dataSource,
    };
  });
}
