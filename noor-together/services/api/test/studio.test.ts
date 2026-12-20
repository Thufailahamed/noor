import { it, expect } from 'vitest';
import { pair, call, testEnv, newUser } from './helpers';
it('restricts publication to catalog managers and keeps previews separate from ownership', async () => {
  const { a } = await pair();
  const manager = await newUser();
  const token = manager.token;
  await testEnv.DB.prepare("INSERT INTO admin_users(user_id,role_key,created_at) VALUES(?,'content_editor',1)")
    .bind(manager.id)
    .run();
  const path = '/admin/furniture';
  expect((await call('GET', path, { token: a.token })).status).toBe(403);
  const image = (body: Uint8Array) =>
    call('POST', path + '/image', { token, body, headers: { 'content-type': 'image/png' } });
  expect((await image(new Uint8Array(10))).status).toBe(400);
  const bytes = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvDMAAAAABJRU5ErkJggg=='),
    (c) => c.charCodeAt(0),
  );
  const upload = await image(bytes);
  expect(upload.status).toBe(200);
  const draft = await call('POST', path, {
    token,
    body: {
      name: 'Willow',
      collection: 'Trees',
      category: 'Plants',
      premium: true,
      rotatable: true,
      width: 2,
      depth: 2,
      hash: upload.body.hash,
    },
  });
  expect(draft.status).toBe(201);
  const asset = '/home/previews/' + draft.body.id + '/image';
  const get = () => call('GET', asset, { token: a.token });
  expect((await get()).status).toBe(404);
  const set = (status: string) => call('PUT', path + '/' + draft.body.id, { token, body: { status } });
  expect((await set('published')).status).toBe(204);
  expect((await get()).body.uri).toMatch(/^data:image\/png;base64,/);
  await set('retired');
  expect((await get()).status).toBe(404);
  expect((await call('PUT', '/admin/starter/chair', { token, body: { count: 3 } })).status).toBe(204);
  expect((await call('GET', '/inventory', { token: a.token })).body).toHaveLength(13);
});
it('guards the seasonal calendar and rejects stale publication', async () => {
  const { a } = await pair(),
    manager = await newUser();
  await testEnv.DB.prepare("INSERT INTO admin_users(user_id,role_key,created_at) VALUES(?,'content_editor',1)")
    .bind(manager.id)
    .run();
  const body = {
    name: 'Spring Garden',
    version: 0,
    status: 'published',
    starts: '2020-02-01',
    ends: '2099-04-30',
  };
  const edit = (token: string) => call('PUT', '/admin/garden-events', { token, body });
  expect((await edit(a.token)).status).toBe(403);
  expect((await edit(manager.token)).status).toBe(204);
  expect((await edit(manager.token)).status).toBe(409);
  expect((await call('GET', '/world', { token: a.token })).body.events).toContain('Spring Garden');
});
