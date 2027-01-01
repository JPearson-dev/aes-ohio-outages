# How AES's expected restoration times behave

Checked 2026-12-30 against `history.db`: 7,264 incidents from September 5 to December 28, 2026. This is about `EstimateTime` in the feed, `estimate_time` in our data and "Expected back" on the site. The site's Estimated Restoration chart shows them as AES gave them (see [site.md](site.md)), without using any of the predictions here.

## Short answer

* **It looks like a mixture.** A default is calculated for each new incident, something reviews expired ones every hour, and storms get separate blanket changes.
* **An expired estimate is usually pushed back within 20 minutes**, by 1 to 5 hours. It isn't a standard amount, and estimates are almost never cleared.
* **It doesn't predict when an incident will end.** Outside storms, 78% end before their first estimate, but a later estimate doesn't mean a longer outage.

"Storms" below means September 5-6 and 20-22, which behave very differently. Everything else is "normal", including a few smaller storms. Updates next to a hole in the data were left out.

## Where the first estimate comes from

**In normal times it's close to a fixed rule: 2 to 3 hours after the start, rounded up to the hour.**

* It's on the hour 98% of the time.
* The start plus 2 hours, rounded up, gives the exact value for 56% of incidents. 84% fall between 1.5 and 3.5 hours after the start.
* It's about the same for 1 customer or over 100, in every county, and in every month.
* About half of incidents under 20 minutes old have an estimate, and about 9 in 10 from then until two hours.
* Most incidents that never get one are short: half ended within 19 minutes of their start.

**It's calculated from the start time, even when the result is useless.** On November 5 at 6:05 PM, 17 incidents got a first estimate that had already passed. All had started at 2:40 PM, and 14 of them were given 5:00 PM.

**In storms, most incidents have no estimate** (18% do, against 80% normally). When one is given, it's usually about 5 hours after the time it was set, rounded to the half hour.

## What happens when it expires

Of 1,321 normal estimates that expired:

| What happened next | Count |
| --- | --- |
| Pushed back in the :05 or :20 update | 958 |
| Incident left the list | 277 |
| Pushed back an hour later | 74 |
| Pushed back in the :35 or :50 update | 11 |
| Still expired over an hour later | 1 |

* **This looks like an hourly pass that runs in the first 20 minutes of the hour.** Anything it misses mostly waits for the next one, instead of being caught in between.
* **It works the same overnight and on weekends.**
* **The amount varies:** 2 hours is the most common (37%), then 3 (26%), 4 (18%), 1 (8%) and 5 (7%). Incidents pushed in the same update often get different amounts, so it isn't one setting for everything. We found nothing in the feed that explains the choice.
* **In storms, expired estimates are often just left there**, sometimes for hours.

Estimates also change before they expire: 750 were pushed back early and 206 were moved earlier.

## Large batches

Outside of the hourly pass, most changes come one or two at a time. The exceptions look like someone, or a storm setting, changing everything at once:

* **September 9, 9:35 PM:** 29 incidents were set to 9:00 AM the next day. At 1:05 AM, 32 were moved back to earlier times, 19 of them already past. By 1:20 AM, 15 of the 32 had been pushed back again as usual.
* **September 16, 7:05 PM:** many were set to midnight or 9:00 AM. Then 74 were cleared at 9:35 and 9:50 PM.
* **September 17, 2:50 PM:** 31 of the 35 incidents listed changed at once, mostly to 8:00 or 9:00 PM.
* **September 21, 6:50 AM:** 35 were set to noon or 1:00 PM, after a night with almost no estimates.

**Clearing an estimate is rare otherwise.** Of 197 cases, 178 were during the September storms or on September 16-18, and only 3 were after September.

## Does it predict anything?

### The estimate itself: no

For the 4,245 normal incidents with a first estimate and a known end:

* **78% ended before it**, typically 77 minutes before.
* **How far away the estimate was had almost no relationship with how long the incident lasted** (rank correlation 0.04, where 0 is none and 1 is perfect).
* **Guessing the same time for every incident does better.** This counts each incident once, at the update where it first got an estimate. Always guessing that it would end 67 minutes after that update (the median) is typically off by 45 minutes, and by 81 on average. AES's first estimate is typically off by 92, and by 119 on average.
* **Incidents don't end more often as the estimate gets closer.** About 13-15% leave by the next update, whether there are 3 hours left, 15 minutes, or it has already expired.

