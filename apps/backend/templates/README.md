# Contract templates

The editable DOCX templates are derived from the corresponding worksheets in
`Копия HSSL 2109.xlsx`. The source XLSX is not required at application runtime.
The backend reads the selected DOCX for every new document revision, replaces
its placeholders, and converts the result to PDF with LibreOffice Writer. In
the Docker development stack, saved bundled template changes are used by the
next generation request without rebuilding the image unless an administrator
has uploaded a replacement. Activated managed templates take priority; older uploaded replacements remain
the fallback when no managed version exists. Files persist in
`storage/contract-templates`; see [template management](../../../docs/settings.md#шаблоны-договоров).
Already generated PDF revisions remain unchanged. The seven supported types
are fixed in `src/modules/documents/contract-templates.ts`; introducing a new
type also requires renderer and contract-generation code changes.

`production_days` is stored on the order and defaults to 25 working days. The
standard, installment, and legal-entity furniture templates use that saved
value when a new PDF revision is generated.

Available runtime templates:

- `furniture-contract.docx` — `Договор`;
- `installment-furniture-contract.docx` — `РАССРОЧКА`;
- `legal-furniture-contract.docx` — `ЮР. договор`;
- `mattress-contract.docx` — `Матрас`;
- `services-contract.docx` — `Услуги`;
- `legal-services-contract.docx` — `ЮР. услуги`;
- `mandatory-contract.docx` — `ОБЯЗАТЕЛЬНО К ЛЮБОМУ ДОГОВОРУ`.

The mandatory document is generated, versioned and downloaded separately. It
has an independent revision sequence and is not embedded into any other
contract template.

The template uses these placeholders, each stored as a single Word text run:

- `{{ contract_number }}`
- `{{ contract_date }}`
- `{{ production_days }}`
- `{{ total_amount }}`
- `{{ prepayment }}`
- `{{ balance }}`
- `{{ customer_full_name }}`
- `{{ customer_display_name }}`
- `{{ customer_passport_number }}`
- `{{ customer_passport_issued_by }}`
- `{{ customer_phone_number }}`
- `{{ customer_email }}`
- `{{ customer_address }}`
- `{{ seller_legal_name }}`
- `{{ seller_director_name }}`
- `{{ seller_inn_kpp }}`
- `{{ seller_ogrn }}`
- `{{ seller_bik }}`
- `{{ seller_correspondent_account }}`
- `{{ seller_settlement_account }}`
- `{{ seller_bank_name }}`
- `{{ seller_legal_address }}`
- `{{ seller_phone_numbers }}`

Regenerate the file with:

```sh
python3 scripts/generate-furniture-contract-docx.py SOURCE.xlsx \
  apps/backend/templates/furniture-contract.docx
```

The generator requires `openpyxl`. It reads the workbook but does not modify it.
Running it overwrites the DOCX output, so do not run it after making manual Word
edits unless you intend to recreate the template from the spreadsheet.

Regenerate the installment, mattress, or individual-services templates with:

```sh
python3 scripts/generate-additional-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  installment
python3 scripts/generate-additional-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  mattress
python3 scripts/generate-additional-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  services
python3 scripts/generate-additional-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  mandatory
```

The additional placeholders cover the installment period, amount, monthly
payment and schedule; mattress series, size, cover, quantity and unit price;
and delivery and assembly values for services. Lifting is informational order
data and is not printed or included in contract totals. The mandatory
template uses the base contract number, date, customer name and amount.

`legal-furniture-contract.docx` and `legal-services-contract.docx` are the
legal-entity templates derived from the `ЮР. договор` and `ЮР. услуги`
worksheets. In addition to the seller placeholders above, they use the legal
customer placeholders `customer_legal_name`, `customer_inn`, `customer_kpp`,
`customer_ogrn`, `customer_bik`, `customer_settlement_account`,
`customer_bank_name`, and `customer_director_name`. The furniture template also
uses `prepayment_percent`; the services template uses
`furniture_contract_number`, `delivery_amount`, and `assembly_amount`.

Regenerate either legal template with:

```sh
python3 scripts/generate-legal-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  furniture
python3 scripts/generate-legal-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  services
```

Custom settings use stable `{{custom_...}}` scalar placeholders. Administrators
manage their catalog and test candidate templates before activation. New PDF
revisions retain resolved values; the existing template hash identifies the
exact DOCX bytes used. See the linked settings workflow for the API and storage.
