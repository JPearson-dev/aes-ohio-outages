---
---

# Outage archive: product discovery report

*1 January 2027*

## 1. Summary

**The opportunity is memory, not another live map.** The provider's feed shows the present and discards the past. The archive keeps two things the public otherwise loses: how each outage unfolded, and what customers were told while it did.

**Main conclusions**

1. **Build around events.** A page that starts live during a storm and becomes a permanent, citable record serves every user group. It also keeps running costs low, because finished pages never need recomputing.
2. **The most distinctive live feature is a better answer to "how long?"** Your own figures show a fixed guess beating the posted estimate: median error of 45 minutes against 92. The idea needs a proper backtest before anyone relies on it (section 3.3).
3. **Lead with customer-hours without power.** Merges and splits barely affect it. Incident counts, average durations and "customers interrupted" are much more fragile.
4. **Don't claim trends yet.** Four months covers roughly one autumn. Event records and estimate accuracy are supportable now. Seasonal and year-over-year claims are not.
5. **Don't publish raw snapshots without thought.** Repeated noisy coordinates for one incident can be averaged to undo the anonymization.

**Recommended direction:** event records as the core, a remaining-time estimate as the live feature, a reliability ledger that fills in over a year, and a documented dataset as a by-product.

**How claims are labeled:** *Fact* comes from your brief or a cited source. *Inference* is reasoned from those. *Speculative* is worth testing but unproven.

### Material assumptions

- **Provider:** probably AES Ohio (*inference*). The sample names Montgomery and Clark counties and about 24 counties in total, and AES Ohio describes its territory as 24 counties across 6,000 square miles. The Ohio regulatory material below depends on this.
- **Archive period:** roughly September through December 2026, based on the sample date.
- **Operator:** one person or a small team, with no staff on duty during storms.
- **End of an incident:** "left the feed", never "restored".

## 2. Interpretation of the opportunity

The feed can be read in three ways, and each leads to a different product.

| Reading | The data is… | Leads to |
|---|---|---|
| Physical | An imperfect measure of who lacks power | Event records, reliability measures |
| Communicative | A series of statements by the provider: counts, estimates, revisions | Estimate accuracy, "what was said when" |
| Institutional | A partial, independent parallel to official reliability reporting | Regulatory comparison, policy analysis |

The communicative reading is the least obvious and the best supported. Whether power was truly out at a given moment is uncertain. What the feed said at that moment is certain.

**What this should not try to be**

- A replacement for the provider's live map or its outage reporting.
- A source of truth on whether a specific address has power.
- A recalculation of official reliability indices.

## 3. What the data makes possible

### 3.1 Derived information

| Derived item | How | Confidence |
|---|---|---|
| Customers out over time, system and county | Direct from snapshots | High |
| Customer-hours without power | Customers out × time between snapshots | High outside gaps |
| Incident timeline | Follow the ID; track count, estimate and listing status | Good, apart from merges and returns |
| Duration range | Start from `OutageTime`; end falls between the last sighting and the next snapshot | Good; always a range |
| Partial restoration | Drops in customer count within an incident | Moderate; may also be re-scoping |
| Reporting delay | `OutageTime` to first sighting | Moderate |
| Estimate history | Each set, change, bump and removal | High as a record of statements |
| Provider "storm mode" | Mass estimate changes and alert messages | Speculative |
| Outage episodes | Periods when customers out or new incidents rise well above baseline | Good once thresholds are tuned |
| Share affected | Customers out ÷ customers served | Needs outside data |

**Scale example.** News reports put AES Ohio at more than 527,000 customer accounts or about 539,000 customers. The sample's 5,498 customers out is therefore about 1% of the system. Held for one hour, that adds about 0.6 minutes to the average customer's yearly outage time.

### 3.2 Which measures survive the data's quirks

| Measure | Merges and splits | Gaps | Missed short outages |
|---|---|---|---|
| Customers out at a moment | Unaffected | Missing | Unaffected |
| Customer-hours | Nearly unaffected | Understated unless filled | Slightly understated |
| Peak customers out | Unaffected | May be missed | Nearly unaffected |
| Number of incidents | Distorted | Understated | Strongly understated |
| Typical incident duration | Distorted | Blurred | Overstated |
| Customers interrupted | Double-counted | Understated | Understated |
| Average restoration time per customer | Distorted through its denominator | Blurred | Overstated |

**Practical rule:** headlines use the first three rows. The rest appear with a range or a caveat.

