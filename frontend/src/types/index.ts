export type UserRole =
  | "CUSTOMER"
  | "COURIER"
  | "OPERATOR"
  | "TARGETOLOG"
  | "ADMIN"
  | "SUPERADMIN";

export type OrderStatus =
  | "NEW"
  | "CONFIRMED"
  | "PREPARING"
  | "ASSIGNED"
  | "ON_THE_WAY"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED";

export type PaymentMethod = "CASH" | "CARD";
export type PaymentStatus = "PENDING" | "PAID";
export type VehicleType = "FOOT" | "BICYCLE" | "MOTORCYCLE" | "CAR";

export interface CustomerProfile {
  id: string;
  default_address: string;
  landmark: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CourierProfile {
  id: string;
  vehicle_type: VehicleType;
  vehicle_number: string;
  is_available: boolean;
  last_active_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  username?: string | null;
  phone_number: string | null;
  email: string | null;
  full_name: string;
  role: UserRole;
  telegram_id: number | null;
  telegram_username: string;
  assigned_region?: string;
  assigned_campaigns?: string;
  campaign_list?: string[];
  commission_percent?: string;
  avatar: string | null;
  is_active: boolean;
  date_joined: string;
  customer_profile: CustomerProfile | null;
  courier_profile: CourierProfile | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  parent: number | null;
  image: string | null;
  description: string;
  is_active: boolean;
  is_popular: boolean;
  display_order: number;
  products_count: number;
  children?: Category[];
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  description: string;
  is_active: boolean;
}

export interface ProductImage {
  id: number;
  image: string;
  alt_text: string;
  is_primary: boolean;
  display_order: number;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  category: number;
  category_name: string;
  category_slug: string;
  brand: number | null;
  brand_name: string | null;
  price: string;
  discount_price: string | null;
  effective_price: string;
  discount_percent: number;
  stock_quantity: number;
  in_stock: boolean;
  short_description: string;
  description?: string;
  specifications?: Record<string, string>;
  is_active: boolean;
  is_featured: boolean;
  is_new_arrival: boolean;
  is_best_seller: boolean;
  sales_count: number;
  orders_count?: number;
  ordered_quantity?: number;
  primary_image: string | null;
  images?: ProductImage[];
  related_products?: Product[];
  created_at: string;
}

export interface HomeCatalogData {
  popular_categories: Category[];
  featured_products: Product[];
  new_arrivals: Product[];
  discounted_products: Product[];
  best_sellers: Product[];
}

export interface CartItem {
  id: number;
  product: Product;
  quantity: number;
  line_total: string;
}

export interface Cart {
  id: string;
  items: CartItem[];
  total_items: number;
  subtotal: string;
  estimated_delivery_fee: string;
  free_delivery_threshold: string;
  estimated_total: string;
  updated_at: string;
}

export type OrderItemStatus =
  | "NEW"
  | "PREPARING"
  | "DELIVERING"
  | "SOLD"
  | "RETURNED"
  | "CANCELLED";

export interface OrderItem {
  id: string;
  product: string | null;
  product_slug: string | null;
  product_image?: string | null;
  product_name_snapshot: string;
  product_sku_snapshot: string;
  unit_price_snapshot: string;
  quantity: number;
  total_price_snapshot: string;
  barcode_code?: string | null;
  item_status?: OrderItemStatus;
  item_status_display?: string;
  sold_quantity?: number;
  returned_quantity?: number;
  remaining_quantity?: number;
  returned_amount?: string;
  sold_amount?: string;
  net_amount?: string;
  dispatched_at?: string | null;
  sold_at?: string | null;
  returned_at?: string | null;
}

export interface OrderStatusHistory {
  id: number;
  old_status: string;
  new_status: OrderStatus;
  changed_by: string | null;
  changed_by_name: string | null;
  comment: string;
  created_at: string;
}

export interface OrderCourierInfo {
  id: string;
  full_name: string;
  phone_number: string | null;
  vehicle_type: VehicleType | "";
  vehicle_number: string;
}

export interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  total_products_amount: string;
  delivery_fee: string;
  discount_amount?: string;
  final_amount: string;
  customer_name: string;
  customer_phone: string;
  customer_phone_secondary?: string;
  delivery_address: string;
  delivery_region?: string;
  delivery_city?: string;
  delivery_landmark?: string;
  delivery_latitude?: string | null;
  delivery_longitude?: string | null;
  notes?: string;
  matched_quantity?: number;
  matched_total_amount?: string;
  courier: string | null;
  courier_name: string | null;
  courier_info?: OrderCourierInfo | null;
  items_count: number;
  qr_code_token?: string;
  qr_code_image?: string | null;
  items?: OrderItem[];
  history?: OrderStatusHistory[];
  assigned_at?: string | null;
  receipt_printed_at?: string | null;
  dispatched_at?: string | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  returned_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StoreSetting {
  id?: number;
  store_name: string;
  store_logo: string | null;
  tagline: string;
  support_phone: string;
  support_email: string;
  address: string;
  working_hours: string;
  telegram_support_username: string;
  delivery_base_fee: string;
  free_delivery_threshold: string;
  region_delivery_fees?: Record<string, string | number>;
  cash_payment_enabled: boolean;
  card_payment_enabled: boolean;
  telegram_notifications_enabled?: boolean;
  telegram_admin_chat_id?: string;
  is_store_open: boolean;
  updated_at?: string;
}

export interface AdminStats {
  total_revenue: string;
  cash_revenue: string;
  card_revenue: string;
  total_orders: number;
  pending_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  returned_orders?: number;
  total_customers: number;
  active_couriers: number;
  total_products: number;
  low_stock_products: number;
  recent_orders: Order[];
}

export interface CourierFinanceSummary {
  courier_id: string;
  courier_name: string;
  courier_phone: string;
  assigned_quantity: number;
  sold_quantity: number;
  returned_quantity: number;
  active_quantity: number;
  assigned_amount: string;
  sold_amount: string;
  returned_amount: string;
  paid_amount: string;
  current_debt: string;
  remaining_payment: string;
}

export interface CourierPayment {
  id: string;
  courier: string;
  courier_name: string;
  amount: string;
  payment_method: PaymentMethod;
  payment_method_display: string;
  recorded_by: string | null;
  recorded_by_name: string | null;
  comment: string;
  created_at: string;
}

export interface CourierLedgerEntry {
  id: string;
  courier: string;
  courier_name: string;
  order: string | null;
  order_number: string | null;
  order_item: string | null;
  product_name: string | null;
  entry_type: "ASSIGNED" | "RETURNED" | "PAYMENT" | "CANCELLED";
  entry_type_display: string;
  quantity: number;
  amount: string;
  balance_after: string;
  actor: string | null;
  actor_name: string | null;
  note: string;
  created_at: string;
}

export interface ScanHistoryItem {
  id: string;
  order: string | null;
  order_number: string | null;
  order_item: string | null;
  product_name: string | null;
  barcode_code: string | null;
  courier: string | null;
  courier_name: string | null;
  scanned_by: string | null;
  scanned_by_name: string | null;
  scan_action: "CHECK" | "DISPATCH" | "DELIVER" | "RETURN";
  scan_action_display: string;
  scanned_code: string;
  old_status: string;
  new_status: string;
  quantity_affected: number;
  amount_affected: string;
  note: string;
  created_at: string;
}

export interface ScanItemSummary {
  order_item_id: string | null;
  barcode_code: string;
  product_id: string | null;
  product_name: string;
  product_sku: string;
  product_image: string | null;
  unit_price: string;
  quantity: number;
  sold_quantity: number;
  returned_quantity: number;
  remaining_quantity: number;
  assigned_amount: string;
  returned_amount: string;
  net_amount: string;
  item_status: string;
  item_status_display: string;
  order_id: string;
  order_number: string;
  order_status: OrderStatus;
  order_status_display: string;
  courier_name: string;
}

export interface CourierScanResponse {
  verified: boolean;
  action: "inspect" | "dispatch" | "deliver" | "return";
  message: string;
  quantity_affected: number;
  amount_affected: string;
  item_summary: ScanItemSummary;
  courier_finance: CourierFinanceSummary | null;
  order: Order;
}

export interface CourierStats {
  assigned_count: number;
  on_the_way_count: number;
  delivered_today: number;
  total_delivered: number;
  returned_count?: number;
  is_available: boolean;
  finance?: CourierFinanceSummary;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface MonthlyProductStat {
  product_id: string | null;
  product_name: string;
  product_sku: string;
  dispatched_quantity: number;
  delivered_quantity: number;
  delivered_count: number;
  returned_quantity: number;
  returned_count: number;
  revenue: string;
}

export interface MonthlyStat {
  month: string;
  total_orders: number;
  delivered_orders_count: number;
  returned_orders_count: number;
  cancelled_orders_count: number;
  dispatched_quantity: number;
  delivered_quantity: number;
  returned_quantity: number;
  revenue: string;
  products: MonthlyProductStat[];
}

export interface AdminStatisticsResponse {
  available_months: string[];
  months: MonthlyStat[];
}

export interface ProductOrderRecord {
  order_id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  quantity: number;
  unit_price: string;
  line_total: string;
  final_amount: string;
  customer_name: string;
  customer_phone: string;
  customer_phone_secondary: string;
  account_full_name: string;
  account_phone: string | null;
  account_telegram_username: string;
  delivery_address: string;
  delivery_landmark: string;
  delivery_latitude: string | null;
  delivery_longitude: string | null;
  notes: string;
  courier_name: string | null;
  courier_phone: string | null;
  created_at: string;
}

export interface ProductOrdersHistoryResponse {
  product: {
    id: string;
    name: string;
    sku: string;
  };
  orders_count: number;
  total_quantity: number;
  orders: ProductOrderRecord[];
}

export interface BatchProductSummary {
  product_key: string;
  product_id: string | null;
  product_name: string;
  product_sku: string;
  unit_price: string;
  orders_count: number;
  total_quantity: number;
  total_amount: string;
  regions_count: number;
}

export interface BatchCitySummary {
  city: string;
  orders_count: number;
  total_quantity: number;
  total_amount: string;
}

export interface BatchRegionSummary {
  region: string;
  orders_count: number;
  total_quantity: number;
  total_amount: string;
  cities: BatchCitySummary[];
}

export interface BatchReceiptsSummary {
  all_regions_orders_count: number;
  filtered_orders_count: number;
  returned_orders_count: number;
  total_quantity: number;
  total_amount: string;
  products_count: number;
  regions_count: number;
}

export interface BatchReceiptsResponse {
  summary: BatchReceiptsSummary;
  products: BatchProductSummary[];
  regions: BatchRegionSummary[];
  orders: Order[];
}
