# Clermont-area weekly event guide

A free "what's happening this week" guide for South Lake, West Orange and nearby Orlando (plus Central Florida theme parks), by Chris Chuck, Realtor.

Plain HTML, CSS and JavaScript. No framework, no build step. Hosted free on GitHub Pages.

## What's in this folder

| File | What it does | Do you edit it? |
|---|---|---|
| `index.html` | The page itself | Only the 3 site-name placeholders (see Step 2) |
| `styles.css` | Colors, layout, dark mode | No |
| `app.js` | Everything the site does | No |
| `config.json` | **Your details**: site name, phone, email, Mailchimp, footer, analytics | **Yes** |
| `manifest.webmanifest` | Makes it installable on phones | Only the 2 site-name placeholders |
| `sw.js` | Makes it work offline | No (see "Changing code later") |
| `data/events.json` | This week's events | The bot updates it every Thursday |
| `data/weeklies.json` | Recurring weekly specials | The bot updates it |
| `data/venues.json` | Venue directory | The bot adds venues as needed |
| `icons/` | App icons | Optional: replace with your own (same file names and sizes) |
| `img/headshot-placeholder.svg` | Stand-in for your photo | Replace via `config.json` (Step 2) |
| `tools/validate-data.js` | Checks the data files before each weekly commit | No |
| `DATA-GUIDE.md` | Instructions for the Thursday update bot | No |
| `.nojekyll` | Tells GitHub Pages to serve files as-is | No (keep it) |

---

## Step-by-step: put the site online (about 20 minutes)

### Step 1. Create the GitHub repository

