import type { ReactElement } from 'react';
import { AppProvider } from './providers/AppProvider';
import { UiProvider } from './providers/UiProvider';
import { ErrorBoundary } from './ErrorBoundary';
import { AppRoutes } from './routes';

export function App(): ReactElement {
  return (
    <ErrorBoundary>
      <AppProvider>
        <UiProvider>
          <AppRoutes />
        </UiProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