| Group | Ended before first estimate |
| --- | --- |
| 1 customer | 81% |
| 2-9 customers | 76% |
| 10-99 customers | 71% |
| 100 or more | 50% |
| `T` incidents (40 of them, see quirk #11 in [schema.md](schema.md)) | 30% |

There are weak exceptions. For incidents of 10-99 customers, and for unusually long estimates (over 4 hours), a later estimate does go with a somewhat longer outage (correlations of 0.23 and 0.28).

**Don't judge it by the final estimate.** 97% of incidents end before their last one, but only because it keeps being pushed back until they do.

### Changes to it: a little

Each change was compared with incidents of similar age and size whose estimate didn't change then.

| Change | Typical time left | Without the change |
| --- | --- | --- |
| Pushed back after expiring | 1 h 52 min | 1 h 52 min |
| Pushed back early | 2 h 7 min | 1 h 38 min |
| Moved earlier | 1 h 7 min | 53 min |
| Cleared | 2 h 52 min | 1 h 38 min |

* **A push after expiring says nothing new.** The outage is long by then, but so are others of the same age.
* **A push before expiring is a real but weak sign** of a longer outage: 60% outlast the typical similar one. That would fit someone knowing something about the job.
* **Being moved earlier isn't good news.** Those didn't end any sooner.
* **Clearing goes with longer outages**, but nearly all of those are from September 16-18.
* **After any push, about 6 in 10 end before the new time.** The first, second, third and fourth pushes are all about the same.

### What does help: how long it's been out, and how busy it is

The longer an incident has lasted, the longer it's likely to continue. In normal times, the typical time left is about 53 minutes in the first hour, 68 in the second, 98 in the third, and a little over 2 hours after that.

**The number of unresolved incidents matters once there are a lot of them.** In normal times it says almost nothing (rank correlation 0.05). In the September storms it was the best clue we found (0.33, or 0.40 counting customers out instead). Typical time left for an incident that had been out for over 3 hours:

| Unresolved incidents | Normal times | September storms |
| --- | --- | --- |
| Under 25 | about 2 h | about 1.5 to 2.5 h |
| 25-74 | 2 h 7 min | 1 h 38 min |
| 75-199 | 4 h 38 min (few cases) | 2 h 53 min |
| 200 or more | never happened | 6 h 8 min |

**How fast incidents were being resolved helps a little.** This is the share of listed incidents leaving per update over the last two hours. In normal times, for incidents out over 3 hours, typical time left was 2 h 52 min when under 3% were leaving, and 1 h 38 min at 15-25%. The share matters, not the count: a big storm resolves many incidents and still has a long way to go.

**Together they only help so much.** Predictions were tested on days that weren't used to make them:

* In normal times, adding backlog and pace to age made no real difference. The typical miss stayed around 48 minutes.
* Across all times, adding backlog cut the typical miss from 81 to 69 minutes, mostly by telling storms from normal times.
* Within the storms, predictions still typically missed by about 3 hours.
* This rests on two big storms, so it may not hold for the next one.

## What this says about the source

| Idea | Fit |
| --- | --- |
| A predictive system | **Weak.** Some rule sets the first estimate, but it barely depends on the incident and doesn't predict its end. |
| A scheduling system | **Weak.** Crew schedules should at least roughly match when jobs finish. |
| Manual updates | **Partly.** The blanket changes look like decisions, and early pushes carry a little information. |
| A mixture | **Best.** A calculated default, an hourly pass over expired ones, and overrides in storms. |

**What we can't tell** is whether the hourly pass is software or people. Its timing and round-the-clock coverage suggest software, or a control room with an hourly routine. The varying amounts suggest a person choosing, or a rule using something we can't see.

## If the site uses this

* "Expected back" could say that most outages end sooner. That's true of small ones in normal times, but not of large ones, `T` incidents or storms.
* A time based on how long similar incidents lasted would be more accurate than AES's, but it would be our prediction, not something AES reported.
