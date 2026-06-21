export type Role = 'admin' | 'manager' | 'cashier' | 'viewer';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  is_active: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  quantity: number;
  min_qty: number;
  price: number;
  supplier: string;
  unit: string;
  tracks_expiration: boolean;
  status: 'good' | 'low' | 'out';
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id: number;
  invoice_id: number;
  product_id: number;
  qty: number;
  unit_price: number;
  line_total: number;
  product?: Product;
}

export interface Invoice {
  id: number;
  code: string;
  customer: string;
  issued_at: string;
  subtotal: number;
  tax: number;
  total: number;
  cogs: number;
  gross_profit: number;
  status: 'paid' | 'pending' | 'overdue' | 'cancelled';
  items?: InvoiceItem[];
}

export interface Promotion {
  id: number;
  name: string;
  type: 'percent' | 'fixed' | 'bundle' | 'free_shipping';
  value: number;
  target_category: string;
  status: 'active' | 'scheduled' | 'expired' | 'draft';
  reach: number;
  starts_at?: string | null;
  expires_at?: string | null;
}

export interface SalesSummary {
  period: string;
  revenue: number;
  orders: number;
  items_sold: number;
  product_count: number;
  pending_count: number;
  prev_revenue: number;
  prev_orders: number;
  weekly: { date: string; revenue: number; prev: number }[];
}

export interface DistributionRow {
  label: string;
  value: number;
}

export interface PerformanceRow {
  name: string;
  sales: number;
  target: number;
}

export interface MonthlyRow {
  month: string;
  revenue: number;
}

export interface Notification {
  id: number;
  type: string;
  title: string;
  message: string;
  level: 'info' | 'warning' | 'critical';
  target_role: string;
  created_at: string;
  read: boolean;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}

export interface WSEvent<T = unknown> {
  type:
    | 'sale.created'
    | 'ticker.update'
    | 'notification.new'
    | 'inventory.low_stock'
    | 'invoice.paid'
    | 'shipment.received'
    | 'inventory.adjusted'
    | 'lot.expiring'
    | 'insight.new';
  payload: T;
}

// ─── Inventory & Finance ───────────────────────────────────────────────────

export interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  payment_terms: string;
  notes: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShipmentItem {
  id: number;
  shipment_id: number;
  product_id: number;
  qty: number;
  unit_cost: number;
  line_total: number;
  expiration_date?: string | null;
  weight: number;
  notes: string;
  product?: Product;
}

export interface Shipment {
  id: number;
  code: string;
  supplier_id: number;
  received_at: string;
  total_cost: number;
  status: 'posted' | 'cancelled';
  notes: string;
  supplier?: Supplier;
  items?: ShipmentItem[];
  created_at: string;
}

export interface Lot {
  id: number;
  product_id: number;
  shipment_item_id: number;
  supplier_id: number;
  received_at: string;
  expiration_date?: string | null;
  original_qty: number;
  remaining_qty: number;
  unit_cost: number;
  product?: Product;
}

export interface ExpiringLot {
  id: number;
  product_id: number;
  product_name: string;
  sku: string;
  expiration_date: string;
  remaining_qty: number;
  unit_cost: number;
  value_at_risk: number;
  days_to_expire: number;
}

export type StockReason =
  | 'received'
  | 'sold'
  | 'adjusted'
  | 'damaged'
  | 'expired'
  | 'returned';

export interface StockMovement {
  id: number;
  product_id: number;
  lot_id?: { Int64: number; Valid: boolean } | null;
  qty_delta: number;
  reason: StockReason;
  reference_type: 'shipment' | 'invoice' | 'adjustment' | string;
  reference_id: number;
  notes: string;
  created_at: string;
}

export interface FinanceSummary {
  period: 'day' | 'week' | 'month';
  from: string;
  revenue: number;
  cogs: number;
  gross_profit: number;
  gross_margin_pct: number;
  tax: number;
  orders: number;
}

export interface VendorSpendRow {
  supplier_id: number;
  supplier_name: string;
  total_cost: number;
  shipments: number;
}

export interface VendorSpend {
  period: 'day' | 'week' | 'month';
  from: string;
  suppliers: VendorSpendRow[];
}

export type ReportKind =
  | 'daily_close'
  | 'weekly_sales'
  | 'reorder'
  | 'expiring_lots'
  | 'slow_movers'
  | 'vendor_spend'
  | 'cash_flow';

export interface InsightReport {
  id: number;
  kind: ReportKind;
  period_start: string;
  period_end: string;
  status: 'pending' | 'ready' | 'failed';
  summary: string;
  body: string; // JSON-encoded body
  created_at: string;
}
