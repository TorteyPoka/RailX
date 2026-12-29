import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { confirmWithAuthority, nidHash, nidSchema } from '../src/modules/auth/nid';

const app = createApp();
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
  it('needs a signed-in user', async () => expect((await request(app).post('/api/auth/nid').send({})).status).toBe(401));
});

describe('Google sign-in without a client ID', () => {
  it('tells the browser to hide the button', async () =>
    expect((await request(app).get('/api/auth/config')).body).toEqual({ googleClientId: null }));
  it('refuses credentials', async () =>
    expect((await request(app).post('/api/auth/google').send({ credential: 'x' })).status).toBe(503));
});
