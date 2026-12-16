import ApiError from '../utils/ApiError.js';
import {
  ERROR_CODES,
  MOVEMENT_TYPES,
  SHIFT_STATUS,
} from '../utils/constants.js';
import { getJakartaDateOnly, getJakartaDateString } from '../utils/date.js';
import { aggregateShiftMovements } from '../utils/stockMovements.js';
import { generateDailyRecap } from './recap.service.js';
import * as shiftRepository from '../repositories/shift.repository.js';
import * as ingredientRepository from '../repositories/ingredient.repository.js';
import * as stockRepository from '../repositories/stock.repository.js';
import * as orderRepository from '../repositories/order.repository.js';
import * as recapRepository from '../repositories/recap.repository.js';

export function formatShiftStockCount(sc) {
  return {
    id: sc.id,
    shiftId: sc.shiftId,
    ingredientId: sc.ingredientId,
    ingredientName: sc.ingredient?.name ?? null,
    unit: sc.ingredient?.unit ?? null,
    openingStock: Number(sc.openingStock),
    incomingStock: Number(sc.incomingStock),
    usedStock: Number(sc.usedStock),
    expectedStock: Number(sc.expectedStock),
    physicalStock: Number(sc.physicalStock),
    difference: Number(sc.difference),
  };
}

export function formatShift(shift, { includeStockCounts = true, initialStocks = null } = {}) {
  const base = {
    id: shift.id,
    date: shift.date instanceof Date ? shift.date.toISOString().slice(0, 10) : shift.date,
    shiftNumber: shift.shiftNumber,
    status: shift.status,
    openedById: shift.openedById,
    openedByName: shift.openedBy?.name ?? null,
    closedById: shift.closedById ?? null,
    openedAt: shift.openedAt,
    closedAt: shift.closedAt ?? null,
    totalRevenue: shift.totalRevenue,
    totalOrders: shift.totalOrders,
  };

  if (!includeStockCounts) {
    return base;
  }

  if (initialStocks) {
    base.stockCounts = initialStocks;
  } else {
    base.stockCounts = (shift.stockCounts ?? []).map(formatShiftStockCount);
  }

  return base;
}

async function buildInitialStockCountsForOpenShift(shift) {
  const [activeIngredients, lastClosedShift, shiftMovements] = await Promise.all([
    ingredientRepository.findAllActive(),
    shiftRepository.findLatestClosedExcluding(shift.id),
    stockRepository.findMovementsByShiftId(shift.id),
  ]);

  const prevClosedMap = new Map(
    (lastClosedShift?.stockCounts ?? []).map((sc) => [sc.ingredientId, Number(sc.physicalStock)])
  );

  const { incomingMap, usedMap } = aggregateShiftMovements(shiftMovements);

  return activeIngredients.map((ing) => {
    const currentStock = Number(ing.currentStock);
    const incomingStock = Number((incomingMap.get(ing.id) ?? 0).toFixed(2));
    const usedStock = Number((usedMap.get(ing.id) ?? 0).toFixed(2));
    const openingStock = prevClosedMap.has(ing.id)
      ? prevClosedMap.get(ing.id)
      : Number((currentStock - incomingStock + usedStock).toFixed(2));
    const expectedStock = Number((openingStock + incomingStock - usedStock).toFixed(2));

    return {
      id: 0,
      shiftId: shift.id,
      ingredientId: ing.id,
      ingredientName: ing.name,
      unit: ing.unit,
      openingStock,
      incomingStock,
      usedStock,
      expectedStock,
      physicalStock: currentStock,
      difference: 0,
    };
  });
}

export async function listShifts({ date, status } = {}) {
  const where = {};

  if (date) {
    where.date = new Date(`${date}T00:00:00.000Z`);
  }

  if (status) {
    where.status = status;
  }

  const shifts = await shiftRepository.findAll(where);
  return shifts.map((s) => formatShift(s, { includeStockCounts: false }));
}

export async function getCurrentShift() {
  const openShift = await shiftRepository.findLatestOpenWithOpener();

  if (!openShift) {
    return null;
  }

  const initialStocks = await buildInitialStockCountsForOpenShift(openShift);
  return formatShift(openShift, { includeStockCounts: true, initialStocks });
}

export async function getShiftById(id) {
  const shift = await shiftRepository.findByIdDetailed(id);

  if (!shift) {
    throw ApiError.notFound('Shift tidak ditemukan');
  }

  if (shift.status === SHIFT_STATUS.OPEN && shift.stockCounts.length === 0) {
    const initialStocks = await buildInitialStockCountsForOpenShift(shift);
    return formatShift(shift, { includeStockCounts: true, initialStocks });
  }

  return formatShift(shift, { includeStockCounts: true });
}

