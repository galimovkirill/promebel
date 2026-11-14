# Placeholder catalog and editable seller details

Status: database schema changes, demo-data source updates and disposable
`make verify SCOPE=db` / `make verify SCOPE=api` explicitly approved by the user.
Working-database migration/reset/deployment is excluded.

## Behavior

Keep the «Шаблоны» tab and expose all placeholders on «Плейсхолдеры».
Separate automatic contract/customer values, editable company details and
custom shared values. System keys and all existing DOCX references remain
stable. Custom keys remain immutable after creation. Used custom placeholders
cannot be deleted. Existing generated PDFs remain unchanged.

## Proposed database scope

Add eight nullable columns to the existing singleton `factory_settings`:

| Prisma field               | SQL column                   | Type          |
| -------------------------- | ---------------------------- | ------------- |
| sellerInnKpp               | seller_inn_kpp               | VARCHAR(255)  |
| sellerOgrn                 | seller_ogrn                  | VARCHAR(255)  |
| sellerBik                  | seller_bik                   | VARCHAR(255)  |
| sellerCorrespondentAccount | seller_correspondent_account | VARCHAR(255)  |
| sellerSettlementAccount    | seller_settlement_account    | VARCHAR(255)  |
| sellerBankName             | seller_bank_name             | VARCHAR(255)  |
| sellerLegalAddress         | seller_legal_address         | VARCHAR(1000) |
| sellerPhoneNumbers         | seller_phone_numbers         | VARCHAR(255)  |

No new tables, indexes or relationships; no deletion, inferred backfill or
rewriting of existing contracts, seller snapshots, document revisions or files.
Existing settings receive NULL for these columns. Adding columns briefly locks
the settings table; apply the migration before starting the updated backend.

Extend the existing admin-only seller-settings API and optimistic version
check. Omitted new fields preserve stored values. Blank optional values become
NULL; no new formatting constraints are imposed on historical data. New PDF
generation and checks use configured company details, falling back to existing
contract seller snapshots for unset legacy values. Saved revisions stay fixed.
Catalog values and test-document rendering use the same configured source.

Update demo reset to seed representative seller details and consistent seller
snapshots. No table deletion-order or maintenance mapping changes are needed.
These are source changes only; do not reset or seed the working database.

## Verification scope requested

Run non-database build/static, backend HTTP tests with in-memory persistence,
and focused desktop/mobile browser tests with screenshot review. Additionally,
run `make verify SCOPE=db` and `make verify SCOPE=api` only against their
disposable PostgreSQL targets, including the existing repeat reset/seed checks.
No working-database migration, deployment, reset or seed is included.

## Implementation and verification

Implemented the complete searchable catalog with group filtering, read-only
system placeholders, custom shared values and editable company details. All
existing placeholder identifiers remain unchanged. Company values share one
mapping across the catalog, preview, checks and new PDF generation; existing
snapshots remain the fallback for unset legacy details. Admin-only UI/API
enforcement and optimistic settings versions are retained. OpenAPI and frontend
API types were regenerated from backend DTOs.

- `make verify SCOPE=db`: passed on disposable `promebel_test`, including schema
  agreement and 12 historical migration tests. The new regression checks NULL
  defaults and unchanged settings/document snapshots.
- `make verify SCOPE=api`: passed on a separate disposable `promebel_test`,
  including non-database controller tests, 68 database-backed tests, and two
  demo reset/seed cycles with authenticated representative reads.
- Backend build, backend/frontend type checks, ESLint, Prettier and tooling
  safeguards passed. Focused browser verification covers the catalog, custom
  values, seller persistence/error/conflict handling, permissions, template
  preview/publication and history on desktop/mobile. The seller form keeps save
  controls visible while fields scroll.
- Working-database migration, reset, seed and deployment were not performed.

Final UI verification:

```sh
make verify GREP="seller settings edit|contract variables|contract settings stay compact"
```

All six matched desktop/mobile cases and all static/tooling checks passed.
The broader 34-case templates/settings run passed 32 cases and exposed hidden
save controls in the expanded seller form. After fixing that layout, both
seller cases passed on a direct rerun and again in the final six-case run.
Desktop (1280×720) and mobile (390×844) screenshots were inspected for the
catalog, automatic entries, persisted BIK and seller form. Save/cancel controls
remain visible while fields scroll. No horizontal layout overflow was observed.

The backend in-memory HTTP tests passed with
`node scripts/verify-backend.mjs --skip-build` after the backend build. The API
scope subsequently rebuilt, regenerated OpenAPI/types and reran those tests
successfully as part of its approved disposable-database verification.

## Review correction PRW-001

The mandatory-contract renderer now receives the same resolved seller as
preflight and the other contract renderers. Production generation and template
preview both include the common seller values, preserving configured value →
legacy snapshot → printable placeholder precedence. Clearing optional company
settings after publishing a mandatory template no longer causes missing-key
errors. No schema, HTTP API or permission change is part of this correction.

Added a non-database regression in `contract-templates.test.cjs` using the real
template preparation, preview, activation, preflight and document-generation
services with in-memory persistence and the existing fake PDF converter. It
checks all eight optional fields, configured-value precedence, the
publish/clear/generate sequence, legacy fallback, printable blanks and unchanged
prior variable snapshots. It also previews the template with unset settings.

`make verify SCOPE=backend` first reproduced the missing-key failure on the
original renderer, then passed all 29 tests after the correction. The test
exercises real DOCX filling and revision variable construction; it does not
claim production LibreOffice layout or PostgreSQL behavior. No database check,
working-database mutation or deployment was performed for this correction.
