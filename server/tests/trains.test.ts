import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { Train, User } from '../src/models';

const app = createApp();
const userId = '64b000000000000000000001';
const trainId = '64b000000000000000000002';
const train = {
  _id: trainId, name: 'Suborno Express', number: '701', stations: [{ name: 'Feni', lat: 23.0159, lng: 91.3976 }],
  location: { lat: 23.02, lng: 91.4, speed: 10, receivedAt: new Date() },
};

const get = (path: string, role: string) => {
  vi.spyOn(User, 'findById').mockReturnValue({ lean: async () => ({ _id: userId, name: 'U', role }) } as any);
  vi.spyOn(Train, 'find').mockReturnValue({ select: () => ({ sort: () => ({ lean: async () => [train] }) }) } as any);
  vi.spyOn(Train, 'findById').mockReturnValue({ lean: async () => train } as any);
  return request(app).get(path).set('Authorization', `Bearer ${jwt.sign({ sub: userId }, config.jwtSecret)}`);
};

afterEach(() => vi.restoreAllMocks());

describe('train tracking access', () => {
  it.each(['passenger', 'admin'])('lists trains to a %s', async (role) => {
    const res = await get('/api/trains', role);
    expect(res.status).toBe(200);
    expect(res.body.trains[0].name).toBe('Suborno Express');
  });
  it('lists only their assigned trains to a Train Master', async () => {
    await get('/api/trains', 'driver');
    expect(Train.find).toHaveBeenCalledWith({ assignedDriver: userId });
  });
  it('shows a train location to any passenger', async () => {
    const res = await get(`/api/trains/${trainId}`, 'passenger');
    expect(res.status).toBe(200);
    expect(res.body.location.lat).toBe(23.02);
  });
  it('needs a signed-in user', async () => expect((await request(app).get(`/api/trains/${trainId}`)).status).toBe(401));
});
