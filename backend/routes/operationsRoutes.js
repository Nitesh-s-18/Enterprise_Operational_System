import { Router } from 'express';
import { listOperationsData, updateTaskProgress } from '../controllers/operationsController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { taskProgressSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/', listOperationsData);
router.patch('/tasks/:id', authorizeRoles('ADMIN', 'MANAGER'), validateBody(taskProgressSchema), updateTaskProgress);

export default router;
