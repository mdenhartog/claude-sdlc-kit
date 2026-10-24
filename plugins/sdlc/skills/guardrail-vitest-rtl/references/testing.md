# guardrail-vitest-rtl — testing

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Vitest Configuration (`vite.config.ts`)

```ts
/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      exclude: ['src/test/**', 'src/main.tsx', 'src/vite-env.d.ts'],
    },
  },
});
```

## Test Setup (`src/test/setup.ts`)

```ts
import '@testing-library/jest-dom';
// Global mock: IntersectionObserver (used by many UI libs)
globalThis.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));
// Global mock: ResizeObserver
globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));
```

---

## Test File Structure

Every component test file MUST cover these categories:

1. **Render** — does it mount without crashing?
2. **Happy path** — correct UI output for typical valid data
3. **Loading state** — skeleton/spinner shown when `isLoading`
4. **Error state** — error message shown when `isError`
5. **Empty state** — graceful empty list/no-data rendering
6. **User interaction** — clicks, keyboard, form input
7. **Edge cases** — boundary values, extreme strings, null/undefined
8. **Accessibility** — correct roles, labels, keyboard nav

---

## Test Factory (`src/test/factories/{domain}.factory.ts`)

```ts
import type { User } from '@/api/users/users.types';

let counter = 0;

export function buildUser(overrides: Partial<User> = {}): User {
  counter += 1;
  return {
    id: `user-${counter}`,
    email: `user${counter}@example.com`,
    fullName: `Test User ${counter}`,
    role: 'client',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export function buildUsers(count: number, overrides: Partial<User> = {}): User[] {
  return Array.from({ length: count }, () => buildUser(overrides));
}
```

---

## Component Test — Full Example

```tsx
// src/components/UserCard/UserCard.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserCard } from './UserCard';
import { buildUser } from '@/test/factories/users.factory';

describe('UserCard', () => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // 1. Render
  it('renders without crashing', () => {
    const user = buildUser();
    render(<UserCard user={user} onEdit={onEdit} onDelete={onDelete} />);
    expect(screen.getByRole('article')).toBeInTheDocument();
  });

  // 2. Happy path
  it('displays user name and email', () => {
    const user = buildUser({ fullName: 'Ada Lovelace', email: 'ada@example.com' });
    render(<UserCard user={user} onEdit={onEdit} onDelete={onDelete} />);
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
  });

  // 3. Interaction — edit
  it('calls onEdit with the user when Edit is clicked', async () => {
    const ue = userEvent.setup();
    const user = buildUser();
    render(<UserCard user={user} onEdit={onEdit} onDelete={onDelete} />);
    await ue.click(screen.getByRole('button', { name: /edit/i }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onEdit).toHaveBeenCalledWith(user);
  });

  // 4. Interaction — delete
  it('calls onDelete with user id when Delete is clicked', async () => {
    const ue = userEvent.setup();
    const user = buildUser({ id: 'u-42' });
    render(<UserCard user={user} onEdit={onEdit} onDelete={onDelete} />);
    await ue.click(screen.getByRole('button', { name: /delete/i }));
    expect(onDelete).toHaveBeenCalledWith('u-42');
  });

  // 5. Keyboard accessibility
  it('edit button is reachable and activatable by keyboard', async () => {
    const ue = userEvent.setup();
    const user = buildUser();
    render(<UserCard user={user} onEdit={onEdit} onDelete={onDelete} />);
    const editBtn = screen.getByRole('button', { name: /edit/i });
    editBtn.focus();
    await ue.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledOnce();
  });

  // 6. Accessibility — aria-label present
  it('buttons have accessible labels', () => {
    const user = buildUser({ fullName: 'Alan Turing' });
    render(<UserCard user={user} onEdit={onEdit} onDelete={onDelete} />);
    expect(screen.getByRole('button', { name: 'Edit Alan Turing' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete Alan Turing' })).toBeInTheDocument();
  });

  // 7. Edge case — very long name does not break layout
  it('renders without overflow for very long names', () => {
    const user = buildUser({ fullName: 'A'.repeat(200) });
    render(<UserCard user={user} onEdit={onEdit} onDelete={onDelete} />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
  });
});
```

