import {
  useCreate,
  useUpdate,
  useDelete,
  useGetIdentity,
  useTable,
} from '@refinedev/core';
import type { HttpError } from '@refinedev/core';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Checkbox,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  Select,
  Tabs,
  Typography,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { api, downloadApiFile } from '../../api/client';
import type {
  AssemblySettings,
  FactorySettings,
  LiftingSettings,
  CreateOrder,
  UpdateOrder,
  Order,
  Contract,
  ContractDocument,
  Customer,
  ShowroomList,
  User,
} from '../../api/types';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { currentOrderDate } from './order-date';
import { ELEVATOR_LABELS } from '../../api/types';
import { CustomerSelect } from './customer-select';
import { MoneyInput } from '../../components/money-input';
import { canCreateOrder, canDeleteOrder } from '../../auth/permissions';
import { queryKeys } from '../../api/query-keys';
import {
  calculateAdditionalPayment,
  calculateMonthlyPayment,
  calculatePercentCost,
  moneyRules,
  moneyToKopecks,
  rubleFormatter,
} from './money';
import { PaymentHistoryModal } from './payment-history-modal';
import { OrdersTable } from './orders-table';
import { OrdersFilters } from './orders-filters';

type OrderForm = Omit<CreateOrder, 'orderDate'> & {
  orderDate: Dayjs;
  installmentSum?: string | null;
  installmentMonthlyPayment?: string | null;
};
export function OrdersPage() {
  const {
    tableQuery,
    result,
    currentPage,
    pageSize,
    setCurrentPage,
    setPageSize,
    filters,
    setFilters,
  } = useTable<Order>({
    resource: 'orders',
    pagination: { pageSize: 25 },
    syncWithLocation: true,
    queryOptions: { staleTime: 5_000 },
  });
  const { mutate: create, mutation } = useCreate<
    Order,
    HttpError,
    CreateOrder
  >();
  const { message } = App.useApp();
  const { data: user } = useGetIdentity<User>();
  const canCreate = canCreateOrder(user?.role);
  const { mutate: update, mutation: updateMutation } = useUpdate<
    Order,
    HttpError,
    UpdateOrder
  >();
  const { mutate: remove, mutation: deleteMutation } = useDelete<
    Order,
    HttpError
  >();
  const [editing, setEditing] = useState<Order>();
  const [deleteTarget, setDeleteTarget] = useState<Order>();
  const [deleteError, setDeleteError] = useState<string>();
  const [paymentOrder, setPaymentOrder] = useState<Order>();
  const [generatingContractId, setGeneratingContractId] = useState<string>();
  const pending = mutation.isPending || updateMutation.isPending;
  const [open, setOpen] = useState(false);
  const [activeFormTab, setActiveFormTab] = useState('customer');
  const [error, setError] = useState<string>();
  const [selectedCustomer, setSelectedCustomer] = useState<Customer>();
  const [legalPrepaymentPercent, setLegalPrepaymentPercent] = useState<
    50 | 100
  >(50);
  const [form] = Form.useForm<OrderForm>();
  const manualAssemblyCost = useRef(false);
  const manualLiftingCost = useRef(false);
  const manualPrepayment = useRef(false);
  const markAssemblyCostManual = () => {
    manualAssemblyCost.current = true;
  };
  const markLiftingCostManual = () => {
    manualLiftingCost.current = true;
  };
  const productCost = Form.useWatch('productCost', form);
  const hasFurniture = Form.useWatch('hasFurniture', form) ?? true;
  const prepayment = Form.useWatch('prepayment', form);
  const hasInstallment = Form.useWatch('hasInstallment', form) ?? false;
  const isLegalEntity = selectedCustomer?.type === 'legalEntity';
  const installmentPeriod = Form.useWatch('installmentPeriod', form);
  const orderDate = Form.useWatch('orderDate', form);
  const installmentScheduleLocked = Boolean(
    editing?.contracts.find((contract) => contract.kind === 'furniture')
      ?.installmentPlan?.isLocked,
  );
  const prepaymentSettings = useQuery({
    queryKey: queryKeys.factorySettings.all,
    queryFn: () => api<FactorySettings>('/factory-settings'),
    enabled: open,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const showrooms = useQuery({
    queryKey: queryKeys.showrooms.all,
    queryFn: () => api<ShowroomList>('/showrooms?page=1&pageSize=100'),
    enabled: open,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const prepaymentPercent = hasInstallment
    ? prepaymentSettings.data?.installmentPrepaymentPercent
    : prepaymentSettings.data?.prepaymentPercent;
  const installmentMaximum = prepaymentSettings.data?.installmentMaxValue;
  const installmentMaximumKopecks = moneyToKopecks(installmentMaximum);
  const formattedInstallmentMaximum =
    installmentMaximumKopecks != null && installmentMaximumKopecks > 0
      ? rubleFormatter.format(Number(installmentMaximum))
      : null;
  useEffect(() => {
    if (
      !open ||
      !hasFurniture ||
      editing ||
      manualPrepayment.current ||
      prepaymentPercent == null ||
      isLegalEntity
    )
      return;
    form.setFields([
      {
        name: 'prepayment',
        value: calculatePercentCost(productCost, prepaymentPercent),
        errors: [],
      },
    ]);
  }, [
    open,
    editing,
    hasFurniture,
    productCost,
    prepaymentPercent,
    isLegalEntity,
    form,
  ]);
  useEffect(() => {
    if (!open || !isLegalEntity) return;
    if (activeFormTab === 'mattresses') setActiveFormTab('order');
    form.setFieldsValue({
      hasInstallment: false,
      installmentPeriod: null,
      mattresses: [],
      prepayment:
        calculatePercentCost(productCost, String(legalPrepaymentPercent)) ??
        undefined,
    });
  }, [
    open,
    isLegalEntity,
    productCost,
    legalPrepaymentPercent,
    activeFormTab,
    form,
  ]);
  useEffect(() => {
    if (!open || !hasFurniture || (!editing && !manualPrepayment.current))
      return;
    void form.validateFields(['prepayment']).catch(() => undefined);
  }, [
    open,
    editing,
    productCost,
    prepaymentPercent,
    hasInstallment,
    hasFurniture,
    form,
  ]);
  const additionalPayment = calculateAdditionalPayment(productCost, prepayment);
  const installmentSum = hasInstallment ? additionalPayment : null;
  const installmentMonthlyPayment = calculateMonthlyPayment(
    installmentSum,
    installmentPeriod,
  );
  const firstPaymentDate = orderDate?.add(1, 'month');
  useEffect(() => {
    form.setFieldsValue({
      ...(hasInstallment ? {} : { installmentPeriod: null }),
      installmentSum,
      installmentMonthlyPayment,
    });
  }, [
    form,
    hasInstallment,
    installmentMonthlyPayment,
    installmentPeriod,
    installmentSum,
  ]);
  const assemblySettings = useQuery({
    queryKey: queryKeys.factorySettings.assemblyPercent,
    queryFn: () => api<AssemblySettings>('/factory-settings/assembly-percent'),
    enabled: open && !editing && canCreate,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const assemblyPercent = assemblySettings.data?.assemblyPercent;
  useEffect(() => {
    if (
      !open ||
      !hasFurniture ||
      editing ||
      manualAssemblyCost.current ||
      assemblyPercent == null
    )
      return;
    form.setFieldValue(
      'assemblyCost',
      calculatePercentCost(productCost, assemblyPercent),
    );
  }, [open, editing, hasFurniture, productCost, assemblyPercent, form]);
  const liftingSettings = useQuery({
    queryKey: queryKeys.factorySettings.liftingPercent,
    queryFn: () => api<LiftingSettings>('/factory-settings/lifting-percent'),
    enabled: open && !editing && canCreate,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const liftingPercent = liftingSettings.data?.liftingPercent;
  useEffect(() => {
    if (
      !open ||
      !hasFurniture ||
      editing ||
      manualLiftingCost.current ||
      liftingPercent == null
    )
      return;
    form.setFieldValue(
      'liftingCost',
      calculatePercentCost(productCost, liftingPercent),
    );
  }, [open, editing, hasFurniture, productCost, liftingPercent, form]);
  const contractNumber = Form.useWatch('contractNumber', form) ?? '';
  const finalNumber =
    contractNumber.trim().replace(/(?:\/Р|\/ЮР)+$/u, '') +
    (isLegalEntity ? '/ЮР' : hasFurniture && hasInstallment ? '/Р' : '');
  const close = () => {
    if (pending) return;
    setOpen(false);
    setError(undefined);
    form.resetFields();
  };
  const openEdit = (order: Order) => {
    setEditing(order);
    setSelectedCustomer(order.customer ?? undefined);
    setError(undefined);
    setActiveFormTab('customer');
    form.resetFields();
    form.setFieldsValue({
      contractNumber: order.contractNumber.replace(/(?:\/Р|\/ЮР)+$/u, ''),
      hasFurniture: order.hasFurniture,
      hasInstallment: order.hasInstallment,
      installmentPeriod: order.installmentPeriod,
      installmentSum: order.installmentSum,
      installmentMonthlyPayment: order.installmentMonthlyPayment,
      customerId: order.customer?.id ?? null,
      showroomId: order.showroom?.id ?? null,
      productCost: order.productCost,
      prepayment: order.prepayment,
      deliveryCost: order.deliveryCost,
      assemblyCost: order.assemblyCost,
      liftingCost: order.liftingCost,
      orderDate: dayjs(order.orderDate),
      productionDays: order.productionDays,
      address: order.address,
      floor: order.floor,
      elevator: order.elevator,
      mattresses: order.contracts
        .filter(
          (contract) =>
            contract.kind === 'mattress' && contract.mattressDetails,
        )
        .map((contract) => ({
          id: contract.id,
          series: contract.mattressDetails!.series,
          widthMm: contract.mattressDetails!.widthMm,
          lengthMm: contract.mattressDetails!.lengthMm,
          cover: contract.mattressDetails!.cover,
          quantity: contract.mattressDetails!.quantity,
          unitPrice: contract.mattressDetails!.unitPrice,
          requiredPrepayment: contract.requiredPrepayment,
        })),
    });
    if (order.customer?.type === 'legalEntity') {
      setLegalPrepaymentPercent(
        moneyToKopecks(order.prepayment) === moneyToKopecks(order.productCost)
          ? 100
          : 50,
      );
    }
    setOpen(true);
  };
  const confirmDelete = () => {
    if (!deleteTarget || deleteMutation.isPending) return;
    setDeleteError(undefined);
    remove(
      {
        resource: 'orders',
        id: deleteTarget.id,
        successNotification: false,
        errorNotification: false,
      },
      {
        onSuccess: () => {
          setDeleteTarget(undefined);
          if (result.data.length === 1 && currentPage > 1)
            setCurrentPage(currentPage - 1);
          void message.success('Заказ удалён.');
        },
        onError: (error) => setDeleteError(error.message),
      },
    );
  };
  const downloadContract = async (contract: Contract) => {
    try {
      await downloadApiFile(
        `/contracts/${contract.id}/documents/latest`,
        `Договор_${contract.number}.pdf`,
      );
      return true;
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось скачать договор.',
      );
      return false;
    }
  };
  const generateInstallmentSchedule = async (order: Order) => {
    try {
      await api(`/orders/${order.id}/installment-schedule`, {
        method: 'POST',
      });
      await tableQuery.refetch();
      void message.success('График платежей сформирован.');
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать график платежей.',
      );
    }
  };
  const downloadOrGenerateContract = async (contract: Contract) => {
    if (contract.issuedAt && contract.latestDocument) {
      await downloadContract(contract);
      return;
    }
    setGeneratingContractId(contract.id);
    try {
      await api<ContractDocument>(`/contracts/${contract.id}/documents`, {
        method: 'POST',
      });
      await tableQuery.refetch();
      void message.success('Договор сформирован.');
      await downloadContract(contract);
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать договор.',
      );
    } finally {
      setGeneratingContractId(undefined);
    }
  };
  const downloadMandatoryContract = async (contract: Contract) => {
    try {
      await downloadApiFile(
        `/contracts/${contract.id}/documents/mandatory/latest`,
        `Обязательно_к_договору_${contract.number}.pdf`,
      );
      return true;
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось скачать обязательный договор.',
      );
      return false;
    }
  };
  const downloadOrGenerateMandatoryContract = async (contract: Contract) => {
    if (contract.mandatoryIssuedAt && contract.latestMandatoryDocument) {
      await downloadMandatoryContract(contract);
      return;
    }
    setGeneratingContractId(`mandatory:${contract.id}`);
    try {
      await api<ContractDocument>(
        `/contracts/${contract.id}/documents/mandatory`,
        { method: 'POST' },
      );
      await tableQuery.refetch();
      void message.success('Обязательный договор сформирован.');
      await downloadMandatoryContract(contract);
    } catch (requestError) {
      void message.error(
        requestError instanceof Error
          ? requestError.message
          : 'Не удалось сформировать обязательный договор.',
      );
    } finally {
      setGeneratingContractId(undefined);
    }
  };
  const submit = (values: OrderForm) => {
    if (pending) return;
    if (!editing && !canCreate) {
      setError('Создавать заказы могут только дизайнер и администратор.');
      return;
    }
    setError(undefined);
    const normalized = {
      ...values,
      customerId: values.customerId ?? null,
      showroomId: values.showroomId ?? null,
      address: values.address?.trim() || null,
      floor: values.floor ?? null,
      elevator: values.elevator ?? null,
      hasInstallment: values.hasInstallment ?? false,
      hasFurniture: values.hasFurniture ?? true,
      installmentPeriod: values.hasInstallment
        ? values.installmentPeriod
        : null,
      ...(!values.hasFurniture
        ? {
            productCost: undefined,
            prepayment: undefined,
            hasInstallment: false,
            installmentPeriod: null,
          }
        : {}),
      installmentSum: undefined,
      installmentMonthlyPayment: undefined,
      orderDate: values.orderDate.format('YYYY-MM-DD'),
    };
    const onSuccess = () => {
      setOpen(false);
      form.resetFields();
      if (!editing) setCurrentPage(1);
      void message.success(editing ? 'Заказ обновлён.' : 'Заказ создан.');
    };
    const onError = (error: HttpError) => {
      setError(error.message);
      if (
        error.statusCode === 409 &&
        error.message.startsWith('Заказ с таким номером договора')
      )
        form.setFields([{ name: 'contractNumber', errors: [error.message] }]);
    };
    if (editing) {
      update(
        {
          resource: 'orders',
          id: editing.id,
          values: {
            ...normalized,
            version: editing.version,
          },
          successNotification: false,
          errorNotification: false,
        },
        { onSuccess, onError },
      );
    } else {
      create(
        {
          resource: 'orders',
          values: normalized,
          successNotification: false,
          errorNotification: false,
        },
        { onSuccess, onError },
      );
    }
  };
  return (
    <section className="orders-page" aria-labelledby="orders-title">
      <div className="page-heading">
        <div>
          <span className="eyebrow">УПРАВЛЕНИЕ ПРОИЗВОДСТВОМ</span>
          <Typography.Title id="orders-title" level={1}>
            Заказы
          </Typography.Title>
          <Typography.Paragraph type="secondary">
            Договоры и стоимость заказов.
          </Typography.Paragraph>
        </div>
        {canCreate && (
          <Button
            type="primary"
            size="large"
            data-onboarding="create-order"
            onClick={() => {
              setEditing(undefined);
              setSelectedCustomer(undefined);
              setLegalPrepaymentPercent(50);
              manualAssemblyCost.current = false;
              manualLiftingCost.current = false;
              manualPrepayment.current = false;
              form.resetFields();
              form.setFieldsValue({
                orderDate: currentOrderDate(),
                productionDays: 25,
                hasFurniture: true,
                liftingCost: '0',
              });
              setActiveFormTab('customer');
              setError(undefined);
              setOpen(true);
            }}
          >
            Создать заказ
          </Button>
        )}
      </div>
      {tableQuery.isError && (
        <Alert
          className="form-alert"
          type="error"
          showIcon
          role="alert"
          message="Не удалось загрузить заказы. Попробуйте ещё раз."
          action={
            <Button onClick={() => void tableQuery.refetch()}>Повторить</Button>
          }
        />
      )}
      <div data-onboarding="order-filters">
        <OrdersFilters
          filters={filters}
          loading={tableQuery.isFetching}
          onChange={(nextFilters) => {
            setCurrentPage(1);
            setFilters(nextFilters, 'replace');
          }}
        />
      </div>
      <div data-onboarding="orders-table">
        <OrdersTable
          orders={result.data}
          total={result.total ?? 0}
          currentPage={currentPage}
          pageSize={pageSize}
          loading={tableQuery.isLoading}
          loadFailed={tableQuery.isError}
          canCreate={canCreate}
          canDelete={canDeleteOrder(user?.role)}
          generatingContractId={generatingContractId}
          onPageChange={(page, size) => {
            setCurrentPage(size === pageSize ? page : 1);
            setPageSize(size);
          }}
          onEdit={openEdit}
          onOpenPayments={setPaymentOrder}
          onDownloadContract={(contract) =>
            void downloadOrGenerateContract(contract)
          }
          onDownloadMandatoryContract={(contract) =>
            void downloadOrGenerateMandatoryContract(contract)
          }
          onDelete={(order) => {
            setDeleteError(undefined);
            setDeleteTarget(order);
          }}
          onGenerateInstallmentSchedule={(order) =>
            void generateInstallmentSchedule(order)
          }
        />
      </div>
      <Modal
        title={editing ? 'Редактировать заказ' : 'Создать заказ'}
        open={open}
        onCancel={close}
        width={680}
        style={{ top: 24 }}
        closeIcon={<span aria-label="Закрыть">×</span>}
        closable={{ 'aria-label': 'Закрыть', disabled: pending }}
        maskClosable={!pending}
        keyboard={!pending}
        styles={{
          body: { maxHeight: 'calc(100dvh - 180px)', overflowY: 'auto' },
        }}
        footer={
          <div className="order-form-actions">
            <Button onClick={close} disabled={pending}>
              Отмена
            </Button>
            <Button
              type="primary"
              onClick={() => form.submit()}
              loading={pending}
              aria-label={editing ? 'Сохранить изменения' : 'Создать заказ'}
              aria-busy={pending}
            >
              {editing ? 'Сохранить изменения' : 'Создать заказ'}
            </Button>
          </div>
        }
        destroyOnHidden
      >
        {error && (
          <Alert
            className="form-alert"
            type="error"
            showIcon
            message={error}
            role="alert"
          />
        )}
        {!editing && assemblySettings.isError && (
          <Alert
            className="form-alert"
            type="warning"
            showIcon
            role="alert"
            message="Не удалось загрузить процент сборки. Укажите стоимость сборки вручную или повторите загрузку."
            action={
              <Button onClick={() => void assemblySettings.refetch()}>
                Повторить
              </Button>
            }
          />
        )}
        {!editing && prepaymentSettings.isError && (
          <Alert
            className="form-alert"
            type="warning"
            showIcon
            role="alert"
            message="Не удалось загрузить процент предоплаты. Укажите предоплату вручную или повторите загрузку."
            action={
              <Button onClick={() => void prepaymentSettings.refetch()}>
                Повторить
              </Button>
            }
          />
        )}
        {!editing && liftingSettings.isError && (
          <Alert
            className="form-alert"
            type="warning"
            showIcon
            role="alert"
            message="Не удалось загрузить процент подъёма. Укажите стоимость подъёма вручную или повторите загрузку."
            action={
              <Button onClick={() => void liftingSettings.refetch()}>
                Повторить
              </Button>
            }
          />
        )}
        {showrooms.isError && (
          <Alert
            className="form-alert"
            type="warning"
            showIcon
            role="alert"
            message="Не удалось загрузить салоны. Можно сохранить заказ без салона или повторить загрузку."
            action={
              <Button onClick={() => void showrooms.refetch()}>
                Повторить
              </Button>
            }
          />
        )}
        <Form<OrderForm>
          form={form}
          layout="vertical"
          onFinish={submit}
          onFinishFailed={({ errorFields }) => {
            const firstField = errorFields[0]?.name[0];
            if (
              firstField === 'customerId' ||
              firstField === 'showroomId' ||
              firstField === 'address' ||
              firstField === 'floor' ||
              firstField === 'elevator'
            ) {
              setActiveFormTab('customer');
            } else if (firstField === 'mattresses') {
              setActiveFormTab('mattresses');
            } else {
              setActiveFormTab('order');
            }
          }}
          noValidate
          requiredMark={false}
          initialValues={{
            hasInstallment: false,
            hasFurniture: true,
            liftingCost: '0',
            orderDate: currentOrderDate(),
            productionDays: 25,
          }}
          disabled={pending}
        >
          <Tabs
            activeKey={activeFormTab}
            onChange={setActiveFormTab}
            className="order-form-tabs"
            items={[
              {
                key: 'customer',
                label: 'Клиент',
                forceRender: true,
                children: (
                  <section aria-label="Клиент" className="order-customer-grid">
                    <Form.Item
                      name="showroomId"
                      label="Салон"
                      className="order-form-full"
                    >
                      <Select
                        showSearch
                        loading={showrooms.isLoading}
                        placeholder="Выберите салон оформления"
                        optionFilterProp="label"
                        allowClear={{
                          clearIcon: <span aria-label="Очистить салон">×</span>,
                        }}
                        options={(showrooms.data?.data ?? [])
                          .filter(
                            (showroom) =>
                              showroom.isActive ||
                              showroom.id === editing?.showroom?.id,
                          )
                          .map((showroom) => ({
                            value: showroom.id,
                            label: `${showroom.name} (${showroom.code})${showroom.isActive ? '' : ' — в архиве'}`,
                          }))}
                      />
                    </Form.Item>
                    <Form.Item
                      name="customerId"
                      label="Заказчик"
                      className="order-form-full"
                    >
                      <CustomerSelect
                        enabled={open}
                        initialCustomer={editing?.customer}
                        onCustomerChange={setSelectedCustomer}
                      />
                    </Form.Item>
                    <Form.Item
                      name="address"
                      label="Адрес"
                      className="order-form-full"
                      rules={[
                        {
                          max: 1000,
                          message: 'Введите не более 1000 символов.',
                        },
                      ]}
                    >
                      <Input.TextArea
                        rows={2}
                        maxLength={1000}
                        autoComplete="street-address"
                        placeholder="Город, улица, дом, квартира"
                      />
                    </Form.Item>
                    <Form.Item
                      name="floor"
                      label="Этаж"
                      rules={[
                        {
                          validator: async (_, value: unknown) => {
                            if (value == null) return;
                            if (
                              typeof value !== 'number' ||
                              !Number.isInteger(value) ||
                              value < -2147483648 ||
                              value > 2147483647
                            ) {
                              throw new Error('Введите целый номер этажа.');
                            }
                          },
                        },
                      ]}
                    >
                      <InputNumber
                        controls={false}
                        decimalSeparator=","
                        placeholder="Например, 5"
                        style={{ width: '100%' }}
                      />
                    </Form.Item>
                    <Form.Item name="elevator" label="Лифт">
                      <Select
                        placeholder="Выберите тип лифта"
                        allowClear={{
                          clearIcon: (
                            <span aria-label="Очистить тип лифта">×</span>
                          ),
                        }}
                        options={Object.entries(ELEVATOR_LABELS).map(
                          ([value, label]) => ({ value, label }),
                        )}
                      />
                    </Form.Item>
                  </section>
                ),
              },
              {
                key: 'order',
                label: 'Заказ',
                forceRender: true,
                children: (
                  <div className="order-form-grid">
                    {installmentScheduleLocked && (
                      <Alert
                        className="order-form-full"
                        type="info"
                        showIcon
                        message="После внесения первого платежа по рассрочке условия и график изменить нельзя."
                      />
                    )}
                    <Form.Item
                      name="hasFurniture"
                      valuePropName="checked"
                      className="order-form-full"
                    >
                      <Checkbox disabled={installmentScheduleLocked}>
                        Добавить договор на изделие
                      </Checkbox>
                    </Form.Item>
                    <Form.Item
                      name="contractNumber"
                      label="Номер договора"
                      dependencies={['hasInstallment']}
                      extra={
                        contractNumber.trim() &&
                        (hasInstallment || isLegalEntity)
                          ? `Номер договора: ${finalNumber}`
                          : undefined
                      }
                      rules={[
                        {
                          required: true,
                          whitespace: true,
                          message: 'Введите номер договора.',
                        },
                        {
                          max: 255,
                          message:
                            'Номер договора должен содержать не более 255 символов.',
                        },
                        {
                          validator: async (_, value?: string) => {
                            if (!value?.trim()) return;
                            const base = value
                              .trim()
                              .replace(/(?:\/Р|\/ЮР)+$/u, '');
                            if (!base)
                              throw new Error(
                                'Введите номер договора без суффикса рассрочки.',
                              );
                            if (
                              Array.from(
                                base +
                                  (isLegalEntity
                                    ? '/ЮР'
                                    : hasInstallment
                                      ? '/Р'
                                      : ''),
                              ).length > 255
                            ) {
                              throw new Error(
                                'Номер договора вместе с суффиксом должен содержать не более 255 символов.',
                              );
                            }
                          },
                        },
                      ]}
                    >
                      <Input
                        maxLength={255}
                        autoComplete="off"
                        placeholder="Например, НШ2801"
                      />
                    </Form.Item>
                    <Form.Item
                      name="orderDate"
                      label="Дата оформления"
                      rules={[
                        {
                          required: true,
                          message: 'Укажите дату оформления.',
                        },
                      ]}
                    >
                      <DatePicker
                        aria-label="Дата оформления"
                        format="DD.MM.YYYY"
                        allowClear={false}
                        placeholder="Выберите дату"
                        style={{ width: '100%' }}
                        disabled={installmentScheduleLocked}
                        prevIcon={<span aria-label="Предыдущий месяц">‹</span>}
                        nextIcon={<span aria-label="Следующий месяц">›</span>}
                        superPrevIcon={
                          <span aria-label="Предыдущий год">«</span>
                        }
                        superNextIcon={
                          <span aria-label="Следующий год">»</span>
                        }
                      />
                    </Form.Item>
                    {hasFurniture && (
                      <Form.Item
                        name="productionDays"
                        label="Срок изготовления, рабочих дней"
                        rules={[
                          {
                            required: true,
                            message: 'Укажите срок изготовления.',
                          },
                          {
                            type: 'integer',
                            min: 1,
                            max: 365,
                            message:
                              'Срок изготовления должен быть от 1 до 365 рабочих дней.',
                          },
                        ]}
                      >
                        <InputNumber
                          min={1}
                          max={365}
                          controls={false}
                          decimalSeparator=","
                          placeholder="Например, 25"
                          style={{ width: '100%' }}
                        />
                      </Form.Item>
                    )}
                    {hasFurniture && (
                      <Form.Item
                        name="productCost"
                        label="Стоимость изделия"
                        className="order-form-full"
                        rules={moneyRules('стоимость изделия')}
                      >
                        <MoneyInput readOnly={installmentScheduleLocked} />
                      </Form.Item>
                    )}
                    <div className="order-cost-grid order-form-full">
                      <Form.Item
                        name="deliveryCost"
                        label="Стоимость доставки"
                        rules={moneyRules('стоимость доставки')}
                      >
                        <MoneyInput />
                      </Form.Item>
                      <Form.Item
                        name="assemblyCost"
                        label="Стоимость сборки"
                        rules={moneyRules('стоимость сборки')}
                      >
                        <MoneyInput
                          onInput={markAssemblyCostManual}
                          onChange={markAssemblyCostManual}
                        />
                      </Form.Item>
                      <Form.Item
                        name="liftingCost"
                        label="Стоимость подъёма"
                        rules={moneyRules('стоимость подъёма')}
                      >
                        <MoneyInput
                          onInput={markLiftingCostManual}
                          onChange={markLiftingCostManual}
                        />
                      </Form.Item>
                    </div>
                    {hasFurniture && (
                      <>
                        <Divider className="order-form-full" />
                        <div
                          className={
                            hasInstallment
                              ? 'order-form-full'
                              : 'order-payment-grid order-form-full'
                          }
                        >
                          {isLegalEntity ? (
                            <>
                              <Form.Item name="prepayment" hidden>
                                <Input />
                              </Form.Item>
                              <Form.Item
                                label="Размер предоплаты"
                                htmlFor="legal-prepayment-percent"
                              >
                                <Select
                                  id="legal-prepayment-percent"
                                  value={legalPrepaymentPercent}
                                  options={[
                                    { value: 50, label: '50%' },
                                    { value: 100, label: '100%' },
                                  ]}
                                  onChange={(value: 50 | 100) =>
                                    setLegalPrepaymentPercent(value)
                                  }
                                />
                              </Form.Item>
                            </>
                          ) : (
                            <Form.Item
                              name="prepayment"
                              label="Предоплата"
                              rules={[
                                ...moneyRules('предоплату'),
                                {
                                  validator: async (_, value: unknown) => {
                                    const valueKopecks = moneyToKopecks(
                                      value == null ? null : String(value),
                                    );
                                    const productKopecks =
                                      moneyToKopecks(productCost);
                                    if (
                                      valueKopecks == null ||
                                      productKopecks == null
                                    )
                                      return;
                                    if (valueKopecks > productKopecks) {
                                      throw new Error(
                                        'Предоплата не может превышать стоимость изделия.',
                                      );
                                    }
                                    const paymentTermsChanged =
                                      !editing ||
                                      valueKopecks !==
                                        moneyToKopecks(editing.prepayment) ||
                                      productKopecks !==
                                        moneyToKopecks(editing.productCost) ||
                                      hasInstallment !== editing.hasInstallment;
                                    if (
                                      paymentTermsChanged &&
                                      prepaymentPercent != null
                                    ) {
                                      const minimum = calculatePercentCost(
                                        productCost,
                                        prepaymentPercent,
                                      );
                                      const minimumKopecks =
                                        moneyToKopecks(minimum);
                                      if (
                                        minimumKopecks != null &&
                                        valueKopecks < minimumKopecks
                                      ) {
                                        throw new Error(
                                          `Предоплата должна быть не меньше ${rubleFormatter.format(Number(minimum))}.`,
                                        );
                                      }
                                    }
                                  },
                                },
                              ]}
                            >
                              <MoneyInput
                                readOnly={installmentScheduleLocked}
                                onInput={() => {
                                  manualPrepayment.current = true;
                                }}
                                onChange={() => {
                                  manualPrepayment.current = true;
                                }}
                              />
                            </Form.Item>
                          )}
                          {!hasInstallment && (
                            <Form.Item
                              label="Доплата"
                              htmlFor="order-additional-payment"
                            >
                              <MoneyInput
                                id="order-additional-payment"
                                value={additionalPayment}
                                readOnly
                              />
                            </Form.Item>
                          )}
                        </div>
                        {!isLegalEntity && (
                          <div className="order-installment order-form-full">
                            <Form.Item
                              name="hasInstallment"
                              valuePropName="checked"
                            >
                              <Checkbox disabled={installmentScheduleLocked}>
                                Рассрочка
                              </Checkbox>
                            </Form.Item>
                            {hasInstallment && (
                              <div className="order-payment-grid">
                                <Form.Item
                                  name="installmentPeriod"
                                  label="Срок рассрочки"
                                  rules={[
                                    {
                                      required: true,
                                      message: 'Укажите срок рассрочки.',
                                    },
                                    {
                                      type: 'integer',
                                      min: 2,
                                      max: 8,
                                      message:
                                        'Срок рассрочки должен быть от 2 до 8 месяцев.',
                                    },
                                  ]}
                                >
                                  <InputNumber
                                    min={2}
                                    max={8}
                                    precision={0}
                                    suffix="мес."
                                    placeholder="От 2 до 8"
                                    style={{ width: '100%' }}
                                    disabled={installmentScheduleLocked}
                                  />
                                </Form.Item>
                                <Form.Item
                                  name="installmentSum"
                                  label="Сумма в рассрочку"
                                  rules={[
                                    {
                                      required: true,
                                      message: 'Укажите сумму в рассрочку.',
                                    },
                                    {
                                      validator: async (_, value: unknown) => {
                                        const valueKopecks = moneyToKopecks(
                                          value == null ? null : String(value),
                                        );
                                        if (
                                          valueKopecks != null &&
                                          installmentMaximumKopecks != null &&
                                          installmentMaximumKopecks > 0 &&
                                          valueKopecks >
                                            installmentMaximumKopecks
                                        ) {
                                          throw new Error(
                                            `Сумма в рассрочку должна быть не больше ${formattedInstallmentMaximum}.`,
                                          );
                                        }
                                      },
                                    },
                                  ]}
                                >
                                  <MoneyInput readOnly />
                                </Form.Item>
                                <Form.Item
                                  name="installmentMonthlyPayment"
                                  label="Ежемесячный платёж"
                                  rules={[
                                    {
                                      required: true,
                                      message:
                                        'Укажите корректный срок рассрочки.',
                                    },
                                  ]}
                                >
                                  <MoneyInput readOnly />
                                </Form.Item>
                                <Form.Item label="Дата первого платежа по рассрочке">
                                  <DatePicker
                                    value={firstPaymentDate}
                                    format="DD.MM.YYYY"
                                    disabled
                                    style={{ width: '100%' }}
                                    aria-label="Дата первого платежа по рассрочке"
                                  />
                                </Form.Item>
                              </div>
                            )}
                            {formattedInstallmentMaximum && (
                              <Alert
                                type="warning"
                                showIcon
                                role="note"
                                message={`Рассрочка согласовывается с Елизаветой или Романом. Срок — от 2 до 8 месяцев. Сумма в рассрочку должна быть не больше ${formattedInstallmentMaximum}.`}
                              />
                            )}
                          </div>
                        )}
                        {isLegalEntity && (
                          <Alert
                            className="order-form-full"
                            type="info"
                            showIcon
                            message="Для юридических лиц рассрочка недоступна."
                          />
                        )}
                      </>
                    )}
                  </div>
                ),
              },
              {
                key: 'mattresses',
                label: 'Матрасы',
                disabled: isLegalEntity,
                forceRender: true,
                children: (
                  <Form.List name="mattresses">
                    {(fields, { add, remove }) => (
                      <Space
                        direction="vertical"
                        size="middle"
                        style={{ width: '100%' }}
                      >
                        {fields.map((field, index) => (
                          <div
                            className="mattress-contract-card"
                            key={field.key}
                          >
                            <div className="mattress-contract-heading">
                              <Typography.Text strong>
                                Договор на матрас {index + 1}
                              </Typography.Text>
                              <Button
                                danger
                                type="text"
                                onClick={() => remove(field.name)}
                                aria-label={`Удалить договор на матрас ${index + 1}`}
                              >
                                Удалить
                              </Button>
                            </div>
                            <Form.Item name={[field.name, 'id']} hidden>
                              <Input />
                            </Form.Item>
                            <div className="order-form-grid">
                              <Form.Item
                                name={[field.name, 'series']}
                                label="Серия"
                                rules={[
                                  {
                                    required: true,
                                    whitespace: true,
                                    message: 'Введите серию матраса.',
                                  },
                                ]}
                              >
                                <Input
                                  maxLength={255}
                                  placeholder="Например, Комфорт"
                                />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'cover']}
                                label="Чехол"
                                rules={[
                                  {
                                    required: true,
                                    whitespace: true,
                                    message: 'Введите название чехла.',
                                  },
                                ]}
                              >
                                <Input
                                  maxLength={255}
                                  placeholder="Например, трикотажный"
                                />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'widthMm']}
                                label="Ширина (мм)"
                                rules={[
                                  {
                                    required: true,
                                    message: 'Укажите ширину.',
                                  },
                                ]}
                              >
                                <InputNumber
                                  min={1}
                                  max={10000}
                                  precision={0}
                                  placeholder="Например, 1600"
                                  style={{ width: '100%' }}
                                />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'lengthMm']}
                                label="Длина (мм)"
                                rules={[
                                  {
                                    required: true,
                                    message: 'Укажите длину.',
                                  },
                                ]}
                              >
                                <InputNumber
                                  min={1}
                                  max={10000}
                                  precision={0}
                                  placeholder="Например, 2000"
                                  style={{ width: '100%' }}
                                />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'quantity']}
                                label="Количество"
                                initialValue={1}
                                rules={[
                                  {
                                    required: true,
                                    message: 'Укажите количество.',
                                  },
                                ]}
                              >
                                <InputNumber
                                  min={1}
                                  max={1000}
                                  precision={0}
                                  placeholder="Например, 1"
                                  style={{ width: '100%' }}
                                />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'unitPrice']}
                                label="Цена за единицу"
                                rules={moneyRules('цену за единицу')}
                              >
                                <MoneyInput />
                              </Form.Item>
                              <Form.Item
                                name={[field.name, 'requiredPrepayment']}
                                label="Предоплата за матрас"
                                rules={moneyRules('предоплату за матрас')}
                              >
                                <MoneyInput />
                              </Form.Item>
                            </div>
                            <Typography.Text type="secondary">
                              Номер договора:{' '}
                              {contractNumber.trim() || 'БАЗОВЫЙ НОМЕР'}/М-
                              {index + 1}. Рассрочка для матрасов недоступна.
                            </Typography.Text>
                          </div>
                        ))}
                        <Button onClick={() => add({ quantity: 1 })}>
                          Добавить договор на матрас
                        </Button>
                      </Space>
                    )}
                  </Form.List>
                ),
              },
            ]}
          />
        </Form>
      </Modal>
      <PaymentHistoryModal
        order={paymentOrder}
        currentUser={user}
        onClose={() => setPaymentOrder(undefined)}
        onChanged={() => void tableQuery.refetch()}
      />
      <Modal
        title="Удалить заказ"
        open={!!deleteTarget}
        destroyOnHidden
        onOk={confirmDelete}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteTarget(undefined);
        }}
        okText="Удалить"
        cancelText="Отмена"
        okButtonProps={{
          danger: true,
          'aria-label': 'Удалить',
          'aria-busy': deleteMutation.isPending,
        }}
        confirmLoading={deleteMutation.isPending}
        cancelButtonProps={{ disabled: deleteMutation.isPending }}
        closable={{
          'aria-label': 'Закрыть',
          disabled: deleteMutation.isPending,
        }}
        maskClosable={!deleteMutation.isPending}
        keyboard={!deleteMutation.isPending}
      >
        <Typography.Paragraph>
          Заказ «{deleteTarget?.contractNumber}» будет удалён. Это действие
          нельзя отменить.
        </Typography.Paragraph>
        {deleteError && (
          <Alert type="error" role="alert" message={deleteError} />
        )}
      </Modal>
    </section>
  );
}
