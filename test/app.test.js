import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import Database from 'better-sqlite3';

process.env.NODE_ENV = 'test';
const { default: createApp } = await import('../app.js');

const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(32)]);

// Written by bcrypt-nodejs, which this site used to hash passwords before
const OLD_PASSWORD = 'pässwörd€';
const OLD_HASH = '$2a$10$TRN/3Ul4.oItvn79Zb8BBOthTGy2U85Ofv/YXT0xrcJPH.KgKHVmu';

const cleanups = [];
after(() => cleanups.forEach((cleanup) => cleanup()));

let site;
beforeEach(async () => {
  site = await startSite();
});

async function startSite(options = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'hasthe-test-'));
  const imageDir = path.join(dir, 'public/i');
  mkdirSync(imageDir, { recursive: true });
  const config = {
    secretkey: 'key',
    site: 'http://hasthe.test',
    enableuploadform: true,
    cookiesecret: 'test',
    requireLoginToCreateAccounts: false,
    ...options,
  };
  const server = http.createServer(createApp({ config, dbDir: dir, imageDir }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const db = new Database(path.join(dir, 'db.sqlite3'));
  db.prepare('INSERT INTO users(userName, userPassword) VALUES (?, ?)').run('old', OLD_HASH);
  cleanups.push(() => {
    server.close();
    server.closeAllConnections();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { dir, imageDir, url: `http://127.0.0.1:${server.address().port}`, images: () => readdirSync(imageDir) };
}

/** A minimal browser that remembers its cookie. */
function client({ url } = site) {
  let cookie = '';
  return async (target, { form, body, ...init } = {}) => {
    const response = await fetch(url + target, {
      redirect: 'manual',
      method: form || body ? 'POST' : 'GET',
      body: form ? new URLSearchParams(form) : body,
      ...init,
      headers: { cookie, ...init.headers },
    });
    cookie = response.headers.getSetCookie()[0]?.split(';')[0] ?? cookie;
    return response;
  };
}

async function loggedIn(target) {
  const request = client(target);
  const response = await request('/login', { form: { username: 'old', password: OLD_PASSWORD } });
  assert.equal(response.headers.get('location'), '/');
  return request;
}

function upload({ name = 'cat.png', content = PNG, type = 'image/png', key } = {}) {
  const body = new FormData();
  body.append('file', new Blob([content], { type }), name);
  if (key !== undefined) {
    body.append('secretkey', key);
  }
  return { body };
}

test('public pages render', async () => {
  const request = client();
  for (const page of ['/', '/login', '/signup', '/upload', '/vendor/uikit/js/uikit.min.js']) {
    assert.equal((await request(page)).status, 200, page);
  }
  assert.equal((await request('/nope')).status, 404);
});

test('accounts created by the old version can log in', async () => {
  const request = await loggedIn();
  assert.equal((await request('/gallery')).status, 200);
});

test('sessions created by the old version still work', async () => {
  const { sign } = (await import('cookie-signature')).default;
  const db = new Database(path.join(site.dir, 'sessions.db'));
  const session = { cookie: { originalMaxAge: 604800000, expires: new Date(Date.now() + 1e6), httpOnly: true, path: '/' }, passport: { user: 1 } };
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run('oldsid', Date.now() + 1e6, JSON.stringify(session));
  db.close();
  const headers = { cookie: `connect.sid=${encodeURIComponent(`s:${sign('oldsid', 'test')}`)}` };
  assert.equal((await fetch(`${site.url}/gallery`, { headers, redirect: 'manual' })).status, 200);
});

test('a failed login shows an error once', async () => {
  const request = client();
  const response = await request('/login', { form: { username: 'old', password: 'wrong' } });
  assert.equal(response.headers.get('location'), '/login');
  assert.match(await (await request('/login')).text(), /Invalid username or password/);
  assert.doesNotMatch(await (await request('/login')).text(), /Invalid username or password/);
});

test('sign up creates an account that can log in, once per name', async () => {
  const request = client();
  const form = { username: 'new', password: 'secret', password2: 'secret' };
  await request('/signup', { form });
  assert.match(await (await request('/signup')).text(), /Account created successfully/);
  await request('/signup', { form });
  assert.match(await (await request('/signup')).text(), /User account already exists/);
  assert.equal((await request('/login', { form })).headers.get('location'), '/');
});

test('sign up can require a login', async () => {
  const request = client(await startSite({ requireLoginToCreateAccounts: true }));
  const response = await request('/signup', { form: { username: 'a', password: 'b', password2: 'b' } });
  assert.equal(response.headers.get('location'), '/login');
});

test('the gallery needs a login and escapes file names', async () => {
  assert.equal((await client()('/gallery')).headers.get('location'), '/login');
  writeFileSync(path.join(site.imageDir, "a.');alert(1);('"), '');
  const html = await (await (await loggedIn())('/gallery')).text();
  assert.doesNotMatch(html, /onclick/);
  assert.match(html, /src="\/i\/a\.'\)%3Balert\(1\)%3B\('"/);
});

test('form uploads need a login', async () => {
  const result = await (await client()('/upload', upload())).json();
  assert.equal(result.status, false);
  assert.deepEqual(site.images(), []);

  const { status, link } = await (await (await loggedIn())('/upload', upload())).json();
  assert.equal(status, true);
  assert.match(link, /^http:\/\/hasthe\.test\/i\/[a-zA-Z]{8}\.png$/);
  const image = await fetch(site.url + new URL(link).pathname);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.equal(image.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.match(image.headers.get('content-security-policy'), /sandbox/);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
});

test('key uploads store nothing unless the key is right', async () => {
  const request = client();
  for (const key of [undefined, '', 'wrong']) {
    const result = await (await request('/upload/2', upload({ key }))).json();
    assert.equal(result.reason, 'Invalid secret key');
  }
  assert.deepEqual(site.images(), []);
  const link = await (await request('/upload/2', upload({ key: 'key' }))).text();
  assert.deepEqual(site.images(), [path.basename(link)]);
});

test('an unset secret key never matches', async () => {
  for (const secretkey of ['', undefined]) {
    const other = await startSite({ secretkey });
    writeFileSync(path.join(other.imageDir, 'a.png'), PNG);
    const request = client(other);
    assert.equal((await (await request('/upload/2', upload({ key: '' }))).json()).status, false);
    assert.equal((await (await request('/delete/file/a.png', { form: { secretkey: '' } })).json()).status, false);
    assert.equal((await (await request('/delete/file/a.png', { method: 'POST' })).json()).status, false);
    assert.deepEqual(other.images(), ['a.png']);
  }
});

test('the file contents decide the type, not the name', async () => {
  const request = client();
  const page = upload({ name: 'x.html', content: '<script>alert(1)</script>', key: 'key' });
  assert.equal((await (await request('/upload/2', page)).json()).reason, 'Invalid file type');
  const link = await (await request('/upload/2', upload({ name: 'x.html', key: 'key' }))).text();
  assert.match(link, /\.png$/);
});

test('uploads over the size limit are refused', async () => {
  const other = await startSite({ maxuploadmb: 0.00001 });
  const result = await (await client(other)('/upload/2', upload({ key: 'key' }))).json();
  assert.deepEqual(result, { status: false, reason: 'File too large' });
  assert.deepEqual(other.images(), []);
});

test('files can be deleted with a login or the secret key', async () => {
  const request = await loggedIn();
  for (const name of ['a.png', 'b.png']) {
    writeFileSync(path.join(site.imageDir, name), PNG);
  }
  assert.equal((await (await client()('/delete/file/a.png', { method: 'POST' })).json()).reason, 'Not logged in');
  assert.equal((await (await request('/delete/file/a.png', { method: 'POST' })).json()).status, true);
  assert.equal((await (await client()('/delete/file/b.png', { form: { secretkey: 'key' } })).json()).status, true);
  assert.deepEqual(site.images(), []);
});

test('delete cannot leave the image directory', async () => {
  const request = await loggedIn();
  const result = await (await request('/delete/file/..%2F..%2Fdb.sqlite3', { method: 'POST' })).json();
  assert.equal(result.status, false);
  assert.ok(existsSync(path.join(site.dir, 'db.sqlite3')));
});
