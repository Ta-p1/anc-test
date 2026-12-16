'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Check, Plus, Shield, Users } from 'lucide-react';
import {
  formatCurrency,
  formatNumber,
  getCategoryLabel,
} from '@/lib/insurance-utils';
import type { Plan } from '@/types/insurance';

interface PlanDetailDialogProps {
  plan: Plan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSelected: boolean;
  onToggleSelect: (plan: Plan) => void;
  activeAge?: number | '';
}

export function PlanDetailDialog({
  plan,
  open,
  onOpenChange,
  isSelected,
  onToggleSelect,
  activeAge,
}: PlanDetailDialogProps) {
  if (!plan) return null;

  const hasAgeFilter =
    activeAge !== undefined && activeAge !== '' && plan.matched_premium !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 pt-5 pb-4 pr-14">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{getCategoryLabel(plan.category)}</Badge>
            <Badge variant="outline">{plan.insurer.name}</Badge>
            <span className="font-mono text-xs text-muted-foreground">
              {plan.code}
            </span>
          </div>
          <DialogTitle className="pt-1 text-xl">{plan.name}</DialogTitle>
          {plan.description && (
            <DialogDescription className="text-sm leading-relaxed">
              {plan.description}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4 text-primary" />
              <span>
                ช่วงอายุรับประกัน:{' '}
                <strong className="text-foreground">
                  {plan.min_age ?? '-'} - {plan.max_age ?? '-'} ปี
                </strong>
              </span>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">
                {hasAgeFilter
                  ? `เบี้ยประกันสำหรับอายุ ${activeAge} ปี`
                  : 'เบี้ยประกันเริ่มต้น'}
              </div>
              <div className="text-lg font-bold tabular-nums text-primary">
                {formatCurrency(
                  hasAgeFilter ? plan.matched_premium : plan.starting_premium,
                )}
                <span className="text-xs font-normal text-muted-foreground">
                  {' '}
                  / ปี
                </span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold">
              <Shield className="h-4 w-4 text-primary" />
              รายละเอียดความคุ้มครอง ({plan.coverages.length} รายการ)
            </h4>
            <div className="divide-y rounded-lg border">
              {plan.coverages.map((cov) => (
                <div
                  key={cov.coverage_id}
                  className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <div className="font-medium">{cov.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                      {cov.code}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-semibold tabular-nums text-foreground">
                    {formatNumber(cov.sum_insured)} {cov.unit_label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Separator />

          <div>
            <h4 className="mb-2.5 text-sm font-semibold">
              ตารางเบี้ยประกันตามช่วงอายุ
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {plan.premium_tiers.map((tier, idx) => {
                const isMatched =
                  hasAgeFilter &&
                  typeof activeAge === 'number' &&
                  activeAge >= tier.min_age &&
                  activeAge <= tier.max_age;

                return (
                  <div
                    key={`${tier.min_age}-${tier.max_age}-${idx}`}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm ${
                      isMatched
                        ? 'border-primary bg-teal-50/60 ring-1 ring-primary/20'
                        : 'border-border bg-card'
                    }`}
                  >
                    <span className="text-muted-foreground">
                      อายุ {tier.min_age} - {tier.max_age} ปี
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatCurrency(tier.premium_amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter className="shrink-0 gap-2 border-t border-border bg-card px-5 py-3.5 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ปิด
          </Button>
          <Button
            variant={isSelected ? 'secondary' : 'default'}
            onClick={() => onToggleSelect(plan)}
          >
            {isSelected ? (
              <>
                <Check className="mr-1.5 h-4 w-4" />
                เลือกแล้ว (คลิกเพื่อยกเลิก)
              </>
            ) : (
              <>
                <Plus className="mr-1.5 h-4 w-4" />
                เลือกแผนนี้
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