**Customers interrupted can be bracketed rather than guessed:**

- **Low figure:** add up the increases in the system total. This undercounts when new outages and restorations offset each other.
- **High figure:** add up every increase within each incident, including its first appearance. This double-counts merged incidents.
- Neither figure includes outages that never appeared in a snapshot.

### 3.3 What the estimate-accuracy finding does and does not show

A median error of 45 minutes around a 67-minute guess means **half of these incidents left the feed between 22 and 112 minutes after their first estimate**. A range is therefore a more natural answer than a single time.

Reasons for care:

- **Same-data fitting.** The 67-minute figure was apparently chosen using the incidents it was tested on. It needs testing on later ones.
- **Merges may flatter it.** An incident absorbed into a larger one looks like a quick restoration. This biases the guess toward short times.
- **Selection.** It covers only incidents that ever received an estimate, and only the first estimate.
- **Purpose.** The provider may intend a cautious "by this time" rather than a best guess. If so, the fair test is how often power returned *by* the estimate.
- **Elapsed time.** A fixed guess is useless once it has passed. The useful quantity is remaining time, given how long the outage has already lasted.

### 3.4 Traps to design around

- **Visible outages are not typical outages.** Long outages are more likely to be on screen at any moment. The median for all past incidents will be too optimistic for someone looking at a live one.
- **Incident averages are not customer experience.** Many incidents affect one customer. Always say whether a figure is per incident or per customer.
- **Listed once does not mean under 15 minutes.** An outage of up to nearly 30 minutes can fall in just one snapshot.
- **Location is neighborhood-level.** With typical movement of 650 ft and a maximum of 2,300 ft, use areas about a mile across and avoid precise pins.
- **Missing county.** In the sample, `total` is 5,498 and `TotalOut` is 5,495, so three customers belong to no listed county. Show an "unassigned" line so that totals reconcile.
- **Absence is not evidence of power.** An unlisted outage may be unreported, too short or lost in a gap.

### 3.5 What the feed cannot tell you

It gives no cause, crew status, circuit, customer type, planned/unplanned flag or customers served. It offers no confirmation of restoration. Cause is the most significant omission for policy users.

## 4. Users and needs

Grouping users by their relationship to an event is more useful than grouping by profession, because the same person moves between groups.

| Group | Who | Question | Decision it informs |
|---|---|---|---|
| **In it** | Affected households, caregivers, small businesses | How long? Can I trust the estimate? | Stay or leave, move food or medicine, close for the day |
| **Watching it** | Newsrooms, local officials, emergency managers, distant relatives | How bad is it? Is it improving? | Coverage, opening shelters, checking on people |
| **Explaining it** | Journalists, legislative staff, regulators, consumer advocates, complainants | What happened, and how does it compare? | Stories, testimony, questions to the provider |
| **Studying it** | Researchers, teachers, students | What patterns hold, and how good is the data? | Analysis, lessons, methods |
| **Planning for the next one** | Homeowners, facility managers, medical-device users | What should I be ready for? | Backup power, emergency plans |
| **Keeping it running** | The maintainer | Is the data complete? Did the feed change? | Fixes, corrections, caveats |

**How the groups connect.** An affected resident gives a reporter a link. The reporter cites the event page, a legislative aide uses the story, and a researcher checks the method. The object passed along is **a stable link to a specific event or figure**, which is a strong argument for permanent pages over an adjustable dashboard.

**Easily missed needs**

- People in an outage are on phones, often with low battery and congested networks.
- Caregivers need to follow a place where they are not.
- Journalists need to know what they *cannot* claim as much as what they can.
- People complaining to a regulator need a dated record, and the live map has already erased it.

### Why regulatory users may care now

These are *facts* if the provider is AES Ohio:

- Ohio utilities report interruption frequency and duration each year by March 31. Major events and transmission outages are excluded from the performance standards but reported separately.
- Missing the same standard two years running is a violation.
- AES Ohio paid a $150,000 fine and contributed $100,000 to bill assistance over reliability standards in 2021 and 2022.
- For 2025, AES Ohio was the only major Ohio utility whose customers lost power less often than the year before, though restoration took slightly longer.
- Public comments on the state's draft 2025 reliability report close January 6, 2027, under case 26-0240-EL-SRR.

## 5. Product concepts

### Concept A: The event record

**Organizing principle:** the outage episode, such as a storm, equipment failure or unusual day.

