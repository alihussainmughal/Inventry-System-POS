import { z } from 'zod';
export const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const quantity = z
  .number()
  .finite()
  .refine(
    (v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 0.00001,
    'Use at most 3 decimal places.',
  );
export const productSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required.').max(150),
  category: z.string().trim().min(1, 'Category is required.'),
  sku: z.string().trim().min(1, 'SKU is required.').max(80),
  purchasePrice: money,
  salePrice: money,
  stockQty: quantity,
  lowStockThreshold: quantity.nonnegative(),
  unit: z.string().trim().min(1),
  isActive: z.boolean(),
});
export type ProductForm = z.infer<typeof productSchema>;
export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required.').max(150),
  phone: z.string().trim().max(40),
  address: z.string().max(500),
  notes: z.string().max(2000),
  openingBalance: z.number().int().safe(),
});
export type CustomerForm = z.infer<typeof customerSchema>;
export const invoiceLineSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  sku: z.string(),
  qty: quantity.positive(),
  unitPrice: money,
  costPrice: money,
  discountType: z.enum(['amount', 'percent']),
  discountValue: z.number().nonnegative(),
  lineTotal: money,
});
export const saleReturnSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[A-Za-z0-9_-]+$/),
  date: z.date(),
  lines: z
    .array(z.object({ productId: z.string().min(1), qty: quantity.positive() }))
    .min(1)
    .max(60),
  refundAmount: money,
  mode: z.enum(['cash', 'raast']),
  note: z.string().max(2000),
});
export const invoiceSchema = z.object({
  date: z.date(),
  customerId: z.string().nullable(),
  customerName: z.string(),
  lines: z
    .array(invoiceLineSchema)
    .min(1, 'Add at least one item.')
    .max(60, 'Use up to 60 lines per invoice.'),
  paymentMode: z.enum(['cash', 'raast', 'credit']),
  amountPaid: money,
  billDiscountType: z.enum(['amount', 'percent']).optional(),
  billDiscountValue: z.number().nonnegative().optional(),
  returns: z.array(saleReturnSchema).max(100).optional(),
  carNumber: z.string().trim().max(40).optional(),
  mileage: z.number().int().nonnegative().safe().nullable().optional(),
  raastRef: z.string().max(100),
  note: z.string().max(2000),
});
export type InvoiceForm = z.infer<typeof invoiceSchema>;
export const ledgerSchema = z
  .object({
    customerId: z.string().min(1, 'Choose a customer.'),
    date: z.date(),
    type: z.enum(['opening', 'payment', 'adjustment']),
    debit: money,
    credit: money,
    discountAmount: money.optional(),
    mode: z.enum(['cash', 'raast']).nullable(),
    note: z.string().max(2000),
  })
  .refine(
    (v) => (v.discountAmount || 0) <= v.credit && (v.type === 'payment' || !v.discountAmount),
    {
      message: 'Discount must be part of a payment and cannot exceed the amount settled.',
      path: ['discountAmount'],
    },
  )
  .refine((v) => !(v.debit > 0 && v.credit > 0), {
    message: 'Enter a debit OR a credit, not both.',
    path: ['credit'],
  })
  .refine((v) => v.type !== 'payment' || (v.credit > 0 && v.debit === 0 && v.mode !== null), {
    message: 'A payment needs a positive credit and payment mode.',
    path: ['credit'],
  });
export type LedgerForm = z.infer<typeof ledgerSchema>;
export const expenseSchema = z.object({
  date: z.date(),
  category: z.string().trim().min(1),
  description: z.string().trim().min(1, 'Description is required.').max(500),
  amount: money.positive('Amount must be greater than zero.'),
  supplierName: z.string().max(150),
  paymentMode: z.enum(['cash', 'raast']),
});
export type ExpenseForm = z.infer<typeof expenseSchema>;
export const purchaseSchema = z.object({
  date: z.date(),
  supplierName: z.string().trim().min(1, 'Supplier is required.'),
  lines: z
    .array(
      z.object({
        productId: z.string().nullable(),
        name: z.string().trim().min(1),
        qty: quantity.positive(),
        unitCost: money,
        lineTotal: money,
      }),
    )
    .min(1)
    .max(60),
  paidAmount: money,
  addToInventory: z.boolean(),
  note: z.string().max(2000),
});
export type PurchaseForm = z.infer<typeof purchaseSchema>;
export const settingsSchema = z.object({
  shopName: z.string().trim().min(1).max(150),
  address: z.string().max(500),
  phone: z.string().max(40),
  invoicePrefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,12}$/, 'Use 1–12 letters, digits or hyphens.'),
  nextInvoiceNo: z.number().int().positive().safe(),
  allowNegativeStock: z.boolean(),
  defaultLowStockThreshold: quantity.nonnegative(),
  receiptFooter: z.string().max(500),
});
export type SettingsForm = z.infer<typeof settingsSchema>;
