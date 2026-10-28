import type { Customer } from '../../api/types';
import { formatPhoneNumber } from '../../components/phone-input';

export const customerName = (customer: Customer) =>
  customer.type === 'legalEntity'
    ? (customer.legalName ?? '')
    : [customer.lastName, customer.firstName, customer.middleName]
        .filter(Boolean)
        .join(' ');

export const customerSelectLabel = (customer: Customer) =>
  customer.type === 'legalEntity'
    ? `${customer.legalName} · ИНН ${customer.inn}`
    : `${customerName(customer)} · ${formatPhoneNumber(customer.phoneNumber)}`;
