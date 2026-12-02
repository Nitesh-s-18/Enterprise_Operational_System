import { Router } from 'express';
import {
  getAgentMonitoring,
  listNotifications,
  markNotificationRead,
  getSettings,
  updateSettings,
} from '../controllers/agentController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { settingsSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/monitoring', getAgentMonitoring);
router.get('/notifications', listNotifications);
router.patch('/notifications/:id/read', markNotificationRead);
router.get('/settings', getSettings);
router.put('/settings', authorizeRoles('ADMIN'), validateBody(settingsSchema), updateSettings);

export default router;
