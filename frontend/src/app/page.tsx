'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCcw,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { fetchPlans } from '@/lib/api';
import { useOrder } from '@/context/OrderContext';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { PlanCard } from '@/components/PlanCard';
import { PlanDetailDialog } from '@/components/PlanDetailDialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  FilterOptions,
  Pagination,
  Plan,
  PlanCategory,
} from '@/types/insurance';

const CATEGORIES: Array<{ value: PlanCategory | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'ทุกประเภท' },
  { value: 'PA', label: 'อุบัติเหตุ (PA)' },
  { value: 'Travel', label: 'เดินทาง (Travel)' },
  { value: 'Health', label: 'สุขภาพ (Health)' },
];

export default function PlanListPage() {
  const { selectedPlans, isPlanSelected, togglePlan } = useOrder();

  const [category, setCategory] = useState<PlanCategory | 'ALL'>('ALL');
  const [insurerId, setInsurerId] = useState<string>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [selectedCoverageIds, setSelectedCoverageIds] = useState<string[]>([]);
  const [ageInput, setAgeInput] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [perPage, setPerPage] = useState<10 | 20 | 50>(10);

  const [fetchState, setFetchState] = useState<{
    settledKey: string;
    plans: Plan[];
    pagination: Pagination;
    filterOptions: FilterOptions;
    error: string | null;
  }>({
    settledKey: '',
    plans: [],
    pagination: {
      page: 1,
      per_page: 10,
      total: 0,
      total_pages: 0,
    },
    filterOptions: {
      insurers: [],
      coverages: [],
    },
    error: null,
  });
  const [detailPlan, setDetailPlan] = useState<Plan | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const { parsedAge, ageWarning } = useMemo<{
    parsedAge: number | '';
    ageWarning: string | null;
  }>(() => {
    const trimmed = ageInput.trim();
    if (trimmed === '') return { parsedAge: '', ageWarning: null };
    const num = Number(trimmed);
    if (!Number.isInteger(num) || num < 0 || num > 150) {
      return {
        parsedAge: '',
        ageWarning: 'กรุณาระบุอายุเป็นจำนวนเต็ม 0–150 ปี',
      };
    }
    return { parsedAge: num, ageWarning: null };
  }, [ageInput]);

  const requestKey = useMemo(
    () =>
      JSON.stringify({
        category,
        insurerId,
        debouncedSearch,
        selectedCoverageIds,
        parsedAge,
        page,
        perPage,
        reloadNonce,
      }),
    [
      category,
      insurerId,
      debouncedSearch,
      selectedCoverageIds,
      parsedAge,
      page,
      perPage,
      reloadNonce,
    ],
  );

  const loading = fetchState.settledKey !== requestKey;
  const { plans, pagination, filterOptions } = fetchState;
  const error = loading ? null : fetchState.error;

  useEffect(() => {
    const controller = new AbortController();

    fetchPlans(
      {
        category: category === 'ALL' ? '' : category,
        insurer_id: insurerId === 'ALL' ? '' : insurerId,
        search: debouncedSearch,
        coverage_ids: selectedCoverageIds,
        age: parsedAge,
        page,
        per_page: perPage,
      },
      controller.signal,
    )
      .then((res) => {
        setFetchState({
          settledKey: requestKey,
          plans: res.data,
          pagination: res.pagination,
          filterOptions: res.filter_options,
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
              : 'เกิดข้อผิดพลาดในการโหลดข้อมูลแผนประกัน',
        }));
      });

    return () => controller.abort();
  }, [
    requestKey,
    category,
    insurerId,
    debouncedSearch,
    selectedCoverageIds,
    parsedAge,
    page,
    perPage,
  ]);

  const handleToggleCoverage = useCallback((coverageId: string) => {
    setSelectedCoverageIds((prev) =>
      prev.includes(coverageId)
        ? prev.filter((id) => id !== coverageId)
        : [...prev, coverageId],
    );
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setCategory('ALL');
    setInsurerId('ALL');
    setSearchInput('');
    setSelectedCoverageIds([]);
    setAgeInput('');
    setPage(1);
  }, []);

  const pageNumbers = useMemo(() => {
    const totalPages = pagination.total_pages;
    if (totalPages <= 1) return [];
    const pages: number[] = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);
    for (let i = start; i <= end; i += 1) {
      pages.push(i);
    }
    return pages;
  }, [page, pagination.total_pages]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-40 sm:px-6 sm:pb-28 lg:px-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          เลือกแผนประกันภัยที่เหมาะกับคุณ
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          เปรียบเทียบความคุ้มครองและเบี้ยประกัน เลือกได้มากกว่า 1 แผนเพื่อสั่งซื้อพร้อมกัน
        </p>
      </div>

      {/* Filter Bar */}
      <Card className="mb-8 rounded-xl border-border bg-card shadow-none">
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Filter className="h-4 w-4 text-primary" />
              <span>ตัวกรองแผนประกัน</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="text-xs text-muted-foreground"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              ล้างตัวกรอง
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="search-input">ค้นหาชื่อหรือรหัสแผน</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="search-input"
                  placeholder="เช่น สุขภาพ, เดินทาง..."
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>ประเภทประกัน</Label>
              <Select
                value={category}
                onValueChange={(val) => {
                  if (!val) return;
                  setCategory(val as PlanCategory | 'ALL');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {CATEGORIES.find((c) => c.value === category)?.label ??
                      'ทุกประเภท'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat.value} value={cat.value}>
                      {cat.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>บริษัทประกันภัย</Label>
              <Select
                value={insurerId}
                onValueChange={(val) => {
                  setInsurerId(val ?? 'ALL');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {insurerId === 'ALL'
                      ? 'ทุกบริษัทประกัน'
                      : (filterOptions.insurers.find((i) => i.id === insurerId)
                          ?.name ?? 'ทุกบริษัทประกัน')}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">ทุกบริษัทประกัน</SelectItem>
                  {filterOptions.insurers.map((ins) => (
                    <SelectItem key={ins.id} value={ins.id}>
                      {ins.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="age-input">อายุผู้เอาประกัน (ปี)</Label>
              <Input
                id="age-input"
                type="number"
                min={0}
                max={150}
                placeholder="ระบุอายุเพื่อดูเบี้ยเฉพาะช่วงวัย"
                value={ageInput}
                onChange={(e) => {
                  setAgeInput(e.target.value);
                  setPage(1);
                }}
                aria-invalid={Boolean(ageWarning)}
              />
              {ageWarning && (
                <p className="text-xs text-destructive">{ageWarning}</p>
              )}
            </div>
          </div>

          {filterOptions.coverages.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold text-muted-foreground">
                  ความคุ้มครองที่ต้องการ (เลือกหลายข้อได้ - แสดงเฉพาะแผนที่มีครบทุกข้อที่เลือก)
                </Label>
                {selectedCoverageIds.length > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    เลือก {selectedCoverageIds.length} ข้อ
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5 sm:gap-3">
                {filterOptions.coverages.map((cov) => {
                  const checked = selectedCoverageIds.includes(cov.id);
                  return (
                    <label
                      key={cov.id}
                      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors lg:min-h-0 lg:py-1.5 ${
                        checked
                          ? 'border-primary/40 bg-teal-50/70 text-primary font-medium'
                          : 'border-border bg-background hover:bg-muted/50'
                      }`}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => handleToggleCoverage(cov.id)}
                      />
                      <span>{cov.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Results Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <div>
          พบทั้งหมด{' '}
          <strong className="text-foreground">{pagination.total}</strong> แผน
          {parsedAge !== '' && (
            <span> · แสดงเบี้ยประกันสำหรับอายุ {parsedAge} ปี</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs">แสดงต่อหน้า</span>
          <Select
            value={String(perPage)}
            onValueChange={(val) => {
              if (!val) return;
              setPerPage(Number(val) as 10 | 20 | 50);
              setPage(1);
            }}
          >
            <SelectTrigger size="sm" className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="20">20</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>ไม่สามารถโหลดข้อมูลได้</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              ลองใหม่อีกครั้ง
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-80 animate-pulse rounded-xl border bg-muted/40"
            />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <Card className="py-12 text-center">
          <CardContent className="space-y-3">
            <p className="text-base font-medium text-foreground">
              ไม่พบแผนประกันที่ตรงกับเงื่อนไขการค้นหา
            </p>
            <p className="text-sm text-muted-foreground">
              ลองปรับเปลี่ยนตัวกรองหรือล้างตัวกรองเพื่อดูแผนทั้งหมด
            </p>
            <Button variant="outline" onClick={handleResetFilters}>
              ล้างตัวกรองทั้งหมด
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              isSelected={isPlanSelected(plan.id)}
              onToggleSelect={togglePlan}
              onViewDetail={setDetailPlan}
              activeAge={parsedAge}
            />
          ))}
        </div>
      )}

      {/* Pagination Bar */}
      {pagination.total_pages > 1 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-4">
          <div className="text-xs text-muted-foreground">
            หน้า {pagination.page} จาก {pagination.total_pages}
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">ก่อนหน้า</span>
            </Button>
            {pageNumbers.map((num) => (
              <Button
                key={num}
                type="button"
                variant={num === page ? 'default' : 'outline'}
                size="sm"
                onClick={() => setPage(num)}
                className="min-w-8 px-2.5"
              >
                {num}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= pagination.total_pages}
              onClick={() =>
                setPage((p) => Math.min(pagination.total_pages, p + 1))
              }
            >
              <span className="hidden sm:inline">ถัดไป</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Plan Detail Dialog */}
      <PlanDetailDialog
        plan={detailPlan}
        open={detailPlan !== null}
        onOpenChange={(open) => {
          if (!open) setDetailPlan(null);
        }}
        isSelected={detailPlan ? isPlanSelected(detailPlan.id) : false}
        onToggleSelect={togglePlan}
        activeAge={parsedAge}
      />

      {/* Sticky Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="mx-auto flex max-w-7xl flex-col items-stretch gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-3.5 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-primary">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold tabular-nums">
                แผนประกันที่เลือก: {selectedPlans.length} แผน
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {selectedPlans.length > 0
                  ? selectedPlans.map((p) => p.name).join(', ')
                  : 'กรุณาเลือกอย่างน้อย 1 แผนเพื่อดำเนินการต่อ'}
              </div>
            </div>
          </div>

          {selectedPlans.length > 0 ? (
            <Link
              href="/checkout"
              className={buttonVariants({
                size: 'default',
                className: 'w-full shrink-0 sm:w-auto',
              })}
            >
              ดำเนินการต่อ (Checkout)
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          ) : (
            <Button disabled size="default" className="w-full shrink-0 sm:w-auto">
              ดำเนินการต่อ (Checkout)
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
