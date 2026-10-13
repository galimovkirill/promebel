# Contract templates

`furniture-contract.docx` is the editable standard furniture-contract template
derived from the `Договор` worksheet in `Копия HSSL 2109.xlsx`. The source XLSX
is not required at application runtime. The backend reads this DOCX for every
new document revision, replaces its placeholders, and converts the result to
PDF with LibreOffice Writer. In the Docker development stack, saved template
changes are therefore used by the next generation request without rebuilding
the image. Already generated PDF revisions remain unchanged.

The template uses these placeholders, each stored as a single Word text run:

- `{{ contract_number }}`
- `{{ contract_date }}`
- `{{ production_days }}`
- `{{ total_amount }}`
- `{{ prepayment }}`
- `{{ balance }}`
- `{{ customer_full_name }}`
- `{{ customer_passport_number }}`
- `{{ customer_passport_issued_by }}`
- `{{ customer_phone_number }}`
- `{{ customer_email }}`
- `{{ customer_address }}`
- `{{ seller_legal_name }}`
- `{{ seller_director_name }}`
- `{{ seller_authority }}`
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

`legal-furniture-contract.docx` and `legal-services-contract.docx` are the
legal-entity templates derived from the `ЮР. договор` and `ЮР. услуги`
worksheets. In addition to the seller placeholders above, they use the legal
customer placeholders `customer_legal_name`, `customer_inn`, `customer_kpp`,
`customer_ogrn`, `customer_bik`, `customer_settlement_account`,
`customer_bank_name`, and `customer_director_name`. The furniture template also
uses `prepayment_percent`; the services template uses
`furniture_contract_number`, `delivery_amount`, `assembly_amount`, and
`lifting_amount`.

Regenerate either legal template with:

```sh
python3 scripts/generate-legal-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  furniture
python3 scripts/generate-legal-contract-docx.py SOURCE.xlsx OUTPUT.docx \
  services
```
