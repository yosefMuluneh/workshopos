import {
  publicWorkshopCategoriesResponseSchema,
  publicWorkshopDetailResponseSchema,
  publicWorkshopListResponseSchema,
  type PublicWorkshopCategoriesResponse,
  type PublicWorkshopDetailResponse,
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
    // Public workshop cards include seat counts; keep this inventory fresh.
    cache: 'no-store',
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

export async function getPublicWorkshopDetail(
  organizationSlug: string,
  workshopSlug: string,
): Promise<PublicWorkshopDetailResponse | null> {
  const response = await fetch(
    API_BASE_URL +
      '/api/v1/workshops/' +
      encodeURIComponent(organizationSlug) +
      '/' +
      encodeURIComponent(workshopSlug),
    {
      // Session capacity and booking windows are live inventory, not static page content.
      cache: 'no-store',
      headers: { accept: 'application/json' },
    },
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new Error('The workshop details are temporarily unavailable.');
  }

  const payload: unknown = await response.json();
  const parsed = publicWorkshopDetailResponseSchema.safeParse(payload);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => issue.path.join('.') || '(response)')
      .slice(0, 8)
      .join(', ');
    throw new Error(
      'The workshop details returned an unexpected response. Invalid fields: ' + issues,
    );
  }

  return parsed.data;
}

export async function getPublicWorkshopCategories(): Promise<PublicWorkshopCategoriesResponse> {
  const response = await fetch(API_BASE_URL + '/api/v1/workshop-categories', {
    next: { revalidate: 300 },
    headers: { accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error('Workshop categories are temporarily unavailable.');
  }

  const payload: unknown = await response.json();
  const parsed = publicWorkshopCategoriesResponseSchema.safeParse(payload);

  if (!parsed.success) {
    throw new Error('The category service returned an unexpected response.');
  }

  return parsed.data;
}
