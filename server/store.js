import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const seed = {
  matches: [],
  posts: [],
  users: [],
  authTokens: [],
  friendships: [],
  conversations: [],
  rooms: [],
};

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2));
}

export function read() {
  ensure();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const db = JSON.parse(raw);
    const data = { ...seed, ...db };
    for (const key of Object.keys(seed)) {
      if (!Array.isArray(data[key])) data[key] = [];
    }
    return data;
  } catch {
    return structuredClone(seed);
  }
}

export function write(db) {
  ensure();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

export function update(mutator) {
  const db = read();
  const result = mutator(db);
  write(db);
  return result;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