The home page shows the current state and a list of past events. When an episode begins, a page opens automatically. It updates live, then settles into a permanent record with a timeline, map, customer-hours, estimate history and data-quality notes. Quiet periods get a monthly summary page.

- **Strongest for:** journalists, officials, teachers and the curious public.
- **Advantages:** works with four months of data, is naturally shareable, and is cheap to host.
- **Weaknesses:** hides everyday small outages, and depends on sensible event boundaries.

### Concept B: The second opinion

**Organizing principle:** an active outage near a place you care about.

A light page answers three questions: what is listed near here, how long similar outages have lasted, and how this posted estimate has behaved so far. There is little else to browse.

- **Strongest for:** affected households and caregivers.
- **Advantages:** answers the most urgent question, and nothing in the provider's feed offers the same answer.
- **Weaknesses:** must work during storms, carries safety responsibility, and may be wrong in the most unusual events. Use is highly uneven.

### Concept C: The reliability ledger

**Organizing principle:** place and period, as in "Greene County, 2027".

Comparable pages for counties, and perhaps legislative districts, show customer-hours, worst days, long outages and estimate accuracy. Every figure carries its definition and range.

- **Strongest for:** regulators, legislators, advocates and researchers.
- **Advantages:** grows in value each year and supports accountability.
- **Weaknesses:** thin until about a year of data exists, needs customers-served figures, and invites misleading comparison with official indices.

### Concept D: The open archive

**Organizing principle:** the dataset itself.

A documented download, codebook, known-issues list and a few worked examples, with almost no application.

- **Strongest for:** researchers, data journalists and classes.
- **Advantages:** least upkeep, and useful even if nothing else is built.
- **Weaknesses:** nearly invisible to the public, and raises privacy and redistribution questions.

### Comparison

| | A: Event | B: Second opinion | C: Ledger | D: Archive |
|---|---|---|---|---|
| Useful with four months of data | Yes | Yes, after a backtest | Barely | Yes |
| Value during a storm | Medium | High | Low | None |
| Value a year later | High | Low | High | High |
| Upkeep | Low to medium | Highest | Low | Lowest |
| Harm if wrong | Medium | High | Medium | Low |

**These mostly complement one another.** All four need the same cleaned incident timelines and coverage log. The real competition is for the home page: B says "find your outage", A says "see what happened", and C says "look up a place". **Recommendation:** A as the home page, B as a panel within live events, C as an index that appears once the data supports it, and D published alongside.

## 6. Feature inventory

### Live use

**F1. Remaining-time range from similar outages**
- **Who and when:** affected people and caregivers during an active incident.
- **Shows:** for example, "Of past outages this size still listed after two hours, half left the feed within X to Y more." It updates as time passes.
- **Draws on:** incident timelines, size, elapsed time, D or T, time of day, and the number of other active incidents.
- **Why:** supports stay-or-leave decisions with a range instead of false precision.
- **Depends on:** a backtest on unseen incidents, sensitivity to possible merges, and enough similar cases. Withhold it when cases are few or the event exceeds anything in the archive.

**F2. Estimate history for an incident**
- **Who and when:** affected people deciding whether to trust the posted time, and journalists afterward.
- **Shows:** the first estimate, every change, and whether changes came just as the old time expired.
- **Why:** an estimate pushed back four times means something different from one that has held.
- **Depends on:** only the archive. It makes no prediction, so it can launch before F1.

**F3. "Is this unusual?"**
- **Who and when:** newsrooms, officials and the public at the start of an event.
- **Shows:** how the current total ranks against the archive, with its period stated: "higher than 97% of readings since September 2026."
- **Why:** a raw figure such as 5,498 means little to most readers.
- **Depends on:** honest labeling while the archive lacks a summer and a full winter.

**F4. Restoration phase**
- **Who and when:** officials and reporters mid-event.
- **Shows:** whether the event is growing, in bulk recovery or in its long tail, by plotting customers out against active incidents. Customers often fall quickly while many small incidents remain (*inference to test*).
- **Why:** "90% restored" and "300 repairs remaining" can both be true. Showing both prevents misleading coverage.

**F5. Followed area**
- **Who and when:** caregivers, people with second homes, and facility managers.
- **Shows:** listed incidents within a broad area the user picks, with wording that nothing listed does not mean power is on.
- **Depends on:** mile-scale areas. Keep the choice in the link or browser, so no account or stored location is needed. Alerts would be a separate, larger commitment.

