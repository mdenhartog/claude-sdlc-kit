# guardrail-react-router — patterns

> Carried over from the Ignite expert skills (see MAPPING.md in the kit root).

## Route Definition (`src/router/index.tsx`)

```tsx
import { createBrowserRouter } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { ProtectedRoute } from './guards/ProtectedRoute';
import { PATHS } from './paths';

const UsersPage = lazy(() => import('@/pages/Users'));
const LoginPage = lazy(() => import('@/pages/Login'));

export const router = createBrowserRouter([
  {
    path: PATHS.LOGIN,
    element: (
      <Suspense fallback={<PageSkeleton />}>
        <LoginPage />
      </Suspense>
    ),
  },
  {
    path: PATHS.USERS,
    element: (
      <ProtectedRoute>
        <Suspense fallback={<PageSkeleton />}>
          <UsersPage />
        </Suspense>
      </ProtectedRoute>
    ),
  },
]);
```

---

## ProtectedRoute (`src/router/guards/ProtectedRoute.tsx`)

```tsx
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthContext } from '@/context/AuthContext';
import { PATHS } from '../paths';

interface ProtectedRouteProps {
  children: React.ReactElement;
  requiredRole?: string;
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps): React.ReactElement {
  const { user, isLoading } = useAuthContext();
  const location = useLocation();

  if (isLoading) return <div aria-busy="true" aria-label="Authenticatie laden…" />;

  if (!user) {
    return <Navigate to={PATHS.LOGIN} state={{ from: location }} replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to={PATHS.FORBIDDEN} replace />;
  }

  return children;
}
```

---
