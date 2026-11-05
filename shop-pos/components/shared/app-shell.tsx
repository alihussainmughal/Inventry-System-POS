'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  FileText,
  Users,
  Wallet,
  ChartNoAxesCombined,
  History,
  Settings,
  Wrench,
  ArrowUpRight,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from './auth-provider';
import { CommandPalette } from './command-palette';
import { GlobalEditorHost } from '@/components/editors/GlobalEditorHost';
import { localMode } from '@/lib/local/protocol';
import { localLogout } from '@/lib/local/client';
import { getClient, emulatorMode } from '@/lib/firebase/client';
import { displayDate } from '@/lib/dates';
import { useShop } from '@/lib/hooks/use-records';
import { t } from '@/lib/i18n';
import { NEW_SALE_EVENT } from '@/lib/pos-events';
import { Skeleton } from '@/components/ui';
const navigation = [
  ['/', t.home, LayoutDashboard],
  ['/pos', t.pos, ShoppingBag],
  ['/inventory', t.inventory, Package],
  ['/invoices', t.invoices, FileText],
  ['/customers', t.customers, Users],
  ['/expenses', t.expenses, Wallet],
  ['/reports', t.reports, ChartNoAxesCombined],
  ['/activity', t.activity, History],
  ['/settings', t.settings, Settings],
] as const;
export function AppShell({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const shop = useShop();
  const router = useRouter();
  const path = usePathname();
  const [mobile, setMobile] = useState(false);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    if (!auth.loading && !auth.admin) router.replace('/login');
  }, [auth.loading, auth.admin, router]);
  useEffect(() => {
    const update = () => setOnline(localMode || navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  if (auth.loading || !auth.admin)
    return (
      <div className="auth-loading">
        <div className="brand-mark">
          <Wrench />
        </div>
        <p>{t.loading}</p>
        <Skeleton />
      </div>
    );
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? 'is-open' : ''}`}>
        <Link href="/" className="brand">
          <div className="brand-mark">
            <Wrench size={21} />
          </div>
          <div>
            <strong>{shop.shopName}</strong>
            <small>{t.tagline}</small>
          </div>
        </Link>
        <button
          className="mobile-close icon-btn"
          onClick={() => setMobile(false)}
          aria-label={t.copy.close_navigation}
        >
          <X />
        </button>
        <div className="shop-switch">
          <div className="shop-initial">{t.copy.m}</div>
          <div>
            <strong>{shop.shopName}</strong>
            <small>{shop.address}</small>
          </div>
          <span className="live-dot" />
        </div>
        <span className="nav-label">{t.copy.workspace}</span>
        <nav>
          {navigation.map(([url, label, Icon], index) => (
            <Link
              className={`${path === url || (url !== '/' && path.startsWith(`${url}/`)) ? 'active' : ''} ${index === 7 ? 'nav-divider' : ''}`}
              href={url}
              key={url}
              onClick={() => setMobile(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
              {url === '/pos' && <kbd>{t.copy.f2}</kbd>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-note">
            <span className="live-dot" />
            <span>
              {localMode
                ? 'Saved on this PC'
                : emulatorMode
                  ? 'Local emulator workspace'
                  : 'Your shop, in sync'}
            </span>
          </div>
          <div className="admin-profile">
            <div className="avatar">{t.copy.a}</div>
            <div>
              <strong>{t.copy.shop_owner}</strong>
              <small>{t.copy.administrator}</small>
            </div>
            <button
              className="icon-btn"
              aria-label={t.copy.sign_out}
              onClick={() => (localMode ? localLogout() : signOut(getClient().auth))}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      {mobile && <div className="mobile-shade" onClick={() => setMobile(false)} />}
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu icon-btn"
              onClick={() => setMobile(true)}
              aria-label={t.copy.open_navigation}
            >
              <Menu />
            </button>
            <span className="breadcrumb">
              {t.copy.workspace_2}
              <span>{t.copy.symbol_5}</span>{' '}
              <strong>
                {navigation.find(
                  ([url]) => path === url || (url !== '/' && path.startsWith(`${url}/`)),
                )?.[1] || 'Customer details'}
              </strong>
            </span>
          </div>
          <div className="topbar-right">
            <CommandPalette />
            <span className="topbar-date">{displayDate(new Date(), 'EEE, dd MMM yyyy')}</span>
            <Link
              href="/pos"
              className="topbar-sale"
              onClick={(event) => {
                if (path === '/pos') {
                  event.preventDefault();
                  window.dispatchEvent(new Event(NEW_SALE_EVENT));
                }
              }}
            >
              {t.copy.new_sale_2}
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </header>
        {!online && (
          <div className="offline-banner">
            {t.offline}
            {t.copy.reconnect_to_save_transactions}
          </div>
        )}
        <main className={`page-content ${path === '/pos' ? 'pos-page-content' : ''}`}>
          {children}
        </main>
        <footer className="app-footer">
          <span>
            {t.copy.motor_co}
            <span>{t.copy.symbol_6}</span>
            {t.copy.your_business_in_view}
          </span>
          <span>
            <i className="live-dot" /> {localMode ? 'Local PC' : online ? 'Connected' : 'Offline'}
            {t.copy.pkr_asia_karachi}
          </span>
        </footer>
      </div>
      <GlobalEditorHost />
    </div>
  );
}
