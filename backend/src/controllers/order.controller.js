import * as orderService from '../services/order.service.js';
import { sendSuccess } from '../utils/response.js';

export async function createOrder(req, res, next) {
  try {
    const result = await orderService.createOrder({
      ...req.body,
      userId: req.user.id,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Pesanan berhasil dicatat',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getOrders(req, res, next) {
  try {
    const result = await orderService.listOrders(req.query);

    return sendSuccess(res, {
      message: 'Daftar riwayat pesanan',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getOrderById(req, res, next) {
  try {
    const order = await orderService.getOrderById(req.params.id);

    return sendSuccess(res, {
      message: 'Detail pesanan',
      data: order,
    });
  } catch (err) {
    return next(err);
  }
}

export async function cancelOrder(req, res, next) {
  try {
    const order = await orderService.cancelOrder(Number(req.params.id), req.user.id, req.body.reason);

    return sendSuccess(res, {
      message: 'Pesanan berhasil dibatalkan dan stok dikembalikan',
      data: order,
    });
  } catch (err) {
    return next(err);
  }
}
