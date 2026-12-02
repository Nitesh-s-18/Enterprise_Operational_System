import { Router } from 'express';
import {
  listTransportData,
  simulateVehicleAllocation,
  updateShipmentStatus,
} from '../controllers/transportController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { shipmentStatusSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/', listTransportData);
router.post('/simulate', simulateVehicleAllocation);
router.patch('/shipments/:id/status', authorizeRoles('ADMIN', 'MANAGER'), validateBody(shipmentStatusSchema), updateShipmentStatus);

export default router;
