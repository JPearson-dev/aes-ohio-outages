# TODO List

## Upcoming

### Map
* [x] ~~Need underlying map tiles~~ OpenFreeMap Positron (Dark in dark mode)
  * Usage terms checked 2026-12-28: nothing further needed. The required attribution is added automatically by MapLibre. Don't bulk-download or pre-fetch tiles. Sponsoring is optional.
* [x] Need county boundaries
  * This appears to be included already in OpenFreeMap's visualization
  * Partly (checked 2026-12-28): the tiles around Dayton have county lines at zoom 9 but not at 6-8, and the map opens at about zoom 7. The Dark style doesn't draw county lines at any zoom. So the Census layer from [maps.md](maps.md) is now built and on by default.
  * Covers every county the map can show, now that panning and zooming out are limited (see [maps.md](maps.md))
  * [ ] Decide when to show it (`SHOW_COUNTIES` in `site/src/config.ts`). This might be a setting for the map component. Or we just always show it.
* [x] AES area boundary: script and workflow are in place (see [docs/maps.md](docs/maps.md)); run **Build Map Boundaries** to produce the outline
  * Built locally 2026-12-28 with `npm run build-geo`, which is what that workflow runs. Commit `site/public/geo/` to publish it.
* [x] ~~Show incidents at a chosen moment~~ (shares the size distribution chart's moment and arrows)
* [x] A real time-travel scrub-bar rather than the step arrows
  * Built as one bar pinned to the bottom of Explore, with zoom levels (day to year, or all) and arrows to move by one span, not a second bar for picking the range: that one would have to cover years eventually. Opens on a week either side.
  * [x] Outage periods will be preset ranges on it. Base each range on the outage itself: from its start until customers affected sinks back to near zero or a new large spike hits.
  * [ ] Cap at about a year of data, with an action to load older data?
* [ ] Selected time should persist on page reload, especially for dev. Current time can stay current. There should be a way to copy/paste time in/out to go directly to a relevant time.
  * [x] Persists on reload, through the URL.
  * [x] Typing a time: click the time on the time bar.
    * Shows the nearest update before going to it. The browser's field asks for both a date and a time, so there's no missing time to fill in.
  * [ ] Pasting a time: browsers don't generally allow that in their date and time fields.
  * [x] When typing in a free-form time, it would be good to preview the exact time that the user will be coerced to. Consider if it should use current time when time is missing or truncate to midnight.
* [x] Allow loading/sharing page at a time, incident, or map location? #incident=[id] could work.
  * Time and incident are in the URL (see "Pages and URLs" in [site.md](site.md)), with a Copy link button on Explore. Map location isn't, for now.
* [x] Events not displayed on the map due to issues should be accessible somehow
  * The line above the map now opens the incident, or a list if there's more than one at that time (see [maps.md](maps.md)).
* [x] Events off the edge of the current map should be indicated somehow, such as "accumulating" or "projecting" them onto the edge of the map. They might or might not be interactive there.
  * Added as a band along the edge: thicker towards more customers, with counts on hover or tap for each thicker spot (see [maps.md](maps.md)).
  * [x] Consider making them clickable, to pan to the incidents they stand for
    * Clicking pans to the largest incident in that spot, or the closest if tied. Zoom stays the same.
    * [ ] In the future, this could be improved, but it is solid right now. The clickable region could be more continuous and reasonably centered on the mouse. The relations between incident count, customer count, distance to incidents/customers, line thickness, line color/intensity, etc are not clear. Number of customers is likely more important than number of incidents, though incidents are the locations of those customers. Perhaps the color's thickness could correspond to distance?
      * Points are currently projected along a line to the viewport's center and caught at the border, not projected to the nearest border point. This preserves angle but might be causing some of the variable or potentially unexpected level of movement along the border. Projecting directly to the viewport's edge would cause points to pile up at the corner. A blend that considers distnace might or might not be an improvement.
        * The issue is that the further away a point is, the more distance dominates the lateral offset from the viewport. The user effectively sees parallax from the "wrong" angle: top down. And they need to use parallax to infer distance, rather than distance allowing the prediction of parallax while both remain visible.
      * Smooth joining and splitting is already implemented, but points entering the edge and bars going around the corner could be more "satisfying" in a future version.
      * Maybe the minimum width of incidents along the border should be reduced?
      * This is similar to a video game minimap showing more-distant activity. But those often aren't great. Sometimes they are intentionally limited. And they often aren't handling large numbers of points with large variations in size.
      * Many people may lack an intuitive grasp of this kind of projection onto a viewport's edge, and how to expect it to change as they scroll around; this includes how fast points at different distances move along the sides or top or switch from side to top over increasing distances. That's not to suggest that a circular viewport would help for that phenomenon. And a rectangle remains the better use of screen space.

### Incidents

* [x] Clicking an incident on the map for its history
  * This might be panel that opens from the side and goes over the main page content.
  * History includes size, location, expected completion time, etc. Some of this might belong in a table, but location would be better shown on a map. This might include a minimap with a scrubbar, possibly with autoplay available or on by default.
  * Added as a side panel. Its scrub bar moves the main map and charts instead of a minimap. No location history or autoplay: incidents almost never really move (see [schema.md](schema.md)). The table says when one does.
* [x] Top-level values should include things like current (either hide or show zero if resolved) and peak impacted customers, actual or current expected resolution time, etc. Impacted customers over time may be a sparkline or minichart somewhere.
  * Included: customers now (hidden once it's gone), peak, start, how long it lasted, latest estimate, and when it left the list, plus a chart of customers over time.
  * [ ] Say how much to trust "Expected back"? It doesn't predict when an incident ends (see [estimates.md](estimates.md)).
* [ ] If relevant, show how a resolved outage might have split into smaller related outages.
  * Checked 2026-12-28 (see [incident-links.md](incident-links.md)): splits of ordinary (`D`) incidents are too rare and uncertain to track. Merges, where small incidents are replaced by a larger one, can be found with about 9 in 10 right.
  * [x] Show probable merges in the incident panel. They still turn green on the map as they leave, since that shows what AES reported.
  * [ ] Show what a `T` incident left behind when it ended? These splits can be found reliably so far, but only 10 `T` incidents have had any.
  * If attribution is confident enough, this might be included by default in the other features, like tables, graphs, headline numbers, etc. This feature could be disabled by a toggle to limit to strictly just the one incident ID.
* Consider: In what ways can a specific event be accessed in the UI? Solely through the map or also elsewhere?
  * Ability to search for an incident ID?

### Outage periods

* [x] Detect and list recent outage periods, since we assume that most major outages are detectable by a minimum, rapidly created size. This might or might not be a precomputed property. Sqlite can probably handle this. Might use customer-minutes as the metric for detecting an outage. Or require a minimum width of 4 hours above some threshold of customers impacted. Occassional spikes to 3-5k for 1 hour aren't very interesting, generally. They might belong in a second category though?
  * Added as the Outages page (rules are in [site.md](site.md)). Still open: telling apart outages in different regions, and how fast incidents came in and were resolved.
  * Maybe for now, just use peak outage customers and extend to earlier and later times while the outage affects over 200 customers? That might not be quite right, but it's probably close. The main issue might be locating an outage within a region of the area and treating that as separate from outages that progress with separate beginning and end in a different region. For instance, a north Dayton incident that starts half a day after a south Dayton incident should maybe be kept siloed.
  * We might have a couple scales of "incident" that we style separately in a single list or timeline. By peak customers (or other metric): >500, >2k, >5k (or >10k). The sparklines can have height normalized by category.
  * Outage periods might have stats. Total incidents. Total customer outage days. Something about how fast the incidents came in and then how fast they were resolved.
* [x] An auto-playing loop of an outage period, with highlighting of incidents as they are about to be resolved.
  * Play button on the time bar. Plays any range once and stops, rather than looping.
  * [x] Keep the "about to leave" highlights while paused: they now always show, for incidents gone within the next 30 minutes.

### Other

* [ ] Incidents Grouped By Customers Affected chart: Needs a zoom capability.
* [ ] Incident-size distribution chart
  * [ ] Might want a time-picker component that can be reused, that uses the known time divisions. Then that can be used with the chart or it can key off another chart or control, like a scrub-bar.
    * [ ] Could have a variant for time range picker that supports choosing two endpoints (probably last two dates clicked) or dragging a range.
    * [ ] Might need to handle different scales of selection, such as times within a day vs days in a month or two vs months in a year.
    * [ ] Might just be a zoomable timeline, not a standard "picker"? Or combined?
  * [ ] Support selecting a time range? What rule would even be used for defining the size of outages correctly? And they might duplicate customers affected if a new incident is a subset of an older, larger one.
  * [ ] Do anything to make the arrows more usable? Specifically, do something to keep buckets more stable across adjacent times? Or do something to preview what happened befoe or after that time? And are those previews only on hover of the arrows, or always visible? And how far ahead/back does it look?
  * [ ] Better label the vertical line that indicates the selected time
* [ ] Scan forwards/backwards to see data for a specific event, such as changes to estimated completion time, find the completion time, or see if customers impacted changed. (Is this the same as
* [ ] Ability to apply regional and time filters to charts and queries. Settings should be reusable as components across different charts or able to control multiple charts.
* [ ] Perhaps allow building a custom dashboard? Or at least differentiate different views.
* [ ] Visually distinguish the different charts better

## Low Priority
* [ ] Consider normalizing stored times to absolute time (e.g. UTC), when possible. Only impacts one hour per year. UTC access time information is already in the commit messages generated by the Action.
* [ ] A report component (or set of components) as a sort of health dashboard that checks for missed updates in the dataset. Maybe a calendar? Show a color for each day depending on how many updates were missed. Then allowing clicking on a day to see a list of missing updates.
  * Heartbeat gaps are the source of truth for missed updates, regardless of cause (fetch errors, push errors, missed cron triggers). Workflow error emails undercount them. This could change if heartbeat is truncated.
  * Also flag stale data: the feed can keep serving the same timestamp while the fetch succeeds, e.g. Nov 5, 2026 from 12:20am to 4:35am (then a 0/0 snapshot, then intermittent 404s until about 2pm). Could also add a warning in the fetch workflow when the upstream timestamp hasn't advanced in about an hour.
  * We may need a way to label likely or known erroneous data.
  * --allow-empty could enable empty commits to exist when the served data is stale
* [ ] Calendar view with peak affected customers per day determining size/brightness of color behind the day?
* [ ] Consider using other datasette features, such as SpatiaLite for SQLite and [geospatial plugins](https://datasette.io/for/geospatial)
* [ ] Understand how an event might move as it is updated. This might clarify the precision. See incident `1805707` as an example with 35 updates that adjusted its location.
  * Mostly answered: these updates are AES's approximation shifting, not the incident moving. Some incidents may also really be relocated now and then.
* [ ] (Likely pre-empted.) Improve db updates. Currently: only on code push or GH Actions daily cron job.
  * Rebuild more often, e.g. hourly, gated by recency of last build and level of current outages, rather than a flat daily cadence.
  * Keep some older versions of the db around for anyone who loaded recently and hasn't refreshed?
  * Show a warning if the old db is missing? Maybe suggest refresh in a red banner and disable new queries until then?
* [ ] Change the sqlite pattern to be inverted? Provide a base sqlite image, updated on some cadence for new visitors, then have the browser replay events up to the current one and keep it in OPFS. manifest.json tracks the latest file available. Use CSV, JSON, or sql .patch to hold new data. This would preserve offline querying, but require using up some visitor disk space. It's the browser's job to decide caching strategy, so that isn't really an issue.
  * Using a gh-pages branch for this makes the update much smoother for GitHub, because it can use git diff to natively do cache invalidation and CDN updates, instead of needing a full tarball of the site. An update to site code only touches the site, and an update to built data only touches the data. In fact, we can just use a patch commit via the API instead of checking out the whole branch to make the commit. We also don't need an action cache, keeping the actions as simple as possible.
  * Rely on webapp polling for updated data availability.
  * This also lets the full heartbeat file exist only in the built gh-pages branch, avoiding steady bloat of the data branch.
  * Every so often, we can reset git history on that branch when the main sqlite file changes, using an orphan branch to preserve only the current state, though it should be fully regenerable. The main issue is just not disrupting the site by deleting it while rebuilding.
  * After some years, we'd need to stop assuming a visitor wants all data and make that slightly more opt-in. Which is its own challenge for managing what is or isn't in the dataset, and occurs separately from how the data is delivered and kept up to date.
  * Note that this shift would improve many things: cleaner data branch, reduced build complexity (cleanly separate app and data updates without maintaining a pair of Actions caches), lower load on Actions (especially if GitHub modernizes the runner to make it lighter weight), respect visitor bandwidth, remove the need for jsdelivr (or even stop the separate usage of heartbeat.json and the db), reduce latency for data updates, and enable offline app usage. The main motivations for allowing latency were a) politeness to the build resources and b) avoiding competition with the official dashboard. This will provide an improvement on (a). And (b) is still philosophically the case, but introducing an arbitrary delay isn't necessary; we should still keep the current outage map off of the front page and any outage map should be focused on things the official dashboard doesn't do, like show the evolution of events over time.
  * This can be split between 1) the simplified gh-pages build, data branch, and cache-invalidation and 2) in-browser patching. The latter introduces new browser compatibility and cache invalidation issues. Probably still worth it. May want to add some kind of telemetry for errors, if feasible.
* Pull in weather data or accurate day/night info in order to annotate charts
* As of 2026-12-29, only one incident without a location is known to have previously had a location. None went from no location to having a location. No location means (0,0) with a small offset. A data cleanup could carry a location forward or backward in time.

## Out of Scope

* Real-time parity with the official dashboard. Implementing this feature could count as creating a substitute for the official dashboard. This project is focused on understanding historical facts. While data refresh is handy, any such feature should be focused on ease of use and historical context, not attempting to provide the most up-to-date data possible.
* Deanonymization of incident location
  * We could remove the current bad and changing anonymization, then add a better per-incident, once-per-incident, in-any-direction shift.
  * Done instead: each incident stays at its first reported spot unless it's really relocated, which stops the wandering without deanonymizing anything (see quirk #9 in [schema.md](schema.md)).
