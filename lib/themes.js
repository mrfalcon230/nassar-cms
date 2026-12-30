'use strict';

const THEMES = [
    {
        id: 'classic',
        name: 'Classic (current)',
        note: 'Maroon hero with artwork panel, cream bands, bordered cards.',
    },
    {
        id: 'editorial',
        name: 'Editorial',
        note: 'Paper white, stacked header with the logo centred, serif headlines, products as numbered rows.',
    },
    {
        id: 'industrial',
        name: 'Industrial',
        note: 'Dark charcoal header and footer, orange rules, square product tiles with uppercase labels.',
    },
    {
        id: 'minimal',
        name: 'Minimal',
        note: 'Light grey, compact type, no hero image, borderless cards, one-line footer.',
    },
];

const IDS = THEMES.map((theme) => theme.id);

function themeOf(value) {
    return IDS.includes(value) ? value : 'classic';
}

module.exports = { THEMES, IDS, themeOf };
