import http from 'node:http';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readFile, copyFile, access, mkdir, appendFile, writeFile, stat, unlink } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql, { createConnection } from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const EVIDENCE_DIR = path.join(__dirname, 'evidence-storage');
// Load .env without an additional dependency. Real credentials belong in .env, never source control.
try {
  const envText = await readFile(path.join(__dirname, '.env'), 'utf8');
  for (const line of envText.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch {}

const PORT = Number(process.env.PORT || 4000);
const NTFY_TOPIC = String(process.env.NTFY_TOPIC || '').trim();
const NTFY_SERVER = String(process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/$/, '');
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'she_secure',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: 'Z',
  decimalNumbers: true,
});

const schema = [
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PRIMARY KEY,name VARCHAR(160) NOT NULL, email VARCHAR(254) NOT NULL UNIQUE,
    phone VARCHAR(40) NOT NULL, blood_group VARCHAR(16) NOT NULL DEFAULT 'O+',
    emergency_contact VARCHAR(160) NOT NULL DEFAULT '', plan VARCHAR(32) NOT NULL DEFAULT 'free',
    join_date VARCHAR(40), salt VARCHAR(64) NOT NULL, password_hash CHAR(128) NOT NULL,
    created_at VARCHAR(40) NOT NULL, created_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token VARCHAR(80) PRIMARY KEY,
    user_id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    expires BIGINT NOT NULL,
    created_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_sessions_user (user_id), INDEX idx_sessions_expiry (expires),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS user_data (
    user_id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, data_key VARCHAR(80) NOT NULL, value_json LONGTEXT NOT NULL,
    updated_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, data_key),
    CONSTRAINT fk_user_data_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sos_events (
    id VARCHAR(64) PRIMARY KEY, user_id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, status VARCHAR(24) NOT NULL,
    created_at VARCHAR(40) NOT NULL, payload_json LONGTEXT NOT NULL,
    INDEX idx_sos_user_created (user_id, created_at),
    CONSTRAINT fk_sos_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(64) PRIMARY KEY, user_id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, event_id VARCHAR(64),
    created_at VARCHAR(40) NOT NULL, payload_json LONGTEXT NOT NULL,
    INDEX idx_notifications_user_created (user_id, created_at),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS evidence_files (
    id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PRIMARY KEY,
    user_id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
    sos_id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
    media_type VARCHAR(16) NOT NULL, mime_type VARCHAR(120) NOT NULL, file_name VARCHAR(180) NOT NULL,
    file_path VARCHAR(500) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'recording',
    duration_seconds INT NOT NULL DEFAULT 0, size_bytes BIGINT NOT NULL DEFAULT 0,
    created_at VARCHAR(40) NOT NULL, completed_at VARCHAR(40) NULL,
    INDEX idx_evidence_user_created (user_id, created_at), INDEX idx_evidence_sos (sos_id),
    CONSTRAINT fk_evidence_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    migration_key VARCHAR(120) PRIMARY KEY, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

const parseJson = value => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return null; }
};
const cleanUser = u => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, bloodGroup: u.bloodGroup, emergencyContact: u.emergencyContact, plan: u.plan || 'free', joinDate: u.joinDate });
const normEmail = e => String(e || '').trim().toLowerCase();
const hash = (pass, salt = randomBytes(16).toString('hex')) => ({ salt, hash: scryptSync(pass, salt, 64).toString('hex') });
function same(pass, u) {
  try { const h = scryptSync(pass, u.salt, 64); const stored = Buffer.from(u.passwordHash, 'hex'); return h.length === stored.length && timingSafeEqual(h, stored); }
  catch { return false; }
}
const id = (prefix = '') => prefix + randomBytes(12).toString('hex');
const mapsLink = (lat, lng) => `https://www.google.com/maps?q=${encodeURIComponent(lat + ',' + lng)}`;
const fmtTime = iso => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

