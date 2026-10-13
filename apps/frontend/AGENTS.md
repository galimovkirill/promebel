# Frontend and browser-check rules

Applies to frontend changes and related browser checks. Read the feature guide linked from the root `AGENTS.md` only for affected features.

- The CRM interface must be in Russian. Apply this rule to every new screen and every change to existing UI.
- Write navigation, headings, buttons, field labels, hints, validation messages, errors, notifications, empty/loading states and accessibility labels in Russian.
- Configure UI libraries for Russian and format displayed dates and numbers with the `ru-RU` locale, regardless of the browser's language.
- The product has no alternate interface languages. Keep locale constants and formatting helpers lightweight; do not add a runtime i18n provider or translation catalog.
- Translate errors before displaying them; never show raw English server or browser error messages to users.
- Keep code identifiers, API fields, role values (`admin`, `designer`) and routes stable. Display Russian role labels in the UI. Preserve user-entered names, email addresses and other data as supplied.
- Update browser checks alongside UI changes and verify Russian labels and important error states.
- Make edits with precise component/field context and review the affected layout; do not replace shared values without checking every match.
- For small isolated UI changes, select relevant existing/updated tests with `pnpm verify:ui --grep "actual affected test names"` on desktop and mobile, then inspect affected screenshots. A successful focused run is sufficient. Use the full suite only for the broader scope defined in [workflow](../../docs/workflow.md).
