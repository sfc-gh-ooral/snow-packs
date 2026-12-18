// Deterministic synthetic data for the Identity Governance Hygiene pack.
// One seeded model feeds both modes: data/csv/*.csv.gz (loaded by sql/setup.sql in Live mode) and
// lib/mock/identity.json (bundled Sample mode). No customer data or account identifiers are used.
// Findings are not hand-placed: the generator plants hygiene gaps, then detects every matching row.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SEED = 20261210;
export const AS_OF_DATE = '2026-12-01';
const IDENTITY_COUNT = 240;

const DEPARTMENTS = ['Finance', 'Operations', 'Risk', 'Engineering', 'Client Services', 'People'];
const TITLES = ['Analyst', 'Specialist', 'Associate', 'Engineer', 'Coordinator', 'Consultant'];
const MANAGER_TITLES = ['Manager', 'Director'];
const MANAGER_COUNT = 12;
const INACTIVE_RATE = 0.08;
const ADMIN_GRANT_RATE = 0.05;
const AUTH_WEIGHTS = [['PASSKEY', 8], ['TOTP', 3], ['PASSWORD', 1]];
const OWNERLESS_ENTITLEMENTS = [15, 9];
const BLANK_DESCRIPTION_ENTITLEMENTS = [4, 8, 11, 16];
const FIRST_NAMES = ['Avery', 'Jordan', 'Morgan', 'Riley', 'Taylor', 'Casey', 'Quinn', 'Robin', 'Alex', 'Jamie', 'Drew', 'Skyler', 'Reese', 'Parker', 'Rowan', 'Emerson'];
const LAST_NAMES = ['Parker', 'Ellis', 'Hayes', 'Brooks', 'Reed', 'Morgan', 'Blake', 'Carter', 'Lane', 'Foster', 'Grant', 'Hale', 'Monroe', 'Shaw', 'Vaughn', 'Wells'];
const APPLICATIONS = [
  ['APP-FINANCE', 'Finance', 'HIGH'],
  ['APP-PEOPLE', 'People Directory', 'MEDIUM'],
  ['APP-CLIENT', 'Client Workspace', 'HIGH'],
  ['APP-ANALYTICS', 'Analytics Studio', 'MEDIUM'],
  ['APP-PAYROLL', 'Payroll Hub', 'HIGH'],
  ['APP-SUPPORT', 'Support Desk', 'MEDIUM'],
];
export const USE_CASES = [
  ['OWNERLESS_ACCESS', 'Ownerless access', 5],
  ['STALE_LEAVER_ACCESS', 'Stale leaver access', 2],
  ['WEAK_AUTHENTICATION', 'Weak authentication', 7],
  ['EXCESSIVE_ACCESS', 'Excessive access', 10],
  ['POOR_DESCRIPTION', 'Poor descriptions', 14],
];

