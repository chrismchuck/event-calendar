# Data guide (for the Thursday update bot)

The site reads three files. **Edit only these files.** Never edit HTML, CSS or JS.

- `data/events.json`: dated events for the next ~10 days (plus seasonal items still running)
- `data/weeklies.json`: recurring weekly specials
- `data/venues.json`: venue directory

All times are Eastern, ISO 8601 with offset: `-05:00` in winter (EST), `-04:00` in summer (EDT). Example: `2026-12-05T10:00:00-05:00`.

## Allowed values

**Towns → region** (region must match the town):

| Region | Towns |
|---|---|
| South Lake | Clermont, Minneola, Groveland, Montverde, Lake Louisa |
| West Orange | Winter Garden, Windermere, Ocoee, Oakland, Horizon West (Hamlin Town Center is a venue here), Gotha |
| Orlando | Orlando, Dr. Phillips, Lake Nona, Lake Buena Vista (Walt Disney World, Disney Springs), Kissimmee, Winter Haven (LEGOLAND Florida). Use these for theme-park addresses. |

**Categories:** Music, Family & Kids, Food & Drink, Festivals & Markets, Arts & Theater, Outdoors & Fitness, Holiday, Library & Classes, Civic, Nightlife, Theme Parks, Other

**Venue types:** park, brewery, winery, library, theater, civic, theme-park, other

**Tags (optional):** `kids`, `outdoor`, `dog-friendly` (`kids` also makes the event show under the Kids filter)

## events.json

```json
{
  "generated": "2026-12-03T09:00:00-05:00",
  "range_start": "2026-12-03",
  "range_end": "2026-12-13",
  "weekend_note": "Optional 1–2 sentence intro for the This Weekend block",
  "local_tip": "Optional 2–3 sentence 'Local tip from Chris' shown at the top of the Events tab",
  "events": [ { ...event... } ]
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | Stable unique slug, lowercase-with-dashes, e.g. `2026-12-05-holiday-parade-clermont`. Used in share links, so don't change it between weeks. |
| `title` | yes | |
| `start` | yes | ISO datetime with offset. For all-day events use `T00:00:00-05:00`. |
| `end` | no | ISO datetime. For multi-day all-day items, set `end` to midnight **after** the last day (e.g. festival through Jan 6 → `2027-01-07T00:00:00-05:00`). |
| `all_day` | no | `true` / `false` (default false) |
| `town`, `region` | yes | From the table above |
| `venue_name`, `venue_slug` | recommended | `venue_slug` must exist in venues.json to link |
| `address` | recommended | Full street address (used for the Map button) |
| `category` | yes | From the list above |
| `tags` | no | List |
| `price`, `is_free` | recommended | `price` is free text ("$10 adults"); `is_free` is true/false |
| `description` | recommended | 1–2 sentences **written fresh**. Never copy source text. |
| `source_name`, `source_url` | `source_url` yes | Prefer the official organizer's page |
| `image_url` | no | Full https URL. Only use images you're allowed to use. |
| `featured` | no | `true` for 3–6 picks shown in "This Weekend" |
| `last_verified` | recommended | `YYYY-MM-DD` |

**How multi-day items display:** anything spanning more than one day (EPCOT festivals, holiday light shows, Christmas party nights, etc.) is shown once under "Running now & seasonal" on the Disney tab, and once under "Also running this week" at the bottom of Events, instead of repeating every day. Single dated events are grouped by day.

**Theme Parks tab** shows events with category `Theme Parks` **or** at any venue with `"type": "theme-park"`. For party nights that happen on specific dates (e.g. Mickey's Very Merry Christmas Party), either add one multi-day entry for the season with the date list in the description, or add the individual nights in the next 10 days as separate events.

## weeklies.json

```json
{ "generated": "2026-12-03T09:00:00-05:00", "weeklies": [ { ...special... } ] }
```

Fields: `id` (slug), `title`, `day_of_week` (`Mon`…`Sun`), `start_time` / `end_time` (`"19:00"`), `town`, `region`, `venue_name`, `venue_slug`, `category`, `price` / `is_free`, `source_url`, `active` (true/false), `notes` (optional), `last_verified`.

A special that runs on two days = two entries with different ids. Weekly specials with category `Music` also show on the Music tab.

## venues.json

```json
{ "generated": "2026-12-03T09:00:00-05:00", "venues": [ { ...venue... } ] }
```

Fields: `slug` (required, unique, lowercase-with-dashes; it becomes the venue's page link, e.g. `#suncreek-brewery`), `name`, `town`, `region`, `address`, `lat` / `lng` (optional), `website`, `events_url` (optional), `type`, `notes` (optional).