**F6. Low-power page**
- **Who and when:** anyone on a weak connection or low battery.
- **Shows:** a text-first page with totals by county, active incidents, estimate histories and data age. No map loads unless requested.
- **Why:** it suits the conditions people are actually in, and serves screen-reader users.

### Event records

**F7. Automatic event page** *(core feature)*
- **Who:** everyone, as the shared reference.
- **Shows:** start, peak and end; customer-hours; counties affected; largest incidents; estimate performance; weather; gaps; and a plain-language summary generated from fixed rules.
- **Why:** it creates a record without requiring staff during storms.
- **Depends on:** clear rules for event boundaries, including back-to-back storms. Allow the maintainer to rename, join or annotate events.

**F8. Replay**
- **Who and when:** journalists, teachers and officials reviewing an event.
- **Shows:** the event in 15-minute steps, with optional weather warnings and a marker for each mass estimate change.
- **Why:** reveals sequence, such as whether outages tracked the storm front or followed it.
- **Depends on:** the fixed first-reported location, so noise does not look like movement. Gaps must appear as gaps.

**F9. Compare events**
- **Who and when:** reporters and officials asking, "Was this handled better than last time?"
- **Shows:** events aligned at their peak, as a percentage of peak customers still out after 3, 6, 12 and 24 hours.
- **Why:** separates the size of the damage from the speed of recovery.
- **Depends on:** pairing with weather severity. Otherwise it invites unfair comparison.

**F10. The last to be restored**
- **Who and when:** journalists, legislators and advocates after an event.
- **Shows:** what remained after 90% and 95% of customers were back: incident sizes, broad areas and waiting times.
- **Why:** system totals hide these people. In the sample, one customer had been out for about 11 hours, with an estimate another five hours away.
- **Depends on:** coarse geography and care with single-customer incidents. Small incidents may also be new ones, not leftovers.

**F11. Citable facts**
- **Who and when:** journalists on deadline, students and legislative staff.
- **Shows:** each key figure with a ready sentence, its definition, time range, limitation and permanent link. Corrections are logged, not silently applied.
- **Why:** the caveat travels with the number.

### Accountability and policy

**F12. Two views of reliability: as lived and as regulated**
- **Who:** regulators, legislators, advocates and journalists.
- **Shows:** total customer-hours, then the same total after removing likely major-event days and T incidents, with the difference named.
- **Why:** the gap can be large. Statewide in 2025, the average customer went 3 hours 22 minutes without power counting everything, and about two hours after exclusions.
- **Depends on:** confirmation of what T means. The official threshold uses five years of daily outage data, so the archive cannot reproduce it. Use official major-event dates once filed, and label earlier guesses as provisional.

**F13. Estimate scorecard**
- **Who:** journalists, regulators, the provider and researchers.
- **Shows:** how often outages ended by the first estimate, typical error early and late, number of revisions, and differences between ordinary days and storms.
- **Why:** outage counts are officially reported, but I found no requirement in the reliability rule to report estimate accuracy. This may be the archive's most original public contribution.
- **Depends on:** presenting both accuracy and "restored by" rates, so that a deliberately cautious estimate is judged fairly.

**F14. Threshold explorer**
- **Who:** legislative staff, advocates and reporters evaluating compensation rules.
- **Shows:** how many customers were in incidents lasting beyond a chosen limit, such as 12, 24 or 48 hours, and how this changes if major events are excluded.
- **Why:** there is a live policy example. House Bill 1014, introduced in September 2026, proposed automatic credits of at least $50 after qualifying prolonged or repeated outages. That legislative session has ended, so the bill would presumably need reintroduction (*inference; status not confirmed*).
- **Depends on:** reporting a range. Partial restoration and merges make exact customer counts impossible, and repeat outages for one household cannot be identified.

**F15. Place profiles**
- **Who:** county officials, local reporters and residents.
- **Shows:** customer-hours per 1,000 customers, worst days, long outages and estimate accuracy by county.
- **Depends on:** customers served by this provider in each county. Without it, rankings mainly show population. Legislative districts are possible, but noisy near boundaries.

**F16. Recurring trouble areas**
- **Who:** residents, local officials and advocates.
- **Shows:** mile-scale areas with more separate outage days than expected.
- **Why:** repeated small outages rarely make the news.
- **Depends on:** at least a year of data and an adjustment for customer density. Say "area with repeated reports", never "bad circuit". New state reporting requirements call for more detail on individual circuits and substations, which could provide a check.