---

## Hook Test — Full Example

```ts
// src/hooks/useDisclosure.test.ts
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { useDisclosure } from './useDisclosure';

describe('useDisclosure', () => {
  it('initialises closed by default', () => {
    const { result } = renderHook(() => useDisclosure());
    expect(result.current.isOpen).toBe(false);
  });

  it('initialises open when initial=true', () => {
    const { result } = renderHook(() => useDisclosure(true));
    expect(result.current.isOpen).toBe(true);
  });

  it('open() sets isOpen to true', () => {
    const { result } = renderHook(() => useDisclosure());
    act(() => result.current.open());
    expect(result.current.isOpen).toBe(true);
  });

  it('close() sets isOpen to false', () => {
    const { result } = renderHook(() => useDisclosure(true));
    act(() => result.current.close());
    expect(result.current.isOpen).toBe(false);
  });

  it('toggle() flips the state', () => {
    const { result } = renderHook(() => useDisclosure());
    act(() => result.current.toggle());
    expect(result.current.isOpen).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.isOpen).toBe(false);
  });
});
```

---

## Mocking a Module That Mixes an I/O Client with Pure Helpers

A module that exports both a central I/O object (an axios instance, an API client) and small pure helper functions (`isApiError`, `getAuthToken`) invites a factory mock that enumerates only the object:

```typescript
// ❌ Under-specified — breaks the moment a component imports a helper this mock forgot
vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
```

Every existing mock of that module now silently rots as soon as any component starts calling a helper the factory didn't enumerate — the failure surfaces as a confusing timeout + "Unhandled Rejection" deep in an `onError` handler, not as "mock missing X". Spread `importOriginal()` and override only the I/O surface instead, so pure helpers keep their real implementation automatically:

```typescript
// ✅ Pure helpers stay real; only the I/O surface is stubbed
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
```

---

## Page / Integration Test Pattern

```tsx
// src/pages/Users/Users.test.tsx
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UsersPage } from './Users';
import { usersApi } from '@/api/users/users.api';
import { buildUsers } from '@/test/factories/users.factory';

vi.mock('@/api/users/users.api');

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('UsersPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows skeleton while loading', () => {
    vi.mocked(usersApi.list).mockReturnValue(new Promise(() => {})); // pending
    renderPage();
    expect(screen.getByRole('status')).toBeInTheDocument(); // skeleton aria role
  });

  it('shows user cards after load', async () => {
    const users = buildUsers(2);
    vi.mocked(usersApi.list).mockResolvedValue({ items: users, total: 2, page: 1, pageSize: 20 });
    renderPage();
    for (const u of users) {
      expect(await screen.findByText(u.fullName)).toBeInTheDocument();
    }
  });

  it('shows error message on API failure', async () => {
    vi.mocked(usersApi.list).mockRejectedValue(new Error('Server error'));
    renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('shows empty state when no users', async () => {
    vi.mocked(usersApi.list).mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
    renderPage();
    expect(await screen.findByText(/no users/i)).toBeInTheDocument();
  });
});
```

---

## Testing Checklist per Feature

Before marking a feature done, confirm:

- [ ] Renders without crashing
- [ ] All happy-path data displays correctly
- [ ] `isLoading` → skeleton/spinner shown
- [ ] `isError` → user-facing error message shown (not raw API error)
- [ ] Empty collection → empty state shown
- [ ] All user interactions tested with `userEvent` (not `fireEvent`)
- [ ] Callbacks called with correct arguments
- [ ] Keyboard navigation works (Tab, Enter, Escape)
- [ ] All interactive elements have accessible names
- [ ] Edge cases: empty string, very long string, special characters
- [ ] Coverage: aim for 80%+ on business-critical paths

---

## i18n Locale-Switch Testing

