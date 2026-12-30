'use strict';
const bcrypt = require('bcryptjs');
const { get, run } = require('./db');

const ROLES = ['admin', 'editor', 'viewer'];

function roleCan(role, area) {
    if (role === 'admin') return true;
    if (role === 'editor') return !['users', 'settings'].includes(area);
    if (role === 'viewer') return ['dashboard'].includes(area);
    return false;
}

async function loadUser(req, res, next) {
    res.locals.admin = null;
    if (req.session && req.session.userId) {
        const user = await get('SELECT id, name, email, role, active FROM users WHERE id = ?', [req.session.userId]);
        if (user && Number(user.active) === 1) {
            req.user = user;
            res.locals.admin = user;
        } else {
            req.session.userId = null;
        }
    }
    next();
}

function requireLogin(req, res, next) {
    if (!req.user) {
        const target = req.originalUrl && req.method === 'GET' ? `?next=${encodeURIComponent(req.originalUrl)}` : '';
        return res.redirect(`/admin/login${target}`);
    }
    next();
}

function requireArea(area) {
    return (req, res, next) => {
        if (!req.user) return res.redirect('/admin/login');
        if (!roleCan(req.user.role, area)) {
            return res.status(403).render('admin/denied', { title: 'Not allowed', area });
        }
        next();
    };
}

async function attemptLogin(email, password) {
    const user = await get('SELECT * FROM users WHERE lower(email) = lower(?)', [String(email || '').trim()]);
    if (!user || Number(user.active) !== 1) return { ok: false, reason: 'Wrong email or password.' };
    const valid = bcrypt.compareSync(String(password || ''), user.password_hash);
    if (!valid) return { ok: false, reason: 'Wrong email or password.' };
    await run('UPDATE users SET last_login_at = ? WHERE id = ?', [new Date().toISOString(), user.id]);
    return { ok: true, user };
}

module.exports = { loadUser, requireLogin, requireArea, roleCan, attemptLogin, ROLES };
