import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FilePenLine,
  FilePlus2,
  Lock,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../app/app-services-context';
import { useAuth } from '../../app/auth-context';
import { useRouter } from '../../app/router-context';
import {
  EDITORIAL_STATUSES,
  REVIEW_OUTCOMES,
  REVIEW_TRACKS,
  assertCanEditEditorialAssessment,
  assertCanTransitionEditorialAssessment,
  canAccessEditorialWorkspace,
  canManageEditorialMedia,
  canModifyPublishedVersionInPlace,
  canSubmitValidationTrack,
  hasDualValidation,
  hasPermission,
  mergeHospitalServiceDomains,
  suggestNextEditorialVersion,
  validateEditorialAssessmentInput,
  validateEditorialAssessmentTransition,
  validateEditorialDraftInput,
  validateEditorialMediaUpload,
  type EditorialActorContext,
  type EditorialAssessmentRecord,
  type EditorialMediaAsset,
  type EditorialResourceRecord,
  type EditorialStatus,
  type RejectionTargetStatus,
  type ResourceKind,
  type ReviewOutcome,
  type ReviewTrack,
  type TaxonomyNode,
  type ValidationReview,
} from '../../core/application';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { Badge, type BadgeVariant } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { HonestStateCard } from '../../shared/ui/HonestStateCard';
import { HospitalServiceSelector } from '../../shared/ui/HospitalServiceSelector';
import { NonClinicalNotice } from '../../shared/ui/NonClinicalNotice';
import { StatusAlert } from '../../shared/ui/StatusAlert';
import { useToast } from '../../shared/ui/toast-context';
import {
  formatColonLabel,
  formatLocaleDateTime,
  formatLocalizedBytes,
} from '../../shared/utils/locale-format';
import { resolveLocalizedText } from '../../shared/utils/localized-text';
import { StructuredContentRenderer } from '../content-reader/StructuredContentRenderer';

const RESOURCE_KINDS: readonly ResourceKind[] = [
  'LESSON',
  'PROCEDURE',
  'CASE_STUDY',
  'SHEET',
  'QUIZ',
  'FLASHCARDS',
];

type EditorSubTab = 'drafting' | 'assessments' | 'validation' | 'media';

const LIFECYCLE_STEPS: readonly {
  status: EditorialStatus;
  labelKey:
    | 'editorial.stepperDraft'
    | 'editorial.stepperInReview'
    | 'editorial.stepperReady'
    | 'editorial.stepperPublished';
}[] = [
  { status: 'DRAFT', labelKey: 'editorial.stepperDraft' },
  { status: 'IN_REVIEW', labelKey: 'editorial.stepperInReview' },
  { status: 'READY_FOR_PUBLICATION', labelKey: 'editorial.stepperReady' },
  { status: 'PUBLISHED', labelKey: 'editorial.stepperPublished' },
];

function getLifecycleStepIndex(status: EditorialStatus): number {
  switch (status) {
    case 'DRAFT':
    case 'REVISION_REQUIRED':
      return 0;
    case 'IN_REVIEW':
      return 1;
    case 'READY_FOR_PUBLICATION':
      return 2;
    case 'PUBLISHED':
    case 'UPDATE_NEEDED':
    case 'SUSPENDED':
    case 'ARCHIVED':
      return 3;
  }
}

function getEditorialStatusVariant(status: EditorialStatus): BadgeVariant {
  switch (status) {
    case 'PUBLISHED':
      return 'success';
    case 'READY_FOR_PUBLICATION':
    case 'IN_REVIEW':
      return 'brand';
    case 'REVISION_REQUIRED':
    case 'UPDATE_NEEDED':
      return 'notice';
    case 'SUSPENDED':
      return 'danger';
    case 'DRAFT':
    case 'ARCHIVED':
    default:
      return 'neutral';
  }
}

