'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileCheck2,
  Filter,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { PaginationBar } from '@/components/PaginationBar';
import { useBangkokToday } from '@/hooks/useBangkokToday';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import {
  fetchAdminOrderDetail,
  fetchAdminOrders,
  updateAdminOrderStatus,
} from '@/lib/api';
import {
  formatCurrency,
  formatThaiDateTime,
  getCategoryLabel,
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
} from '@/lib/insurance-utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import type {
  AdminOrderDetail,
  AdminOrderListItem,
  AdminOrderSummary,
  OrderStatus,
  Pagination,
} from '@/types/insurance';

const STATUS_OPTIONS: Array<{ value: OrderStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'ทุกสถานะ' },
  { value: 'placed_order', label: 'รอชำระเงิน' },
  { value: 'paid', label: 'ชำระเงินแล้ว (รอออกกรมธรรม์)' },
  { value: 'policy_issued', label: 'ออกกรมธรรม์แล้ว' },
  { value: 'cancelled', label: 'ยกเลิกแล้ว' },
];

export default function AdminOrdersPage() {
  const todayStr = useBangkokToday();
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const dateFilter = dateOverride ?? todayStr;

  const [paidFrom, setPaidFrom] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const hasInvalidPaidRange = Boolean(
    paidFrom && paidTo && paidFrom > paidTo,
  );

  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput, 250);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<10 | 20 | 50>(10);
  const [refreshTick, setRefreshTick] = useState(0);

  const [fetchState, setFetchState] = useState<{
    settledKey: string;
    orders: AdminOrderListItem[];
    summary: AdminOrderSummary;
    pagination: Pagination;
    error: string | null;
  }>({
    settledKey: '',
    orders: [],
    summary: {
      total: 0,
      placed_order: 0,
      paid: 0,
      policy_issued: 0,
      cancelled: 0,
    },
    pagination: {
      page: 1,
      per_page: 10,
      total: 0,
      total_pages: 0,
    },
    error: null,
  });

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminOrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);

  const requestKey = useMemo(
    () =>
      JSON.stringify({
        dateFilter,
        paidFrom,
        paidTo,
        statusFilter,
        debouncedSearch,
        page,
        perPage,
        refreshTick,
      }),
    [
      dateFilter,
      paidFrom,
      paidTo,
      statusFilter,
      debouncedSearch,
      page,
      perPage,
      refreshTick,
    ],
  );

  const loading =
    !hasInvalidPaidRange &&
    (todayStr === '' || fetchState.settledKey !== requestKey);
  const { orders, summary, pagination } = fetchState;
  const error = loading ? null : fetchState.error;

  useEffect(() => {
    if (todayStr === '' || hasInvalidPaidRange) return;
    const controller = new AbortController();

    fetchAdminOrders(
      {
        date: dateFilter || undefined,
        paid_from: paidFrom || undefined,
        paid_to: paidTo || undefined,
        status: statusFilter === 'ALL' ? '' : statusFilter,
        search: debouncedSearch,
        page,
        per_page: perPage,
      },
      controller.signal,
    )
      .then((res) => {
        setFetchState({
          settledKey: requestKey,
          orders: res.data,
          summary: res.summary,
          pagination: res.pagination,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setFetchState((prev) => ({
          ...prev,
          settledKey: requestKey,
          error:
            err instanceof Error
              ? err.message
              : 'เกิดข้อผิดพลาดในการโหลดรายการคำสั่งซื้อ',
        }));
      });

    return () => controller.abort();
  }, [
    todayStr,
    hasInvalidPaidRange,
    requestKey,
    dateFilter,
    paidFrom,
    paidTo,
    statusFilter,
    debouncedSearch,
    page,
    perPage,
  ]);

  const openOrderDetail = useCallback(async (orderId: string) => {
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;

    setSelectedOrderId(orderId);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const data = await fetchAdminOrderDetail(orderId, controller.signal);
      if (!controller.signal.aborted) {
        setDetail(data);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (!controller.signal.aborted) {
        setDetailError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถโหลดรายละเอียดคำสั่งซื้อได้',
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setDetailLoading(false);
      }
    }
  }, []);

  const handleTransitionStatus = async (
    nextStatus: Exclude<OrderStatus, 'placed_order'>,
  ) => {
    if (!detail) return;
    setUpdatingStatus(nextStatus);
    setDetailError(null);
    try {
      const updated = await updateAdminOrderStatus(detail.id, nextStatus);
      setDetail(updated);
      setRefreshTick((t) => t + 1);
    } catch (err: unknown) {
      setDetailError(
        err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ',
      );
    } finally {
      setUpdatingStatus(null);
    }
  };

  const toggleCardStatus = (target: OrderStatus) => {
    setStatusFilter((prev) => (prev === target ? 'ALL' : target));
    setPage(1);
  };

  const handlePaidFromChange = (value: string) => {
    setPaidFrom(value);
    if (value !== '' && dateOverride === null) {
      setDateOverride('');
    }
    setPage(1);
  };

  const handlePaidToChange = (value: string) => {
    setPaidTo(value);
    if (value !== '' && dateOverride === null) {
      setDateOverride('');
    }
    setPage(1);
  };

  const handleSelectPaidToday = () => {
    if (!todayStr) return;
    setPaidFrom(todayStr);
    setPaidTo(todayStr);
    if (dateOverride === null) {
      setDateOverride('');
    }
    setPage(1);
  };

  const handleClearPaidRange = () => {
    setPaidFrom('');
    setPaidTo('');
    setPage(1);
  };

  const handleResetAllFilters = () => {
    setDateOverride(null);
    setPaidFrom('');
    setPaidTo('');
    setStatusFilter('ALL');
    setSearchInput('');
    setPage(1);
  };

  const filterSummaryLabel = useMemo(() => {
    const parts: string[] = [
      dateFilter ? `สั่งซื้อวันที่ ${dateFilter}` : 'ทุกวันสั่งซื้อ',
    ];
    if (paidFrom && paidTo) {
      parts.push(
        paidFrom === paidTo
          ? `ชำระวันที่ ${paidFrom}`
          : `ชำระวันที่ ${paidFrom} ถึง ${paidTo}`,
      );
    } else if (paidFrom) {
      parts.push(`ชำระตั้งแต่วันที่ ${paidFrom}`);
    } else if (paidTo) {
      parts.push(`ชำระถึงวันที่ ${paidTo}`);
    }
    return parts.join(' · ');
  }, [dateFilter, paidFrom, paidTo]);

  const summaryCards: Array<{
    status: OrderStatus;
    title: string;
    subtitle: string;
    count: number;
    icon: React.ReactNode;
    activeRing: string;
  }> = [
    {
      status: 'placed_order',
      title: 'รอชำระเงิน',
      subtitle: 'รอตรวจสอบยอดชำระ',
      count: summary.placed_order,
      icon: <Clock className="h-5 w-5 text-amber-600" />,
      activeRing: 'border-amber-400 ring-2 ring-amber-200',
    },
    {
      status: 'paid',
      title: 'รอออกกรมธรรม์',
      subtitle: 'ชำระเงินแล้ว พร้อมออกกรมธรรม์',
      count: summary.paid,
      icon: <FileCheck2 className="h-5 w-5 text-blue-600" />,
      activeRing: 'border-blue-400 ring-2 ring-blue-200',
    },
    {
      status: 'policy_issued',
      title: 'ออกกรมธรรม์แล้ว',
      subtitle: 'ดำเนินการเสร็จสมบูรณ์',
      count: summary.policy_issued,
      icon: <ShieldCheck className="h-5 w-5 text-emerald-600" />,
      activeRing: 'border-emerald-400 ring-2 ring-emerald-200',
    },
    {
      status: 'cancelled',
      title: 'ยกเลิกแล้ว',
      subtitle: 'คำสั่งซื้อที่ถูกยกเลิก',
      count: summary.cancelled,
      icon: <XCircle className="h-5 w-5 text-rose-600" />,
      activeRing: 'border-rose-400 ring-2 ring-rose-200',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 pb-16 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            จัดการคำสั่งซื้อและออกกรมธรรม์รายวัน
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            ตรวจสอบการชำระเงินและดำเนินการออกกรมธรรม์ให้ลูกค้า ({filterSummaryLabel})
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRefreshTick((t) => t + 1)}
          disabled={loading}
        >
          <RefreshCw
            className={cn('mr-1.5 h-4 w-4', loading && 'animate-spin')}
          />
          รีเฟรชข้อมูล
        </Button>
      </div>

      {/* Daily Summary Cards */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const isActive = statusFilter === card.status;
          return (
            <button
              key={card.status}
              type="button"
              onClick={() => toggleCardStatus(card.status)}
              className="text-left"
            >
              <Card
                className={cn(
                  'h-full transition-all hover:shadow-sm',
                  isActive && card.activeRing,
                )}
              >
                <CardContent className="flex items-start justify-between gap-2 pt-5">
                  <div>
                    <div className="text-xs font-medium text-muted-foreground">
                      {card.title}
                    </div>
                    <div className="mt-1 text-2xl font-bold">{card.count}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {card.subtitle}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2">{card.icon}</div>
                </CardContent>
              </Card>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <Card className="mb-6">
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Filter className="h-4 w-4 text-primary" />
              <span>ตัวกรองคำสั่งซื้อ</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetAllFilters}
              className="h-8 text-xs text-muted-foreground"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              ล้างตัวกรองทั้งหมด
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Order Date */}
            <div className="space-y-1.5 lg:col-span-4">
              <Label htmlFor="admin-date">วันที่สั่งซื้อ</Label>
              <Input
                id="admin-date"
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateOverride(e.target.value);
                  setPage(1);
                }}
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <Button
                  type="button"
                  variant={
                    dateFilter === todayStr && todayStr !== ''
                      ? 'default'
                      : 'outline'
                  }
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => {
                    setDateOverride(todayStr);
                    setPage(1);
                  }}
                >
                  <Calendar className="mr-1 h-3 w-3" />
                  วันนี้
                </Button>
                <Button
                  type="button"
                  variant={dateFilter === '' ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => {
                    setDateOverride('');
                    setPage(1);
                  }}
                >
                  ทั้งหมดทุกวัน
                </Button>
              </div>
            </div>

            {/* Payment Date Range */}
            <div className="space-y-1.5 lg:col-span-8">
              <Label className="flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5 text-primary" />
                ช่วงวันที่ชำระเงิน
              </Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <span className="w-12 shrink-0 text-xs text-muted-foreground sm:w-auto">
                    ตั้งแต่
                  </span>
                  <Input
                    id="admin-paid-from"
                    aria-label="ชำระตั้งแต่วันที่"
                    type="date"
                    value={paidFrom}
                    max={paidTo || undefined}
                    onChange={(e) => handlePaidFromChange(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-12 shrink-0 text-xs text-muted-foreground sm:w-auto">
                    ถึง
                  </span>
                  <Input
                    id="admin-paid-to"
                    aria-label="ชำระถึงวันที่"
                    type="date"
                    value={paidTo}
                    min={paidFrom || undefined}
                    onChange={(e) => handlePaidToChange(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <Button
                  type="button"
                  variant={
                    paidFrom === todayStr &&
                    paidTo === todayStr &&
                    todayStr !== ''
                      ? 'default'
                      : 'outline'
                  }
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={handleSelectPaidToday}
                >
                  <CreditCard className="mr-1 h-3 w-3" />
                  ชำระวันนี้
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  disabled={!paidFrom && !paidTo}
                  onClick={handleClearPaidRange}
                >
                  ล้างช่วงวันชำระ
                </Button>
                {hasInvalidPaidRange && (
                  <span className="text-xs font-medium text-destructive">
                    วันเริ่มต้นต้องไม่มากกว่าวันสิ้นสุด
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label>สถานะคำสั่งซื้อ</Label>
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter((val as OrderStatus | 'ALL') ?? 'ALL');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ??
                      'ทุกสถานะ'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="admin-search">ค้นหาเลขที่คำสั่งซื้อ หรือ ชื่อผู้ซื้อ</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="admin-search"
                  placeholder="เช่น ORD-2026... หรือ สมชาย"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>เกิดข้อผิดพลาด</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Orders List */}
      <Card>
        <CardHeader className="flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">
              รายการคำสั่งซื้อ ({pagination.total} รายการ)
            </CardTitle>
            <CardDescription>
              ข้อมูลส่วนบุคคลถูกปกปิด (Mask) ในหน้าตาราง กดปุ่ม &ldquo;ตรวจสอบ / จัดการ&rdquo; เพื่อดูข้อมูลเต็มก่อนออกกรมธรรม์
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">ต่อหน้า:</span>
            <Select
              value={String(perPage)}
              onValueChange={(val) => {
                if (!val) return;
                setPerPage(Number(val) as 10 | 20 | 50);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-20 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-20 animate-pulse rounded-lg bg-muted/50"
                />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="py-14 text-center text-sm text-muted-foreground">
              ไม่พบรายการคำสั่งซื้อตามเงื่อนไขที่เลือก
            </div>
          ) : (
            <div className="divide-y">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-foreground">
                        {order.order_number}
                      </span>
                      <Badge
                        className={cn(
                          'border text-xs font-medium',
                          getOrderStatusBadgeClass(order.status),
                        )}
                      >
                        {getOrderStatusLabel(order.status)}
                      </Badge>
                    </div>
                    <div className="text-sm font-medium text-foreground">
                      ผู้ซื้อ: {order.buyer.full_name}{' '}
                      <span className="font-mono text-xs font-normal text-muted-foreground">
                        ({order.buyer.phone} · {order.buyer.email})
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      สั่งซื้อเมื่อ: {formatThaiDateTime(order.ordered_at)}
                      {order.paid_at && (
                        <>
                          {' · '}
                          <span className="font-medium text-primary">
                            ชำระเมื่อ: {formatThaiDateTime(order.paid_at)}
                          </span>
                        </>
                      )}
                      {' · '}
                      {order.plan_count} แผน ({order.insured_count} ผู้เอาประกัน)
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <div className="text-xs text-muted-foreground">ยอดสุทธิ</div>
                      <div className="text-base font-bold text-primary">
                        {formatCurrency(order.total_amount)}
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant={
                        order.status === 'placed_order' || order.status === 'paid'
                          ? 'default'
                          : 'outline'
                      }
                      onClick={() => openOrderDetail(order.id)}
                    >
                      <Eye className="mr-1.5 h-4 w-4" />
                      ตรวจสอบ / จัดการ
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination Footer */}
          {pagination.total_pages > 1 && (
            <div className="border-t px-4 py-3 sm:px-6">
              <PaginationBar
                page={pagination.page}
                totalPages={pagination.total_pages}
                onPageChange={setPage}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Order Detail & Policy Issuance Dialog */}
      <Dialog
        open={selectedOrderId !== null}
        onOpenChange={(open) => {
          if (!open) {
            detailAbortRef.current?.abort();
            setSelectedOrderId(null);
            setDetail(null);
            setDetailError(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2 text-xl">
              <span>รายละเอียดคำสั่งซื้อ</span>
              {detail && (
                <span className="font-mono text-base text-primary">
                  {detail.order_number}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              ข้อมูลฉบับเต็มสำหรับเจ้าหน้าที่ตรวจสอบการชำระเงินและออกกรมธรรม์
            </DialogDescription>
          </DialogHeader>

          {detailError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>ไม่สามารถดำเนินการได้</AlertTitle>
              <AlertDescription>{detailError}</AlertDescription>
            </Alert>
          )}

          {detailLoading || !detail ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              กำลังโหลดข้อมูลคำสั่งซื้อ...
            </div>
          ) : (
            <div className="space-y-5 py-2">
              {/* Status & Timestamps */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-slate-50 p-3.5">
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div>
                    สั่งซื้อเมื่อ:{' '}
                    <strong className="text-foreground">
                      {formatThaiDateTime(detail.ordered_at)}
                    </strong>
                  </div>
                  {detail.paid_at && (
                    <div>
                      ยืนยันชำระเงินเมื่อ:{' '}
                      <strong className="text-blue-700">
                        {formatThaiDateTime(detail.paid_at)}
                      </strong>
                    </div>
                  )}
                  {detail.policy_issued_at && (
                    <div>
                      ออกกรมธรรม์เมื่อ:{' '}
                      <strong className="text-emerald-700">
                        {formatThaiDateTime(detail.policy_issued_at)}
                      </strong>
                    </div>
                  )}
                  {detail.cancelled_at && (
                    <div>
                      ยกเลิกเมื่อ:{' '}
                      <strong className="text-rose-700">
                        {formatThaiDateTime(detail.cancelled_at)}
                      </strong>
                    </div>
                  )}
                </div>

                <Badge
                  className={cn(
                    'border px-3 py-1 text-sm font-semibold',
                    getOrderStatusBadgeClass(detail.status),
                  )}
                >
                  {getOrderStatusLabel(detail.status)}
                </Badge>
              </div>

              {/* Unmasked Buyer Info */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-lg border p-3.5 text-sm">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <User className="h-4 w-4 text-primary" />
                    ข้อมูลผู้ซื้อ (ข้อมูลเต็ม)
                  </div>
                  <div>
                    ชื่อ-นามสกุล: <strong>{detail.buyer.full_name}</strong>
                  </div>
                  <div>
                    อีเมล:{' '}
                    <span className="font-mono">{detail.buyer.email}</span>
                  </div>
                  <div>
                    เบอร์โทรศัพท์:{' '}
                    <span className="font-mono">{detail.buyer.phone}</span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border p-3.5 text-sm">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <MapPin className="h-4 w-4 text-primary" />
                    ที่อยู่จัดส่งเอกสารกรมธรรม์
                  </div>
                  <p className="whitespace-pre-line text-muted-foreground">
                    {detail.buyer.shipping_address}
                  </p>
                </div>
              </div>

              {/* Plans & Unmasked Insured Persons */}
              <div className="space-y-3">
                <h4 className="text-sm font-semibold">
                  รายการแผนประกันและผู้เอาประกัน ({detail.items.length} แผน)
                </h4>
                {detail.items.map((item, idx) => (
                  <div key={item.id} className="space-y-2.5 rounded-lg border p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">
                          {getCategoryLabel(item.category)}
                        </Badge>
                        <span className="font-semibold">
                          {idx + 1}. {item.plan_name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          ({item.insurer_name})
                        </span>
                      </div>
                      <span className="font-bold text-primary">
                        {formatCurrency(item.subtotal_amount)}
                      </span>
                    </div>

                    <div className="divide-y rounded-md border bg-slate-50/60">
                      {item.insured_persons.map((person) => (
                        <div
                          key={person.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                        >
                          <div>
                            <div className="font-medium">{person.full_name}</div>
                            <div className="text-xs text-muted-foreground">
                              เลขบัตรประชาชน:{' '}
                              <strong className="font-mono text-foreground">
                                {person.national_id}
                              </strong>{' '}
                              · วันเกิด: {person.date_of_birth} · อายุ ณ วันซื้อ:{' '}
                              <strong>{person.age_at_purchase} ปี</strong>
                            </div>
                          </div>
                          <div className="font-semibold">
                            {formatCurrency(person.premium_amount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="flex items-baseline justify-between rounded-lg bg-primary/5 px-4 py-3">
                <span className="text-sm font-semibold">ยอดชำระสุทธิ</span>
                <span className="text-xl font-bold text-primary">
                  {formatCurrency(detail.total_amount)}
                </span>
              </div>
            </div>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedOrderId(null)}
              disabled={updatingStatus !== null}
            >
              ปิดหน้าต่าง
            </Button>

            {detail && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                {(detail.status === 'placed_order' ||
                  detail.status === 'paid') && (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={updatingStatus !== null}
                    onClick={() => handleTransitionStatus('cancelled')}
                  >
                    {updatingStatus === 'cancelled' ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <XCircle className="mr-1.5 h-4 w-4" />
                    )}
                    ยกเลิกคำสั่งซื้อ
                  </Button>
                )}

                {detail.status === 'placed_order' && (
                  <Button
                    type="button"
                    disabled={updatingStatus !== null}
                    onClick={() => handleTransitionStatus('paid')}
                  >
                    {updatingStatus === 'paid' ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    )}
                    ยืนยันการชำระเงิน
                  </Button>
                )}

                {detail.status === 'paid' && (
                  <Button
                    type="button"
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                    disabled={updatingStatus !== null}
                    onClick={() => handleTransitionStatus('policy_issued')}
                  >
                    {updatingStatus === 'policy_issued' ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="mr-1.5 h-4 w-4" />
                    )}
                    ดำเนินการออกกรมธรรม์
                  </Button>
                )}
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
