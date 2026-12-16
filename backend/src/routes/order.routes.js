import { Router } from 'express';
import * as orderController from '../controllers/order.controller.js';
import auth from '../middlewares/auth.js';
import requireRole from '../middlewares/requireRole.js';
import validate from '../middlewares/validate.js';
import { ROLES } from '../utils/constants.js';
import {
  createOrderSchema,
  listOrdersSchema,
  orderIdParamSchema,
  cancelOrderSchema,
} from '../validators/order.validator.js';

const router = Router();

router.use(auth);

router.post(
  '/:id/cancel',
  requireRole(ROLES.OWNER),
  validate(cancelOrderSchema),
  orderController.cancelOrder
);
router.post('/', validate(createOrderSchema), orderController.createOrder);
router.get('/', validate(listOrdersSchema), orderController.getOrders);
router.get('/:id', validate(orderIdParamSchema), orderController.getOrderById);

export default router;
