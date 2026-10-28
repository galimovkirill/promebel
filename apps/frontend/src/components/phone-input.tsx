import { Input, type InputProps } from 'antd';

function nationalDigits(value: string) {
  const digits = value.replace(/\D/g, '');
  return (/^[78]/.test(digits) ? digits.slice(1) : digits).slice(0, 10);
}

export function formatPhoneNumber(value: string | null | undefined) {
  if (!value) return '';
  const digits = nationalDigits(value);
  if (!digits) return '';
  const area = digits.slice(0, 3);
  const first = digits.slice(3, 6);
  const second = digits.slice(6, 8);
  const third = digits.slice(8, 10);
  return [
    `+7 (${area}`,
    area.length === 3 ? ')' : '',
    first ? ` ${first}` : '',
    second ? `-${second}` : '',
    third ? `-${third}` : '',
  ].join('');
}

type PhoneInputProps = Omit<
  InputProps,
  'value' | 'defaultValue' | 'onChange'
> & {
  value?: string | null;
  onChange?: (value: string) => void;
};

export function PhoneInput({ value, onChange, ...props }: PhoneInputProps) {
  return (
    <Input
      {...props}
      value={formatPhoneNumber(value)}
      onChange={(event) => onChange?.(formatPhoneNumber(event.target.value))}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      maxLength={18}
      placeholder="+7 (___) ___-__-__"
    />
  );
}
