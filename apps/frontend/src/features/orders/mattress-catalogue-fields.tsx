import {
  Alert,
  Button,
  Descriptions,
  Form,
  Input,
  Select,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import type { components } from '../../api/schema';
import { MoneyInput } from '../../components/money-input';

type Catalogue = components['schemas']['MattressCatalogueDto'];
type Contract = components['schemas']['ContractDto'];
type Variant = Catalogue['models'][number]['variants'][number];

export function MattressCatalogueFields({
  name,
  catalogue,
  contracts,
}: {
  name: number;
  catalogue?: Catalogue;
  contracts: Contract[];
}) {
  const form = Form.useFormInstance();
  const mattresses = Form.useWatch('mattresses', form) as
    components['schemas']['MattressInputDto'][] | undefined;
  const line = mattresses?.[name];
  const id = line?.id;
  const variantId = line?.catalogueVariantId;
  const price = line?.unitPrice;
  const saved = contracts.find(
    (contract) => contract.id === id,
  )?.mattressDetails;
  const [replacing, setReplacing] = useState(false);
  const [seriesId, setSeriesId] = useState<string>();
  const [modelId, setModelId] = useState<string>();
  const [width, setWidth] = useState<number>();
  const [length, setLength] = useState<number>();
  const [unavailable, setUnavailable] = useState(false);
  const series = catalogue?.series.find((entry) => entry.id === seriesId);
  const models =
    catalogue?.models.filter(
      (entry) => entry.seriesId === seriesId && entry.variants.length > 0,
    ) ?? [];
  const model = models.find((entry) => entry.id === modelId);
  const variants = model?.variants ?? [];
  const hasWidth = variants.some((variant) => variant.widthMm === width);
  const hasLength = variants.some(
    (variant) => variant.widthMm === width && variant.lengthMm === length,
  );
  const selected = variants.find(
    (variant) =>
      variant.id === variantId &&
      variant.widthMm === width &&
      variant.lengthMm === length,
  );
  const setValues = useCallback(
    (values: Record<string, unknown>) => {
      form.setFields(
        Object.entries(values).map(([key, value]) => ({
          name: ['mattresses', name, key],
          value,
          errors: [],
        })),
      );
    },
    [form, name],
  );
  const clearSelection = useCallback(() => {
    setValues({
      catalogueVariantId: undefined,
      series: undefined,
      widthMm: undefined,
      lengthMm: undefined,
      cover: undefined,
      unitPrice: undefined,
    });
  }, [setValues]);
  useEffect(() => {
    if (!catalogue || (saved && !replacing)) return;
    const missingSeries = Boolean(seriesId && !series);
    const missingModel = Boolean(modelId && !model);
    const missingWidth = width !== undefined && !hasWidth;
    const missingLength = length !== undefined && !hasLength;
    if (!(
      missingSeries ||
      missingModel ||
      missingWidth ||
      missingLength ||
      (variantId && !selected)
    ))
      return;
    if (missingSeries) setSeriesId(undefined);
    if (missingSeries || missingModel) setModelId(undefined);
    if (missingSeries || missingModel || missingWidth) setWidth(undefined);
    if (missingSeries || missingModel || missingWidth || missingLength)
      setLength(undefined);
    clearSelection();
    setUnavailable(true);
  }, [
    catalogue,
    saved,
    replacing,
    seriesId,
    series,
    modelId,
    model,
    width,
    hasWidth,
    length,
    hasLength,
    variantId,
    selected,
    clearSelection,
  ]);

  function resetPicker() {
    setSeriesId(undefined);
    setModelId(undefined);
    setWidth(undefined);
    setLength(undefined);
  }
  function retainSaved() {
    if (!saved) return;
    setValues({
      catalogueVariantId: saved.catalogueVariantId ?? undefined,
      series: saved.series,
      widthMm: saved.widthMm,
      lengthMm: saved.lengthMm,
      cover: saved.cover,
      unitPrice: saved.unitPrice,
    });
    setReplacing(false);
    setUnavailable(false);
    resetPicker();
  }
  function choose(variant: Variant) {
    if (saved?.catalogueVariantId?.toLowerCase() === variant.id.toLowerCase()) {
      retainSaved();
      return;
    }
    setUnavailable(false);
    setValues({
      catalogueVariantId: variant.id,
      series: catalogue?.series.find((s) => s.id === seriesId)?.name,
      widthMm: variant.widthMm,
      lengthMm: variant.lengthMm,
      cover: catalogue?.covers.find((cover) => cover.id === variant.coverId)
        ?.name,
      unitPrice: variant.unitPrice,
    });
  }
  const options = (values: number[]) =>
    [...new Set(values)]
      .sort((a, b) => a - b)
      .map((value) => ({ value, label: String(value) }));
  return (
    <>
      {['series', 'cover', 'widthMm', 'lengthMm'].map((key) => (
        <Form.Item key={key} name={[name, key]} hidden>
          <Input />
        </Form.Item>
      ))}
      <Form.Item
        name={[name, 'catalogueVariantId']}
        hidden
        rules={
          saved && !replacing
            ? []
            : [
                {
                  required: true,
                  message: 'Выберите матрас, размер и чехол из каталога.',
                },
                {
                  validator: (_, value: string | undefined) =>
                    !value || selected?.id === value
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error(
                            'Выберите доступный вариант матраса из каталога.',
                          ),
                        ),
                },
              ]
        }
      >
        <Input />
      </Form.Item>
      {saved && !replacing ? (
        <>
          <Descriptions size="small" column={1}>
            <Descriptions.Item label="Серия">{saved.series}</Descriptions.Item>
            <Descriptions.Item label="Модель">
              {saved.modelName ?? 'Не указана в историческом договоре'}
            </Descriptions.Item>
            <Descriptions.Item label="Размер">
              {saved.widthMm} × {saved.lengthMm} мм
            </Descriptions.Item>
            <Descriptions.Item label="Чехол">{saved.cover}</Descriptions.Item>
            {saved.modelDescription && (
              <Descriptions.Item label="Описание">
                {saved.modelDescription}
              </Descriptions.Item>
            )}
          </Descriptions>
          <Typography.Paragraph type="secondary">
            Сохранены характеристики и цена из договора.
          </Typography.Paragraph>
          <Button
            onClick={() => {
              setReplacing(true);
              setUnavailable(false);
              resetPicker();
              clearSelection();
            }}
          >
            Выбрать другой матрас
          </Button>
        </>
      ) : (
        <>
          {saved && (
            <Typography.Paragraph>
              <Button onClick={retainSaved}>Оставить сохранённый матрас</Button>
            </Typography.Paragraph>
          )}
          <div className="order-form-grid">
            <Form.Item label="Серия" required>
              <Select
                aria-label="Серия"
                aria-required="true"
                placeholder="Выберите серию"
                value={series?.id}
                showSearch
                optionFilterProp="label"
                disabled={!catalogue}
                options={catalogue?.series.map((s) => ({
                  value: s.id,
                  label: s.name,
                }))}
                onChange={(value) => {
                  setSeriesId(value);
                  setModelId(undefined);
                  setWidth(undefined);
                  setLength(undefined);
                  clearSelection();
                }}
              />
            </Form.Item>
            <Form.Item label="Модель" required>
              <Select
                aria-label="Модель"
                aria-required="true"
                placeholder="Выберите модель"
                value={model?.id}
                disabled={!series}
                showSearch
                optionFilterProp="label"
                options={models.map((m) => ({ value: m.id, label: m.name }))}
                onChange={(value) => {
                  setModelId(value);
                  setWidth(undefined);
                  setLength(undefined);
                  clearSelection();
                }}
              />
            </Form.Item>
            <Form.Item label="Ширина (мм)" required>
              <Select
                aria-label="Ширина (мм)"
                aria-required="true"
                placeholder="Выберите ширину"
                value={hasWidth ? width : undefined}
                disabled={!model}
                options={options(variants.map((v) => v.widthMm))}
                onChange={(value) => {
                  setWidth(value);
                  setLength(undefined);
                  clearSelection();
                }}
              />
            </Form.Item>
            <Form.Item label="Длина (мм)" required>
              <Select
                aria-label="Длина (мм)"
                aria-required="true"
                placeholder="Выберите длину"
                value={hasLength ? length : undefined}
                disabled={!hasWidth}
                options={options(
                  variants
                    .filter((v) => v.widthMm === width)
                    .map((v) => v.lengthMm),
                )}
                onChange={(value) => {
                  setLength(value);
                  clearSelection();
                }}
              />
            </Form.Item>
            <Form.Item label="Чехол" required>
              <Select
                aria-label="Чехол"
                aria-required="true"
                placeholder="Выберите чехол"
                value={selected?.id}
                disabled={!hasLength}
                options={variants
                  .filter((v) => v.widthMm === width && v.lengthMm === length)
                  .map((v) => ({
                    value: v.id,
                    label: catalogue?.covers.find((c) => c.id === v.coverId)
                      ?.name,
                  }))}
                onChange={(value) =>
                  choose(variants.find((v) => v.id === value)!)
                }
              />
            </Form.Item>
          </div>
          {model && (
            <Typography.Paragraph>{model.description}</Typography.Paragraph>
          )}
          {selected && selected.unitPrice !== price && (
            <Alert
              type="warning"
              message="Цена в каталоге изменилась. Подтвердите актуальную цену."
              action={
                <Button onClick={() => choose(selected)}>
                  Применить актуальную цену
                </Button>
              }
            />
          )}
          {unavailable && (
            <Alert
              type="warning"
              message="Выбранный вариант больше недоступен. Выберите другой матрас."
            />
          )}
          <Form.Item noStyle shouldUpdate>
            {() =>
              form.getFieldError(['mattresses', name, 'catalogueVariantId'])
                .length > 0 ? (
                <Alert
                  type="error"
                  message="Выберите матрас, размер и чехол из каталога."
                />
              ) : null
            }
          </Form.Item>
        </>
      )}
      <Form.Item
        name={[name, 'unitPrice']}
        label="Цена за единицу"
        rules={[
          {
            required: true,
            message: 'Выберите вариант матраса для определения цены.',
          },
        ]}
      >
        <MoneyInput readOnly />
      </Form.Item>
    </>
  );
}
