import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminGovernanceService,
  createEditorialWorkflowService,
} from '../../application';
import { IspLearnDatabase } from '../index';
import {
  createAdminGovernanceAdapterFromEnv,
  createEditorialAdapterFromEnv,
  createLocalNoopAdminAdapter,
  createLocalNoopEditorialAdapter,
  createLocalNoopMediaAdapter,
  createMediaStorageAdapterFromEnv,
  createSupabaseAdminAdapter,
  createSupabaseEditorialAdapter,
  createSupabaseMediaAdapter,
} from './index';

const phase5MigrationSql = import.meta.glob<string>(
  '../../../../supabase/migrations/202612100006_editorial_media_p1_and_governance.sql',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

const NOW = '2026-12-10T15:00:00.000Z';
let activeDbs: IspLearnDatabase[] = [];

function createTestDb(suffix: string): IspLearnDatabase {
  const db = new IspLearnDatabase(
    `isp-learn-phase5-infra-${suffix}-${Math.random().toString(36).slice(2, 10)}`,
  );
  activeDbs.push(db);
  return db;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const db of activeDbs) {
    db.close();
    await db.delete();
  }
  activeDbs = [];
});

describe('SQL Migration 202612100006 — Médias P1, Double Validation & Audit Lecture Seule', () => {
  it('définit editorial_media_assets (D-18/MIME/tailles), anti-auto-validation et isp_list_audit_logs', () => {
    const entries = Object.values(phase5MigrationSql);
    expect(entries).toHaveLength(1);
    const sql = entries[0];

    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.editorial_media_assets');
    expect(sql).toContain('contains_real_patient_data boolean NOT NULL DEFAULT false CHECK (contains_real_patient_data = false)');
    expect(sql).toContain("'application/pdf', 'image/png', 'image/jpeg', 'image/webp'");
    expect(sql).toContain('10485760');
    expect(sql).toContain('5242880');
    expect(sql).toContain('isp_guard_validation_review_insert');
    expect(sql).toContain('vr_sci.reviewer_id <> vr_ped.reviewer_id');
    expect(sql).toContain('vr_sci.reviewer_id <> NEW.author_user_id');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.isp_list_audit_logs');
    expect(sql).toContain("'ADMINISTRATEUR', 'RESPONSABLE_EDITORIAL'");
    expect(sql).toContain('REVOKE UPDATE, TRUNCATE ON TABLE public.editorial_media_assets');
  });
});

