/**
 * Load schema.sql into a hosted MySQL database (Aiven, Clever Cloud, ...)
 * using Node instead of the `mysql` command-line client.
 *
 * DEPLOYMENT.md's step 1 originally told you to pipe schema.sql through the
 * `mysql` CLI. That works, but it means installing a MySQL client just to
 * run one file — on Windows especially, that's a bigger detour than the
 * task deserves. This script does the same job with the mysql2 driver
 * that's already in node_modules.
 *
 * Usage:
 *   1. Point backend/.env at the hosted database (DB_HOST, DB_PORT, DB_USER,
 *      DB_PASSWORD, DB_NAME, DB_SSL=true)
 *   2. node scripts/setup-remote-db.js          # create tables
 *      node scripts/setup-remote-db.js --fresh  # drop existing tables first
 *   3. npm run seed                             # load demo data
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const FRESH = process.argv.includes('--fresh');
const SCHEMA_PATH = path.join(__dirname, '..', 'schema.sql');

// Dropped child-first so foreign keys never block the drop.
const TABLES = [
  'audit_log', 'reorder_alerts', 'sales_order_items', 'sales_orders',
  'purchase_order_items', 'purchase_orders', 'stock_movements', 'batches',
  'stock_levels', 'products', 'suppliers', 'warehouses', 'users',
];

function fail(message, hint) {
  console.error(`\n  ${message}`);
  if (hint) console.error(`  ${hint}`);
  console.error('');
  process.exit(1);
}

(async () => {
  const required = ['DB_HOST', 'DB_USER', 'DB_PASSWORD'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    fail(
      `Missing in backend/.env: ${missing.join(', ')}`,
      'Copy these from your database provider\'s connection details.'
    );
  }

  const wanted = process.env.DB_NAME || 'inventory_app';
  const ssl = process.env.DB_SSL === 'true'
    ? (process.env.DB_SSL_CA
        ? { ca: fs.readFileSync(process.env.DB_SSL_CA) }
        : { rejectUnauthorized: false })
    : undefined;

  console.log(`\n  Connecting to ${process.env.DB_HOST}:${process.env.DB_PORT || 3306} ...`);

  let conn;
  try {
    conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      multipleStatements: false,
      ...(ssl && { ssl }),
    });
  } catch (err) {
    const hints = {
      ETIMEDOUT: 'The host or port is probably wrong, or the database is powered off.',
      ECONNREFUSED: 'Nothing is listening there — check DB_PORT (hosted MySQL rarely uses 3306).',
      ENOTFOUND: 'The DB_HOST value does not resolve — check it for typos.',
      ER_ACCESS_DENIED_ERROR: 'The username or password is wrong.',
      HANDSHAKE_SSL_ERROR: 'The server requires TLS — set DB_SSL=true in .env.',
    };
    fail(`Could not connect: ${err.message}`, hints[err.code]);
  }
  console.log('  Connected.');

  // Picking the database is the fiddly part: providers differ on whether
  // you may create one. Aiven hands you "defaultdb" and lets avnadmin
  // create more; others give you a single fixed database and no CREATE
  // rights at all. So: use it if it's already there, create it if we can,
  // and otherwise look at what this user can actually see.
  let dbName = wanted;
  const canUse = async (name) => {
    try { await conn.query(`USE \`${name}\``); return true; } catch { return false; }
  };

  if (await canUse(wanted)) {
    console.log(`  Using existing database "${wanted}".`);
  } else {
    let createdDb = false;
    try {
      await conn.query(`CREATE DATABASE IF NOT EXISTS \`${wanted}\``);
      createdDb = await canUse(wanted);
    } catch { /* no CREATE rights — handled below */ }

    if (createdDb) {
      console.log(`  Created database "${wanted}".`);
    } else {
      const [dbs] = await conn.query('SHOW DATABASES');
      const system = ['information_schema', 'mysql', 'performance_schema', 'sys'];
      const candidates = dbs
        .map((r) => Object.values(r)[0])
        .filter((n) => !system.includes(n));

      if (candidates.length === 1 && (await canUse(candidates[0]))) {
        dbName = candidates[0];
        console.log(`  Cannot create "${wanted}" — using the database you already have, "${dbName}".`);
      } else {
        fail(
          `Cannot create or open a database as user "${process.env.DB_USER}".`,
          candidates.length
            ? `Databases this user can see: ${candidates.join(', ')}.\n  Set DB_NAME in .env to one of those and run this again.`
            : 'This user has no database and no permission to create one — check the provider\'s connection details.'
        );
      }
    }
  }

  if (FRESH) {
    console.log('  --fresh: dropping existing tables ...');
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of TABLES) await conn.query(`DROP TABLE IF EXISTS \`${t}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  }

  // Split into statements properly rather than on every ";". schema.sql
  // contains an inline comment that itself has a semicolon in it
  // ("-- destination warehouse for receiving; added this session"), and a
  // naive split cuts that CREATE TABLE in half. Walk the text instead,
  // ignoring semicolons inside strings, quoted identifiers, and comments.
  function splitStatements(sql) {
    const out = [];
    let buf = '';
    let quote = null;      // ' " or ` when inside one
    let lineComment = false;
    let blockComment = false;

    for (let i = 0; i < sql.length; i++) {
      const c = sql[i];
      const next = sql[i + 1];

      if (lineComment) {
        if (c === '\n') { lineComment = false; buf += c; }
        continue;
      }
      if (blockComment) {
        if (c === '*' && next === '/') { blockComment = false; i++; }
        continue;
      }
      if (quote) {
        buf += c;
        if (c === '\\' && quote !== '`') { buf += next; i++; continue; }
        if (c === quote) quote = null;
        continue;
      }
      if (c === '-' && next === '-') { lineComment = true; i++; continue; }
      if (c === '#') { lineComment = true; continue; }
      if (c === '/' && next === '*') { blockComment = true; i++; continue; }
      if (c === "'" || c === '"' || c === '`') { quote = c; buf += c; continue; }
      if (c === ';') { out.push(buf); buf = ''; continue; }
      buf += c;
    }
    out.push(buf);
    return out.map((x) => x.trim()).filter(Boolean);
  }

  const raw = fs.readFileSync(SCHEMA_PATH, 'utf8');
  // Drop the CREATE DATABASE / USE header — the database is already
  // selected above, and the hosted name may differ from the local one.
  const statements = splitStatements(raw).filter(
    (st) => !/^CREATE\s+DATABASE/i.test(st) && !/^USE\s+/i.test(st)
  );

  let created = 0;
  let skipped = 0;
  for (const stmt of statements) {
    try {
      await conn.query(stmt);
      created += 1;
    } catch (err) {
      if (err.code === 'ER_TABLE_EXISTS_ERROR' || err.code === 'ER_DUP_KEYNAME') {
        skipped += 1;
        continue;
      }
      const label = (stmt.match(/CREATE\s+(?:TABLE|INDEX)\s+`?(\w+)`?/i) || [])[1] || 'statement';
      fail(`Failed on ${label}: ${err.message}`);
    }
  }

  const [rows] = await conn.query(
    'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?',
    [dbName]
  );
  await conn.end();

  console.log(`  Ran ${created} statement(s)${skipped ? `, skipped ${skipped} that already existed` : ''}.`);
  console.log(`  "${dbName}" now has ${rows[0].n} tables.\n`);

  if (skipped && !FRESH) {
    console.log('  Some objects already existed. To start completely clean:');
    console.log('    node scripts/setup-remote-db.js --fresh\n');
  }

  console.log('  Next:');
  console.log('    npm run seed        # load the demo data');
  if (dbName !== wanted) {
    console.log(`\n  Note: set DB_NAME=${dbName} in .env and on your host — not "${wanted}".`);
  }
  console.log('');
})();