Don't use a slug that matches a site page name: `events`, `calendar`, `music`, `disney`, `plans`, `more`, `weekly-specials`, `library`, `civic`, `venues`, `submit`, `about`.

## Weekly workflow (every Thursday morning)

1. Pull events for the next 10 days (Thursday through the following Sunday) from the sources below. Tag each with the right town and region.
2. **Theme parks (all of Central Florida):** don't scrape every park page. Keep a curated seasonal list (EPCOT festivals, after-hours parties, Disney Springs highlights, runDisney weekends, current passholder items). Confirm dates on official Walt Disney World event pages and the Disney Parks Blog. Add only items on sale or currently running. Then do the same for Universal Orlando (incl. Epic Universe and Volcano Bay), SeaWorld/Aquatica/Discovery Cove, LEGOLAND Florida (Winter Haven), Gatorland and Fun Spot America (Orlando and Kissimmee): seasonal and special events only, confirmed on each park's official site.
3. Remove events that have ended (keep multi-day events until their last day).
4. De-duplicate (same title, venue and date). Prefer the official organizer's page as `source_url`.
5. Write fresh 1–2 sentence descriptions.
6. Check every weekly special is still running. Set `"active": false` if it stopped.
7. Add any new venues to venues.json.
8. Mark 3–6 events `"featured": true` for This Weekend (shown as "Chris' Picks") and write a short `weekend_note`.
   Also write `local_tip`: 2–3 friendly sentences in Chris's voice about ONE thing worth doing this weekend (a practical tip: when to arrive, where to park, how to pair two events). Use only facts that are in this week's events data; never invent details or make personal claims about Chris (no "my kids", "my favorite"). Leave it out if nothing fits.
