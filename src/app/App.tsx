import '../core/i18n';
import type { LocalApplicationService } from '../core/application';
import { AiAssistantPage } from '../modules/ai-assistant/AiAssistantPage';
import { CatalogPage } from '../modules/catalog/CatalogPage';
import { ContentReaderPage } from '../modules/content-reader/ContentReaderPage';
import { HomePage } from '../modules/home/HomePage';
import { LibraryPage } from '../modules/library/LibraryPage';
import { MorePage } from '../modules/profile-settings/MorePage';
import { ProgressPage } from '../modules/progress/ProgressPage';
import { ScientificWatchPage } from '../modules/scientific-watch/ScientificWatchPage';
import { WeeklyPlanPage } from '../modules/weekly-plan/WeeklyPlanPage';
import { AppShell } from '../shared/ui/AppShell';
import { AppServicesProvider } from './AppServicesProvider';
import { RouterProvider } from './RouterProvider';
import { ThemeProvider } from './ThemeProvider';
import { useRouter } from './router-context';

function ActiveRouteView() {
  const { route } = useRouter();

  switch (route) {
    case 'catalog':
      return <CatalogPage />;
    case 'content-reader':
      return <ContentReaderPage />;
    case 'library':
      return <LibraryPage />;
    case 'scientific-watch':
      return <ScientificWatchPage />;
    case 'more':
      return <MorePage />;
    case 'ai-assistant':
      return <AiAssistantPage />;
    case 'progress':
      return <ProgressPage />;
    case 'weekly-plan':
      return <WeeklyPlanPage />;
    case 'home':
    default:
      return <HomePage />;
  }
}

interface AppProps {
  service?: LocalApplicationService;
}

export function App({ service }: AppProps = {}) {
  return (
    <AppServicesProvider service={service}>
      <ThemeProvider>
        <RouterProvider>
          <AppShell>
            <ActiveRouteView />
          </AppShell>
        </RouterProvider>
      </ThemeProvider>
    </AppServicesProvider>
  );
}
