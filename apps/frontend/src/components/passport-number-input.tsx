import { Input, type InputProps } from 'antd';

export function formatPassportNumber(value: string | null | undefined) {
  const digits = value?.replace(/\D/g, '').slice(0, 10) ?? '';
  return digits.length > 4
    ? `${digits.slice(0, 4)} ${digits.slice(4)}`
    : digits;
}

type PassportNumberInputProps = Omit<
  InputProps,
  'value' | 'defaultValue' | 'onChange'
> & {
  value?: string | null;
  onChange?: (value: string) => void;
};

export function PassportNumberInput({
  value,
  onChange,
  ...props
}: PassportNumberInputProps) {
  return (
    <Input
      {...props}
      value={formatPassportNumber(value)}
      onChange={(event) => onChange?.(formatPassportNumber(event.target.value))}
      inputMode="numeric"
      placeholder="0000 000000"
    />
  );
}
