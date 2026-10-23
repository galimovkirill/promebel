# Order and contract aggregate

## Approved business rules

- An order is an operational dossier and can contain several legally separate contracts.
- Furniture is optional and an order can contain at most one furniture contract.
- Services always use a separate contract.
- Identical mattresses share one mattress contract and use a quantity. Mattresses with different series, dimensions, or covers use different contracts.
- A mattress-only order is valid.
- Contract numbers share the order base number:
  - regular furniture: `BASE`;
  - installment furniture: `BASE/Р`;
  - services: `BASE/У`;
  - mattresses: `BASE/М-1`, `BASE/М-2`, and so on.
- Only a furniture contract may use installments. Mattress contracts use a required prepayment and final payment.
- Money received is recorded independently against each contract.

## Additive migration

Migration `202610110003_order_contracts` adds the base order number and creates contracts, mattress details, service lines, installment plans, received payments, and generated-document metadata. It originally included an empty furniture-details table, which migration `202610200001_remove_unused_schema_fields` removes because furniture contracts are already identified by their contract kind and no furniture-detail fields were used. Existing order columns remain during the compatibility period.

Every historical order is backfilled into:

1. one furniture contract that preserves its existing `BASE` or `BASE/Р` number, product amount, prepayment, and installment calculation; and
2. one `BASE/У` services contract with separate delivery, assembly, and lifting lines.

The migration deliberately fails before changing data if removing `/Р` would create duplicate base order numbers, if a generated `/У` number is already occupied, or if a base number is too long for the services suffix. Historical prepayment values are treated as contractual terms and are not inserted as received payments.

Customer data is copied into a JSON snapshot for document stability. Seller snapshots remain empty until the authoritative seller-details source and templates are implemented.

## Compatibility cleanup

The compatibility period is complete. The backend writes contractual data only to furniture, services and mattress contracts. Reads retain the established flat response fields for the existing client, but derive every one of them from the contract aggregate.

Approved migration `202610180001_order_contract_cleanup` first checks every legacy furniture amount, contract number, installment calculation and service line against the corresponding aggregate. It aborts without dropping columns if any discrepancy exists. After successful reconciliation it removes the ten duplicated order columns; operational order identity, customer, delivery details, dates and optimistic-lock version remain on `orders`.

The later approved migration `202610230001_remove_order_number` removes the
now-redundant `orders.number` column and its unique constraint. The order UUID
is the operational identity, while the shared contract BASE is the only public
number.

## Payments

`contract_payments` records actual receipts. A refund is an immutable reversal linked to its original receipt. Contract and order paid totals are calculated as receipts minus refunds. Contractual required prepayment remains on `contracts` and is not evidence that money was received.

All authenticated employees may read payment history. Only administrators and
designers may record receipts: a designer records a payment for themself, while
an administrator selects an administrator or designer who received it. Only
administrators may reverse a receipt. The API and interface enforce the same
restrictions.

## Documents

`contract_documents` stores immutable revision metadata, storage references, hashes, template versions and the independent `main` or `mandatory` document kind. The original PDF iteration supported only regular furniture contracts. The current implementation has seven editable DOCX templates: mandatory, regular and installment furniture, mattress, individual and legal-entity services, and legal-entity furniture. `ОБЯЗАТЕЛЬНО К ЛЮБОМУ ДОГОВОРУ` has its own revision sequence and is not embedded in the main templates. Existing document rows are classified as `main` by migration `202610180002_contract_document_kinds`; no existing revisions are removed. For every revision, the backend reads the current DOCX, replaces its placeholders, converts it to PDF with LibreOffice Writer, and records a template version containing the DOCX content hash.

Administrators and designers may generate a PDF; every authenticated employee may download the current generated revision. Generation captures customer and seller snapshots and marks the corresponding main or mandatory document as issued. Later material edits are allowed: they clear both current-document markers and require new revisions, while previous immutable document files and metadata remain in history. Seller fields use explicit placeholders until authoritative factory details are configured. Files are stored outside the public frontend under `DOCUMENT_STORAGE_DIR`, verified by SHA-256 on download, and bind-mounted by Docker from the project directory `storage/contracts` so they remain directly accessible on the host.
