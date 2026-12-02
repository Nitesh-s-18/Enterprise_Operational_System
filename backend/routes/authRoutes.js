import { Router } from 'express';
import {
  register,
  login,
  getMe,
  listUsers,
  updateUserRole,
  listDepartments,
  createDepartment,
} from '../controllers/authController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { registerSchema, loginSchema } from '../validators/schemas.js';

const router = Router();

router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.get('/me', authenticate, getMe);

router.get('/users', authenticate, authorizeRoles('ADMIN'), listUsers);
router.post('/users', authenticate, authorizeRoles('ADMIN'), validateBody(registerSchema), register);
router.patch('/users/:id', authenticate, authorizeRoles('ADMIN'), updateUserRole);

router.get('/departments', authenticate, listDepartments);
router.post('/departments', authenticate, authorizeRoles('ADMIN'), createDepartment);

export default router;
