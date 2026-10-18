import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

const app = createApp();

describe('API (no DB)', () => {
  it('health', async () => expect((await request(app).get('/api/health')).status).toBe(200));
  it('rejects unauthenticated resale list', async () => expect((await request(app).get('/api/resale')).status).toBe(401));
  it('rejects unauthenticated location update', async () =>
    expect((await request(app).post('/api/trains/abc/location').send({ lat: 1, lng: 1 })).status).toBe(401));
  it('rejects unauthenticated location reads', async () =>
    expect((await request(app).get('/api/trains/abc/location')).status).toBe(401));
  it('validates registration body', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });
  it('404s unknown routes with consistent shape', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBeDefined();
  });
});
