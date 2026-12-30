'use strict';
const path = require('node:path');
const fs = require('node:fs');

const DATABASE_URL = process.env.DATABASE_URL || '';
const USE_PG = /^postgres(ql)?:\/\//.test(DATABASE_URL);

let sqlite = null;
let pool = null;

function sqliteFile() {
    const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'app.db');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    return file;
}

function sqliteDb() {
    if (!sqlite) {
        const Database = require('better-sqlite3');
        sqlite = new Database(sqliteFile());
        sqlite.pragma('journal_mode = WAL');
    }
    return sqlite;
}

function pgPool() {
    if (!pool) {
        const { Pool } = require('pg');
        pool = new Pool({
            connectionString: DATABASE_URL,
            ssl: process.env.PG_NO_SSL === '1' ? false : { rejectUnauthorized: false },
            max: 5,
        });
    }
    return pool;
}

function toPg(sql) {
    let index = 0;
    return sql.replace(/\?/g, () => `$${++index}`);
}

async function all(sql, params = []) {
    if (USE_PG) {
        const result = await pgPool().query(toPg(sql), params);
        return result.rows;
    }
    return sqliteDb().prepare(sql).all(...params);
}

async function get(sql, params = []) {
    const rows = await all(sql, params);
    return rows[0] || null;
}

async function run(sql, params = []) {
    if (USE_PG) {
        const result = await pgPool().query(toPg(sql), params);
        return { changes: result.rowCount };
    }
    const info = sqliteDb().prepare(sql).run(...params);
    return { changes: info.changes };
}

async function exec(sql) {
    if (USE_PG) {
        await pgPool().query(sql);
        return;
    }
    sqliteDb().exec(sql);
}

async function transaction(fn) {
    if (USE_PG) {
        const client = await pgPool().connect();
        try {
            await client.query('BEGIN');
            const result = await fn({
                all: async (sql, params = []) => (await client.query(toPg(sql), params)).rows,
                get: async (sql, params = []) => (await client.query(toPg(sql), params)).rows[0] || null,
                run: async (sql, params = []) => ({ changes: (await client.query(toPg(sql), params)).rowCount }),
            });
            await client.query('COMMIT');
            return result;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
    const db = sqliteDb();
    db.exec('BEGIN');
    try {
        const result = await fn({
            all: async (sql, params = []) => db.prepare(sql).all(...params),
            get: async (sql, params = []) => db.prepare(sql).get(...params) || null,
            run: async (sql, params = []) => ({ changes: db.prepare(sql).run(...params).changes }),
        });
        db.exec('COMMIT');
        return result;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

module.exports = { all, get, run, exec, transaction, USE_PG, newId };

function newId(prefix = '') {
    const random = Math.random().toString(36).slice(2, 8);
    return `${prefix}${Date.now().toString(36)}${random}`;
}
