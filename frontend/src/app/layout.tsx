import type { Metadata } from 'next';
import { IBM_Plex_Sans, IBM_Plex_Sans_Thai, Geist_Mono } from 'next/font/google';
import './globals.css';
import { OrderProvider } from '@/context/OrderContext';
import { TopStepper } from '@/components/TopStepper';

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  variable: '--font-ibm-thai',
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
});

const ibmPlexSans = IBM_Plex_Sans({
  variable: '--font-ibm-sans',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'ANC Insurance | เลือกซื้อประกันภัยออนไลน์',
  description:
    'เปรียบเทียบและสั่งซื้อแผนประกันอุบัติเหตุ ประกันเดินทาง และประกันสุขภาพออนไลน์',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${ibmPlexSansThai.variable} ${ibmPlexSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background font-sans text-foreground">
        <OrderProvider>
          <TopStepper />
          <main className="flex-1">{children}</main>
        </OrderProvider>
      </body>
    </html>
  );
}
