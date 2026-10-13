import { InputNumber } from 'antd';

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
      style={{ width: '100%' }}
      parser={(input) =>
        (input ?? '').replace(/[.\s\u00a0]/g, '').replace(',', '.')
      }
      formatter={(inputValue, info) => {
        const raw = info.userTyping
          ? info.input.replace(/[.\s\u00a0]/g, '')
          : String(inputValue ?? '').replace('.', ',');
        const [integer, fraction] = raw.split(',');
        return (
          integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.') +
          (fraction !== undefined ? `,${fraction}` : '')
        );
      }}
    />
  );
}
