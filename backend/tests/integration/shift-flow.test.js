import request from 'supertest';
import app from '../../src/app.js';
import prisma from '../../src/config/prisma.js';
import { getJakartaDateOnly, getJakartaDateString } from '../../src/utils/date.js';

describe('Integration Test: Alur Tiga Shift & Rekap Harian (Batch 3)', () => {
  let ownerToken;
  let employeeToken;

  let todayStr;
  let todayDateObj;
  let activeIngredients = [];
  let initialStocksMap = new Map();
  let testMenu;

  beforeAll(async () => {
    const resOwner = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'owner', password: 'owner123' });
    ownerToken = resOwner.body.data.token;

    const resEmployee = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'karyawan', password: 'karyawan123' });
    employeeToken = resEmployee.body.data.token;

    todayStr = getJakartaDateString();
    todayDateObj = getJakartaDateOnly();

    // Database ini khusus test. Hapus seluruh riwayat agar stok fisik shift lama
    // tidak menjadi opening stock untuk alur yang sedang diuji.
    await prisma.stockMovement.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.shiftStockCount.deleteMany();
    await prisma.shift.deleteMany();
    await prisma.dailyRecap.deleteMany();

    activeIngredients = await prisma.ingredient.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });

    for (const ing of activeIngredients) {
      initialStocksMap.set(ing.id, Number(ing.currentStock));
      // Pastikan stok awal mencukupi untuk transaksi di 3 shift
      if (Number(ing.currentStock) < 2000) {
        await prisma.ingredient.update({
          where: { id: ing.id },
          data: { currentStock: 5000 },
        });
      }
    }

    testMenu = await prisma.menuItem.findFirst({
      where: {
        isActive: true,
        recipes: { some: { ingredient: { isActive: true } } },
      },
      include: { recipes: true },
      orderBy: { id: 'asc' },
    });
  });

  afterAll(async () => {
    const todayShifts = await prisma.shift.findMany({
      where: { date: todayDateObj },
      select: { id: true },
    });
    const shiftIds = todayShifts.map((s) => s.id);

    if (shiftIds.length > 0) {
      await prisma.stockMovement.deleteMany({ where: { shiftId: { in: shiftIds } } });
      await prisma.orderItem.deleteMany({ where: { order: { shiftId: { in: shiftIds } } } });
      await prisma.order.deleteMany({ where: { shiftId: { in: shiftIds } } });
      await prisma.shiftStockCount.deleteMany({ where: { shiftId: { in: shiftIds } } });
      await prisma.shift.deleteMany({ where: { id: { in: shiftIds } } });
    }

    await prisma.dailyRecap.deleteMany({ where: { date: todayDateObj } });

    for (const [id, stock] of initialStocksMap.entries()) {
      await prisma.ingredient.update({
        where: { id },
        data: { currentStock: stock },
      });
    }

    await prisma.$disconnect();
  });

  test('Tidak boleh membuka Shift 2 sebelum Shift 1 dibuka & ditutup (409)', async () => {
    const res = await request(app)
      .post('/api/v1/shifts/open')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ shiftNumber: 2 });

    expect(res.statusCode).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test('Alur lengkap Shift 1 -> Shift 2 -> Shift 3 hingga pembentukan DailyRecap otomatis', async () => {
    // ======================== SHIFT 1 ========================
    const openS1 = await request(app)
      .post('/api/v1/shifts/open')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ shiftNumber: 1 });

    expect(openS1.statusCode).toBe(201);
    expect(openS1.body.data.shiftNumber).toBe(1);
    expect(openS1.body.data.status).toBe('OPEN');
    const shift1Id = openS1.body.data.id;

    // Tidak boleh membuka shift lain saat Shift 1 masih OPEN (409)
    const doubleOpen = await request(app)
      .post('/api/v1/shifts/open')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ shiftNumber: 2 });
    expect(doubleOpen.statusCode).toBe(409);

    // GET /shifts/current mengembalikan Shift 1
    const currentRes = await request(app)
      .get('/api/v1/shifts/current')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(currentRes.statusCode).toBe(200);
    expect(currentRes.body.data.id).toBe(shift1Id);

    // Catat 1 pesanan di Shift 1 (STORE, CASH)
    const orderS1 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        channel: 'STORE',
        paymentMethod: 'CASH',
        items: [{ menuItemId: testMenu.id, quantity: 2 }],
      });
    expect(orderS1.statusCode).toBe(201);
    const revS1 = orderS1.body.data.order.totalAmount;

    // Tutup Shift 1 dengan selisih fisik -1.5 pada bahan pertama
    const currentIngsS1 = await prisma.ingredient.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    const firstIngId = currentIngsS1[0].id;
    const expectedFirstIngS1 = Number(currentIngsS1[0].currentStock);
    const physicalFirstIngS1 = Number((expectedFirstIngS1 - 1.5).toFixed(2));

    const countsS1 = currentIngsS1.map((ing) => ({
      ingredientId: ing.id,
      physicalStock: ing.id === firstIngId ? physicalFirstIngS1 : Number(ing.currentStock),
    }));

    const closeS1 = await request(app)
      .post(`/api/v1/shifts/${shift1Id}/close`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ counts: countsS1 });

    expect(closeS1.statusCode).toBe(200);
    expect(closeS1.body.data.shift.status).toBe('CLOSED');
    expect(closeS1.body.data.dailyRecap).toBeNull();

    const firstCountS1 = closeS1.body.data.shift.stockCounts.find(
      (c) => c.ingredientId === firstIngId
    );
    expect(firstCountS1.difference).toBe(-1.5);

    // Tidak boleh menutup shift yang sudah CLOSED (409 SHIFT_ALREADY_CLOSED)
    const closeAgain = await request(app)
      .post(`/api/v1/shifts/${shift1Id}/close`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ counts: countsS1 });
    expect(closeAgain.statusCode).toBe(409);
    expect(closeAgain.body.code).toBe('SHIFT_ALREADY_CLOSED');

    // ======================== SHIFT 2 ========================
    const openS2 = await request(app)
      .post('/api/v1/shifts/open')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ shiftNumber: 2 });

    expect(openS2.statusCode).toBe(201);
    expect(openS2.body.data.shiftNumber).toBe(2);
    const shift2Id = openS2.body.data.id;

    // Stok awal Shift 2 harus sama dengan stok fisik penutupan Shift 1
    const firstStockS2 = openS2.body.data.stockCounts.find((c) => c.ingredientId === firstIngId);
    expect(firstStockS2.openingStock).toBe(physicalFirstIngS1);

    // Catat 1 pesanan di Shift 2 (SHOPEE_FOOD, QRIS)
    const orderS2 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        channel: 'SHOPEE_FOOD',
        paymentMethod: 'QRIS',
        items: [{ menuItemId: testMenu.id, quantity: 3 }],
      });
    expect(orderS2.statusCode).toBe(201);
    const revS2 = orderS2.body.data.order.totalAmount;

    const currentIngsS2 = await prisma.ingredient.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    const countsS2 = currentIngsS2.map((ing) => ({
      ingredientId: ing.id,
      physicalStock: Number(ing.currentStock),
    }));

    const closeS2 = await request(app)
      .post(`/api/v1/shifts/${shift2Id}/close`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ counts: countsS2 });

    expect(closeS2.statusCode).toBe(200);
    expect(closeS2.body.data.shift.status).toBe('CLOSED');
    expect(closeS2.body.data.dailyRecap).toBeNull();

    // ======================== SHIFT 3 ========================
    const openS3 = await request(app)
      .post('/api/v1/shifts/open')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ shiftNumber: 3 });

    expect(openS3.statusCode).toBe(201);
    expect(openS3.body.data.shiftNumber).toBe(3);
    const shift3Id = openS3.body.data.id;

    // Catat 1 pesanan di Shift 3 (STORE, QRIS)
    const orderS3 = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        channel: 'STORE',
        paymentMethod: 'QRIS',
        items: [{ menuItemId: testMenu.id, quantity: 1 }],
      });
    expect(orderS3.statusCode).toBe(201);
    const revS3 = orderS3.body.data.order.totalAmount;

    const currentIngsS3 = await prisma.ingredient.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    const countsS3 = currentIngsS3.map((ing) => ({
      ingredientId: ing.id,
      physicalStock: Number(ing.currentStock),
    }));

    const closeS3 = await request(app)
      .post(`/api/v1/shifts/${shift3Id}/close`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ counts: countsS3 });

    expect(closeS3.statusCode).toBe(200);
    expect(closeS3.body.data.shift.status).toBe('CLOSED');
    expect(closeS3.body.data.dailyRecap).not.toBeNull();

    const recap = closeS3.body.data.dailyRecap;
    expect(recap.date).toBe(todayStr);
    expect(recap.totalRevenue).toBe(revS1 + revS2 + revS3);
    expect(recap.totalOrders).toBe(3);
    expect(recap.revenueByShift['1']).toBe(revS1);
    expect(recap.revenueByShift['2']).toBe(revS2);
    expect(recap.revenueByShift['3']).toBe(revS3);
    expect(recap.revenueByChannel.STORE).toBe(revS1 + revS3);
    expect(recap.revenueByChannel.SHOPEE_FOOD).toBe(revS2);
    expect(recap.revenueByPayment.CASH).toBe(revS1);
    expect(recap.revenueByPayment.QRIS).toBe(revS2 + revS3);
    expect(recap.totalStockDifference).toBe(-1.5);
  });

  test('Endpoint /recaps dibatasi khusus OWNER (403 untuk EMPLOYEE, 200 untuk OWNER)', async () => {
    const empRes = await request(app)
      .get('/api/v1/recaps')
      .set('Authorization', `Bearer ${employeeToken}`);
    expect(empRes.statusCode).toBe(403);

    const ownerListRes = await request(app)
      .get('/api/v1/recaps')
      .query({ startDate: todayStr, endDate: todayStr })
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerListRes.statusCode).toBe(200);
    expect(ownerListRes.body.data.length).toBeGreaterThanOrEqual(1);

    const ownerDetailRes = await request(app)
      .get(`/api/v1/recaps/${todayStr}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerDetailRes.statusCode).toBe(200);
    expect(ownerDetailRes.body.data.date).toBe(todayStr);
  });
});
