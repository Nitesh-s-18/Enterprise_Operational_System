import { Router } from 'express';
import { listApprovals, decideApproval } from '../controllers/approvalController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { approvalDecisionSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/', listApprovals);
router.post('/:id/decide', authorizeRoles('ADMIN', 'MANAGER', 'DIRECTOR'), validateBody(approvalDecisionSchema), decideApproval);

export default router;
