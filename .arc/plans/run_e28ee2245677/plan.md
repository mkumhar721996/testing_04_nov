summary: |
  Build the Defects list screen (route /items) end to end: a new Core API endpoint GET /defects that searches (title and description, case-insensitive), filters (status, component, owner, severity; AND-combined) and returns whole-list summary counts plus the option lists for the four filters; a migration adding the columns the list needs (description, component, severity) to the existing defects table; and a React DefectList screen built from the approved prototype (count tiles, filter bar, table, loading skeleton, empty state with Clear filters, load-error alert with Try again, row click to the Defect page at /items/:id). Search and filtering run on the server (answers the deferred "server or browser" question) so the web app only ever calls the Core API (ADR-0016, ADR-0017). Saved views, New defect and the severity scale are separate items and are left out.

scope:
  - description: |
      Migration adding list fields to the existing defects table. File `002_defect_list_fields.sql` (migrate.ts applies .sql files in name order, once each):
      ```sql
      ALTER TABLE defects
        ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS component_id uuid REFERENCES components(id),
        ADD COLUMN IF NOT EXISTS severity text;
      CREATE INDEX IF NOT EXISTS defects_status_idx ON defects (status);
      CREATE INDEX IF NOT EXISTS defects_component_idx ON defects (component_id);
      CREATE INDEX IF NOT EXISTS defects_owner_idx ON defects (owner_id);
      CREATE INDEX IF NOT EXISTS defects_severity_idx ON defects (severity);
      ```
      No CHECK on severity because the severity scale is still open. Title/description search is a plain ILIKE scan (no trigram index) at the expected volume.
    files:
      - services/api/migrations/002_defect_list_fields.sql
    rationale: |
      The defects table (001_defects.sql) has no description, component or severity, yet AC7 searches description and AC2/AC14 filter on component and severity. Indexes cover the four filter columns (answers the deferred "which fields need indexes" question).

  - description: |
      Repository contract and both implementations. Add to defect.repository.ts:
      ```ts
      export interface DefectListFilter { q?: string; status?: Status; componentId?: string; ownerId?: string; severity?: string }
      export interface DefectListItem { id: string; key: string; title: string; description: string; status: Status; severity: string | null; componentId: string | null; componentName: string | null; componentRetired: boolean; ownerId: string | null; ownerName: string | null }
      export interface DefectListResult {
        defects: DefectListItem[];
        counts: { total: number; byStatus: Record<Status, number> };
        facets: { components: { id: string; name: string; retired: boolean }[]; owners: { id: string; name: string }[]; severities: string[] };
      }
      // DefectRepository gains:
      list(filter: DefectListFilter): Promise<DefectListResult>;
      ```
      PgDefectRepository.list builds one parameterised WHERE (AND of the given filters; q is matched with `(d.title ILIKE $n OR d.description ILIKE $n)` after escaping `\`, `%`, `_`), LEFT JOINs components for name/retired, orders by `d.created_at DESC, d.id`, and runs separate unfiltered queries for counts (GROUP BY status; counts show the whole list, as the design assumes) and facets (all components incl. retired; distinct non-null owners; distinct non-null severities). InMemoryDefectRepository gets the same behaviour, `seed()` accepts description/componentId/severity, and a `seedComponent({id,name,retired})` helper.
    files:
      - services/api/src/defects/defect.repository.ts
      - services/api/src/defects/pg-defect.repository.ts
      - services/api/src/defects/in-memory-defect.repository.ts
    rationale: |
      Server-side search/filter keeps the browser from downloading every defect and keeps all database access in the Core API (ADR-0017). Mirrors the existing repository/fake pair. status-move.service.ts (the other user of DEFECT_REPOSITORY) is unchanged: the change only adds a `list` method and optional seed fields, and findById/moveStatus/comment methods and DefectRecord are untouched.

  - description: |
      DefectListService and the GET /defects route. New `defect-list.service.ts`:
      ```ts
      @Injectable() export class DefectListService {
        constructor(@Inject(DEFECT_REPOSITORY) private readonly repo: DefectRepository) {}
        list(query: Record<string, unknown>): Promise<DefectListResult>  // trims q; 400 on unknown status or non-string/array params; blank values mean "no filter"
      }
      ```
      Controller: `@Get() list(@Query() query: Record<string, unknown>) { return this.lists.list(query); }` declared BEFORE `@Get(':id')`, behind the existing ActorGuard. Register DefectListService in DefectsModule. The controller's constructor gains the service, so its spec's `Reflect.defineMetadata('design:paramtypes', ...)` lines (vitest does not emit decorator metadata) must list both services.
    files:
      - services/api/src/defects/defect-list.service.ts
      - services/api/src/defects/defects.controller.ts
      - services/api/src/defects/defects.module.ts
    rationale: |
      Same layering as StatusMoveService. app.module.ts imports DefectsModule and stays unchanged: the module only gains a provider and a route. Invalid input is refused with 400 rather than silently ignored, like the status-move route.

  - description: |
      Web API client: add to apps/web/src/api/defects.ts the types `DefectListItem`, `DefectListResult` (same shape as above, camelCase JSON) and
      ```ts
      export interface DefectListQuery { q: string; status: string; componentId: string; ownerId: string; severity: string }
      export async function listDefects(query: DefectListQuery): Promise<DefectListResult>  // GET /defects?..., omits blank params, throws on non-2xx
      ```
      using the file's existing `apiFetch` and `url()` helpers.
    files:
      - apps/web/src/api/defects.ts
    rationale: |
      Defect calls already live here; the Defect page uses this same base URL and auth fetch. DefectPage.tsx (uses getDefect) is unchanged: the file only gains new exports and existing ones are not modified.

  - description: |
      DefectList screen, from the approved prototype's "Defects" screen. Files: `useDefectList.ts` (holds the query state, refetches on every change, ignores a response that is no longer the latest request, exposes phase loading | error | ready and `retry`) and `DefectList.tsx` (props `{ onOpen?: (id: string) => void }`, default `window.location.assign('/items/' + encodeURIComponent(id))`). Layout as in the prototype, top to bottom inside AppShell (existing component, apps/web/src/components/AppShell.tsx; no new shared component):
      - Heading "Defects" (h1) in `.head-row`.
      - Count group (`role="group"`, `aria-label="Defect counts"`): `.card.count-tile` "Total defects" (`.total`) plus one tile per status (New, Triaged, In progress, Resolved, Verified, Closed, Rejected) from `counts`. Counts always cover the whole list.
      - `.filter-bar` (`role="search"`): four `.field` + `select.input` labelled Status, Component, Owner, Severity (first option "<Label>: all"), `.field.search` with `input.input type="search"` labelled "Search defects", placeholder "Title or description". Component options are `facets.components`, retired ones text "Name (retired)"; status options are the seven statuses; owner and severity options come from `facets`. A `.btn.btn-ghost` "Clear filters" shows in the bar only while a search or filter is applied.
      - Result note `<p role="status" aria-live="polite">` "Showing N of T defects".
      - Table `.list-wrap` > `table.defects` with columns Defect (id `.defect-id` = key, title as `a.defect-link` with href `/items/:id`, description `.snippet`), Component (with "(retired)"), Owner, Severity (`.badge`; `badge-danger` for Critical, `badge-warning` for Major as in the prototype), Status (`.badge`). Whole row is clickable and calls `onOpen(id)`; the link inside is the keyboard path.
      - Empty (no match, from the server): `.empty-state` "No defects match these filters" / "Nothing matches the search and filters you set. Clear them to see all defects." with one `.btn.btn-primary` "Clear filters".
      - Error: `.alert.alert-danger role="alert"` "The defects could not be loaded. Check your connection, then try again." and `.btn.btn-primary` "Try again" (re-runs the same request; on success the list shows).
      - Loading: `.list-wrap role="status" aria-label="Loading defects"` with three `.skel-row` of `.skeleton`s.
      Below 768px the table collapses to stacked rows with `data-label` prefixes, as in the prototype's media query.
    files:
      - apps/web/src/features/defects/DefectList.tsx
      - apps/web/src/features/defects/useDefectList.ts
    rationale: |
      Implements AC1-AC14 in the UI. The prototype's toast stubs for Defect/Saved views/New defect are prototype shortcuts, not carried over: the row opens the real Defect page, which already exists (DefectPage at /items/:id).

  - description: |
      Styling and token loading. The app already loads the tokens and design-system component classes: apps/web/src/index.css lines 1-2 (and again 4-5) import `design-system/tokens.css` and `design-system/prototype-utils.css`, which define `.btn*`, `.field`, `.input`, `.card`, `.badge*`, `.alert*`, `.empty-state`, `.skeleton`, `.toast`, `.stack`. Add `apps/web/src/styles/defect-list.css` (imported in index.css next to defect.css) defining only the prototype-local classes, on tokens only (same pattern as styles/defect.css): `.head-row`, `.counts`, `.count-tile` (+ `.num`, `.total`), `.filter-bar`, `.result-note`, `.list-wrap`, `table.defects`, `.defect-link`, `.snippet`, `.defect-id`, `.skel-row`, `.state-pad`, and the max-width 767px stacked-row rules. Tokens used: --space-1/2/3, --font-size-xl, --font-size-sm, --font-weight-bold, --font-weight-medium, --line-height-base, --color-primary, --border-width, --border-width-strong, --color-surface, --color-border, --color-bg-subtle, --color-fg-muted, --radius-md, --control-height-sm, --touch-target-min, --font-family-mono, --skeleton-height. No colour or pixel literals (the 767px media-query breakpoint is the prototype's, as in defect.css).
    files:
      - apps/web/src/styles/defect-list.css
      - apps/web/src/index.css
    rationale: |
      UI guidelines: tokens only, table for comparable records, `.empty-state` with one primary button, `.alert` for a problem that stays, `.skeleton` for loading, `.badge` for status.

  - description: |
      Route. In App.tsx add `const isDefectListPath = (p: string) => /^\/items\/?$/.test(p);` and, in `Shell`'s content chain before the `id` branch, `else if (isDefectListPath(window.location.pathname)) content = <DefectList />;`. The `/items/:id` branch is unchanged.
    files:
      - apps/web/src/App.tsx
    rationale: |
      The app has no router; paths are read from window.location (defectIdFromPath, isComponentSettingsPath). /items is the parent of the existing /items/:id.

tests:
  - |
    API unit, defect-list.service.spec.ts (in-memory repo), written first. AC1/AC7 search and AC10 combination:
    ```ts
    repo.seed({ status: 'New', title: 'Login loop', description: '' });
    repo.seed({ status: 'Triaged', title: 'Typo', description: 'Users hit the login page' });
    repo.seed({ status: 'Triaged', title: 'Checkout total', description: 'coupon' });
    expect((await svc.list({ q: 'login' })).defects.map(d => d.title)).toEqual(expect.arrayContaining(['Login loop', 'Typo']));
    expect((await svc.list({ q: 'LOGIN' })).defects).toHaveLength(2);           // case-insensitive
    expect((await svc.list({ q: 'login', status: 'New' })).defects.map(d => d.title)).toEqual(['Login loop']); // AC10
    ```
  - |
    API unit, filters (AC2): one test per filter, e.g.
    ```ts
    expect((await svc.list({ componentId: compA })).defects.every(d => d.componentId === compA)).toBe(true);
    expect((await svc.list({ ownerId: 'u1' })).defects).toHaveLength(1);
    expect((await svc.list({ severity: 'Major' })).defects).toHaveLength(2);
    expect((await svc.list({ status: 'Bogus' }).catch(e => e.getStatus()))).toBe(400);
    ```
    plus a search for `100%` / `a_b` does not act as a wildcard.
  - |
    API unit, counts (AC8, AC9): seed 2 New and 3 Triaged, then
    ```ts
    const r = await svc.list({});
    expect(r.counts.total).toBe(5);
    expect(r.counts.byStatus).toMatchObject({ New: 2, Triaged: 3, Closed: 0 });
    expect((await svc.list({ status: 'New' })).counts.total).toBe(5); // counts ignore filters
    ```
  - |
    API unit, facets (AC14): seed a retired component referenced by a defect and an active one:
    ```ts
    expect((await svc.list({})).facets.components).toContainEqual({ id: retiredId, name: 'Legacy importer', retired: true });
    ```
  - |
    API controller spec (extend defects.controller.spec.ts): `GET /defects?q=login` returns 200 with `defects` and `counts` when AUTH_DEV_ACTOR=true; returns 401 without it; `GET /defects?status=Bogus` returns 400; `GET /defects/:id` still resolves (route order).
  - |
    API e2e (Playwright API testing, test/e2e/defect-list.spec.ts, real Postgres): insert defects with description/component/severity; `request.get('/defects?q=login')` lists only the matches (AC1, AC7); filters and AND combination (AC2, AC10); counts (AC8, AC9); a retired component appears in `facets.components` with `retired: true` (AC14); migration test: a defect inserted with only (key, title) before/after 002 is still returned by the list with `description` '' and null component/severity, and `migrate(pool)` a second time returns [].
  - |
    Web unit, DefectList.test.tsx (vitest + Testing Library, `listDefects` mocked), written first. AC1/AC7/AC10 request the server with the typed value:
    ```ts
    await user.type(screen.getByLabelText('Search defects'), 'login');
    expect(listDefects).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'login' }));
    await user.selectOptions(screen.getByLabelText('Status'), 'New');
    expect(listDefects).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'login', status: 'New' }));
    expect(await screen.findByText('Login loop on Safari')).toBeInTheDocument();
    expect(screen.queryByText('Checkout total wrong after coupon')).not.toBeInTheDocument();
    ```
  - |
    Web unit, AC2: for each of Status, Component, Owner, Severity, selecting a value calls `listDefects` with that field set and the response rows are rendered.
  - |
    Web unit, AC3: after setting a filter and a search, pressing the button named "Clear filters" resets all four selects to "all" and the search box to "", calls `listDefects` with all-blank values, and shows the full list.
  - |
    Web unit, AC4/AC11: `listDefects` resolves `{ defects: [] ... }` with a filter set: `expect(await screen.findByText('No defects match these filters')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();`
  - |
    Web unit, AC5/AC12/AC13: first call rejects: `expect(await screen.findByRole('alert')).toHaveTextContent('The defects could not be loaded')` and `getByRole('button', { name: 'Try again' })`; second call resolves; after `await user.click(...)` the rows are listed and the alert is gone.
  - |
    Web unit, AC6: `render(<DefectList onOpen={onOpen} />)`, `await user.click(screen.getByText('Login loop on Safari'))`, `expect(onOpen).toHaveBeenCalledWith('d-1')`; the title link has `href="/items/d-1"`.
  - |
    Web unit, AC8/AC9: with `counts: { total: 5, byStatus: { New: 2, Triaged: 3, ... } }` the "Total defects" tile shows 5, the "New" tile 2 and the "Triaged" tile 3 (queried within the `group` named "Defect counts"); the counts stay unchanged after a filter response.
  - |
    Web unit, AC14: `expect(screen.getByRole('option', { name: 'Legacy importer (retired)' })).toBeInTheDocument()` in the Component select; the loading state shows `getByRole('status', { name: 'Loading defects' })` before data resolves; a slow earlier response never overwrites a later one.
  - |
    Web App.test.tsx: with the path set to /items and a signed-in session, the Defects heading is rendered; /items/d-1 still renders the Defect page.
  - |
    Web e2e (Playwright, apps/web/e2e/defect-list.spec.ts, API stubbed at the network edge like defect-status.spec.ts): open /items, type "login" and see only the matching row, pick a status, press Clear filters, click a row and land on /items/<id>; a failing first GET /defects shows the alert, Try again then lists defects.

assumptions_or_open_questions:
  - |
    Paging: no acceptance criterion asks for it and the design shows one unpaged table, so GET /defects returns every matching defect. Defect volume and response-time targets are an open project-wide question (ADR-0007 only gives ~500 users / ~100 concurrent). If the list can reach thousands of rows, add cursor paging in a follow-up. Note the "Showing N of T defects" note and the counts would then need to come from the server.
  - |
    Severity scale is explicitly open in the story. The severity column is free text (no CHECK) and the severity filter lists the distinct values present in the data, so no scale is hardcoded. The prototype's Critical/Major/Minor are sample values only. The badge colour mapping (Critical danger, Major warning) is taken from the prototype and may need revisiting once the scale is decided.
  - |
    Nothing in the code yet sets description, component or severity on a defect (there is no create-defect endpoint; New defect is another item). Existing rows get description '' and null component and severity, so they appear in the list with blank cells and match no component or severity filter. The component and severity of a defect must be set by the New defect work.
  - |
    Nav entry: the web app's nav is role-driven (features/auth/nav.ts: Search, Cart, Orders) and the prototype's "Items" sidebar section does not exist in it. The list is reachable at /items without a nav entry (as /settings/components is today). Adding the Items entry is left out. Say if it should be added here.
  - |
    Scoping by Distributor or Organization (ADR-0031) is not applied: the existing defect routes (ActorGuard, a dev-only actor) carry no such scope, so the list matches them. Authentication itself is still the dev actor stub (current-actor.ts) until the Entra ID work lands, so GET /defects answers 401 outside AUTH_DEV_ACTOR.
  - |
    Retention, backup and recovery of defects, comments and status history are open project-wide questions and do not affect this read-only list.

decisions:
  - decision: Run search and filtering on the server in GET /defects.
    rationale: The web app may call only the Core API and all database access lives there, and server-side filtering avoids shipping the whole list to the browser.
    alternatives:
      - Fetch all defects once and filter in the browser
    durable: true
    evidence:
      - services/api/src/defects/defects.controller.ts
      - services/api/src/defects/pg-defect.repository.ts
    scope: api
    status: follows
    follows_adr:
      - ADR-0016
      - ADR-0017
  - decision: Return the filter option lists (components including retired, owners, severities) and whole-list status counts in the same GET /defects response.
    rationale: One request renders the whole screen, the options always match the data, and the retired-component marking (AC14) needs the component status that the web app cannot read without another call.
    alternatives:
      - Separate calls to /components and a counts endpoint
    durable: true
    evidence:
      - services/api/src/defects/defect.repository.ts
    scope: api
    status: proposed
  - decision: Filters combine with AND, search is a case-insensitive substring match on title and description, and counts ignore the applied search and filters.
    rationale: Matches the approved prototype's assumptions and AC10.
    alternatives:
      - Counts that follow the filters
    durable: false
    evidence: []
    scope: project-wide
    status: proposed
  - decision: Open a defect from the list with window.location.assign to /items/:id through an overridable onOpen prop.
    rationale: The app has no router and reads the path from window.location, so a full navigation is the existing convention; the prop keeps the row-click testable.
    alternatives:
      - Install a router
    durable: false
    evidence:
      - apps/web/src/App.tsx
    scope: web
    status: proposed
  - decision: Add component, severity and description to defects through a new numbered migration, with no CHECK on severity.
    rationale: Schema changes go only through versioned migrations owned by the Core API, and the severity scale is still open.
    alternatives:
      - Constrain severity to Critical, Major, Minor now
    durable: true
    evidence:
      - services/api/src/database/migrate.ts
    scope: api
    status: follows
    follows_adr:
      - ADR-0034

open_questions: []

estimated_points: 5

package_dependencies: []

notes: |
  ### Data & rollout
  - **Existing data**: `002_defect_list_fields.sql` only adds columns. `description` is NOT NULL DEFAULT '' (existing rows get ''), `component_id` and `severity` are nullable, so every existing defect stays readable, listed and openable. The new foreign key on component_id is nullable so it constrains no old row.
  - **Backfill / seed**: none needed. Old rows simply have no component or severity. The migration uses IF NOT EXISTS and migrate.ts records it, so re-running is safe.
  - **Settings**: none.
  - **Provisioning**: none (the components table exists from 001_components.sql).
  - **Order and rollback**: run the migration (`pnpm exec tsx src/database/migrate.ts` style, as migrate.ts's own entry point) before the new API code reads the columns; the new web code only calls the new endpoint. Rollback: the columns and indexes are additive and can stay in place with old code; to remove them, drop the four indexes and the three columns.

  Prototype reading: the approved Defects screen (design-handoff.html) has states default, empty, error and loading. The design pack has no component annotations (0 of 23 elements), so components were mapped by hand to the prototype's own classes, all defined in design-system/prototype-utils.css except the layout classes listed above. Prototype items deliberately NOT built: New defect button and Saved views button (separate items), and the toast stubs. One conflict to note: the prototype fills the empty state client-side while also showing a separate "empty" state; both use the same copy, and this plan renders one empty state from the server result. The Clear filters button in the filter bar (while any filter is applied) is the prototype's own addition and is built.

  ```mermaid
  flowchart TD
    App[apps/web App.tsx: /items route]:::touched --> DL[DefectList.tsx + useDefectList.ts]:::touched
    DL --> WA[api/defects.ts listDefects]:::touched
    DL --> Shell[AppShell.tsx]
    WA -->|GET /defects| Ctl[defects.controller.ts]:::touched
    Ctl --> LS[defect-list.service.ts]:::touched
    LS --> Repo[defect.repository.ts interface]:::touched
    Repo --> Pg[pg-defect.repository.ts]:::touched
    Repo --> Mem[in-memory-defect.repository.ts]:::touched
    Pg --> Mig[002_defect_list_fields.sql]:::touched
    Pg --> Comp[components table 001_components.sql]
    classDef touched fill:#f96,color:#000
  ```

  A first-load note for the implementer: the tests for DefectsController declare constructor metadata by hand, so extend that array when the service is added.

review_focus: |
  IN: GET /defects (server-side search, four filters, whole-list counts, filter facets), the additive migration 002, and the DefectList screen at /items with its loading, empty and error states and row click. OUT: Saved views, New defect, the severity scale, paging, nav entry, authentication beyond the existing dev actor. Riskiest area: the Pg list query (parameter numbering, LIKE escaping, JOIN on components) and keeping stale responses from overwriting newer ones in useDefectList. Deliberate choices: counts and facets ignore filters, severity is unconstrained free text, and rows open through window.location because the app has no router.
