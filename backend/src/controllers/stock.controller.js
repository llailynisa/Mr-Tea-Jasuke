import * as stockService from '../services/stock.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getStockStatus(_req, res, next) {
  try {
    const items = await stockService.getStockStatus();

    return sendSuccess(res, {
      message: 'Status stok bahan baku saat ini',
      data: items,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getStockRisk(req, res, next) {
  try {
    const items = await stockService.getStockRisk({ userId: req.user.id });

    return sendSuccess(res, {
      message: 'Prediksi risiko stok berhasil diambil',
      data: items,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getLowStockItems(_req, res, next) {
  try {
    const items = await stockService.getLowStockItems();

    return sendSuccess(res, {
      message: 'Daftar bahan baku dengan stok menipis',
      data: items,
    });
  } catch (err) {
    return next(err);
  }
}

export async function recordIncomingStock(req, res, next) {
  try {
    const movements = await stockService.recordIncomingStock({
      items: req.body.items,
      userId: req.user.id,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Barang masuk berhasil dicatat',
      data: movements,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getStockMovements(req, res, next) {
  try {
    const movements = await stockService.listStockMovements(req.query);

    return sendSuccess(res, {
      message: 'Riwayat pergerakan stok',
      data: movements,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDailyStock(req, res, next) {
  try {
    const rows = await stockService.listDailyStock(req.query);

    return sendSuccess(res, {
      message: 'Log stok harian berhasil diambil',
      data: rows,
    });
  } catch (err) {
    return next(err);
  }
}


