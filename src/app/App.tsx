import '../core/i18n';
import { AiAssistantPage } from '../modules/ai-assistant/AiAssistantPage';
import { CatalogPage } from '../modules/catalog/CatalogPage';
import { HomePage } from '../modules/home/HomePage';
import { LibraryPage } from '../modules/library/LibraryPage';
import { MorePage } from '../modules/profile-settings/MorePage';
import { ScientificWatchPage } from '../modules/scientific-watch/ScientificWatchPage';
import { AppShell } from '../shared/ui/AppShell';
import { RouterProvider } from './RouterProvider';
import { ThemeProvider } from './ThemeProvider';
import { useRouter } from './router-context';

function ActiveRouteView() {
  const { route } = useRouter();

  switch (route) {
    case 'catalog':
      return <CatalogPage />;
    case 'library':
      return <LibraryPage />;
    case 'scientific-watch':
      return <ScientificWatchPage />;
    case 'more':
      return <MorePage />;
    case 'ai-assistant':
      return <AiAssistantPage />;
    case 'home':
    default:
      return <HomePage />;
  }
}

export function App() {
  return (
    <ThemeProvider>
      <RouterProvider>
        <AppShell>
          <ActiveRouteView />
        </AppShell>
      </RouterProvider>
    </ThemeProvider>
  );
}
