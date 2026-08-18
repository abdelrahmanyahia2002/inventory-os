const mysql = require('mysql2/promise');
const fs = require('fs');
require('dotenv').config();

// Most hosted MySQL providers (Aiven, PlanetScale, Clever Cloud, ...)
// require TLS and listen on a non-default port. Set DB_SSL=true to enable
// it; DB_SSL_CA (path to a downloaded CA cert) verifies the server's
// certificate properly — without it, the connection is still encrypted but
// the cert chain isn't verified, which is fine for a demo/hobby deployment
// but worth tightening for anything more sensitive.
let ssl;
if (process.env.DB_SSL === 'true') {
  ssl = process.env.DB_SSL_CA
    ? { ca: fs.readFileSync(process.env.DB_SSL_CA) }
    : { rejectUnauthorized: false };
}

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ...(ssl && { ssl }),
});

module.exports = pool;
