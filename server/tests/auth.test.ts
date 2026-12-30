import { createHmac, generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app';
import { User } from '../src/models';
import { confirmWithAuthority, matchesBirthYear, nidFields, nidHash } from '../src/modules/auth/nid';
import { isFromTextbee, normalisePhone } from '../src/modules/auth/phone';
import { hasFirstStep, needsSecondStep } from '../src/modules/auth/session';
import { suggestUsername, usernameSchema } from '../src/modules/auth/username';

const nidSchema = z.object(nidFields).superRefine(matchesBirthYear);
const valid = (nid: string, dateOfBirth = '1998-04-12') => nidSchema.safeParse({ nid, dateOfBirth }).success;

describe('NID', () => {
  it('accepts 10, 13 and 17 digits, with spaces or dashes', () => {
    for (const nid of ['1234567891', '123 456 7891', '1234567890123', '1998-1234567890123']) expect(valid(nid)).toBe(true);
  });
  it('rejects other lengths, letters and a 17-digit number with another birth year', () => {
    for (const nid of ['123456789', '12345678912', '12345abcde', '19971234567890123']) expect(valid(nid)).toBe(false);
  });
  it('rejects impossible and future dates of birth', () => {
    for (const date of ['1998-02-30', '2999-01-01', '1899-12-31', '']) expect(valid('1234567891', date)).toBe(false);
  });
  it('treats the 13 and 17-digit forms as the same NID', () => {
    expect(nidHash('19981234567890123')).toBe(nidHash('1234567890123'));
    expect(nidHash('1234567890124')).not.toBe(nidHash('1234567890123'));
  });
  it('mock refuses numbers ending in 0000', async () => {
    expect(await confirmWithAuthority({ nid: '1234567891', dateOfBirth: '1998-04-12' })).toBe(true);
    expect(await confirmWithAuthority({ nid: '1234560000', dateOfBirth: '1998-04-12' })).toBe(false);
  });
});

describe('usernames and phone numbers', () => {
  it('writes every form of a Bangladesh mobile number the same way', () => {
    for (const phone of ['01712345678', '+8801712345678', '8801712345678', '01712-345 678']) expect(normalisePhone(phone)).toBe('+8801712345678');
  });
  it('rejects other numbers', () => {
    for (const phone of ['0171234567', '01212345678', '+14155552671', 'karim1234']) expect(normalisePhone(phone)).toBeNull();
  });
  it('suggests valid usernames, also for names without Latin letters', () => {
    for (const name of ['Karim Uddin', 'করিম', 'A', 'Abdullah Al Mamun Chowdhury']) expect(usernameSchema.safeParse(suggestUsername(name)).success).toBe(true);
  });
  it('refuses usernames that look like an email or a phone number', () => {
    for (const name of ['a@b.com', '01712345678', 'ab', 'has space']) expect(usernameSchema.safeParse(name).success).toBe(false);
  });
});

describe('2-step sign-in', () => {
  const claims = (session_id: string, method = 'password') => ({ sub: 'a', session_id, amr: [{ method }] });
  it('is needed until this very session has passed it', () => {
    expect(needsSecondStep({}, claims('s1'))).toBe(false);
    expect(needsSecondStep({ twoStep: { method: 'email', sessions: ['s1'] } }, claims('s1'))).toBe(false);
    expect(needsSecondStep({ twoStep: { method: 'email', sessions: ['s1'] } }, claims('s2'))).toBe(true);
    expect(needsSecondStep({ twoStep: { method: 'totp' } }, claims('s1'))).toBe(true);
  });
  it('does not take an email link or text message as the first step', () => {
    expect(hasFirstStep(claims('s1'))).toBe(true);
    expect(hasFirstStep(claims('s1', 'oauth'))).toBe(true);
    expect(hasFirstStep(claims('s1', 'otp'))).toBe(false);
  });
});

describe('Supabase tokens', () => {
  const app = createApp();
  const pair = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const ours = pair();
  const token = (over: jwt.SignOptions = {}, key = ours.privateKey) =>
    jwt.sign({ sub: 'auth-id', session_id: 's1', email: 'a@b.com' }, key.export({ type: 'pkcs8', format: 'pem' }), {
      algorithm: 'ES256', keyid: 'k1', audience: 'authenticated', issuer: '/auth/v1', expiresIn: '1h', ...over,
    });
  const me = (value: string) => request(app).get('/api/auth/me').set('Authorization', `Bearer ${value}`);

  beforeEach(() => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ keys: [{ ...ours.publicKey.export({ format: 'jwk' }), kid: 'k1' }] })));
    vi.spyOn(User, 'findOne').mockReturnValue({ lean: async () => null } as any);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('asks a new person for their details', async () => expect((await me(token())).body).toEqual({ step: 'profile' }));
  it('refuses forged, expired and foreign tokens', async () => {
    const bad = [token({}, pair().privateKey), token({ expiresIn: -60 }), token({ audience: 'anon' }), token({ issuer: 'https://other' }), token({ keyid: 'k2' }), 'junk',
      jwt.sign({ sub: 'auth-id' }, ours.publicKey.export({ type: 'spki', format: 'pem' }) as string, { algorithm: 'HS256', keyid: 'k1', audience: 'authenticated', issuer: '/auth/v1' } as jwt.SignOptions)];
    for (const value of bad) expect((await me(value)).status).toBe(401);
  });
  it('keeps an unfinished account out of the app', async () => {
    const res = await request(app).get('/api/trains').set('Authorization', `Bearer ${token()}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });
});

describe('texts from textbee', () => {
  const secret = 'a-secret-of-twenty-chars';
  const body = Buffer.from('{"message":"RailX verify 123456"}');
  const now = 1_800_000_000_000;
  const sign = (t: number, key = secret, content = body) => `t=${t},v1=${createHmac('sha256', key).update(`${t}.${content}`).digest('hex')}`;

  it('accepts a fresh, correctly signed text', () => expect(isFromTextbee(sign(now / 1000), body, secret, now)).toBe(true));
  it('refuses forged, changed, old and unsigned texts', () => {
    expect(isFromTextbee(sign(now / 1000, 'another-secret-20-chars'), body, secret, now)).toBe(false);
    expect(isFromTextbee(sign(now / 1000), Buffer.from('{"message":"other"}'), secret, now)).toBe(false);
    expect(isFromTextbee(sign(now / 1000 - 301), body, secret, now)).toBe(false);
    for (const header of [undefined, '', 't=,v1=', `t=${now / 1000}`, 't=abc,v1=zz']) expect(isFromTextbee(header, body, secret, now)).toBe(false);
  });
});
