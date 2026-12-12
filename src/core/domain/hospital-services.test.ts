import { describe, expect, it } from 'vitest';
import {
  HOSPITAL_SERVICES,
  HOSPITAL_SERVICE_IDS,
  buildDefaultHospitalServiceTaxonomyNodes,
  mergeHospitalServiceDomains,
} from './hospital-services';
import type { TaxonomyNode } from './entities';

const migrationSqlFiles = import.meta.glob<string>(
  '../../../supabase/migrations/202612120001_hospital_services_taxonomy.sql',
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

describe('Hospital Services Catalog (Services hospitaliers FR/AR)', () => {
  it('defines the 16 canonical hospital services with unique IDs, codes, and bilingual FR/AR titles', () => {
    expect(HOSPITAL_SERVICES).toHaveLength(16);
    expect(HOSPITAL_SERVICE_IDS).toEqual([
      'dom-urgences',
      'dom-reanimation',
      'dom-bloc-operatoire',
      'dom-medecine-interne',
      'dom-chirurgie',
      'dom-pediatrie',
      'dom-gyneco-obstetrique',
      'dom-cardiologie',
      'dom-pneumologie',
      'dom-orthopedie',
      'dom-maladies-infectieuses',
      'dom-nephrologie-hemodialyse',
      'dom-oncologie',
      'dom-psychiatrie',
      'dom-hygiene-prevention',
      'dom-soins-primaires',
    ]);

    const codes = new Set<string>();
    HOSPITAL_SERVICES.forEach((service, index) => {
      expect(service.order).toBe(index + 1);
      expect(service.title.fr.trim().length).toBeGreaterThan(0);
      expect(service.title.ar?.trim().length).toBeGreaterThan(0);
      expect(service.description.fr.trim().length).toBeGreaterThan(0);
      expect(service.description.ar?.trim().length).toBeGreaterThan(0);
      codes.add(service.code);
    });
    expect(codes.size).toBe(16);

    const nodes = buildDefaultHospitalServiceTaxonomyNodes('2026-12-12T00:00:00.000Z');
    expect(nodes).toHaveLength(16);
    expect(nodes.every((node) => node.kind === 'DOMAIN')).toBe(true);
  });

  it('merges synced overrides and custom domains cleanly without losing any of the 16 services', () => {
    const existing: TaxonomyNode[] = [
      {
        id: 'dom-urgences',
        kind: 'DOMAIN',
        code: 'SRV-01',
        title: {
          fr: 'Urgences Médico-Chirurgicales (UMC)',
          ar: 'الاستعجالات الطبية الجراحية',
        },
        order: 1,
        updatedAt: '2026-12-12T01:00:00.000Z',
      },
      {
        id: 'dom-hygiene',
        kind: 'DOMAIN',
        code: 'DOM-CUSTOM',
        title: { fr: 'Hygiène personnalisée', ar: 'نظافة مخصصة' },
        order: 99,
        updatedAt: '2026-12-12T01:00:00.000Z',
      },
    ];

    const merged = mergeHospitalServiceDomains(existing);
    expect(merged).toHaveLength(17);
    expect(merged[0]?.id).toBe('dom-urgences');
    expect(merged[0]?.updatedAt).toBe('2026-12-12T01:00:00.000Z');
    expect(merged[16]?.id).toBe('dom-hygiene');
  });

  it('matches the Supabase migration 202612120001_hospital_services_taxonomy.sql', () => {
    const entries = Object.values(migrationSqlFiles);
    expect(entries).toHaveLength(1);
    const sql = entries[0]!;

    expect(sql).toContain('idx_editorial_taxonomy_kind_order');
    expect(sql).toContain('idx_editorial_resources_domain_ids');
    expect(sql).toContain('idx_editorial_learning_paths_domain_ids');

    for (const service of HOSPITAL_SERVICES) {
      expect(sql).toContain(`'${service.id}'`);
      expect(sql).toContain(`'${service.code}'`);
      expect(sql).toContain(service.title.fr);
      expect(sql).toContain(service.title.ar!);
    }
  });
});
