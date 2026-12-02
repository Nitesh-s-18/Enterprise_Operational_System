import { Router } from 'express';
import { getDashboardSummary, getAnalyticsReport } from '../controllers/dashboardController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();
router.use(authenticate);

router.get('/summary', getDashboardSummary);
router.get('/analytics', getAnalyticsReport);

export default router;
