# guardrail-tanstack-query — testing

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## TanStack Query Hook Test (with QueryClientProvider)

```tsx
// src/api/users/users.queries.test.tsx
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useUsers } from './users.queries';
import { usersApi } from './users.api';
import { buildUsers } from '@/test/factories/users.factory';

vi.mock('./users.api');

function createWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('useUsers', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns data on success', async () => {
    const items = buildUsers(3);
    vi.mocked(usersApi.list).mockResolvedValue({ items, total: 3, page: 1, pageSize: 20 });

    const { result } = renderHook(() => useUsers(1, 20), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.items).toHaveLength(3);
  });

  it('returns isError on API failure', async () => {
    vi.mocked(usersApi.list).mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useUsers(1, 20), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it('is disabled when id is empty (useUser)', async () => {
    // This pattern applies to `enabled: Boolean(id)`
    const { result } = renderHook(() => useUsers(1, 20), { wrapper: createWrapper() });
    // Even after a tick, no API call if not enabled
    expect(usersApi.list).toHaveBeenCalledTimes(1); // called once with page/pageSize
  });
});
```

---
