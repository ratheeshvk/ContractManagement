import { describe, expect, it } from 'vitest';
import {
  canDecide,
  canDelete,
  canEdit,
  canExecute,
  canRevise,
  canSeeAudit,
  canSubmit,
  canUpload,
  needsYou,
} from './permissions';
import { USERS } from './test/utils';
import type { ContractStatus, Holder, Role } from './type';

const ALL_ROLES: Role[] = ['REQUESTER', 'PROCUREMENT', 'LEGAL', 'FINANCE', 'AUDITOR'];
const OWNER = { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name };
const OTHER_OWNER = { id: 'u2', name: 'Neha Patel' };

const contract = (status: ContractStatus, round = 0, owner = OWNER) => ({ status, round, owner, with: [] as Holder[] });

describe('owner draft rules: canEdit, canUpload, canDelete, canSubmit', () => {
  it('allow the owner of a Draft', () => {
    const c = contract('DRAFT');
    expect(canEdit(USERS.REQUESTER, c)).toBe(true);
    expect(canUpload(USERS.REQUESTER, c)).toBe(true);
    expect(canDelete(USERS.REQUESTER, c)).toBe(true);
    expect(canSubmit(USERS.REQUESTER, c, true)).toEqual({ show: true, reason: null });
  });

  it('show Submit disabled with a reason when there is no current document', () => {
    expect(canSubmit(USERS.REQUESTER, contract('DRAFT'), false)).toEqual({
      show: true,
      reason: 'Upload a contract document first',
    });
  });

  it('only offer Delete for a Draft that was never submitted', () => {
    expect(canDelete(USERS.REQUESTER, contract('DRAFT', 1))).toBe(false);
    expect(canEdit(USERS.REQUESTER, contract('DRAFT', 1))).toBe(true);
  });

  it.each(['PROCUREMENT_REVIEW', 'LEGAL_FINANCE_REVIEW', 'APPROVED', 'ACTIVE', 'REJECTED'] as ContractStatus[])(
    'deny the owner once the status is %s',
    (status) => {
      const c = contract(status);
      expect(canEdit(USERS.REQUESTER, c)).toBe(false);
      expect(canUpload(USERS.REQUESTER, c)).toBe(false);
      expect(canDelete(USERS.REQUESTER, c)).toBe(false);
      expect(canSubmit(USERS.REQUESTER, c, true).show).toBe(false);
    },
  );

  it('deny a Requester who is not the owner', () => {
    const c = contract('DRAFT', 0, OTHER_OWNER);
    expect(canEdit(USERS.REQUESTER, c)).toBe(false);
    expect(canSubmit(USERS.REQUESTER, c, true).show).toBe(false);
  });

  it.each(['PROCUREMENT', 'LEGAL', 'FINANCE', 'AUDITOR'] as Role[])('deny %s, even with a matching id', (role) => {
    const user = { ...USERS[role], id: OWNER.id };
    const c = contract('DRAFT');
    expect(canEdit(user, c)).toBe(false);
    expect(canUpload(user, c)).toBe(false);
    expect(canDelete(user, c)).toBe(false);
    expect(canSubmit(user, c, true).show).toBe(false);
  });
});

describe('canDecide', () => {
  const held = (step: Holder['step'], user: string | null = null) => ({
    status: 'LEGAL_FINANCE_REVIEW' as ContractStatus,
    with: [{ step, role: step, user }],
  });

  it.each(['PROCUREMENT', 'LEGAL', 'FINANCE'] as const)('allows %s on its own pending step', (role) => {
    expect(canDecide(USERS[role], held(role))).toBe(true);
  });

  it('allows a step assigned to me by name and denies one assigned to someone else', () => {
    expect(canDecide(USERS.LEGAL, held('LEGAL', USERS.LEGAL.name))).toBe(true);
    expect(canDecide(USERS.LEGAL, held('LEGAL', 'Someone Else'))).toBe(false);
  });

  it('denies a reviewer when only another role holds the contract', () => {
    expect(canDecide(USERS.FINANCE, held('LEGAL'))).toBe(false);
  });

  it.each(['REQUESTER', 'AUDITOR'] as Role[])('never allows %s', (role) => {
    const c = { status: 'LEGAL_FINANCE_REVIEW' as ContractStatus, with: [{ step: 'LEGAL' as const, role, user: null }] };
    expect(canDecide(USERS[role], c)).toBe(false);
  });
});

describe('canExecute', () => {
  it.each(ALL_ROLES)('for %s', (role) => {
    expect(canExecute(USERS[role], { status: 'APPROVED' })).toBe(role === 'PROCUREMENT');
  });

  it('needs status Approved', () => {
    expect(canExecute(USERS.PROCUREMENT, { status: 'LEGAL_FINANCE_REVIEW' })).toBe(false);
  });
});

describe('canRevise', () => {
  it('allows only the owner of a Rejected contract', () => {
    expect(canRevise(USERS.REQUESTER, contract('REJECTED'))).toBe(true);
    expect(canRevise(USERS.REQUESTER, contract('REJECTED', 0, OTHER_OWNER))).toBe(false);
    expect(canRevise(USERS.REQUESTER, contract('DRAFT'))).toBe(false);
    expect(canRevise(USERS.PROCUREMENT, contract('REJECTED'))).toBe(false);
  });
});

describe('canSeeAudit', () => {
  it.each(ALL_ROLES)('for %s on a contract they do not own', (role) => {
    expect(canSeeAudit(USERS[role], { owner: OTHER_OWNER })).toBe(role === 'AUDITOR');
  });

  it('allows the owner', () => {
    expect(canSeeAudit(USERS.REQUESTER, { owner: OWNER })).toBe(true);
  });
});

describe('needsYou', () => {
  it('is true for a held step or, for Procurement, an Approved contract', () => {
    expect(needsYou(USERS.LEGAL, { status: 'LEGAL_FINANCE_REVIEW', with: [{ step: 'LEGAL', role: 'LEGAL', user: null }] })).toBe(true);
    expect(needsYou(USERS.PROCUREMENT, { status: 'APPROVED', with: [] })).toBe(true);
    expect(needsYou(USERS.FINANCE, { status: 'APPROVED', with: [] })).toBe(false);
  });
});
