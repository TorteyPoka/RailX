import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { Ticket, Train, User } from '../src/models';

const app = createApp();
const userId = '64b000000000000000000001';
const trainId = '64b000000000000000000002';
const train = {
  _id: trainId, name: 'Suborno Express', number: '701', stations: [{ name: 'Feni', lat: 23.0159, lng: 91.3976 }],
  location: { lat: 23.02, lng: 91.4, speed: 10, receivedAt: new Date() },
};

const get = (path: string, role: string) => {
  vi.spyOn(User, 'findById').mockReturnValue({ lean: async () => ({ _id: userId, name: 'U', role, verificationStatus: 'VERIFIED' }) } as any);
  vi.spyOn(Train, 'find').mockReturnValue({ select: () => ({ lean: async () => [train] }) } as any);
  vi.spyOn(Train, 'findById').mockReturnValue({ lean: async () => train } as any);
  return request(app).get(path).set('Authorization', `Bearer ${jwt.sign({ sub: userId }, config.jwtSecret)}`);
};

afterEach(() => vi.restoreAllMocks());

describe('train location access', () => {
  it.each(['passenger', 'admin'])('lists trains to a %s without any position', async (role) => {
    const res = await get('/api/trains', role);
    expect(res.status).toBe(200);
    expect(res.body.trains[0].name).toBe('Suborno Express');
    expect(res.body.trains[0]).not.toHaveProperty('location');
  });
  it('shows drivers the position of their assigned trains', async () => {
    const res = await get('/api/trains', 'driver');
    expect(Train.find).toHaveBeenCalledWith({ assignedDriver: userId });
    expect(res.body.trains[0].location.state).toBe('LIVE');
  });
  it('refuses a location to a passenger without a valid ticket', async () => {
    vi.spyOn(Ticket, 'exists').mockResolvedValue(null);
    expect((await get(`/api/trains/${trainId}/location`, 'passenger')).status).toBe(403);
  });
  it('gives a location to a ticket holder', async () => {
    vi.spyOn(Ticket, 'exists').mockResolvedValue({ _id: trainId } as any);
    const res = await get(`/api/trains/${trainId}/location`, 'passenger');
    expect(res.status).toBe(200);
    expect(res.body.train.location.lat).toBe(23.02);
  });
});
