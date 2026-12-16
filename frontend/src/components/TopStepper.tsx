'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ClipboardList, ShieldCheck, Store } from 'lucide-react';
import { cn } from '@/lib/utils';

const STEPS = [
  { step: 1, label: 'เลือกแผนประกัน', href: '/' },
  { step: 2, label: 'กรอกข้อมูลและสั่งซื้อ', href: '/checkout' },
  { step: 3, label: 'สรุปคำสั่งซื้อ', href: '/order-summary' },
];

export function TopStepper() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith('/admin');

  const currentStep =
    pathname === '/order-summary' ? 3 : pathname === '/checkout' ? 2 : 1;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8 lg:py-3.5">
        <div className="flex items-center justify-between gap-3">
          <Link href={isAdmin ? '/admin' : '/'} className="flex shrink-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 whitespace-nowrap text-base font-bold leading-tight tracking-tight">
                <span>ANC Insurance</span>
                {isAdmin && (
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                    เจ้าหน้าที่ Admin
                  </span>
                )}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {isAdmin
                  ? 'ระบบตรวจสอบการชำระเงินและออกกรมธรรม์'
                  : 'ระบบเลือกซื้อประกันภัยออนไลน์'}
              </div>
            </div>
          </Link>

          <Link
            href={isAdmin ? '/' : '/admin'}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
          >
            {isAdmin ? (
              <>
                <Store className="h-3.5 w-3.5" />
                หน้าร้านค้า
              </>
            ) : (
              <>
                <ClipboardList className="h-3.5 w-3.5" />
                เจ้าหน้าที่
              </>
            )}
          </Link>
        </div>

        {isAdmin ? (
          <div className="hidden lg:flex lg:items-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Store className="h-3.5 w-3.5" />
              กลับสู่หน้าร้านค้า (สำหรับลูกค้า)
            </Link>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 lg:justify-end">
            <nav aria-label="ขั้นตอนการสั่งซื้อ" className="w-full lg:w-auto">
              <ol className="flex items-center gap-2 sm:gap-3">
                {STEPS.map((item, idx) => {
                  const isCompleted = item.step < currentStep;
                  const isActive = item.step === currentStep;
                  const isClickable = item.step < currentStep && currentStep !== 3;
                  const stepAriaLabel = `${item.step}. ${item.label}`;

                  const content = isActive ? (
                    <div
                      aria-current="step"
                      className="flex min-h-9 items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors sm:px-3.5 sm:text-sm lg:min-h-0"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-foreground text-[11px] font-bold text-primary">
                        {item.step}
                      </span>
                      <span className="whitespace-nowrap">
                        {item.step}. {item.label}
                      </span>
                    </div>
                  ) : (
                    <div
                      title={stepAriaLabel}
                      aria-label={stepAriaLabel}
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors lg:h-8 lg:w-8',
                        isCompleted
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {item.step}
                    </div>
                  );

                  return (
                    <li key={item.step} className="flex items-center gap-2 sm:gap-3">
                      {isClickable ? (
                        <Link
                          href={item.href}
                          aria-label={stepAriaLabel}
                          title={stepAriaLabel}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center hover:opacity-90 lg:min-h-0 lg:min-w-0"
                        >
                          {content}
                        </Link>
                      ) : (
                        content
                      )}
                      {idx < STEPS.length - 1 && (
                        <div
                          className={cn(
                            'h-px w-4 shrink-0 sm:w-5 lg:w-6',
                            isCompleted ? 'bg-emerald-400' : 'bg-border',
                          )}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>

            <Link
              href="/admin"
              className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:inline-flex"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              สำหรับเจ้าหน้าที่
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
