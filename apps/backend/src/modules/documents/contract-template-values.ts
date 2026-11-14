import { SELLER_SETTING_FIELDS } from './seller-details';
import type { FactorySettings } from '../../generated/prisma/client';
import { BadRequestException } from '@nestjs/common';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';

export const TEMPLATE_MAX_BYTES = 5 * 1024 * 1024;
export const DOCX_MEDIA_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export type TemplateValues = Record<string, string | number>;
export type VariableType = 'text' | 'multiline' | 'number';

export const BUILTIN_LABELS: Record<string, string> = {
  contract_number: 'Номер договора',
  contract_date: 'Дата договора',
  total_amount: 'Сумма договора',
  production_days: 'Срок изготовления, рабочих дней',
  prepayment: 'Предоплата',
  balance: 'Остаток к оплате',
  customer_display_name: 'Покупатель',
  customer_full_name: 'ФИО покупателя',
  customer_passport_number: 'Паспорт покупателя',
  customer_passport_issued_by: 'Кем выдан паспорт',
  customer_phone_number: 'Телефон покупателя',
  customer_email: 'Почта покупателя',
  customer_address: 'Адрес доставки',
  seller_legal_name: 'Юридическое наименование продавца',
  seller_director_name: 'ФИО генерального директора продавца',
  seller_inn_kpp: 'ИНН и КПП продавца',
  seller_ogrn: 'ОГРН продавца',
  seller_bik: 'БИК продавца',
  seller_correspondent_account: 'Корреспондентский счёт продавца',
  seller_settlement_account: 'Расчётный счёт продавца',
  seller_bank_name: 'Банк продавца',
  seller_legal_address: 'Юридический адрес продавца',
  seller_phone_numbers: 'Телефоны продавца',
  customer_legal_name: 'Наименование покупателя',
  customer_inn: 'ИНН покупателя',
  customer_kpp: 'КПП покупателя',
  customer_ogrn: 'ОГРН покупателя',
  customer_bik: 'БИК покупателя',
  customer_settlement_account: 'Расчётный счёт покупателя',
  customer_bank_name: 'Банк покупателя',
  customer_director_name: 'Директор покупателя',
  furniture_contract_number: 'Номер договора на мебель',
  delivery_amount: 'Стоимость доставки',
  assembly_amount: 'Стоимость сборки',
  floor: 'Этаж',
  prepayment_percent: 'Процент предоплаты',
  base_contract_number: 'Базовый номер договора',
  installment_period: 'Срок рассрочки, месяцев',
  installment_amount: 'Сумма рассрочки',
  installment_monthly_payment: 'Ежемесячный платёж',
  installment_schedule: 'График рассрочки',
  mattress_series: 'Серия и модель матраса',
  mattress_size: 'Размер матраса',
  mattress_cover: 'Чехол матраса',
  mattress_quantity: 'Количество матрасов',
  mattress_unit_price: 'Цена матраса',
};

export function canonicalVariableValue(type: string, input: string) {
  const value = input.trim().replace(/\r\n?/g, '\n');
  if (
    !value ||
    value.length > 10000 ||
    !['text', 'multiline', 'number'].includes(type)
  ) {
    throw new BadRequestException(
      'Укажите значение переменной длиной до 10 000 символов.',
    );
  }
  if (type === 'text' && /[\r\n]/.test(value))
    throw new BadRequestException(
      'Для нескольких строк выберите тип «Многострочный текст».',
    );
  if (type !== 'number') return value;
  if (!/^-?(0|[1-9]\d{0,19})(\.\d{1,6})?$/.test(value)) {
    throw new BadRequestException(
      'Введите число: до 20 цифр до запятой и до 6 после неё.',
    );
  }
  const normalized = value.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return /^-0$/.test(normalized) ? '0' : normalized;
}

export function formatVariableValue(variable: { type: string; value: string }) {
  if (variable.type !== 'number') return variable.value;
  // Decimal strings preserve values beyond JavaScript's safe integer range.
  const [whole, fraction] = variable.value.split('.');
  const grouped = new Intl.NumberFormat('ru-RU').format(BigInt(whole));
  return fraction ? `${whole === '-0' ? '−0' : grouped},${fraction}` : grouped;
}