function toDateString(date) {
  return date instanceof Date ? date.toISOString().slice(0, 10) : String(date);
}

/**
 * Hari yang shift 3-nya tidak pernah ditutup (mis. hanya 2 shift) tidak akan punya rekap harian.
 * Saat Shift 1 hari baru dibuka (artinya semua shift hari sebelumnya sudah CLOSED), buatkan rekap susulan
 * untuk hari terakhir yang belum punya rekap. Kegagalan di sini tidak boleh menghalangi pembukaan shift.
 */
async function backfillPreviousDayRecap(todayDate) {
  try {
    const lastShift = await shiftRepository.findLatestBeforeDate(todayDate);
    if (!lastShift) return;

    const existingRecap = await recapRepository.findByDate(lastShift.date);
    if (existingRecap) return;

    await generateDailyRecap(lastShift.date);
  } catch (err) {
    console.error('[RECAP] Gagal membuat rekap susulan hari sebelumnya:', err.message);
  }
}

export async function openShift({ shiftNumber, userId }) {
  const todayDate = getJakartaDateOnly();
  const createdShift = await shiftRepository.runInTransaction(async (tx) => {
    // Advisory lock juga melindungi kasus ketika belum ada baris OPEN untuk dikunci.
    await shiftRepository.lockShiftOpening(tx);

    const existingOpenShift = await shiftRepository.findLatestOpen(tx);
    if (existingOpenShift) {
      const openDateStr = toDateString(existingOpenShift.date);
      const isStale = openDateStr < getJakartaDateString();
      throw ApiError.conflict(
        isStale
          ? `Shift ${existingOpenShift.shiftNumber} tanggal ${openDateStr} masih OPEN dan belum ditutup. ` +
              'Tutup shift tersebut (input stok fisik) terlebih dahulu sebelum membuka shift baru.'
          : `Masih ada shift ${existingOpenShift.shiftNumber} yang berstatus OPEN. Tutup shift aktif terlebih dahulu.`
      );
    }

    const todayShifts = await shiftRepository.findByDate(todayDate, tx);
    const duplicateShift = todayShifts.find((s) => s.shiftNumber === shiftNumber);
    if (duplicateShift) {
      throw ApiError.conflict(`Shift ${shiftNumber} pada hari ini sudah pernah dibuka.`);
    }
    if (shiftNumber === 1 && todayShifts.length > 0) {
      throw ApiError.conflict('Shift 1 hanya dapat dibuka sebagai shift pertama pada hari berjalan.');
    }
    if (shiftNumber > 1) {
      const prevShift = todayShifts.find((s) => s.shiftNumber === shiftNumber - 1);
      if (!prevShift || prevShift.status !== SHIFT_STATUS.CLOSED) {
        throw ApiError.conflict(
          `Shift ${shiftNumber} hanya dapat dibuka setelah Shift ${shiftNumber - 1} selesai ditutup.`
        );
      }
    }

    return shiftRepository.create({
      date: todayDate,
      shiftNumber,
      status: SHIFT_STATUS.OPEN,
      openedById: userId,
    }, tx);
  });

  if (shiftNumber === 1) {
    await backfillPreviousDayRecap(todayDate);
  }

  const initialStocks = await buildInitialStockCountsForOpenShift(createdShift);
  return formatShift(createdShift, { includeStockCounts: true, initialStocks });
}

function assertCountsComplete(activeIngredients, counts) {
  const countMap = new Map(counts.map((c) => [c.ingredientId, Number(c.physicalStock)]));
  const activeIdSet = new Set(activeIngredients.map((ing) => ing.id));

  // Pastikan seluruh bahan baku aktif diinput dan tidak ada ID bahan tidak dikenal
  const missingIngredients = activeIngredients.filter((ing) => !countMap.has(ing.id));
  const unknownIngredientIds = counts
    .filter((c) => !activeIdSet.has(c.ingredientId))
    .map((c) => c.ingredientId);

  if (missingIngredients.length === 0 && unknownIngredientIds.length === 0) {
    return countMap;
  }

  const validationErrors = [];
  if (missingIngredients.length > 0) {
    validationErrors.push({
      field: 'counts',
      message: `Hasil hitung fisik wajib mencakup seluruh bahan baku aktif. Belum diisi: ${missingIngredients
        .map((i) => `${i.code} (${i.name})`)
        .join(', ')}`,
    });
  }
  if (unknownIngredientIds.length > 0) {
    validationErrors.push({
      field: 'counts',
      message: `Bahan baku tidak ditemukan atau tidak aktif: ID ${unknownIngredientIds.join(', ')}`,
    });
  }
  throw ApiError.badRequest('Validasi input gagal', validationErrors);
}