// Column order of every CSV; sql/setup.sql creates the tables with the same columns.
export const TABLES = {
  identities: ['identity_id', 'display_name', 'email', 'department', 'title', 'manager_name', 'lifecycle_state', 'joined_on', 'left_on'],
  applications: ['application_id', 'application_name', 'owner_name', 'criticality'],
  accounts: ['account_id', 'identity_id', 'account_name', 'account_status'],
  entitlements: ['entitlement_id', 'application_id', 'entitlement_name', 'permission_code', 'access_level', 'description', 'risk_level', 'owner_name'],
  directory_groups: ['group_id', 'group_name', 'description'],
  assignments: ['assignment_id', 'identity_id', 'entitlement_id', 'group_id', 'assigned_on', 'source', 'last_used_on'],
  authentication_methods: ['authentication_id', 'identity_id', 'method', 'enrolled_on', 'last_used_on', 'phishing_resistant'],
  remediation_proposals: ['proposal_id', 'use_case', 'use_case_label', 'object_type', 'object_id', 'object_name', 'identity_id', 'current_value', 'proposed_value', 'evidence', 'confidence', 'owner_name', 'severity', 'opened_on', 'sla_due_on', 'sla_state', 'status'],
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const day = (base, offset) => {
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const id = (prefix, n) => `${prefix}-${String(n).padStart(4, '0')}`;

export function buildModel(seed = SEED, asOf = AS_OF_DATE, identityCount = IDENTITY_COUNT) {
  const random = mulberry32(seed);
  const between = (low, high) => low + Math.floor(random() * (high - low)); // [low, high)
  const pick = (items) => items[between(0, items.length)];
  const weighted = (pairs) => {
    let roll = random() * pairs.reduce((sum, [, w]) => sum + w, 0);
    for (const [value, w] of pairs) if ((roll -= w) < 0) return value;
    return pairs.at(-1)[0];
  };

  const names = FIRST_NAMES.flatMap((first) => LAST_NAMES.map((last) => [first, last]));
  for (let i = names.length - 1; i > 0; i -= 1) {
    const j = between(0, i + 1);
    [names[i], names[j]] = [names[j], names[i]];
  }

  let identities = [];
  for (let index = 0; index < identityCount; index += 1) {
    const [first, last] = names[index % names.length];
    const suffix = index < names.length ? '' : String(Math.floor(index / names.length) + 1);
    const title = index < MANAGER_COUNT ? MANAGER_TITLES[index % MANAGER_TITLES.length] : pick(TITLES);
    const inactive = index >= MANAGER_COUNT && random() < INACTIVE_RATE;
    identities.push({
      identity_id: id('ID', index + 1),
      display_name: `${first} ${last}${suffix ? ` ${suffix}` : ''}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${suffix}@example.test`,
      department: DEPARTMENTS[index % DEPARTMENTS.length],
      title,
      manager_name: '',
      lifecycle_state: inactive ? 'INACTIVE' : 'ACTIVE',
      joined_on: day(asOf, -between(120, 2400)),
      left_on: inactive ? day(asOf, -between(10, 150)) : null,
    });
  }
  const managers = identities.slice(0, MANAGER_COUNT).map((row) => row.display_name);
  identities = identities.map((row, index) => ({ ...row, manager_name: index < MANAGER_COUNT ? managers[(index + 1) % MANAGER_COUNT] : managers[index % MANAGER_COUNT] }));

  const applications = APPLICATIONS.map(([application_id, application_name, criticality], index) => ({ application_id, application_name, owner_name: managers[index % managers.length], criticality }));
  const criticality = Object.fromEntries(applications.map((row) => [row.application_id, row.criticality]));
  const appOwner = Object.fromEntries(applications.map((row) => [row.application_id, row.owner_name]));
  const accounts = identities.map((row, index) => ({ account_id: id('ACCT', index + 1), identity_id: row.identity_id, account_name: `acct-${row.identity_id.toLowerCase()}`, account_status: row.lifecycle_state === 'INACTIVE' ? 'DISABLED' : 'ACTIVE' }));
  const groups = DEPARTMENTS.map((name, index) => ({ group_id: id('GRP', index + 1), group_name: `${name} access group`, description: `Group for ${name.toLowerCase()} access patterns.` }));
  const groupByDepartment = Object.fromEntries(DEPARTMENTS.map((name, index) => [name, groups[index].group_id]));

  // Catalog hygiene gaps are planted on specific entitlements; everything else is detected below.
  const entitlements = [];
  APPLICATIONS.forEach(([application_id, application_name], appIndex) => {
    for (const code of ['READ', 'WRITE', 'ADMIN']) {
      const number = entitlements.length + 1;
      const level = { READ: 'View', WRITE: 'Manage', ADMIN: 'Administer' }[code];
      entitlements.push({
        entitlement_id: id('ENT', number),
        application_id,
        entitlement_name: `${application_name}: ${level} access`,
        permission_code: code,
        access_level: level,
        description: BLANK_DESCRIPTION_ENTITLEMENTS.includes(number) ? '' : `${level} access to ${application_name.toLowerCase()} data and workflows.`,
        risk_level: code === 'ADMIN' ? 'CRITICAL' : code === 'WRITE' ? 'HIGH' : 'MEDIUM',
        owner_name: OWNERLESS_ENTITLEMENTS.includes(number) ? '' : managers[appIndex % managers.length],
      });
    }
  });
  const byCode = (code) => entitlements.filter((row) => row.permission_code === code);

  const assignments = [];
  const held = new Set();
  const assign = (identity, entitlement) => {
    const key = `${identity.identity_id}|${entitlement.entitlement_id}`;
    if (held.has(key)) return;
    held.add(key);
    const source = random() < 0.45 ? 'GROUP' : 'DIRECT';
    const assignedOn = day(asOf, -between(30, 900));
    const lastUsed = day(asOf, -(identity.lifecycle_state === 'INACTIVE' ? between(60, 200) : between(0, 90)));
    assignments.push({ assignment_id: id('ASN', assignments.length + 1), identity_id: identity.identity_id, entitlement_id: entitlement.entitlement_id, group_id: source === 'GROUP' ? groupByDepartment[identity.department] : null, assigned_on: assignedOn, source, last_used_on: lastUsed < assignedOn ? assignedOn : lastUsed });
  };
  for (const identity of identities) {
    const isManager = MANAGER_TITLES.includes(identity.title);
    for (let n = between(2, 5); n > 0; n -= 1) {
      const roll = random();
      const pool = roll < (isManager ? 0.3 : ADMIN_GRANT_RATE) ? byCode('ADMIN') : roll < 0.55 ? byCode('WRITE') : byCode('READ');
      assign(identity, pick(pool));
    }
  }

  let authMethods = [];
  for (const identity of identities) {
    const methods = [weighted(AUTH_WEIGHTS)];
    if (methods[0] !== 'PASSKEY' && random() < 0.4) methods.push('PASSKEY');
    for (const method of methods) {
      authMethods.push({ authentication_id: id('AUTH', authMethods.length + 1), identity_id: identity.identity_id, method, enrolled_on: day(asOf, -between(30, 700)), last_used_on: day(asOf, -between(0, 30)), phishing_resistant: method === 'PASSKEY' });
    }
  }

  // Featured identity: one deterministic person with overlapping findings, so Identity 360 opens on a rich example.
  const featured = identities.slice(MANAGER_COUNT).find((row) => row.lifecycle_state === 'ACTIVE' && !MANAGER_TITLES.includes(row.title));
  assign(featured, entitlements[OWNERLESS_ENTITLEMENTS[0] - 1]);
  assign(featured, byCode('ADMIN')[0]);
  assign(featured, entitlements[BLANK_DESCRIPTION_ENTITLEMENTS[0] - 1]);
  authMethods = authMethods.filter((row) => row.identity_id !== featured.identity_id);
  authMethods.push({ authentication_id: id('AUTH', 9000), identity_id: featured.identity_id, method: 'PASSWORD', enrolled_on: day(asOf, -410), last_used_on: day(asOf, -1), phishing_resistant: false });

  const identityById = new Map(identities.map((row) => [row.identity_id, row]));
  const entitlementById = new Map(entitlements.map((row) => [row.entitlement_id, row]));
  const candidates = [];
  for (const a of assignments) {
    const person = identityById.get(a.identity_id);
    const ent = entitlementById.get(a.entitlement_id);
    if (ent.owner_name === '') {
      candidates.push({ use_case: 'OWNERLESS_ACCESS', object_type: 'ASSIGNMENT', object_id: a.assignment_id, object_name: ent.entitlement_name, identity_id: person.identity_id, current_value: 'No accountable owner', proposed_value: appOwner[ent.application_id], evidence: `${person.display_name} holds ${ent.entitlement_name}, which has no accountable owner in the entitlement catalog.`, owner_name: appOwner[ent.application_id], severity: 'HIGH' });
    }
    if (ent.permission_code === 'ADMIN' && !MANAGER_TITLES.includes(person.title) && person.lifecycle_state === 'ACTIVE') {
      candidates.push({ use_case: 'EXCESSIVE_ACCESS', object_type: 'ASSIGNMENT', object_id: a.assignment_id, object_name: ent.entitlement_name, identity_id: person.identity_id, current_value: ent.entitlement_name, proposed_value: ent.entitlement_name.replace('Administer', 'Manage'), evidence: `${person.display_name} (${person.title}) holds administrator access that peers with this role do not hold.`, owner_name: person.manager_name, severity: criticality[ent.application_id] === 'HIGH' ? 'CRITICAL' : 'HIGH' });
    }
  }
  for (const person of identities) {
    const mine = assignments.filter((row) => row.identity_id === person.identity_id);
    const plural = mine.length === 1 ? '' : 's';
    if (person.lifecycle_state === 'INACTIVE' && mine.length) {
      candidates.push({ use_case: 'STALE_LEAVER_ACCESS', object_type: 'IDENTITY', object_id: person.identity_id, object_name: person.display_name, identity_id: person.identity_id, current_value: `${mine.length} active assignment${plural}`, proposed_value: 'Revoke all access', evidence: `${person.display_name} left on ${person.left_on} but still holds ${mine.length} application assignment${plural}.`, owner_name: person.manager_name, severity: 'CRITICAL' });
    }
    const methods = authMethods.filter((row) => row.identity_id === person.identity_id);
    if (person.lifecycle_state === 'ACTIVE' && !methods.some((row) => row.phishing_resistant)) {
      const current = [...new Set(methods.map((row) => row.method[0] + row.method.slice(1).toLowerCase()))].sort().join(' + ') || 'None';
      candidates.push({ use_case: 'WEAK_AUTHENTICATION', object_type: 'IDENTITY', object_id: person.identity_id, object_name: person.display_name, identity_id: person.identity_id, current_value: `${current} only`, proposed_value: 'Enroll a passkey', evidence: `${person.display_name} signs in without a phishing-resistant method (${current.toLowerCase()}).`, owner_name: person.manager_name, severity: current.includes('Password') ? 'HIGH' : 'MEDIUM' });
    }
  }
  for (const ent of entitlements) {
    const holders = assignments.filter((row) => row.entitlement_id === ent.entitlement_id);
    if (ent.description === '' && holders.length) {
      const holder = holders.find((row) => row.identity_id === featured.identity_id) ?? holders[0];
      candidates.push({ use_case: 'POOR_DESCRIPTION', object_type: 'ENTITLEMENT', object_id: ent.entitlement_id, object_name: ent.entitlement_name, identity_id: holder.identity_id, current_value: 'Description missing', proposed_value: 'Describe business purpose and approval owner', evidence: `${ent.entitlement_name} is assigned to ${holders.length} identities but has a blank catalog description.`, owner_name: appOwner[ent.application_id], severity: 'MEDIUM' });
    }
  }

  const order = Object.fromEntries(USE_CASES.map(([code], index) => [code, index]));
  candidates.sort((a, b) => order[a.use_case] - order[b.use_case] || (a.object_id < b.object_id ? -1 : a.object_id > b.object_id ? 1 : 0));
  const proposals = candidates.map((row, index) => {
    const [, label, slaDays] = USE_CASES[order[row.use_case]];
    const opened = day(asOf, -between(0, slaDays * 2));
    const due = day(opened, slaDays);
    return { proposal_id: id('PROP', index + 1), ...row, use_case_label: label, confidence: Math.round((0.72 + random() * 0.25) * 100) / 100, opened_on: opened, sla_due_on: due, sla_state: due >= asOf ? 'DUE' : 'OVERDUE', status: 'OPEN' };
  });

  return {
    metadata: { seed, as_of_date: asOf, organization: 'Northstar Services', domain: 'example.test' },
    identities, applications, accounts, entitlements, directory_groups: groups, assignments, authentication_methods: authMethods,
    remediation_proposals: proposals,
  };
}

export function evidenceManifest(model) {
  const proposals = model.remediation_proposals;
  return {
    seed: model.metadata.seed,
    as_of_date: model.metadata.as_of_date,
    counts: Object.fromEntries(Object.keys(TABLES).map((table) => [table, model[table].length])),
    use_cases: USE_CASES.map(([code, label]) => ({ use_case: code, label, findings: proposals.filter((row) => row.use_case === code).length })),
    open_findings: proposals.length,
    critical_findings: proposals.filter((row) => row.severity === 'CRITICAL').length,
    due_findings: proposals.filter((row) => row.sla_state === 'DUE').length,
    overdue_findings: proposals.filter((row) => row.sla_state === 'OVERDUE').length,
    featured_identity: [...model.identities].sort((a, b) => {
      const count = (row) => proposals.filter((p) => p.identity_id === row.identity_id).length;
      return count(b) - count(a) || (a.display_name < b.display_name ? -1 : 1);
    })[0].identity_id,
  };
}

// Empty strings are quoted so Snowflake keeps them as '' (EMPTY_FIELD_AS_NULL turns bare empty fields into NULL).
function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  const text = String(value);
  return text === '' || /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function writeOutputs(model) {
  const checksums = {};
  const write = (relative, content) => {
    const path = join(ROOT, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    checksums[relative] = createHash('sha256').update(content).digest('hex');
  };
  for (const [table, columns] of Object.entries(TABLES)) {
    const lines = [columns.join(','), ...model[table].map((row) => columns.map((column) => csvCell(row[column])).join(','))];
    // gzip without a timestamp, so the same seed always produces byte-identical files.
    write(`data/csv/${table}.csv.gz`, gzipSync(`${lines.join('\n')}\n`, { level: 9 }));
  }
  const { accounts, directory_groups, ...bundle } = model;
  void accounts; void directory_groups;
  write('lib/mock/identity.json', `${JSON.stringify(bundle)}\n`);
  write('data/evidence-manifest.json', `${JSON.stringify(evidenceManifest(model), null, 2)}\n`);
  writeFileSync(join(ROOT, 'data/checksums.json'), `${JSON.stringify(checksums, null, 2)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const model = buildModel();
  writeOutputs(model);
  console.log(JSON.stringify(evidenceManifest(model), null, 2));
}
