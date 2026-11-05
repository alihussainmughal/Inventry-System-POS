export interface Base {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}
export type PaymentMode = 'cash' | 'raast' | 'credit';
export interface Shop extends Base {
  shopName: string;
  address: string;
  phone: string;
  invoicePrefix: string;
  nextInvoiceNo: number;
  allowNegativeStock: boolean;
  defaultLowStockThreshold: number;
  receiptFooter: string;
  revision: number;
}
export interface Category extends Base {
  name: string;
}
export interface Product extends Base {
  name: string;
  nameLower: string;
  category: string;
  sku: string;
  purchasePrice: number;
  basePurchasePrice: number;
  salePrice: number;
  stockQty: number;
  lowStockThreshold: number;
  unit: string;
  isActive: boolean;
}
export interface Customer extends Base {
  name: string;
  nameLower: string;
  phone: string;
  address: string;
  notes: string;
  openingBalance: number;
  balance: number;
}
export interface InvoiceLine {
  productId: string;
  name: string;
  sku: string;
  qty: number;
  unitPrice: number;
  costPrice: number;
  discountType: 'amount' | 'percent';
  discountValue: number;
  lineTotal: number;
}
export interface SaleReturn {
  id: string;
  date: Date;
  lines: { productId: string; qty: number }[];
  refundAmount: number;
  mode: 'cash' | 'raast';
  note: string;
}
export interface Invoice extends Base {
  invoiceNo: string;
  date: Date;
  customerId: string | null;
  customerName: string;
  lines: InvoiceLine[];
  subtotal: number;
  discountTotal: number;
  total: number;
  paymentMode: PaymentMode;
  amountPaid: number;
  change: number;
  balanceDue: number;
  billDiscountType?: 'amount' | 'percent';
  billDiscountValue?: number;
  returns?: SaleReturn[];
  returnPeriods?: string[];
  carNumber?: string;
  mileage?: number | null;
  raastRef: string;
  note: string;
}
export interface LedgerEntry extends Base {
  customerId: string;
  date: Date;
  type: 'opening' | 'invoice' | 'payment' | 'adjustment' | 'return';
  refInvoiceId: string | null;
  discountAmount?: number;
  debit: number;
  credit: number;
  mode: 'cash' | 'raast' | null;
  note: string;
}
export interface StockMovement extends Base {
  productId: string;
  date: Date;
  qtyChange: number;
  reason: 'sale' | 'purchase' | 'manual' | 'edit';
  refType: string;
  refId: string;
  note: string;
}
export interface Expense extends Base {
  date: Date;
  category: string;
  description: string;
  amount: number;
  supplierName: string;
  paymentMode: 'cash' | 'raast';
}
export interface PurchaseLine {
  productId: string | null;
  name: string;
  qty: number;
  unitCost: number;
  lineTotal: number;
}
export interface Purchase extends Base {
  date: Date;
  supplierName: string;
  lines: PurchaseLine[];
  productIds: string[];
  total: number;
  paidAmount: number;
  addToInventory: boolean;
  note: string;
}
export interface AuditLog extends Base {
  at: Date;
  actorId: string;
  actorEmail: string;
  action: 'create' | 'update' | 'delete';
  entityType: string;
  entityId: string;
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}
export interface EntityMap {
  settings: Shop;
  categories: Category;
  products: Product;
  customers: Customer;
  invoices: Invoice;
  ledgerEntries: LedgerEntry;
  stockMovements: StockMovement;
  expenses: Expense;
  purchases: Purchase;
  auditLogs: AuditLog;
}
export type CollectionName = keyof EntityMap;
export type EntityType = 'product' | 'invoice' | 'customer' | 'ledger' | 'expense' | 'purchase';
export type Input<T extends Base> = Omit<T, keyof Base>;
export const DEFAULT_SHOP: Shop = {
  id: 'shop',
  createdAt: new Date(0),
  updatedAt: new Date(0),
  shopName: 'MOTOR & CO.',
  address: 'Shop 12, Montgomery Road, Lahore',
  phone: '+92 300 1234567',
  invoicePrefix: 'INV',
  nextInvoiceNo: 1,
  allowNegativeStock: true,
  defaultLowStockThreshold: 5,
  receiptFooter: 'Thank you for your business. Drive safe.',
  revision: 0,
};
