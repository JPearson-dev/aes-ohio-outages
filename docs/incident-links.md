# Do incidents split or merge?

Checked 2026-12-28 against `history.db`: 7,264 incidents from September 5 to December 28, 2026. Merges are now tracked (see [What's built](#whats-built)); splits aren't.

**Short answer**

* **Merging is real and trackable.** When a larger incident appears, smaller ones next to it often leave the list in the same update. A simple rule finds 227 of these, about 9 in 10 of them genuine.
* **Splitting is only trackable for `T` incidents** (probably transmission, see quirk #11 in [schema.md](schema.md)). When one ends, small `D` incidents sometimes appear around it. For ordinary `D` incidents, most possible splits can't be told apart from unrelated incidents nearby. Not built yet.
* **Neither is common.** Merges explain about 4% of the times an incident leaves the list.

The feed never says that two incidents are related. Its only per-incident fields are ID, location, customers, county, indicator, start and estimate, so any link is inferred.

Checked again on 2026-12-30 with `D` and `T` incidents separated, which is where the `T` findings come from.

## How this was checked

In a storm, incidents come and go near each other all the time, so a match alone proves little. Each pattern was counted when both halves happened in the same update, then again with the halves 2 to 4 updates apart, in either direction. The second count is the "by chance" figure below. Updates next to a hole in the data were left out.

Distances compare two locations as AES showed them, one update apart. No positions were combined (see quirk #9 in [schema.md](schema.md)).

September 20-22 is counted separately, because that storm has so many incidents close together that chance matches are much more likely.

## Merging

**The rule:** an incident leaves in the same update that a new one appears, and the new one

* is within 1 km,
* has more customers, and
* has a reported start no later than the old one's.

| Period | Incidents merged | By chance |
| --- | --- | --- |
| September 20-22 storm | 136 | 13 |
| Rest of September and October | 48 | 3 |
| November and December | 43 | 1 |
| **All** | **227, into 183 new ones** | **17** |

The rule was chosen using all of this data, so check it again on newer months before relying on it.

What supports it:

* **Timing.** Outside the September storm, when an incident of 10 or more customers appeared within 0.5 km of a smaller one, the smaller one left in that same update 69 times out of 83. The usual rate is around 12%.
* **Start time.** A new incident normally has a start 5 to 25 minutes old. These take over the start of the one they replace, or an earlier one.
* **It fits how outages get reported.** The likely story is that a few calls come in as small incidents, then get grouped under one larger incident once the cause is known. That's a guess; AES doesn't say.

Examples (times are the update when the larger one appeared):

* November 21, 12:20 PM: `1823076` (18 customers) became `1823093` (323).
* December 24, 2:05 AM: `1827433` (2) and `1827435` (3) became `1827440` (117).

Limits:

* **Customers don't add up.** The new incident is typically about 7 times the size of what it replaced, and matched exactly in only 5 of 183 cases. Size can't confirm a link.
* **27 of the 227 fit more than one new incident**, so those links are less certain.
* **Merging into an incident that's already listed** is rarer. In 29 cases a neighbor within 2 km took over the start time of an incident that was leaving, against about 2 by chance. A neighbor growing by exactly the leaving incident's customers mostly happens by chance when only one customer is involved.

### By type

* **Nearly all merges are `D` into `D`:** 231 of the 237 incidents have a `D` match, and 7 have a `T` one (one incident has both). No `T` incident merged into anything. So the figures above are really about `D`, and separating the types doesn't change them.
* **A new `T` incident can replace `D` ones much farther away than 1 km, but that has clearly happened only once.** On November 5 at 3:05 PM, 83 `D` incidents (1,100 customers) left as five `T` ones appeared. 79 were within 10 km of one, but only 5 within 1 km, so the rule misses most of them. One event isn't enough to base a wider rule on.

### What it means for the site

* **"Leaving the list soon"** (green) usually means power is back, but not for these, about 4% of all departures.
* **How long an outage lasted** is a little short for a merged incident. Half of the new incidents replaced one that had been listed for 15 minutes or less.
* **Incident counts** are slightly high. Customer totals are not affected, since the old one leaves as the new one appears.

## Splitting

This was the original question: does a large outage get partly fixed, then continue as smaller incidents?

| What was looked for | Found | By chance | Verdict |
| --- | --- | --- | --- |
| A large incident (20+) shrinks or leaves as a smaller one appears within 1 km | 75 of 759 | about 30 | Something is there, but about 4 in 10 would be wrong |
| Same, and the new one's start is no later than the old one's | 24 of 759 | about 4 | Believable, but too few to build on |
| Same, but with a matching restoration estimate instead | 1 of 759 | about 1 | No use |
| An incident shrinks by exactly the size of a new neighbor (5+ customers, within 1.5 km) | 5 of 1,199 new incidents | about 0 | Real but very rare |

The clearest example is October 2, 7:20 AM: `1815158` went from 422 customers to 9 as five new incidents (103, 47, 3, 2 and 1 customers) appeared, all with its 6:36 AM start. Even there, the five were listed for only that one update, while the original stayed until 9:35 AM.

Partial restoration mostly shows up as **the same incident shrinking**. The incident panel's customer chart already shows that.

That table includes both types, and mostly describes `D`.

### When a `T` incident ends

This is the exception. After a `T` incident is fixed, the places still without power can show up as new `D` incidents.

**The rule:** a `D` incident appears in the same update that a `T` one leaves, and

* is within 5 km,
* has a start 0 to 5 minutes *before* the `T` incident's, and
* that start is over 30 minutes old.

It finds 52 new incidents, from 10 of the 48 `T` incidents that ended. By chance there would be about 1. Outside the September storm it's 41 new incidents from 8, with no chance matches at all.

| `T` incident ended | Customers just before | New `D` incidents | Their customers |
| --- | --- | --- | --- |
| September 20, 10:35 PM (`298899`) | 123 | 10 | 68 |
| November 13, 12:05 AM (`299511`) | 387 | 15 | 1,148 |
| November 24, 10:50 AM (`299629`) | 1,452 | 16 | 2,259 |

The other seven each left 1 to 3 small incidents behind.

* **The first check missed these** because it mostly looked for identical start times. These starts are usually 1 to 3 minutes earlier, perhaps from when customers' meters or calls first reported it.
* **Customers don't add up here either.** In two of the three large cases, the new incidents have more customers than the `T` one had left.
* **Many are brief.** In the two November cases, every new incident was gone by the next update. AES may have been closing the `T` incident by confirming its last areas one at a time, but that is a guess.
* **Most of these come from three events**, so the rule needs more data before its accuracy is certain.
* **It doesn't carry over to large `D` incidents.** With the same rule, `D` incidents that had reached 100 customers left 9 new ones behind outside the storm, against up to 3 by chance. During the storm, chance matches were as common as real ones.

## Other things that were ruled out

* **Matching start times alone.** Neighbors often start in the same minute because one event caused both. It only means something when one leaves or shrinks as the other appears.
* **Old and new listed together for an update.** This would have meant customers were counted twice during a handover. It looked common at first, but nearly all of those were pairs that had appeared together.
* **A new incident with an old start time** isn't enough either. Of the 454 whose start was over 45 minutes old, about 6 in 10 had no earlier incident with the same start within 1 km.

## What's built

* `build_history_db.py` applies the merge rule and fills the `probable_merge` table (see [schema.md](schema.md)). It finds slightly more than the table above, 237 incidents into 192, because it also covers updates near a hole in the data. It still skips a merge that would fall inside one.
* The incident panel says "Probably became incident N" and "Probably includes earlier incident N", with links both ways. If an incident fits more than one new one, it says "Probably became one of", and each of those says "Might include".
* **The green highlight is unchanged.** It means an incident is leaving AES's list, and a merged one is. The map shows what AES reported rather than our guesses.
* **Totals, charts and outage lists don't use this**, since about 1 in 13 links would be wrong.
