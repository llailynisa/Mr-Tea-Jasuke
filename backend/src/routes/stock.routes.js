import { Router } from 'express';
import * as stockController from '../controllers/stock.controller.js';
import auth from '../middlewares/auth.js';
import requireRole from '../middlewares/requireRole.js';
import validate from '../middlewares/validate.js';
import { ROLES } from '../utils/constants.js';
import { aiLimiter } from '../middlewares/rateLimiter.js';
import {
  createIncomingStockSchema,
  listDailyStockSchema,
  listStockMovementsSchema,
} from '../validators/stock.validator.js';

const router = Router();

router.use(auth);

router.get('/', stockController.getStockStatus);
router.get('/risk', aiLimiter, requireRole(ROLES.OWNER), stockController.getStockRisk);
router.get('/low', stockController.getLowStockItems);
router.post('/incoming', validate(createIncomingStockSchema), stockController.recordIncomingStock);
router.get(
  '/daily',
  requireRole(ROLES.OWNER),
  validate(listDailyStockSchema),
  stockController.getDailyStock
);
router.get(
  '/movements',
  requireRole(ROLES.OWNER),
  validate(listStockMovementsSchema),
  stockController.getStockMovements
);

export default router;
