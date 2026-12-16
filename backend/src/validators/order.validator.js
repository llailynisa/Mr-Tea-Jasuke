import Joi from 'joi';
import { CHANNELS, PAYMENT_METHODS } from '../utils/constants.js';
import { dateOnly } from './dateOnly.js';

const orderItemSchema = Joi.object({
  menuItemId: Joi.number().integer().positive().required().messages({
    'number.base': 'menuItemId harus berupa angka',
    'number.integer': 'menuItemId harus berupa bilangan bulat',
    'number.positive': 'menuItemId harus lebih besar dari 0',
    'any.required': 'menuItemId wajib diisi',
  }),
  quantity: Joi.number().integer().min(1).required().messages({
    'number.base': 'quantity harus berupa angka',
    'number.integer': 'quantity harus berupa bilangan bulat',
    'number.min': 'quantity harus lebih besar dari 0',
    'any.required': 'quantity wajib diisi',
  }),
});

export const createOrderSchema = {
  body: Joi.object({
    channel: Joi.string()
      .valid(...Object.values(CHANNELS))
      .required()
      .messages({
        'any.only': `channel harus salah satu dari: ${Object.values(CHANNELS).join(', ')}`,
        'any.required': 'channel wajib diisi',
      }),
    paymentMethod: Joi.string()
      .valid(...Object.values(PAYMENT_METHODS))
      .required()
      .messages({
        'any.only': `paymentMethod harus salah satu dari: ${Object.values(PAYMENT_METHODS).join(', ')}`,
        'any.required': 'paymentMethod wajib diisi',
      }),
    items: Joi.array().items(orderItemSchema).min(1).required().messages({
      'array.base': 'items harus berupa array',
      'array.min': 'items minimal berisi 1 item pesanan',
      'any.required': 'items wajib diisi',
    }),
  }),
};

export const listOrdersSchema = {
  query: Joi.object({
    date: dateOnly('date').optional(),
    shiftId: Joi.number().integer().positive().optional().messages({
      'number.base': 'shiftId harus berupa angka',
      'number.integer': 'shiftId harus berupa bilangan bulat',
      'number.positive': 'shiftId harus lebih besar dari 0',
    }),
    channel: Joi.string()
      .valid(...Object.values(CHANNELS))
      .optional()
      .messages({
        'any.only': `channel harus salah satu dari: ${Object.values(CHANNELS).join(', ')}`,
      }),
    paymentMethod: Joi.string()
      .valid(...Object.values(PAYMENT_METHODS))
      .optional()
      .messages({
        'any.only': `paymentMethod harus salah satu dari: ${Object.values(PAYMENT_METHODS).join(', ')}`,
      }),
    page: Joi.number().integer().min(1).default(1).messages({
      'number.base': 'page harus berupa angka',
      'number.integer': 'page harus berupa bilangan bulat',
      'number.min': 'page minimal bernilai 1',
    }),
    limit: Joi.number().integer().min(1).max(100).default(20).messages({
      'number.base': 'limit harus berupa angka',
      'number.integer': 'limit harus berupa bilangan bulat',
      'number.min': 'limit minimal bernilai 1',
      'number.max': 'limit maksimal bernilai 100',
    }),
  }),
};

export const orderIdParamSchema = {
  params: Joi.object({
    id: Joi.number().integer().positive().required().messages({
      'number.base': 'id pesanan harus berupa angka',
      'number.integer': 'id pesanan harus berupa bilangan bulat',
      'number.positive': 'id pesanan harus lebih besar dari 0',
      'any.required': 'id pesanan wajib diisi',
    }),
  }),
};

export const cancelOrderSchema = {
  ...orderIdParamSchema,
  body: Joi.object({
    reason: Joi.string().trim().min(1).max(500).required().messages({
      'string.empty': 'reason wajib diisi',
      'string.min': 'reason wajib diisi',
      'string.max': 'reason maksimal 500 karakter',
      'any.required': 'reason wajib diisi',
    }),
  }),
};