export function EditorialWorkspacePage() {
  const { t, i18n } = useTranslation();
  const { navigate } = useRouter();
  const { editorialService, service: localService } = useAppServices();
  const { status: authStatus, session } = useAuth();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const [resources, setResources] = useState<EditorialResourceRecord[]>([]);
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EditorialStatus>('ALL');
  const [serviceFilter, setServiceFilter] = useState<'ALL' | string>('ALL');
  const [activeTab, setActiveTab] = useState<EditorSubTab>('drafting');

  const [syncedDomains, setSyncedDomains] = useState<TaxonomyNode[]>([]);
  const [reviews, setReviews] = useState<ValidationReview[]>([]);
  const [mediaAssets, setMediaAssets] = useState<EditorialMediaAsset[]>([]);
  const [linkedAssessments, setLinkedAssessments] = useState<EditorialAssessmentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [signedUrlPreview, setSignedUrlPreview] = useState<string | null>(null);

  // Draft form state (M11)
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');
  const [previewLang, setPreviewLang] = useState<'fr' | 'ar'>('fr');
  const [slugInput, setSlugInput] = useState('');
  const [versionInput, setVersionInput] = useState('1.0.0');
  const [kindInput, setKindInput] = useState<ResourceKind>('LESSON');
  const [domainIdsInput, setDomainIdsInput] = useState<string[]>([]);
  const [titleFrInput, setTitleFrInput] = useState('');
  const [titleArInput, setTitleArInput] = useState('');
  const [summaryFrInput, setSummaryFrInput] = useState('');
  const [summaryArInput, setSummaryArInput] = useState('');
  const [bodyFrInput, setBodyFrInput] = useState('');
  const [bodyArInput, setBodyArInput] = useState('');
  const [nonClinicalConfirmed, setNonClinicalConfirmed] = useState(true);
  const [zeroPatientConfirmed, setZeroPatientConfirmed] = useState(false);

  // Review form state (M12)
  const [reviewTrack, setReviewTrack] = useState<ReviewTrack>('SCIENTIFIC');
  const [reviewOutcome, setReviewOutcome] = useState<ReviewOutcome>('APPROVED');
  const [reviewReason, setReviewReason] = useState('');
  const [rejectionTarget, setRejectionTarget] =
    useState<RejectionTargetStatus>('REVISION_REQUIRED');

  // Lifecycle transition state (M13)
  const [transitionReason, setTransitionReason] = useState('');
  const [noErrorVerified, setNoErrorVerified] = useState(false);

  // Media upload state (P1)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mediaTitleFr, setMediaTitleFr] = useState('');
  const [mediaTitleAr, setMediaTitleAr] = useState('');
  const [mediaAltFr, setMediaAltFr] = useState('');
  const [mediaAltAr, setMediaAltAr] = useState('');
  const [mediaZeroPatientConfirmed, setMediaZeroPatientConfirmed] = useState(false);

  // Linked assessment inline edit state
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [assessmentTitleFr, setAssessmentTitleFr] = useState('');
  const [assessmentTitleAr, setAssessmentTitleAr] = useState('');
  const [assessmentInstructionsFr, setAssessmentInstructionsFr] = useState('');
  const [assessmentInstructionsAr, setAssessmentInstructionsAr] = useState('');
  const [assessmentPassingScore, setAssessmentPassingScore] = useState(70);
  const [assessmentVersion, setAssessmentVersion] = useState('1.0.0');

  const hasAutoSelectedRef = useRef(false);
  const editorPanelRef = useRef<HTMLDivElement | null>(null);

  function scrollEditorIntoViewOnMobile() {
    if (typeof window === 'undefined' || window.innerWidth >= 1024) {
      return;
    }
    const target = editorPanelRef.current;
    if (!target || typeof target.scrollIntoView !== 'function') {
      return;
    }
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
  }

  const actor: EditorialActorContext | null = useMemo(() => {
    if (authStatus !== 'AUTHENTICATED' || !session) {
      return null;
    }
    return {
      userId: session.user.id,
      roles: session.user.roles,
    };
  }, [authStatus, session]);

  const hasEditorialAccess = actor ? canAccessEditorialWorkspace(actor.roles) : false;
  const isUnconfigured = editorialService.mode === 'LOCAL_NOOP';

  const hospitalServices = useMemo(
    () => mergeHospitalServiceDomains(syncedDomains),
    [syncedDomains],
  );

  const serviceTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of hospitalServices) {
      map.set(item.id, resolveLocalizedText(item.title, i18n.language));
    }
    return map;
  }, [hospitalServices, i18n.language]);

  const selectedResource = useMemo(
    () => resources.find((item) => item.id === selectedResourceId) ?? null,
    [resources, selectedResourceId],
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      if (serviceFilter !== 'ALL' && !(item.domainIds ?? []).includes(serviceFilter)) {
        return false;
      }
      if (q) {
        const matchesTitleFr = item.titleFr.toLowerCase().includes(q);
        const matchesTitleAr = (item.titleAr ?? '').toLowerCase().includes(q);
        const matchesSlug = item.canonicalSlug.toLowerCase().includes(q);
        if (!matchesTitleFr && !matchesTitleAr && !matchesSlug) {
          return false;
        }
      }
      return true;
    });
  }, [resources, statusFilter, serviceFilter, searchQuery]);

  function populateDraftForm(resource: EditorialResourceRecord | null) {
    if (!resource) {
      setSlugInput('');
      setVersionInput('1.0.0');
      setKindInput('LESSON');
      setDomainIdsInput([]);
      setTitleFrInput('');
      setTitleArInput('');
      setSummaryFrInput('');
      setSummaryArInput('');
      setBodyFrInput('');
      setBodyArInput('');
      setNonClinicalConfirmed(true);
      setZeroPatientConfirmed(false);
      return;
    }
    setSlugInput(resource.canonicalSlug);
    setVersionInput(resource.version);
    setKindInput(resource.kind);
    setDomainIdsInput(resource.domainIds ?? []);
    setTitleFrInput(resource.titleFr);
    setTitleArInput(resource.titleAr ?? '');
    setSummaryFrInput(resource.summaryFr);
    setSummaryArInput(resource.summaryAr ?? '');
    setBodyFrInput(resource.bodyMarkdownFr ?? '');
    setBodyArInput(resource.bodyMarkdownAr ?? '');
    setNonClinicalConfirmed(resource.nonClinicalDisclaimer);
    setZeroPatientConfirmed(resource.containsRealPatientData === false);
  }

  const loadSelectedDetails = useCallback(
    async (resource: EditorialResourceRecord) => {
      if (!actor || isUnconfigured || !isOnline) {
        return;
      }
      const [reviewsRes, mediaRes, assessmentsRes] = await Promise.all([
        editorialService.listReviews(actor, resource.id, resource.version),
        editorialService.listMediaAssets(actor, resource.id, resource.version),
        editorialService.listAssessmentsForResource(actor, resource.id),
      ]);
      if (reviewsRes.kind === 'OK') {
        setReviews(reviewsRes.data);
      }
      if (mediaRes.kind === 'OK') {
        setMediaAssets(mediaRes.data);
      }
      if (assessmentsRes.kind === 'OK') {
        setLinkedAssessments(assessmentsRes.data);
      } else {
        setLinkedAssessments([]);
      }
    },
    [actor, editorialService, isOnline, isUnconfigured],
  );

  const loadResources = useCallback(async () => {
    if (!actor || !hasEditorialAccess || isUnconfigured || !isOnline) {
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    setErrorDetails([]);
    try {
      const result = await editorialService.listResources(actor);
      if (result.kind === 'OK') {
        setResources(result.data);
        const first = result.data[0] ?? null;
        if (!selectedResourceId && first) {
          setSelectedResourceId(first.id);
          setIsCreatingNew(false);
          populateDraftForm(first);
          await loadSelectedDetails(first);
        }
      } else {
        setErrorMessage(result.message);
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    actor,
    editorialService,
    hasEditorialAccess,
    isOnline,
    isUnconfigured,
    loadSelectedDetails,
    selectedResourceId,
  ]);

  useEffect(() => {
    if (!actor || !hasEditorialAccess || isUnconfigured || !isOnline) {
      return undefined;
    }
    let active = true;

    void editorialService.listResources(actor).then((result) => {
      if (!active) {
        return;
      }
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      setResources(result.data);
      const first = result.data[0] ?? null;
      if (!hasAutoSelectedRef.current && first) {
        hasAutoSelectedRef.current = true;
        setSelectedResourceId(first.id);
        setIsCreatingNew(false);
        populateDraftForm(first);
        void loadSelectedDetails(first);
      }
    });

    return () => {
      active = false;
    };
  }, [
    actor,
    editorialService,
    hasEditorialAccess,
    isOnline,
    isUnconfigured,
    loadSelectedDetails,
  ]);

  useEffect(() => {
    let active = true;
    void localService
      .getCatalogOverview()
      .then((overview) => {
        if (active && overview.domains.length > 0) {
          setSyncedDomains(overview.domains);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [localService]);

  async function handleSelectResource(resource: EditorialResourceRecord) {
    hasAutoSelectedRef.current = true;
    setIsCreatingNew(false);
    setSelectedResourceId(resource.id);
    setEditingAssessmentId(null);
    setSignedUrlPreview(null);
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
    populateDraftForm(resource);
    scrollEditorIntoViewOnMobile();
    await loadSelectedDetails(resource);
  }

  function handleStartNewDraft() {
    hasAutoSelectedRef.current = true;
    setIsCreatingNew(true);
    setSelectedResourceId(null);
    setActiveTab('drafting');
    setEditorMode('edit');
    setReviews([]);
    setMediaAssets([]);
    setLinkedAssessments([]);
    setEditingAssessmentId(null);
    setSignedUrlPreview(null);
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
    populateDraftForm(null);
    scrollEditorIntoViewOnMobile();
  }

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);

    const draftInput = {
      canonicalSlug: slugInput,
      version: versionInput,
      kind: kindInput,
      domainIds: domainIdsInput,
      titleFr: titleFrInput,
      ...(titleArInput.trim() ? { titleAr: titleArInput } : {}),
      summaryFr: summaryFrInput,
      ...(summaryArInput.trim() ? { summaryAr: summaryArInput } : {}),
      ...(bodyFrInput.trim() ? { bodyMarkdownFr: bodyFrInput } : {}),
      ...(bodyArInput.trim() ? { bodyMarkdownAr: bodyArInput } : {}),
      nonClinicalDisclaimer: nonClinicalConfirmed,
      containsRealPatientData: !zeroPatientConfirmed,
    };

    const preCheck = validateEditorialDraftInput(draftInput);
    if (!preCheck.valid) {
      setErrorMessage(
        preCheck.patientDataRuleCodes.length > 0
          ? t('editorial.patientDataBlockedTitle')
          : t('editorial.genericError'),
      );
      setErrorDetails(preCheck.errors);
      return;
    }

    setIsBusy(true);
    try {
      const result =
        !isCreatingNew && selectedResource
          ? await editorialService.updateDraft(actor, selectedResource, draftInput)
          : await editorialService.createDraft(actor, draftInput);

      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }

      const saved = result.data;
      setResources((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev];
      });
      setIsCreatingNew(false);
      setSelectedResourceId(saved.id);
      populateDraftForm(saved);
      setStatusMessage(t('editorial.draftSavedStatus'));
      await loadSelectedDetails(saved);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSubmitForReview() {
    if (!actor || !selectedResource || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const result = await editorialService.submitForReview(actor, selectedResource);
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      const updated = result.data;
      setResources((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setStatusMessage(t('editorial.submittedForReviewStatus'));
      await loadSelectedDetails(updated);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCreateNewVersion() {
    if (!actor || !selectedResource || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const nextVersion = suggestNextEditorialVersion(selectedResource.version);
      const result = await editorialService.createNewVersionFromPublished(
        actor,
        selectedResource,
        nextVersion,
      );
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      const created = result.data;
      setResources((prev) => [created, ...prev]);
      setSelectedResourceId(created.id);
      setIsCreatingNew(false);
      setActiveTab('drafting');
      populateDraftForm(created);
      setStatusMessage(t('editorial.newVersionCreatedStatus'));
      await loadSelectedDetails(created);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSubmitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || !selectedResource || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const result = await editorialService.submitReview(actor, {
        resource: selectedResource,
        track: effectiveReviewTrack,
        outcome: reviewOutcome,
        ...(reviewReason.trim() ? { reason: reviewReason } : {}),
        ...(reviewOutcome === 'REJECTED' ? { recommendedTargetStatus: rejectionTarget } : {}),
      });
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      setReviewReason('');
      setStatusMessage(t('editorial.reviewRecordedStatus'));
      const refreshedList = await editorialService.listResources(actor);
      if (refreshedList.kind === 'OK') {
        setResources(refreshedList.data);
        const current =
          refreshedList.data.find((item) => item.id === selectedResource.id) ?? selectedResource;
        await loadSelectedDetails(current);
      }
    } finally {
      setIsBusy(false);
    }
  }

  async function handleTransitionStatus(toStatus: EditorialStatus) {
    if (!actor || !selectedResource || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const result = await editorialService.transitionStatus(actor, {
        resource: selectedResource,
        toStatus,
        ...(transitionReason.trim() ? { reason: transitionReason } : {}),
        noErrorVerified,
      });
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      const updated = result.data;
      setResources((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setTransitionReason('');
      setNoErrorVerified(false);
      setStatusMessage(t('editorial.transitionAppliedStatus'));
      if (toStatus === 'PUBLISHED') {
        showToast({ message: t('toast.resourcePublished'), variant: 'success' });
      }
      await loadSelectedDetails(updated);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleUploadMedia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!actor || !selectedResource || !selectedFile || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);

    const preCheck = validateEditorialMediaUpload({
      resourceId: selectedResource.id,
      resourceVersion: selectedResource.version,
      resourceStatus: selectedResource.status,
      fileName: selectedFile.name,
      mimeType: selectedFile.type,
      sizeBytes: selectedFile.size,
      titleFr: mediaTitleFr,
      ...(mediaTitleAr.trim() ? { titleAr: mediaTitleAr } : {}),
      ...(mediaAltFr.trim() ? { altTextFr: mediaAltFr } : {}),
      ...(mediaAltAr.trim() ? { altTextAr: mediaAltAr } : {}),
      containsRealPatientData: !mediaZeroPatientConfirmed,
    });

    if (!preCheck.valid) {
      setErrorMessage(
        preCheck.patientDataRuleCodes.length > 0
          ? t('editorial.patientDataBlockedTitle')
          : t('editorial.genericError'),
      );
      setErrorDetails(preCheck.errors);
      return;
    }

    setIsBusy(true);
    try {
      const result = await editorialService.uploadMediaAsset(actor, {
        resource: selectedResource,
        fileName: selectedFile.name,
        mimeType: selectedFile.type,
        sizeBytes: selectedFile.size,
        content: selectedFile,
        titleFr: mediaTitleFr,
        ...(mediaTitleAr.trim() ? { titleAr: mediaTitleAr } : {}),
        ...(mediaAltFr.trim() ? { altTextFr: mediaAltFr } : {}),
        ...(mediaAltAr.trim() ? { altTextAr: mediaAltAr } : {}),
        containsRealPatientData: !mediaZeroPatientConfirmed,
      });
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      setMediaAssets((prev) => [result.data, ...prev]);
      setSelectedFile(null);
      setMediaTitleFr('');
      setMediaTitleAr('');
      setMediaAltFr('');
      setMediaAltAr('');
      setMediaZeroPatientConfirmed(false);
      setStatusMessage(t('editorial.mediaUploadedStatus'));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDeleteMedia(assetId: string) {
    if (!actor || !selectedResource || isBusy) {
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const result = await editorialService.deleteMediaAsset(actor, selectedResource, assetId);
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      setMediaAssets((prev) => prev.filter((item) => item.id !== assetId));
      setStatusMessage(t('editorial.mediaDeletedStatus'));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleRequestSignedUrl(storagePath: string) {
    if (!actor || isBusy) {
      return;
    }
    setErrorMessage(null);
    setSignedUrlPreview(null);
    setIsBusy(true);
    try {
      const result = await editorialService.getSignedMediaUrl(actor, storagePath);
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      setSignedUrlPreview(result.data.signedUrl);
    } finally {
      setIsBusy(false);
    }
  }

  function handleStartEditAssessment(assessment: EditorialAssessmentRecord) {
    setEditingAssessmentId(assessment.id);
    setAssessmentTitleFr(assessment.titleFr);
    setAssessmentTitleAr(assessment.titleAr ?? '');
    setAssessmentInstructionsFr(assessment.instructionsFr);
    setAssessmentInstructionsAr(assessment.instructionsAr ?? '');
    setAssessmentPassingScore(assessment.passingScorePercent);
    setAssessmentVersion(assessment.version);
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
  }

  function handleCancelEditAssessment() {
    setEditingAssessmentId(null);
  }

  async function handleSaveAssessmentEdit(
    event: FormEvent<HTMLFormElement>,
    assessment: EditorialAssessmentRecord,
  ) {
    event.preventDefault();
    if (!actor || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);

    const updateInput = {
      format: assessment.format,
      titleFr: assessmentTitleFr,
      ...(assessmentTitleAr.trim() ? { titleAr: assessmentTitleAr } : {}),
      instructionsFr: assessmentInstructionsFr,
      ...(assessmentInstructionsAr.trim() ? { instructionsAr: assessmentInstructionsAr } : {}),
      passingScorePercent: assessmentPassingScore,
      questions: assessment.questions,
      version: assessmentVersion,
    };

    const preCheck = validateEditorialAssessmentInput(updateInput);
    if (!preCheck.valid) {
      setErrorMessage(
        preCheck.patientDataRuleCodes.length > 0
          ? t('editorial.patientDataBlockedTitle')
          : t('editorial.genericError'),
      );
      setErrorDetails(preCheck.errors);
      return;
    }

    setIsBusy(true);
    try {
      const result = await editorialService.updateAssessment(actor, assessment, updateInput);
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      const updated = result.data;
      setLinkedAssessments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setEditingAssessmentId(null);
      setStatusMessage(t('editorial.assessmentUpdatedStatus'));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleTransitionAssessmentStatus(
    assessment: EditorialAssessmentRecord,
    toStatus: EditorialStatus,
  ) {
    if (!actor || isBusy) {
      return;
    }
    setErrorMessage(null);
    setErrorDetails([]);
    setStatusMessage(null);
    setIsBusy(true);
    try {
      const result = await editorialService.transitionAssessmentStatus(actor, {
        assessment,
        toStatus,
      });
      if (result.kind !== 'OK') {
        setErrorMessage(result.message);
        return;
      }
      const updated = result.data;
      setLinkedAssessments((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setStatusMessage(t('editorial.assessmentStatusUpdated'));
      if (toStatus === 'PUBLISHED') {
        showToast({ message: t('toast.assessmentPublished'), variant: 'success' });
      }
    } finally {
      setIsBusy(false);
    }
  }

  const backButton = (
    <div>
      <button
        type="button"
        onClick={() => navigate('more')}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden={true} />
        <span>{t('editorial.backToMoreAction')}</span>
      </button>
    </div>
  );

  const dualValidationStatus = useMemo(() => {
    if (!selectedResource) {
      return null;
    }
    return hasDualValidation(reviews, selectedResource.version, {
      authorUserId: selectedResource.authorUserId,
    });
  }, [reviews, selectedResource]);

  const canCreateOrEditSelected = Boolean(
    actor &&
      (isCreatingNew ||
        !selectedResource ||
        (canModifyPublishedVersionInPlace(selectedResource.status) &&
          (hasPermission(actor.roles, 'MANAGE_EDITORIAL_PUBLICATION') ||
            (hasPermission(actor.roles, 'CREATE_EDIT_OWN_DRAFT') &&
              selectedResource.authorUserId === actor.userId &&
              (selectedResource.status === 'DRAFT' ||
                selectedResource.status === 'REVISION_REQUIRED'))))),
  );

  const canReviewScientific = Boolean(
    actor && canSubmitValidationTrack(actor.roles, 'SCIENTIFIC'),
  );
  const canReviewPedagogical = Boolean(
    actor && canSubmitValidationTrack(actor.roles, 'PEDAGOGICAL'),
  );
  const effectiveReviewTrack: ReviewTrack =
    reviewTrack === 'SCIENTIFIC' && !canReviewScientific && canReviewPedagogical
      ? 'PEDAGOGICAL'
      : reviewTrack === 'PEDAGOGICAL' && !canReviewPedagogical && canReviewScientific
        ? 'SCIENTIFIC'
        : reviewTrack;
  const canManagePublication = Boolean(
    actor && hasPermission(actor.roles, 'MANAGE_EDITORIAL_PUBLICATION'),
  );
  const canSuspend = Boolean(
    actor && hasPermission(actor.roles, 'SUSPEND_PUBLISHED_CONTENT'),
  );
  const isSelectedAuthorSelf = Boolean(
    actor && selectedResource && selectedResource.authorUserId === actor.userId,
  );
  const isImmutableSelected = Boolean(
    selectedResource && !canModifyPublishedVersionInPlace(selectedResource.status),
  );

  const scientificApproved = reviews.some(
    (r) =>
      r.track === 'SCIENTIFIC' &&
      r.outcome === 'APPROVED' &&
      r.actorType === 'HUMAN_REVIEWER',
  );
  const pedagogicalApproved = reviews.some(
    (r) =>
      r.track === 'PEDAGOGICAL' &&
      r.outcome === 'APPROVED' &&
      r.actorType === 'HUMAN_REVIEWER',
  );

  const hasSavedResource = Boolean(selectedResource && !isCreatingNew);
  const effectiveActiveTab: EditorSubTab = hasSavedResource ? activeTab : 'drafting';
  const activeStepIndex = selectedResource ? getLifecycleStepIndex(selectedResource.status) : 0;

  return (
    <div className="space-y-6">
      {backButton}

      <div className="space-y-2 text-start">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          {t('editorial.title')}
        </h1>
        <p className="text-base leading-relaxed text-[var(--text-secondary)]">
          {t('editorial.intro')}
        </p>
      </div>

      <NonClinicalNotice compact={true} />

      {isUnconfigured ? (
        <HonestStateCard
          icon={FilePenLine}
          badge={t('status.connectedOnlyBadge')}
          title={t('editorial.unconfiguredTitle')}
          description={t('editorial.unconfiguredDescription')}
          variant="connected"
        />
      ) : !isOnline ? (
        <HonestStateCard
          icon={WifiOff}
          badge={t('pwa.offlineBadge')}
          title={t('editorial.offlineTitle')}
          description={t('editorial.offlineDescription')}
          variant="connected"
        />
      ) : !actor ? (
        <HonestStateCard
          icon={Lock}
          badge={t('status.connectedOnlyBadge')}
          title={t('editorial.authRequiredTitle')}
          description={t('editorial.authRequiredDescription')}
          variant="connected"
        />
      ) : !hasEditorialAccess ? (
        <HonestStateCard
          icon={ShieldAlert}
          badge={t('status.connectedOnlyBadge')}
          title={t('editorial.forbiddenTitle')}
          description={t('editorial.forbiddenDescription')}
          variant="connected"
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
          {/* Master Sidebar: Filterable Editorial Resource Queue */}
          <aside className="space-y-4 lg:sticky lg:top-20">
            <Card className="space-y-4 text-start">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="brand">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{t('editorial.connectedBadge')}</span>
                </Badge>
                <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                  {filteredResources.length} {t('editorial.resourcesCountLabel')}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void loadResources()}
                  disabled={isLoading || isBusy}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{t('editorial.refreshAction')}</span>
                </button>

                {hasPermission(actor.roles, 'CREATE_EDIT_OWN_DRAFT') ? (
                  <button
                    type="button"
                    onClick={handleStartNewDraft}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3 py-2 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)]"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                    <span>{t('editorial.newDraftAction')}</span>
                  </button>
                ) : null}
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="editorial-search-filter"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {t('editorial.searchFilterLabel')}
                  </label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                      aria-hidden={true}
                    />
                    <input
                      id="editorial-search-filter"
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder={t('editorial.searchFilterPlaceholder')}
                      className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] py-2 ps-9 pe-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="editorial-status-filter"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {t('editorial.statusFilterLabel')}
                  </label>
                  <select
                    id="editorial-status-filter"
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value as 'ALL' | EditorialStatus)
                    }
                    className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="ALL">{t('editorial.allStatuses')}</option>
                    {EDITORIAL_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {t(`editorial.statuses.${status}`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="editorial-service-filter"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {t('editorial.serviceFilterLabel')}
                  </label>
                  <select
                    id="editorial-service-filter"
                    value={serviceFilter}
                    onChange={(event) => setServiceFilter(event.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="ALL">{t('editorial.allServices')}</option>
                    {hospitalServices.map((serviceItem) => (
                      <option key={serviceItem.id} value={serviceItem.id}>
                        {resolveLocalizedText(serviceItem.title, i18n.language)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredResources.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t('editorial.emptyResourcesTitle')}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {t('editorial.emptyResourcesDescription')}
                  </p>
                </div>
              ) : (
                <ul className="max-h-[45dvh] space-y-2 overflow-y-auto pe-1 lg:max-h-[calc(100dvh-24rem)]">
                  {filteredResources.map((resource) => {
                    const isSelected = !isCreatingNew && selectedResourceId === resource.id;
                    const displayTitle =
                      i18n.language === 'ar' && resource.titleAr
                        ? resource.titleAr
                        : resource.titleFr;
                    return (
                      <li key={resource.id}>
                        <button
                          type="button"
                          onClick={() => void handleSelectResource(resource)}
                          aria-pressed={isSelected}
                          className={`flex min-h-14 w-full flex-col items-start gap-1.5 rounded-xl border p-3 text-start transition-colors ${
                            isSelected
                              ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] ring-1 ring-[var(--brand-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          <div className="flex w-full flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                            <span className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold text-[var(--text-primary)]">
                              {displayTitle}
                            </span>
                            <Badge
                              variant={getEditorialStatusVariant(resource.status)}
                              className="shrink-0 self-start"
                            >
                              {t(`editorial.statuses.${resource.status}`)}
                            </Badge>
                          </div>
                          <span className="text-xs tabular-nums text-[var(--text-muted)]">
                            <span dir="ltr" lang="fr">
                              {resource.canonicalSlug} · v{resource.version}
                            </span>{' '}
                            · {t(`resourceKind.${resource.kind}`)}
                          </span>
                          {(resource.domainIds ?? []).length > 0 ? (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {(resource.domainIds ?? []).map((serviceId) => (
                                <span
                                  key={`${resource.id}-${serviceId}`}
                                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                                >
                                  {serviceTitleById.get(serviceId) ?? serviceId}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </aside>

          {/* Detail Panel: Stepper + 4 Sub-Tabs */}
          <div ref={editorPanelRef} className="min-w-0 scroll-mt-20 space-y-5">
            <div aria-live="polite" className="space-y-3">
              {errorMessage ? (
                <StatusAlert variant="error" message={errorMessage} details={errorDetails} />
              ) : null}
              {statusMessage ? <StatusAlert variant="success" message={statusMessage} /> : null}
            </div>

            {isCreatingNew || selectedResource || hasPermission(actor.roles, 'CREATE_EDIT_OWN_DRAFT') ? (
              <div className="space-y-4">
                {/* Lifecycle Stepper & Resource Header */}
                {hasSavedResource && selectedResource ? (
                  <Card className="space-y-4 text-start">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={getEditorialStatusVariant(selectedResource.status)}>
                            {t(`editorial.statuses.${selectedResource.status}`)}
                          </Badge>
                          <span
                            dir="ltr"
                            lang="fr"
                            className="text-xs font-medium tabular-nums text-[var(--text-muted)]"
                          >
                            {selectedResource.canonicalSlug} · v{selectedResource.version}
                          </span>
                        </div>
                        <h2 className="text-lg font-bold text-[var(--text-primary)]">
                          {i18n.language === 'ar' && selectedResource.titleAr
                            ? selectedResource.titleAr
                            : selectedResource.titleFr}
                        </h2>
                      </div>

                      {isImmutableSelected ? (
                        <button
                          type="button"
                          onClick={() => void handleCreateNewVersion()}
                          disabled={isBusy}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                        >
                          <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                          <span>{t('editorial.createNewVersionButton')}</span>
                        </button>
                      ) : null}
                    </div>

                    <nav aria-label={t('editorial.lifecycleStepperLabel')}>
                      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {LIFECYCLE_STEPS.map((step, index) => {
                          const isCompleted = index < activeStepIndex;
                          const isCurrent = index === activeStepIndex;
                          return (
                            <li
                              key={step.status}
                              aria-current={isCurrent ? 'step' : undefined}
                              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                isCurrent
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                                  : isCompleted
                                    ? 'border-[var(--success-border)]/50 bg-[var(--success-bg)] text-[var(--success-text)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              <span
                                aria-hidden={true}
                                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                                  isCurrent
                                    ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                                    : isCompleted
                                      ? 'bg-[var(--success-border)] text-white'
                                      : 'bg-[var(--surface-card)] text-[var(--text-muted)]'
                                }`}
                              >
                                {isCompleted ? '✓' : index + 1}
                              </span>
                              <span className="truncate">{t(step.labelKey)}</span>
                            </li>
                          );
                        })}
                      </ol>
                    </nav>

                    {isImmutableSelected ? (
                      <div className="rounded-xl border border-[var(--notice-border)]/70 bg-[var(--notice-bg)] p-3 text-xs font-medium text-[var(--notice-text)]">
                        {t('editorial.immutableNotice')}
                      </div>
                    ) : null}
                  </Card>
                ) : null}

                {/* 4 Clean Sub-Tabs */}
                <div
                  role="tablist"
                  aria-label={t('editorial.tabsLabel')}
                  className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 shadow-[var(--shadow-card)] sm:grid-cols-4"
                >
                  {(
                    [
                      { id: 'drafting', label: t('editorial.tabDrafting'), count: null, disabled: false },
                      {
                        id: 'assessments',
                        label: t('editorial.tabAssessments'),
                        count: hasSavedResource ? linkedAssessments.length : null,
                        disabled: !hasSavedResource,
                      },
                      {
                        id: 'validation',
                        label: t('editorial.tabValidation'),
                        count: hasSavedResource ? reviews.length : null,
                        disabled: !hasSavedResource,
                      },
                      {
                        id: 'media',
                        label: t('editorial.tabMediaGovernance'),
                        count: hasSavedResource ? mediaAssets.length : null,
                        disabled: !hasSavedResource,
                      },
                    ] as const
                  ).map((tab) => {
                    const isSelected = effectiveActiveTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`editorial-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        disabled={tab.disabled}
                        aria-selected={isSelected}
                        aria-controls={`editorial-panel-${tab.id}`}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 sm:px-3 sm:text-xs ${
                          isSelected
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-text)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="truncate">{tab.label}</span>
                        {tab.count !== null ? (
                          <span className="rounded-full bg-[var(--surface-card)] px-1.5 py-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                            {tab.count}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {!hasSavedResource ? (
                  <p className="text-start text-xs text-[var(--text-muted)]">
                    {t('editorial.saveFirstHint')}
                  </p>
                ) : null}

                {/* TAB 1: Rédaction (FR / AR) + Live Preview */}
                {effectiveActiveTab === 'drafting' ? (
                  <section
                    id="editorial-panel-drafting"
                    role="tabpanel"
                    aria-labelledby="editorial-tab-drafting"
                  >
                    <Card className="space-y-4 text-start">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-semibold text-[var(--text-primary)]">
                          {t('editorial.draftSectionTitle')} —{' '}
                          {isCreatingNew || !selectedResource
                            ? t('editorial.createDraftTitle')
                            : t('editorial.editDraftTitle')}
                        </h2>

                        <div
                          role="group"
                          aria-label={t('editorial.editorModeGroupLabel')}
                          className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5"
                        >
                          <button
                            type="button"
                            aria-pressed={editorMode === 'edit'}
                            onClick={() => setEditorMode('edit')}
                            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                              editorMode === 'edit'
                                ? 'bg-[var(--surface-card)] text-[var(--brand-text)] shadow-sm'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <FilePenLine className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                            <span>{t('editorial.editorModeEdit')}</span>
                          </button>
                          <button
                            type="button"
                            aria-pressed={editorMode === 'preview'}
                            onClick={() => setEditorMode('preview')}
                            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                              editorMode === 'preview'
                                ? 'bg-[var(--surface-card)] text-[var(--brand-text)] shadow-sm'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                            <span>{t('editorial.editorModePreview')}</span>
                          </button>
                        </div>
                      </div>

                      {editorMode === 'preview' ? (
                        <div className="space-y-4">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              aria-pressed={previewLang === 'fr'}
                              onClick={() => setPreviewLang('fr')}
                              className={`min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                                previewLang === 'fr'
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {t('editorial.previewLangFr')}
                            </button>
                            <button
                              type="button"
                              aria-pressed={previewLang === 'ar'}
                              onClick={() => setPreviewLang('ar')}
                              className={`min-h-11 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                                previewLang === 'ar'
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {t('editorial.previewLangAr')}
                            </button>
                          </div>

                          <div
                            dir={previewLang === 'ar' ? 'rtl' : 'ltr'}
                            lang={previewLang}
                            className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 text-start shadow-[var(--shadow-card)] sm:p-6"
                          >
                            <div className="space-y-1.5 border-b border-[var(--border-subtle)] pb-4">
                              <Badge variant="brand">{t(`resourceKind.${kindInput}`)}</Badge>
                              <h3 className="text-xl font-bold text-[var(--text-primary)]">
                                {(previewLang === 'ar' ? titleArInput : titleFrInput) || '—'}
                              </h3>
                              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                                {(previewLang === 'ar' ? summaryArInput : summaryFrInput) || '—'}
                              </p>
                            </div>

                            {(previewLang === 'ar' ? bodyArInput : bodyFrInput).trim().length > 0 ? (
                              <StructuredContentRenderer
                                markdown={previewLang === 'ar' ? bodyArInput : bodyFrInput}
                                fontSize="md"
                              />
                            ) : (
                              <p className="text-sm text-[var(--text-muted)]">
                                {t('editorial.previewEmptyHint')}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <form
                          onSubmit={(event) => void handleSaveDraft(event)}
                          className="space-y-4"
                        >
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-slug"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.slugLabel')}
                            </label>
                            <input
                              id="editorial-slug"
                              type="text"
                              dir="ltr"
                              lang="fr"
                              value={slugInput}
                              onChange={(event) => setSlugInput(event.target.value)}
                              placeholder={t('editorial.slugPlaceholder')}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-version"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.versionLabel')}
                            </label>
                            <input
                              id="editorial-version"
                              type="text"
                              dir="ltr"
                              lang="fr"
                              value={versionInput}
                              onChange={(event) => setVersionInput(event.target.value)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-kind"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.kindLabel')}
                            </label>
                            <select
                              id="editorial-kind"
                              value={kindInput}
                              onChange={(event) => setKindInput(event.target.value as ResourceKind)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"
                            >
                              {RESOURCE_KINDS.map((kind) => (
                                <option key={kind} value={kind}>
                                  {t(`resourceKind.${kind}`)}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <HospitalServiceSelector
                          id="editorial-hospital-services"
                          label={t('editorial.servicesLabel')}
                          services={hospitalServices}
                          selectedIds={domainIdsInput}
                          onChange={setDomainIdsInput}
                          language={i18n.language}
                          disabled={!canCreateOrEditSelected || isBusy}
                          emptyHint={t('editorial.servicesEmptyHint')}
                          toggleLabel={t('editorial.servicesToggleLabel')}
                          searchPlaceholder={t('editorial.servicesSearchPlaceholder')}
                          selectedCountLabel={t('editorial.servicesSelectedCount')}
                          noMatchLabel={t('editorial.servicesNoMatch')}
                          removeActionLabel={t('editorial.removeServiceAction')}
                        />

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-title-fr"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.titleFrLabel')}
                            </label>
                            <input
                              id="editorial-title-fr"
                              type="text"
                              dir="ltr"
                              lang="fr"
                              value={titleFrInput}
                              onChange={(event) => setTitleFrInput(event.target.value)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-title-ar"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.titleArLabel')}
                            </label>
                            <input
                              id="editorial-title-ar"
                              type="text"
                              dir="rtl"
                              lang="ar"
                              value={titleArInput}
                              onChange={(event) => setTitleArInput(event.target.value)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-summary-fr"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.summaryFrLabel')}
                            </label>
                            <textarea
                              id="editorial-summary-fr"
                              rows={2}
                              dir="ltr"
                              lang="fr"
                              value={summaryFrInput}
                              onChange={(event) => setSummaryFrInput(event.target.value)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-summary-ar"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.summaryArLabel')}
                            </label>
                            <textarea
                              id="editorial-summary-ar"
                              rows={2}
                              dir="rtl"
                              lang="ar"
                              value={summaryArInput}
                              onChange={(event) => setSummaryArInput(event.target.value)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-body-fr"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.bodyFrLabel')}
                            </label>
                            <textarea
                              id="editorial-body-fr"
                              rows={10}
                              dir="ltr"
                              lang="fr"
                              value={bodyFrInput}
                              onChange={(event) => setBodyFrInput(event.target.value)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="min-h-64 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 font-mono text-sm leading-relaxed text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-body-ar"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.bodyArLabel')}
                            </label>
                            <textarea
                              id="editorial-body-ar"
                              rows={10}
                              dir="rtl"
                              lang="ar"
                              value={bodyArInput}
                              onChange={(event) => setBodyArInput(event.target.value)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="min-h-64 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-sm leading-relaxed text-[var(--text-primary)] disabled:opacity-60"
                            />
                          </div>
                        </div>

                        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                          <label className="flex min-h-11 items-start gap-2.5 text-xs text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={nonClinicalConfirmed}
                              onChange={(event) => setNonClinicalConfirmed(event.target.checked)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                            />
                            <span>{t('editorial.nonClinicalConfirmLabel')}</span>
                          </label>

                          <label className="flex min-h-11 items-start gap-2.5 text-xs text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={zeroPatientConfirmed}
                              onChange={(event) => setZeroPatientConfirmed(event.target.checked)}
                              disabled={!canCreateOrEditSelected || isBusy}
                              className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                            />
                            <span>{t('editorial.zeroPatientConfirmLabel')}</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          {canCreateOrEditSelected ? (
                            <button
                              type="submit"
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                            >
                              <FilePenLine className="h-4 w-4 shrink-0" aria-hidden={true} />
                              <span>
                                {isBusy
                                  ? t('editorial.savingButton')
                                  : t('editorial.saveDraftButton')}
                              </span>
                            </button>
                          ) : null}

                          {selectedResource &&
                          !isCreatingNew &&
                          (selectedResource.status === 'DRAFT' ||
                            selectedResource.status === 'REVISION_REQUIRED') &&
                          hasPermission(actor.roles, 'SUBMIT_FOR_REVIEW') ? (
                            <button
                              type="button"
                              onClick={() => void handleSubmitForReview()}
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--brand-primary)] bg-[var(--brand-soft)] px-4 py-2 text-sm font-semibold text-[var(--brand-text)] disabled:opacity-60"
                            >
                              <Send
                                className="h-4 w-4 shrink-0 rtl:-scale-x-100"
                                aria-hidden={true}
                              />
                              <span>{t('editorial.submitReviewButton')}</span>
                            </button>
                          ) : null}
                        </div>
                      </form>
                      )}
                    </Card>
                  </section>
                ) : null}

                {/* TAB 2: QCM liés */}
                {effectiveActiveTab === 'assessments' && hasSavedResource && selectedResource ? (
                  <section
                    id="editorial-panel-assessments"
                    role="tabpanel"
                    aria-labelledby="editorial-tab-assessments"
                  >
                    <Card className="space-y-4 text-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <ClipboardCheck
                            className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                            aria-hidden={true}
                          />
                          <h2 className="text-base font-semibold text-[var(--text-primary)]">
                            {t('editorial.linkedAssessmentsSectionTitle')}
                          </h2>
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                          {t('editorial.linkedAssessmentFormativeHint')}
                        </p>
                      </div>

                      {linkedAssessments.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {t('editorial.linkedAssessmentsEmpty')}
                        </p>
                      ) : (
                        <div className="space-y-4">
                          {linkedAssessments.map((assessment) => {
                            const canEditAssessment = assertCanEditEditorialAssessment(
                              assessment,
                              actor.roles,
                            ).allowed;
                            const canSubmitAssessment =
                              validateEditorialAssessmentTransition(assessment.status, 'IN_REVIEW')
                                .ok &&
                              assertCanTransitionEditorialAssessment(
                                assessment.status,
                                'IN_REVIEW',
                                actor.roles,
                              ).allowed;
                            const canPublishAssessment =
                              validateEditorialAssessmentTransition(assessment.status, 'PUBLISHED')
                                .ok &&
                              assertCanTransitionEditorialAssessment(
                                assessment.status,
                                'PUBLISHED',
                                actor.roles,
                              ).allowed;
                            const canSuspendAssessment =
                              validateEditorialAssessmentTransition(assessment.status, 'SUSPENDED')
                                .ok &&
                              assertCanTransitionEditorialAssessment(
                                assessment.status,
                                'SUSPENDED',
                                actor.roles,
                              ).allowed;
                            const isEditingThis = editingAssessmentId === assessment.id;
                            const displayAssessmentTitle =
                              i18n.language === 'ar' && assessment.titleAr
                                ? assessment.titleAr
                                : assessment.titleFr;

                            return (
                              <div
                                key={assessment.id}
                                className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="space-y-1">
                                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                                      {displayAssessmentTitle}
                                    </h3>
                                    {assessment.titleAr &&
                                    assessment.titleAr !== displayAssessmentTitle ? (
                                      <p
                                        dir="rtl"
                                        lang="ar"
                                        className="text-xs font-medium text-[var(--text-secondary)]"
                                      >
                                        {assessment.titleAr}
                                      </p>
                                    ) : null}
                                    <p className="text-xs tabular-nums text-[var(--text-muted)]">
                                      {t(`assessments.formats.${assessment.format}`)} · v
                                      {assessment.version} ·{' '}
                                      {formatColonLabel(
                                        t('editorial.assessmentPassingScoreLabel'),
                                        i18n.language,
                                      )}{' '}
                                      {assessment.passingScorePercent}% ·{' '}
                                      {assessment.questions.length}{' '}
                                      {t('editorial.assessmentQuestionsCountLabel')}
                                    </p>
                                  </div>

                                  <Badge variant={getEditorialStatusVariant(assessment.status)}>
                                    {t(`editorial.statuses.${assessment.status}`)}
                                  </Badge>
                                </div>

                                <div className="grid gap-2 sm:grid-cols-2">
                                  <p
                                    dir="ltr"
                                    lang="fr"
                                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5 text-start text-xs text-[var(--text-secondary)]"
                                  >
                                    <span className="font-semibold text-[var(--text-primary)]">
                                      {formatColonLabel(
                                        t('editorial.assessmentPreviewFrLabel'),
                                        i18n.language,
                                      )}{' '}
                                    </span>
                                    {assessment.instructionsFr}
                                  </p>
                                  {assessment.instructionsAr ? (
                                    <p
                                      dir="rtl"
                                      lang="ar"
                                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5 text-start text-xs text-[var(--text-secondary)]"
                                    >
                                      <span className="font-semibold text-[var(--text-primary)]">
                                        {formatColonLabel(
                                          t('editorial.assessmentPreviewArLabel'),
                                          i18n.language,
                                        )}{' '}
                                      </span>
                                      {assessment.instructionsAr}
                                    </p>
                                  ) : null}
                                </div>

                                {isEditingThis ? (
                                  <form
                                    onSubmit={(event) =>
                                      void handleSaveAssessmentEdit(event, assessment)
                                    }
                                    className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5"
                                  >
                                    <div className="grid gap-3 sm:grid-cols-2">
                                      <div className="space-y-1">
                                        <label
                                          htmlFor={`assessment-title-fr-${assessment.id}`}
                                          className="block text-xs font-semibold text-[var(--text-primary)]"
                                        >
                                          {t('editorial.assessmentTitleFrLabel')}
                                        </label>
                                        <input
                                          id={`assessment-title-fr-${assessment.id}`}
                                          type="text"
                                          dir="ltr"
                                          lang="fr"
                                          value={assessmentTitleFr}
                                          onChange={(event) =>
                                            setAssessmentTitleFr(event.target.value)
                                          }
                                          disabled={isBusy}
                                          className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                                        />
                                      </div>

                                      <div className="space-y-1">
                                        <label
                                          htmlFor={`assessment-title-ar-${assessment.id}`}
                                          className="block text-xs font-semibold text-[var(--text-primary)]"
                                        >
                                          {t('editorial.assessmentTitleArLabel')}
                                        </label>
                                        <input
                                          id={`assessment-title-ar-${assessment.id}`}
                                          type="text"
                                          dir="rtl"
                                          lang="ar"
                                          value={assessmentTitleAr}
                                          onChange={(event) =>
                                            setAssessmentTitleAr(event.target.value)
                                          }
                                          disabled={isBusy}
                                          className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                                        />
                                      </div>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2">
                                      <div className="space-y-1">
                                        <label
                                          htmlFor={`assessment-instructions-fr-${assessment.id}`}
                                          className="block text-xs font-semibold text-[var(--text-primary)]"
                                        >
                                          {t('editorial.assessmentInstructionsFrLabel')}
                                        </label>
                                        <textarea
                                          id={`assessment-instructions-fr-${assessment.id}`}
                                          rows={2}
                                          dir="ltr"
                                          lang="fr"
                                          value={assessmentInstructionsFr}
                                          onChange={(event) =>
                                            setAssessmentInstructionsFr(event.target.value)
                                          }
                                          disabled={isBusy}
                                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-sm text-[var(--text-primary)]"
                                        />
                                      </div>

                                      <div className="space-y-1">
                                        <label
                                          htmlFor={`assessment-instructions-ar-${assessment.id}`}
                                          className="block text-xs font-semibold text-[var(--text-primary)]"
                                        >
                                          {t('editorial.assessmentInstructionsArLabel')}
                                        </label>
                                        <textarea
                                          id={`assessment-instructions-ar-${assessment.id}`}
                                          rows={2}
                                          dir="rtl"
                                          lang="ar"
                                          value={assessmentInstructionsAr}
                                          onChange={(event) =>
                                            setAssessmentInstructionsAr(event.target.value)
                                          }
                                          disabled={isBusy}
                                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-sm text-[var(--text-primary)]"
                                        />
                                      </div>
                                    </div>

                                    <div className="grid gap-3 sm:grid-cols-2">
                                      <div className="space-y-1">
                                        <label
                                          htmlFor={`assessment-passing-${assessment.id}`}
                                          className="block text-xs font-semibold text-[var(--text-primary)]"
                                        >
                                          {t('editorial.assessmentPassingScoreInputLabel')}
                                        </label>
                                        <input
                                          id={`assessment-passing-${assessment.id}`}
                                          type="number"
                                          min={0}
                                          max={100}
                                          value={assessmentPassingScore}
                                          onChange={(event) =>
                                            setAssessmentPassingScore(Number(event.target.value))
                                          }
                                          disabled={isBusy}
                                          className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)]"
                                        />
                                      </div>

                                      <div className="space-y-1">
                                        <label
                                          htmlFor={`assessment-version-${assessment.id}`}
                                          className="block text-xs font-semibold text-[var(--text-primary)]"
                                        >
                                          {t('editorial.assessmentVersionLabel')}
                                        </label>
                                        <input
                                          id={`assessment-version-${assessment.id}`}
                                          type="text"
                                          dir="ltr"
                                          lang="fr"
                                          value={assessmentVersion}
                                          onChange={(event) =>
                                            setAssessmentVersion(event.target.value)
                                          }
                                          disabled={isBusy}
                                          className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                                        />
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="submit"
                                        disabled={isBusy}
                                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                                      >
                                        {t('editorial.assessmentSaveButton')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={handleCancelEditAssessment}
                                        disabled={isBusy}
                                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)]"
                                      >
                                        {t('editorial.assessmentCancelEditButton')}
                                      </button>
                                    </div>
                                  </form>
                                ) : null}

                                <ol className="space-y-2.5">
                                  {assessment.questions.map((question, qIndex) => {
                                    const correctSet = new Set(question.correctOptionIds);
                                    return (
                                      <li
                                        key={question.id}
                                        className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs"
                                      >
                                        <div className="space-y-1">
                                          <p className="font-semibold text-[var(--text-primary)]">
                                            Q{qIndex + 1} · {question.prompt.fr}
                                          </p>
                                          {question.prompt.ar ? (
                                            <p
                                              dir="rtl"
                                              lang="ar"
                                              className="font-medium text-[var(--text-secondary)]"
                                            >
                                              {question.prompt.ar}
                                            </p>
                                          ) : null}
                                        </div>

                                        <ul className="space-y-1 ps-3">
                                          {question.options.map((option) => {
                                            const isCorrect = correctSet.has(option.id);
                                            return (
                                              <li
                                                key={option.id}
                                                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 ${
                                                  isCorrect
                                                    ? 'border border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]'
                                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                                                }`}
                                              >
                                                <div className="space-y-0.5">
                                                  <span className="block">{option.label.fr}</span>
                                                  {option.label.ar ? (
                                                    <span
                                                      dir="rtl"
                                                      lang="ar"
                                                      className="block text-[11px]"
                                                    >
                                                      {option.label.ar}
                                                    </span>
                                                  ) : null}
                                                </div>
                                                {isCorrect ? (
                                                  <span className="shrink-0 rounded-full bg-[var(--brand-primary)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-on-primary)]">
                                                    {t('editorial.assessmentCorrectOptionBadge')}
                                                  </span>
                                                ) : null}
                                              </li>
                                            );
                                          })}
                                        </ul>

                                        <div className="rounded-lg bg-[var(--surface-subtle)] p-2 text-[11px] text-[var(--text-secondary)]">
                                          <span className="font-semibold text-[var(--text-primary)]">
                                            {formatColonLabel(
                                              t('editorial.assessmentRationaleLabel'),
                                              i18n.language,
                                            )}{' '}
                                          </span>
                                          {question.rationale.fr}
                                          {question.rationale.ar ? (
                                            <p dir="rtl" lang="ar" className="mt-0.5">
                                              {question.rationale.ar}
                                            </p>
                                          ) : null}
                                        </div>
                                      </li>
                                    );
                                  })}
                                </ol>

                                <div className="flex flex-wrap gap-2.5">
                                  {canEditAssessment && !isEditingThis ? (
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditAssessment(assessment)}
                                      disabled={isBusy}
                                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-60"
                                    >
                                      <FilePenLine className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                                      <span>{t('editorial.assessmentEditButton')}</span>
                                    </button>
                                  ) : null}

                                  {canSubmitAssessment ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleTransitionAssessmentStatus(
                                          assessment,
                                          'IN_REVIEW',
                                        )
                                      }
                                      disabled={isBusy}
                                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--brand-primary)] bg-[var(--brand-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-text)] disabled:opacity-60"
                                    >
                                      <Send
                                        className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100"
                                        aria-hidden={true}
                                      />
                                      <span>{t('editorial.assessmentSubmitReviewButton')}</span>
                                    </button>
                                  ) : null}

                                  {canPublishAssessment ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleTransitionAssessmentStatus(
                                          assessment,
                                          'PUBLISHED',
                                        )
                                      }
                                      disabled={isBusy}
                                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                                    >
                                      <CheckCircle2
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-hidden={true}
                                      />
                                      <span>{t('editorial.assessmentPublishButton')}</span>
                                    </button>
                                  ) : null}

                                  {canSuspendAssessment ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleTransitionAssessmentStatus(
                                          assessment,
                                          'SUSPENDED',
                                        )
                                      }
                                      disabled={isBusy}
                                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--danger-text)] disabled:opacity-60"
                                    >
                                      {t('editorial.assessmentSuspendButton')}
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </Card>
                  </section>
                ) : null}

                {/* TAB 3: Validation */}
                {effectiveActiveTab === 'validation' && hasSavedResource && selectedResource ? (
                  <section
                    id="editorial-panel-validation"
                    role="tabpanel"
                    aria-labelledby="editorial-tab-validation"
                  >
                    <Card className="space-y-4 text-start">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-semibold text-[var(--text-primary)]">
                          {t('editorial.reviewsSectionTitle')}
                        </h2>

                        {dualValidationStatus ? (
                          <Badge variant={dualValidationStatus.valid ? 'brand' : 'notice'}>
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                            <span>
                              {dualValidationStatus.valid
                                ? t('editorial.dualValidationReadyBadge')
                                : t('editorial.dualValidationPendingBadge')}
                            </span>
                          </Badge>
                        ) : null}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                          <p className="text-xs font-semibold text-[var(--text-secondary)]">
                            {t('editorial.scientificStatusLabel')}
                          </p>
                          <div className="mt-1.5">
                            <Badge variant={scientificApproved ? 'success' : 'neutral'}>
                              {scientificApproved
                                ? t('editorial.approvedBadge')
                                : t('editorial.pendingBadge')}
                            </Badge>
                          </div>
                        </div>

                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                          <p className="text-xs font-semibold text-[var(--text-secondary)]">
                            {t('editorial.pedagogicalStatusLabel')}
                          </p>
                          <div className="mt-1.5">
                            <Badge variant={pedagogicalApproved ? 'success' : 'neutral'}>
                              {pedagogicalApproved
                                ? t('editorial.approvedBadge')
                                : t('editorial.pendingBadge')}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      {isSelectedAuthorSelf ? (
                        <p className="rounded-xl border border-[var(--notice-border)] bg-[var(--notice-bg)] p-3 text-xs font-medium text-[var(--notice-text)]">
                          {t('editorial.selfValidationWarning')}
                        </p>
                      ) : null}

                      {selectedResource.status === 'IN_REVIEW' &&
                      !isSelectedAuthorSelf &&
                      (canReviewScientific || canReviewPedagogical) ? (
                        <form
                          onSubmit={(event) => void handleSubmitReview(event)}
                          className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                              <label
                                htmlFor="review-track-select"
                                className="block text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {t('editorial.reviewTrackLabel')}
                              </label>
                              <select
                                id="review-track-select"
                                value={effectiveReviewTrack}
                                onChange={(event) =>
                                  setReviewTrack(event.target.value as ReviewTrack)
                                }
                                disabled={isBusy}
                                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                              >
                                {REVIEW_TRACKS.filter((track) =>
                                  track === 'SCIENTIFIC'
                                    ? canReviewScientific
                                    : canReviewPedagogical,
                                ).map((track) => (
                                  <option key={track} value={track}>
                                    {t(`editorial.tracks.${track}`)}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label
                                htmlFor="review-outcome-select"
                                className="block text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {t('editorial.reviewOutcomeLabel')}
                              </label>
                              <select
                                id="review-outcome-select"
                                value={reviewOutcome}
                                onChange={(event) =>
                                  setReviewOutcome(event.target.value as ReviewOutcome)
                                }
                                disabled={isBusy}
                                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                              >
                                {REVIEW_OUTCOMES.map((outcome) => (
                                  <option key={outcome} value={outcome}>
                                    {t(`editorial.outcomes.${outcome}`)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {reviewOutcome === 'REJECTED' ? (
                            <div className="space-y-1">
                              <label
                                htmlFor="review-rejection-target"
                                className="block text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {t('editorial.rejectionTargetLabel')}
                              </label>
                              <select
                                id="review-rejection-target"
                                value={rejectionTarget}
                                onChange={(event) =>
                                  setRejectionTarget(event.target.value as RejectionTargetStatus)
                                }
                                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)] sm:max-w-xs"
                              >
                                <option value="REVISION_REQUIRED">
                                  {t('editorial.statuses.REVISION_REQUIRED')}
                                </option>
                                <option value="ARCHIVED">
                                  {t('editorial.statuses.ARCHIVED')}
                                </option>
                              </select>
                            </div>
                          ) : null}

                          <div className="space-y-1">
                            <label
                              htmlFor="review-reason-input"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.reviewReasonLabel')}
                            </label>
                            <textarea
                              id="review-reason-input"
                              rows={2}
                              value={reviewReason}
                              onChange={(event) => setReviewReason(event.target.value)}
                              placeholder={t('editorial.reviewReasonPlaceholder')}
                              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-sm text-[var(--text-primary)]"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={isBusy}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden={true} />
                            <span>{t('editorial.submitDecisionButton')}</span>
                          </button>
                        </form>
                      ) : null}

                      {reviews.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {t('editorial.noReviewsYet')}
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {reviews.map((review) => (
                            <li
                              key={review.id}
                              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {t(`editorial.tracks.${review.track}`)} —{' '}
                                  {t(`editorial.outcomes.${review.outcome}`)}
                                </span>
                                <span className="break-all tabular-nums text-[var(--text-muted)]">
                                  {review.reviewerId} · {review.actorType} ·{' '}
                                  <time dateTime={review.reviewedAt}>
                                    {formatLocaleDateTime(review.reviewedAt, i18n.language)}
                                  </time>
                                </span>
                              </div>
                              {review.reason ? (
                                <p className="mt-1 text-[var(--text-secondary)]">{review.reason}</p>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </Card>
                  </section>
                ) : null}

                {/* TAB 4: Médias & Gouvernance */}
                {effectiveActiveTab === 'media' && hasSavedResource && selectedResource ? (
                  <section
                    id="editorial-panel-media"
                    role="tabpanel"
                    aria-labelledby="editorial-tab-media"
                    className="space-y-5"
                  >
                    <Card className="space-y-4 text-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Paperclip
                            className="h-4 w-4 shrink-0 text-[var(--brand-text)]"
                            aria-hidden={true}
                          />
                          <h2 className="text-base font-semibold text-[var(--text-primary)]">
                            {t('editorial.mediaSectionTitle')}
                          </h2>
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                          {t('editorial.mediaSectionHint')}
                        </p>
                      </div>

                      {signedUrlPreview ? (
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-xs">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {t('editorial.mediaSignedUrlReady')}{' '}
                          </span>
                          <a
                            href={signedUrlPreview}
                            target="_blank"
                            rel="noopener noreferrer"
                            dir="ltr"
                            className="break-all font-medium text-[var(--brand-text)] underline"
                          >
                            {signedUrlPreview}
                          </a>
                        </div>
                      ) : null}

                      {mediaAssets.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {t('editorial.mediaEmpty')}
                        </p>
                      ) : (
                        <ul className="space-y-2.5">
                          {mediaAssets.map((asset) => {
                            const title =
                              i18n.language === 'ar' && asset.titleAr
                                ? asset.titleAr
                                : asset.titleFr;
                            return (
                              <li
                                key={asset.id}
                                className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                    {title}
                                  </p>
                                  <p className="text-xs tabular-nums text-[var(--text-muted)]">
                                    <span dir="ltr">{asset.fileName}</span> · {asset.mimeType} ·{' '}
                                    {formatLocalizedBytes(asset.sizeBytes, i18n.language)}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleRequestSignedUrl(asset.storagePath)}
                                    disabled={isBusy}
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                                  >
                                    <Download className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                                    <span>{t('editorial.downloadMediaButton')}</span>
                                  </button>

                                  {canManageEditorialMedia(actor.roles) &&
                                  canModifyPublishedVersionInPlace(selectedResource.status) ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteMedia(asset.id)}
                                      disabled={isBusy}
                                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--danger-text)]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                                      <span>{t('editorial.deleteMediaButton')}</span>
                                    </button>
                                  ) : null}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {canManageEditorialMedia(actor.roles) &&
                      canModifyPublishedVersionInPlace(selectedResource.status) ? (
                        <form
                          onSubmit={(event) => void handleUploadMedia(event)}
                          className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
                        >
                          <div className="space-y-1">
                            <label
                              htmlFor="editorial-media-file"
                              className="block text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {t('editorial.mediaFileLabel')}
                            </label>
                            <input
                              id="editorial-media-file"
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                              onChange={(event) =>
                                setSelectedFile(event.target.files?.[0] ?? null)
                              }
                              disabled={isBusy}
                              className="block min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2 text-xs text-[var(--text-primary)]"
                            />
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                              <label
                                htmlFor="editorial-media-title-fr"
                                className="block text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {t('editorial.mediaTitleFrLabel')}
                              </label>
                              <input
                                id="editorial-media-title-fr"
                                type="text"
                                dir="ltr"
                                lang="fr"
                                value={mediaTitleFr}
                                onChange={(event) => setMediaTitleFr(event.target.value)}
                                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label
                                htmlFor="editorial-media-title-ar"
                                className="block text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {t('editorial.mediaTitleArLabel')}
                              </label>
                              <input
                                id="editorial-media-title-ar"
                                type="text"
                                dir="rtl"
                                lang="ar"
                                value={mediaTitleAr}
                                onChange={(event) => setMediaTitleAr(event.target.value)}
                                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                              />
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1">
                              <label
                                htmlFor="editorial-media-alt-fr"
                                className="block text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {t('editorial.mediaAltFrLabel')}
                              </label>
                              <input
                                id="editorial-media-alt-fr"
                                type="text"
                                dir="ltr"
                                lang="fr"
                                value={mediaAltFr}
                                onChange={(event) => setMediaAltFr(event.target.value)}
                                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                              />
                            </div>

                            <div className="space-y-1">
                              <label
                                htmlFor="editorial-media-alt-ar"
                                className="block text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {t('editorial.mediaAltArLabel')}
                              </label>
                              <input
                                id="editorial-media-alt-ar"
                                type="text"
                                dir="rtl"
                                lang="ar"
                                value={mediaAltAr}
                                onChange={(event) => setMediaAltAr(event.target.value)}
                                className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                              />
                            </div>
                          </div>

                          <label className="flex min-h-11 items-start gap-2.5 text-xs text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={mediaZeroPatientConfirmed}
                              onChange={(event) =>
                                setMediaZeroPatientConfirmed(event.target.checked)
                              }
                              className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                            />
                            <span>{t('editorial.mediaZeroPatientConfirmLabel')}</span>
                          </label>

                          <button
                            type="submit"
                            disabled={isBusy || !selectedFile}
                            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                          >
                            <Upload className="h-4 w-4 shrink-0" aria-hidden={true} />
                            <span>
                              {isBusy
                                ? t('editorial.uploadingMediaButton')
                                : t('editorial.uploadMediaButton')}
                            </span>
                          </button>
                        </form>
                      ) : null}
                    </Card>

                    {canManagePublication || canSuspend ? (
                      <Card className="space-y-4 text-start">
                        <h2 className="text-base font-semibold text-[var(--text-primary)]">
                          {t('editorial.governanceSectionTitle')}
                        </h2>

                        <div className="space-y-1">
                          <label
                            htmlFor="editorial-transition-reason"
                            className="block text-xs font-semibold text-[var(--text-primary)]"
                          >
                            {t('editorial.transitionReasonLabel')}
                          </label>
                          <input
                            id="editorial-transition-reason"
                            type="text"
                            value={transitionReason}
                            onChange={(event) => setTransitionReason(event.target.value)}
                            placeholder={t('editorial.transitionReasonPlaceholder')}
                            className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                          />
                        </div>

                        {selectedResource.status === 'SUSPENDED' ? (
                          <label className="flex min-h-11 items-start gap-2.5 text-xs text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={noErrorVerified}
                              onChange={(event) => setNoErrorVerified(event.target.checked)}
                              className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                            />
                            <span>{t('editorial.noErrorVerifiedLabel')}</span>
                          </label>
                        ) : null}

                        <div className="flex flex-wrap gap-2.5">
                          {canManagePublication && selectedResource.status === 'IN_REVIEW' ? (
                            <button
                              type="button"
                              onClick={() => void handleTransitionStatus('READY_FOR_PUBLICATION')}
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                            >
                              {t('editorial.markReadyButton')}
                            </button>
                          ) : null}

                          {canManagePublication &&
                          selectedResource.status === 'READY_FOR_PUBLICATION' ? (
                            <button
                              type="button"
                              onClick={() => void handleTransitionStatus('PUBLISHED')}
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                            >
                              {t('editorial.publishButton')}
                            </button>
                          ) : null}

                          {canManagePublication && selectedResource.status === 'PUBLISHED' ? (
                            <button
                              type="button"
                              onClick={() => void handleTransitionStatus('UPDATE_NEEDED')}
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-60"
                            >
                              {t('editorial.markUpdateNeededButton')}
                            </button>
                          ) : null}

                          {canSuspend &&
                          (selectedResource.status === 'PUBLISHED' ||
                            selectedResource.status === 'UPDATE_NEEDED') ? (
                            <button
                              type="button"
                              onClick={() => void handleTransitionStatus('SUSPENDED')}
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--danger-text)] disabled:opacity-60"
                            >
                              {t('editorial.suspendButton')}
                            </button>
                          ) : null}

                          {canManagePublication && selectedResource.status === 'SUSPENDED' ? (
                            <button
                              type="button"
                              onClick={() => void handleTransitionStatus('PUBLISHED')}
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-on-primary)] disabled:opacity-60"
                            >
                              {t('editorial.republishFromSuspendedButton')}
                            </button>
                          ) : null}

                          {canManagePublication && selectedResource.status !== 'ARCHIVED' ? (
                            <button
                              type="button"
                              onClick={() => void handleTransitionStatus('ARCHIVED')}
                              disabled={isBusy}
                              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] disabled:opacity-60"
                            >
                              {t('editorial.archiveButton')}
                            </button>
                          ) : null}
                        </div>
                      </Card>
                    ) : null}
                  </section>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