### Research, education and planning

**F17. Two-layer dataset**
- **Who:** researchers, data journalists and students.
- **Contains:** an easy table with one row per incident, plus system and county time series. A codebook separates reported fields from derived ones.
- **Why:** most users should not have to rediscover the quirks.
- **Depends on:** redistribution rights and the location safeguards in section 7.

**F18. Messy-data lessons**
- **Who:** statistics, data-science, civics and journalism teachers.
- **Offers:** short investigations with fixed data extracts:
  - Why do outages on screen last longer than average?
  - How do you count things seen only once?
  - Is "customers affected" the same as "people affected"?
  - How would you judge an estimate fairly?
- **Why:** a local, consequential dataset with documented flaws is rarer than a clean one. Fixed extracts mean answer keys don't break.

**F19. Backup planner**
- **Who and when:** households, medical-device users and small businesses, before an outage.
- **Shows:** what share of customers' outages in the archive would have been covered by 2, 4, 8 or 24 hours of backup.
- **Why:** it makes the archive useful on ordinary days and turns history into a purchase or safety decision.
- **Depends on:** weighting by customers, not incidents, and a clear warning that the archive does not yet contain a worst case. Medical users should be directed to plan beyond it.

**F20. Dangerous-weather hours**
- **Who:** emergency managers, public-health researchers and journalists.
- **Shows:** customer-hours without power during extreme heat or cold, by county.
- **Why:** ten hours out in mild weather and ten hours out at 5°F are not equal harms, but ordinary reliability measures treat them alike.
- **Depends on:** historical temperature data, which is readily available.

### Trust and upkeep

**F21. Coverage log**
- **Who:** researchers, journalists and the maintainer.
- **Shows:** every missing period, its likely cause, and which events and figures it affects. Pages overlapping a gap show a notice automatically.
- **Why:** without it, a collection failure looks like a quiet day. Outages themselves may also disrupt collection.

**F22. Feed-change log**
- **Who:** the maintainer first, then researchers.
- **Shows:** changes in field behavior, typical update patterns, estimate practices, ID sequences and alert usage.
- **Why:** over several years, a change in how the provider reports could be mistaken for a change in reliability.

**F23. Periodic bulletin**
- **Who:** local newsrooms, officials and interested residents.
- **Offers:** an automatic monthly summary and a notice when an event record is finalized, by feed or email.
- **Why:** most people will not visit between storms. This may reach more users than any dashboard.

## 7. Trade-offs, dependencies and risks

### What depends on what

| Foundation | Needed by |
|---|---|
| Cleaned incident timelines, including returns | Nearly everything |
| Coverage log (F21) | All historical figures |
| Event-boundary rules | F7–F10 |
| Validated backtest | F1 |
| Customers served by county | F15, parts of F12 |
| Confirmed meaning of T | F12 |
| A full year of data | F15, F16, seasonal use of F3 |
| Weather history | F20, and fair use of F9 |

### Main tensions

- **Live service or public record.** A live tool raises expectations of uptime when demand peaks. If capacity is limited, protect the record. Live pages can be simple files refreshed every 15 minutes, which also handles traffic spikes cheaply.
- **Helpful or falsely reassuring.** F1 could lead someone to wait when they should leave. Show ranges, state the basis, and link to the provider for reporting and emergencies.
- **Openness or privacy.** Publishing every snapshot would expose many noisy points per incident. **Publish only the fixed first location, ideally rounded to an area.** For single-customer incidents, consider county-only location in the historical data, since a long outage at a near-identifiable home may be sensitive.
- **Familiar measures or accurate ones.** Names such as SAIDI or CAIDI invite direct comparison with official filings. Use plain names, and explain the relationship separately.
- **Scrutiny or neutrality.** Event pages should state what the feed said and what followed. Keep interpretation out of automatic text. This protects credibility with both the provider and its critics.
- **Automation or judgment.** Rules can find events but cannot explain them. Optional maintainer notes are valuable, but no page should require them.

### Handling merges without reconstructing them

1. Use customer-hours and totals for headlines.
2. Flag departures where a larger incident appeared or grew nearby at the same time.
3. Calculate duration and estimate accuracy with and without flagged incidents. If the answer changes materially, publish the range.
4. Treat an incident as ended only after it has been absent for several hours, because some return.

### External risks

