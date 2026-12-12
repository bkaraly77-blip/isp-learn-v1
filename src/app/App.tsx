import { Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import '../core/i18n';
import type {
  AdminGovernancePort,
  AdminGovernanceService,
  AiAssistantPort,
  AiAssistantService,
  AuthPort,
  EditorialWorkflowPort,
  EditorialWorkflowService,
  LocalApplicationService,
  MediaStoragePort,
  OutboxSyncService,
  PwaUpdateAdapter,
  ScientificWatchService,
  SyncTransportPort,
  WatchRemotePort,
} from '../core/application';
import { AiAssistantPage } from '../modules/ai-assistant/AiAssistantPage';
import { HomePage } from '../modules/home/HomePage';
import { MorePage } from '../modules/profile-settings/MorePage';
import { ScientificWatchPage } from '../modules/scientific-watch/ScientificWatchPage';
import { AppShell } from '../shared/ui/AppShell';
import { LoadingSkeleton } from '../shared/ui/LoadingSkeleton';
import { ToastProvider } from '../shared/ui/ToastProvider';
import { AppServicesProvider } from './AppServicesProvider';
import { AuthProvider } from './AuthProvider';
import { PwaProvider } from './PwaProvider';
import { RouterProvider } from './RouterProvider';
import { SyncProvider } from './SyncProvider';
import { ThemeProvider } from './ThemeProvider';
import { useRouter } from './router-context';

const CatalogPage = lazy(() =>
  import('../modules/catalog/CatalogPage').then((module) => ({ default: module.CatalogPage })),
);
const ContentReaderPage = lazy(() =>
  import('../modules/content-reader/ContentReaderPage').then((module) => ({
    default: module.ContentReaderPage,
  })),
);
const LibraryPage = lazy(() =>
  import('../modules/library/LibraryPage').then((module) => ({ default: module.LibraryPage })),
);
const ProgressPage = lazy(() =>
  import('../modules/progress/ProgressPage').then((module) => ({ default: module.ProgressPage })),
);
const WeeklyPlanPage = lazy(() =>
  import('../modules/weekly-plan/WeeklyPlanPage').then((module) => ({
    default: module.WeeklyPlanPage,
  })),
);
const AssessmentsPage = lazy(() =>
  import('../modules/assessments/AssessmentsPage').then((module) => ({
    default: module.AssessmentsPage,
  })),
);
const SearchPage = lazy(() =>
  import('../modules/search/SearchPage').then((module) => ({ default: module.SearchPage })),
);
const EditorialWorkspacePage = lazy(() =>
  import('../modules/editorial/EditorialWorkspacePage').then((module) => ({
    default: module.EditorialWorkspacePage,
  })),
);
const AdminConsolePage = lazy(() =>
  import('../modules/admin/AdminConsolePage').then((module) => ({
    default: module.AdminConsolePage,
  })),
);

function RouteLoadingFallback() {
  const { t } = useTranslation();
  return <LoadingSkeleton label={t('status.loading')} />;
}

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
    case 'editorial':
      return <EditorialWorkspacePage />;
    case 'admin':
      return <AdminConsolePage />;
    case 'progress':
      return <ProgressPage />;
    case 'weekly-plan':
      return <WeeklyPlanPage />;
    case 'assessments':
      return <AssessmentsPage />;
    case 'search':
      return <SearchPage />;
    case 'home':
    default:
      return <HomePage />;
  }
}

interface AppProps {
  service?: LocalApplicationService;
  pwaAdapter?: PwaUpdateAdapter;
  authAdapter?: AuthPort;
  syncTransport?: SyncTransportPort;
  syncService?: OutboxSyncService;
  watchRemote?: WatchRemotePort;
  watchService?: ScientificWatchService;
  aiPort?: AiAssistantPort;
  aiService?: AiAssistantService;
  editorialPort?: EditorialWorkflowPort;
  mediaPort?: MediaStoragePort;
  editorialService?: EditorialWorkflowService;
  adminPort?: AdminGovernancePort;
  adminService?: AdminGovernanceService;
}

export function App({
  service,
  pwaAdapter,
  authAdapter,
  syncTransport,
  syncService,
  watchRemote,
  watchService,
  aiPort,
  aiService,
  editorialPort,
  mediaPort,
  editorialService,
  adminPort,
  adminService,
}: AppProps = {}) {
  return (
    <AuthProvider adapter={authAdapter}>
      <AppServicesProvider
        service={service}
        watchRemote={watchRemote}
        watchService={watchService}
        aiPort={aiPort}
        aiService={aiService}
        editorialPort={editorialPort}
        mediaPort={mediaPort}
        editorialService={editorialService}
        adminPort={adminPort}
        adminService={adminService}
      >
        <SyncProvider transport={syncTransport} syncService={syncService}>
          <ThemeProvider>
            <PwaProvider adapter={pwaAdapter}>
              <RouterProvider>
                <ToastProvider>
                  <AppShell>
                    <Suspense fallback={<RouteLoadingFallback />}>
                      <ActiveRouteView />
                    </Suspense>
                  </AppShell>
                </ToastProvider>
              </RouterProvider>
            </PwaProvider>
          </ThemeProvider>
        </SyncProvider>
      </AppServicesProvider>
    </AuthProvider>
  );
}
