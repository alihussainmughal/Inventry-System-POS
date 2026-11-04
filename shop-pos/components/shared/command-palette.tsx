'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import { Modal } from '@/components/ui';
import { t } from '@/lib/i18n';
export function CommandPalette() {
 const [open,setOpen] = useState(false); const router = useRouter();
 useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); setOpen(v => !v); } }; window.addEventListener('keydown',key); return () => window.removeEventListener('keydown',key); },[]);
 return <><button className="global-search" onClick={() => setOpen(true)}><Search size={17}/><span>{t.search}</span><kbd>⌘ K</kbd></button><Modal open={open} onOpenChange={setOpen} title="Quick search"><Command><Command.Input placeholder="Search pages and records…" aria-label="Search pages and records"/><Command.List><Command.Empty>No results found.</Command.Empty>{[['Overview','/'],['New sale','/pos'],['Inventory','/inventory'],['Customers','/customers']].map(([label,url]) => <Command.Item key={url} onSelect={() => {router.push(url);setOpen(false);}}>{label}</Command.Item>)}</Command.List></Command></Modal></>;
}
