export type MenuCategory =
  | 'Espresso'
  | 'Cold Drinks'
  | 'Tea & Matcha'
  | 'Pastry'
  | 'Other';

export const MENU_CATEGORIES: MenuCategory[] = [
  'Espresso',
  'Cold Drinks',
  'Tea & Matcha',
  'Pastry',
  'Other',
];

export type OrderStatus = 'pending' | 'done';

export interface AdminRecord {
  user_id: string;
  email: string;
  created_at: string;
}

export interface Customer {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  created_at: string;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  image_url: string | null;
  is_available: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: number;
  customer_id: string | null;
  status: OrderStatus;
  total_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  item_name: string;
  quantity: number;
  unit_price: number;
  created_at: string;
}

export interface OrderWithDetails extends Order {
  customer: Pick<Customer, 'id' | 'full_name' | 'phone' | 'email'> | null;
  order_items: OrderItem[];
}
