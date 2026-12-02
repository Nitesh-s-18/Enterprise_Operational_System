import { Router } from 'express';
import { listFinanceData, settlePayment, createFinancialTransaction } from '../controllers/financeController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createFinancialTxSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/', listFinanceData);
router.post('/transactions', authorizeRoles('ADMIN', 'DIRECTOR', 'MANAGER'), validateBody(createFinancialTxSchema), createFinancialTransaction);
router.post('/payments/:id/settle', authorizeRoles('ADMIN', 'DIRECTOR', 'MANAGER'), settlePayment);

export default router;
