const remoteUrl = process.env.TURSO_DATABASE_URL;
if (process.env.VERCEL && (!remoteUrl || !process.env.TURSO_AUTH_TOKEN)) {
  throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel.');
}

const schema = [
  'CREATE TABLE IF NOT EXISTS families (id TEXT PRIMARY KEY, name TEXT NOT NULL, datapack TEXT NOT NULL UNIQUE)',
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, family TEXT REFERENCES families(id), role TEXT)',
  'CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS invites (hash TEXT PRIMARY KEY, family TEXT NOT NULL REFERENCES families(id), expires INTEGER NOT NULL, role TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS family_setup (user TEXT PRIMARY KEY REFERENCES users(id), expires INTEGER NOT NULL)'
];

const remote = remoteUrl ? (await import('@libsql/client')).createClient({
  url: remoteUrl, authToken: process.env.TURSO_AUTH_TOKEN
}) : null;
const local = remote ? null : new (await import('node:sqlite')).DatabaseSync(process.env.KIN_DB_PATH || 'kin.sqlite');
if (local) {
  local.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  local.exec(schema.join(';'));
}
let initialization;
function initialize() {
  initialization ??= remote.batch(schema, 'write').catch(error => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

export async function all(sql, ...args) {
  if (local) return local.prepare(sql).all(...args);
  await initialize();
  return (await remote.execute({ sql, args })).rows;
}

export async function run(sql, ...args) {
  if (local) return local.prepare(sql).run(...args).changes;
  await initialize();
  return (await remote.execute({ sql, args })).rowsAffected;
}

export async function batch(statements) {
  if (remote) {
    await initialize();
    return (await remote.batch(statements.map(([sql, ...args]) => ({ sql, args })), 'write'))
      .map(result => result.rowsAffected);
  }
  local.exec('BEGIN IMMEDIATE');
  try {
    const changes = statements.map(([sql, ...args]) => local.prepare(sql).run(...args).changes);
    local.exec('COMMIT');
    return changes;
  } catch (error) {
    local.exec('ROLLBACK');
    throw error;
  }
}
