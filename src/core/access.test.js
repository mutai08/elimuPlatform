import { describe, expect, it } from 'vitest';
import { canEditResult, canSeeAnalytics, canViewSchool, emailKey, isValidEmail, isWebmail, roleOf, schoolScope } from './access.js';

const head = { role: 'head', status: 'active', schools: { '09203406': true, '09203401': false } };

describe('emailKey', () => {
  it('matches the database rules (lower-case, dots to commas)', () => {
    expect(emailKey('  Principal.Gatwe@Schools.Go.KE ')).toBe('principal,gatwe@schools,go,ke');
  });
});

describe('email checks', () => {
  it('validates and spots webmail', () => {
    expect(isValidEmail('head@gatwe.sc.ke')).toBe(true);
    expect(isValidEmail('head@')).toBe(false);
    expect(isValidEmail('a/b@x.ke')).toBe(false);
    expect(isWebmail('someone@Gmail.com')).toBe(true);
    expect(isWebmail('head@gatwe.sc.ke')).toBe(false);
  });
});

describe('school heads', () => {
  it('only see their assigned schools', () => {
    expect(schoolScope(head)).toEqual(['09203406']);
    expect(canViewSchool(head, '09203406')).toBe(true);
    expect(canViewSchool(head, '09203401')).toBe(false);
    expect(canSeeAnalytics(head)).toBe(false);
  });
  it('can edit their own unapproved results only', () => {
    expect(canEditResult(head, '09203406', { status: 'draft' })).toBe(true);
    expect(canEditResult(head, '09203406', { status: 'approved' })).toBe(false);
    expect(canEditResult(head, '09203401', {})).toBe(false);
  });
});

describe('roles', () => {
  it('disabled members have no role', () => {
    expect(roleOf({ role: 'admin', status: 'disabled' })).toBeNull();
    expect(canEditResult({ role: 'admin', status: 'disabled' }, 'x', {})).toBe(false);
  });
  it('officers edit any school until approved; admins always', () => {
    expect(canEditResult({ role: 'officer' }, 'x', { status: 'submitted' })).toBe(true);
    expect(canEditResult({ role: 'officer' }, 'x', { status: 'approved' })).toBe(false);
    expect(canEditResult({ role: 'admin' }, 'x', { status: 'approved' })).toBe(true);
    expect(canEditResult({ role: 'viewer' }, 'x', {})).toBe(false);
    expect(schoolScope({ role: 'viewer' })).toBeNull();
  });
});
