# TODO List

## Upcoming

### Map
* [ ] Support copying & pasting a time? browsers don't generally allow that in their date and time fields.
* [ ] "Zoom to incidents" button could be styled to better indicate whether it would do anything when clicked (ie disabled). It could also receive a modest highlight such as color or *maybe* (or maybe not) a subtle glow of color moving around its border.
* [ ] The frame and constant motion ticks should align after a jump. The jump shouldn't go ahead of the continuous one.

### Incidents

* Consider: In what ways can a specific event be accessed in the UI? Solely through the map or also elsewhere?
  * Ability to search for an incident ID? Currently, a known ID can only be reached via a URL query param
* [ ] Say how much to trust "Expected back"? It doesn't predict when an incident ends (see [estimates.md](estimates.md)).
* [ ] Show the smaller `D` incidents that a `T` incident left behind when it ended? These splits can be found reliably so far, but only 10 `T` incidents have had any (see [incident-links.md](incident-links.md)).
  * Splits of ordinary `D` incidents were checked too, and are too rare and uncertain to track.
  * If attribution is confident enough, this might be included by default in the other features, like tables, graphs, headline numbers, etc. This feature could be disabled by a toggle to limit to strictly just the one incident ID.

### Other

* [ ] Incidents by Size chart: Add a zoom capability?
* [ ] Incident-size distribution chart
  * [ ] Support selecting a time range?
    * What it would show: What rule would even be used for defining the size of incidents correctly? And they might duplicate customers affected if a new incident is a subset of an older, larger one.
    * How to select it: Two endpoints (probably last two moments clicked) or dragging a range.
  * [ ] Do anything to make it more usable over moments in time? Specifically, do something to keep buckets more stable across adjacent times? Or do something to preview what happened before or after that time? And are those previews only on hover of the arrows, or always visible? And how far ahead/back does it look?
* [ ] Ability to apply regional and time filters to charts and queries. Settings should be reusable as components across different charts or able to control multiple charts.
* [ ] Explore adding additional charts, views, or modes. See [feature-discovery](/docs/feature-discovery/prompt.md)
* [ ] Visually polish the charts?
* [ ] Do anything special if an outage appears to be currently ongoing?
  * Maybe prioritize recent outage activity at the top of the page?
  * Metrics about recent outage resolution by size?
    * This relates to the idea of filtering charts like this by time and area
  * Metrics about recent estimate quality?
  * Show distribution of estimated time for incidents/customers? Including incidents/customers without an estimate. Potentially noting how the estimates change over time for the whole storm, and also moments where many incidents had their estimates changed.
* [ ] Place caveats and limitations about the data on the front page.
  * Maybe more prominently list AES as the data source
  * Mention that many smaller incidents are believed to be handled between our 15 minute snapshots.
  * That we don't know what a "customer" is exactly. A meter? Someone who gets billed? Etc.
* Exploratory topics (these might go to an "extra analysis" page linked in footer)
  * [x] Have incident start times ever changed? Yes, for about 1 in 22 of those listed in more than one update, usually by a few minutes (see quirk #13 in [schema.md](schema.md)).
  * Do event start times and their inclusion in the 15 minute frames show increased lag at some times, such as during storms?
  * Do any events appear to be actually outside the boundaries of the service area? (Being careful about anonymization.) Maybe this is the kind of thing that might belong in an audit page for data properties? Probably put it in the footer, not the top of the screen.
  * Does the dashboard have number of customers?
    * It seems to be static "540,000 customers" in text (TODO verify how the % out is calculated)
    * The map region is also smoother and missing the kinds of carveouts on our outline. Why?

## Low Priority

### Health Report for Data Import

* [ ] A report component (or set of components) as a sort of health dashboard that checks for missed updates in the dataset. Maybe a calendar? Show a color for each day depending on how many updates were missed. Then allowing clicking on a day to see a list of missing updates.
  * Heartbeat gaps are the source of truth for missed updates, regardless of cause (fetch errors, push errors, missed cron triggers). Workflow error emails undercount them. This could change if heartbeat is truncated.
  * Also flag stale data: the feed can keep serving the same timestamp while the fetch succeeds, e.g. Nov 5, 2026 from 12:20am to 4:35am (then a 0/0 snapshot, then intermittent 404s until about 2pm). Could also add a warning in the fetch workflow when the upstream timestamp hasn't advanced in about an hour.
  * We may need a way to label likely or known erroneous data.
  * --allow-empty could enable empty commits to exist when the served data is stale
* [ ] Calendar view with peak affected customers per day determining size/brightness of color behind the day?

### Invert Data Update Pattern

* [ ] Change the sqlite pattern to be inverted? Provide a base sqlite image, updated on some cadence for new visitors, then have the browser replay events up to the current one and keep it in OPFS. manifest.json tracks the latest file available. Use CSV, JSON, or sql .patch to hold new data. This would preserve offline querying, but require using up some visitor disk space. It's the browser's job to decide caching strategy, so that isn't really an issue.
  * Using a gh-pages branch for this makes the update much smoother for GitHub, because it can use git diff to natively do cache invalidation and CDN updates, instead of needing a full tarball of the site. An update to site code only touches the site, and an update to built data only touches the data. In fact, we can just use a patch commit via the API instead of checking out the whole branch to make the commit. We also don't need an action cache, keeping the actions as simple as possible.
  * Rely on webapp polling for updated data availability.
  * This also lets the full heartbeat file exist only in the built gh-pages branch, avoiding steady bloat of the data branch.
  * Every so often, we can reset git history on that branch when the main sqlite file changes, using an orphan branch to preserve only the current state, though it should be fully regenerable. The main issue is just not disrupting the site by deleting it while rebuilding.
  * After some years, we'd need to stop assuming a visitor wants all data and make that slightly more opt-in. Which is its own challenge for managing what is or isn't in the dataset, and occurs separately from how the data is delivered and kept up to date. This would affect all or most UI elements that interact with time.
  * Note that this shift would improve many things: cleaner data branch, reduced build complexity (cleanly separate app and data updates without maintaining a pair of Actions caches), lower load on Actions (especially if GitHub modernizes the runner to make it lighter weight), respect visitor bandwidth, remove the need for jsdelivr (or even stop the separate usage of heartbeat.json and the db), reduce latency for data updates, and enable offline app usage. The main motivations for allowing latency were a) politeness to the build resources and b) avoiding competition with the official dashboard. This will provide an improvement on (a). And (b) is still philosophically the case, but introducing an arbitrary delay isn't necessary; we should still keep the current outage map off of the front page and any outage map should be focused on things the official dashboard doesn't do, like show the evolution of events over time.
  * This can be split between 1) the simplified gh-pages build, data branch, and cache-invalidation and 2) in-browser patching. The latter introduces new browser compatibility and cache invalidation issues. Probably still worth it. May want to add some kind of telemetry for errors, if feasible.