9. Update `generated` in each file (events.json's `generated` is the "Updated Thursday, Dec 3" stamp).
10. Run `node tools/validate-data.js`. Fix every ERROR. Then commit: `Weekly refresh 2026-12-03`.
11. Optional: write a short "This Weekend" blurb for the Mailchimp newsletter and Facebook from the featured events.

## Sources (from the build brief, checked Dec 1, 2026)

**South Lake**
- City of Clermont special events: https://www.clermontfl.gov/events
- Clermont 2026 special events list (PDF): https://www.clermontfl.gov/DocumentCenter/View/3573/Clermont-Events-2026---Website
- City of Clermont calendar (meetings and more): https://www.clermontfl.gov/calendar.aspx
- City of Minneola upcoming events: https://www.minneola.us/calendar/upcoming (bot check; use a browser or reader)
- City of Groveland calendar: https://www.groveland-fl.gov/calendar.aspx?view=list
- Discover Lake County events: https://discoverlakefl.com/events/
- Lake County Library System calendar: https://www.mylakelibrary.org/calendar/default.aspx
- Lake County Library LibCal (Cooper Memorial, Cagan Crossings, Minneola, Marion Baysinger, Montverde; iCal feed): https://mylakelibrary.libcal.com/calendars
- Downtown Clermont / Clermont Main Street: https://www.clermontdowntown.com/events
- Lakeridge Winery & Vineyards: https://www.lakeridgewinery.com/Events/
- Clermont Performing Arts Center: https://clermontperformingarts.com/
- Clermont Arts & Recreation Center ("The ARC", 3700 S Hwy 27, same building as the Performing Arts Center): programs and community events at https://www.clermontfl.gov/ARC and the city calendar; LSSC theatre at the ARC: https://www.lssc.edu/venue/off-campus-the-clermont-arts-recreation-center. Add public shows, concerts and one-off community events; skip routine classes, camps and open-gym sessions.
- Suncreek Brewery: https://www.suncreekbrewery.com/
- 790 West: https://790west.com/
- Lake Louisa State Park: https://www.floridastateparks.org/parks-and-trails/lake-louisa-state-park (bot check)
- Eventbrite, Clermont: https://www.eventbrite.com/d/fl--clermont/events/

**West Orange**
- Winter Garden calendar: https://www.cwgdn.com/calendar.aspx?view=list
- Winter Garden, Fridays on the Plaza: https://www.cwgdn.com/324/Fridays-on-the-Plaza
- Winter Garden holiday schedule (URL changes yearly): https://www.cwgdn.com/925/Tis-the-Season-2026-Event-Schedule
- Winter Garden Farmers Market: https://www.wintergardenfarmersmarket.com/
- Ocoee calendar: https://www.ocoee.org/calendar.aspx?view=list · special events: https://ocoee.org/185/Special-Events
- Oakland calendar: https://oaklandfl.gov/calendar.aspx?view=list · community events: https://www.oaklandfl.gov/999/Community-Events
- Windermere events: https://www.town.windermere.fl.us/events (bot check; confirm in a browser)
- Hamlin Town Center: https://hamlinfl.com/events/
- Pilar's Martini & Loft (jazz club and music venue, 146 W Plant St, Winter Garden; pronounced "PEE-lars"): check its website/social pages and the United Arts calendar listing https://calendar.unitedartscfl.org/organization/pilars-martini/ for live jazz, ticketed concerts and recurring music nights (recurring nights go in weeklies.json, category Nightlife or Music).
- Orange County Library System (West Oaks, Windermere, Horizon West branches): https://ocls.org/calendar/
- Gotha: no official calendar; https://www.mygotha.org/ for occasional dated events

**Nearby Orlando**
- City of Orlando events: https://www.orlando.gov/Events
- Lake Eola Park: https://www.orlando.gov/Parks-the-Environment/Directory/Lake-Eola-Park
- Downtown Orlando events (includes Dr. Phillips Center shows): https://www.downtownorlando.com/Fun/Events
- Dr. Phillips Center calendar: https://www.drphillipscenter.org/calendar (blocks automated downloads; use a browser)
- Visit Orlando events: https://www.visitorlando.com/events/
- Lake Nona (signature events only): https://lakenona.com/events/

**Theme parks (Central Florida)**
- WDW seasonal events calendar: https://disneyworld.disney.go.com/events-tours/calendar/
- Mickey's Very Merry Christmas Party: https://disneyworld.disney.go.com/events-tours/mickeys-very-merry-christmas-party/
- Mickey's Not-So-Scary Halloween Party: https://disneyworld.disney.go.com/events-tours/magic-kingdom/mickeys-not-so-scary-halloween-party/
- EPCOT Festival of the Holidays: https://disneyworld.disney.go.com/events-tours/epcot/holiday-festival/
- EPCOT Festival of the Arts: https://disneyworld.disney.go.com/events-tours/epcot/epcot-international-festival-of-the-arts/
- EPCOT Flower & Garden Festival: https://disneyworld.disney.go.com/events-tours/epcot/epcot-international-flower-and-garden-festival/
- EPCOT Food & Wine Festival: https://disneyworld.disney.go.com/events-tours/epcot/epcot-international-food-and-wine-festival/
- Disney Springs calendar (JavaScript-rendered): https://www.disneysprings.com/calendar/
- runDisney events: https://disneyworld.disney.go.com/events-tours/rundisney-events/
- Annual Passholder perks: https://disneyworld.disney.go.com/passholder-program/experiences-perks-offers/
- Disney Parks Blog (WDW): https://disneyparksblog.com/walt-disney-world/
- SeaWorld Orlando events: https://seaworld.com/orlando/events/
- Universal Orlando what's happening: https://www.universalorlando.com/web/en/us/things-to-do/whats-happening (queue; confirm in a browser)
- LEGOLAND Florida: https://www.legoland.com/florida/ (event guides on its blog: https://www.legoland.com/florida/blog/)
- Gatorland events: https://www.gatorland.com/plan-your-visit/events/
- Fun Spot America (Orlando & Kissimmee): https://fun-spot.com/

**Not verified yet (confirm before using):** a standalone Waterfront Park events page; The Station (750 W. DeSoto St.) public calendar; Plant Street Market / Crooked Can Brewing pages.