export function compileTemplate(content: Buffer) {
  try {
    const zip = new PizZip(content);
    let size = 0;
    for (const entry of Object.values(zip.files)) {
      size +=
        (entry as unknown as { _data?: { uncompressedSize?: number } })._data
          ?.uncompressedSize ?? 0;
      if (size > 25 * 1024 * 1024)
        throw new Error('Expanded template too large.');
    }
    if (!zip.file('word/document.xml') || !zip.file('[Content_Types].xml'))
      throw new Error('Invalid DOCX.');
    const tags = new Set<string>();
    const document = new Docxtemplater(zip, {
      delimiters: { start: '{{', end: '}}' },
      paragraphLoop: true,
      linebreaks: true,
      errorLogging: false,
      modules: [
        {
          name: 'ScalarPlaceholdersOnly',
          postparse(parts) {
            if (
              parts.some((part) => part.type === 'placeholder' && part.module)
            )
              throw new Error('Only scalar placeholders are supported.');
            return parts;
          },
        },
      ],
      parser(tag) {
        const key = tag.trim();
        // Scalar placeholders only: no expressions, loops, raw XML or prototype access.
        if (
          !/^[a-z][a-z0-9_]*$/.test(key) ||
          ['constructor', 'prototype', '__proto__'].includes(key)
        )
          throw new Error('Invalid placeholder.');
        tags.add(key);
        return {
          get: (scope: TemplateValues) =>
            Object.hasOwn(scope, key) ? scope[key] : undefined,
        };
      },
      nullGetter(part) {
        throw new Error(`Missing variable: ${part.value}`);
      },
    });
    return { document, tags };
  } catch {
    throw new BadRequestException(
      'Некорректный шаблон DOCX. Используйте переменные вида {{custom_name}} без выражений.',
    );
  }
}

export function validateTemplate(content: Buffer, allowed: Iterable<string>) {
  const { tags } = compileTemplate(content);
  const known = new Set(allowed);
  const unknown = [...tags].filter((key) => !known.has(key));
  if (unknown.length)
    throw new BadRequestException(
      `Неизвестные переменные: ${unknown.join(', ')}.`,
    );
  return [...tags];
}

export function fillTemplate(
  content: Buffer,
  values: TemplateValues,
  testDocument = false,
) {
  const { document, tags } = compileTemplate(content);
  const missing = [...tags].filter((key) => !Object.hasOwn(values, key));
  if (missing.length)
    throw new BadRequestException(
      `Не заполнены переменные: ${missing.join(', ')}.`,
    );
  document.render(values);
  if (testDocument) {
    const zip = document.getZip();
    const xml = zip.file('word/document.xml')!.asText();
    zip.file(
      'word/document.xml',
      xml.replace(
        /(<w:body[^>]*>)/,
        '$1<w:p><w:r><w:rPr><w:b/><w:color w:val="CC0000"/></w:rPr><w:t>ТЕСТОВЫЙ ДОКУМЕНТ — ВЫМЫШЛЕННЫЕ ДАННЫЕ</w:t></w:r></w:p>',
      ),
    );
  }
  return {
    docx: document
      .getZip()
      .generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
    variablesSnapshot: Object.fromEntries(
      [...tags].map((key) => [key, String(values[key])]),
    ),
  };
}

export const FACTORY_VARIABLE_FIELDS = {
  ...SELLER_SETTING_FIELDS,
  factory_prepayment_percent: 'prepaymentPercent',
  factory_installment_prepayment_percent: 'installmentPrepaymentPercent',
  factory_assembly_percent: 'assemblyPercent',
  factory_lifting_percent: 'liftingPercent',
  factory_installment_max_value: 'installmentMaxValue',
} as const;

export const FACTORY_VARIABLE_LABELS: Record<string, string> = {
  factory_prepayment_percent: 'Процент предоплаты фабрики',
  factory_installment_prepayment_percent: 'Процент предоплаты при рассрочке',
  factory_assembly_percent: 'Процент стоимости сборки',
  factory_lifting_percent: 'Процент стоимости подъёма',
  factory_installment_max_value: 'Максимальная сумма рассрочки',
};

export function factoryTemplateValues(
  settings: Pick<
    FactorySettings,
    (typeof FACTORY_VARIABLE_FIELDS)[keyof typeof FACTORY_VARIABLE_FIELDS]
  >,
): TemplateValues {
  return Object.fromEntries(
    Object.entries(FACTORY_VARIABLE_FIELDS).flatMap(([key, field]) => {
      const value = settings[field];
      if (value == null) return [];
      return [
        [
          key,
          typeof value === 'string'
            ? value
            : formatVariableValue({ type: 'number', value: value.toString() }),
        ],
      ];
    }),
  );
}
