// Sample mode computes every screen from the bundle; these numbers must equal the published evidence.
import { describe, expect, it } from 'vitest';
import manifest from '@/data/evidence-manifest.json';
import { createMockData } from '@/lib/mock-data';
import recordings from '@/lib/sample/agent-answers.json';
import templates from '@/lib/sample/agent-questions.json';

const instant = () => Promise.resolve();
const fresh = () => createMockData(instant);

describe('mock-data', () => {
  it('overview counts equal the evidence manifest', async () => {
    const overview = await fresh().overview();
    expect(overview.identities).toBe(manifest.counts.identities);
    expect(overview.access_assignments).toBe(manifest.counts.assignments);
    expect(overview.open_findings).toBe(manifest.open_findings);
    expect(overview.critical_findings).toBe(manifest.critical_findings);
    expect(Object.fromEntries(overview.use_cases.map((r) => [r.use_case, r.findings]))).toEqual(Object.fromEntries(manifest.use_cases.map((r) => [r.use_case, r.findings])));
  });

  it('lists the featured identity first and searches by name or email', async () => {
    const data = fresh();
    const all = await data.identities();
    expect(all[0].identity_id).toBe(manifest.featured_identity);
    expect((await data.identities(all[5].email.toUpperCase())).map((r) => r.identity_id)).toEqual([all[5].identity_id]);
  });

  it('builds Identity 360 detail and rejects unknown identities', async () => {
    const data = fresh();
    const detail = await data.identity(manifest.featured_identity);
    expect(detail.findings).toHaveLength(detail.finding_count);
    expect(detail.access.every((row) => row.entitlement_name.startsWith(row.application_name))).toBe(true);
    await expect(data.identity('ID-9999')).rejects.toThrow('Identity not found.');
  });

  it('keeps the first decision when a second arrives for the same finding', async () => {
    const data = fresh();
    const [first] = await data.queue();
    await data.decide({ proposal_id: first.proposal_id, decision: 'REJECT', request_id: 'request-0101', expected_status: 'OPEN' });
    await expect(data.decide({ proposal_id: first.proposal_id, decision: 'ACCEPT', request_id: 'request-0102', expected_status: 'OPEN' })).rejects.toThrow('already been decided');
    expect((await data.queue()).find((row) => row.proposal_id === first.proposal_id)?.status).toBe('REJECTED');
  });

  it('records decisions, rejects repeats, and treats an edit as accepted', async () => {
    const data = fresh();
    const [first, second] = await data.queue();
    const accepted = await data.decide({ proposal_id: first.proposal_id, decision: 'ACCEPT', request_id: 'request-0001', expected_status: 'OPEN' });
    expect(accepted.item.status).toBe('ACCEPTED');
    expect((await data.overview()).open_findings).toBe(manifest.open_findings - 1);
    await expect(data.decide({ proposal_id: first.proposal_id, decision: 'ACCEPT', request_id: 'request-0002', expected_status: 'OPEN' })).rejects.toThrow('already been decided');
    const edited = await data.decide({ proposal_id: second.proposal_id, decision: 'EDIT', final_value: 'Narrower access', request_id: 'request-0003', expected_status: 'OPEN' });
    expect(edited.item.status).toBe('ACCEPTED');
    expect((await data.decisions()).map((d) => d.proposal_id)).toEqual([second.proposal_id, first.proposal_id]);
  });

  it('replays every recorded agent answer for the featured identity, labelled as a sample', async () => {
    const data = fresh();
    const featured = (await data.identities())[0];
    expect(recordings.identity_id).toBe(featured.identity_id);
    expect(recordings.answers.map((a) => a.question)).toEqual(templates.map((t) => t.replace('{name}', featured.display_name)));
    for (const recorded of recordings.answers) {
      const answer = await data.ask(` ${recorded.question.toUpperCase()} `);
      expect(answer.source).toBe('sample');
      expect(answer.text).toBe(recorded.text);
      expect(answer.latency_ms).toBeNull();
    }
    await expect(data.ask('Who has the most admin access?')).rejects.toThrow('Switch to Live mode');
  });
});
