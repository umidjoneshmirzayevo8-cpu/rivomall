export type UserRole = "CUSTOMER" | "COURIER" | "ADMIN" | "SUPERADMIN";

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

export interface OrderItem {
  id: string;
  product: string | null;
  product_slug: string | null;
  product_name_snapshot: string;
  product_sku_snapshot: string;
  unit_price_snapshot: string;
  quantity: number;
  total_price_snapshot: string;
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
  delivery_landmark?: string;
  delivery_latitude?: string | null;
  delivery_longitude?: string | null;
  notes?: string;
  courier: string | null;
  courier_name: string | null;
  courier_info?: OrderCourierInfo | null;
  items_count: number;
  qr_code_token?: string;
  qr_code_image?: string | null;
  items?: OrderItem[];
  history?: OrderStatusHistory[];
  assigned_at?: string | null;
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

export interface CourierStats {
  assigned_count: number;
  on_the_way_count: number;
  delivered_today: number;
  total_delivered: number;
  is_available: boolean;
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
