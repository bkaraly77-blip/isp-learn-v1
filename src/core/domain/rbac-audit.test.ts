import { describe, expect, it } from 'vitest';
import {
  AUDIT_ACTIONS,
  ISP_ROLES,
  IspLearnError,
  assertAuditLogAppendOnly,
  assertHasPermission,
  canAssignRole,
  canReadAuditLogs,
  canSubmitValidationTrack,
  hasPermission,
  isIspRole,
  validateAuditLogEntry,
  type AuditLogEntry,
} from './index';

const NOW = '2026-12-10T10:00:00.000Z';

describe('Domain RBAC — 6 Official Roles & Least Privilege', () => {
  it('defines the exact 6 official ISP-Learn roles', () => {
    expect(ISP_ROLES).toEqual([
      'APPRENANT',
      'AUTEUR',
      'RELECTEUR_SCIENTIFIQUE',
      'RELECTEUR_PEDAGOGIQUE',
      'RESPONSABLE_EDITORIAL',
      'ADMINISTRATEUR',
    ]);
    expect(isIspRole('APPRENANT')).toBe(true);
    expect(isIspRole('SUPER_ADMIN')).toBe(false);
  });

  it('enforces least-privilege permissions across all 6 roles', () => {
    expect(hasPermission(['APPRENANT'], 'READ_PUBLISHED_CATALOG')).toBe(true);
    expect(hasPermission(['APPRENANT'], 'CREATE_EDIT_OWN_DRAFT')).toBe(false);
    expect(hasPermission(['APPRENANT'], 'MANAGE_USER_ROLES')).toBe(false);
    expect(hasPermission(['APPRENANT'], 'READ_AUDIT_LOGS')).toBe(false);

    expect(hasPermission(['AUTEUR'], 'CREATE_EDIT_OWN_DRAFT')).toBe(true);
    expect(hasPermission(['AUTEUR'], 'MANAGE_EDITORIAL_PUBLICATION')).toBe(false);

    expect(canSubmitValidationTrack(['RELECTEUR_SCIENTIFIQUE'], 'SCIENTIFIC')).toBe(true);
    expect(canSubmitValidationTrack(['RELECTEUR_SCIENTIFIQUE'], 'PEDAGOGICAL')).toBe(false);

    expect(canSubmitValidationTrack(['RELECTEUR_PEDAGOGIQUE'], 'PEDAGOGICAL')).toBe(true);
    expect(canSubmitValidationTrack(['RELECTEUR_PEDAGOGIQUE'], 'SCIENTIFIC')).toBe(false);

    expect(canReadAuditLogs(['RESPONSABLE_EDITORIAL'])).toBe(true);
    expect(canAssignRole(['RESPONSABLE_EDITORIAL'])).toBe(false);

    expect(canAssignRole(['ADMINISTRATEUR'])).toBe(true);
    expect(canReadAuditLogs(['ADMINISTRATEUR'])).toBe(true);

    expect(() => assertHasPermission(['APPRENANT'], 'MANAGE_USER_ROLES')).toThrowError(
      IspLearnError,
    );
  });
});

describe('Domain Audit BR-16 & D-18 / BR-15 Guardrails', () => {
  it('enforces append-only immutability by rejecting UPDATE and DELETE operations', () => {
    expect(AUDIT_ACTIONS).toContain('ROLE_ASSIGNED');
    expect(AUDIT_ACTIONS).toContain('AUTH_SIGN_IN');
    expect(() => assertAuditLogAppendOnly('INSERT')).not.toThrow();

    try {
      assertAuditLogAppendOnly('UPDATE');
      expect.fail('UPDATE must throw AUDIT_IMMUTABILITY_VIOLATION');
    } catch (error) {
      expect(error).toBeInstanceOf(IspLearnError);
      expect((error as IspLearnError).code).toBe('AUDIT_IMMUTABILITY_VIOLATION');
    }

    try {
      assertAuditLogAppendOnly('DELETE');
      expect.fail('DELETE must throw AUDIT_IMMUTABILITY_VIOLATION');
    } catch (error) {
      expect(error).toBeInstanceOf(IspLearnError);
      expect((error as IspLearnError).code).toBe('AUDIT_IMMUTABILITY_VIOLATION');
    }
  });

  it('rejects real patient identifiers inside audit log reason or metadata (D-18 / BR-15)', () => {
    const cleanEntry: AuditLogEntry = {
      id: 'aud-1',
      actorUserId: 'usr-1',
      actorRole: 'ADMINISTRATEUR',
      actorType: 'HUMAN_USER',
      action: 'ROLE_ASSIGNED',
      targetType: 'user_role_assignment',
      targetId: 'usr-2',
      reason: 'Habilitation relecteur scientifique validée.',
      metadata: { role: 'RELECTEUR_SCIENTIFIQUE' },
      occurredAt: NOW,
    };
    expect(() => validateAuditLogEntry(cleanEntry)).not.toThrow();

    expect(() =>
      validateAuditLogEntry({
        ...cleanEntry,
        reason: 'Dossier patient NIN 198816001234567890',
      }),
    ).toThrowError(IspLearnError);

    expect(() =>
      validateAuditLogEntry({
        ...cleanEntry,
        metadata: { contact: 'infirmier.patient@example.dz' },
      }),
    ).toThrowError(IspLearnError);
  });
});
