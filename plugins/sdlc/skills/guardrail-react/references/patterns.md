# guardrail-react — patterns

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Component (`src/components/{Name}/{Name}.tsx`)

```tsx
import { useId } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { User } from '@/api/users/users.types';

export interface UserCardProps {
  user: User;
  onEdit: (user: User) => void;
  onDelete: (userId: string) => void;
}

/**
 * Displays a compact user summary with edit and delete actions.
 *
 * @example
 * <UserCard user={user} onEdit={handleEdit} onDelete={handleDelete} />
 */
export function UserCard({ user, onEdit, onDelete }: UserCardProps): React.ReactElement {
  const deleteDescId = useId();

  return (
    <article
      className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
      aria-labelledby={`user-name-${user.id}`}
    >
      <h3 id={`user-name-${user.id}`} className="text-sm font-semibold text-gray-900">
        {user.fullName}
      </h3>
      <p className="mt-0.5 text-xs text-gray-500">{user.email}</p>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onEdit(user)}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium
                     text-blue-700 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2
                     focus-visible:outline-blue-500"
          aria-label={`Edit ${user.fullName}`}
        >
          <Pencil size={12} aria-hidden />
          Edit
        </button>

        <button
          type="button"
          onClick={() => onDelete(user.id)}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium
                     text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2
                     focus-visible:outline-red-500"
          aria-label={`Delete ${user.fullName}`}
          aria-describedby={deleteDescId}
        >
          <Trash2 size={12} aria-hidden />
          Delete
        </button>
        <span id={deleteDescId} className="sr-only">
          This action cannot be undone.
        </span>
      </div>
    </article>
  );
}
```

---

## Custom Hook Pattern (`src/hooks/use{Name}.ts`)

```ts
import { useState, useCallback } from 'react';

export interface UseDisclosureReturn {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

/**
 * Controls open/closed state for modals, drawers, and dropdowns.
 */
export function useDisclosure(initial = false): UseDisclosureReturn {
  const [isOpen, setIsOpen] = useState(initial);
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((v) => !v), []);
  return { isOpen, open, close, toggle };
}
```

---

## Form Hook Pattern (`src/hooks/use{Domain}Form.ts`)

```ts
import { useState, useCallback } from 'react';
import type { CreateUserRequest } from '@/api/users/users.types';

interface UseCreateUserFormReturn {
  values: CreateUserRequest;
  errors: Partial<Record<keyof CreateUserRequest, string>>;
  handleChange: (field: keyof CreateUserRequest, value: string) => void;
  validate: () => boolean;
  reset: () => void;
}

const INITIAL: CreateUserRequest = { email: '', fullName: '', role: 'client' };

export function useCreateUserForm(): UseCreateUserFormReturn {
  const [values, setValues] = useState<CreateUserRequest>(INITIAL);
  const [errors, setErrors] = useState<Partial<Record<keyof CreateUserRequest, string>>>({});

  const handleChange = useCallback((field: keyof CreateUserRequest, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }, []);

  const validate = useCallback((): boolean => {
    const next: Partial<Record<keyof CreateUserRequest, string>> = {};
    if (!values.email.includes('@')) next.email = 'Enter a valid email address.';
    if (values.fullName.trim().length < 2) next.fullName = 'Name is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [values]);

  const reset = useCallback(() => {
    setValues(INITIAL);
    setErrors({});
  }, []);

  return { values, errors, handleChange, validate, reset };
}
```

---

## Error Boundary (`src/components/ErrorBoundary/ErrorBoundary.tsx`)

```tsx
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary]', error, info.componentStack);
    }
    // TODO: report to Sentry in production
  }

  render(): ReactNode {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}
```
