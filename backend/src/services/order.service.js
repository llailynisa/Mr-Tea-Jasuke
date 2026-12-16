import prisma from '../config/prisma.js';
import ApiError from '../utils/ApiError.js';
import { ERROR_CODES, MOVEMENT_TYPES, ORDER_STATUS } from '../utils/constants.js';
import { getJakartaDayRange } from '../utils/date.js';
import * as ingredientRepository from '../repositories/ingredient.repository.js';
import * as menuRepository from '../repositories/menu.repository.js';
import * as orderRepository from '../repositories/order.repository.js';
import * as shiftRepository from '../repositories/shift.repository.js';
import * as stockRepository from '../repositories/stock.repository.js';
import { formatIngredient } from './ingredient.service.js';
import { generateDailyRecap } from './recap.service.js';
import * as shiftRepository from '../repositories/shift.repository.js';
import * as menuRepository from '../repositories/menu.repository.js';
import * as ingredientRepository from '../repositories/ingredient.repository.js';
import * as stockRepository from '../repositories/stock.repository.js';
import * as orderRepository from '../repositories/order.repository.js';

export function formatOrder(order) {
  return {
    id: order.id,
    shiftId: order.shiftId,
    createdById: order.createdById,
    channel: order.channel,
    paymentMethod: order.paymentMethod,
    status: order.status,
    totalAmount: order.totalAmount,
    cancelledAt: order.cancelledAt ?? null,
    cancelledById: order.cancelledById ?? null,
    cancelReason: order.cancelReason ?? null,
    createdAt: order.createdAt,
    items: (order.items ?? []).map((item) => ({
      id: item.id,
      orderId: item.orderId,
      menuItemId: item.menuItemId,
      menuName: item.menuItem?.name ?? null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.subtotal,
    })),
  };
}

