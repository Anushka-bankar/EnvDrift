const { app, request, newUser } = require('./helpers');

describe('app basics', () => {
  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { status: 'ok' } });
  });
  it('unknown routes: 401 when logged out, consistent 404 JSON when logged in', async () => {
    expect((await request(app).get('/api/nope')).status).toBe(401);
    const { agent } = await newUser();
    const res = await agent.get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false });
  });
  it('sets security headers (helmet)', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
  it('malformed JSON body returns 400, not 500', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
  });
  it('rejects state-changing requests from foreign origins (CSRF defence)', async () => {
    const res = await request(app).post('/api/auth/logout').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    const ok = await request(app).post('/api/auth/logout').set('Origin', 'http://localhost:5173');
    expect(ok.status).toBe(200);
  });
});
