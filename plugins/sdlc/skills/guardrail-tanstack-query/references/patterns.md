# guardrail-tanstack-query — patterns

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## API Client (`src/api/client.ts`)

```ts
import axios, { type AxiosInstance, type InternalAxiosRequestConfig, isAxiosError } from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL as string;

export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // send httpOnly refresh-token cookie
  headers: { 'Content-Type': 'application/json' },
});

// --- CSRF injection ---
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = document.cookie
    .split('; ')
    .find((row) => row.startsWith('csrftoken='))
    ?.split('=')[1];
  if (token) {
    config.headers['X-CSRFToken'] = token;
  }
  return config;
});

// --- Token refresh on 401 ---
let isRefreshing = false;
let refreshQueue: Array<(token: string) => void> = [];

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!isAxiosError(error) || error.response?.status !== 401) {
      return Promise.reject(error);
    }
    if (isRefreshing) {
      return new Promise((resolve) => {
        refreshQueue.push((token) => {
          error.config!.headers['Authorization'] = `Bearer ${token}`;
          resolve(apiClient(error.config!));
        });
      });
    }
    isRefreshing = true;
    try {
      const { data } = await apiClient.post<{ accessToken: string }>('/auth/refresh');
      const newToken = data.accessToken;
      refreshQueue.forEach((cb) => cb(newToken));
      refreshQueue = [];
      error.config!.headers['Authorization'] = `Bearer ${newToken}`;
      return apiClient(error.config!);
    } finally {
      isRefreshing = false;
    }
  },
);
```

---

## API Types (`src/api/{domain}/{domain}.types.ts`)

```ts
// Never use `any`. All fields explicit.
export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string; // ISO 8601
}

export const USER_ROLE = {
  ADMIN: 'admin',
  STAFF: 'staff',
  CLIENT: 'client',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export interface CreateUserRequest {
  email: string;
  fullName: string;
  role: UserRole;
}

export interface UpdateUserRequest {
  fullName?: string;
  role?: UserRole;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
```

---

## API Layer (`src/api/{domain}/{domain}.api.ts`)

```ts
import { apiClient } from '@/api/client';
import type {
  User,
  CreateUserRequest,
  UpdateUserRequest,
  PaginatedResponse,
} from './users.types';

export const usersApi = {
  list: (page = 1, pageSize = 20): Promise<PaginatedResponse<User>> =>
    apiClient
      .get<PaginatedResponse<User>>('/users', { params: { page, pageSize } })
      .then((r) => r.data),

  getById: (id: string): Promise<User> =>
    apiClient.get<User>(`/users/${encodeURIComponent(id)}`).then((r) => r.data),

  create: (payload: CreateUserRequest): Promise<User> =>
    apiClient.post<User>('/users', payload).then((r) => r.data),

  update: (id: string, payload: UpdateUserRequest): Promise<User> =>
    apiClient.patch<User>(`/users/${encodeURIComponent(id)}`, payload).then((r) => r.data),

  remove: (id: string): Promise<void> =>
    apiClient.delete(`/users/${encodeURIComponent(id)}`).then(() => undefined),
} as const;
```

---

## TanStack Query Hooks (`src/api/{domain}/{domain}.queries.ts`)

```ts
import { useQuery, useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { usersApi } from './users.api';
import type { User, CreateUserRequest, PaginatedResponse } from './users.types';

export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (page: number, pageSize: number) => [...userKeys.lists(), page, pageSize] as const,
  detail: (id: string) => [...userKeys.all, 'detail', id] as const,
} as const;

export function useUsers(
  page: number,
  pageSize: number,
): UseQueryResult<PaginatedResponse<User>> {
  return useQuery({
    queryKey: userKeys.list(page, pageSize),
    queryFn: () => usersApi.list(page, pageSize),
  });
}

export function useUser(id: string): UseQueryResult<User> {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => usersApi.getById(id),
    enabled: Boolean(id),
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateUserRequest) => usersApi.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: userKeys.lists() }),
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => usersApi.remove(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: userKeys.detail(id) });
      qc.invalidateQueries({ queryKey: userKeys.lists() });
    },
  });
}
```

---