describe('Phase 5 Adapters — LOCAL_NOOP vs REMOTE_SUPABASE, Médias P1 hors IndexedDB & Audit Lecture Seule', () => {
  it('bascule proprement sur LOCAL_NOOP sans variables d’environnement', async () => {
    expect(createEditorialAdapterFromEnv({}).mode).toBe('LOCAL_NOOP');
    expect(createMediaStorageAdapterFromEnv({}).mode).toBe('LOCAL_NOOP');
    expect(createAdminGovernanceAdapterFromEnv({}).mode).toBe('LOCAL_NOOP');

    const editorialService = createEditorialWorkflowService({
      editorialPort: createLocalNoopEditorialAdapter(),
      mediaPort: createLocalNoopMediaAdapter(),
    });
    const adminService = createAdminGovernanceService({
      adminPort: createLocalNoopAdminAdapter(),
    });

    const actor = { userId: 'user-1', roles: ['ADMINISTRATEUR'] as const };
    await expect(editorialService.listResources(actor)).resolves.toMatchObject({
      kind: 'NOT_CONFIGURED',
    });
    await expect(editorialService.listMediaAssets(actor, 'res-1')).resolves.toMatchObject({
      kind: 'NOT_CONFIGURED',
    });
    await expect(adminService.listManagedUsers(actor)).resolves.toMatchObject({
      kind: 'NOT_CONFIGURED',
    });
    await expect(adminService.listAuditLogs(actor)).resolves.toMatchObject({
      kind: 'NOT_CONFIGURED',
    });
  });

  it('applique la double validation distincte, bloque auto-validation, et garde les médias P1 hors IndexedDB', async () => {
    const db = createTestDb('no-idb-media');
    await db.open();

    const resourcesTable = [
      {
        id: 'res-1',
        canonical_slug: 'hygiene-mains',
        version: '1.0.0',
        kind: 'PROCEDURE',
        title_fr: 'Hygiène des mains',
        summary_fr: 'Procédure validée.',
        domain_ids: ['dom-hygiene-prevention'],
        status: 'IN_REVIEW',
        author_user_id: 'author-1',
        non_clinical_disclaimer: true,
        contains_real_patient_data: false,
        created_at: NOW,
        updated_at: NOW,
      },
    ];
    const reviewsTable = [
      {
        id: 'rev-sci-1',
        resource_id: 'res-1',
        version: '1.0.0',
        track: 'SCIENTIFIC',
        outcome: 'APPROVED',
        reviewer_id: 'sci-1',
        actor_type: 'HUMAN_REVIEWER',
        reviewed_at: NOW,
      },
    ];

    const editorialAdapter = createSupabaseEditorialAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      isOnline: () => true,
      clientFactory: () => ({
        listResources: async () => ({ rows: resourcesTable }),
        listReviews: async () => ({ rows: reviewsTable }),
        insertDraft: async (payload) => ({
          row: {
            id: 'res-2',
            ...payload,
            created_at: NOW,
            updated_at: NOW,
          },
        }),
        updateDraft: async (id, payload) => ({
          row: {
            ...resourcesTable[0],
            id,
            ...payload,
            updated_at: NOW,
          },
        }),
        insertReview: async (payload) => ({
          row: { id: 'rev-new', ...payload, reviewed_at: NOW },
        }),
        transitionStatus: async (id, payload) => ({
          row: {
            ...resourcesTable[0],
            id,
            status: payload.status,
            status_reason: payload.status_reason,
            updated_at: NOW,
          },
        }),
        fetchResourceById: async () => ({ row: resourcesTable[0] }),
        listAssessmentsForResource: async () => ({ rows: [] }),
        updateAssessment: async () => ({ row: null }),
        transitionAssessmentStatus: async () => ({ row: null }),
      }),
    });

    const uploadBinaryMock = vi.fn(async () => ({}));
    const insertAssetMetadataMock = vi.fn(async (payload) => ({
      row: {
        ...payload,
        created_at: NOW,
      },
    }));
    const createSignedUrlMock = vi.fn(async () => ({
      signedUrl: 'https://project.supabase.co/storage/v1/object/sign/editorial-media-p1/doc.pdf',
    }));

    const mediaAdapter = createSupabaseMediaAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      isOnline: () => true,
      createId: () => '11111111-1111-4111-8111-111111111111',
      now: () => NOW,
      clientFactory: () => ({
        listAssets: async () => ({ rows: [] }),
        uploadBinary: uploadBinaryMock,
        removeBinary: async () => ({}),
        insertAssetMetadata: insertAssetMetadataMock,
        fetchAssetStoragePath: async () => ({ storagePath: null }),
        deleteAssetMetadata: async () => ({}),
        createSignedUrl: createSignedUrlMock,
      }),
    });

    const service = createEditorialWorkflowService({
      editorialPort: editorialAdapter,
      mediaPort: mediaAdapter,
      isOnline: () => true,
      now: () => NOW,
    });

    // Tentative de transition READY_FOR_PUBLICATION avec une seule piste : bloquée
    const leadActor = { userId: 'lead-1', roles: ['RESPONSABLE_EDITORIAL'] as const };
    const missingSecondTrack = await service.transitionStatus(leadActor, {
      resource: {
        id: 'res-1',
        canonicalSlug: 'hygiene-mains',
        version: '1.0.0',
        kind: 'PROCEDURE',
        titleFr: 'Hygiène des mains',
        summaryFr: 'Procédure validée.',
        status: 'IN_REVIEW',
        authorUserId: 'author-1',
        nonClinicalDisclaimer: true,
        containsRealPatientData: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
      toStatus: 'READY_FOR_PUBLICATION',
    });
    expect(missingSecondTrack).toMatchObject({
      kind: 'ERROR',
      code: 'DUAL_VALIDATION_REQUIRED',
    });

    // Upload média P1 sur brouillon : réussit via Supabase Storage sans rien écrire dans IndexedDB
    const authorActor = { userId: 'author-1', roles: ['AUTEUR'] as const };
    const draftResource = {
      id: 'res-draft',
      canonicalSlug: 'schema-perfusion',
      version: '1.0.0',
      kind: 'SHEET' as const,
      titleFr: 'Schéma perfusion',
      summaryFr: 'Fiche mémo.',
      status: 'DRAFT' as const,
      authorUserId: 'author-1',
      nonClinicalDisclaimer: true as const,
      containsRealPatientData: false as const,
      createdAt: NOW,
      updatedAt: NOW,
    };

    const uploadResult = await service.uploadMediaAsset(authorActor, {
      resource: draftResource,
      fileName: 'protocole-perfusion.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 120_000,
      content: new Uint8Array([1, 2, 3]),
      titleFr: 'Protocole perfusion PDF',
      containsRealPatientData: false,
    });

    expect(uploadResult.kind).toBe('OK');
    expect(uploadBinaryMock).toHaveBeenCalledTimes(1);
    expect(insertAssetMetadataMock).toHaveBeenCalledTimes(1);

    // Vérification stricte qu'aucun store IndexedDB J1 n'a été pollué par les médias P1
    expect(await db.resources_catalog.count()).toBe(0);
    expect(await db.resource_contents.count()).toBe(0);
    expect(await db.sync_outbox_meta.count()).toBe(0);

    const signed = await service.getSignedMediaUrl(
      authorActor,
      'resources/res-draft/v1.0.0/11111111-1111-4111-8111-111111111111-protocole-perfusion.pdf',
    );
    expect(signed.kind).toBe('OK');
    expect(createSignedUrlMock).toHaveBeenCalledTimes(1);

    // Création / mise à jour / nouvelle version avec domain_ids (Services hospitaliers)
    const listed = await service.listResources(authorActor);
    expect(listed.kind).toBe('OK');
    if (listed.kind === 'OK') {
      expect(listed.data[0]?.domainIds).toEqual(['dom-hygiene-prevention']);
    }

    const createdWithServices = await service.createDraft(authorActor, {
      canonicalSlug: 'triage-umc-v1',
      version: '1.0.0',
      kind: 'PROCEDURE',
      titleFr: 'Triage aux urgences',
      summaryFr: 'Repères UMC.',
      domainIds: ['dom-urgences', 'dom-reanimation'],
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });
    expect(createdWithServices.kind).toBe('OK');
    if (createdWithServices.kind === 'OK') {
      expect(createdWithServices.data.domainIds).toEqual(['dom-urgences', 'dom-reanimation']);
    }

    const updatedWithServices = await service.updateDraft(authorActor, draftResource, {
      canonicalSlug: draftResource.canonicalSlug,
      version: draftResource.version,
      kind: draftResource.kind,
      titleFr: draftResource.titleFr,
      summaryFr: draftResource.summaryFr,
      domainIds: ['dom-cardiologie'],
      nonClinicalDisclaimer: true,
      containsRealPatientData: false,
    });
    expect(updatedWithServices.kind).toBe('OK');
    if (updatedWithServices.kind === 'OK') {
      expect(updatedWithServices.data.domainIds).toEqual(['dom-cardiologie']);
    }

    const branchedVersion = await service.createNewVersionFromPublished(
      authorActor,
      {
        ...draftResource,
        id: 'res-1',
        status: 'PUBLISHED',
      },
      '1.1.0',
    );
    expect(branchedVersion.kind).toBe('OK');
    if (branchedVersion.kind === 'OK') {
      expect(branchedVersion.data.domainIds).toEqual(['dom-hygiene-prevention']);
    }
  });

  it('garantit l’isolation lecture seule d’audit_logs et les privilèges ADMINISTRATEUR vs RESPONSABLE_EDITORIAL', async () => {
    const assignRoleMock = vi.fn(async () => ({}));
    const revokeRoleMock = vi.fn(async () => ({}));
    const listAuditLogsMock = vi.fn(async () => ({
      rows: [
        {
          id: 'aud-1',
          actor_user_id: 'admin-1',
          actor_role: 'ADMINISTRATEUR',
          actor_type: 'HUMAN_USER',
          action: 'ROLE_ASSIGNED',
          target_type: 'user_role_assignment',
          target_id: 'user-2',
          reason: 'Nomination relecteur pédagogique.',
          metadata: { role: 'RELECTEUR_PEDAGOGIQUE' },
          occurred_at: NOW,
        },
      ],
    }));

    const adminAdapter = createSupabaseAdminAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      isOnline: () => true,
      clientFactory: () => ({
        listProfiles: async () => ({
          rows: [
            {
              id: 'user-2',
              display_name: 'Nadia Infirmière',
              preferred_locale: 'fr',
              is_active: true,
              updated_at: NOW,
            },
          ],
        }),
        listAllRoleAssignments: async () => ({
          rows: [{ user_id: 'user-2', role: 'APPRENANT' }],
        }),
        assignRole: assignRoleMock,
        revokeRole: revokeRoleMock,
        listAuditLogs: listAuditLogsMock,
      }),
    });

    // Le port AdminGovernancePort ne doit exposer aucune méthode de mutation sur audit_logs
    expect('updateAuditLog' in adminAdapter).toBe(false);
    expect('deleteAuditLog' in adminAdapter).toBe(false);

    const adminService = createAdminGovernanceService({
      adminPort: adminAdapter,
      isOnline: () => true,
    });

    // RESPONSABLE_EDITORIAL peut lire audit_logs mais ne peut pas gérer les rôles
    const editorialLead = { userId: 'lead-1', roles: ['RESPONSABLE_EDITORIAL'] as const };
    const leadAudit = await adminService.listAuditLogs(editorialLead);
    expect(leadAudit.kind).toBe('OK');

    const leadAssign = await adminService.assignRole(
      editorialLead,
      'user-2',
      'AUTEUR',
      'Tentative non autorisée',
    );
    expect(leadAssign.kind).toBe('FORBIDDEN');
    expect(assignRoleMock).not.toHaveBeenCalled();

    // APPRENANT / AUTEUR ne peuvent lire ni les rôles ni audit_logs
    const author = { userId: 'author-1', roles: ['AUTEUR'] as const };
    await expect(adminService.listAuditLogs(author)).resolves.toMatchObject({ kind: 'FORBIDDEN' });

    // ADMINISTRATEUR peut attribuer un rôle (avec contrôle D-18 sur le motif)
    const admin = { userId: 'admin-1', roles: ['ADMINISTRATEUR'] as const };
    const patientReasonBlocked = await adminService.assignRole(
      admin,
      'user-2',
      'AUTEUR',
      'Contact 0550123456',
    );
    expect(patientReasonBlocked).toMatchObject({
      kind: 'ERROR',
      code: 'PATIENT_DATA_DETECTED',
    });

    const validAssign = await adminService.assignRole(
      admin,
      'user-2',
      'RELECTEUR_PEDAGOGIQUE',
      'Nomination validée.',
    );
    expect(validAssign.kind).toBe('OK');
    expect(assignRoleMock).toHaveBeenCalledTimes(1);

    // Auto-révocation bloquée
    const selfRevoke = await adminService.revokeRole(admin, 'admin-1', 'ADMINISTRATEUR');
    expect(selfRevoke).toMatchObject({ kind: 'ERROR', code: 'VALIDATION_ERROR' });
    expect(revokeRoleMock).not.toHaveBeenCalled();
  });

  it('gère les évaluations QCM liées (Zod, D-18/BR-15, transitions et RBAC)', async () => {
    const noopEditorial = createLocalNoopEditorialAdapter();
    await expect(noopEditorial.listAssessmentsForResource('res-1')).resolves.toMatchObject({
      kind: 'NOT_CONFIGURED',
    });

    const assessmentRow = {
      id: 'assess-1',
      resource_id: 'res-1',
      learning_path_id: null,
      format: 'MCQ',
      title_fr: 'Évaluation : Prévention des infections',
      title_ar: 'تقييم: الوقاية من العدوى',
      instructions_fr: 'Choisissez la bonne réponse.',
      instructions_ar: 'اختر الإجابة الصحيحة.',
      passing_score_percent: 70,
      questions: [
        {
          id: 'q1',
          prompt: {
            fr: 'Méthode de référence ?',
            ar: 'الطريقة المرجعية؟',
          },
          options: [
            { id: 'opt-a', label: { fr: 'FHA', ar: 'الفرك بالكحول' } },
            { id: 'opt-b', label: { fr: 'Aucune', ar: 'لا شيء' } },
          ],
          correctOptionIds: ['opt-a'],
          rationale: {
            fr: 'La FHA est la référence.',
            ar: 'الفرك بالكحول هو المرجع.',
          },
        },
      ],
      status: 'DRAFT',
      version: '1.0.0',
      updated_at: NOW,
    };

    const updateAssessmentMock = vi.fn(async (_id, payload) => {
      Object.assign(assessmentRow, payload, { updated_at: NOW });
      return { row: { ...assessmentRow } };
    });
    const transitionAssessmentMock = vi.fn(async (_id, payload) => {
      assessmentRow.status = payload.status;
      return { row: { ...assessmentRow } };
    });

    const editorialAdapter = createSupabaseEditorialAdapter({
      supabaseUrl: 'https://project.supabase.co',
      supabaseAnonKey: 'anon-key',
      isOnline: () => true,
      clientFactory: () => ({
        listResources: async () => ({ rows: [] }),
        listReviews: async () => ({ rows: [] }),
        insertDraft: async () => ({ row: null }),
        updateDraft: async () => ({ row: null }),
        insertReview: async () => ({ row: null }),
        transitionStatus: async () => ({ row: null }),
        fetchResourceById: async () => ({ row: null }),
        listAssessmentsForResource: async () => ({ rows: [{ ...assessmentRow }] }),
        updateAssessment: updateAssessmentMock,
        transitionAssessmentStatus: transitionAssessmentMock,
      }),
    });

    const service = createEditorialWorkflowService({
      editorialPort: editorialAdapter,
      mediaPort: createLocalNoopMediaAdapter(),
      isOnline: () => true,
      now: () => NOW,
    });

    const author = { userId: 'author-1', roles: ['AUTEUR'] as const };
    const lead = { userId: 'lead-1', roles: ['RESPONSABLE_EDITORIAL'] as const };

    const listRes = await service.listAssessmentsForResource(author, 'res-1');
    expect(listRes.kind).toBe('OK');
    if (listRes.kind !== 'OK') {
      throw new Error('Expected OK');
    }
    expect(listRes.data).toHaveLength(1);
    expect(listRes.data[0].titleAr).toBe('تقييم: الوقاية من العدوى');

    // Blocage D-18 sur mise à jour du QCM
    const blockedUpdate = await service.updateAssessment(author, listRes.data[0], {
      format: 'MCQ',
      titleFr: 'QCM patient@hopital.dz',
      instructionsFr: 'Consignes.',
      passingScorePercent: 70,
      questions: listRes.data[0].questions,
      version: '1.0.0',
    });
    expect(blockedUpdate).toMatchObject({ kind: 'ERROR', code: 'PATIENT_DATA_DETECTED' });
    expect(updateAssessmentMock).not.toHaveBeenCalled();

    // Mise à jour valide
    const validUpdate = await service.updateAssessment(author, listRes.data[0], {
      format: 'MCQ',
      titleFr: 'Évaluation : Prévention des infections (v2)',
      titleAr: 'تقييم: الوقاية من العدوى',
      instructionsFr: 'Choisissez la bonne réponse.',
      instructionsAr: 'اختر الإجابة الصحيحة.',
      passingScorePercent: 75,
      questions: listRes.data[0].questions,
      version: '1.0.1',
    });
    expect(validUpdate.kind).toBe('OK');
    expect(updateAssessmentMock).toHaveBeenCalledTimes(1);

    // AUTEUR peut soumettre DRAFT -> IN_REVIEW mais ne peut pas publier
    const currentAfterUpdate = validUpdate.kind === 'OK' ? validUpdate.data : listRes.data[0];
    const submitRes = await service.transitionAssessmentStatus(author, {
      assessment: currentAfterUpdate,
      toStatus: 'IN_REVIEW',
    });
    expect(submitRes.kind).toBe('OK');
    expect(submitRes.kind === 'OK' ? submitRes.data.status : null).toBe('IN_REVIEW');

    const authorPublishBlocked = await service.transitionAssessmentStatus(author, {
      assessment: submitRes.kind === 'OK' ? submitRes.data : currentAfterUpdate,
      toStatus: 'PUBLISHED',
    });
    expect(authorPublishBlocked.kind).toBe('FORBIDDEN');

    // RESPONSABLE_EDITORIAL publie IN_REVIEW -> PUBLISHED puis suspend
    const publishRes = await service.transitionAssessmentStatus(lead, {
      assessment: submitRes.kind === 'OK' ? submitRes.data : currentAfterUpdate,
      toStatus: 'PUBLISHED',
    });
    expect(publishRes.kind).toBe('OK');
    expect(publishRes.kind === 'OK' ? publishRes.data.status : null).toBe('PUBLISHED');

    const suspendRes = await service.transitionAssessmentStatus(lead, {
      assessment: publishRes.kind === 'OK' ? publishRes.data : currentAfterUpdate,
      toStatus: 'SUSPENDED',
    });
    expect(suspendRes.kind).toBe('OK');
    expect(suspendRes.kind === 'OK' ? suspendRes.data.status : null).toBe('SUSPENDED');
  });
});
