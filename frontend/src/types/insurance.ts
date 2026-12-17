export type PlanCategory = 'PA' | 'Travel' | 'Health';

export interface InsurerOption {
  id: string;
  code: string;
  name: string;
}

export interface CoverageOption {
  id: string;
  code: string;
  name: string;
}

export interface PlanCoverage {
  coverage_id: string;
  code: string;
  name: string;
  sum_insured: number;
  unit_label: string;
}

export interface PremiumTier {
  min_age: number;
  max_age: number;
  premium_amount: number;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  category: PlanCategory;
  insurer: InsurerOption;
  coverages: PlanCoverage[];
  premium_tiers: PremiumTier[];
  min_age: number | null;
  max_age: number | null;
  starting_premium: number | null;
  matched_premium: number | null;
}

export interface Pagination {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface FilterOptions {
  insurers: InsurerOption[];
  coverages: CoverageOption[];
}

export interface PlansResponse {
  data: Plan[];
  pagination: Pagination;
  filter_options: FilterOptions;
}

export interface PlansQueryParams {
  category?: PlanCategory | '';
  insurer_id?: string;
  search?: string;
  coverage_ids?: string[];
  age?: number | '';
  page?: number;
  per_page?: 10 | 20 | 50;
}

export interface InsuredPersonForm {
  id: string;
  national_id: string;
  full_name: string;
  date_of_birth: string;
}

export interface BuyerInfo {
  full_name: string;
  email: string;
  phone: string;
  shipping_address: string;
}

export interface CreateOrderPayload {
  buyer: BuyerInfo;
  items: Array<{
    plan_id: string;
    insured_persons: Array<{
      national_id: string;
      full_name: string;
      date_of_birth: string;
    }>;
  }>;
}

export interface OrderInsuredPersonResponse {
  id: string;
  national_id: string;
  full_name: string;
  date_of_birth: string;
  age_at_purchase: number;
  premium_amount: number;
}

export interface OrderItemResponse {
  id: string;
  plan_id: string;
  plan_name: string;
  insurer_name: string;
  category: PlanCategory;
  subtotal_amount: number;
  insured_persons: OrderInsuredPersonResponse[];
}

export interface OrderResponse {
  id: string;
  order_number: string;
  status: OrderStatus;
  ordered_at: string;
  total_amount: number;
  buyer: BuyerInfo;
  items: OrderItemResponse[];
}

export interface ValidationDetail {
  field: string;
  message: string;
}

export interface ValidationErrorResponse {
  error: string;
  details?: ValidationDetail[];
}

export type OrderStatus =
  | 'placed_order'
  | 'paid'
  | 'policy_issued'
  | 'cancelled';

export interface AdminOrderSummary {
  total: number;
  placed_order: number;
  paid: number;
  policy_issued: number;
  cancelled: number;
}

export interface AdminOrderListItem {
  id: string;
  order_number: string;
  status: OrderStatus;
  buyer: {
    full_name: string;
    email: string;
    phone: string;
  };
  total_amount: number;
  plan_count: number;
  insured_count: number;
  ordered_at: string;
  updated_at: string;
  paid_at: string | null;
  policy_issued_at: string | null;
  cancelled_at: string | null;
}

export interface AdminOrdersResponse {
  data: AdminOrderListItem[];
  summary: AdminOrderSummary;
  pagination: Pagination;
}

export interface AdminOrderDetail extends OrderResponse {
  status: OrderStatus;
  updated_at: string;
  paid_at: string | null;
  policy_issued_at: string | null;
  cancelled_at: string | null;
}

export interface AdminOrdersQueryParams {
  date?: string;
  paid_from?: string;
  paid_to?: string;
  status?: OrderStatus | '';
  search?: string;
  page?: number;
  per_page?: 10 | 20 | 50;
}
