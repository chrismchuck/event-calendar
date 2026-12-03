/* ==========================================================
   Clermont-area event guide — app.js
   Plain JavaScript, no framework, no build step.

   ALL events, weekly specials and venues load from:
     data/events.json, data/weeklies.json, data/venues.json
   Branding (name, phone, Mailchimp, footer) loads from:
     config.json
   Nothing in this file needs to change for the weekly update.
   ========================================================== */
(function () {
  'use strict';

  /* ---------- Fixed lists (match the data guide) ---------- */
  var TZ = 'America/New_York';
  var REGIONS = ['South Lake', 'West Orange', 'Orlando'];
  var TOWN_REGION = {
    'Clermont': 'South Lake', 'Minneola': 'South Lake', 'Groveland': 'South Lake',
    'Montverde': 'South Lake', 'Lake Louisa': 'South Lake',
    'Winter Garden': 'West Orange', 'Windermere': 'West Orange', 'Ocoee': 'West Orange',
    'Oakland': 'West Orange', 'Horizon West': 'West Orange', 'Gotha': 'West Orange',
    'Dr. Phillips': 'Orlando', 'Orlando': 'Orlando', 'Lake Nona': 'Orlando', 'Lake Buena Vista': 'Orlando',
    'Kissimmee': 'Orlando', 'Winter Haven': 'Orlando'
  };
  var TOWNS = Object.keys(TOWN_REGION);
  var CATEGORIES = ['Music', 'Family & Kids', 'Food & Drink', 'Festivals & Markets', 'Arts & Theater',
    'Outdoors & Fitness', 'Holiday', 'Library & Classes', 'Civic', 'Nightlife', 'Theme Parks', 'Other'];
  var DISNEY_CAT = 'Theme Parks';
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DOW_LONG = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
  var FILTER_TABS = { events: 1, calendar: 1, music: 1, disney: 1 };
  var SUB_PAGES = { 'weekly-specials': 1, library: 1, civic: 1, venues: 1, submit: 1, about: 1 };

  /* ---------- State ---------- */
  var S = {
    config: {},
    meta: {},
    events: [],
    weeklies: [],
    venues: [],
    venueBySlug: {},
    eventById: {},
    plans: [],
    route: 'events',
    filters: emptyFilters(),
    calMonth: null,
    calDay: null,
    weather: {},
    deferredInstall: null
  };

  function emptyFilters() {
    return { region: [], town: [], cat: '', date: '', free: false, kids: false, night: false, outdoor: false, q: '', venue: '' };
  }

  /* ---------- Small helpers ---------- */
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function safeUrl(u) {
    if (!u || typeof u !== 'string') return '';
    var s = u.trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (/^(mailto|tel|sms):/i.test(s)) return s;
    if (/^[\w\-./]+$/.test(s) && s.indexOf('..') === -1) return s; // relative file in this site
    return '';
  }
  function isPH(v) { return !v || /\[PLACEHOLDER/i.test(String(v)); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function store(key, val) {
    try {
      if (val === undefined) { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
    return val;
  }
  function slugOk(s) { return typeof s === 'string' && /^[a-z0-9][a-z0-9\-]*$/.test(s); }

  /* ---------- Dates (always shown in Eastern time) ---------- */
  var partsFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  var timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
  var utcDayFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
  var utcShortFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
  var utcMonthFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

  function keyOf(ms) {
    var p = {};
    partsFmt.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }
  function keyDate(key) { var a = key.split('-'); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])); }
  function addDays(key, n) { var d = keyDate(key); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dowOf(key) { return keyDate(key).getUTCDay(); }
  function todayKey() { return keyOf(Date.now()); }
  function fmtTime(ms) { return timeFmt.format(new Date(ms)).replace(':00', ''); }
  function fmtDayLong(key) {
    var t = todayKey();
    if (key === t) return 'Today · ' + utcDayFmt.format(keyDate(key));
    if (key === addDays(t, 1)) return 'Tomorrow · ' + utcDayFmt.format(keyDate(key));
    return utcDayFmt.format(keyDate(key));
  }
  function fmtDayShort(key) { return utcShortFmt.format(keyDate(key)); }
  function fmt24(hhmm) {
    if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return '';
    var a = hhmm.split(':'), h = +a[0], m = a[1];
    var ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return h + (m === '00' ? '' : ':' + m) + ' ' + ap;
  }
  function weekendRange() {
    var t = todayKey(), d = dowOf(t);
    if (d === 5) return [t, addDays(t, 2)];
    if (d === 6) return [t, addDays(t, 1)];
    if (d === 0) return [t, t];
    var fri = addDays(t, 5 - d);
    return [fri, addDays(fri, 2)];
  }
  function dateWindow(f) {
    var t = todayKey();
    if (f.date === 'today') return [t, t];
    if (f.date === 'weekend') return weekendRange();
    if (f.date === 'week') return [t, addDays(t, 6)];
    if (/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return [f.date, f.date];
    return null;
  }

  /* ---------- Event normalising ---------- */
  function normaliseEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!raw.id || !raw.title || !raw.start) return null;
    var s = Date.parse(raw.start);
    if (isNaN(s)) return null;
    var e = raw.end ? Date.parse(raw.end) : NaN;
    var allDay = raw.all_day === true;
    var ev = Object.assign({}, raw);
    ev.id = String(raw.id);
    ev.startMs = s;
    ev.startKey = keyOf(s);
    if (!isNaN(e) && e > s) {
      ev.endMs = e;
      ev.hasEnd = true;
      ev.endKey = allDay ? keyOf(e - 1) : keyOf(e);
    } else {
      ev.endMs = allDay ? s : s + 3 * 3600 * 1000;
      ev.hasEnd = false;
      ev.endKey = ev.startKey;
    }
    if (ev.endKey < ev.startKey) ev.endKey = ev.startKey;
    ev.multi = ev.endKey > ev.startKey && (allDay || ev.endMs - ev.startMs >= 20 * 3600 * 1000);
    if (!ev.multi) ev.endKey = ev.startKey;
    ev.allDay = allDay;
    if (!REGIONS.includes(ev.region)) ev.region = TOWN_REGION[ev.town] || '';
    ev.tags = Array.isArray(raw.tags) ? raw.tags.map(String) : [];
    ev.isFree = raw.is_free === true;
    return ev;
  }
  function isOver(ev) {
    if (ev.allDay || ev.multi) return ev.endKey < todayKey();
    return ev.endMs < Date.now();
  }
  function isDisney(ev) {
    if (ev.category === DISNEY_CAT || ev.category === 'Disney & Theme Parks') return true;
    var v = S.venueBySlug[ev.venue_slug];
    return !!(v && v.type === 'theme-park');
  }
  var hourFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' });
  function isDateNight(ev) {
    if (ev.tags.indexOf('date-night') !== -1) return true;
    if (ev.allDay || ev.multi) return false;
    var h = parseInt(hourFmt.format(new Date(ev.startMs)), 10);
    return h >= 17 && ['Music', 'Food & Drink', 'Arts & Theater', 'Nightlife'].indexOf(ev.category) !== -1;
  }
  function isOutdoor(ev) { return ev.category === 'Outdoors & Fitness' || ev.tags.indexOf('outdoor') !== -1; }
  function isKids(ev) { return ev.category === 'Family & Kids' || ev.tags.indexOf('kids') !== -1; }

  /* ---------- Filters <-> URL ---------- */
  function parseHash() {
    var h;
    try { h = decodeURIComponent(location.hash.replace(/^#/, '')); } catch (e) { h = ''; }
    var i = h.indexOf('?');
    var path = (i === -1 ? h : h.slice(0, i)).trim();
    var rawQ = location.hash.indexOf('?') === -1 ? '' : location.hash.slice(location.hash.indexOf('?') + 1);
    var qs = new URLSearchParams(rawQ);
    var f = emptyFilters();
    var list = function (k) { return (qs.get(k) || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); };
    f.region = list('region').filter(function (r) { return REGIONS.includes(r); });
    f.town = list('town').filter(function (t) { return TOWNS.includes(t); });
    f.cat = CATEGORIES.includes(qs.get('cat')) ? qs.get('cat') : '';
    var d = qs.get('date') || '';
    f.date = /^(today|weekend|week|\d{4}-\d{2}-\d{2})$/.test(d) ? d : '';
    f.free = qs.get('free') === '1';
    f.kids = qs.get('kids') === '1';
    f.night = qs.get('night') === '1';
    f.outdoor = qs.get('outdoor') === '1';
    f.q = (qs.get('q') || '').slice(0, 80);
    f.venue = slugOk(qs.get('venue')) ? qs.get('venue') : '';
    return { path: path || 'events', filters: f };
  }
  function filterQuery(f) {
    var p = [];
    var add = function (k, v) { p.push(k + '=' + encodeURIComponent(v)); };
    if (f.region.length) add('region', f.region.join(','));
    if (f.town.length) add('town', f.town.join(','));
    if (f.cat) add('cat', f.cat);
    if (f.date) add('date', f.date);
    if (f.free) add('free', '1');
    if (f.kids) add('kids', '1');
    if (f.night) add('night', '1');
    if (f.outdoor) add('outdoor', '1');
    if (f.q) add('q', f.q);
    if (f.venue) add('venue', f.venue);
    return p.join('&');
  }
  function writeUrl() {
    var q = filterQuery(S.filters);
    var url = '#' + S.route + (q ? '?' + q : '');
    if (location.hash !== url) history.replaceState(null, '', url);
  }
  function activeFilterCount(f) {
    return f.region.length + f.town.length + (f.cat ? 1 : 0) + (f.date ? 1 : 0) + (f.free ? 1 : 0) + (f.kids ? 1 : 0) + (f.night ? 1 : 0) + (f.outdoor ? 1 : 0) + (f.q ? 1 : 0) + (f.venue ? 1 : 0);
  }

  function applyFilters(list, f, opts) {
    opts = opts || {};
    var win = opts.ignoreDate ? null : dateWindow(f);
    var q = f.q.toLowerCase();
    return list.filter(function (ev) {
      if (isOver(ev)) return false;
      if (opts.base && !opts.base(ev)) return false;
      if (f.region.length && f.region.indexOf(ev.region) === -1) return false;
      if (f.town.length && f.town.indexOf(ev.town) === -1) return false;
      if (f.cat && !opts.lockCat && ev.category !== f.cat) return false;
      if (f.free && !ev.isFree) return false;
      if (f.kids && !isKids(ev)) return false;
      if (f.night && !isDateNight(ev)) return false;
      if (f.outdoor && !isOutdoor(ev)) return false;
      if (f.venue && ev.venue_slug !== f.venue) return false;
      if (win && !(ev.startKey <= win[1] && ev.endKey >= win[0])) return false;
      if (q) {
        var hay = [ev.title, ev.description, ev.venue_name, ev.town, ev.category, ev.tags.join(' ')].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  /* ---------- Shared bits of HTML ---------- */
  var HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';

  function whenText(ev) {
    if (ev.multi) {
      return fmtDayShort(ev.startKey) + ' – ' + fmtDayShort(ev.endKey);
    }
    var day = fmtDayShort(ev.startKey);
    if (ev.allDay) return day + ' · All day';
    var t = fmtTime(ev.startMs);
    if (ev.hasEnd) t += ' – ' + fmtTime(ev.endMs);
    return day + ' · ' + t;
  }

  function venueLink(ev) {
    var name = ev.venue_name || '';
    if (name && S.venueBySlug[ev.venue_slug]) return '<a href="#' + esc(ev.venue_slug) + '">' + esc(name) + '</a>';
    return esc(name);
  }

  function cardHTML(ev) {
    var saved = S.plans.indexOf(ev.id) !== -1;
    var src = safeUrl(ev.source_url);
    var img = safeUrl(ev.image_url);
    var pills = '<span class="pill town">' + esc(ev.town) + '</span>';
    pills += ev.isFree ? '<span class="pill free">Free</span>' : (ev.price ? '<span class="pill price">' + esc(ev.price) + '</span>' : '');
    if (ev.category) pills += '<span class="pill">' + esc(ev.category) + '</span>';
    if (isKids(ev) && ev.category !== 'Family & Kids') pills += '<span class="pill">Kids</span>';
    if (ev.tags.indexOf('outdoor') !== -1) pills += '<span class="pill">Outdoors</span>';
    if (ev.tags.indexOf('dog-friendly') !== -1) pills += '<span class="pill">Dog-friendly</span>';
    return '' +
      '<article class="card" id="ev-' + esc(ev.id) + '" data-id="' + esc(ev.id) + '">' +
        '<div class="card-top"><div class="card-main">' +
          '<div class="pills">' + pills + '</div>' +
          '<h3><a href="#' + esc(ev.id) + '">' + esc(ev.title) + '</a></h3>' +
          '<div class="when">' + esc(whenText(ev)) + '</div>' +
          (ev.venue_name ? '<div class="where">' + venueLink(ev) + '</div>' : '') +
        '</div>' +
        '<button type="button" class="heart" data-act="save" aria-pressed="' + saved + '" aria-label="' + (saved ? 'Remove from' : 'Save to') + ' My Plans: ' + esc(ev.title) + '">' + HEART_SVG + '</button>' +
        '</div>' +
        (img ? '<img class="card-img" src="' + esc(img) + '" alt="" loading="lazy" decoding="async" width="640" height="360">' : '') +
        (ev.description ? '<p class="desc">' + esc(ev.description) + '</p>' : '') +
        '<div class="actions">' +
          '<button type="button" class="btn btn-primary" data-act="cal" aria-expanded="false">Add to Calendar</button>' +
          '<a class="btn" href="' + esc(mapUrl(ev.address, ev.venue_name, ev.town)) + '" target="_blank" rel="noopener" data-track="map">Map</a>' +
          (src ? '<a class="btn" href="' + esc(src) + '" target="_blank" rel="noopener" data-track="source">Source</a>' : '') +
          '<button type="button" class="btn btn-icon" data-act="share" aria-label="Share ' + esc(ev.title) + '"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></button>' +
        '</div>' +
        '<div class="cal-menu" hidden>' +
          '<a class="btn" href="' + esc(googleCalUrl(ev)) + '" target="_blank" rel="noopener" data-track="add-to-calendar-google">Google Calendar</a>' +
          '<button type="button" class="btn" data-act="ics">iPhone / Outlook (.ics)</button>' +
        '</div>' +
      '</article>';
  }

  function mapUrl(address, venue, town) {
    var q = address || [venue, town, 'FL'].filter(Boolean).join(', ');
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  }

  function emptyHTML(msg) { return '<p class="empty">' + esc(msg) + '</p>'; }

  function talkCardHTML() {
    var c = S.config;
    return '' +
      '<aside class="talk" aria-label="Buying or selling">' +
        '<img src="' + esc(safeUrl(c.headshot) || 'img/headshot-placeholder.svg') + '" alt="' + esc(c.headshot_alt || '') + '" loading="lazy" width="54" height="54">' +
        '<div><h3>Thinking of buying or selling?</h3>' +
        '<p>Let\'s talk. No pressure, just a local who knows these neighborhoods.</p>' +
        '<div class="actions">' +
          '<button type="button" class="btn btn-primary" data-act="contact">Call / Text</button>' +
          linkOrNote(c.email ? 'mailto:' + c.email : '', 'Email', c.email, 'email') +
          linkOrNote(c.website_url, 'Website', c.website_url, 'website') +
        '</div></div>' +
      '</aside>';
  }

  function linkOrNote(href, label, raw, track) {
    if (isPH(raw)) return '<span class="btn" aria-disabled="true" title="Not set yet: edit config.json">' + esc(label) + ' <span class="placeholder-note">placeholder</span></span>';
    var u = safeUrl(href);
    if (!u) return '';
    var ext = /^https?:/i.test(u);
    return '<a class="btn" href="' + esc(u) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + ' data-track="' + esc(track) + '">' + esc(label) + '</a>';
  }

  function signupHTML() {
    var c = S.config;
    var action = c.mailchimp_form_action;
    var body;
    if (!isPH(action) && safeUrl(action)) {
      body = '<form action="' + esc(safeUrl(action)) + '" method="post" target="_blank" data-act="signup">' +
        '<label class="visually-hidden" for="mc-email">Email address</label>' +
        '<input type="email" name="EMAIL" id="mc-email" placeholder="you@example.com" autocomplete="email" required>' +
        (c.mailchimp_honeypot_name ? '<div class="hp" aria-hidden="true"><input type="text" name="' + esc(c.mailchimp_honeypot_name) + '" tabindex="-1" value=""></div>' : '') +
        '<button class="btn btn-accent" type="submit">Sign me up</button></form>';
    } else if (!isPH(c.mailchimp_signup_url) && safeUrl(c.mailchimp_signup_url)) {
      body = '<div class="actions"><a class="btn btn-accent" href="' + esc(safeUrl(c.mailchimp_signup_url)) + '" target="_blank" rel="noopener" data-track="signup">Sign me up</a></div>';
    } else {
      body = '<form data-act="signup-placeholder">' +
        '<label class="visually-hidden" for="mc-email">Email address</label>' +
        '<input type="email" id="mc-email" placeholder="you@example.com" autocomplete="email">' +
        '<button class="btn btn-accent" type="submit">Sign me up</button></form>' +
        '<p class="placeholder-note">Placeholder: add your Mailchimp form action URL or signup URL in config.json.</p>';
    }
    var head = isPH(c.signup_heading) ? 'Get my monthly newsletter' : c.signup_heading;
    var sub = isPH(c.signup_subtext) ? 'Once a month, straight to your inbox. Unsubscribe any time.' : c.signup_subtext;
    var brand = isPH(c.newsletter_name) ? '' : (c.newsletter_name || '');
    if (brand) body = '<div class="signup-row">' + body + '<span class="signup-brand" aria-hidden="true">' + esc(brand) + '</span></div>';
    return '<section class="signup' + (brand ? ' has-brand' : '') + '" aria-labelledby="signup-h">' +
      '<h2 id="signup-h">' + esc(head) + (brand ? '<span class="visually-hidden">: ' + esc(brand) + '</span>' : '') + '</h2>' +
      '<p class="muted small">' + esc(sub) + '</p>' + body + '</section>';
  }

  /* ---------- Filter bar ---------- */
  var ICON = {
    weekend: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
    kids: '<circle cx="12" cy="5" r="2.2"/><path d="M12 8v7M7 10.5l5-1.5 5 1.5M9 21l3-6 3 6"/>',
    night: '<path d="M8 3h8l-1 6a3 3 0 0 1-6 0zM12 12v8M8.5 21h7"/>',
    free: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
    outdoor: '<path d="M12 21V10M12 10c-1-4-5-5-8-4 3 0 5 2 6 4M12 10c1-4 5-5 8-4-3 0-5 2-6 4M12 10c-3-2-6-1-7 1M12 10c3-2 6-1 7 1M5 21h14"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    food: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2 1-3 4-3 7h3"/>',
    arts: '<path d="M12 3l2.6 5.6 6 .6-4.5 4 1.3 6L12 16.3 6.6 19.2l1.3-6-4.5-4 6-.6z"/>',
    holiday: '<path d="M4 10h16v11H4zM2 7h20v3H2zM12 7v14M12 7c-2-4-6-4-6-1s4 1 6 1c2 0 6 2 6-1s-4-3-6 1"/>',
    market: '<path d="M3 9l2-5h14l2 5M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 13v8h14v-8"/>',
    library: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
    pin: '<path d="M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>'
  };
  function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico">' + (ICON[name] || '') + '</svg>'; }

  function filterBarHTML(tab) {
    var f = S.filters;
    var chip = function (key, val, label, pressed, ico, cls) {
      return '<button type="button" class="chip' + (cls ? ' ' + cls : '') + '" data-f="' + key + '" data-v="' + esc(val) + '" aria-pressed="' + (pressed ? 'true' : 'false') + '">' + (ico ? icon(ico) : '') + '<span>' + esc(label) + '</span></button>';
    };
    var cal = tab === 'calendar';
    var quick = (cal ? '' : chip('date', 'weekend', 'This Weekend', f.date === 'weekend', 'weekend', 'q')) +
      chip('kids', '1', 'Kids & family', f.kids, 'kids', 'q') +
      chip('night', '1', 'Date night', f.night, 'night', 'q') +
      chip('free', '1', 'Free', f.free, 'free', 'q') +
      chip('outdoor', '1', 'Outdoors', f.outdoor, 'outdoor', 'q');
    var showCat = tab === 'events' || tab === 'calendar';
    var catChips = showCat ? [['Music', 'Live music', 'music'], ['Food & Drink', 'Food & drink', 'food'], ['Arts & Theater', 'Arts & theater', 'arts'],
      ['Festivals & Markets', 'Markets & festivals', 'market'], ['Holiday', 'Holiday', 'holiday'], ['Library & Classes', 'Library', 'library']]
      .map(function (c) { return chip('cat', c[0], c[1], f.cat === c[0], c[2]); }).join('') : '';
    var regions = REGIONS.map(function (r) { return chip('region', r, r, f.region.indexOf(r) !== -1, 'pin'); }).join('');
    var townList = TOWNS.filter(function (t) { return !f.region.length || f.region.indexOf(TOWN_REGION[t]) !== -1; });
    var towns = townList.map(function (t) { return chip('town', t, t, f.town.indexOf(t) !== -1); }).join('');
    var cats = '<option value="">All categories</option>' + CATEGORIES.map(function (c) {
      return '<option' + (c === f.cat ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var picked = /^\d{4}-/.test(f.date) ? f.date : '';
    var openMore = f.town.length || (showCat && f.cat && !catChips.match('data-v="' + esc(f.cat) + '"'));
    return '' +
      '<div class="filters" role="search">' +
        '<div class="search-row"><label class="visually-hidden" for="q">Search events</label>' +
        '<input type="search" id="q" placeholder="Search events, venues, towns" value="' + esc(f.q) + '" autocomplete="off" enterkeyhint="search"></div>' +
        '<div class="chip-row" role="group" aria-label="Quick filters">' + quick + '</div>' +
        '<div class="chip-row" role="group" aria-label="Category and region">' + catChips + regions + '</div>' +
        '<details class="filter-more"' + (openMore ? ' open' : '') + '><summary>More: towns' + (showCat ? ', all categories' : '') + (cal ? '' : ', pick a date') + ' ▾</summary>' +
          '<div class="chip-row" role="group" aria-label="Town">' + towns + '</div>' +
          '<div class="filter-grid">' +
            (showCat ? '<label>Category<select id="f-cat">' + cats + '</select></label>' : '') +
            (cal ? '' : '<label>Pick a date<input type="date" id="f-date" value="' + esc(picked) + '"></label>') +
          '</div>' +
        '</details>' +
        '<p class="filter-summary" id="f-summary"></p>' +
      '</div>';
  }

  /* ---------- Running day strip ---------- */
  function tabOpts(tab) {
    if (tab === 'music') return { base: function (ev) { return ev.category === 'Music'; }, lockCat: true };
    if (tab === 'disney') return { base: isDisney, lockCat: true };
    return {};
  }
  function stripHTML() { return '<section class="daystrip" id="daystrip" aria-label="Pick a day"></section>'; }
  function renderStrip() {
    var el = $('#daystrip'); if (!el) return;
    var o = tabOpts(S.route);
    var list = applyFilters(S.events, S.filters, { ignoreDate: true, base: o.base, lockCat: o.lockCat });
    var t = todayKey(), html = '', sel = S.filters.date;
    for (var i = 0; i < 14; i++) {
      var k = addDays(t, i), c = 0;
      for (var j = 0; j < list.length; j++) if (list[j].startKey <= k && list[j].endKey >= k) c++;
      var d = keyDate(k);
      var dow = i === 0 ? 'Today' : DOW[d.getUTCDay()];
      var on = sel === k || (i === 0 && sel === 'today');
      html += '<button type="button" class="daycard' + (on ? ' on' : '') + (d.getUTCDay() === 0 || d.getUTCDay() === 6 ? ' wkend' : '') + '" data-f="date" data-v="' + k + '" aria-pressed="' + on + '" aria-label="' + esc(fmtDayLong(k) + ': ' + c + ' event' + (c === 1 ? '' : 's')) + '">' +
        '<span class="dc-dow">' + esc(dow) + '</span><span class="dc-num">' + d.getUTCDate() + '</span>' +
        '<span class="dc-count">' + c + '</span><span class="dc-wx" data-wxt="' + k + '">' + esc(S.weather[k] ? S.weather[k].temp + '°' : '') + '</span></button>';
    }
    el.innerHTML = '<div class="strip-head"><h2 class="display">Every day</h2><span class="muted">' + list.length + ' coming up</span></div><div class="strip-row">' + html + '</div>';
    var onEl = $('.daycard.on', el);
    if (onEl && onEl.scrollIntoView) { var row = $('.strip-row', el); row.scrollLeft = Math.max(0, onEl.offsetLeft - 16); }
  }

  function updateSummary(count, noun) {
    var el = $('#f-summary');
    if (!el) return;
    var n = activeFilterCount(S.filters);
    el.innerHTML = esc(count + ' ' + noun + (count === 1 ? '' : 's')) +
      (n ? ' · <button type="button" class="linkish" data-act="clear">Clear filters (' + n + ')</button>' : '');
  }

  /* ---------- Grouped list of events ---------- */
  function groupedHTML(list, opts) {
    opts = opts || {};
    if (!list.length) return emptyHTML(opts.empty || 'Nothing matches those filters. Try clearing one.');
    var win = dateWindow(S.filters);
    var t = todayKey();
    var cut = win ? win[0] : t;
    var ongoing = [], byDay = {}, days = [];
    list.slice().sort(function (a, b) { return a.startMs - b.startMs || a.title.localeCompare(b.title); }).forEach(function (ev) {
      if (ev.multi && ev.startKey <= cut) { ongoing.push(ev); return; }
      var k = ev.startKey < cut ? cut : ev.startKey;
      if (!byDay[k]) { byDay[k] = []; days.push(k); }
      byDay[k].push(ev);
    });
    var html = '', n = 0;
    var talkAt = opts.talkAfter || 0;
    var perDay = opts.perDay || 0;
    var push = function (ev) {
      html += cardHTML(ev); n++;
      if (talkAt && n === talkAt) html += talkCardHTML();
    };
    // Show the first few per day (Chris' Picks first, then by time); the rest sit behind "Show more".
    var pushGroup = function (evs, label) {
      if (!perDay || evs.length <= perDay + 1) { evs.forEach(push); return; }
      evs = evs.slice().sort(function (a, b) { return (b.featured === true) - (a.featured === true) || (!!(a.all_day || a.multi)) - (!!(b.all_day || b.multi)) || a.startMs - b.startMs || a.title.localeCompare(b.title); });
      evs.slice(0, perDay).forEach(push);
      var rest = evs.slice(perDay);
      html += '<div class="day-more" hidden>';
      rest.forEach(function (ev) { html += cardHTML(ev); });
      html += '</div><button type="button" class="btn show-more" data-more aria-expanded="false">Show ' + rest.length + ' more' + (label ? ' ' + esc(label) : '') + ' <span aria-hidden="true">\u25be</span></button>';
    };
    var ongoingBlock = function () {
      if (!ongoing.length) return;
      ongoing.sort(function (a, b) { return a.endKey < b.endKey ? -1 : 1; });
      html += '<div class="day-head"><h2>' + esc(opts.ongoingLabel || 'Also running this week') + '</h2></div>';
      pushGroup(ongoing, '');
    };
    // Long-running items (festivals, seasonal events) go last on Events so
    // they don't push this week's dated events down; first on Disney/Plans.
    if (opts.ongoingFirst) ongoingBlock();
    var signupDone = !opts.signupAfterDays;
    days.sort().forEach(function (k, i) {
      if (!signupDone && i === opts.signupAfterDays) { html += signupHTML(); signupDone = true; }
      html += '<div class="day-head"><h2>' + esc(fmtDayLong(k)) + '</h2><span class="wx" data-wx="' + k + '">' + esc(wxText(k)) + '</span></div>';
      pushGroup(byDay[k], k === t ? 'today' : 'on ' + fmtDayShort(k));
    });
    if (!signupDone && n > 0) html += signupHTML();
    if (!opts.ongoingFirst) ongoingBlock();
    if (talkAt && n < talkAt && n > 0) html += talkCardHTML();
    return html;
  }

  /* ---------- Views ---------- */
  function viewEvents() {
    var noFilters = activeFilterCount(S.filters) === 0;
    var html = (noFilters ? tipHTML() : '') + stripHTML() + filterBarHTML('events');
    if (noFilters) html += weekendHTML();
    html += '<div id="results"></div>';
    if (!noFilters) html += signupHTML();
    return { html: html, after: renderEventsResults };
  }
  function renderEventsResults() {
    var list = applyFilters(S.events, S.filters);
    var el = $('#results'); if (!el) return;
    if (!S.events.length) { el.innerHTML = emptyHTML('No events yet, check back Thursday.'); updateSummary(0, 'event'); return; }
    el.innerHTML = groupedHTML(list, { talkAfter: S.config.lets_talk_after || 14, signupAfterDays: activeFilterCount(S.filters) === 0 ? 2 : 0, perDay: S.filters.q ? 0 : (S.config.events_per_day || 4) });
    updateSummary(list.length, 'event');
  }

  function firstName() { return String(S.config.agent_name || '').trim().split(/\s+/)[0] || ''; }
  function tipHTML() {
    var tip = S.meta.local_tip;
    if (!tip || typeof tip !== 'string') return '';
    var who = firstName();
    var img = S.config.headshot && !isPH(S.config.headshot) ? S.config.headshot : 'img/headshot-placeholder.svg';
    return '<section class="local-tip" aria-label="Local tip"><img src="' + esc(img) + '" alt="" width="52" height="52">' +
      '<div><span class="lbl">Local tip' + (who ? ' from ' + esc(who) : '') + '</span><p>' + esc(tip) + '</p></div></section>';
  }
  function weekendHTML() {
    var w = weekendRange();
    var feat = S.events.filter(function (ev) { return ev.featured === true && !isOver(ev) && ev.startKey <= w[1] && ev.endKey >= w[0]; })
      .sort(function (a, b) { return a.startMs - b.startMs; });
    var note = S.meta.weekend_note;
    if (!feat.length && !note) return '';
    var minis = feat.map(function (ev) {
      return '<a class="mini" href="#' + esc(ev.id) + '"><span class="m">' + esc(whenText(ev)) + '</span>' +
        '<span class="t">' + esc(ev.title) + '</span><span class="m">' + esc([ev.venue_name, ev.town].filter(Boolean).join(' · ')) + '</span></a>';
    }).join('');
    var who = firstName();
    var title = S.config.picks_title || (who ? who + '\u2019s Picks' : 'This Weekend');
    return '<section class="weekend" aria-labelledby="wk-h"><span class="kicker">This weekend</span><h2 id="wk-h">' + esc(title) + '</h2>' +
      (note ? '<p class="note">' + esc(note) + '</p>' : '') +
      (minis ? '<div class="hscroll">' + minis + '</div>' : '') + '</section>';
  }

  function viewMusic() {
    var html = '<h1 class="visually-hidden">Live music</h1>' + stripHTML() + filterBarHTML('music');
    // Top music venues as chips
    var counts = {};
    S.events.forEach(function (ev) { if (ev.category === 'Music' && !isOver(ev) && ev.venue_slug) counts[ev.venue_slug] = (counts[ev.venue_slug] || 0) + 1; });
    S.weeklies.forEach(function (w) { if (w.active !== false && w.category === 'Music' && w.venue_slug) counts[w.venue_slug] = (counts[w.venue_slug] || 0) + 1; });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 10);
    if (top.length) {
      html += '<div class="chip-row" role="group" aria-label="Top music venues">' + top.map(function (slug) {
        var v = S.venueBySlug[slug];
        var name = v ? v.name : slug;
        return '<button type="button" class="chip" data-f="venue" data-v="' + esc(slug) + '" aria-pressed="' + (S.filters.venue === slug) + '">' + esc(name) + '</button>';
      }).join('') + '</div>';
    }
    html += '<div id="results"></div>';
    var mw = S.weeklies.filter(function (w) { return w.active !== false && w.category === 'Music'; });
    if (mw.length) html += '<section class="panel"><h2>Live music every week</h2>' + weekliesListHTML(mw) + '</section>';
    return { html: html, after: function () {
      var list = applyFilters(S.events, S.filters, { base: function (ev) { return ev.category === 'Music'; }, lockCat: true });
      var el = $('#results'); if (!el) return;
      el.innerHTML = groupedHTML(list, { empty: 'No live music listed for those filters yet. Check the weekly music nights below.' });
      updateSummary(list.length, 'show');
    } };
  }

  function viewDisney() {
    var html = '<h1>Central Florida Theme Parks</h1>' +
      '<p class="muted">Seasonal festivals, after-hours parties and special events at Walt Disney World, Universal Orlando, SeaWorld, LEGOLAND Florida, Gatorland, Fun Spot and more. Always confirm dates and tickets on the park\'s own site.</p>' +
      stripHTML() + filterBarHTML('disney') + '<div id="results"></div>';
    var links = (S.config.theme_park_links || []).filter(function (l) { return l && safeUrl(l.url); });
    if (links.length) {
      html += '<section class="panel"><h2>Official planning links</h2><ul class="list">' + links.map(function (l) {
        return '<li><a class="row" href="' + esc(safeUrl(l.url)) + '" target="_blank" rel="noopener"><span>' + esc(l.label) + '</span><span class="chev" aria-hidden="true">↗</span></a></li>';
      }).join('') + '</ul></section>';
    }
    return { html: html, after: function () {
      var list = applyFilters(S.events, S.filters, { base: isDisney, lockCat: true });
      var el = $('#results'); if (!el) return;
      el.innerHTML = groupedHTML(list, { ongoingFirst: true, ongoingLabel: 'Running now & seasonal', empty: 'No theme park events listed right now. The official links below have the full seasonal calendars.' });
      updateSummary(list.length, 'event');
    } };
  }

  function viewCalendar() {
    var t = todayKey();
    if (!S.calMonth) S.calMonth = t.slice(0, 7);
    if (!S.calDay) S.calDay = t;
    var html = '<h1 class="visually-hidden">Calendar</h1>' + filterBarHTML('calendar') + '<div id="cal"></div><div id="results"></div>';
    return { html: html, after: renderCalendar };
  }
  function renderCalendar() {
    var list = applyFilters(S.events, S.filters, { ignoreDate: true });
    var first = S.calMonth + '-01';
    var start = addDays(first, -dowOf(first));
    var counts = {};
    list.forEach(function (ev) {
      var k = ev.startKey, guard = 0;
      while (k <= ev.endKey && guard < 120) { counts[k] = (counts[k] || 0) + 1; k = addDays(k, 1); guard++; }
    });
    var t = todayKey();
    var cells = DOW.map(function (d) { return '<div class="cal-dow" aria-hidden="true">' + d.charAt(0) + '</div>'; }).join('');
    for (var i = 0; i < 42; i++) {
      var k = addDays(start, i);
      var out = k.slice(0, 7) !== S.calMonth;
      if (i === 35 && out) break;
      var c = counts[k] || 0;
      cells += '<button type="button" class="cal-day' + (out ? ' out' : '') + (k === t ? ' today' : '') + '" data-day="' + k + '" aria-pressed="' + (k === S.calDay) + '" aria-label="' + esc(fmtDayLong(k) + ', ' + c + ' event' + (c === 1 ? '' : 's')) + '">' +
        '<span>' + (+k.slice(8)) + '</span><span class="dots" aria-hidden="true">' + (c ? (c > 9 ? '9+' : c) : '') + '</span></button>';
    }
    $('#cal').innerHTML = '<div class="cal-head"><button type="button" class="btn" data-act="cal-prev" aria-label="Previous month">‹</button>' +
      '<h2>' + esc(utcMonthFmt.format(keyDate(first))) + '</h2>' +
      '<button type="button" class="btn" data-act="cal-next" aria-label="Next month">›</button></div>' +
      '<div class="cal-grid">' + cells + '</div>';
    var day = S.calDay;
    var dayList = list.filter(function (ev) { return ev.startKey <= day && ev.endKey >= day; })
      .sort(function (a, b) { return (a.multi - b.multi) || a.startMs - b.startMs; });
    $('#results').innerHTML = '<div class="day-head"><h2>' + esc(fmtDayLong(day)) + '</h2><span class="wx" data-wx="' + day + '">' + esc(wxText(day)) + '</span></div>' +
      (dayList.length ? dayList.map(cardHTML).join('') : emptyHTML(S.events.length ? 'Nothing listed for this day yet.' : 'No events yet, check back Thursday.'));
    updateSummary(dayList.length, 'event');
  }

  function viewPlans() {
    var saved = S.plans.map(function (id) { return S.eventById[id]; }).filter(function (ev) { return ev && !isOver(ev); });
    if (saved.length !== S.plans.length) { S.plans = saved.map(function (ev) { return ev.id; }); store('plans', S.plans); }
    var html = '<h1>My Plans</h1><p class="muted">Tap the heart on any event to save it here. Your plans stay on this device, no login needed.</p>';
    html += saved.length ? groupedHTML(saved, { ongoingFirst: true, ongoingLabel: 'Running now' }) : emptyHTML('No plans yet. Browse Events and tap ♥ on anything that looks fun.');
    if (saved.length) html += '<div class="actions"><button type="button" class="btn" data-act="share-plans">Share my plans</button></div>';
    return { html: html };
  }

  function viewMore() {
    var row = function (href, label, sub) {
      return '<li><a class="row" href="' + href + '"><span>' + esc(label) + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</span><span class="chev" aria-hidden="true">›</span></a></li>';
    };
    var theme = store('theme') || 'auto';
    var html = '<h1>More</h1><ul class="list">' +
      row('#weekly-specials', 'Weekly Specials', 'Trivia, live music nights, farmers markets') +
      row('#library', 'Library', 'Story times, classes and clubs') +
      row('#civic', 'City & Civic', 'Council meetings and city events') +
      row('#venues', 'Venue Directory', 'Parks, breweries, theaters and more') +
      row('#submit', 'Submit an Event', 'Know something we missed?') +
      row('#about', 'About Chris', 'The neighbor behind this guide') +
      '<li><button type="button" class="row linkish" style="width:100%;text-align:left;text-decoration:none;color:inherit" data-act="share-site"><span>Share this site<span class="sub">Send it to a friend or neighbor</span></span><span class="chev" aria-hidden="true">›</span></button></li>' +
      '</ul>' + talkCardHTML() + signupHTML() +
      '<section class="panel"><h2>Appearance</h2><div class="chip-row" role="group" aria-label="Theme">' +
      ['auto', 'light', 'dark'].map(function (m) {
        return '<button type="button" class="chip" data-act="theme" data-v="' + m + '" aria-pressed="' + (theme === m) + '">' + (m === 'auto' ? 'Match my phone' : m.charAt(0).toUpperCase() + m.slice(1)) + '</button>';
      }).join('') + '</div></section>';
    return { html: html };
  }

  function weekliesListHTML(list) {
    var order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var todayDow = DOW[dowOf(todayKey())];
    var startIdx = order.indexOf(todayDow);
    var rotated = order.slice(startIdx).concat(order.slice(0, startIdx));
    var html = '';
    rotated.forEach(function (d) {
      var items = list.filter(function (w) { return w.day_of_week === d; })
        .sort(function (a, b) { return (a.start_time || '').localeCompare(b.start_time || ''); });
      if (!items.length) return;
      html += '<h3 style="margin-top:12px">' + esc(DOW_LONG[d]) + (d === todayDow ? ' (today)' : '') + 's</h3>';
      items.forEach(function (w) {
        var v = S.venueBySlug[w.venue_slug];
        var time = [fmt24(w.start_time), fmt24(w.end_time)].filter(Boolean).join(' – ');
        var src = safeUrl(w.source_url);
        html += '<div class="weekly"><div class="pills"><span class="pill town">' + esc(w.town) + '</span>' +
          (w.is_free ? '<span class="pill free">Free</span>' : (w.price ? '<span class="pill price">' + esc(w.price) + '</span>' : '')) +
          (w.category ? '<span class="pill">' + esc(w.category) + '</span>' : '') + '</div>' +
          '<div class="t">' + esc(w.title) + '</div>' +
          '<div class="small muted">' + esc(time) + (w.venue_name ? ' · ' : '') + (v ? '<a href="#' + esc(w.venue_slug) + '">' + esc(w.venue_name) + '</a>' : esc(w.venue_name || '')) + '</div>' +
          (w.notes ? '<div class="small">' + esc(w.notes) + '</div>' : '') +
          (src ? '<div class="small"><a href="' + esc(src) + '" target="_blank" rel="noopener">Source</a></div>' : '') + '</div>';
      });
    });
    return html || emptyHTML('No weekly specials listed yet.');
  }

  function viewWeeklies() {
    var f = S.filters;
    var list = S.weeklies.filter(function (w) {
      if (w.active === false) return false;
      if (f.region.length && f.region.indexOf(w.region || TOWN_REGION[w.town]) === -1) return false;
      return true;
    });
    var chips = REGIONS.map(function (r) {
      return '<button type="button" class="chip" data-f="region" data-v="' + esc(r) + '" aria-pressed="' + (f.region.indexOf(r) !== -1) + '">' + esc(r) + '</button>';
    }).join('');
    return { html: '<p><a href="#more">‹ More</a></p><h1>Weekly Specials</h1><p class="muted">Recurring trivia, music nights, markets and deals. Specials change, so check the source before you go.</p>' +
      '<div class="chip-row" role="group" aria-label="Region">' + chips + '</div>' + weekliesListHTML(list) };
  }

  function viewCategoryPage(title, cat, intro, weeklyCat) {
    var list = applyFilters(S.events, emptyFilters(), { base: function (ev) { return ev.category === cat; } });
    var html = '<p><a href="#more">‹ More</a></p><h1>' + esc(title) + '</h1><p class="muted">' + esc(intro) + '</p>' +
      groupedHTML(list, { empty: 'Nothing listed right now. Check back Thursday.' });
    var wk = S.weeklies.filter(function (w) { return w.active !== false && w.category === weeklyCat; });
    if (wk.length) html += '<section class="panel"><h2>Every week</h2>' + weekliesListHTML(wk) + '</section>';
    return { html: html };
  }

  function viewVenues() {
    return { html: '<p><a href="#more">‹ More</a></p><h1>Venue Directory</h1>' +
      '<div class="search-row"><label class="visually-hidden" for="vq">Search venues</label><input type="search" id="vq" placeholder="Search venues"></div>' +
      '<div id="venue-list"></div>', after: function () { renderVenueList(''); } };
  }
  function renderVenueList(q) {
    q = (q || '').toLowerCase();
    var html = '';
    REGIONS.forEach(function (r) {
      var vs = S.venues.filter(function (v) {
        return (v.region || TOWN_REGION[v.town]) === r && (!q || [v.name, v.town, v.type].join(' ').toLowerCase().indexOf(q) !== -1);
      }).sort(function (a, b) { return (a.town + a.name).localeCompare(b.town + b.name); });
      if (!vs.length) return;
      html += '<h2 style="margin-top:16px">' + esc(r) + '</h2><ul class="list">' + vs.map(function (v) {
        return '<li><a class="row" href="#' + esc(v.slug) + '"><span>' + esc(v.name) + '<span class="sub">' + esc([v.town, v.type].filter(Boolean).join(' · ')) + '</span></span><span class="chev" aria-hidden="true">›</span></a></li>';
      }).join('') + '</ul>';
    });
    var el = $('#venue-list');
    if (el) el.innerHTML = html || emptyHTML(S.venues.length ? 'No venues match.' : 'No venues listed yet.');
  }

  function viewVenue(v) {
    var evs = S.events.filter(function (ev) { return ev.venue_slug === v.slug && !isOver(ev); });
    var wk = S.weeklies.filter(function (w) { return w.venue_slug === v.slug && w.active !== false; });
    var site = safeUrl(v.website), evUrl = safeUrl(v.events_url);
    var html = '<p><a href="#venues">‹ All venues</a></p>' +
      '<h1>' + esc(v.name) + '</h1>' +
      '<div class="pills"><span class="pill town">' + esc(v.town) + '</span>' + (v.type ? '<span class="pill">' + esc(v.type) + '</span>' : '') + '</div>' +
      (v.address ? '<p style="margin-top:8px">' + esc(v.address) + '</p>' : '') +
      (v.notes ? '<p class="muted">' + esc(v.notes) + '</p>' : '') +
      '<div class="actions">' +
        '<a class="btn btn-primary" href="' + esc(mapUrl(v.address, v.name, v.town)) + '" target="_blank" rel="noopener" data-track="map">Map</a>' +
        (site ? '<a class="btn" href="' + esc(site) + '" target="_blank" rel="noopener">Website</a>' : '') +
        (evUrl ? '<a class="btn" href="' + esc(evUrl) + '" target="_blank" rel="noopener">Their events page</a>' : '') +
        '<button type="button" class="btn" data-act="share-venue" data-slug="' + esc(v.slug) + '">Share</button>' +
      '</div>' +
      '<h2 style="margin-top:18px">Upcoming here</h2>' + groupedHTML(evs, { empty: 'Nothing on the calendar here this week.' });
    if (wk.length) html += '<section class="panel"><h2>Weekly specials here</h2>' + weekliesListHTML(wk) + '</section>';
    return { html: html, title: v.name };
  }

  function viewEvent(ev) {
    var html = '<p><a href="#events">‹ All events</a></p>' + cardHTML(ev);
    if (isOver(ev)) html = '<p class="placeholder-note">This event has already happened.</p>' + html;
    var more = S.events.filter(function (x) { return x.id !== ev.id && x.venue_slug && x.venue_slug === ev.venue_slug && !isOver(x); }).slice(0, 3);
    if (more.length) html += '<h2 style="margin-top:16px">More at ' + esc(ev.venue_name) + '</h2>' + more.map(cardHTML).join('');
    html += talkCardHTML();
    return { html: html, title: ev.title };
  }

  function viewSubmit() {
    var c = S.config;
    var mail = !isPH(c.email) ? 'mailto:' + c.email + '?subject=' + encodeURIComponent('Event for the guide') +
      '&body=' + encodeURIComponent('Event name:\nDate and time:\nPlace:\nLink:\n') : '';
    return { html: '<p><a href="#more">‹ More</a></p><h1>Submit an Event</h1>' +
      '<p>Know about something happening in South Lake, West Orange or nearby Orlando? Send the link and the basics (name, date, time, place). Community events, school fundraisers and small-business happenings are all welcome.</p>' +
      '<div class="actions">' + (mail ? '<a class="btn btn-primary" href="' + esc(mail) + '" data-track="submit-email">Email the details</a>' : linkOrNote('', 'Email the details', c.email, 'submit-email')) +
      '<button type="button" class="btn" data-act="contact">Text the details</button></div>' +
      '<p class="muted small" style="margin-top:12px">Events are reviewed before they\'re added. The guide updates every Thursday.</p>' };
  }

  function viewAbout() {
    var c = S.config;
    var fb = linkOrNote(c.facebook_url, 'Facebook: Chris Chuck Realtor', c.facebook_url, 'facebook');
    var pod = safeUrl(c.podcast_url) ? '<a class="btn" href="' + esc(safeUrl(c.podcast_url)) + '" target="_blank" rel="noopener" data-track="podcast">' + esc(c.podcast_name || 'Podcast') + '</a>' : '';
    return { html: '<p><a href="#more">‹ More</a></p><h1>About Chris</h1>' +
      '<div class="about"><img src="' + esc(safeUrl(c.headshot) || 'img/headshot-placeholder.svg') + '" alt="' + esc(c.headshot_alt || '') + '" width="84" height="84">' +
      '<div><p><strong>' + esc(c.agent_name || '') + '</strong>, ' + esc(c.agent_title || '') + '</p>' +
      (isPH(c.bio) ? '<p class="placeholder-note">' + esc(c.bio || '[PLACEHOLDER: short bio]') + '</p>' : '<p>' + esc(c.bio) + '</p>') + '</div></div>' +
      '<p>This guide is a free weekly resource for neighbors, friends and past clients. No ads, no sign-up required. Just a quick way to find something fun to do this weekend.</p>' +
      '<div class="actions">' + fb + pod + '</div>' + talkCardHTML() };
  }

  /* ---------- Router ---------- */
  var VIEWS = {
    events: viewEvents, calendar: viewCalendar, music: viewMusic, disney: viewDisney, plans: viewPlans, more: viewMore,
    'weekly-specials': viewWeeklies,
    library: function () { return viewCategoryPage('Library', 'Library & Classes', 'Story times, classes, clubs and workshops at local library branches.', 'Library & Classes'); },
    civic: function () { return viewCategoryPage('City & Civic', 'Civic', 'City meetings, town halls and community events from local governments.', 'Civic'); },
    venues: viewVenues, submit: viewSubmit, about: viewAbout
  };

  function route(opts) {
    opts = opts || {};
    var parsed = parseHash();
    var path = parsed.path;
    var tab, result;
    S.filters = parsed.filters;
    if (VIEWS[path]) {
      S.route = path;
      tab = SUB_PAGES[path] ? 'more' : path;
      result = VIEWS[path]();
    } else if (S.eventById[path]) {
      S.route = path; tab = 'events'; result = viewEvent(S.eventById[path]);
    } else if (S.venueBySlug[path]) {
      S.route = path; tab = 'more'; result = viewVenue(S.venueBySlug[path]);
    } else if (path.indexOf('ev-') === 0 && S.eventById[path.slice(3)]) {
      S.route = path.slice(3); tab = 'events'; result = viewEvent(S.eventById[S.route]);
    } else {
      S.route = 'events'; tab = 'events'; result = viewEvents();
      if (path && path !== 'events') toast('That event or page isn\'t listed anymore.');
    }
    $all('.tabs a').forEach(function (a) {
      if (a.getAttribute('data-tab') === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    // Tabs keep the current filters when you switch between filterable tabs
    if (FILTER_TABS[tab]) {
      var q = filterQuery(S.filters);
      $all('.tabs a').forEach(function (a) {
        var t = a.getAttribute('data-tab');
        a.setAttribute('href', '#' + t + (FILTER_TABS[t] && q ? '?' + q : ''));
      });
    }
    var view = $('#view');
    view.innerHTML = result.html;
    if (result.after) result.after();
    renderStrip();
    document.title = (result.title ? result.title + ' | ' : '') + (S.config.site_name || document.title);
    if (!opts.keepScroll) window.scrollTo(0, 0);
    track('pageview');
  }

  function rerenderResults() {
    writeUrl();
    var r = S.route;
    var wk = $('.weekend');
    if (wk && activeFilterCount(S.filters)) wk.remove();
    renderStrip();
    if (r === 'calendar') renderCalendar();
    else if (r === 'weekly-specials') route({ keepScroll: true });
    else if (VIEWS[r] && FILTER_TABS[r]) {
      var res = VIEWS[r]();
      if (res.after) res.after();
    }
    // refresh tab hrefs so filters carry across
    var q = filterQuery(S.filters);
    $all('.tabs a').forEach(function (a) {
      var t = a.getAttribute('data-tab');
      a.setAttribute('href', '#' + t + (FILTER_TABS[t] && q ? '?' + q : ''));
    });
  }

  function refreshFilterBar() {
    // Re-draw chips/selects without touching the search box (keeps the keyboard open)
    var bar = $('.filters'); if (!bar) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = filterBarHTML(S.route);
    var fresh = tmp.firstChild;
    var oldQ = $('#q', bar), newQ = $('#q', fresh);
    if (oldQ && newQ) newQ.parentNode.replaceChild(oldQ, newQ);
    var wasOpen = $('details', bar) && $('details', bar).open;
    bar.parentNode.replaceChild(fresh, bar);
    if (wasOpen && $('details', fresh)) $('details', fresh).open = true;
    // keep the "This Weekend" block only when no filters are on
    var wk = $('.weekend');
    if (wk && activeFilterCount(S.filters)) wk.remove();
  }

  /* ---------- Calendar links ---------- */
  function utcStamp(ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function evDetails(ev) {
    return [ev.description, ev.source_url ? 'Details: ' + ev.source_url : '', 'Found on ' + (S.config.site_name || 'the local guide')].filter(Boolean).join('\n\n');
  }
  function evLocation(ev) { return [ev.venue_name, ev.address].filter(Boolean).join(', '); }
  function googleCalUrl(ev) {
    var dates;
    if (ev.allDay) dates = ev.startKey.replace(/-/g, '') + '/' + addDays(ev.endKey, 1).replace(/-/g, '');
    else dates = utcStamp(ev.startMs) + '/' + utcStamp(ev.hasEnd ? ev.endMs : ev.startMs + 2 * 3600 * 1000);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(ev.title) +
      '&dates=' + dates +
      '&ctz=' + encodeURIComponent(TZ) +
      '&details=' + encodeURIComponent(evDetails(ev)) +
      '&location=' + encodeURIComponent(evLocation(ev));
  }
  function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function icsFold(line) {
    var out = [], s = line;
    while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); }
    out.push(s);
    return out.join('\r\n');
  }
  function downloadIcs(ev) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Local Event Guide//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT', 'UID:' + ev.id + '@local-event-guide', 'DTSTAMP:' + utcStamp(Date.now())];
    if (ev.allDay) {
      lines.push('DTSTART;VALUE=DATE:' + ev.startKey.replace(/-/g, ''));
      lines.push('DTEND;VALUE=DATE:' + addDays(ev.endKey, 1).replace(/-/g, ''));
    } else {
      lines.push('DTSTART:' + utcStamp(ev.startMs));
      lines.push('DTEND:' + utcStamp(ev.hasEnd ? ev.endMs : ev.startMs + 2 * 3600 * 1000));
    }
    lines.push('SUMMARY:' + icsEscape(ev.title));
    if (evLocation(ev)) lines.push('LOCATION:' + icsEscape(evLocation(ev)));
    lines.push('DESCRIPTION:' + icsEscape(evDetails(ev)));
    if (safeUrl(ev.source_url)) lines.push('URL:' + ev.source_url);
    lines.push('END:VEVENT', 'END:VCALENDAR');
    var text = lines.map(icsFold).join('\r\n') + '\r\n';
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = ev.id.replace(/[^a-z0-9\-]/gi, '').slice(0, 60) + '.ics';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
    track('add-to-calendar-ics');
  }

  /* ---------- Sharing ---------- */
  function baseUrl() { return location.href.split('#')[0]; }
  function share(title, url) {
    if (navigator.share) {
      navigator.share({ title: title, url: url }).catch(function () {});
      track('share');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }, function () { toast(url); });
    } else {
      toast(url);
    }
    track('share');
  }

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ---------- Plans ---------- */
  function toggleSave(id, btn) {
    var i = S.plans.indexOf(id);
    if (i === -1) S.plans.push(id); else S.plans.splice(i, 1);
    store('plans', S.plans);
    var on = i === -1;
    $all('.card[data-id="' + cssEsc(id) + '"] .heart').forEach(function (b) {
      b.setAttribute('aria-pressed', on);
      var ev = S.eventById[id];
      b.setAttribute('aria-label', (on ? 'Remove from' : 'Save to') + ' My Plans: ' + (ev ? ev.title : ''));
    });
    toast(on ? 'Saved to My Plans' : 'Removed from My Plans');
    if (on) track('save-plan');
    if (S.route === 'plans' && !on) route({ keepScroll: true });
  }
  function cssEsc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }

  /* ---------- Contact sheet ---------- */
  function phoneDigits() { var p = S.config.phone || ''; return isPH(p) ? '' : p.replace(/[^\d+]/g, ''); }
  function setupContact() {
    var d = phoneDigits();
    var call = $('#call-link'), text = $('#text-link'), note = $('#phone-note');
    if (d) {
      call.href = 'tel:' + d;
      text.href = 'sms:' + d;
      note.hidden = true;
    } else {
      call.removeAttribute('href'); text.removeAttribute('href');
      call.setAttribute('aria-disabled', 'true'); text.setAttribute('aria-disabled', 'true');
      note.hidden = false;
      note.textContent = 'Placeholder: add your phone number in config.json to turn these on.';
    }
  }
  var lastFocus = null;
  function openContact() {
    lastFocus = document.activeElement;
    var s = $('#contact-sheet');
    s.hidden = false;
    $('#contact-close').focus();
    track('contact-open');
  }
  function closeContact() {
    $('#contact-sheet').hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- Events (clicks, inputs) ---------- */
  function onClick(e) {
    var t = e.target.closest('[data-act], [data-f], [data-day], [data-track]');
    if (!t) return;
    if (t.hasAttribute('data-track') && !t.hasAttribute('data-act')) { track(t.getAttribute('data-track')); return; }
    var act = t.getAttribute('data-act');
    var card = t.closest('.card');
    var ev = card ? S.eventById[card.getAttribute('data-id')] : null;

    if (t.hasAttribute('data-f')) {
      var k = t.getAttribute('data-f'), v = t.getAttribute('data-v'), f = S.filters;
      if (k === 'region' || k === 'town') {
        var arr = f[k], i = arr.indexOf(v);
        if (i === -1) arr.push(v); else arr.splice(i, 1);
        if (k === 'region' && f.region.length) f.town = f.town.filter(function (tn) { return f.region.indexOf(TOWN_REGION[tn]) !== -1; });
      } else if (k === 'date') f.date = f.date === v ? '' : v;
      else if (k === 'free') f.free = !f.free;
      else if (k === 'kids') f.kids = !f.kids;
      else if (k === 'night') f.night = !f.night;
      else if (k === 'outdoor') f.outdoor = !f.outdoor;
      else if (k === 'cat') f.cat = f.cat === v ? '' : v;
      else if (k === 'venue') f.venue = f.venue === v ? '' : v;
      if (S.route === 'weekly-specials') { writeUrl(); route({ keepScroll: true }); return; }
      refreshFilterBar();
      if (k === 'venue') $all('[data-f="venue"]').forEach(function (b) { b.setAttribute('aria-pressed', S.filters.venue === b.getAttribute('data-v')); });
      rerenderResults();
      var again = $('[data-f="' + k + '"][data-v="' + cssEsc(v) + '"]');
      if (t.classList.contains('daycard')) again = $('#daystrip [data-v="' + cssEsc(v) + '"]');
      if (again) again.focus();
      return;
    }
    if (t.hasAttribute('data-day')) {
      S.calDay = t.getAttribute('data-day');
      if (S.calDay.slice(0, 7) !== S.calMonth) S.calMonth = S.calDay.slice(0, 7);
      renderCalendar();
      var b = $('[data-day="' + S.calDay + '"]'); if (b) b.focus();
      return;
    }
    switch (act) {
      case 'save': if (ev) toggleSave(ev.id, t); break;
      case 'cal': {
        var menu = $('.cal-menu', card);
        var open = menu.hidden;
        menu.hidden = !open;
        t.setAttribute('aria-expanded', open);
        break;
      }
      case 'ics': if (ev) downloadIcs(ev); break;
      case 'share': if (ev) share(ev.title, baseUrl() + '#' + ev.id); break;
      case 'share-venue': { var v2 = S.venueBySlug[t.getAttribute('data-slug')]; if (v2) share(v2.name, baseUrl() + '#' + v2.slug); break; }
      case 'share-site': share(S.config.site_name || document.title, baseUrl()); break;
      case 'share-plans': {
        var lines = S.plans.map(function (id) { var x = S.eventById[id]; return x ? '• ' + x.title + ' (' + whenText(x) + ') ' + baseUrl() + '#' + x.id : ''; }).filter(Boolean);
        var txt = 'My plans:\n' + lines.join('\n');
        if (navigator.share) navigator.share({ title: 'My plans', text: txt }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast('Plans copied'); }, function () {});
        break;
      }
      case 'contact': openContact(); break;
      case 'clear': S.filters = emptyFilters(); writeUrl(); route({ keepScroll: true }); break;
      case 'cal-prev': case 'cal-next': {
        var m = keyDate(S.calMonth + '-01');
        m.setUTCMonth(m.getUTCMonth() + (act === 'cal-next' ? 1 : -1));
        S.calMonth = m.toISOString().slice(0, 7);
        S.calDay = S.calMonth === todayKey().slice(0, 7) ? todayKey() : S.calMonth + '-01';
        renderCalendar();
        break;
      }
      case 'theme': setTheme(t.getAttribute('data-v')); route({ keepScroll: true }); break;
    }
  }

  var searchTimer;
  function onInput(e) {
    var t = e.target;
    if (t.id === 'q') {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { S.filters.q = t.value.trim().slice(0, 80); rerenderResults(); }, 180);
    } else if (t.id === 'vq') {
      renderVenueList(t.value);
    }
  }
  function onChange(e) {
    var t = e.target;
    if (t.id === 'f-cat') { S.filters.cat = CATEGORIES.includes(t.value) ? t.value : ''; refreshFilterBar(); rerenderResults(); var s = $('#f-cat'); if (s) s.focus(); }
    if (t.id === 'f-date') { S.filters.date = /^\d{4}-\d{2}-\d{2}$/.test(t.value) ? t.value : ''; refreshFilterBar(); rerenderResults(); }
  }
  function onSubmit(e) {
    var f = e.target;
    if (f.getAttribute('data-act') === 'signup-placeholder') {
      e.preventDefault();
      toast('Email signup isn\'t connected yet (placeholder).');
    } else if (f.getAttribute('data-act') === 'signup') {
      track('email-signup');
      setTimeout(function () { toast('Thanks! Check your inbox to confirm.'); }, 300);
    }
  }

  /* ---------- Theme ---------- */
  function setTheme(mode) {
    store('theme', mode);
    if (mode === 'light' || mode === 'dark') document.documentElement.setAttribute('data-theme', mode);
    else document.documentElement.removeAttribute('data-theme');
  }

  /* ---------- Weather (free National Weather Service API) ---------- */
  function wxText(key) { var w = S.weather[key]; return w ? w.temp + '° · ' + w.short : ''; }
  function loadWeather() {
    var cfg = S.config.weather || {};
    if (!cfg.enabled || !cfg.lat || !cfg.lng || !navigator.onLine) return;
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem('wx') || 'null'); } catch (e) { cached = null; }
    if (cached && Date.now() - cached.at < 3 * 3600 * 1000) { S.weather = cached.data; paintWeather(); return; }
    fetch('https://api.weather.gov/points/' + (+cfg.lat).toFixed(4) + ',' + (+cfg.lng).toFixed(4), { headers: { Accept: 'application/geo+json' } })
      .then(function (r) { if (!r.ok) throw new Error('points'); return r.json(); })
      .then(function (j) { var u = j && j.properties && j.properties.forecast; if (!u) throw new Error('nofc'); return fetch(u, { headers: { Accept: 'application/geo+json' } }); })
      .then(function (r) { if (!r.ok) throw new Error('fc'); return r.json(); })
      .then(function (j) {
        var out = {};
        ((j.properties && j.properties.periods) || []).forEach(function (p) {
          var k = String(p.startTime || '').slice(0, 10);
          if (!k || (out[k] && !p.isDaytime)) return;
          if (!out[k] || p.isDaytime) out[k] = { temp: p.temperature, short: String(p.shortForecast || '').split(' then ')[0].slice(0, 28) };
        });
        S.weather = out;
        try { sessionStorage.setItem('wx', JSON.stringify({ at: Date.now(), data: out })); } catch (e) {}
        paintWeather();
      })
      .catch(function () { /* weather is optional; stay quiet */ });
  }
  function paintWeather() {
    $all('[data-wx]').forEach(function (el) { el.textContent = wxText(el.getAttribute('data-wx')); });
    $all('[data-wxt]').forEach(function (el) { var w = S.weather[el.getAttribute('data-wxt')]; el.textContent = w ? w.temp + '°' : ''; });
  }

  /* ---------- Analytics (GoatCounter, live site only) ---------- */
  function analyticsOn() {
    var a = S.config.analytics || {};
    return a.goatcounter_code && Array.isArray(a.live_hostnames) && a.live_hostnames.indexOf(location.hostname) !== -1;
  }
  function loadAnalytics() {
    if (!analyticsOn()) return;
    var code = String(S.config.analytics.goatcounter_code).replace(/[^a-z0-9\-]/gi, '');
    if (!code) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.setAttribute('data-goatcounter', 'https://' + code + '.goatcounter.com/count');
    s.setAttribute('data-goatcounter-settings', '{"no_onload": true}');
    s.onload = function () { track('pageview'); };
    document.head.appendChild(s);
  }
  function track(name) {
    if (!analyticsOn() || !window.goatcounter || !window.goatcounter.count) return;
    try {
      if (name === 'pageview') window.goatcounter.count({ path: location.pathname + '#' + (S.route || 'events') });
      else window.goatcounter.count({ path: 'click-' + name, title: name, event: true });
    } catch (e) {}
  }

  /* ---------- Install prompt ---------- */
  function setupInstall() {
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (standalone) return;
    var box = $('#install'), go = $('#install-go');
    var show = function (text, withButton) {
      if (store('installSeen')) return;
      $('#install-text').textContent = text;
      go.hidden = !withButton;
      box.hidden = false;
    };
    var hide = function () {
      box.hidden = true; store('installSeen', true);
      box.classList.remove('install-guide');
      $('#install-steps').hidden = true; $('#install-title').hidden = true; $('#install-text').hidden = false;
      $('#install-close').textContent = 'Not now';
    };
    var hb = $('#install-btn');
    if (hb) {
      hb.hidden = false;
      hb.addEventListener('click', function () {
        track('install-button');
        if (S.deferredInstall) {
          S.deferredInstall.prompt();
          S.deferredInstall.userChoice.then(function (c) { if (c && c.outcome === 'accepted') { track('install'); hb.hidden = true; } }).catch(function () {});
          S.deferredInstall = null;
          return;
        }
        var ua2 = navigator.userAgent || '';
        var ios = /iphone|ipad|ipod/i.test(ua2) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        var share = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
        var steps = ios
          ? ['In Safari\u2019s bottom bar, tap the <b>\u22ef</b> button (on some iPhones it looks like <b>\u2261</b>). On older iPhones, tap the <b>Share</b> button ' + share + ' instead.',
             'Tap <b>Share</b>, then scroll down and tap <b>Add to Home Screen</b>. Don\u2019t see it? Tap <b>View More</b> first.',
             'Leave <b>Open as Web App</b> on and tap <b>Add</b>. The guide now opens with one tap, like an app.']
          : ['Open your browser menu (<b>\u22ee</b>).',
             'Tap <b>Install app</b> or <b>Add to Home screen</b>.',
             'Confirm. The guide now opens with one tap, like an app.'];
        $('#install-steps').innerHTML = steps.map(function (t) { return '<li>' + t + '</li>'; }).join('');
        $('#install-steps').hidden = false;
        $('#install-title').hidden = false;
        $('#install-text').hidden = true;
        $('#install-go').hidden = true;
        $('#install-close').textContent = 'Got it';
        $('#install').classList.add('install-guide');
        $('#install').hidden = false;
        $('#install-close').focus();
      });
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      S.deferredInstall = e;
      setTimeout(function () { show('Add this guide to your home screen for one-tap access every Thursday.', true); }, 2500);
    });
    go.addEventListener('click', function () {
      if (!S.deferredInstall) return hide();
      S.deferredInstall.prompt();
      S.deferredInstall.userChoice.then(function (c) { if (c && c.outcome === 'accepted') track('install'); }).catch(function () {});
      S.deferredInstall = null;
      hide();
    });
    $('#install-close').addEventListener('click', hide);
    window.addEventListener('appinstalled', function () { track('install'); hide(); });
    var ua = navigator.userAgent || '';
    var isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) setTimeout(function () { show('On iPhone: tap the Share button (the square with the arrow), then "Add to Home Screen."', false); }, 4000);
  }

  /* ---------- Header + footer from config ---------- */
  function paintBranding() {
    var c = S.config;
    if (c.site_name) $('#site-name').textContent = c.site_name;
    var tl = $('#towns-line');
    if (tl) { tl.textContent = c.towns_line || ''; tl.hidden = !c.towns_line; }
    var bl = $('#byline-text'); bl.textContent = '';
    var bn = document.createElement('span'); bn.className = 'byline-name'; bn.textContent = 'by ' + (c.agent_name || ''); bl.appendChild(bn);
    var hs = safeUrl(c.headshot);
    if (hs) $('#headshot').src = hs;
    $('#headshot').alt = c.headshot_alt || '';
    var logo = safeUrl(c.logo);
    if (logo) { var l = $('#brand-logo'); l.src = logo; l.alt = c.site_name || ''; l.hidden = false; }
    var f = c.footer || {};
    var eho = safeUrl(f.equal_housing_logo);
    $('#footer').innerHTML =
      '<p>' + esc(f.brokerage_line || '') + '</p>' +
      '<p class="eho">' + (eho ? '<img src="' + esc(eho) + '" alt="Equal Housing Opportunity logo" loading="lazy">' : '<span class="placeholder-note">[PLACEHOLDER: Equal Housing logo]</span>') + ' ' + esc(f.equal_housing_text || '') + '</p>' +
      (f.license_line ? '<p>' + esc(f.license_line) + '</p>' : '') +
      '<p>' + esc(f.events_disclaimer || '') + '</p>' +
      '<p>' + esc(c.site_name || '') + ' · ' + esc(c.tagline || '') + '</p>';
  }
  function paintUpdated() {
    var g = Date.parse(S.meta.generated || '');
    if (isNaN(g)) return;
    var k = keyOf(g);
    $('#updated').textContent = 'Updated ' + utcDayFmt.format(keyDate(k));
  }

  /* ---------- Loading data ---------- */
  function getJSON(path) {
    return fetch(path, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' ' + r.status);
      return r.json();
    });
  }
  function settle(p) { return p.then(function (v) { return { ok: true, v: v }; }, function () { return { ok: false }; }); }

  /* ---------- Pull to refresh (works in Safari and in the home-screen app) ---------- */
  function setupPullToRefresh() {
    var el = $('#ptr'); if (!el || !('ontouchstart' in window)) return;
    var txt = el.querySelector('.ptr-text'), startY = null, startX = 0, dy = 0, busy = false, THRESH = 80;
    function blocked() { return busy || !$('#install').hidden || document.querySelector('.sheet-backdrop:not([hidden])'); }
    function paint(d) {
      var p = Math.min(d / THRESH, 1);
      el.style.transform = 'translate(-50%,' + (Math.min(d, 120) * 0.6 - 60) + 'px)';
      el.style.opacity = String(p);
      el.querySelector('.ptr-icon').style.transform = 'rotate(' + (p * 270) + 'deg)';
      txt.textContent = d >= THRESH ? 'Release to refresh' : 'Pull to refresh';
    }
    function reset() {
      el.classList.add('settling'); el.style.transform = ''; el.style.opacity = '';
      setTimeout(function () { el.classList.remove('settling'); }, 220);
    }
    document.addEventListener('touchstart', function (e) {
      if (blocked() || window.scrollY > 0 || e.touches.length !== 1) { startY = null; return; }
      startY = e.touches[0].clientY; startX = e.touches[0].clientX; dy = 0;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (startY === null) return;
      var t = e.touches[0]; dy = t.clientY - startY;
      if (Math.abs(t.clientX - startX) > Math.abs(dy) || window.scrollY > 0) { startY = null; dy = 0; reset(); return; }
      if (dy > 0) paint(dy);
    }, { passive: true });
    document.addEventListener('touchend', function () {
      if (startY === null) return;
      startY = null;
      if (dy < THRESH) { reset(); return; }
      busy = true; track('pull-refresh');
      el.classList.add('settling', 'loading'); el.style.transform = 'translate(-50%, 0)'; el.style.opacity = '1';
      txt.textContent = 'Refreshing\u2026'; el.querySelector('.ptr-icon').style.transform = '';
      var done = function () { location.reload(); };
      var upd = (navigator.serviceWorker && navigator.serviceWorker.getRegistration) ?
        navigator.serviceWorker.getRegistration().then(function (r) { return r && r.update(); }).catch(function () {}) : Promise.resolve();
      Promise.race([upd, new Promise(function (r) { setTimeout(r, 1500); })]).then(function () { setTimeout(done, 250); });
    }, { passive: true });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-more]');
    if (!b) return;
    var box = b.previousElementSibling;
    if (!box || !box.classList.contains('day-more')) return;
    var open = box.hidden;
    box.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
    if (open) { b.dataset.label = b.innerHTML; b.innerHTML = 'Show less <span aria-hidden="true">\u25b4</span>'; track('show-more'); }
    else { b.innerHTML = b.dataset.label || 'Show more'; var h = box.previousElementSibling; while (h && !h.classList.contains('day-head')) h = h.previousElementSibling; if (h && h.getBoundingClientRect().top < 0) h.scrollIntoView({ block: 'start' }); }
  });

  function boot() {
    setTheme(store('theme') || 'auto');
    S.plans = (store('plans') || []).filter(function (x) { return typeof x === 'string'; });
    Promise.all([settle(getJSON('config.json')), settle(getJSON('data/events.json')), settle(getJSON('data/weeklies.json')), settle(getJSON('data/venues.json'))])
      .then(function (res) {
        S.config = res[0].ok && res[0].v && typeof res[0].v === 'object' ? res[0].v : {};
        var ev = res[1].ok && res[1].v ? res[1].v : {};
        S.meta = { generated: ev.generated, range_start: ev.range_start, range_end: ev.range_end, weekend_note: ev.weekend_note, local_tip: ev.local_tip };
        var wk = res[2].ok && res[2].v ? res[2].v : {};
        var vn = res[3].ok && res[3].v ? res[3].v : {};
        var venues = Array.isArray(vn) ? vn : (vn.venues || []);
        S.venues = venues.filter(function (v) { return v && slugOk(v.slug) && v.name; });
        S.venues.forEach(function (v) { S.venueBySlug[v.slug] = v; });
        var weeklies = Array.isArray(wk) ? wk : (wk.weeklies || []);
        S.weeklies = weeklies.filter(function (w) { return w && w.title && DOW.indexOf(w.day_of_week) !== -1; });
        var rawEvents = Array.isArray(ev) ? ev : (ev.events || []);
        var seen = {};
        S.events = rawEvents.map(normaliseEvent).filter(function (e) {
          if (!e || seen[e.id]) return false;
          seen[e.id] = true; return true;
        });
        S.events.forEach(function (e) { S.eventById[e.id] = e; });

        paintBranding();
        paintUpdated();
        setupContact();
        route();
        loadWeather();
        loadAnalytics();
      });

    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('submit', onSubmit);
    window.addEventListener('hashchange', function () { route(); });
    $('#contact-btn').addEventListener('click', openContact);
    $('#contact-close').addEventListener('click', closeContact);
    $('#contact-sheet').addEventListener('click', function (e) { if (e.target.id === 'contact-sheet') closeContact(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#contact-sheet').hidden) closeContact(); });
    setupInstall();

    setupPullToRefresh();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      // When a new version of the site activates, reload once so changes show after a single refresh.
      var hadController = !!navigator.serviceWorker.controller, reloadedForUpdate = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!hadController || reloadedForUpdate) return;
        reloadedForUpdate = true; location.reload();
      });
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
    }
  }

  boot();
})();
