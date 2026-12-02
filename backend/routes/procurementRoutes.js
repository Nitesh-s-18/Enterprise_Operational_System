import { Router } from 'express';
import {
  listProcurementData,
  compareSuppliersForMaterial,
  getNextBestVendor,
  switchPOToNextBestVendor,
} from '../controllers/procurementController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';

const router = Router();
router.use(authenticate);

router.get('/', listProcurementData);
router.get('/compare', compareSuppliersForMaterial);
router.get('/po/:poId/next-best', getNextBestVendor);
router.post('/po/:poId/reselect-vendor', authorizeRoles('ADMIN', 'MANAGER'), switchPOToNextBestVendor);

export default router;
