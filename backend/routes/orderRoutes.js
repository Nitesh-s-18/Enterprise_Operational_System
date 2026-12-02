import { Router } from 'express';
import {
  listOrders,
  getOrderDetail,
  getOrderMetadata,
  createOrder,
  parseNaturalLanguage,
  triggerOrchestration,
  updateOrderStatus,
} from '../controllers/orderController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createOrderSchema, nlOrderSchema, updateOrderStatusSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/', listOrders);
router.get('/metadata', getOrderMetadata);
router.get('/:id', getOrderDetail);
router.post('/', authorizeRoles('ADMIN', 'MANAGER'), validateBody(createOrderSchema), createOrder);
router.post('/parse-nl', authorizeRoles('ADMIN', 'MANAGER'), validateBody(nlOrderSchema), parseNaturalLanguage);
router.post('/:id/orchestrate', authorizeRoles('ADMIN', 'MANAGER'), triggerOrchestration);
router.patch('/:id/status', authorizeRoles('ADMIN', 'MANAGER'), validateBody(updateOrderStatusSchema), updateOrderStatus);

export default router;