- The provider may change, restrict or remove the feed.
- Terms governing archiving and republication are unknown.
- One storm can dominate any short-period average.

## 8. Overlooked opportunities

1. **Help the provider improve.** If simple history beats posted estimates in a fair test, that is a constructive, low-cost finding. Sharing the method first could produce better public information than any website.
2. **Extend the history backward.** The federal EAGLE-I dataset holds county-level customers out at 15-minute intervals from 2014, with a 2025 file released in 2026. It lacks incidents and estimates and may combine providers within a county. It could still show whether an autumn was typical. It shares a limit with your archive: outages under 15 minutes are not reliably captured.
3. **Use the March 31, 2027 filing as a free validation.** The utility's 2026 report should cover the archive's first months. Past filings listed major storms by start date and described transmission outages. Similar detail would test event detection and the meaning of T.
4. **After-action support for emergency managers.** Hourly customers out by county can be compared with when shelters opened or messages went out.
5. **A civic evidence file.** A printable, dated history for one event and broad area could support complaints, insurance queries or public comments. It must say that it does not prove an outage at an address.
6. **ID gaps as a clue** *(speculative)*. Sparse, nearly monotonic IDs may mean many tickets never appear publicly. The rate at which IDs advance might indicate workload or hidden short outages. It could equally reflect unrelated ticket types.
7. **Outages with no weather** *(speculative)*. Comparing with warnings and wind reports could separate blue-sky failures from storm damage, which partly compensates for missing causes. Statewide, equipment and line failures made up nearly a third of outage time in 2025, and trees and vegetation 27%, excluding major events and transmission outages.
8. **The feed as a transparency case study.** What utilities publish, omit and overwrite is a policy question in itself. The documented quirks could support a proposed minimum standard for public outage data.
9. **Adding neighboring providers.** The public value would be comparison of the *same storm* across territories, not one larger map. Definitions of customer, incident and estimate may differ, so compare recovery curves before rankings. Avoid wording such as "the system" now, so that adding providers later is easier.

## 9. Open questions that could change the design

| Question | Why it matters | How to find out |
|---|---|---|
| How often does the feed actually update? | If faster than 15 minutes, many missed outages are recoverable | Poll more often for a short trial |
| Are planned outages included? | They would distort reliability and duration figures | Ask the provider; look for weekday-daytime clusters |
| Is the estimate a best guess or a cautious limit? | Determines what fair scoring means | Ask; check the share ending by the estimate |
| What is a "customer"? | Affects every rate and the word "people" | Ohio's rules define it as a person with an agreement to receive service; the feed may count accounts or meters |
| Does T match the official meaning of transmission? | Determines whether F12 is valid | Compare with annual filings |
| Why do incidents vanish and return? | Changes end times and estimate scoring | Check for clustering around gaps and storms |
| May the data be archived and republished? | Could block F17 | Review terms; ask |
| How many customers are served per county? | Required for fair place comparisons | Provider filings or modeled federal estimates |
| Do customers receive different estimates by text or phone? | F13 may judge only one channel | Ask the provider or affected customers |
| Who will maintain this, and for how long? | Decides whether live features are responsible | Internal decision |

## 10. Suggested sequence

Each stage should earn the next.

1. **Check the foundations.** Run the analyses in Appendix B and trial faster polling. *Continue if the measures hold up when possible merges are removed.*
2. **Publish the record.** F7, F21, F11, F2 and F6, covering past events first. *Continue if event pages need little manual correction.*
3. **Add live judgment.** F3 and F4, then F1 only if it beats the posted estimate on unseen incidents, including storms.
4. **Open the data.** F17 and F18, once rights and location safeguards are settled.
5. **Grow the ledger.** F12–F16, F19 and F20 as the archive passes a year and official filings allow comparison.

**If only one thing is built:** F7 event pages with F2 estimate histories. Together they use what is unique about the archive, require no prediction, and serve every group.

---

## Appendix A: Plain definitions

| Term | Definition |
|---|---|
| Customers out | Sum of customers across listed incidents in one snapshot |
| Customer-hours | Customers out × hours, added over time; gaps are left out and reported |
| Incident duration | Reported start to a point between last sighting and next snapshot, shown as a range |
| Left the feed | Absent long enough that return is unlikely; not proof of restoration |
| First-estimate error | Time between the first posted estimate and leaving the feed, early or late |
| Restored-by rate | Share of incidents that left the feed by the estimate |
| Event | A continuous period clearly above normal levels, under published rules |
| Long tail | The period after 90% of peak customers are no longer listed |