export async function closeShift({ shiftId, counts, userId }) {
  const shift = await shiftRepository.findByIdWithOpener(shiftId);

  if (!shift) {
    throw ApiError.notFound('Shift tidak ditemukan');
  }

  if (shift.status === SHIFT_STATUS.CLOSED) {
    throw ApiError.conflict(
      'Shift ini sudah berstatus CLOSED',
      ERROR_CODES.SHIFT_ALREADY_CLOSED
    );
  }

  return shiftRepository.runInTransaction(async (tx) => {
    // Kunci shift lebih dulu. Order/cancel/barang masuk yang sedang berjalan harus selesai dulu, dan yang
    // datang belakangan akan ditolak (shift CLOSED), sehingga semua data di bawah ini konsisten.
    const locked = await shiftRepository.lockOpenById(shift.id, tx);
    if (!locked) {
      throw ApiError.conflict(
        'Shift ini sudah berstatus CLOSED',
        ERROR_CODES.SHIFT_ALREADY_CLOSED
      );
    }

    // Baca data stok SETELAH shift terkunci, supaya tidak basi
    const activeIngredients = await ingredientRepository.findAllActive(tx);
    const countMap = assertCountsComplete(activeIngredients, counts);

    // Ambil stok fisik penutupan shift sebelumnya sebagai acuan openingStock
    const lastClosedShift = await shiftRepository.findLatestClosedExcluding(shift.id, tx);

    const prevClosedMap = new Map(
      (lastClosedShift?.stockCounts ?? []).map((sc) => [sc.ingredientId, Number(sc.physicalStock)])
    );

    const shiftMovements = await stockRepository.findMovementsByShiftId(shift.id, tx);
    const { incomingMap, usedMap } = aggregateShiftMovements(shiftMovements);

    for (const ing of activeIngredients) {
      const currentSystemStock = Number(ing.currentStock);
      const incomingStock = Number((incomingMap.get(ing.id) ?? 0).toFixed(2));
      const usedStock = Number((usedMap.get(ing.id) ?? 0).toFixed(2));

      const openingStock = prevClosedMap.has(ing.id)
        ? prevClosedMap.get(ing.id)
        : Number((currentSystemStock - incomingStock + usedStock).toFixed(2));

      const expectedStock = Number((openingStock + incomingStock - usedStock).toFixed(2));
      const physicalStock = Number(countMap.get(ing.id).toFixed(2));
      const difference = Number((physicalStock - expectedStock).toFixed(2));

      await shiftRepository.upsertStockCount(
        shift.id,
        ing.id,
        {
          openingStock,
          incomingStock,
          usedStock,
          expectedStock,
          physicalStock,
          difference,
        },
        tx
      );

      // Selaraskan stok sistem ke stok fisik dan catat mutasi ADJUSTMENT jika terdapat selisih
      await ingredientRepository.updateById(ing.id, { currentStock: physicalStock }, tx);

      if (difference !== 0) {
        await stockRepository.createMovement(
          {
            ingredientId: ing.id,
            type: MOVEMENT_TYPES.ADJUSTMENT,
            quantity: difference,
            shiftId: shift.id,
            note: `Penyesuaian tutup Shift ${shift.shiftNumber} (fisik ${physicalStock}, sistem ${expectedStock})`,
            createdById: userId,
          },
          false,
          tx
        );
      }
    }

    // Agregasi ulang total pesanan & omzet shift dari transaksi COMPLETED
    const completedOrders = await orderRepository.findCompletedAmountsByShiftId(shift.id, tx);

    const totalOrders = completedOrders.length;
    const totalRevenue = completedOrders.reduce((sum, o) => sum + o.totalAmount, 0);

    const closedShift = await shiftRepository.updateClosedDetailed(
      shift.id,
      {
        status: SHIFT_STATUS.CLOSED,
        closedById: userId,
        closedAt: new Date(),
        totalRevenue,
        totalOrders,
      },
      tx
    );

    // Rekap harian dibuat saat Shift 3 ditutup, atau saat menutup shift milik hari yang sudah lewat
    // (shift yang lupa ditutup kemarin) karena hari tersebut sudah pasti selesai.
    const isFinalShiftOfDay = closedShift.shiftNumber === 3;
    const isPastDay = toDateString(closedShift.date) < getJakartaDateString();

    let dailyRecap = null;
    if (isFinalShiftOfDay || isPastDay) {
      dailyRecap = await generateDailyRecap(closedShift.date, tx);
    }

    return {
      shift: formatShift(closedShift, { includeStockCounts: true }),
      dailyRecap,
    };
  });
}
