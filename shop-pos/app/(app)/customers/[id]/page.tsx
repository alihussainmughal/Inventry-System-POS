import { CustomerDetail } from '@/components/customers/customer-detail';
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerDetail key={id} id={id} />;
}