## Appendix B: Analyses to run first

| Analysis | What the result would change |
|---|---|
| Test remaining-time ranges on later incidents not used to build them | Whether F1 is built |
| Repeat with likely merges removed | Whether the 67-minute finding stands |
| Signed estimate error: early versus late | Whether estimates are biased, cautious or simply noisy |
| Share of customer-hours from the largest 1% of incidents and worst five days | Whether events or everyday outages deserve the home page |
| Estimate error in storms versus ordinary days | Whether F1 needs a storm mode or a cutoff |
| Short trial at faster polling | How many outages are missed, and whether to change collection |
| Size, duration and location spread of T versus D | How confidently T can be labeled |
| Timing of vanished-and-returned incidents | How long to wait before declaring an end |
| Customer-count changes within incidents | Whether partial restoration can be reported |
| Low and high counts of customers interrupted | Whether the range is narrow enough to publish |

## Appendix C: Wording guide

| Avoid | Prefer |
|---|---|
| "Power was restored at 4:15" | "The outage left the provider's feed between 4:00 and 4:15" |
| "5,498 people without power" | "5,498 customers without power" |
| "No outages near you" | "No outages are listed near this area" |
| "The utility missed its deadline" | "The outage stayed listed 90 minutes past the first posted estimate" |
| "Outages are rising" (before a full year) | "This month had more customer-hours than any other in the archive, which began in September 2026" |
| "Average outage: 80 minutes" | "Half of listed incidents lasted under X minutes; half of affected customers waited under Y" |

## Appendix D: Useful outside data

| Source | Adds | Limits |
|---|---|---|
| Annual utility reliability filings | Official totals, causes, major events | Yearly; different definitions |
| EAGLE-I | County history since 2014 | No incidents or estimates; may mix providers |
| Federal EIA-861 reliability data | Comparison with other utilities | Yearly and system-wide |
| Iowa Environmental Mesonet | Archived weather warnings and storm reports, the latter back to 2003 | Reports depend on observers |
| Weather station history | Wind and temperature | Few stations in rural areas |
| Census population and housing | Density, age, vulnerability | Customers are not people; area-level only |

---

**Not checked:** I had no access to the archive itself, so nothing here has been tested against it. I also did not confirm the feed's terms of use, the bill's final status, or the draft state report directly; details of that report come from news coverage and a legislator's press release.

Sources:
- [Ohio rule on distribution system reliability](https://codes.ohio.gov/ohio-administrative-code/rule-4901:1-10-10)
- [Ohio electric rule definitions](https://codes.ohio.gov/ohio-administrative-code/rule-4901:1-10-01)
- [Cleveland.com: comparison of Ohio's six major utilities](https://www.cleveland.com/open/2026/12/how-reliable-is-your-electric-company-see-how-ohios-six-major-utilities-compare.html)
- [Rep. Rader press release on reliability and HB 1014](https://ohiohouse.gov/members/tristan-rader/news/rep-rader-calls-for-utility-accountability-as-ohio-power-outages-become-more-frequent-149861)
- [PUCO FY2025 annual report](https://dam.assets.ohio.gov/image/upload/puco.ohio.gov/empliibrary/files/reports/Annual_Report_FY2025.pdf)
- [AES Ohio fast facts](https://www.aes-ohio.com/fast-facts)
- [Dayton Daily News: reliability settlement](https://daytondailynews.com/local/settlement-over-how-long-aes-ohio-takes-to-restore-power-is-disputed/IJKKASQA6BERVBKAUC53JCRXEA)
- [Dayton Daily News: AES Ohio rate request](https://www.daytondailynews.com/local/breaking-news-aes-ohio-to-seek-higher-rates-again/IPCZFKTIANEWRLNOK2H63MO5VM)
- [Dayton Power and Light 2009 reliability filing](https://www.rds.oeb.ca/CMWebDrawer/Record/455476/File/document)
- [EAGLE-I dataset paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC10915145)
- [EAGLE-I 2025 data](https://impact.ornl.gov/en/datasets/eagle-i-power-outage-data-2025/)
- [EIA reliability metrics](https://www.eia.gov/electricity/annual/html/epa_11_01.html)
- [Iowa Environmental Mesonet weather archive](https://mesonet.agron.iastate.edu/nws/)
