import { InputNumber } from 'antd';
import type { ClipboardEvent, FormEvent, KeyboardEvent } from 'react';

const sanitizeMoneyInput = (input: string) => {
  const digitsAndSeparators = input.replace(/[^\d,]/g, '');
  const [integer, ...fractionParts] = digitsAndSeparators.split(',');

  return (
    integer +
    (digitsAndSeparators.includes(',') ? `,${fractionParts.join('')}` : '')
  );
};

const isAllowedMoneyCharacter = (character: string) => /[\d,.]/.test(character);

const blockInvalidMoneyKey = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.length === 1 && !isAllowedMoneyCharacter(event.key))
    event.preventDefault();
};

const blockInvalidMoneyInput = (event: FormEvent<HTMLInputElement>) => {
  const insertedText = (event.nativeEvent as InputEvent).data;
  if (
    insertedText &&
    [...insertedText].some((character) => !isAllowedMoneyCharacter(character))
  )
    event.preventDefault();
};

const pasteSanitizedMoney = (event: ClipboardEvent<HTMLInputElement>) => {
  const pastedText = event.clipboardData.getData('text');
  const sanitizedText = sanitizeMoneyInput(pastedText);
  if (pastedText === sanitizedText) return;

  event.preventDefault();
  const input = event.currentTarget;
  input.setRangeText(
    sanitizedText,
    input.selectionStart ?? input.value.length,
    input.selectionEnd ?? input.value.length,
    'end',
  );
  input.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      data: sanitizedText,
      inputType: 'insertFromPaste',
    }),
  );
};

export function MoneyInput({
  id,
  value,
  onChange,
  onInput,
  readOnly = false,
}: {
  id?: string;
  value?: string | null;
  onChange?: (value: string | null) => void;
  onInput?: () => void;
  readOnly?: boolean;
}) {
  return (
    <InputNumber<string>
      id={id}
      value={value}
      onChange={onChange}
      onInput={onInput}
      readOnly={readOnly}
      stringMode
      decimalSeparator=","
      suffix="₽"
      controls={false}
      placeholder="0,00"
      autoComplete="off"
      inputMode="decimal"
      onBeforeInput={blockInvalidMoneyInput}
      onKeyDown={blockInvalidMoneyKey}
      onPaste={pasteSanitizedMoney}
      style={{ width: '100%' }}
      parser={(input) => sanitizeMoneyInput(input ?? '').replace(',', '.')}
      formatter={(inputValue, info) => {
        const raw = sanitizeMoneyInput(
          info.userTyping
            ? info.input
            : String(inputValue ?? '').replace('.', ','),
        );
        const [integer, fraction] = raw.split(',');
        return (
          integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.') +
          (fraction !== undefined ? `,${fraction}` : '')
        );
      }}
    />
  );
}
