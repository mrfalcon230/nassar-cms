'use strict';
const slugifyLib = require('slugify');
const { all } = require('./db');

let cache = { at: 0, data: {} };

async function settings() {
    if (Date.now() - cache.at < 3000 && Object.keys(cache.data).length) return cache.data;
    const rows = await all('SELECT key, value FROM settings');
    const data = {};
    for (const row of rows) data[row.key] = row.value;
    cache = { at: Date.now(), data };
    return data;
}

function clearSettingsCache() {
    cache = { at: 0, data: {} };
}

function slugify(text, fallback = 'item') {
    const slug = slugifyLib(String(text || ''), { lower: true, strict: true, trim: true });
    return slug || `${fallback}-${Date.now().toString(36)}`;
}

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeHtml(html) {
    return String(html || '')
        .replace(/<\s*(script|iframe|object|embed|style)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
        .replace(/<\s*(script|iframe|object|embed|style)[^>]*\/?>/gi, '')
        .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
        .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
        .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
        .replace(/javascript:/gi, '');
}

function fmtDate(value, withTime = false) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return esc(value);
    const options = { day: '2-digit', month: 'short', year: 'numeric' };
    if (withTime) {
        options.hour = '2-digit';
        options.minute = '2-digit';
    }
    return date.toLocaleDateString('en-GB', options);
}

function timeAgo(value) {
    const date = new Date(value);
    const diff = Date.now() - date.getTime();
    const minutes = Math.round(diff / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days < 30) return `${days} d ago`;
    return fmtDate(value);
}

function excerptFrom(html, length = 160) {
    const text = String(html || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (text.length <= length) return text;
    return `${text.slice(0, length).replace(/\s+\S*$/, '')}…`;
}

function csrf(req) {
    if (!req.session.csrf) {
        req.session.csrf = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
    return req.session.csrf;
}

function checkCsrf(req) {
    return Boolean(req.session.csrf) && req.body && req.body._csrf === req.session.csrf;
}

function flash(req, type, message) {
    req.session.flash = { type, message };
}

function takeFlash(req) {
    const value = req.session.flash || null;
    if (req.session) delete req.session.flash;
    return value;
}

module.exports = { settings, clearSettingsCache, slugify, esc, sanitizeHtml, fmtDate, timeAgo, excerptFrom, csrf, checkCsrf, flash, takeFlash };
