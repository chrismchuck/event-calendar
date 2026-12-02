#!/usr/bin/env node
/* Checks data/events.json, data/weeklies.json and data/venues.json
   against the data guide before the weekly commit.
   Usage (from the repo folder):  node tools/validate-data.js
   Exits with code 1 and lists problems if anything is wrong.
   No packages needed. */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const TOWN_REGION = {
  'Clermont': 'South Lake', 'Minneola': 'South Lake', 'Groveland': 'South Lake', 'Montverde': 'South Lake', 'Lake Louisa': 'South Lake',
  'Winter Garden': 'West Orange', 'Windermere': 'West Orange', 'Ocoee': 'West Orange', 'Oakland': 'West Orange', 'Horizon West': 'West Orange', 'Gotha': 'West Orange',
  'Dr. Phillips': 'Orlando', 'Orlando': 'Orlando', 'Lake Nona': 'Orlando', 'Lake Buena Vista': 'Orlando', 'Kissimmee': 'Orlando', 'Winter Haven': 'Orlando'
};
const CATEGORIES = ['Music', 'Family & Kids', 'Food & Drink', 'Festivals & Markets', 'Arts & Theater', 'Outdoors & Fitness',
  'Holiday', 'Library & Classes', 'Civic', 'Nightlife', 'Theme Parks', 'Other'];
const VENUE_TYPES = ['park', 'brewery', 'winery', 'library', 'theater', 'civic', 'theme-park', 'other'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(-0[45]:00)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const URL_RE = /^https?:\/\/\S+$/;

const problems = [];
const warn = [];
function load(file) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'data', file), 'utf8')); }
  catch (e) { problems.push(`${file}: cannot read or parse (${e.message})`); return null; }
}

const venuesDoc = load('venues.json');
const venues = venuesDoc ? (Array.isArray(venuesDoc) ? venuesDoc : venuesDoc.venues || []) : [];
const slugs = new Set();
venues.forEach((v, i) => {
  const at = `venues[${i}] ${v && v.slug || ''}`;
  if (!v || !SLUG.test(v.slug || '')) problems.push(`${at}: slug missing or not lowercase-with-dashes`);
  else if (slugs.has(v.slug)) problems.push(`${at}: duplicate slug`);
  else slugs.add(v.slug);
  if (!v.name) problems.push(`${at}: name missing`);
  if (v.town && !TOWN_REGION[v.town]) problems.push(`${at}: unknown town "${v.town}"`);
  if (v.region && v.town && TOWN_REGION[v.town] !== v.region) problems.push(`${at}: region should be "${TOWN_REGION[v.town]}"`);
  if (v.type && !VENUE_TYPES.includes(v.type)) problems.push(`${at}: type must be one of ${VENUE_TYPES.join(', ')}`);
  ['website', 'events_url'].forEach(k => { if (v[k] && !URL_RE.test(v[k])) problems.push(`${at}: ${k} is not a full https:// URL`); });
});

