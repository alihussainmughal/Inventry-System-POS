import { t } from '@/lib/i18n';
import type { Metadata } from 'next';
import { AuthProvider } from '@/components/shared/auth-provider';
import { Toaster } from 'sonner';
import './globals.css';
export const metadata: Metadata = {
  title: t.copy.motor_co_shop_management,
  description: t.copy.inventory_sales_customer_ledgers_and_a_clear_view_of_your_shop,
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          {children}
          <Toaster position="bottom-right" richColors closeButton />
        </AuthProvider>
      </body>
    </html>
  );
}
