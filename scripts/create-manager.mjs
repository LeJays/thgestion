import { createInterface } from 'node:readline/promises';
import { StringDecoder } from 'node:string_decoder';
import { closeDatabase, getDatabase } from '../server/platform/database.mjs';
import { hashPassword } from '../server/platform/identity.mjs';

function readSecret(prompt) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    return Promise.reject(new Error('Lancez cette commande depuis un terminal interactif.'));
  }

  return new Promise((resolve, reject) => {
    let value = '';
    const decoder = new StringDecoder('utf8');
    process.stdout.write(prompt);
    input.setRawMode(true);
    input.resume();

    const finish = (error) => {
      input.off('data', onData);
      input.setRawMode(false);
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (chunk) => {
      for (const character of decoder.write(chunk)) {
        if (character === '\u0003') return finish(new Error('Opération annulée.'));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') {
          value = Array.from(value).slice(0, -1).join('');
          process.stdout.write('\b \b');
        } else if (character >= ' ') {
          value += character;
          process.stdout.write('*');
        }
      }
    };

    input.on('data', onData);
  });
}

async function main() {
  const { pool } = getDatabase();
  const workspaces = (await pool.query(`
    SELECT workspace
    FROM (
      SELECT workspace FROM wedding_records
      UNION
      SELECT workspace FROM finance_workspaces
      UNION
      SELECT workspace FROM workspace_members
    ) available_workspaces
    WHERE workspace IS NOT NULL AND btrim(workspace) <> ''
    ORDER BY workspace
  `)).rows.map(row => row.workspace);

  if (!workspaces.length) throw new Error('Aucun espace existant trouvé dans Neon.');

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let workspace;
  let email;
  let name;

  try {
    if (workspaces.length === 1) {
      [workspace] = workspaces;
      console.log(`Espace sélectionné : ${workspace}`);
    } else {
      console.log('Espaces existants :');
      workspaces.forEach((value, index) => console.log(`  ${index + 1}. ${value}`));
      const selection = Number((await rl.question('Numéro de l’espace : ')).trim());
      if (!Number.isInteger(selection) || selection < 1 || selection > workspaces.length) {
        throw new Error('Sélection d’espace invalide.');
      }
      workspace = workspaces[selection - 1];
    }

    email = (await rl.question('Adresse e-mail du gérant : ')).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Adresse e-mail invalide.');
    name = (await rl.question('Nom [Mr TH] : ')).trim() || 'Mr TH';
  } finally {
    rl.close();
  }

  const password = await readSecret('Mot de passe (8 caractères minimum) : ');
  const confirmation = await readSecret('Confirmer le mot de passe : ');
  if (password !== confirmation) throw new Error('Les mots de passe ne correspondent pas.');
  if (password.length < 8) throw new Error('Le mot de passe doit contenir au moins 8 caractères.');

  const passwordHash = await hashPassword(password);
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const existingUser = await client.query('SELECT 1 FROM local_users WHERE lower(email)=$1 LIMIT 1', [email]);
    if (existingUser.rowCount) throw new Error('Un compte existe déjà pour cette adresse e-mail.');

    const existingMembers = await client.query(
      'SELECT workspace FROM workspace_members WHERE lower(email)=$1 FOR UPDATE',
      [email],
    );
    if (existingMembers.rows.length > 1) throw new Error('Plusieurs rattachements existent pour cette adresse e-mail.');
    if (existingMembers.rows.length && existingMembers.rows[0].workspace !== workspace) {
      throw new Error('Cette adresse e-mail est déjà rattachée à un autre espace.');
    }

    if (existingMembers.rows.length) {
      await client.query(
        'UPDATE workspace_members SET role=$2,name=$3 WHERE lower(email)=$1',
        [email, 'gerant', name],
      );
    } else {
      await client.query(
        'INSERT INTO workspace_members(email,workspace,role,name,added_at) VALUES($1,$2,$3,$4,$5)',
        [email, workspace, 'gerant', name, new Date().toISOString()],
      );
    }

    await client.query(
      'INSERT INTO local_users(email,name,password_hash) VALUES($1,$2,$3)',
      [email, name, passwordHash],
    );
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], 'Échec de la création du compte et de l’annulation de la transaction.');
      }
    }
    throw error;
  } finally {
    client.release();
  }

  console.log(`Compte gérant créé pour ${email}. Le mot de passe a été haché.`);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
