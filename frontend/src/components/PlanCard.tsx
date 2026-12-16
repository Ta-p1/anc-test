'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Check, Eye, Plus, ShieldCheck } from 'lucide-react';
import {
  formatCurrency,
  formatNumber,
  getCategoryLabel,
} from '@/lib/insurance-utils';
import type { Plan } from '@/types/insurance';
import { cn } from '@/lib/utils';

interface PlanCardProps {
  plan: Plan;
  isSelected: boolean;
  onToggleSelect: (plan: Plan) => void;
  onViewDetail: (plan: Plan) => void;
  activeAge?: number | '';
}

export function PlanCard({
  plan,
  isSelected,
  onToggleSelect,
  onViewDetail,
  activeAge,
}: PlanCardProps) {
  const hasAgeFilter =
    activeAge !== undefined && activeAge !== '' && plan.matched_premium !== null;

  const displayedPremium = hasAgeFilter
    ? plan.matched_premium
    : plan.starting_premium;

  const previewCoverages = plan.coverages.slice(0, 3);
  const remainingCoverages = Math.max(0, plan.coverages.length - 3);

  return (
    <Card
      className={cn(
        'flex h-full flex-col rounded-xl bg-card shadow-none transition-all',
        isSelected
          ? 'border-primary ring-2 ring-primary/15'
          : 'border-border hover:border-slate-300',
      )}
    >
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge
            variant="secondary"
            className={cn(
              isSelected && 'bg-teal-50 text-primary border border-teal-200',
            )}
          >
            {getCategoryLabel(plan.category)}
          </Badge>
          <span className="text-xs font-medium text-muted-foreground">
            {plan.insurer.name}
          </span>
        </div>
        <div>
          <CardTitle className="line-clamp-2 text-lg leading-snug">
            {plan.name}
          </CardTitle>
          <CardDescription className="mt-1 font-mono text-xs">
            รหัสแผน: {plan.code}
            {plan.min_age !== null && plan.max_age !== null && (
              <> · อายุ {plan.min_age}-{plan.max_age} ปี</>
            )}
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pb-4">
        {plan.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {plan.description}
          </p>
        )}

        <div
          className={cn(
            'space-y-2 rounded-lg border p-3.5',
            isSelected
              ? 'border-teal-100 bg-teal-50/50'
              : 'border-border bg-background',
          )}
        >
          <div
            className={cn(
              'text-xs font-semibold',
              isSelected ? 'text-primary' : 'text-foreground',
            )}
          >
            ความคุ้มครองหลัก
          </div>
          {previewCoverages.map((cov) => (
            <div
              key={cov.coverage_id}
              className="flex items-start justify-between gap-2 text-xs"
            >
              <span className="flex min-w-0 items-start gap-1.5 text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="leading-snug">{cov.name}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-foreground">
                {formatNumber(cov.sum_insured)} {cov.unit_label}
              </span>
            </div>
          ))}
          {remainingCoverages > 0 && (
            <div className="pt-0.5 text-xs font-medium text-primary">
              + อีก {remainingCoverages} ความคุ้มครอง
            </div>
          )}
        </div>
      </CardContent>

      <CardFooter className="flex flex-col items-stretch gap-3 border-t pt-4">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-muted-foreground">
            {hasAgeFilter
              ? `เบี้ยสำหรับอายุ ${activeAge} ปี`
              : 'เบี้ยประกันเริ่มต้น'}
          </span>
          <div className="text-right">
            <span className="text-xl font-bold tabular-nums text-primary">
              {formatCurrency(displayedPremium)}
            </span>
            <span className="text-xs text-muted-foreground"> / ปี</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onViewDetail(plan)}
          >
            <Eye className="mr-1.5 h-4 w-4" />
            รายละเอียด
          </Button>
          <Button
            type="button"
            variant={isSelected ? 'secondary' : 'default'}
            size="sm"
            onClick={() => onToggleSelect(plan)}
          >
            {isSelected ? (
              <>
                <Check className="mr-1.5 h-4 w-4" />
                เลือกแล้ว
              </>
            ) : (
              <>
                <Plus className="mr-1.5 h-4 w-4" />
                เลือกแผนนี้
              </>
            )}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
