import { cloneElement, isValidElement } from 'react';
import type { ReactNode } from 'react';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export function russianPaginationItemRender(
  _page: number,
  type: string,
  element: ReactNode,
) {
  const labels: Record<string, string> = {
    prev: 'Предыдущая страница',
    next: 'Следующая страница',
    'jump-prev': 'Предыдущие страницы',
    'jump-next': 'Следующие страницы',
  };
  return labels[type] && isValidElement<{ 'aria-label'?: string }>(element)
    ? cloneElement(element, { 'aria-label': labels[type] })
    : element;
}
