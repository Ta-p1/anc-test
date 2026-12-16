'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  FileCheck2,
  Home,
  MapPin,
  Receipt,
  User,
} from 'lucide-react';
import { useOrder } from '@/context/OrderContext';
import {
  formatCurrency,
  formatThaiDateTime,
  getCategoryLabel,
  getOrderStatusLabel,
} from '@/lib/insurance-utils';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

export default function OrderSummaryPage() {
  const router = useRouter();
  const { lastOrder, isHydrated, clearCart } = useOrder();

  const handleClearAndReturn = () => {
    clearCart();
    router.push('/');
  };

  if (!isHydrated) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-56 animate-pulse rounded-xl border bg-muted/40" />
      </div>
    );
  }

  if (!lastOrder) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <Card className="py-12 text-center">
          <CardContent className="space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Receipt className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold">ไม่พบข้อมูลคำสั่งซื้อล่าสุด</h1>
            <p className="text-sm text-muted-foreground">
              กรุณาเลือกแผนประกันและทำรายการสั่งซื้อใหม่อีกครั้ง
            </p>
            <Link href="/" className={buttonVariants()}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              กลับสู่หน้าเลือกแผนประกัน
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-16 sm:px-6 lg:px-8">
      {/* Success Banner */}
      <Card className="mb-6 rounded-xl border-emerald-200 bg-emerald-50/60 shadow-none">
        <CardContent className="flex flex-col items-start justify-between gap-4 py-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-emerald-950 sm:text-2xl">
                บันทึกคำสั่งซื้อเรียบร้อยแล้ว
              </h1>
              <p className="mt-0.5 text-sm text-emerald-800">
                หมายเลขคำสั่งซื้อ:{' '}
                <strong className="font-mono">{lastOrder.order_number}</strong>
              </p>
            </div>
          </div>
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300 px-3 py-1 text-sm font-semibold">
            {getOrderStatusLabel(lastOrder.status)}
          </Badge>
        </CardContent>
      </Card>

      <div className="space-y-6">
        {/* Order & Buyer Info */}
        <Card className="rounded-xl border-border bg-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileCheck2 className="h-5 w-5 text-primary" />
              ข้อมูลคำสั่งซื้อและผู้สั่งซื้อ
            </CardTitle>
            <CardDescription>
              วันที่สั่งซื้อ: {formatThaiDateTime(lastOrder.ordered_at)}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-border bg-background p-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <User className="h-4 w-4 text-primary" />
                ข้อมูลผู้สั่งซื้อ (ปกปิดข้อมูลส่วนบุคคล)
              </div>
              <div className="space-y-1 text-muted-foreground">
                <div>
                  ชื่อ-นามสกุล:{' '}
                  <span className="font-medium text-foreground">
                    {lastOrder.buyer.full_name}
                  </span>
                </div>
                <div>
                  อีเมล:{' '}
                  <span className="font-mono text-foreground">
                    {lastOrder.buyer.email}
                  </span>
                </div>
                <div>
                  เบอร์โทรศัพท์:{' '}
                  <span className="font-mono text-foreground">
                    {lastOrder.buyer.phone}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-background p-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <MapPin className="h-4 w-4 text-primary" />
                ที่อยู่จัดส่งกรมธรรม์
              </div>
              <p className="whitespace-pre-line text-muted-foreground">
                {lastOrder.buyer.shipping_address}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Itemized Plans & Insured Persons */}
        <Card className="rounded-xl border-border bg-card shadow-none">
          <CardHeader>
            <CardTitle className="text-lg">รายการแผนประกันและผู้เอาประกัน</CardTitle>
            <CardDescription>
              รายละเอียดความคุ้มครองและเบี้ยประกันภัยที่บันทึก ณ เวลาสั่งซื้อ
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {lastOrder.items.map((item, idx) => (
              <div
                key={item.id}
                className="space-y-3 rounded-lg border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {getCategoryLabel(item.category)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {item.insurer_name}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold">
                      {idx + 1}. {item.plan_name}
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">
                      ยอดรวมแผนนี้
                    </div>
                    <div className="text-base font-bold tabular-nums text-primary">
                      {formatCurrency(item.subtotal_amount)}
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-muted-foreground">
                    รายชื่อผู้เอาประกัน ({item.insured_persons.length} คน)
                  </div>
                  <div className="divide-y rounded-lg border border-border bg-background">
                    {item.insured_persons.map((person) => (
                      <div
                        key={person.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <div className="font-medium">{person.full_name}</div>
                          <div className="text-xs text-muted-foreground">
                            เลขบัตรประชาชน:{' '}
                            <span className="font-mono">
                              {person.national_id}
                            </span>{' '}
                            · วันเกิด: {person.date_of_birth} · อายุ ณ วันสั่งซื้อ:{' '}
                            <strong>{person.age_at_purchase} ปี</strong>
                          </div>
                        </div>
                        <div className="font-semibold tabular-nums text-foreground">
                          {formatCurrency(person.premium_amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}

            <Separator />

            <div className="flex items-baseline justify-between rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3.5">
              <span className="text-base font-semibold">
                ยอดชำระสุทธิทั้งหมด
              </span>
              <span className="text-2xl font-bold tabular-nums text-primary">
                {formatCurrency(lastOrder.total_amount)}
              </span>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-center pt-2">
          <Button size="lg" onClick={handleClearAndReturn}>
            <Home className="mr-2 h-4 w-4" />
            ล้างตะกร้าและกลับสู่หน้าแรก
          </Button>
        </div>
      </div>
    </div>
  );
}
