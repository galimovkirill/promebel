# Showrooms

The `showrooms` directory stores the business locations where customer orders
are registered. Its technical fields are `id`, `code`, `name`, `address`,
`phone_number`, `is_active`, optimistic `version`, `created_at` and
`updated_at`. It intentionally has no email or customer-acquisition fields.
Optional showroom phones accept only Russian numbers, are stored in canonical
E.164 form as `+7XXXXXXXXXX`, and are displayed as `+7 (XXX) XXX-XX-XX`.

Orders reference one optional showroom through `orders.showroom_id`. Existing
orders remain `NULL`. A new or changed assignment must reference an active
showroom. Archiving a showroom does not rewrite historical orders, and the
foreign key restricts physical deletion while orders reference it.

All authenticated employees may list showrooms and use them in orders. Only an
administrator may open `/showrooms`, create showrooms, edit their details,
archive them or reactivate them. These permissions are enforced by both the API
and the interface.

| Route                         | Access                     |
| ----------------------------- | -------------------------- |
| `GET /api/v1/showrooms`       | Any authenticated employee |
| `POST /api/v1/showrooms`      | Administrator              |
| `PATCH /api/v1/showrooms/:id` | Administrator              |