async function migrateLegacyJson() {
  const legacyPath = path.join(DATA_DIR, 'store.json');
  let legacy;
  try { legacy = JSON.parse(await readFile(legacyPath, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return; throw new Error(`Legacy JSON exists but is unreadable; refusing to start or overwrite it: ${error.message}`); }
  const [[migration]] = await pool.query('SELECT migration_key FROM schema_migrations WHERE migration_key = ?', ['legacy-json-store-v1']);
  if (migration) return;

  const backupPath = `${legacyPath}.pre-mysql-${new Date().toISOString().replace(/[:.]/g, '-')}.bak`;
  await copyFile(legacyPath, backupPath);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const u of (Array.isArray(legacy.users) ? legacy.users : [])) {
      await conn.execute(
        `INSERT IGNORE INTO users (id,name,email,phone,blood_group,emergency_contact,plan,join_date,salt,password_hash,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [u.id, u.name || '', normEmail(u.email), u.phone || '', u.bloodGroup || 'O+', u.emergencyContact || '', u.plan || 'free', u.joinDate || null, u.salt || '', u.passwordHash || '', u.createdAt || new Date().toISOString()]
      );
    }
    for (const [token, session] of Object.entries(legacy.sessions || {})) {
      if (session?.userId && Number.isFinite(Number(session.expires))) {
        await conn.execute('INSERT IGNORE INTO sessions (token,user_id,expires) VALUES (?,?,?)', [token, session.userId, Number(session.expires)]);
      }
    }
    for (const [userId, records] of Object.entries(legacy.data || {})) {
      for (const [key, value] of Object.entries(records || {})) {
        await conn.execute('INSERT IGNORE INTO user_data (user_id,data_key,value_json) VALUES (?,?,?)', [userId, key, JSON.stringify(value ?? null)]);
      }
    }
    for (const event of (Array.isArray(legacy.sos) ? legacy.sos : [])) {
      await conn.execute('INSERT IGNORE INTO sos_events (id,user_id,status,created_at,payload_json) VALUES (?,?,?,?,?)', [event.id, event.userId, event.status || 'active', event.createdAt || new Date().toISOString(), JSON.stringify(event)]);
    }
    for (const item of (Array.isArray(legacy.notifications) ? legacy.notifications : [])) {
      await conn.execute('INSERT IGNORE INTO notifications (id,user_id,event_id,created_at,payload_json) VALUES (?,?,?,?,?)', [item.id, item.userId, item.eventId || null, item.createdAt || new Date().toISOString(), JSON.stringify(item)]);
    }
    await conn.execute('INSERT INTO schema_migrations (migration_key) VALUES (?)', ['legacy-json-store-v1']);
    await conn.commit();
    console.log(`Migrated legacy JSON data to MySQL. Original file preserved; backup: ${backupPath}`);
  } catch (error) {
    await conn.rollback();
    console.error(`MySQL migration failed. Original JSON remains untouched; backup: ${backupPath}`);
    throw error;
  } finally { conn.release(); }
}

async function initializeDatabase() {
  // Create the configured database if it does not exist (the MySQL account needs CREATE DATABASE privilege).
  const bootstrap = await createConnection({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', charset: 'utf8mb4' });
  try {
    const dbName = String(process.env.DB_NAME || 'she_secure').replace(/[^A-Za-z0-9_]/g, '');
    if (!dbName) throw new Error('DB_NAME must contain only letters, numbers, and underscores.');
    await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally { await bootstrap.end(); }
  await pool.query('SELECT 1');
  await mkdir(EVIDENCE_DIR, { recursive: true });
  for (const statement of schema) await pool.query(statement);
  await migrateLegacyJson();
  console.log(`MySQL connected: ${process.env.DB_NAME || 'she_secure'}@${process.env.DB_HOST || '127.0.0.1'}`);
}

const json = (res, status, value) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' });
  res.end(JSON.stringify(value));
};
function body(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 1e6) { reject(new Error('Payload too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
async function auth(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const [rows] = await pool.execute(
    `SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? LIMIT 1`,
    [token, Date.now()]
  );
  return rows[0] || null;
}

async function publishNtfy({ title, message, priority = 'urgent', tags = 'warning,rotating_light', click, actions }) {
  if (!NTFY_TOPIC) return { configured: false, sent: false, status: 'not_configured', message: 'ntfy topic is not configured.' };
  const headers = { Title: title, Priority: priority, Tags: tags, 'Content-Type': 'text/plain; charset=utf-8' };
  if (click) headers.Click = click;
  if (actions) headers.Actions = actions;
  try {
    const response = await fetch(`${NTFY_SERVER}/${encodeURIComponent(NTFY_TOPIC)}`, { method: 'POST', headers, body: message, signal: AbortSignal.timeout(10000) });
    if (response.ok) return { configured: true, sent: true, status: 'sent', message: 'Push notification published to ntfy topic.' };
    return { configured: true, sent: false, status: 'failed', message: `ntfy returned HTTP ${response.status}.` };
  } catch (error) {
    console.error('ntfy delivery failed:', error.message);
    return { configured: true, sent: false, status: 'failed', message: 'Could not reach ntfy. Check internet and topic settings.' };
  }
}

async function rawBody(req, maxBytes = 8 * 1024 * 1024) {
  const chunks = []; let total = 0;
  for await (const chunk of req) { total += chunk.length; if (total > maxBytes) throw new Error('Evidence chunk is too large (max 8 MB).'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
function evidenceDto(row) {
  return { id: row.id, forId: row.sos_id, type: row.media_type, mimeType: row.mime_type, name: row.file_name,
    size: `${Math.max(1, Math.round(Number(row.size_bytes || 0) / 1024))}KB`, sizeBytes: Number(row.size_bytes || 0),
    date: new Date(row.created_at).toLocaleDateString('en-IN'), duration: `${Number(row.duration_seconds || 0)}s`,
    status: row.status, url: `/api/evidence/${encodeURIComponent(row.id)}/file`, createdAt: row.created_at };
}

async function handler(req, res) {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  if (p === '/api/health' && req.method === 'GET') {
    try { await pool.query('SELECT 1'); return json(res, 200, { ok: true, service: 'SHE-SECURE API', database: 'mysql', time: new Date().toISOString() }); }
    catch { return json(res, 503, { ok: false, service: 'SHE-SECURE API', database: 'unavailable' }); }
  }
  try {
    if (p === '/api/auth/signup' && req.method === 'POST') {
      const b = await body(req); const name = String(b.name || '').trim(); const email = normEmail(b.email); const phone = String(b.phone || '').trim(); const password = String(b.password || '');
      if (!name || !/^\S+@\S+\.\S+$/.test(email) || !phone || password.length < 6) return json(res, 400, { error: 'Name, valid email, phone and password (6+ characters) are required.' });
      const sec = hash(password); const u = { id: id('usr_'), name, email, phone, bloodGroup: b.bloodGroup || 'O+', emergencyContact: b.emergencyContact || '', plan: 'free', joinDate: new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }), salt: sec.salt, passwordHash: sec.hash, createdAt: new Date().toISOString() };
      const token = id('tok_');
      try {
        await pool.execute('INSERT INTO users (id,name,email,phone,blood_group,emergency_contact,plan,join_date,salt,password_hash,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)', [u.id,u.name,u.email,u.phone,u.bloodGroup,u.emergencyContact,u.plan,u.joinDate,u.salt,u.passwordHash,u.createdAt]);
        await pool.execute('INSERT INTO sessions (token,user_id,expires) VALUES (?,?,?)', [token,u.id,Date.now()+30*864e5]);
      } catch (error) { if (error.code === 'ER_DUP_ENTRY') return json(res, 409, { error: 'An account with this email already exists.' }); throw error; }
      return json(res, 201, { token, user: cleanUser(u) });
    }
    if (p === '/api/auth/login' && req.method === 'POST') {
      const b = await body(req); const email = normEmail(b.email);
      const [rows] = await pool.execute('SELECT * FROM users WHERE email=? LIMIT 1', [email]); const u = rows[0];
      if (!u) return json(res, 401, { error: 'No account found with this email. Please sign up first.' });
      const user = { ...u, bloodGroup: u.blood_group, emergencyContact: u.emergency_contact, joinDate: u.join_date, passwordHash: u.password_hash };
      if (!same(String(b.password || ''), user)) return json(res, 401, { error: 'Incorrect password. Please try again.' });
      const token = id('tok_'); await pool.execute('INSERT INTO sessions (token,user_id,expires) VALUES (?,?,?)', [token,u.id,Date.now()+30*864e5]);
      return json(res, 200, { token, user: cleanUser(user) });
    }

    const user = await auth(req);
    if (!user) return json(res, 401, { error: 'Please sign in again.' });
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (p === '/api/auth/me' && req.method === 'GET') return json(res, 200, { user: cleanUser({ ...user, bloodGroup: user.blood_group, emergencyContact: user.emergency_contact, joinDate: user.join_date }) });
    if (p === '/api/auth/logout' && req.method === 'POST') { await pool.execute('DELETE FROM sessions WHERE token=?', [token]); return json(res, 200, { ok: true }); }
    if (p === '/api/profile' && req.method === 'PUT') {
      const b = await body(req); const fields = { name: user.name, phone: user.phone, bloodGroup: user.blood_group, emergencyContact: user.emergency_contact };
      for (const key of Object.keys(fields)) if (b[key] !== undefined) fields[key] = String(b[key]).slice(0,160);
      await pool.execute('UPDATE users SET name=?,phone=?,blood_group=?,emergency_contact=? WHERE id=?', [fields.name,fields.phone,fields.bloodGroup,fields.emergencyContact,user.id]);
      return json(res, 200, { user: cleanUser({ ...user, ...fields, bloodGroup: fields.bloodGroup, emergencyContact: fields.emergencyContact, joinDate: user.join_date }) });
    }
    const dataMatch = p.match(/^\/api\/data\/([a-z-]+)$/);
    if (dataMatch) {
      const key = dataMatch[1];
      if (req.method === 'GET') { const [rows] = await pool.execute('SELECT value_json FROM user_data WHERE user_id=? AND data_key=?', [user.id,key]); return json(res,200,{ value: rows.length ? parseJson(rows[0].value_json) : null }); }
      if (req.method === 'PUT') { const b = await body(req); const serialized = JSON.stringify(b.value ?? null); await pool.execute('INSERT INTO user_data (user_id,data_key,value_json) VALUES (?,?,?) ON DUPLICATE KEY UPDATE value_json=VALUES(value_json)', [user.id,key,serialized]); return json(res,200,{ value: b.value ?? null }); }
    }
    if (p === '/api/sos' && req.method === 'GET') { const [rows] = await pool.execute('SELECT payload_json FROM sos_events WHERE user_id=? ORDER BY created_at DESC LIMIT 100', [user.id]); return json(res,200,{ events: rows.map(r => parseJson(r.payload_json)) }); }
    if (p === '/api/sos' && req.method === 'POST') {
      const b = await body(req);
      if (typeof b.lat !== 'number' || typeof b.lng !== 'number' || !Number.isFinite(b.lat) || !Number.isFinite(b.lng)) return json(res,400,{ error:'A valid GPS location is required to create an SOS event.' });
      const requestedId = typeof b.id === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(b.id) ? b.id : null;
      const event = { id:requestedId || id('sos_'), userId:user.id, status:'active', lat:b.lat, lng:b.lng, accuracy:b.accuracy ?? null, source:b.source || 'phone-geolocation', message:'Emergency SOS activated', createdAt:new Date().toISOString(), guardians:Array.isArray(b.guardians)?b.guardians.slice(0,10):[] };
      const mapsUrl = mapsLink(event.lat,event.lng); const guardianNames = event.guardians.map(g=>g.name).filter(Boolean).join(', '); const accuracyTxt = typeof event.accuracy === 'number' ? ` (accuracy ~${Math.round(event.accuracy)} m)` : '';
      const message = `🆘 HELP! ${user.name} needs immediate help!\nमुझे मदद चाहिए — please call / reach me now.\n\n📍 Live location: ${mapsUrl}\nCoordinates: ${event.lat}, ${event.lng}${accuracyTxt}\n${guardianNames ? 'Guardians: '+guardianNames+'\n' : ''}🕒 ${fmtTime(event.createdAt)}\n\nLive location updates will keep coming on this topic until the SOS is ended.`;
      const delivery = await publishNtfy({ title:'SHE-SECURE EMERGENCY - HELP NEEDED', message, priority:'urgent', tags:'sos,rotating_light', click:mapsUrl, actions:`view, Open live location, ${mapsUrl}` });
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.execute('INSERT INTO sos_events (id,user_id,status,created_at,payload_json) VALUES (?,?,?,?,?)', [event.id,user.id,event.status,event.createdAt,JSON.stringify(event)]);
        for (const g of event.guardians) { const item = { id:id('ntf_'), userId:user.id, eventId:event.id, guardianId:g.id||null, recipient:g.phone||'', channel:'ntfy-push', status:delivery.status, createdAt:new Date().toISOString() }; await conn.execute('INSERT INTO notifications (id,user_id,event_id,created_at,payload_json) VALUES (?,?,?,?,?)', [item.id,item.userId,item.eventId,item.createdAt,JSON.stringify(item)]); }
        await conn.commit();
      } catch (error) { await conn.rollback(); throw error; } finally { conn.release(); }
      return json(res,201,{ event, notificationStatus:delivery.status, delivery });
    }
    const locMatch = p.match(/^\/api\/sos\/([^/]+)\/location$/);
    if (locMatch && req.method === 'POST') {
      const [rows] = await pool.execute('SELECT payload_json FROM sos_events WHERE id=? AND user_id=? LIMIT 1', [locMatch[1],user.id]);
      const ev = rows[0] && parseJson(rows[0].payload_json);
      if (!ev) return json(res,404,{error:'SOS event not found'});
      if (ev.status !== 'active') return json(res,409,{error:'SOS is no longer active.'});
      const b = await body(req); if (typeof b.lat !== 'number' || typeof b.lng !== 'number' || !Number.isFinite(b.lat) || !Number.isFinite(b.lng)) return json(res,400,{error:'A valid GPS location is required.'});
      ev.lat=b.lat; ev.lng=b.lng; ev.accuracy=b.accuracy??null; ev.lastLocationAt=new Date().toISOString();
      if (ev.lastNtfyAt && Date.now()-ev.lastNtfyAt<8000) { await pool.execute('UPDATE sos_events SET payload_json=? WHERE id=? AND user_id=?',[JSON.stringify(ev),ev.id,user.id]); return json(res,200,{ok:true,throttled:true,delivery:{sent:false,status:'throttled'}}); }
      ev.lastNtfyAt=Date.now(); ev.updateCount=(ev.updateCount||0)+1;
      const mapsUrl=mapsLink(ev.lat,ev.lng); const accuracyTxt=typeof ev.accuracy==='number'?`\nAccuracy: ~${Math.round(ev.accuracy)} m`:'';
      const message=`📍 LIVE LOCATION UPDATE #${ev.updateCount} — ${user.name}\n${mapsUrl}\nCoordinates: ${ev.lat}, ${ev.lng}${accuracyTxt}\n🕒 ${fmtTime(ev.lastLocationAt)}\n\nSOS is still ACTIVE.`;
      const delivery=await publishNtfy({title:'SHE-SECURE LIVE LOCATION',message,priority:'high',tags:'round_pushpin',click:mapsUrl,actions:`view, Open live location, ${mapsUrl}`});
      await pool.execute('UPDATE sos_events SET payload_json=? WHERE id=? AND user_id=?',[JSON.stringify(ev),ev.id,user.id]);
      return json(res,200,{ok:true,delivery});
    }
    if (p.startsWith('/api/sos/') && req.method === 'PATCH') {
      const sid=p.split('/').pop(); const [rows]=await pool.execute('SELECT payload_json FROM sos_events WHERE id=? AND user_id=? LIMIT 1',[sid,user.id]); const ev=rows[0]&&parseJson(rows[0].payload_json);
      if (!ev) return json(res,404,{error:'SOS event not found'});
      const b=await body(req); const wasActive=ev.status==='active'; ev.status=['resolved','cancelled'].includes(b.status)?b.status:ev.status; ev.resolvedAt=new Date().toISOString();
      await pool.execute('UPDATE sos_events SET status=?,payload_json=? WHERE id=? AND user_id=?',[ev.status,JSON.stringify(ev),sid,user.id]);
      if (wasActive && ev.status!=='active') await publishNtfy({title:'SHE-SECURE SOS ENDED',message:`✅ ${user.name} ended the SOS (${ev.status}).\nLast known location: ${mapsLink(ev.lat,ev.lng)}\n🕒 ${fmtTime(ev.resolvedAt)}`,priority:'default',tags:'white_check_mark'});
      return json(res,200,{event:ev});
    }
    if (p === '/api/notifications' && req.method === 'GET') { const [rows]=await pool.execute('SELECT payload_json FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100',[user.id]); return json(res,200,{notifications:rows.map(r=>parseJson(r.payload_json))}); }
    if (p === '/api/evidence' && req.method === 'GET') {
      const [rows] = await pool.execute('SELECT * FROM evidence_files WHERE user_id=? AND status IN (\'saved\',\'recording\') AND size_bytes>0 ORDER BY created_at DESC LIMIT 200',[user.id]);
      return json(res,200,{items:rows.map(evidenceDto)});
    }
    if (p === '/api/evidence' && req.method === 'POST') {
      const b=await body(req); const mediaType=b.mediaType==='video'?'video':'audio';
      const mimeType=String(b.mimeType||'application/octet-stream').slice(0,120);
      const sosId=b.sosId?String(b.sosId):null;
      if (sosId) { const [events]=await pool.execute('SELECT id FROM sos_events WHERE id=? AND user_id=? LIMIT 1',[sosId,user.id]); if(!events.length) return json(res,404,{error:'Linked SOS event not found.'}); }
      const evidenceId=id('ev_'); const fileName=`${evidenceId}.${mimeType.includes('mp4')?'mp4':'webm'}`;
      const filePath=path.join(EVIDENCE_DIR,fileName); const createdAt=new Date().toISOString();
      await pool.execute('INSERT INTO evidence_files (id,user_id,sos_id,media_type,mime_type,file_name,file_path,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)',[evidenceId,user.id,sosId,mediaType,mimeType,fileName,filePath,'recording',createdAt]);
      return json(res,201,{id:evidenceId});
    }
    const evidenceChunkMatch=p.match(/^\/api\/evidence\/([A-Za-z0-9_-]+)\/chunks$/);
    if(evidenceChunkMatch && req.method==='POST') {
      const [rows]=await pool.execute('SELECT file_path,status FROM evidence_files WHERE id=? AND user_id=? LIMIT 1',[evidenceChunkMatch[1],user.id]);
      if(!rows.length) return json(res,404,{error:'Evidence record not found.'});
      if(rows[0].status!=='recording') return json(res,409,{error:'Evidence upload is already completed.'});
      const bytes=await rawBody(req); if(!bytes.length) return json(res,400,{error:'Empty evidence chunk.'});
      const filePath=rows[0].file_path; const exists=await stat(filePath).then(()=>true).catch(()=>false);
      if(exists) await appendFile(filePath,bytes); else await writeFile(filePath,bytes);
      await pool.execute('UPDATE evidence_files SET size_bytes=size_bytes+? WHERE id=? AND user_id=?',[bytes.length,evidenceChunkMatch[1],user.id]);
      return json(res,200,{ok:true,bytes:bytes.length});
    }
    const evidenceCompleteMatch=p.match(/^\/api\/evidence\/([A-Za-z0-9_-]+)\/complete$/);
    if(evidenceCompleteMatch && req.method==='POST') {
      const b=await body(req); const duration=Math.max(0,Math.min(86400,Number(b.durationSeconds)||0));
      const [result]=await pool.execute("UPDATE evidence_files SET status='saved',duration_seconds=?,completed_at=? WHERE id=? AND user_id=? AND size_bytes>0",[duration,new Date().toISOString(),evidenceCompleteMatch[1],user.id]);
      if(!result.affectedRows) return json(res,409,{error:'No uploaded evidence data was found.'});
      const [rows]=await pool.execute('SELECT * FROM evidence_files WHERE id=? AND user_id=?',[evidenceCompleteMatch[1],user.id]);
      return json(res,200,{item:evidenceDto(rows[0])});
    }
    const evidenceFileMatch=p.match(/^\/api\/evidence\/([A-Za-z0-9_-]+)\/file$/);
    if(evidenceFileMatch && req.method==='GET') {
      const [rows]=await pool.execute("SELECT file_path,mime_type,status FROM evidence_files WHERE id=? AND user_id=? LIMIT 1",[evidenceFileMatch[1],user.id]);
      if(!rows.length || !['saved','recording'].includes(rows[0].status)) return json(res,404,{error:'Saved evidence not found.'});
      const filePath=rows[0].file_path; const fileStat=await stat(filePath).catch(()=>null); if(!fileStat) return json(res,404,{error:'Evidence file is missing.'});
      res.writeHead(200,{'Content-Type':rows[0].mime_type,'Content-Length':fileStat.size,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS'});
      createReadStream(filePath).pipe(res); return;
    }
    const evidenceDeleteMatch=p.match(/^\/api\/evidence\/([A-Za-z0-9_-]+)$/);
    if(evidenceDeleteMatch && req.method==='DELETE') {
      const [rows]=await pool.execute('SELECT file_path FROM evidence_files WHERE id=? AND user_id=? LIMIT 1',[evidenceDeleteMatch[1],user.id]);
      if(!rows.length) return json(res,404,{error:'Evidence record not found.'});
      await unlink(rows[0].file_path).catch(()=>{}); await pool.execute('DELETE FROM evidence_files WHERE id=? AND user_id=?',[evidenceDeleteMatch[1],user.id]);
      return json(res,200,{ok:true});
    }
    return json(res,404,{error:'Endpoint not found'});
  } catch (error) {
    console.error('API request failed:', error);
    if (error.code === 'ER_DUP_ENTRY') return json(res,409,{error:'This record already exists.'});
    return json(res,500,{error:'Server error. Please try again.'});
  }
}

await initializeDatabase();
const server = http.createServer(handler);
server.listen(PORT, () => console.log(`SHE-SECURE API running on http://localhost:${PORT}`));
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, async () => { server.close(); await pool.end(); process.exit(0); });
