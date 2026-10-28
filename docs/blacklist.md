# Blacklist

The authenticated CRM route `/blacklist` lists people for whom new orders are
blocked. All employee roles may read the list and add entries. Entries are
historical records and are not edited or deleted through the current API.

An entry may be created from an existing individual customer and, optionally,
one of that customer's orders. In that mode the backend copies the customer's
separate surname, first name, patronymic and phone, plus the selected order
address and base contract number. Legal-entity customers cannot be added to a
person blacklist. An entry may instead be created manually for a person who has
never been a customer. Manual entries require surname, first name, a phone with
10 or 11 digits, and a reason; patronymic is optional. Address and order number
are only copied from a selected existing order and cannot be entered for a new
person.

The copied fields are snapshots. Later customer and order changes do not alter
the reason or identity recorded in the blacklist. The optional customer link
uses `ON DELETE SET NULL`, so deleting an otherwise unreferenced customer does
not remove the blacklist record.

On order creation, the backend rejects a selected customer when either its UUID
is linked to an entry or its normalized phone exactly matches an entry. Russian
10-digit and leading-8 11-digit phone forms normalize to a leading-7 11-digit
form. Phone numbers are not unique and no uniqueness constraint is imposed.
Names alone never cause an automatic rejection because different people may
share a name. Requiring a phone for manual entries ensures that every newly
created entry can participate in the automatic order check.

The list supports pagination and filters by full name, phone, order number and
Moscow-calendar creation date. The order-number filter is a searchable dropdown
containing the distinct historical order numbers present in blacklist entries.
API routes are:

- `GET /api/v1/blacklist`
- `GET /api/v1/blacklist/order-options`
- `POST /api/v1/blacklist`
