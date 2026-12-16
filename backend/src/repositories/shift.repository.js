import prisma from '../config/prisma.js';

export const findLatestOpen = (tx = prisma) =>
  tx.shift.findFirst({
    where: { status: 'OPEN' },
    orderBy: { openedAt: 'desc' },
  });

export const findLatestOpenWithOpener = (tx = prisma) =>
  tx.shift.findFirst({
    where: { status: 'OPEN' },
    include: {
      openedBy: {
        select: { name: true },
      },
    },
    orderBy: { openedAt: 'desc' },
  });

export const findLatestClosedExcluding = (excludeShiftId, tx = prisma) =>
  tx.shift.findFirst({
    where: {
      status: 'CLOSED',
      id: { not: excludeShiftId },
    },
    orderBy: [{ closedAt: 'desc' }, { id: 'desc' }],
    include: {
      stockCounts: true,
    },
  });

export const findAll = (where, tx = prisma) =>
  tx.shift.findMany({
    where,
    include: {
      openedBy: {
        select: { name: true },
      },
    },
    orderBy: [{ date: 'desc' }, { shiftNumber: 'asc' }],
  });

export const findByIdWithOpener = (id, tx = prisma) =>
  tx.shift.findUnique({
    where: { id },
    include: {
      openedBy: {
        select: { name: true },
      },
    },
  });

export const findByIdDetailed = (id, tx = prisma) =>
  tx.shift.findUnique({
    where: { id },
    include: {
      openedBy: {
        select: { name: true },
      },
      stockCounts: {
        include: {
          ingredient: {
            select: { name: true, unit: true },
          },
        },
        orderBy: { ingredientId: 'asc' },
      },
    },
  });

export const findByDate = (dateObj, tx = prisma) =>
  tx.shift.findMany({
    where: { date: dateObj },
    orderBy: { shiftNumber: 'asc' },
  });

export const findByDateWithStockCounts = (dateObj, tx = prisma) =>
  tx.shift.findMany({
    where: { date: dateObj },
    include: {
      stockCounts: true,
    },
    orderBy: { shiftNumber: 'asc' },
  });

export const create = (data, tx = prisma) =>
  tx.shift.create({
    data,
    include: {
      openedBy: {
        select: { name: true },
      },
    },
  });

export const incrementMetrics = (id, { revenueDelta, ordersDelta }, tx = prisma) =>
  tx.shift.update({
    where: { id },
    data: {
      totalRevenue: { increment: revenueDelta },
      totalOrders: { increment: ordersDelta },
    },
  });

export const decrementMetrics = (id, { revenueDelta, ordersDelta }, tx = prisma) =>
  tx.shift.update({
    where: { id },
    data: {
      totalRevenue: { decrement: revenueDelta },
      totalOrders: { decrement: ordersDelta },
    },
  });

export const upsertStockCount = (shiftId, ingredientId, payload, tx = prisma) =>
  tx.shiftStockCount.upsert({
    where: {
      shiftId_ingredientId: {
        shiftId,
        ingredientId,
      },
    },
    update: payload,
    create: {
      shiftId,
      ingredientId,
      ...payload,
    },
  });

export const updateClosedDetailed = (id, data, tx = prisma) =>
  tx.shift.update({
    where: { id },
    data,
    include: {
      openedBy: {
        select: { name: true },
      },
      stockCounts: {
        include: {
          ingredient: {
            select: { name: true, unit: true },
          },
        },
        orderBy: { ingredientId: 'asc' },
      },
    },
  });

// Transaksi tutup shift mengerjakan banyak query berurutan, jadi timeout default 5 detik dinaikkan
export const runInTransaction = (callback) =>
  prisma.$transaction(callback, { maxWait: 5000, timeout: 20000 });

// Serialisasi pembukaan shift, termasuk saat belum ada baris OPEN yang bisa dikunci.
export const lockShiftOpening = (tx) =>
  tx.$queryRaw`SELECT TRUE AS locked FROM (SELECT pg_advisory_xact_lock(842001)) AS shift_open_lock`;

/**
 * Mengunci baris shift (SELECT-for-update ala UPDATE no-op) hanya jika masih OPEN.
 * Dipanggil di AWAL setiap transaksi yang mengubah stok/omzet shift (order, cancel, barang masuk, tutup shift)
 * sehingga semuanya berjalan serial per shift dan urutan lock selalu sama: shift -> bahan baku.
 * Mengembalikan false jika shift sudah CLOSED / tidak ada.
 */
export const lockOpenById = async (id, tx = prisma) => {
  const { count } = await tx.shift.updateMany({
    where: { id, status: 'OPEN' },
    data: { status: 'OPEN' },
  });
  return count === 1;
};

export const findLatestBeforeDate = (dateObj, tx = prisma) =>
  tx.shift.findFirst({
    where: { date: { lt: dateObj } },
    orderBy: [{ date: 'desc' }, { shiftNumber: 'desc' }],
  });

export const findByDateDetailed = (dateObj, tx = prisma) =>
  tx.shift.findMany({
    where: { date: dateObj },
    include: {
      stockCounts: {
        orderBy: { ingredientId: 'asc' },
      },
    },
    orderBy: { shiftNumber: 'asc' },
  });
