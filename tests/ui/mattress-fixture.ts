import type { components } from '../../apps/frontend/src/api/schema';
import type { Route } from '@playwright/test';
type Catalogue = components['schemas']['MattressCatalogueDto'];
const timestamp = '2026-11-10T09:00:00.000Z';
const common = {
  sortOrder: 0,
  isActive: true,
  version: 0,
  createdAt: timestamp,
  updatedAt: timestamp,
};
export const mattressFixture: Catalogue = {
  series: [
    { ...common, id: '60000000-0000-4000-8001-000000000001', name: 'Optimal' },
  ],
  covers: [
    { ...common, id: '60000000-0000-4000-8002-000000000001', name: 'Жаккард' },
    {
      ...common,
      id: '60000000-0000-4000-8002-000000000002',
      name: 'Трикотаж',
      sortOrder: 1,
    },
  ],
  models: [
    {
      ...common,
      id: '60000000-0000-4000-8003-000000000001',
      seriesId: '60000000-0000-4000-8001-000000000001',
      name: 'Clipper',
      description: 'Блок независимых пружин, чехол съёмный на молнии.',
      variants: [1900, 1950, 2000].flatMap((lengthMm, i) => [
        {
          ...common,
          id: `60000000-0000-4000-8004-${String(i * 2 + 1).padStart(12, '0')}`,
          coverId: '60000000-0000-4000-8002-000000000001',
          widthMm: 800,
          lengthMm,
          unitPrice: '15850.00',
        },
        {
          ...common,
          id: `60000000-0000-4000-8004-${String(i * 2 + 2).padStart(12, '0')}`,
          coverId: '60000000-0000-4000-8002-000000000002',
          widthMm: 800,
          lengthMm,
          unitPrice: '18430.00',
        },
      ]),
    },
  ],
};
type FixtureApi = {
  catalogue: Catalogue;
  role: string;
  allowMutations: boolean;
  unexpected: string[];
  mutations: {
    method: string;
    path: string;
    body: Record<string, unknown> | null;
  }[];
};
export async function handleMattressRoute(route: Route, api: FixtureApi) {
  const req = route.request();
  const { pathname: path, searchParams } = new URL(req.url());
  const method = req.method();
  if (method === 'GET' && path === '/api/v1/mattresses') {
    if ([...searchParams.keys()].some((key) => key !== 'includeArchived'))
      api.unexpected.push('Unexpected mattress query parameter');
    const archived = searchParams.get('includeArchived') === 'true';
    if (archived && api.role !== 'admin')
      return route.fulfill({
        status: 403,
        json: { message: 'Архив доступен только администратору.' },
      });
    const result = structuredClone(api.catalogue);
    if (!archived) {
      result.series = result.series.filter((e) => e.isActive);
      result.covers = result.covers.filter((e) => e.isActive);
      result.models = result.models
        .filter(
          (m) => m.isActive && result.series.some((s) => s.id === m.seriesId),
        )
        .map((m) => ({
          ...m,
          variants: m.variants.filter(
            (v) => v.isActive && result.covers.some((c) => c.id === v.coverId),
          ),
        }));
    }
    return route.fulfill({ json: result });
  }
  const match = path.match(
    /^\/api\/v1\/mattresses\/(series|covers|models)(?:\/([^/]+))?$/,
  );
  if (!match || !['POST', 'PATCH'].includes(method) || !api.allowMutations) {
    api.unexpected.push(`${method} ${path}`);
    return route.fulfill({
      status: 500,
      json: { message: 'Неожиданный запрос.' },
    });
  }
  if (api.role !== 'admin')
    return route.fulfill({
      status: 403,
      json: { message: 'Доступ запрещён.' },
    });
  const kind = match[1] as 'series' | 'covers' | 'models';
  const body = req.postDataJSON();
  const existing = api.catalogue[kind].find((entry) => entry.id === match[2]);
  if (method === 'PATCH' && (!existing || body.version !== existing.version))
    return route.fulfill({
      status: 409,
      json: { message: 'Каталог уже изменён. Загрузите актуальные данные.' },
    });
  const allowed = [
    'name',
    'sortOrder',
    'isActive',
    ...(kind === 'models' ? ['seriesId', 'description', 'variants'] : []),
    ...(existing ? ['version'] : []),
  ];
  for (const key of Object.keys(body))
    if (!allowed.includes(key))
      api.unexpected.push(`Unexpected mattress field ${key}`);
  api.mutations.push({ method, path, body });
  const entry = {
    ...common,
    ...existing,
    ...body,
    id:
      existing?.id ??
      `60000000-0000-4000-8009-${String(api.mutations.length).padStart(12, '0')}`,
    version: existing ? existing.version + 1 : 0,
  };
  if (kind === 'models')
    entry.variants = body.variants.map(
      (v: Record<string, unknown>, i: number) => ({
        ...common,
        ...v,
        id: `60000000-0000-4000-8010-${String(i + 1).padStart(12, '0')}`,
        unitPrice: Number(v.unitPrice).toFixed(2),
      }),
    );
  if (existing) Object.assign(existing, entry);
  else api.catalogue[kind].push(entry);
  return route.fulfill({ status: existing ? 200 : 201, json: api.catalogue });
}
