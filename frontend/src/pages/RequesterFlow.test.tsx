import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { errorResponse, jsonResponse, renderApp, signedInAs, USERS } from '../test/utils';
import type { ContractDetail, ContractDocument, Tracker } from '../type';

const OWNER = { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name };
const SUPPLIERS = [
  { id: 's1', name: 'Acme Cloud', category: 'IT' },
  { id: 's2', name: 'ShipFast', category: null },
];

const draft = (overrides: Partial<ContractDetail> = {}): ContractDetail => ({
  id: 'c-1001',
  contract_number: 'NS-1001',
  contract_kind: 'STANDALONE',
  status: 'DRAFT',
  round: 0,
  title: 'Cloud hosting MSA',
  contract_type: 'Services',
  supplier: { id: 's1', name: 'Acme Cloud' },
  owner: OWNER,
  parent: null,
  value_usd: '250000.00',
  value_ceiling_usd: null,
  start_date: '2026-12-01',
  end_date: '2027-11-30',
  notice_days: 30,
  auto_renew: false,
  executed_at: null,
  created_at: '2026-11-20T09:00:00Z',
  updated_at: '2026-11-20T09:00:00Z',
  ...overrides,
});

const emptyTracker = (status: Tracker['status'] = 'DRAFT'): Tracker => ({
  id: 'c-1001',
  contract_number: 'NS-1001',
  contract_kind: 'STANDALONE',
  title: 'Cloud hosting MSA',
  status,
  round: 0,
  with: [],
  waiting_days: null,
  approvals: [],
  history: [],
  parent: null,
});

const doc = (overrides: Partial<ContractDocument> = {}): ContractDocument => ({
  id: 'd1',
  contract_id: 'c-1001',
  version: 1,
  file_name: 'acme-msa.pdf',
  access_role: 'ALL',
  is_current: true,
  status: 'CURRENT',
  uploaded_by: OWNER,
  uploaded_at: '2026-11-20T10:00:00Z',
  ...overrides,
});

function detailRoutes(contract: ContractDetail, docs: ContractDocument[] = []) {
  return {
    'GET /api/contracts/c-1001': () => jsonResponse(contract),
    'GET /api/contracts/c-1001/tracker': () => jsonResponse(emptyTracker(contract.status)),
    'GET /api/contracts/c-1001/documents': () => jsonResponse(docs),
    'GET /api/contracts/c-1001/audit': () => jsonResponse([]),
  };
}

const callsTo = (fetch: ReturnType<typeof signedInAs>, method: string, path: string) =>
  fetch.mock.calls.filter(([url, init]) => (init?.method ?? 'GET') === method && new URL(String(url)).pathname === path);

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: 'New Contract Request' });
  await user.type(screen.getByLabelText('Contract Title *'), 'Cloud hosting MSA');
  await user.type(screen.getByLabelText('Contract Value (USD) *'), '250000');
  await user.type(screen.getByLabelText('Start Date *'), '2026-12-01');
  await user.type(screen.getByLabelText('End Date *'), '2027-11-30');
}

