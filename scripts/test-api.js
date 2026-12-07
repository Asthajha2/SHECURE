import assert from 'node:assert/strict';

const base = process.env.TEST_API_URL || 'http://localhost:4000/api';
const email = `she-secure-test-${Date.now()}@example.test`;
const request = async (route, { token, ...options } = {}) => {
  const response = await fetch(`${base}${route}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) },
  });
  const data = response.status === 204 ? {} : await response.json();
  return { status: response.status, data };
};
const post = (route, value, token) => request(route, { method: 'POST', body: JSON.stringify(value), token });
const put = (route, value, token) => request(route, { method: 'PUT', body: JSON.stringify(value), token });

const health = await request('/health');
assert.equal(health.status, 200, 'API health must return HTTP 200');
assert.equal(health.data.database, 'mysql', 'API must report MySQL as its database');

const signup = await post('/auth/signup', { name: 'API Test User', email, phone: '9999999999', password: 'testpass123', bloodGroup: 'O+', emergencyContact: '9999999998' });
assert.equal(signup.status, 201, `Signup failed: ${JSON.stringify(signup.data)}`);
const token = signup.data.token;
assert.ok(token, 'Signup must return a session token');

const me = await request('/auth/me', { token });
assert.equal(me.status, 200);
assert.equal(me.data.user.email, email);

const profile = await put('/profile', { name: 'Updated API User', phone: '8888888888' }, token);
assert.equal(profile.status, 200);
assert.equal(profile.data.user.name, 'Updated API User');

const saved = await put('/data/guardians', { value: [{ id: 'guardian-test', name: 'Test Guardian', phone: '8888888887' }] }, token);
assert.equal(saved.status, 200);
const loaded = await request('/data/guardians', { token });
assert.deepEqual(loaded.data.value, saved.data.value, 'Saved user data must round-trip');

const sos = await post('/sos', { lat: 28.6139, lng: 77.209, accuracy: 10, source: 'api-test', guardians: [] }, token);
assert.equal(sos.status, 201, `SOS creation failed: ${JSON.stringify(sos.data)}`);
const sosList = await request('/sos', { token });
assert.ok(sosList.data.events.some(event => event.id === sos.data.event.id), 'SOS event must be persisted');
const resolved = await request(`/sos/${sos.data.event.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }), token });
assert.equal(resolved.status, 200);
assert.equal(resolved.data.event.status, 'resolved');

const notifications = await request('/notifications', { token });
assert.equal(notifications.status, 200);
const logout = await post('/auth/logout', {}, token);
assert.equal(logout.status, 200);
const afterLogout = await request('/auth/me', { token });
assert.equal(afterLogout.status, 401, 'Logged-out token must no longer authenticate');

console.log('PASS: health, signup, auth/me, profile update, per-user data round-trip, SOS create/list/resolve, notifications, logout, and session rejection.');
