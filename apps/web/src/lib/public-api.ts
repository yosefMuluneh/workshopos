import {
  publicWorkshopListResponseSchema,
  type PublicWorkshopListResponse,
} from '@workshopos/contracts';

const API_BASE_URL = (process.env.API_BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export type WorkshopSearch = {
  q?: string | undefined;
  category?: string | undefined;
  page?: number | undefined;
};

export async function getPublicWorkshops(
  search: WorkshopSearch = {},
): Promise<PublicWorkshopListResponse> {
  const params = new URLSearchParams({
    page: String(search.page ?? 1),
    pageSize: '12',
  });

  if (search.q) params.set('q', search.q);
  if (search.category) params.set('category', search.category);

  const response = await fetch(API_BASE_URL + '/api/v1/workshops?' + params.toString(), {
    next: { revalidate: 60 },
    headers: { accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error('The workshop directory is temporarily unavailable.');
  }

  const payload: unknown = await response.json();
  const parsed = publicWorkshopListResponseSchema.safeParse(payload);

  if (!parsed.success) {
    throw new Error('The workshop directory returned an unexpected response.');
  }

  return parsed.data;
}