The suite-wide default locale is pinned in `src/test-setup.ts` (this project defaults to `'nl'`). A
test that needs to render under a *different* locale must switch it with `i18n.changeLanguage(...)`
— but a bare `await i18n.changeLanguage('en')` triggers an `act()` warning ("An update to
`<Component>` inside a test was not wrapped in `act(...)`"), even when the switch happens before
`render()`: the language-change event fires a listener-driven re-render that RTL's `render()` does
not wrap, because the update didn't originate from props/state passed into `render()` itself — the
same category of gap as a store or query-cache mutation that fires outside the component's own
render call.

Search the suite for an existing `i18n.changeLanguage` call before hand-rolling this from scratch —
`WizardProgressBar.test.tsx` (BUG-07) already has the pattern for both the switch-to and the
`afterEach` restore:

```typescript
beforeEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('en')
  })
})

afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('nl') // restore the suite-wide default
  })
})
```

Wrap **both** the switch-to and the restore-in-`afterEach` in `await act(async () => { ... })`, never
a bare `await` — omitting the wrapper on just the restore call still produces the warning on
teardown. This generalises beyond i18n: any global state that triggers a React re-render via a
subscriber/listener rather than through `render()`'s own props/state needs the identical treatment.

---

## `getByLabelText` Matches Any `aria-label`, Not Just Form Controls

Testing Library's `getByLabelText` matches `aria-label` on **any** element — not only inputs. Introducing a helper element next to a field (e.g. a `?` tooltip trigger rendered as `<button aria-label="Uitleg bij {fieldName}">`) turns every *substring regex* `getByLabelText(/field name/)` for that field into an ambiguous "Found multiple elements" failure the moment the field name appears in both the input's own label and the helper's aria-label. An exact-string `getByLabelText('exact label')` call is unaffected as long as the helper's label text differs — which hides the problem on some fields while breaking others in the same migration, so it surfaces tab-by-tab instead of all at once.

When adding a shared label/help component whose trigger carries a derived aria-label, grep the touched components' test files for `getByLabelText(/…/)` with a **regex** argument specifically (not exact strings) and disambiguate each with `{ selector: 'input' }` or switch to `getByRole('textbox', { name })` — do this as part of the same change, not after the test run finds them one at a time.

## Test Both Branches of a Conditional Mutation Handler, Not Just That It Was Called

An assertion like `expect(mockApiPost).toHaveBeenCalledWith(...)` verifies the request fired — it says nothing about whether the component ended up in the right state afterward. This matters most for a mutation handler with a conditional side-effect that changes how *later* state resolves (a "preserve vs. resync" ref, an optimistic-update toggle, a "skip next refetch" flag): the most damaging bugs in such handlers are the wrong branch being taken, an unexplained dirty UI state, or a silent data loss on the next save — all invisible to a `toHaveBeenCalledWith` check.

When a mutation handler forks on local state, write a per-branch assertion on the **resulting rendered state**, not only on the call: e.g. for a revert/rollback flow — clean-input path: panel returns to non-dirty showing the server value; dirty-input path: local edit is retained **and** the state is visibly explained (a banner/marker), not left as an unexplained pending change.

## Common Pitfalls

| Pitfall | Fix |
|---------|-----|
| Using `fireEvent` instead of `userEvent` | `userEvent` simulates real browser events including focus |
| Asserting on implementation details (state, refs) | Assert on visible output and ARIA attributes |
| Not awaiting async updates | Use `waitFor`, `findBy*` queries |
| `getByTestId` everywhere | Prefer role/label queries — they double as a11y checks |
| Mocking at module level only | Always `vi.clearAllMocks()` in `beforeEach` |
| Not wrapping with QueryClient | Every hook test using TanStack Query needs `QueryClientProvider` |
| Forgetting `MemoryRouter` for pages | Wrap page components in `MemoryRouter` or `createMemoryRouter` |
| Bare `await i18n.changeLanguage(...)` in a test | Wrap in `await act(async () => { ... })` — see i18n Locale-Switch Testing above |
| Regex `getByLabelText(/.../)` after adding a labelled helper button | Disambiguate with `{ selector: 'input' }` or `getByRole('textbox', { name })` |
| Only asserting a mutation's API call, not its resulting UI state | Assert the rendered outcome for every branch the handler can take |
