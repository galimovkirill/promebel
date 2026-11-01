# UI verification

For a small isolated behavior with matching coverage, run the actual affected
browser-test title on desktop and mobile:

```sh
make verify GREP="assembly"
```

Run full `make verify` for authentication, permissions, routing, shared
application state or providers, shared API infrastructure, common layout/UI
libraries, unclear coverage, or evidence of wider impact. Do not run it solely
for ceremony.

Both commands run frontend and UI-fixture type checks, lint, formatting and
tooling safeguards in parallel, then run Playwright with two workers. `GREP`
filters browser cases only. Every case has isolated in-memory API fixtures;
unexpected calls fail, and no backend, PostgreSQL, migration or database fixture
is started. Database environment variables are removed from child processes.

Successful checks print compact one-line results. A failed check prints its
captured diagnostics. After a browser-only failure, rerun the affected cases
without repeating successful static checks:

```sh
pnpm test:ui --grep "compact actions"
pnpm test:ui --project desktop --grep "compact actions"
```

The initial verification keeps both viewports enabled. After it passes, open
`test-results/ui/artifacts.md` and inspect only the listed affected screenshots
for layout, clipping, control visibility, Russian text, errors and accessible
labels. Use full-page images for layout-wide changes and element crops for
localized states. A passing test without the required visual review is
incomplete.

The browser runs use an English locale and a non-Moscow timezone. The fixture
suite covers all employee roles and rejects unexpected API calls. Feature
guides define the business states that each focused run must cover. Installed
Google Chrome is detected automatically on macOS; `PLAYWRIGHT_CHANNEL` selects
another installed channel.
