import type { components } from './schema';

export type User = components['schemas']['UserDto'];
export type CreateUser = components['schemas']['CreateUserDto'];
export type UpdateUser = components['schemas']['UpdateUserDto'];
export type LoginInput = components['schemas']['LoginDto'];
export type LoginResponse = components['schemas']['LoginResponseDto'];
export type UserList = components['schemas']['UserListDto'];
export type Role = User['role'];
export type Order = components['schemas']['OrderDto'];
export type CreateOrder = components['schemas']['CreateOrderDto'];
export type UpdateOrder = components['schemas']['UpdateOrderDto'];
export type OrderList = components['schemas']['OrderListDto'];
export type OrderFilterOptions = components['schemas']['OrderFilterOptionsDto'];
export type Contract = components['schemas']['ContractDto'];
export type ContractDocument = components['schemas']['ContractDocumentDto'];
export type OrderAttachment = components['schemas']['OrderAttachmentDto'];
export type MattressInput = components['schemas']['MattressInputDto'];
export type ContractPayment = components['schemas']['ContractPaymentDto'];
export type ContractPaymentList =
  components['schemas']['ContractPaymentListDto'];
export type CreateContractPayment =
  components['schemas']['CreateContractPaymentDto'];
export type PaymentRecipientList =
  components['schemas']['PaymentRecipientListDto'];
export type Customer = components['schemas']['CustomerDto'];
export type CustomerList = components['schemas']['CustomerListDto'];
export type CustomerPage = components['schemas']['CustomerPageDto'];
export type CreateCustomer = components['schemas']['CreateCustomerDto'];
export type UpdateCustomer = components['schemas']['UpdateCustomerDto'];
export type FactorySettings = components['schemas']['FactorySettingsDto'];
export type AssemblySettings = components['schemas']['AssemblySettingsDto'];
export type LiftingSettings = components['schemas']['LiftingSettingsDto'];
export type UpdateFactorySettings =
  components['schemas']['UpdateFactorySettingsDto'];
export type Showroom = components['schemas']['ShowroomDto'];
export type ShowroomList = components['schemas']['ShowroomListDto'];
export type CreateShowroom = components['schemas']['CreateShowroomDto'];
export type UpdateShowroom = components['schemas']['UpdateShowroomDto'];
export type Statistics = components['schemas']['StatisticsDto'];
export type StatisticsBreakdown =
  components['schemas']['StatisticsBreakdownRowDto'];
export type StatisticsOrderBalance =
  components['schemas']['StatisticsOrderBalanceDto'];
export type BlacklistEntry = components['schemas']['BlacklistEntryDto'];
export type BlacklistEntryList = components['schemas']['BlacklistEntryListDto'];
export type BlacklistOrderOptions =
  components['schemas']['BlacklistOrderOptionsDto'];
export type CreateBlacklistEntry =
  components['schemas']['CreateBlacklistEntryDto'];
export type UpdateBlacklistEntry =
  components['schemas']['UpdateBlacklistEntryDto'];
export type Elevator = NonNullable<Order['elevator']>;

export const ELEVATOR_LABELS: Record<Elevator, string> = {
  none: 'Нет',
  freight: 'Грузовой',
  passenger: 'Не грузовой',
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Администратор',
  designer: 'Дизайнер',
  technologist: 'Технолог',
  senior_technologist: 'Старший технолог',
  claims_manager: 'Менеджер по рекламациям',
};
