import { Prisma } from '../../generated/prisma/client';
import type {
  AnalyticsFilterOptionsDto,
  CompanyStatisticsScopeDto,
} from './company-statistics.dto';

export type OptionsRow = {
  options: AnalyticsFilterOptionsDto;
};

// One statement gives options and independent aggregates a single read snapshot.
export function companyOrderWhere(scope: CompanyStatisticsScopeDto) {
  const filters: Prisma.Sql[] = [];
  const assigned = scope.showroomIds.filter((id) => id !== 'unassigned');
  if (scope.showroomIds.length) {
    const parts: Prisma.Sql[] = [];
    if (assigned.length)
      parts.push(
        Prisma.sql`o.showroom_id IN (${Prisma.join(assigned.map((id) => Prisma.sql`${id}::uuid`))})`,
      );
    if (scope.showroomIds.includes('unassigned'))
      parts.push(Prisma.sql`o.showroom_id IS NULL`);
    filters.push(Prisma.sql`(${Prisma.join(parts, ' OR ')})`);
  }
  if (scope.creatorIds.length)
    filters.push(
      Prisma.sql`o.created_by_id IN (${Prisma.join(scope.creatorIds.map((id) => BigInt(id)))})`,
    );
  return filters.length
    ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}`
    : Prisma.empty;
}

export function companyOptionsQuery() {
  return Prisma.sql`
    SELECT jsonb_build_object(
      'showrooms', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'code', code, 'name', name, 'isActive', is_active) ORDER BY is_active DESC, name, id) FROM showrooms), '[]'::jsonb),
      'creators', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'name', concat_ws(' ', last_name, first_name, middle_name), 'role', role) ORDER BY last_name, first_name, id) FROM users), '[]'::jsonb)
    ) AS options
  `;
}
