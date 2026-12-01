// Stockage SQLite : univers partagés, joueurs, et sauvegardes des parties solo.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export function openDb(file) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS saves (code TEXT PRIMARY KEY, saved_at INTEGER NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS universes (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, speed INTEGER NOT NULL, private INTEGER NOT NULL DEFAULT 0,
      creator TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS members (
      universe_id TEXT NOT NULL, token TEXT NOT NULL, fid TEXT NOT NULL, pseudo TEXT NOT NULL, joined_at INTEGER NOT NULL,
      PRIMARY KEY (universe_id, token));
  `);
  const q = {
    getSave: db.prepare('SELECT saved_at AS savedAt, data FROM saves WHERE code = ?'),
    putSave: db.prepare(`INSERT INTO saves (code, saved_at, data, updated_at) VALUES (@code, @savedAt, @data, @now)
      ON CONFLICT(code) DO UPDATE SET saved_at = excluded.saved_at, data = excluded.data, updated_at = excluded.updated_at
      WHERE excluded.saved_at >= saves.saved_at`),
    allUni: db.prepare('SELECT * FROM universes'),
    insUni: db.prepare('INSERT INTO universes (id, name, speed, private, creator, created_at, updated_at, state) VALUES (@id, @name, @speed, @priv, @creator, @created, @updated, @state)'),
    updUni: db.prepare('UPDATE universes SET state = @state, updated_at = @updated WHERE id = @id'),
    delUni: db.prepare('DELETE FROM universes WHERE id = ?'),
    members: db.prepare('SELECT token, fid, pseudo FROM members WHERE universe_id = ?'),
    addMember: db.prepare('INSERT OR REPLACE INTO members (universe_id, token, fid, pseudo, joined_at) VALUES (?, ?, ?, ?, ?)')
  };
  return {
    getSave: code => q.getSave.get(code),
    putSave: (code, savedAt, data) => q.putSave.run({code, savedAt, data, now: Date.now()}).changes > 0,
    allUniverses: () => q.allUni.all(),
    insertUniverse: u => q.insUni.run(u),
    saveUniverse: (id, state) => q.updUni.run({id, state, updated: Date.now()}),
    deleteUniverse: id => q.delUni.run(id),
    members: id => q.members.all(id),
    addMember: (id, token, fid, pseudo) => q.addMember.run(id, token, fid, pseudo, Date.now()),
    tx: fn => db.transaction(fn)(),
    close: () => db.close()
  };
}