export async function createOrder({ channel, paymentMethod, items, userId }) {
  const openShift = await shiftRepository.findLatestOpen();

  if (!openShift) {
    throw ApiError.conflict(
      'Tidak ada shift yang sedang OPEN. Buka shift terlebih dahulu sebelum mencatat pesanan.',
      ERROR_CODES.SHIFT_NOT_OPEN
    );
  }

  // Gabungkan item dengan menuItemId yang sama agar kalkulasi harga & stok akurat
  const aggregatedItemsMap = new Map();
  for (const item of items) {
    const currentQty = aggregatedItemsMap.get(item.menuItemId) ?? 0;
    aggregatedItemsMap.set(item.menuItemId, currentQty + item.quantity);
  }

  const menuItemIds = [...aggregatedItemsMap.keys()];
  const menuItems = await menuRepository.findActiveWithRecipesByIds(menuItemIds);

  if (menuItems.length !== menuItemIds.length) {
    const foundIds = new Set(menuItems.map((m) => m.id));
    const missingIds = menuItemIds.filter((id) => !foundIds.has(id));
    throw ApiError.notFound(`Menu tidak ditemukan atau tidak aktif: ID ${missingIds.join(', ')}`);
  }

  const menuMap = new Map(menuItems.map((m) => [m.id, m]));

  // Hitung item pesanan di server dan akumulasi kebutuhan bahan baku
  let totalAmount = 0;
  const orderItemsData = [];
  const ingredientUsageMap = new Map();

  for (const [menuItemId, quantity] of aggregatedItemsMap.entries()) {
    const menu = menuMap.get(menuItemId);
    const unitPrice = menu.price;
    const subtotal = unitPrice * quantity;
    totalAmount += subtotal;

    orderItemsData.push({
      menuItemId,
      quantity,
      unitPrice,
      subtotal,
    });

    for (const recipe of menu.recipes) {
      const requiredQty = Number(recipe.quantity) * quantity;
      const prevQty = ingredientUsageMap.get(recipe.ingredientId) ?? 0;
      ingredientUsageMap.set(recipe.ingredientId, Number((prevQty + requiredQty).toFixed(2)));
    }
  }

  return orderRepository.runInTransaction(async (tx) => {
    // Kunci shift lebih dulu: order tidak boleh menyelinap masuk ke shift yang sedang/baru ditutup
    const shiftLocked = await shiftRepository.lockOpenById(openShift.id, tx);
    if (!shiftLocked) {
      throw ApiError.conflict(
        'Tidak ada shift yang sedang OPEN. Buka shift terlebih dahulu sebelum mencatat pesanan.',
        ERROR_CODES.SHIFT_NOT_OPEN
      );
    }

    const usedIngredientIds = [...ingredientUsageMap.keys()];

    if (usedIngredientIds.length > 0) {
      const currentIngredients = await ingredientRepository.findByIds(usedIngredientIds, tx);

      const ingredientMap = new Map(currentIngredients.map((ing) => [ing.id, ing]));
      const insufficient = [];
      const inactive = [];

      for (const [ingredientId, requiredQty] of ingredientUsageMap.entries()) {
        const ing = ingredientMap.get(ingredientId);
        const available = ing ? Number(ing.currentStock) : 0;
        if (ing && !ing.isActive) {
          inactive.push(ing.name);
        } else if (!ing || available < requiredQty) {
          insufficient.push(
            `${ing?.name ?? `ID ${ingredientId}`} (butuh ${requiredQty} ${ing?.unit ?? ''}, tersedia ${available} ${ing?.unit ?? ''})`.trim()
          );
        }
      }

      if (inactive.length > 0) {
        throw ApiError.conflict(
          `Menu tidak dapat dipesan karena bahan baku nonaktif: ${[...new Set(inactive)].join(', ')}. Aktifkan kembali bahan atau perbarui resep menu.`
        );
      }

      if (insufficient.length > 0) {
        throw ApiError.conflict(`Stok bahan baku tidak mencukupi: ${insufficient.join('; ')}`);
      }
    }

    const createdOrder = await orderRepository.createWithItems(
      {
        shiftId: openShift.id,
        createdById: userId,
        channel,
        paymentMethod,
        status: ORDER_STATUS.COMPLETED,
        totalAmount,
        items: {
          create: orderItemsData,
        },
      },
      tx
    );

    // Urut berdasarkan id bahan agar urutan lock konsisten antar transaksi
    const sortedUsage = [...ingredientUsageMap.entries()].sort(([a], [b]) => a - b);
    for (const [ingredientId, requiredQty] of sortedUsage) {
      const ok = await ingredientRepository.decrementStockIfEnough(ingredientId, requiredQty, tx);
      if (!ok) {
        // Stok berubah oleh transaksi lain setelah pengecekan awal -> batalkan seluruh order
        throw ApiError.conflict('Stok bahan baku tidak mencukupi (berubah saat pesanan diproses). Silakan coba lagi.');
      }

      await stockRepository.createMovement(
        {
          ingredientId,
          type: MOVEMENT_TYPES.SALE,
          quantity: -requiredQty,
          orderId: createdOrder.id,
          shiftId: openShift.id,
          note: `Penjualan Order #${createdOrder.id}`,
          createdById: userId,
        },
        false,
        tx
      );
    }

    await shiftRepository.incrementMetrics(
      openShift.id,
      { revenueDelta: totalAmount, ordersDelta: 1 },
      tx
    );

    const allActiveIngredients = await ingredientRepository.findAllActive(tx);

    const lowStock = allActiveIngredients
      .map(formatIngredient)
      .filter((ing) => ing.isLow)
      .map((ing) => ({
        id: ing.id,
        code: ing.code,
        name: ing.name,
        unit: ing.unit,
        currentStock: ing.currentStock,
        minStock: ing.minStock,
        criticalStock: ing.criticalStock,
        status: ing.status,
      }));

    return {
      order: formatOrder(createdOrder),
      lowStock,
    };
  });
}

