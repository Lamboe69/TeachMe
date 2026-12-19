import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { router } from '@/routes';
import { ErrorBoundary } from '@/components/ErrorBoundary';

/** Application shell: providers + router. */
export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          {/* Suspense boundaries live inside the layouts so the shell stays
              mounted while a lazy page chunk downloads. */}
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
