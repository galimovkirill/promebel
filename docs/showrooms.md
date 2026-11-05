# Showrooms

The `showrooms` directory stores the business locations where customer orders
are registered. Its technical fields are `id`, `code`, `name`, `address`,
`phone_number`, optional `payment_url`, `is_active`, optimistic `version`, `created_at` and
`updated_at`. It intentionally has no email or customer-acquisition fields.
Optional showroom phones accept only Russian numbers, are stored in canonical
E.164 form as `+7XXXXXXXXXX`, and are displayed as `+7 (XXX) XXX-XX-XX`.

Orders reference a showroom through `orders.showroom_id`. New orders require
a showroom in both the form and API; historical orders may retain `NULL` and
remain editable. A new or changed assignment must reference an active
showroom. Archiving a showroom does not rewrite historical orders, and the
foreign key restricts physical deletion while orders reference it.

All authenticated employees may open `/showrooms`, list showrooms and use them
in orders. Only an administrator may create showrooms, edit their details,
archive them or reactivate them. These permissions are enforced by both the API
and the interface.

| Route                         | Access                     |
| ----------------------------- | -------------------------- |
| `GET /api/v1/showrooms`       | Any authenticated employee |
| `GET /api/v1/showrooms/:id`   | Any authenticated employee |
| `POST /api/v1/showrooms`      | Administrator              |
| `PATCH /api/v1/showrooms/:id` | Administrator              |

## Payment links

Admins may add, replace or clear `paymentUrl` through showroom creation/editing.
Accept an absolute HTTP(S) URL without embedded credentials, at most 2048 UTF-8
bytes. Trim surrounding whitespace; blank or explicit `null` clears the link,
and an omitted PATCH field preserves it. Existing version/conflict rules apply.
Migration `202611050001_showroom_payment_url` adds the nullable column without
backfill or changes to existing orders/payments.

All employees can view the QR and exact link from «Салоны», copy it or open it.
The frontend generates the QR locally from the saved URL, without contacting a
bank or uploading the URL to an external QR service. One current URL applies to
every contract and amount for that showroom; no amount is added to the URL.

Choosing «QR-код» in payment entry fetches the current showroom record, including
archived showrooms attached to historical orders. Missing showroom, missing URL
or failed loading blocks QR submission with a Russian error; employees can
choose another method, retry a failed load, or reselect «QR-код» after admin setup. The API checks the
current showroom URL inside the payment transaction and rejects missing links
without recording a payment. Payment confirmation remains manual; QR display,
scanning and opening the URL do not create a receipt. Existing payments are
unchanged when a link is replaced or removed.
