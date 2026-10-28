# Customer rules

Read for customer UI/API changes and related tests, including frontend `features/clients`, `features/customers`, order customer lookup, backend `modules/customers`, and customer cases in shared fixtures. Access rules and database approval requirements remain in the root `AGENTS.md`.

- Reuse `CustomerFormModal` for `/clients` and nested order creation; keep database/API identifiers as `customers`. Follow [clients.md](../clients.md).
- Support both `individual` and `legalEntity`. Legal entities require legal
  name, INN, KPP, OGRN, BIK, settlement account, bank name and director name;
  personal contact/passport fields are NULL. Customer type may change only
  before an order is linked. Preserve this restriction in both UI and API.
- Do not delete customers with linked orders or unlink their orders automatically. Rely on the existing RESTRICT foreign key and display a Russian explanation when deletion is blocked.
- Address, floor and elevator belong to orders, not customers. Do not add delivery fields to customer forms, lookup or linked customer responses. Migration `202610100005_order_delivery_details` is applied in the working database. See the [design record](../proposals/order-delivery-details.md) and [migration history](../history/migrations.md).
- Customer passport number (`passport_number`, max 32 characters) and issuing authority (`passport_issued_by`, max 255 characters) are optional strings. Trim them and persist blank values as NULL; omitted passport fields on PATCH preserve existing values. Reuse the shared form in clients and orders.
- Individual-customer phones are Russian numbers. Accept masked Russian input,
  persist canonical E.164 values as `+7XXXXXXXXXX`, and display them as
  `+7 (XXX) XXX-XX-XX`.
- Customer responses include `version` and `updatedAt`. PATCH must submit the current version, increments it atomically and returns 409 without overwriting when another employee saved first. Preserve form input after conflicts.
- Preserve the order draft, selected customer and manual assembly-cost mode while opening/cancelling/retrying nested customer creation. Read [order rules](orders.md) when changing that integration.
