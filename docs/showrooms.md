# Showrooms

The `showrooms` directory stores the business locations where customer orders
are registered. Its technical fields are `id`, `code`, `name`, `address`,
`phone_number`, `is_active`, optimistic `version`, `created_at` and
`updated_at`. It intentionally has no email or customer-acquisition fields.
Optional showroom phones accept only Russian numbers, are stored in canonical
E.164 form as `+7XXXXXXXXXX`, and are displayed as `+7 (XXX) XXX-XX-XX`.

Orders require one showroom through the non-null `orders.showroom_id`.
Creation requires `showroomId`; omission on PATCH preserves the assignment,
and explicit NULL or blank values are rejected. Migration
`202611060001_required_order_assignments` fills missing historical assignments
with the clearly named «Салон до миграции» record. A new or changed assignment must reference an active
showroom. Archiving a showroom does not rewrite historical orders, and the
foreign key restricts physical deletion while orders reference it.

Order responses include the showroom ID, code, name and active flag. Showroom
addresses remain available through the showroom endpoints and are no longer
duplicated in order responses.

All authenticated employees may open `/showrooms`, list showrooms and use them
in orders. Only an administrator may create showrooms, edit their details,
archive them or reactivate them. These permissions are enforced by both the API
and the interface.

| Route                         | Access                     |
| ----------------------------- | -------------------------- |
| `GET /api/v1/showrooms`       | Any authenticated employee |
| `POST /api/v1/showrooms`      | Administrator              |
| `PATCH /api/v1/showrooms/:id` | Administrator              |
