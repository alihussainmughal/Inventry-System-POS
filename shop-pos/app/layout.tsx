import type { Metadata } from 'next';
import { AuthProvider } from '@/components/shared/auth-provider';
import { Toaster } from 'sonner';
import './globals.css';
export const metadata: Metadata = { title: 'Motor & Co. | Shop Management', description: 'Inventory, sales, customer ledgers and a clear view of your shop.' };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body><AuthProvider>{children}<Toaster position="bottom-right" richColors closeButton /></AuthProvider></body></html>; }
