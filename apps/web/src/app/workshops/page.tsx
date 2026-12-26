import { redirect } from 'next/navigation';

type WorkshopsPageProps = {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
};

export default async function WorkshopsPage({ searchParams }: WorkshopsPageProps) {
  const values = await searchParams;
  const params = new URLSearchParams();
  if (values.q) params.set('q', values.q);
  if (values.category) params.set('category', values.category);
  if (values.page && values.page !== '1') params.set('page', values.page);
  const query = params.toString();
  redirect(query ? '/?' + query + '#discover' : '/#discover');
}
