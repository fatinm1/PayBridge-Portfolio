export class ValidationError extends Error {}
const fail = message => { throw new ValidationError(message); };
const required = (value, label) => String(value ?? '').trim() || fail(`${label} is required.`);
export const uid = prefix => `${prefix}-${globalThis.crypto.randomUUID()}`;
export function cents(value) {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) fail('Enter a positive amount with up to two decimal places.');
  const [whole, fraction = ''] = text.split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(result) || result > 100000000000) fail('Amount is too large.');
  return result;
}
export function date(value, label = 'Date') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') || new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value) fail(`${label} must be a valid date.`);
  return value;
}
export const receipts = item => item.payments.reduce((sum, p) => sum + p.cents, 0);
export const balance = item => item.cents - receipts(item);
export const paymentStatus = item => receipts(item) === 0 ? 'Not recorded' : balance(item) === 0 ? 'Paid' : 'Partially paid';
export const fingerprint = item => JSON.stringify([item.version, item.cents, item.retainageCents, item.draft, item.packageSourceIds ?? item.sourceIds]);
export const currentApproval = item => item.approval?.fingerprint === fingerprint(item);
export function apply(state, action, payload, actor, clock = new Date().toISOString()) {
  const next = structuredClone(state);
  let detail = '', entityId = payload.id;
  const item = next.items.find(i => i.id === payload.id);
  const ownerOnly = () => { if (actor !== 'Customer approver') fail('Switch to Customer approver to record this decision. Demo roles are simulated.'); };
  const invalidate = i => { i.version++; i.approval = null; i.workflow = 'Preparing'; };
  const sourceExists = id => next.sources.some(s => s.id === id);
  switch (action) {
    case 'project.add': {
      const code = required(payload.code, 'Job code');
      if (next.projects.some(p => p.code.toLowerCase() === code.toLowerCase())) fail('That job code already exists.');
      const project = { id: uid('project'), name: required(payload.name, 'Project name'), code, gc: required(payload.gc, 'General contractor'), cutoff: payload.cutoff ? date(payload.cutoff, 'Next cutoff') : '', status: 'Active' };
      next.projects.push(project); entityId = project.id; detail = `Added project ${project.name}.`; break;
    }
    case 'item.add': {
      const project = next.projects.find(p => p.id === payload.projectId);
      if (!project) fail('Choose a project.');
      const ref = required(payload.ref, 'Application reference'), period = date(payload.period, 'Period ending');
      if (next.items.some(i => i.projectId === project.id && i.ref.toLowerCase() === ref.toLowerCase() && i.period === period)) fail('This project, reference and period already exist. Review the existing item.');
      const amount = cents(payload.amount), retainage = cents(payload.retainage || '0');
      if (amount <= 0 || retainage > amount) fail('Billed amount must be positive and retainage cannot exceed it.');
      const id = uid('item');
      next.items.push({ id, projectId: project.id, ref, period, cents: amount, retainageCents: retainage, version: 1, workflow: 'Preparing', draft: { recipient: '', subject: `${ref} · billing package review`, body: '' }, sourceIds: [], packageSourceIds: [], approval: null, submissions: [], payments: [] });
      entityId = id; detail = `Added ${ref}. Opening billed amount is customer-entered, not a payment due date.`; break;
    }
    case 'issue.add': {
      if (!item) fail('Billing item not found.');
      const id = uid('issue');
      next.issues.push({ id, itemId: item.id, title: required(payload.title, 'Issue title'), category: required(payload.category, 'Issue category'), owner: required(payload.owner, 'Owner'), due: date(payload.due, 'Next action date'), nextAction: required(payload.nextAction, 'Next action'), sourceId: required(payload.sourceId, 'Supporting source'), status: 'Needs action', resolution: '' });
      if (!item.sourceIds.includes(payload.sourceId)) fail('Choose a source linked to this billing item.');
      entityId = id; detail = `Opened issue: ${payload.title}.`; break;
    }
    case 'issue.update': {
      const issue = next.issues.find(i => i.id === payload.id);
      if (!issue) fail('Issue not found.');
      if (!['Needs action', 'Waiting', 'Resolved'].includes(payload.status)) fail('Invalid issue status.');
      issue.owner = required(payload.owner, 'Owner'); issue.due = date(payload.due, 'Next action / check-in date');
      issue.nextAction = required(payload.nextAction, 'Next action');
      if (payload.status === 'Resolved') {
        issue.resolution = required(payload.resolution, 'Resolution reason');
        const linkedItem = next.items.find(i => i.id === issue.itemId);
        if (!linkedItem?.sourceIds.includes(payload.sourceId) || !sourceExists(payload.sourceId)) fail('Choose a linked source supporting resolution.');
        issue.resolutionSourceId = payload.sourceId;
      }
      issue.status = payload.status; detail = `${issue.title}: ${issue.status}. Owner: ${issue.owner}. ${issue.status === 'Resolved' ? issue.resolution : issue.nextAction}`; break;
    }
    case 'source.add': {
      if (!item) fail('Billing item not found.');
      const id = uid('source');
      const source = { id, itemId: item.id, projectId: item.projectId, name: required(payload.name, 'Source title'), kind: payload.dataUrl ? 'File' : 'Note', purpose: payload.purpose === 'Outcome confirmation' ? 'Outcome confirmation' : 'Package evidence', content: required(payload.content, 'Source context'), dataUrl: payload.dataUrl || '', fileName: String(payload.fileName || '').slice(0,220), createdAt: clock };
      if (source.dataUrl && !/^data:(application\/pdf|image\/(png|jpeg));base64,/.test(source.dataUrl)) fail('Use a PDF, PNG or JPEG file.');
      if (source.dataUrl.length > 1500000) fail('Use a file under 1 MB for this browser demo.');
      item.packageSourceIds ??= [...item.sourceIds];
      next.sources.push(source); item.sourceIds.push(id);
      if (source.purpose === 'Package evidence') { item.packageSourceIds.push(id); invalidate(item); }
      detail = source.purpose === 'Package evidence' ? `Linked package source ${source.name}. Package is revision ${item.version}; prior approval invalidated.` : `Linked outcome confirmation ${source.name}; approved package unchanged.`; break;
    }
    case 'package.edit': {
      if (!item) fail('Billing item not found.');
      item.draft = { recipient: required(payload.recipient, 'Intended recipient / portal'), subject: required(payload.subject, 'Subject'), body: required(payload.body, 'Package note') };
      invalidate(item); detail = `Saved package revision ${item.version}. Any prior approval was invalidated. Nothing sent.`; break;
    }
    case 'package.request': {
      if (!item) fail('Billing item not found.');
      if (!item.sourceIds.length || !item.draft.recipient || !item.draft.body) fail('Link a source and save the intended recipient and package note first.');
      item.workflow = 'Needs customer review'; item.approval = null; detail = `Requested customer review of ${item.ref}, revision ${item.version}.`; break;
    }
    case 'package.approve': {
      ownerOnly(); if (!item || item.workflow !== 'Needs customer review') fail('Request review of the current package first.');
      item.approval = { by: actor, at: clock, version: item.version, fingerprint: fingerprint(item) };
      item.workflow = 'Ready to submit'; detail = `Customer approved ${item.ref}, revision ${item.version}. No submission recorded.`; break;
    }
    case 'package.reject': {
      ownerOnly(); if (!item || item.workflow !== 'Needs customer review') fail('No current review request.');
      item.approval = null; item.workflow = 'Changes requested'; detail = `Customer requested changes: ${required(payload.reason, 'Change request')}`; break;
    }
    case 'submission.add': {
      ownerOnly(); if (!item || !currentApproval(item)) fail('The current package revision needs customer approval before recording submission.');
      if (item.submissions.some(s => s.version === item.version)) fail('Submission for this revision is already recorded.');
      const event = { id: uid('submission'), version: item.version, date: date(payload.date, 'Submission date'), channel: required(payload.channel, 'Submission channel'), reference: required(payload.reference, 'Confirmation reference'), sourceId: required(payload.sourceId, 'Confirmation source'), recordedAt: clock };
      if (!item.sourceIds.includes(event.sourceId)) fail('Choose a source linked to this billing item.');
      item.submissions.push(event); item.workflow = 'Submitted'; detail = `Customer recorded ${item.ref} revision ${item.version} submitted via ${event.channel}. Reference: ${event.reference}. Approval and payment remain separate.`; break;
    }
    case 'receipt.add': {
      ownerOnly(); if (!item) fail('Billing item not found.');
      const amount = cents(payload.amount);
      if (amount <= 0 || amount > balance(item)) fail('Receipt must be positive and cannot exceed the remaining billed balance. Record an overpayment outside this demo for reconciliation.');
      if (!item.sourceIds.includes(payload.sourceId)) fail('Choose the linked source supporting this receipt.');
      if (item.payments.some(p => p.reference.toLowerCase() === String(payload.reference).trim().toLowerCase() && p.date === payload.date)) fail('This receipt reference and date are already recorded for this billing item.');
      item.payments.push({ id: uid('receipt'), cents: amount, date: date(payload.date, 'Receipt date'), reference: required(payload.reference, 'Receipt reference'), sourceId: payload.sourceId, recordedAt: clock });
      detail = `Recorded customer-confirmed receipt of ${(amount / 100).toFixed(2)} for ${item.ref}. This is not revenue generated by PayBridge.`; break;
    }
    default: fail('Unknown action.');
  }
  next.events.unshift({ id: uid('event'), at: clock, actor, action, entityId, detail });
  return next;
}

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
      row.push(cell); cell = '';
      if (c !== ',') { if (row.some(v => v.trim())) rows.push(row); row = []; if (c === '\r' && text[i + 1] === '\n') i++; }
    } else cell += c;
  }
  if (quoted) fail('CSV has an unclosed quoted field.');
  row.push(cell); if (row.some(v => v.trim())) rows.push(row);
  if (!rows.length) fail('CSV is empty.');
  return rows;
}
export function previewImport(text, state) {
  const [header, ...rows] = parseCSV(text);
  const expected = ['project_code', 'reference', 'period_ending', 'billed_amount', 'retainage'];
  if (expected.some((v, i) => header[i]?.trim().toLowerCase() !== v) || header.length !== 5) fail(`Use these exact columns: ${expected.join(', ')}.`);
  if (rows.length > 100) fail('Import up to 100 rows at a time.');
  const seen = new Set(state.items.map(i => `${i.projectId}|${i.ref.toLowerCase()}|${i.period}`));
  return rows.map((r, index) => {
    const project = state.projects.find(p => p.code.toLowerCase() === r[0]?.trim().toLowerCase());
    const payload = { projectId: project?.id, ref: r[1]?.trim(), period: r[2]?.trim(), amount: r[3]?.trim(), retainage: r[4]?.trim() || '0' };
    try {
      if (r.length !== 5) fail('Expected five columns.');
      if (!project) fail('Job code not found. Add the project first.');
      required(payload.ref, 'Reference'); date(payload.period);
      const amount = cents(payload.amount), retainage = cents(payload.retainage);
      if (!amount || retainage > amount) fail('Invalid billed amount or retainage.');
      const key = `${project.id}|${payload.ref.toLowerCase()}|${payload.period}`;
      if (seen.has(key)) return { row: index + 2, payload, status: 'Duplicate', reason: 'Project, reference and period already exist.' };
      seen.add(key); return { row: index + 2, payload, status: 'Ready', reason: 'New billing item; confirm before import.' };
    } catch (e) { return { row: index + 2, payload, status: 'Needs correction', reason: e.message }; }
  });
}
export const csvCell = value => `"${String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""')}"`;
export const toCSV = rows => rows.map(row => row.map(csvCell).join(',')).join('\r\n');
