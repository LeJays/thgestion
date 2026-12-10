import pg from 'pg';

let database;
export function getDatabase() {
  if (!process.env.DATABASE_URL) throw new Error('Configurez DATABASE_URL dans le fichier .env.');
  if (!database) {
    database = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL.includes('localhost') ? undefined : true,
      max: 5,
    });
  }
  return { pool: database };
}

export async function closeDatabase() { await database?.end(); database = undefined; }
