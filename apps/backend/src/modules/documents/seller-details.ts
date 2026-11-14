import type { FactorySettings } from '../../generated/prisma/client';
import type { SellerSnapshot } from './furniture-contract.renderer';

export const SELLER_SETTING_FIELDS = {
  seller_legal_name: 'sellerLegalName',
  seller_director_name: 'sellerDirectorName',
  seller_inn_kpp: 'sellerInnKpp',
  seller_ogrn: 'sellerOgrn',
  seller_bik: 'sellerBik',
  seller_correspondent_account: 'sellerCorrespondentAccount',
  seller_settlement_account: 'sellerSettlementAccount',
  seller_bank_name: 'sellerBankName',
  seller_legal_address: 'sellerLegalAddress',
  seller_phone_numbers: 'sellerPhoneNumbers',
} as const;

export const SELLER_SNAPSHOT_FIELDS = {
  seller_legal_name: 'legalName',
  seller_director_name: 'directorName',
  seller_inn_kpp: 'innKpp',
  seller_ogrn: 'ogrn',
  seller_bik: 'bik',
  seller_correspondent_account: 'correspondentAccount',
  seller_settlement_account: 'settlementAccount',
  seller_bank_name: 'bankName',
  seller_legal_address: 'legalAddress',
  seller_phone_numbers: 'phoneNumbers',
} as const;

export const DEFAULT_SELLER: SellerSnapshot = {
  legalName: 'ООО «НАИМЕНОВАНИЕ ПРОДАВЦА»',
  directorName: 'ФИО РУКОВОДИТЕЛЯ',
  innKpp: 'ИНН ________ / КПП ________',
  ogrn: '________',
  bik: '________',
  correspondentAccount: '________',
  settlementAccount: '________',
  bankName: 'НАИМЕНОВАНИЕ БАНКА',
  legalAddress: 'ЮРИДИЧЕСКИЙ АДРЕС ПРОДАВЦА',
  phoneNumbers: 'ТЕЛЕФОНЫ ПРОДАВЦА',
};

type SellerSettings = Pick<
  FactorySettings,
  (typeof SELLER_SETTING_FIELDS)[keyof typeof SELLER_SETTING_FIELDS]
>;

export function configuredSeller(
  settings: SellerSettings,
  fallback: SellerSnapshot = DEFAULT_SELLER,
): SellerSnapshot {
  return Object.fromEntries(
    Object.entries(SELLER_SETTING_FIELDS).map(([key, field]) => {
      const snapshotField =
        SELLER_SNAPSHOT_FIELDS[key as keyof typeof SELLER_SNAPSHOT_FIELDS];
      return [
        snapshotField,
        settings[field]?.trim() || fallback[snapshotField],
      ];
    }),
  ) as SellerSnapshot;
}