* Show a warning if the old db is missing? Maybe suggest refresh in a red banner and disable new queries until then?

### Outage periods

* [ ] Distinguish outages in different regions? An outage period might be localized just on its own, or it could be localized to distinguish multiple simultaneous outages with distinct starting and ending times and other stats.
* [ ] Combined timeline with outages of multiple sizes?
* [ ] Additional Stats? Something about how fast the incidents came in and then how fast they were resolved.

### Improve Indicators for Off-map Incidents

* [ ] In the future, this could be improved, but it is solid right now. The clickable region could be more continuous and reasonably centered on the mouse. The relations between incident count, customer count, distance to incidents/customers, line thickness, line color/intensity, etc are not clear. Number of customers is likely more important than number of incidents, though incidents are the locations of those customers. Perhaps the color's thickness could correspond to distance?
  * Points are currently projected along a line to the viewport's center and caught at the border, not projected to the nearest border point. This preserves angle but might be causing some of the variable or potentially unexpected level of movement along the border. Projecting directly to the viewport's edge would cause points to pile up at the corner. A blend that considers distance might or might not be an improvement.
    * The issue is that the further away a point is, the more distance dominates the lateral offset from the viewport. The user effectively sees parallax from the "wrong" angle: top down. And they need to use parallax to infer distance, rather than distance allowing the prediction of parallax while both remain visible.
  * Smooth joining and splitting is already implemented, but points entering the edge and bars going around the corner could be more "satisfying" in a future version.
  * Maybe the minimum width of incidents along the border should be reduced?
  * This is similar to a video game minimap showing more-distant activity. But those often aren't great. Sometimes they are intentionally limited. And they often aren't handling large numbers of points with large variations in size.
  * Many people may lack an intuitive grasp of this kind of projection onto a viewport's edge, and how to expect it to change as they scroll around; this includes how fast points at different distances move along the sides or top or switch from side to top over increasing distances. That's not to suggest that a circular viewport would help for that phenomenon. And a rectangle remains the better use of screen space.

### Data Normalization

* [ ] Consider normalizing stored times to absolute time (e.g. UTC), when possible. Only impacts one hour per year. UTC access time information is already in the commit messages generated by the Action.
* [ ] As of 2026-12-29, only one incident without a location is known to have previously had a location. None went from no location to having a location. No location means (0,0) with a small offset. A data cleanup could carry a location forward or backward in time.

### Misc

* [ ] Can we make estimates that we think are better?
* [ ] Consider using other datasette features, such as SpatiaLite for SQLite and [geospatial plugins](https://datasette.io/for/geospatial)
* [ ] Better label possible gaps, like short outages? These would impact total customer hours during outages, but might not be significant. Still, avoiding the projection of overconfidence would be good. We also don't know exactly when power was restored.

### Additional Data Sources

* Pull in weather data or accurate day/night info in order to annotate charts?
* Other electricity providers?
* Compare to official AES reliability or related metrics?

### Revist

* As of 2026-12-28, no UMessage messages have been observed.
  * If they start appearing, they could go on the Explore page or a table page.

## Out of Scope

* Real-time parity with the official dashboard. Implementing this feature could count as creating a substitute for the official dashboard. This project is focused on understanding historical facts. While data refresh is handy, any such feature should be focused on ease of use and historical context, not attempting to provide the most up-to-date data possible.
* Deanonymization of incident location
  * We could remove the current bad and changing anonymization, then add a better per-incident, once-per-incident, in-any-direction shift.
  * Done instead: each incident stays at its first reported spot unless it's really relocated, which stops the wandering without deanonymizing anything (see quirk #9 in [schema.md](schema.md)).
