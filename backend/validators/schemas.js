import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(['ADMIN', 'MANAGER', 'DIRECTOR', 'VIEWER']).optional().default('VIEWER'),
  departmentCode: z.string().optional(),
  title: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const createOrderSchema = z
  .object({
    customerId: z.string().optional().default(''),
    customCustomerName: z.string().max(120).optional().default(''),
    productId: z.string().min(1),
    customProductName: z.string().max(140).optional().default(''),
    quantity: z.coerce.number().int().positive(),
    dueDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid dueDate'),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional().default('MEDIUM'),
    autoOrchestrate: z.boolean().optional().default(true),
  })
  .refine(
    (d) => (d.customerId && d.customerId !== '__custom__') || (d.customCustomerName && d.customCustomerName.trim().length >= 2),
    { message: 'Customer selection or custom customer name is required' }
  );

export const nlOrderSchema = z.object({
  prompt: z.string().min(5).max(500),
  autoOrchestrate: z.boolean().optional().default(false),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'Received',
    'Awaiting Approval',
    'Materials Ordered',
    'Ready for Production',
    'In Production',
    'Completed',
    'Cancelled',
  ]),
  note: z.string().optional(),
});

export const approvalDecisionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'REQUEST_MODIFICATION']),
  reason: z.string().optional(),
  switchToNextBestVendor: z.boolean().optional().default(false),
});

export const inventoryUpdateSchema = z.object({
  onHandStock: z.coerce.number().min(0).optional(),
  reservedStock: z.coerce.number().min(0).optional(),
  reorderLevel: z.coerce.number().min(0).optional(),
  unitCost: z.coerce.number().min(0).optional(),
  storageLocation: z.string().optional(),
});

export const settingsSchema = z.object({
  autoApproveThreshold: z.coerce.number().min(0).optional(),
  directorApproveThreshold: z.coerce.number().min(1).optional(),
  openExposureCap: z.coerce.number().min(1000).optional(),
  priceAnomalyPctThreshold: z.coerce.number().min(1).max(200).optional(),
  zScoreThreshold: z.coerce.number().min(0.5).max(5).optional(),
  safetyStockZ: z.coerce.number().min(0.5).max(4).optional(),
  geminiEnabled: z.boolean().optional(),
  companyName: z.string().min(2).optional(),
});

export const shipmentStatusSchema = z.object({
  status: z.enum(['PLANNED', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'DELAYED']),
  delayDays: z.coerce.number().int().min(0).max(60).optional().default(0),
});

export const taskProgressSchema = z.object({
  progressPct: z.coerce.number().min(0).max(100).optional(),
  status: z.enum(['PENDING', 'BLOCKED', 'IN_PROGRESS', 'COMPLETED']).optional(),
  delayDays: z.coerce.number().int().min(0).max(90).optional().default(0),
  blockerReason: z.string().max(300).optional(),
});

export const createFinancialTxSchema = z.object({
  orderId: z.string().optional(),
  purchaseOrderId: z.string().optional(),
  departmentCode: z.string().optional(),
  type: z.enum(['PO_COMMITMENT', 'FREIGHT', 'INVOICE', 'PAYMENT', 'ADJUSTMENT']),
  amount: z.coerce.number().positive(),
  baselineAmount: z.coerce.number().min(0).optional(),
  invoiceNumber: z.string().optional(),
});