const evDoc = load('events.json');
if (evDoc) {
  if (!evDoc.generated || !ISO.test(evDoc.generated)) problems.push('events.json: "generated" must be like 2026-12-03T09:00:00-05:00');
  const events = Array.isArray(evDoc.events) ? evDoc.events : [];
  if (!Array.isArray(evDoc.events)) problems.push('events.json: "events" must be a list');
  const ids = new Set();
  const dupeKey = new Set();
  events.forEach((e, i) => {
    const at = `events[${i}] ${e && e.id || ''}`;
    if (!e || typeof e !== 'object') { problems.push(`${at}: not an object`); return; }
    if (!SLUG.test(e.id || '')) problems.push(`${at}: id missing or not lowercase-with-dashes`);
    else if (ids.has(e.id)) problems.push(`${at}: duplicate id`);
    else ids.add(e.id);
    if (!e.title) problems.push(`${at}: title missing`);
    if (!ISO.test(e.start || '')) problems.push(`${at}: start must be like 2026-12-05T10:00:00-05:00`);
    if (e.end && !ISO.test(e.end)) problems.push(`${at}: end must be like 2026-12-05T12:00:00-05:00`);
    if (e.end && e.start && Date.parse(e.end) < Date.parse(e.start)) problems.push(`${at}: end is before start`);
    if (!TOWN_REGION[e.town]) problems.push(`${at}: unknown town "${e.town}"`);
    else if (e.region !== TOWN_REGION[e.town]) problems.push(`${at}: region should be "${TOWN_REGION[e.town]}"`);
    if (!CATEGORIES.includes(e.category)) problems.push(`${at}: category "${e.category}" is not allowed`);
    if (!URL_RE.test(e.source_url || '')) problems.push(`${at}: source_url missing or not a full URL`);
    if (e.image_url && !URL_RE.test(e.image_url)) problems.push(`${at}: image_url is not a full URL`);
    if (e.venue_slug && !slugs.has(e.venue_slug)) warn.push(`${at}: venue_slug "${e.venue_slug}" is not in venues.json (venue won't link)`);
    if (typeof e.is_free !== 'boolean') warn.push(`${at}: is_free should be true or false`);
    if (e.tags && !Array.isArray(e.tags)) problems.push(`${at}: tags must be a list`);
    if (e.last_verified && !DATE.test(e.last_verified)) problems.push(`${at}: last_verified must be YYYY-MM-DD`);
    const k = `${(e.title || '').toLowerCase()}|${e.venue_slug || e.venue_name}|${(e.start || '').slice(0, 10)}`;
    if (dupeKey.has(k)) warn.push(`${at}: looks like a duplicate (same title, venue and date)`);
    dupeKey.add(k);
    if (/^SAMPLE/i.test(e.title || '')) warn.push(`${at}: sample event still present (delete before launch)`);
  });
  const feat = events.filter(e => e.featured === true).length;
  if (feat > 6) warn.push(`events.json: ${feat} featured events (aim for 3 to 6)`);
}

const wkDoc = load('weeklies.json');
if (wkDoc) {
  const wk = Array.isArray(wkDoc) ? wkDoc : wkDoc.weeklies || [];
  const ids = new Set();
  wk.forEach((w, i) => {
    const at = `weeklies[${i}] ${w && w.id || ''}`;
    if (!SLUG.test(w.id || '')) problems.push(`${at}: id missing or not lowercase-with-dashes`);
    else if (ids.has(w.id)) problems.push(`${at}: duplicate id`); else ids.add(w.id);
    if (!w.title) problems.push(`${at}: title missing`);
    if (!DAYS.includes(w.day_of_week)) problems.push(`${at}: day_of_week must be one of ${DAYS.join(', ')}`);
    if (w.start_time && !/^\d{2}:\d{2}$/.test(w.start_time)) problems.push(`${at}: start_time must be like 19:00`);
    if (w.end_time && !/^\d{2}:\d{2}$/.test(w.end_time)) problems.push(`${at}: end_time must be like 21:00`);
    if (!TOWN_REGION[w.town]) problems.push(`${at}: unknown town "${w.town}"`);
    else if (w.region && w.region !== TOWN_REGION[w.town]) problems.push(`${at}: region should be "${TOWN_REGION[w.town]}"`);
    if (w.category && !CATEGORIES.includes(w.category)) problems.push(`${at}: category "${w.category}" is not allowed`);
    if (w.venue_slug && !slugs.has(w.venue_slug)) warn.push(`${at}: venue_slug "${w.venue_slug}" is not in venues.json`);
    if (typeof w.active !== 'boolean') warn.push(`${at}: active should be true or false`);
  });
}

warn.forEach(w => console.log('warning: ' + w));
if (problems.length) {
  problems.forEach(p => console.log('ERROR: ' + p));
  console.log(`\n${problems.length} error(s). Fix these before committing.`);
  process.exit(1);
}
console.log(`OK: data files look good${warn.length ? ` (${warn.length} warning(s))` : ''}.`);
