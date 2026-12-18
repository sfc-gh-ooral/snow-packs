// The generator is the single source of truth for both modes: deterministic, rule-based, and published.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without type declarations
import { buildModel, evidenceManifest } from '../scripts/generate-data.mjs';

type Row = Record<string, string | boolean | null | number>;
const model = buildModel() as Record<string, Row[]>;
const by = (table: string, key: string) => new Map(model[table].map((row) => [row[key] as string, row]));

describe('generate-data.mjs', () => {
  it('is deterministic for a seed and changes with the seed', () => {
    expect(JSON.stringify(buildModel())).toBe(JSON.stringify(model));
    expect(JSON.stringify(buildModel(1))).not.toBe(JSON.stringify(model));
  });

  it('every finding satisfies its detection rule', () => {
    const identities = by('identities', 'identity_id');
    const entitlements = by('entitlements', 'entitlement_id');
    const assignments = by('assignments', 'assignment_id');
    const resistant = new Set(model.authentication_methods.filter((row) => row.phishing_resistant).map((row) => row.identity_id));
    for (const p of model.remediation_proposals) {
      if (p.use_case === 'OWNERLESS_ACCESS') expect(entitlements.get(assignments.get(p.object_id as string)!.entitlement_id as string)!.owner_name).toBe('');
      else if (p.use_case === 'EXCESSIVE_ACCESS') {
        const a = assignments.get(p.object_id as string)!;
        expect(entitlements.get(a.entitlement_id as string)!.permission_code).toBe('ADMIN');
        expect(['Manager', 'Director']).not.toContain(identities.get(a.identity_id as string)!.title);
      } else if (p.use_case === 'STALE_LEAVER_ACCESS') expect(identities.get(p.identity_id as string)!.lifecycle_state).toBe('INACTIVE');
      else if (p.use_case === 'WEAK_AUTHENTICATION') expect(resistant.has(p.identity_id)).toBe(false);
      else if (p.use_case === 'POOR_DESCRIPTION') expect(entitlements.get(p.object_id as string)!.description).toBe('');
      else throw new Error(String(p.use_case));
    }
  });

  it('detection is exhaustive and every queue has volume', () => {
    const counts = Object.fromEntries(['OWNERLESS_ACCESS', 'STALE_LEAVER_ACCESS', 'WEAK_AUTHENTICATION', 'EXCESSIVE_ACCESS', 'POOR_DESCRIPTION'].map((c) => [c, model.remediation_proposals.filter((p) => p.use_case === c).length]));
    expect(Object.values(counts).every((n) => n >= 3)).toBe(true);
    const holders = new Set(model.assignments.map((a) => a.identity_id));
    expect(counts.STALE_LEAVER_ACCESS).toBe(model.identities.filter((i) => i.lifecycle_state === 'INACTIVE' && holders.has(i.identity_id)).length);
  });

  it('the featured identity has clearly the most findings', () => {
    const counts = new Map<string, number>();
    for (const p of model.remediation_proposals) counts.set(p.identity_id as string, (counts.get(p.identity_id as string) ?? 0) + 1);
    const ranked = [...counts.values()].sort((a, b) => b - a);
    expect(ranked[0]).toBeGreaterThanOrEqual(4);
    expect(ranked[0]).toBeGreaterThan(ranked[1]);
  });

  it('published manifest and bundle match a fresh build', () => {
    const manifest = JSON.parse(readFileSync('data/evidence-manifest.json', 'utf8'));
    expect(manifest).toEqual(evidenceManifest(model));
    const bundle = JSON.parse(readFileSync('lib/mock/identity.json', 'utf8'));
    expect(bundle.remediation_proposals).toEqual(model.remediation_proposals);
    expect(model.identities.every((row) => String(row.email).endsWith('@example.test'))).toBe(true);
  });
});
