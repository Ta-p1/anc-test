'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Plus,
  ShoppingBag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useOrder } from '@/context/OrderContext';
import { useBangkokToday } from '@/hooks/useBangkokToday';
import { ApiValidationError, createOrder } from '@/lib/api';
import {
  calculateCompletedAge,
  EMAIL_REGEX,
  findMatchedTier,
  formatCurrency,
  getCategoryLabel,
  isValidThaiNationalId,
  sumCurrency,
  THAI_PHONE_REGEX,
} from '@/lib/insurance-utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import type { CreateOrderPayload } from '@/types/insurance';

export default function CheckoutPage() {
  const router = useRouter();
  const {
    selectedPlans,
    insuredByPlan,
    buyer,
    isHydrated,
    removePlan,
    addInsuredPerson,
    removeInsuredPerson,
    updateInsuredPerson,
    setBuyer,
    completeOrder,
  } = useOrder();

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const todayStr = useBangkokToday();
  const todayMax = todayStr || undefined;

  // Compute live client-side preview (age, tier, duplicate national_id, subtotals)
  const planPreviews = useMemo(() => {
    return selectedPlans.map((plan) => {
      const persons = insuredByPlan[plan.id] ?? [];
      const idCounts = new Map<string, number>();
      for (const p of persons) {
        const cleaned = p.national_id.trim();
        if (cleaned.length > 0) {
          idCounts.set(cleaned, (idCounts.get(cleaned) ?? 0) + 1);
        }
      }

      const matchedAmounts: number[] = [];
      let hasInvalidPerson = persons.length === 0;

      const personDetails = persons.map((person) => {
        const cleanedId = person.national_id.trim();
        const isDuplicateId =
          cleanedId.length > 0 && (idCounts.get(cleanedId) ?? 0) > 1;
        const isValidIdFormat = isValidThaiNationalId(cleanedId);

        const { age, error: dobError } = calculateCompletedAge(
          person.date_of_birth,
        );
        const matchedTier =
          age !== null ? findMatchedTier(plan.premium_tiers, age) : null;
        const isAgeOutOfRange = age !== null && matchedTier === null;

        if (matchedTier) {
          matchedAmounts.push(matchedTier.premium_amount);
        } else {
          hasInvalidPerson = true;
        }

        if (isDuplicateId || dobError) {
          hasInvalidPerson = true;
        }

        return {
          personId: person.id,
          isDuplicateId,
          isValidIdFormat,
          age,
          dobError,
          matchedTier,
          isAgeOutOfRange,
        };
      });

      const subtotal = sumCurrency(matchedAmounts);

      return {
        plan,
        persons,
        personDetails,
        subtotal,
        hasInvalidPerson,
      };
    });
  }, [selectedPlans, insuredByPlan]);

  const estimatedTotal = useMemo(
    () => sumCurrency(planPreviews.map((item) => item.subtotal)),
    [planPreviews],
  );

  const clearFieldError = (fieldKey: string) => {
    setFieldErrors((prev) => {
      if (!prev[fieldKey]) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});

    // Quick client-side pre-checks for better UX (backend also validates strictly)
    const clientErrors: Record<string, string> = {};
    if (!buyer.full_name.trim()) {
      clientErrors['buyer.full_name'] = 'กรุณากรอกชื่อ-นามสกุลผู้สั่งซื้อ';
    }
    if (!buyer.email.trim()) {
      clientErrors['buyer.email'] = 'กรุณากรอกอีเมล';
    } else if (!EMAIL_REGEX.test(buyer.email.trim())) {
      clientErrors['buyer.email'] = 'รูปแบบอีเมลไม่ถูกต้อง';
    }
    if (!THAI_PHONE_REGEX.test(buyer.phone.trim())) {
      clientErrors['buyer.phone'] =
        'เบอร์โทรศัพท์ต้องเป็นตัวเลข 9-10 หลัก ขึ้นต้นด้วย 0';
    }
    if (!buyer.shipping_address.trim()) {
      clientErrors['buyer.shipping_address'] = 'กรุณากรอกที่อยู่จัดส่งกรมธรรม์';
    }

    if (planPreviews.some((preview) => preview.persons.length === 0)) {
      setSubmitError('กรุณาระบุผู้เอาประกันอย่างน้อย 1 คนต่อแผน');
      return;
    }

    planPreviews.forEach((preview, itemIdx) => {
      preview.persons.forEach((person, personIdx) => {
        const detail = preview.personDetails[personIdx];
        const prefix = `items[${itemIdx}].insured_persons[${personIdx}]`;
        if (!/^\d{13}$/.test(person.national_id.trim())) {
          clientErrors[`${prefix}.national_id`] =
            'เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก';
        } else if (!isValidThaiNationalId(person.national_id.trim())) {
          clientErrors[`${prefix}.national_id`] =
            'เลขบัตรประชาชนไม่ถูกต้องตามหลักตรวจสอบ (Check digit)';
        } else if (detail.isDuplicateId) {
          clientErrors[`${prefix}.national_id`] =
            'เลขบัตรประชาชนซ้ำในแผนเดียวกัน';
        }
        if (!person.full_name.trim()) {
          clientErrors[`${prefix}.full_name`] =
            'กรุณากรอกชื่อ-นามสกุลผู้เอาประกัน';
        }
        if (!person.date_of_birth) {
          clientErrors[`${prefix}.date_of_birth`] = 'กรุณาเลือกวันเกิด';
        } else if (detail.dobError) {
          clientErrors[`${prefix}.date_of_birth`] = detail.dobError;
        } else if (detail.isAgeOutOfRange) {
          clientErrors[`${prefix}.date_of_birth`] =
            `อายุ ${detail.age} ปี ไม่อยู่ในช่วงรับประกันของแผนนี้`;
        }
      });
    });

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setSubmitError('กรุณาตรวจสอบข้อมูลที่กรอกให้ถูกต้องครบถ้วน');
      return;
    }

    const payload: CreateOrderPayload = {
      buyer: {
        full_name: buyer.full_name.trim(),
        email: buyer.email.trim(),
        phone: buyer.phone.trim(),
        shipping_address: buyer.shipping_address.trim(),
      },
      items: planPreviews.map((preview) => ({
        plan_id: preview.plan.id,
        insured_persons: preview.persons.map((p) => ({
          national_id: p.national_id.trim(),
          full_name: p.full_name.trim(),
          date_of_birth: p.date_of_birth,
        })),
      })),
    };

    setSubmitting(true);
    try {
      const order = await createOrder(payload);
      completeOrder(order);
      router.push('/order-summary');
    } catch (err: unknown) {
      if (err instanceof ApiValidationError) {
        const mapped: Record<string, string> = {};
        for (const detail of err.details) {
          if (detail.field && !mapped[detail.field]) {
            mapped[detail.field] = detail.message;
          }
        }
        setFieldErrors(mapped);
        setSubmitError(
          err.details.length > 0
            ? 'ข้อมูลบางส่วนไม่ผ่านการตรวจสอบจากระบบ กรุณาแก้ไขตามข้อความแจ้งเตือน'
            : err.message,
        );
      } else {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'เกิดข้อผิดพลาดในการส่งคำสั่งซื้อ กรุณาลองใหม่อีกครั้ง',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isHydrated) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-48 animate-pulse rounded-xl border bg-muted/40" />
      </div>
    );
  }

  if (selectedPlans.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <Card className="py-12 text-center">
          <CardContent className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold">ยังไม่มีแผนประกันที่เลือก</h1>
            <p className="text-sm text-muted-foreground">
              กรุณาเลือกแผนประกันอย่างน้อย 1 แผนก่อนดำเนินการกรอกข้อมูลผู้เอาประกัน
            </p>
            <Link href="/" className={buttonVariants()}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              กลับไปเลือกแผนประกัน
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-16 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            กรอกข้อมูลผู้เอาประกันและสั่งซื้อ
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            ระบุข้อมูลผู้เอาประกันภัยสำหรับแต่ละแผน และข้อมูลผู้สั่งซื้อเพื่อจัดส่งกรมธรรม์
          </p>
        </div>
        <Link
          href="/"
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          กลับไปเลือกแผนเพิ่ม
        </Link>
      </div>

      {submitError && (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>ไม่สามารถทำรายการสั่งซื้อได้</AlertTitle>
          <AlertDescription>
            <p>{submitError}</p>
            {Object.keys(fieldErrors).length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs">
                {Object.entries(fieldErrors).map(([field, msg]) => (
                  <li key={field}>
                    <span className="font-mono">{field}</span>: {msg}
                  </li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left column: Selected plans + insured persons + buyer info */}
        <div className="space-y-6 lg:col-span-2">
          {planPreviews.map((preview, itemIdx) => {
            const { plan, persons, personDetails, subtotal } = preview;
            return (
              <Card key={plan.id} className="rounded-xl border-border bg-card shadow-none">
                <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {getCategoryLabel(plan.category)}
                      </Badge>
                      <span className="text-xs font-medium text-muted-foreground">
                        {plan.insurer.name}
                      </span>
                    </div>
                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    <CardDescription className="text-xs">
                      ช่วงอายุรับประกัน: {plan.min_age ?? '-'} -{' '}
                      {plan.max_age ?? '-'} ปี · ยอดรวมแผนนี้:{' '}
                      <strong className="tabular-nums text-foreground">
                        {formatCurrency(subtotal)}
                      </strong>
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removePlan(plan.id)}
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    ลบแผน
                  </Button>
                </CardHeader>

                <CardContent className="space-y-4">
                  {persons.map((person, personIdx) => {
                    const detail = personDetails[personIdx];
                    const prefix = `items[${itemIdx}].insured_persons[${personIdx}]`;
                    const natIdErr = fieldErrors[`${prefix}.national_id`];
                    const nameErr = fieldErrors[`${prefix}.full_name`];
                    const dobErr = fieldErrors[`${prefix}.date_of_birth`];

                    return (
                      <div
                        key={person.id}
                        className="space-y-3 rounded-xl border border-border bg-background p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold">
                              ผู้เอาประกันคนที่ {personIdx + 1}
                            </span>

                            {/* Live age & premium status badge */}
                            {detail.age !== null && !detail.dobError && (
                              <Badge variant="outline" className="bg-background">
                                อายุ {detail.age} ปี
                              </Badge>
                            )}

                            {detail.matchedTier && (
                              <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                                <CheckCircle2 className="mr-1 h-3 w-3" />
                                เบี้ย {formatCurrency(detail.matchedTier.premium_amount)}
                              </Badge>
                            )}

                            {detail.isAgeOutOfRange && (
                              <Badge variant="destructive">
                                อายุไม่อยู่ในช่วงรับประกัน ({plan.min_age}-
                                {plan.max_age} ปี)
                              </Badge>
                            )}

                            {detail.isDuplicateId && (
                              <Badge variant="destructive">
                                เลขบัตรประชาชนซ้ำในแผนนี้
                              </Badge>
                            )}
                          </div>

                          {persons.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                removeInsuredPerson(plan.id, person.id)
                              }
                              className="px-2.5 text-xs text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="mr-1 h-3.5 w-3.5" />
                              ลบรายชื่อ
                            </Button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="space-y-1.5">
                            <Label htmlFor={`${prefix}-nid`}>
                              เลขบัตรประชาชน (13 หลัก) *
                            </Label>
                            <Input
                              id={`${prefix}-nid`}
                              inputMode="numeric"
                              maxLength={13}
                              placeholder="1100500123451"
                              value={person.national_id}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '');
                                updateInsuredPerson(plan.id, person.id, {
                                  national_id: digits,
                                });
                                clearFieldError(`${prefix}.national_id`);
                              }}
                              aria-invalid={Boolean(natIdErr || detail.isDuplicateId)}
                            />
                            {natIdErr && (
                              <p className="text-xs text-destructive">{natIdErr}</p>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor={`${prefix}-name`}>
                              ชื่อ-นามสกุล *
                            </Label>
                            <Input
                              id={`${prefix}-name`}
                              placeholder="เช่น สมชาย ใจดี"
                              value={person.full_name}
                              onChange={(e) => {
                                updateInsuredPerson(plan.id, person.id, {
                                  full_name: e.target.value,
                                });
                                clearFieldError(`${prefix}.full_name`);
                              }}
                              aria-invalid={Boolean(nameErr)}
                            />
                            {nameErr && (
                              <p className="text-xs text-destructive">{nameErr}</p>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor={`${prefix}-dob`}>วันเกิด *</Label>
                            <Input
                              id={`${prefix}-dob`}
                              type="date"
                              max={todayMax}
                              value={person.date_of_birth}
                              onChange={(e) => {
                                updateInsuredPerson(plan.id, person.id, {
                                  date_of_birth: e.target.value,
                                });
                                clearFieldError(`${prefix}.date_of_birth`);
                              }}
                              aria-invalid={Boolean(
                                dobErr || detail.dobError || detail.isAgeOutOfRange,
                              )}
                            />
                            {(dobErr || detail.dobError) && (
                              <p className="text-xs text-destructive">
                                {dobErr || detail.dobError}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addInsuredPerson(plan.id)}
                    className="w-full sm:w-auto"
                  >
                    <UserPlus className="mr-1.5 h-4 w-4" />
                    เพิ่มผู้เอาประกันในแผนนี้
                  </Button>
                </CardContent>
              </Card>
            );
          })}

          {/* Buyer Information */}
          <Card className="rounded-xl border-border bg-card shadow-none">
            <CardHeader>
              <CardTitle className="text-lg">ข้อมูลผู้สั่งซื้อและที่อยู่จัดส่ง</CardTitle>
              <CardDescription>
                ใช้สำหรับออกใบยืนยันคำสั่งซื้อและจัดส่งเอกสารกรมธรรม์
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="buyer-full-name">ชื่อ-นามสกุลผู้สั่งซื้อ *</Label>
                  <Input
                    id="buyer-full-name"
                    placeholder="เช่น สมหญิง รักดี"
                    value={buyer.full_name}
                    onChange={(e) => {
                      setBuyer({ full_name: e.target.value });
                      clearFieldError('buyer.full_name');
                    }}
                    aria-invalid={Boolean(fieldErrors['buyer.full_name'])}
                  />
                  {fieldErrors['buyer.full_name'] && (
                    <p className="text-xs text-destructive">
                      {fieldErrors['buyer.full_name']}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="buyer-email">อีเมล *</Label>
                  <Input
                    id="buyer-email"
                    type="email"
                    placeholder="example@email.com"
                    value={buyer.email}
                    onChange={(e) => {
                      setBuyer({ email: e.target.value });
                      clearFieldError('buyer.email');
                    }}
                    aria-invalid={Boolean(fieldErrors['buyer.email'])}
                  />
                  {fieldErrors['buyer.email'] && (
                    <p className="text-xs text-destructive">
                      {fieldErrors['buyer.email']}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="buyer-phone">เบอร์โทรศัพท์ (9-10 หลัก) *</Label>
                  <Input
                    id="buyer-phone"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="0812345678"
                    value={buyer.phone}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '');
                      setBuyer({ phone: digits });
                      clearFieldError('buyer.phone');
                    }}
                    aria-invalid={Boolean(fieldErrors['buyer.phone'])}
                  />
                  {fieldErrors['buyer.phone'] && (
                    <p className="text-xs text-destructive">
                      {fieldErrors['buyer.phone']}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="buyer-address">ที่อยู่จัดส่งกรมธรรม์ *</Label>
                  <Textarea
                    id="buyer-address"
                    rows={3}
                    placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                    value={buyer.shipping_address}
                    onChange={(e) => {
                      setBuyer({ shipping_address: e.target.value });
                      clearFieldError('buyer.shipping_address');
                    }}
                    aria-invalid={Boolean(fieldErrors['buyer.shipping_address'])}
                  />
                  {fieldErrors['buyer.shipping_address'] && (
                    <p className="text-xs text-destructive">
                      {fieldErrors['buyer.shipping_address']}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right column: Order Summary Sidebar */}
        <div className="lg:col-span-1">
          <Card className="sticky top-24 rounded-xl border-border bg-card shadow-none">
            <CardHeader>
              <CardTitle className="text-lg">สรุปรายการคำสั่งซื้อ</CardTitle>
              <CardDescription>
                จำนวน {selectedPlans.length} แผนประกัน
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2.5 text-sm">
                {planPreviews.map((preview) => (
                  <div
                    key={preview.plan.id}
                    className="flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="font-medium">{preview.plan.name}</div>
                      <div className="text-xs text-muted-foreground">
                        ผู้เอาประกัน {preview.persons.length} คน
                      </div>
                    </div>
                    <div className="shrink-0 font-semibold tabular-nums">
                      {formatCurrency(preview.subtotal)}
                    </div>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-muted-foreground">
                  ยอดรวมเบี้ยประกันประมาณการ
                </span>
                <span className="text-2xl font-bold tabular-nums text-primary">
                  {formatCurrency(estimatedTotal)}
                </span>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    กำลังบันทึกคำสั่งซื้อ...
                  </>
                ) : (
                  <>
                    <Plus className="mr-2 h-4 w-4" />
                    ยืนยันคำสั่งซื้อ
                  </>
                )}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                ราคาสุทธิจะถูกคำนวณและยืนยันโดยระบบอีกครั้งเมื่อกดสั่งซื้อ
              </p>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
