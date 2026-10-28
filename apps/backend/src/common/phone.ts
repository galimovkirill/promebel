export function normalizePhone(value: string | null | undefined) {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || !/^\+?[\d()\s-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+7${digits}`;
  if (digits.length === 11 && /^[78]/.test(digits))
    return `+7${digits.slice(1)}`;
  return null;
}

export function normalizePhoneSearch(value: string) {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('8')) return `+7${digits.slice(1)}`;
  if (digits.startsWith('7')) return `+${digits}`;
  return digits;
}

export const transformPhone = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return normalizePhone(trimmed) ?? trimmed;
};
