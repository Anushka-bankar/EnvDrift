const { app, request, newUser } = require('./helpers');
const mongoose = require('mongoose');

const body = (over = {}) => ({ name: 'Anu Test', email: `a${Math.random().toString(36).slice(2)}@example.com`, password: 'Password123', ...over });

describe('authentication', () => {
  it('registers, hashes the password, and sets an HTTP-only cookie', async () => {
    const payload = body();
    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Anu Test', email: payload.email });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const stored = await mongoose.connection.db.collection('users').findOne({ email: payload.email });
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);       // bcrypt
    expect(JSON.stringify(stored)).not.toContain(payload.password);
  });

  it('validates input with helpful messages', async () => {
    const bad = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: 'short' });
    expect(bad.status).toBe(400);
    const paths = bad.body.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('prevents duplicate emails (case-insensitive)', async () => {
    const payload = body();
    await request(app).post('/api/auth/register').send(payload);
    const dup = await request(app).post('/api/auth/register').send({ ...payload, email: payload.email.toUpperCase() });
    expect(dup.status).toBe(409);
  });

  it('logs in with correct credentials and rejects wrong ones identically', async () => {
    const payload = body();
    await request(app).post('/api/auth/register').send(payload);
    const good = await request(app).post('/api/auth/login').send({ email: payload.email, password: payload.password });
    expect(good.status).toBe(200);
    const wrongPw = await request(app).post('/api/auth/login').send({ email: payload.email, password: 'WrongPassword1' });
    const noUser = await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'WrongPassword1' });
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body.message).toBe(noUser.body.message); // no account enumeration
  });

  it('protects routes: /me requires a session, works with one, and logout ends it', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/projects')).status).toBe(401);

    const { agent, email } = await newUser();
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(email);

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('rejects tampered or garbage tokens', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'token=not.a.jwt');
    expect(res.status).toBe(401);
  });

  it('updates profile name and changes password (old one stops working)', async () => {
    const { agent, email } = await newUser();
    const prof = await agent.put('/api/auth/profile').send({ name: 'New Name' });
    expect(prof.body.data.user.name).toBe('New Name');

    const wrong = await agent.put('/api/auth/password').send({ currentPassword: 'nope', newPassword: 'BrandNew12345' });
    expect(wrong.status).toBe(400);
    const ok = await agent.put('/api/auth/password').send({ currentPassword: 'Password123', newPassword: 'BrandNew12345' });
    expect(ok.status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'Password123' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'BrandNew12345' })).status).toBe(200);
  });
});
