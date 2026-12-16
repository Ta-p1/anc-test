export type PlanCategory = 'PA' | 'Travel' | 'Health';

export type OrderStatus =
  | 'placed_order'
  | 'paid'
  | 'policy_issued'
  | 'cancelled';

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface OrderSummaryCounts {
  total: number;
  placed_order: number;
  paid: number;
  policy_issued: number;
  cancelled: number;
}

export interface OrderDetailPersonDto {
  id: string;
  national_id: string;
  full_name: string;
  date_of_birth: string;
  age_at_purchase: number;
  premium_amount: number;
}

export interface OrderDetailItemDto {
  id: string;
  plan_id: string;
  plan_name: string;
  insurer_name: string;
  category: PlanCategory;
  subtotal_amount: number;
  insured_persons: OrderDetailPersonDto[];
}

export interface OrderDetailDto {
  id: string;
  order_number: string;
  status: OrderStatus;
  ordered_at: Date | string;
  updated_at: Date | string;
  paid_at: Date | string | null;
  policy_issued_at: Date | string | null;
  cancelled_at: Date | string | null;
  total_amount: number;
  buyer: {
    full_name: string;
    email: string;
    phone: string;
    shipping_address: string;
  };
  items: OrderDetailItemDto[];
}
