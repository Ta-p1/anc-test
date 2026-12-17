import type {
  AdminOrderDetail,
  AdminOrdersQueryParams,
  AdminOrdersResponse,
  CreateOrderPayload,
  OrderResponse,
  OrderStatus,
  PlansQueryParams,
  PlansResponse,
  ValidationDetail,
  ValidationErrorResponse,
} from '@/types/insurance';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') ||
  'http://localhost:4000';

export class ApiValidationError extends Error {
  status: number;
  details: ValidationDetail[];

  constructor(
    status: number,
    message: string,
    details: ValidationDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiValidationError';
    this.status = status;
    this.details = details;
  }
}

function toQuery(
  entries: Record<string, string | number | undefined | null>,
): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      searchParams.set(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

async function request<T>(
  path: string,
  init: RequestInit,
  fallbackError: (status: number) => string,
  preferDetailMessage = false,
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  if (!res.ok) {
    const body = (await res
      .json()
      .catch(() => null)) as ValidationErrorResponse | null;
    const message =
      (preferDetailMessage ? body?.details?.[0]?.message : undefined) ||
      body?.error ||
      fallbackError(res.status);
    throw new ApiValidationError(res.status, message, body?.details ?? []);
  }

  return (await res.json()) as T;
}

export async function fetchPlans(
  params: PlansQueryParams,
  signal?: AbortSignal,
): Promise<PlansResponse> {
  const query = toQuery({
    category: params.category || undefined,
    insurer_id: params.insurer_id || undefined,
    search: params.search?.trim() || undefined,
    coverage_ids:
      params.coverage_ids && params.coverage_ids.length > 0
        ? params.coverage_ids.join(',')
        : undefined,
    age:
      params.age !== undefined && params.age !== '' && !Number.isNaN(params.age)
        ? params.age
        : undefined,
    page: params.page,
    per_page: params.per_page,
  });

  return request<PlansResponse>(
    `/api/plans${query}`,
    { method: 'GET', signal, cache: 'no-store' },
    (status) => `ไม่สามารถโหลดข้อมูลแผนประกันได้ (${status})`,
  );
}

export async function createOrder(
  payload: CreateOrderPayload,
): Promise<OrderResponse> {
  return request<OrderResponse>(
    '/api/orders',
    { method: 'POST', body: JSON.stringify(payload) },
    (status) => `การสั่งซื้อไม่สำเร็จ (${status})`,
  );
}

export async function fetchAdminOrders(
  params: AdminOrdersQueryParams,
  signal?: AbortSignal,
): Promise<AdminOrdersResponse> {
  const query = toQuery({
    date: params.date || undefined,
    paid_from: params.paid_from || undefined,
    paid_to: params.paid_to || undefined,
    status: params.status || undefined,
    search: params.search?.trim() || undefined,
    page: params.page,
    per_page: params.per_page,
  });

  return request<AdminOrdersResponse>(
    `/api/admin/orders${query}`,
    { method: 'GET', signal, cache: 'no-store' },
    (status) => `ไม่สามารถโหลดรายการคำสั่งซื้อได้ (${status})`,
  );
}

export async function fetchAdminOrderDetail(
  orderId: string,
  signal?: AbortSignal,
): Promise<AdminOrderDetail> {
  return request<AdminOrderDetail>(
    `/api/admin/orders/${orderId}`,
    { method: 'GET', signal, cache: 'no-store' },
    (status) => `ไม่สามารถโหลดรายละเอียดคำสั่งซื้อได้ (${status})`,
  );
}

export async function updateAdminOrderStatus(
  orderId: string,
  status: Exclude<OrderStatus, 'placed_order'>,
): Promise<AdminOrderDetail> {
  return request<AdminOrderDetail>(
    `/api/admin/orders/${orderId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    (s) => `อัปเดตสถานะไม่สำเร็จ (${s})`,
    true,
  );
}
