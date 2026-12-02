import { Router } from 'express';
import { listInventory, updateInventoryItem } from '../controllers/inventoryController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { inventoryUpdateSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

router.get('/', listInventory);
router.patch('/:id', authorizeRoles('ADMIN', 'MANAGER'), validateBody(inventoryUpdateSchema), updateInventoryItem);

export default router;