export async function listOrders({
  date,
  shiftId,
  channel,
  paymentMethod,
  page = 1,
  limit = 20,
} = {}) {
  const where = {};

  if (shiftId) {
    where.shiftId = shiftId;
  }

  if (channel) {
    where.channel = channel;
  }

  if (paymentMethod) {
    where.paymentMethod = paymentMethod;
  }

  if (date) {
    const { start, end } = getJakartaDayRange(date);
    where.createdAt = {
      gte: start,
      lte: end,
    };
  }

  const skip = (page - 1) * limit;
  const { total, orders } = await orderRepository.findPaginated(where, { skip, take: limit });

  return {
    items: orders.map(formatOrder),
    pagination: {
      page,
      limit,
      total,
    },
  };
}

export async function getOrderById(id) {
  const order = await orderRepository.findById(id);

  if (!order) {
    throw ApiError.notFound('Pesanan tidak ditemukan');
  }

  return formatOrder(order);
}

/** Batalkan pesanan dan pulihkan persis pemakaian stok yang dicatat saat transaksi awal. */
export async function cancelOrder(id, userId, reason) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id },
      include: {
        items: {
          include: { menuItem: { select: { name: true } } },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!order) throw ApiError.notFound('Pesanan tidak ditemukan');
    if (order.status !== ORDER_STATUS.COMPLETED) {
      throw ApiError.conflict('Pesanan sudah dibatalkan');
    }
    // Ikuti urutan lock shift -> stok yang digunakan order, incoming, dan tutup shift.
    const shiftLocked = await shiftRepository.lockOpenById(order.shiftId, tx);
    if (!shiftLocked) {
      throw ApiError.conflict('Pesanan tidak dapat dibatalkan karena shift sudah ditutup');
    }
    const orderShift = await tx.shift.findUnique({ where: { id: order.shiftId }, select: { date: true } });

    const saleMovements = await tx.stockMovement.findMany({
      where: { orderId: id, type: MOVEMENT_TYPES.SALE },
      orderBy: { id: 'asc' },
    });

    // Conditional update mencegah dua request bersamaan mengembalikan stok dua kali.
    const changed = await tx.order.updateMany({
      where: { id, status: ORDER_STATUS.COMPLETED },
      data: {
        status: ORDER_STATUS.CANCELLED,
        cancelledAt: new Date(),
        cancelledById: userId,
        cancelReason: reason,
      },
    });
    if (changed.count !== 1) throw ApiError.conflict('Pesanan sudah dibatalkan');

    for (const sale of saleMovements) {
      const restoredQty = Math.abs(Number(sale.quantity));
      await tx.ingredient.update({
        where: { id: sale.ingredientId },
        data: { currentStock: { increment: restoredQty } },
      });
      await tx.stockMovement.create({
        data: {
          ingredientId: sale.ingredientId,
          type: MOVEMENT_TYPES.ADJUSTMENT,
          quantity: restoredQty,
          orderId: id,
          shiftId: order.shiftId,
          note: `Pembatalan Order #${id}`,
          createdById: userId,
        },
      });
    }

    // Hitung ulang dari pesanan selesai agar shift tetap akurat meski ada pembatalan bersamaan.
    const totals = await tx.order.aggregate({
      where: { shiftId: order.shiftId, status: ORDER_STATUS.COMPLETED },
      _sum: { totalAmount: true },
      _count: { _all: true },
    });
    await tx.shift.update({
      where: { id: order.shiftId },
      data: {
        totalRevenue: totals._sum.totalAmount ?? 0,
        totalOrders: totals._count._all,
      },
    });

    const recapDate = orderShift.date.toISOString().slice(0, 10);
    const recapExists = await tx.dailyRecap.findUnique({
      where: { date: new Date(`${recapDate}T00:00:00.000Z`) },
      select: { id: true },
    });
    if (recapExists) await generateDailyRecap(recapDate, tx);

    const cancelledOrder = await tx.order.findUnique({
      where: { id },
      include: {
        items: {
          include: { menuItem: { select: { name: true } } },
          orderBy: { id: 'asc' },
        },
      },
    });
    return formatOrder(cancelledOrder);
  });
}
