# Blacklist

The CRM route `/blacklist`, available to all authenticated employees through
the main navigation, lists people for whom new orders are blocked. Only administrators
may add entries, edit a person's name, phone and reason or delete the
entry. The linked customer and copied order, address, creator and creation date
remain historical audit data and are not changed during editing.

An entry may be created from an existing individual customer and, optionally,
one of that customer's orders. In that mode the backend copies the customer's
separate surname, first name, patronymic and phone, plus the selected order
address and base contract number. Legal-entity customers cannot be added to a
person blacklist. An entry may instead be created manually for a person who has
never been a customer. Manual entries require surname, first name, a complete
Russian phone and a reason; patronymic is optional. Address and order number
are only copied from a selected existing order and cannot be entered for a new
person.

The copied fields are snapshots. Later customer and order changes do not alter
the reason or identity recorded in the blacklist. The optional customer link
uses `ON DELETE SET NULL`, so deleting an otherwise unreferenced customer does
not remove the blacklist record.

On order creation, the backend rejects a selected customer when either its UUID
is linked to an entry or its phone exactly matches an entry. Russian 10-digit,
leading-7 and leading-8 input forms normalize to canonical E.164
`+7XXXXXXXXXX`. Phone numbers are not unique and no uniqueness constraint is
imposed.
Names alone never cause an automatic rejection because different people may
share a name. Requiring a phone for manual entries ensures that every newly
created entry can participate in the automatic order check.

The list supports pagination and filters by full name, phone, order number and
Moscow-calendar creation date. The order-number filter is a searchable dropdown
containing the distinct historical order numbers present in blacklist entries.
Read-only API routes are available to all authenticated employees:

- `GET /api/v1/blacklist`
- `GET /api/v1/blacklist/order-options`

Mutation routes require the `admin` role:

- `POST /api/v1/blacklist`
- `PATCH /api/v1/blacklist/:id`
- `DELETE /api/v1/blacklist/:id`

## Employee requests and approval

Designers can submit a request through «Подать заявку» using
the same individual-customer/manual-entry form. Admins only see «Добавить в ЧС»
for direct additions and do not submit pending requests. Submitted person, phone,
address, order number and reason are snapshots. Requests start as `pending`
(«На рассмотрении») and do not block orders. The «Заявки» tab displays the
pending count. Designers see only their own requests; admins see all requests.
The API derives the requester from the session; selecting another requester or
supplying a status/reviewer through the submission body is forbidden.

Admins can approve a pending request or reject it with a nonblank reason.
Approval conditionally claims the pending row and creates/links an active entry
in one transaction; concurrent or repeated decisions return 409 and cannot
create another entry. Rejection creates no active entry. The submitting employee
and reviewing admin, both timestamps and rejection reason remain visible.
Requests cannot be edited or deleted through the API. Admin direct additions
remain supported and create an immediately approved request in the same
transaction, with that admin as requester and reviewer.

Editing an active entry does not alter the original request snapshot. Deleting
it sets the request's entry link to null while retaining its approved status and
decision history. Order blocking continues to use active entries only: a
pending/rejected request or a removed approved entry does not block orders.
Phone numbers remain nonunique; removing one entry cannot override another
active match. Approval blocks new orders and changing an existing order to a
blocked customer under the existing order validation rules; it does not cancel
previously created orders.

New API routes:

- `GET /api/v1/blacklist/requests`: role-scoped paginated list, optional status,
  name, phone, historical order and Moscow-calendar creation-date filters.
- `GET /api/v1/blacklist/requests/summary`: role-scoped pending count.
- `POST /api/v1/blacklist/requests`: designer-only.
- `POST /api/v1/blacklist/requests/:id/approve`: admin-only, returns the decided request.
- `POST /api/v1/blacklist/requests/:id/reject`: admin-only, requires `reason` (1–4000 trimmed characters).

Migration `202611040002_blacklist_requests` adds a separate request table and
its indexes/constraints without rewriting existing active entries or inventing
legacy approvals. Apply it before starting the updated backend. Existing entry
routes and response shapes remain compatible. See the
[approved design](proposals/blacklist-requests.md).