describe('Contract form', () => {
  it('opens a new Standalone form with suppliers and shows the ceiling only for Master', async () => {
    const user = userEvent.setup();
    signedInAs('REQUESTER', { 'GET /api/suppliers': () => jsonResponse(SUPPLIERS) });
    renderApp('/contracts/new');

    expect(await screen.findByRole('heading', { name: 'New Contract Request' })).toBeInTheDocument();
    expect(screen.getByLabelText('Contract Kind')).toHaveValue('STANDALONE');
    expect(within(screen.getByLabelText('Supplier *')).getByRole('option', { name: /ShipFast/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Master Value Ceiling (USD)')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Contract Kind'), 'MASTER');
    expect(screen.getByLabelText('Master Value Ceiling (USD)')).toBeInTheDocument();
  });

  it('shows field errors on blur and on Save, and sends nothing while invalid', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', { 'GET /api/suppliers': () => jsonResponse(SUPPLIERS) });
    renderApp('/contracts/new');
    await screen.findByRole('heading', { name: 'New Contract Request' });

    await user.click(screen.getByLabelText('Contract Title *'));
    await user.tab();
    expect(screen.getByText('Title is required')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Start Date *'), '2026-12-01');
    await user.type(screen.getByLabelText('End Date *'), '2026-11-01');
    await user.clear(screen.getByLabelText('Notice Period (Days)'));
    await user.type(screen.getByLabelText('Notice Period (Days)'), '4000');
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(screen.getByText('End date must be on or after start date')).toBeInTheDocument();
    expect(screen.getByText('Notice days must be between 0 and 3650')).toBeInTheDocument();
    expect(screen.getByText('Value must be 0 or greater')).toBeInTheDocument();
    expect(callsTo(fetch, 'POST', '/api/contracts')).toHaveLength(0);
  });

  it('saves a valid draft and lands on its Documents tab with the next step', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', {
      'GET /api/suppliers': () => jsonResponse(SUPPLIERS),
      'POST /api/contracts': () => jsonResponse(draft(), 201),
      ...detailRoutes(draft()),
    });
    renderApp('/contracts/new');
    await screen.findByRole('heading', { name: 'New Contract Request' });

    await user.type(screen.getByLabelText('Contract Title *'), 'Cloud hosting MSA');
    await user.type(screen.getByLabelText('Contract Value (USD) *'), '250000');
    await user.type(screen.getByLabelText('Start Date *'), '2026-12-01');
    await user.type(screen.getByLabelText('End Date *'), '2027-11-30');
    await user.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(await screen.findByText('Next: upload the contract document, then submit.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/contracts/c-1001?tab=documents');
    expect(screen.getByRole('tab', { name: 'Documents (0)' })).toHaveAttribute('aria-selected', 'true');
    expect(JSON.parse(String(callsTo(fetch, 'POST', '/api/contracts')[0][1]?.body))).toMatchObject({
      contract_kind: 'STANDALONE',
      supplier_id: 's1',
      title: 'Cloud hosting MSA',
    });
  });

  it('keeps Save Draft as the primary action and Submit as secondary', async () => {
    signedInAs('REQUESTER', { 'GET /api/suppliers': () => jsonResponse(SUPPLIERS) });
    renderApp('/contracts/new');

    expect(await screen.findByRole('button', { name: 'Save Draft' })).toHaveClass('btn-primary');
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toHaveClass('btn-secondary');
  });

  it('asks for a document before submitting and sends nothing', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', { 'GET /api/suppliers': () => jsonResponse(SUPPLIERS) });
    renderApp('/contracts/new');
    await fillValidForm(user);

    await user.click(screen.getByRole('button', { name: 'Submit for approval' }));

    expect(screen.getByText('Choose the contract document to submit')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(fetch, 'POST', '/api/contracts')).toHaveLength(0);
  });

  it('creates, uploads and submits from one screen after confirming', async () => {
    const user = userEvent.setup();
    let sent = new FormData();
    const fetch = signedInAs('REQUESTER', {
      'GET /api/suppliers': () => jsonResponse(SUPPLIERS),
      'POST /api/contracts': () => jsonResponse(draft(), 201),
      'POST /api/contracts/c-1001/documents': (_url, init) => {
        sent = init.body as FormData;
        return jsonResponse(doc(), 201);
      },
      'POST /api/contracts/c-1001/submit': () => jsonResponse(draft({ status: 'PROCUREMENT_REVIEW', round: 1 })),
      ...detailRoutes(draft({ status: 'PROCUREMENT_REVIEW', round: 1 }), [doc()]),
    });
    renderApp('/contracts/new');
    await fillValidForm(user);
    await user.upload(screen.getByLabelText(/^Document/), new File(['%PDF'], 'acme-msa.pdf', { type: 'application/pdf' }));
    await user.selectOptions(screen.getByLabelText('Visibility / Access'), 'FINANCE');

    await user.click(screen.getByRole('button', { name: 'Submit for approval' }));
    const dialog = screen.getByRole('dialog', { name: 'Submit for approval?' });
    expect(dialog).toHaveTextContent('saved with acme-msa.pdf and sent to Procurement Review');
    await user.click(within(dialog).getByRole('button', { name: 'Submit for approval' }));

    expect(await screen.findByText('NS-1001 submitted for approval')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/contracts\/c-1001$/));
    const writes = fetch.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([url]) => new URL(String(url)).pathname);
    expect(writes).toEqual(['/api/contracts', '/api/contracts/c-1001/documents', '/api/contracts/c-1001/submit']);
    expect(sent.get('access_role')).toBe('FINANCE');
  });

  it('saves a draft with its document without submitting', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', {
      'GET /api/suppliers': () => jsonResponse(SUPPLIERS),
      'POST /api/contracts': () => jsonResponse(draft(), 201),
      'POST /api/contracts/c-1001/documents': () => jsonResponse(doc(), 201),
      ...detailRoutes(draft(), [doc()]),
    });
    renderApp('/contracts/new');
    await fillValidForm(user);
    await user.upload(screen.getByLabelText(/^Document/), new File(['%PDF'], 'acme-msa.pdf', { type: 'application/pdf' }));

    await user.click(screen.getByRole('button', { name: 'Save Draft' }));

    expect(await screen.findByText('Draft saved with its document. Submit it when you’re ready.')).toBeInTheDocument();
    expect(callsTo(fetch, 'POST', '/api/contracts/c-1001/documents')).toHaveLength(1);
    expect(callsTo(fetch, 'POST', '/api/contracts/c-1001/submit')).toHaveLength(0);
  });

  it('lands on the saved draft when the upload fails, instead of creating it twice', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', {
      'GET /api/suppliers': () => jsonResponse(SUPPLIERS),
      'POST /api/contracts': () => jsonResponse(draft(), 201),
      'POST /api/contracts/c-1001/documents': () => errorResponse(413, 'TOO_LARGE', 'File too large'),
      ...detailRoutes(draft()),
    });
    renderApp('/contracts/new');
    await fillValidForm(user);
    await user.upload(screen.getByLabelText(/^Document/), new File(['%PDF'], 'acme-msa.pdf', { type: 'application/pdf' }));

    await user.click(screen.getByRole('button', { name: 'Submit for approval' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Submit for approval' }));

    expect(await screen.findByText(/NS-1001 is saved as a draft, but the document didn't upload \(File too large\)/))
      .toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/contracts/c-1001?tab=documents');
    expect(callsTo(fetch, 'POST', '/api/contracts')).toHaveLength(1);
    expect(callsTo(fetch, 'POST', '/api/contracts/c-1001/submit')).toHaveLength(0);
  });

  it('submits an edited draft with its current document without re-uploading', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', {
      'GET /api/suppliers': () => jsonResponse(SUPPLIERS),
      'PUT /api/contracts/c-1001': () => jsonResponse(draft()),
      'POST /api/contracts/c-1001/submit': () => jsonResponse(draft({ status: 'PROCUREMENT_REVIEW', round: 1 })),
      ...detailRoutes(draft(), [doc()]),
    });
    renderApp('/contracts/c-1001/edit');

    expect(await screen.findByText('acme-msa.pdf')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Replace document/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit for approval' }));
    const dialog = screen.getByRole('dialog', { name: 'Submit NS-1001 for approval?' });
    await user.click(within(dialog).getByRole('button', { name: 'Submit for approval' }));

    expect(await screen.findByText('NS-1001 submitted for approval')).toBeInTheDocument();
    expect(callsTo(fetch, 'PUT', '/api/contracts/c-1001')).toHaveLength(1);
    expect(callsTo(fetch, 'POST', '/api/contracts/c-1001/documents')).toHaveLength(0);
    expect(callsTo(fetch, 'POST', '/api/contracts/c-1001/submit')).toHaveLength(1);
  });

  it('edits a Draft with PUT and returns to the detail page with "Changes saved"', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', {
      'GET /api/suppliers': () => jsonResponse(SUPPLIERS),
      'PUT /api/contracts/c-1001': () => jsonResponse(draft({ title: 'Cloud hosting MSA v2' })),
      ...detailRoutes(draft()),
    });
    renderApp('/contracts/c-1001/edit');

    const title = await screen.findByLabelText('Contract Title *');
    expect(title).toHaveValue('Cloud hosting MSA');
    await user.type(title, ' v2');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByText('Changes saved')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/contracts\/c-1001$/));
    expect(callsTo(fetch, 'PUT', '/api/contracts/c-1001')).toHaveLength(1);
  });

  it('sends a non-owner back to the detail page', async () => {
    signedInAs('REQUESTER', {
      'GET /api/suppliers': () => jsonResponse(SUPPLIERS),
      ...detailRoutes(draft({ owner: { id: 'u2', name: 'Neha Patel' } })),
    });
    renderApp('/contracts/c-1001/edit');

    expect(await screen.findByText('Only the owner can edit a Draft.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/contracts\/c-1001$/);
  });

  it('asks before leaving with unsaved changes', async () => {
    const user = userEvent.setup();
    signedInAs('REQUESTER', { 'GET /api/suppliers': () => jsonResponse(SUPPLIERS), 'GET /api/contracts': () => jsonResponse([]) });
    renderApp('/contracts/new');

    await user.type(await screen.findByLabelText('Contract Title *'), 'Half-typed');
    await user.click(screen.getAllByRole('link', { name: 'Cancel' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Leave without saving?' });
    expect(screen.getByTestId('location')).toHaveTextContent('/contracts/new');

    await user.click(within(dialog).getByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/contracts$/));
  });
});

describe('Owner draft actions', () => {
  it('deletes a never-submitted draft after a red confirm and returns to the list', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('REQUESTER', {
      ...detailRoutes(draft(), [doc()]),
      'DELETE /api/contracts/c-1001': () => new Response(null, { status: 204 }),
      'GET /api/contracts': () => jsonResponse([]),
    });
    renderApp('/contracts/c-1001');

    await user.click(await screen.findByRole('button', { name: 'Delete draft' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete draft NS-1001?' });
    const confirm = within(dialog).getByRole('button', { name: 'Delete draft' });
    expect(confirm).toHaveClass('btn-danger');
    await user.click(confirm);

    expect(await screen.findByText('Draft deleted')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/contracts$/));
    expect(callsTo(fetch, 'DELETE', '/api/contracts/c-1001')).toHaveLength(1);
  });

  it('does not offer Delete once the draft was submitted before', async () => {
    signedInAs('REQUESTER', detailRoutes(draft({ round: 1 }), [doc()]));
    renderApp('/contracts/c-1001');

    expect(await screen.findByRole('button', { name: 'Submit for approval' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete draft' })).not.toBeInTheDocument();
  });

  it('disables Submit until there is a current document', async () => {
    signedInAs('REQUESTER', detailRoutes(draft()));
    renderApp('/contracts/c-1001');

    expect(await screen.findByRole('button', { name: 'Submit for approval' })).toBeDisabled();
    expect(screen.getByText('Upload a contract document first')).toBeInTheDocument();
  });

  it('submits after confirming and shows the contract with Procurement', async () => {
    const user = userEvent.setup();
    let submitted = false;
    const reviewTracker: Tracker = {
      ...emptyTracker('PROCUREMENT_REVIEW'),
      round: 1,
      with: [{ step: 'PROCUREMENT', role: 'PROCUREMENT', user: null }],
      waiting_days: 0,
      approvals: [{ round: 1, step: 'PROCUREMENT', decision: 'PENDING', by: null, at: null, comment: null }],
    };
    const fetch = signedInAs('REQUESTER', {
      ...detailRoutes(draft(), [doc()]),
      'GET /api/contracts/c-1001': () => jsonResponse(submitted ? draft({ status: 'PROCUREMENT_REVIEW', round: 1 }) : draft()),
      'GET /api/contracts/c-1001/tracker': () => jsonResponse(submitted ? reviewTracker : emptyTracker()),
      'POST /api/contracts/c-1001/submit': () => {
        submitted = true;
        return jsonResponse(draft({ status: 'PROCUREMENT_REVIEW', round: 1 }));
      },
    });
    renderApp('/contracts/c-1001');

    await user.click(await screen.findByRole('button', { name: 'Submit for approval' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent("Once submitted you can't edit until it's returned.");
    await user.click(within(dialog).getByRole('button', { name: 'Submit for approval' }));

    expect(await screen.findByText('With Procurement · waiting 0 days.')).toBeInTheDocument();
    expect(callsTo(fetch, 'POST', '/api/contracts/c-1001/submit')).toHaveLength(1);
  });
});

describe('Documents tab', () => {
  it('lists versions with Current and Superseded tags', async () => {
    signedInAs('LEGAL', detailRoutes(draft({ status: 'LEGAL_FINANCE_REVIEW', round: 1 }), [
      doc({ id: 'd2', version: 2, file_name: 'acme-msa-v2.pdf' }),
      doc({ id: 'd1', version: 1, is_current: false, status: 'SUPERSEDED', access_role: 'LEGAL', file_name: 'nda-redlines.docx' }),
    ]));
    renderApp('/contracts/c-1001?tab=documents');

    const rows = await screen.findAllByRole('row', { name: /acme-msa-v2|nda-redlines/ });
    expect(rows[0]).toHaveTextContent('Current');
    expect(rows[1]).toHaveTextContent('Superseded');
    expect(rows[1]).toHaveTextContent('Legal only');
    expect(screen.queryByLabelText(/Document File/)).not.toBeInTheDocument();
  });

  it('tells the owner of an empty Draft to upload first, and rejects other file types', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const fetch = signedInAs('REQUESTER', detailRoutes(draft()));
    renderApp('/contracts/c-1001?tab=documents');

    expect(await screen.findByText('No documents yet. Upload the contract document before submitting.')).toBeInTheDocument();
    await user.upload(screen.getByLabelText(/Document File/), new File(['x'], 'notes.txt', { type: 'text/plain' }));
    expect(screen.getByText('Only PDF, DOC and DOCX files can be uploaded')).toBeInTheDocument();
    expect(callsTo(fetch, 'POST', '/api/contracts/c-1001/documents')).toHaveLength(0);
  });

  it('uploads as multipart, toasts the version and enables Submit without a reload', async () => {
    const user = userEvent.setup();
    let docs: ContractDocument[] = [];
    let sent = new FormData();
    signedInAs('REQUESTER', {
      ...detailRoutes(draft()),
      'GET /api/contracts/c-1001/documents': () => jsonResponse(docs),
      'POST /api/contracts/c-1001/documents': (_url, init) => {
        sent = init.body as FormData;
        docs = [doc()];
        return jsonResponse(doc(), 201);
      },
    });
    renderApp('/contracts/c-1001?tab=documents');

    expect(await screen.findByRole('button', { name: 'Submit for approval' })).toBeDisabled();
    await user.upload(screen.getByLabelText(/Document File/), new File(['%PDF'], 'acme-msa.pdf', { type: 'application/pdf' }));
    await user.selectOptions(screen.getByLabelText('Visibility / Access'), 'LEGAL');
    await user.click(screen.getByRole('button', { name: 'Upload Document' }));

    expect(await screen.findByText('v1 uploaded')).toBeInTheDocument();
    expect(sent.get('access_role')).toBe('LEGAL');
    expect((sent.get('file') as File).name).toBe('acme-msa.pdf');
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeEnabled();
    expect(screen.getByRole('tab', { name: 'Documents (1)' })).toBeInTheDocument();
  });
});
