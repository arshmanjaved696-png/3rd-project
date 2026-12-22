import { DatabaseSync } from 'node:sqlite';
import { Pool } from 'pg';
import { readFileSync, readdirSync, writeFileSync, unlinkSync, statSync, mkdirSync } from 'node:fs';
import { join, relative, resolve, sep, isAbsolute } from 'node:path';
import { serialize, deserialize } from 'node:v8';

const useRemoteSnapshot = Boolean(process.env.VERCEL && process.env.DATABASE_URL);
const connectionString = useRemoteSnapshot ? (() => {
  const connection = new URL(process.env.DATABASE_URL);
  connection.searchParams.set('sslmode', 'verify-full');
  return connection.toString();
})() : null;
const pool = useRemoteSnapshot
  ? new Pool({ connectionString, max: 2, idleTimeoutMillis: 5_000 })
  : null;

function collectFiles(roots) {
  const files = {};
  for (const [index,root] of roots.entries()) {
    const visit = (directory) => {
      if (!directory || !statSync(directory, { throwIfNoEntry: false })?.isDirectory()) return;
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) visit(path);
        else if (entry.isFile()) files[`${index}/${relative(root, path)}`] = readFileSync(path);
      }
    };
    visit(root);
  }
  return files;
}

function restoreFiles(roots, files) {
  const safeFiles = new Map();
  for (const [key, content] of Object.entries(files || {})) {
    const slash = key.indexOf('/');
    const index = Number(key.slice(0, slash));
    const path = key.slice(slash + 1);
    if (!Number.isInteger(index) || !roots[index] || !path || isAbsolute(path) || path.split(/[\\/]/).includes('..')) continue;
    safeFiles.set(`${index}/${path}`, content);
  }
  for (const root of roots) {
    const visit = (directory) => {
      if (!directory || !statSync(directory, { throwIfNoEntry: false })?.isDirectory()) return;
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) visit(path);
        else if (entry.isFile() && !safeFiles.has(`${roots.indexOf(root)}/${relative(root, path)}`)) unlinkSync(path);
      }
    };
    visit(root);
  }
  for (const [key, content] of safeFiles) {
    const slash = key.indexOf('/');
    const root = roots[Number(key.slice(0, slash))];
    const path = key.slice(slash + 1);
    if (!root) continue;
    const target = resolve(root, path);
    if (!target.startsWith(resolve(root) + sep)) continue;
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, content);
  }
}

export function createDatabase(sqlitePath, storageRoots = []) {
  let sqlite = new DatabaseSync(sqlitePath);
  let sqliteOpen = true;
  const statement = (sql) => sqlite.prepare(sql);
  const db = {
    prepare: (...args) => statement(...args),
    exec: (...args) => sqlite.exec(...args),
    async withExclusive(callback) {
      if (!pool) return callback();
      const client = await pool.connect();
      try {
        await client.query('CREATE TABLE IF NOT EXISTS app_runtime_state (id SMALLINT PRIMARY KEY, snapshot BYTEA NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())');
        await client.query("SELECT pg_advisory_lock(hashtext('hassan-group-sqlite-state'))");
        const stored = await client.query('SELECT snapshot FROM app_runtime_state WHERE id=1');
        if (stored.rows[0]?.snapshot) {
          sqlite.close();
          sqliteOpen = false;
          restoreFiles(storageRoots, deserialize(stored.rows[0].snapshot));
          sqlite = new DatabaseSync(sqlitePath);
          sqliteOpen = true;
        }
        const value = await callback();
        sqlite.exec('PRAGMA wal_checkpoint(FULL)');
        sqlite.close();
        sqliteOpen = false;
        const snapshot = serialize(collectFiles(storageRoots));
        await client.query('INSERT INTO app_runtime_state(id,snapshot,updated_at) VALUES(1,$1,now()) ON CONFLICT(id) DO UPDATE SET snapshot=EXCLUDED.snapshot,updated_at=now()', [snapshot]);
        sqlite = new DatabaseSync(sqlitePath);
        sqliteOpen = true;
        return value;
      } finally {
        if (!sqliteOpen) {
          sqlite = new DatabaseSync(sqlitePath);
          sqliteOpen = true;
        }
        await client.query("SELECT pg_advisory_unlock(hashtext('hassan-group-sqlite-state'))").catch(() => {});
        client.release();
      }
    },
  };
  return db;
}

export const databaseKind = 'sqlite';