1. Go to **github.com** and sign in (create a free account if you don't have one).
2. Click the **+** in the top-right corner, then **New repository**.
3. **Repository name:** `[PLACEHOLDER: repo name, e.g. clermont-this-week]`. Lowercase with dashes.
4. Choose **Public**. (GitHub Pages is free only for public repos.)
5. Leave everything else as-is and click **Create repository**.

### Step 2. Fill in your details before uploading

Open these files in any plain-text editor (TextEdit on Mac: Format → Make Plain Text; Notepad on Windows). Anything that says `[PLACEHOLDER` still needs your real value. Leave a placeholder alone if you don't have the answer yet; the site still works, and it shows a yellow "placeholder" tag in its place.

**`config.json`** holds most of it:

- `site_name` and `short_name`: your site name, e.g. "Clermont This Week". `short_name` is what shows under the phone icon, so keep it to 12 characters or fewer.
- `phone`: e.g. `"352-555-0100"`. This turns on the Call and Text buttons.
- `email`, `website_url` (your KW agent page), `facebook_url`, `bio`.
- `headshot`: upload your photo as `img/chris.jpg` (square, about 400×400 pixels, under 80 KB) and change this to `"img/chris.jpg"`.
- `logo`: optional. Leave as `""` to show the site name as text.
- `mailchimp_form_action` (see "Getting your Mailchimp link" below) **or** `mailchimp_signup_url`. You only need one.
- `picks_title` (optional): heading for the weekend picks; defaults to "<first name>'s Picks" from `agent_name`; set to "Chris' Picks".
- `events_per_day` (optional, default 4): how many events each day shows on the Events tab before a "Show more" button. Searching shows everything.
- `newsletter_name` (optional): shown in script lettering inside the newsletter box (currently "The Inner Circle").
- `signup_heading` and `signup_subtext`: the wording on the email signup box (defaults: "Get my monthly newsletter" / "Once a month, straight to your inbox. Unsubscribe any time.").
- `footer`: your market center name, office address and phone, and license number if your broker requires it. **Have Murray or your broker confirm the wording.** For the Equal Housing logo, upload an image to `img/` and put its path in `equal_housing_logo`.

Keep the quote marks and commas exactly as they are. Every value sits inside `"double quotes"`. If the site shows blank details after an edit, paste `config.json` into **jsonlint.com** to find a missing comma or quote.

**`index.html`**: replace `[PLACEHOLDER: Site Name]` (two places near the top) and `[PLACEHOLDER]` (one place) with your site name.

**`manifest.webmanifest`**: replace `"name"` and `"short_name"` with the same values as in `config.json`.

### Step 3. Upload the files

1. On your new repository page, click the link **uploading an existing file** (or **Add file → Upload files**).
2. Open the site folder on your computer, select **everything inside it** (including the `data`, `icons`, `img` and `tools` folders and the `.nojekyll` file), and drag it all into the browser window.
   - Mac tip: `.nojekyll` is hidden. In Finder, press **Cmd + Shift + .** to show hidden files.
   - The files must be at the **top level** of the repo (you should see `index.html` on the main repo page), not inside an extra folder.
3. Scroll down, type `First upload` in the commit message, and click **Commit changes**.

### Step 4. Turn on GitHub Pages

1. In the repository, click **Settings** (top menu).
2. In the left menu, click **Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Under **Branch**, choose **main** and folder **/ (root)**. Click **Save**.
5. Wait 1 to 2 minutes and refresh. A box at the top shows: *Your site is live at* `https://[github-username].github.io/[repo-name]/`.

### Step 5. Test it on your phone

1. Open the link on your iPhone in **Safari**. Tap **Share → Add to Home Screen**. Open it from the home screen icon.
2. On Android, open it in **Chrome**. An "Install" banner appears after a few seconds (or use the ⋮ menu → **Add to Home screen**).
3. Check: tap a heart, close the app, reopen it, and the event should still be in **Plans**. Tap **Call / Text** to check your number.

### Step 6. Delete the sample events before you share it

The site ships with fictional `SAMPLE —` events, a sample weekly special and sample venues so you can see how it works. Either let the Thursday bot replace them on its first run, or open each file in `data/` on GitHub (click the file → pencil icon) and delete the sample entries yourself.

**An empty file is fine.** This is a valid "no events yet" `events.json`:

```json
{ "generated": "2026-12-03T09:00:00-05:00", "events": [] }
```

and the site will say "No events yet, check back Thursday."

---

## Getting your Mailchimp link

**Option A (simplest): hosted signup page.** In Mailchimp: **Audience → Signup forms → Hosted form**. Copy the URL at the top (it looks like `https://eepurl.com/xxxx`) and paste it into `mailchimp_signup_url`. The site shows a "Sign me up" button that opens it.

**Option B: email box right on the site.** In Mailchimp: **Audience → Signup forms → Embedded forms**. In the code it shows you, find `action="https://....list-manage.com/subscribe/post?u=...&id=..."`. Copy only the part between the quotes into `mailchimp_form_action`. Optional: find the hidden field that looks like `name="b_abc123_def456"` and put `b_abc123_def456` into `mailchimp_honeypot_name` (it blocks spam bots).

---

## Optional: your own domain through Cloudflare (about $10–15/year)

1. Buy or move `[PLACEHOLDER: domain]` into Cloudflare.
2. In Cloudflare → your domain → **DNS → Records → Add record**:
   - For a subdomain like `events.yourdomain.com`: Type **CNAME**, Name `events`, Target `[github-username].github.io`.
   - For the bare domain (`yourdomain.com`): add four **A** records pointing to GitHub's addresses listed on GitHub's "Managing a custom domain for your GitHub Pages site" help page.
   - Set **Proxy status** to **DNS only** (grey cloud) for now.
3. In GitHub → **Settings → Pages → Custom domain**, type your domain, click **Save**. GitHub adds a `CNAME` file to the repo for you.
4. Wait until GitHub says the certificate is ready (can take up to 24 hours), then tick **Enforce HTTPS**.
5. After HTTPS works you can switch Cloudflare's proxy back on (orange cloud) if you like, with SSL/TLS mode set to **Full**.

Everything uses relative paths, so the site works the same at the github.io address and on your domain.

## Analytics (GoatCounter) — ON

- **Dashboard:** https://chrischuck.goatcounter.com (account owner: Chris; sign-in email is his Gmail). Free, cookie-free, no consent banner needed.
- **Config:** `config.json` → `analytics.goatcounter_code` = `chrischuck`, `analytics.live_hostnames` = `["chrismchuck.github.io"]`. Counting only runs on those hostnames, never on local previews. If a custom domain is added later, add it to `live_hostnames`.
- **What is counted:** page views (each tab/route, e.g. `/#events`, `/#disney` for the Parks tab, `/#more`) plus these named taps, which show up as their own "pages" in the dashboard:
  - Lead actions: `call`, `text`, `submit-email` (email button), `contact-open` (opened the Call/Text sheet), `signup` / `email-signup` (newsletter button)
  - Engagement: `add-to-calendar-ics`, `add-to-calendar-google`, `map`, `source` (event's official page), `save-plan`, `share`, `podcast`
  - Install: `install-button` (tapped "Add to your phone"), `install` (actually installed)
- **Weekly check (for the manager bot):** each week, report total visits, the top 5 pages/tabs, top referrers, and the counts for the lead actions and installs, compared with the previous week. Flag a sudden drop to zero (usually means the script or config broke). Don't change analytics settings without Chris's OK.

## The Thursday update

The bot follows `DATA-GUIDE.md`, edits only the three files in `data/`, runs `node tools/validate-data.js`, and commits. GitHub Pages republishes in a minute or two. Visitors get the new events immediately (the app always checks for fresh data first and only uses its saved copy when offline).

## Changing code later

If you (or Claude) change `index.html`, `styles.css`, `app.js` or icons, open `sw.js` and bump `CACHE_VERSION` (e.g. `'v1'` → `'v2'`) so installed copies pick up the change. Data updates never need this.

## Cost

$0/month on GitHub Pages and the Cloudflare free tier. A custom domain is optional (roughly $10–15/year).
