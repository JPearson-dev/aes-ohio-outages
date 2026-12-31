# Product Discovery

## Task
Your job is to create a high-value report as part of a product discovery process.

Treat this as a one shot.
Prefer retaining meaningfully distinct, potentially valuable ideas over prematurely selecting among them. Consolidate substantially equivalent ideas and avoid generating alternatives merely for completeness.
State material assumptions instead of asking clarifying questions. Distinguish established facts, reasonable inferences, and speculative opportunities where the distinction matters. Do not discard potentially valuable ideas solely because their feasibility or usefulness is uncertain.
Where relevant, identify how features complement one another, depend on one another, or represent competing approaches to the same user need.

Aim for information density rather than brevity alone. Include sufficient detail for another person or model to assess, compare, extend, or combine your ideas without requiring access to this conversation. Avoid generic features unless their application to this particular data or user population is distinctive.

The main deliverable should be independently usable. Supporting analysis, examples, or additional detail may be included in appendices where they provide material value.

### Regarding Details
Examples of productive details:
- Different interpretations of what the underlying data enables.
- Different models of how users would interact with the application.
- Different organizing principles for the application itself.
- Identification of needs or opportunities that aren't obvious from the initial requirements.
- Features that might be valuable regardless of the overall design adopted.

Areas for exploration:
- Information architecture, interaction patterns, and alternative product concepts.
- User objectives, workflows, and relationships between user categories.
- Data affordances, derived information, metrics, and historical analysis.
- Opportunities and use cases beyond those initially apparent.

Generally defer:
- Technology stack, database schemas, API design, and infrastructure.
- Detailed UI layouts, exhaustive acceptance tests, and implementation estimates.

Major features should have enough detail to answer questions like:
- Who uses it?
- Under what circumstances?
- What information does it draw upon?
- What does the user learn or accomplish?
- Why is that useful?
- What assumptions or dependencies determine its feasibility?

For example, a feature described merely as a "historical analytics dashboard" is not particularly informative. Describing which historical changes are surfaced, who needs to understand them, and which decisions they enable makes it possible to assess and reuse the idea.

### Possible report structure
The following is a suggested report structure, not a required template. Organize the report differently if doing so would better communicate your findings.

- Interpretation of the opportunity: Reveal how the model understands the problem
- Data affordances: Identify what the data makes possible, including derived information
- User needs: Identify tasks, decisions, and information needs
- Product concepts: Present two or three meaningfully different organizing approaches, if justified
- Feature inventory: Capture valuable components that could be reused
- Trade-offs and dependencies: Preserve context necessary to evaluate ideas
- Open questions: Identify missing information that could materially change the design
- Overlooked opportunities: Explore uses outside the initially apparent scope

## Domain

The current source data is a public feed of current outages from a single electricity provider.

Other data available includes generic map tiles, state and county outlines, and the official service area outline. Additional data sources or APIs could be made available. Additional electric providers nearby are neither planned nor ruled out.
Available resources include standard server, DB, and web browser capabilities.
No specific product scope, technology, or implementation constraints have been established. No revenue or profit is expected, so ongoing resource consumption and maintenance requirements should be proportionate to usage and value.

Possible users include: the public; journalists; regulators, legislators, and policy professionals; educators and students; researchers.
This list is a suggestion; you can expand, contract, or regroup users.

Four months of 15-minute snapshots have been archived, with continued long-term collection planned. Coverage is generally good, with occasional gaps caused by feed availability, maintenance, and ingestion failures. One interruption exceeding 24 hours has been observed. Known recurring maintenance is accommodated by the ingestion process.

### Data semantics and observed behavior

Data field notes:
- Incidents keep their IDs over time. Events are assumed to have been resolved when they leave the feed. This is an analytical convention rather than independent confirmation that power has been restored to all affected customers.
- The exact definition of a customer is not known.
- Outageat is the file's timestamp, not an indicator of widespread outage.
- IND is D, or rarely T. T is much less common and usually larger, but T can affect as few as 10 customers and D can affect over 1k. Current belief is that T is Transmission and D is Distribution. T and D events are separate, non-overlapping, sparse, nearly-monotonic ID series.
- The `total` field on each event is the system wide number of customers without power, also calculable from summing over all incidents in the file. Each county's `TotOut` is equal to the sum of all incidents labelled as being for that county. `TotalOut` excludes events without a county, being equal to all incidents with a county and equal to the sum of reported county totals.
- OutageTime appears to be when the outage was believed to have started, not when the it was recorded, though the two are usually close.
- EstimateTime is not always set and is sometimes updated or removed. The pattern of changes is consistent with automated bumps when the estimated time passes, rare mass changes, and occasional one-off changes. For the set of incidents that ever report an estimated time, and counting from the first time it does, the reported estimate off by a median of 92 min (avg 119 min), while an optimal guess of 67 minutes from that time is off by a median of 45 minutes (avg 81 min).

Some quirks include:
- A quarter of observed incidents are listed in only one update, suggesting that a potentially significant number of shorter incidents are never captured.
- The proximity of simultaneous smaller disappearing and larger appearing events implies merges are more common than chance, but  there is no guarantee that any two are related. If events are ever split, it is relatively rare. Detailed reconstruction of incident merges and splits is not currently considered a priority, although proposals should account for their implications where relevant.
- Events can sometimes leave the feed and return up to a few hours later. The cause is not known and this is not common.
- Missing county or location. This is not common and there hasn't been more than one active event at a time missing location.
- Deanonymization is out of scope. Published incident coordinates are improperly anonymized, the properties of which have allowed the creation of an augmented data set that removes noise movement and exposes the rare genuine reported moves, keeping only the first API-reported location after the incident appears or moves. The median movement applied to a location between source files is 650 ft, with maximum anonymization movement for an incident being 2.3k ft.
- Other known quirks, like inconsistent decimals of precision for LAT/LNG or the use of the string literal "null" are considered to be thoroughly in the realm of implementation details.

### Sample XML (abbreviated)

```xml
<Incidents>
  <!-- Individual incident markers (0 to hundreds) -->
  <Markers>
    <LAT>39.94702448</LAT>
    <LNG>-84.0257880732199</LNG>
    <TOTALCUSTS>1</TOTALCUSTS>
    <INCIDENTID>1807441</INCIDENTID>
    <IND>D</IND>
    <COUNTY>CLARK</COUNTY>
    <total>5498</total>
    <OutageTime>09/05/2026 09:26 AM</OutageTime>
    <EstimateTime>09/06/2026 01:30 AM</EstimateTime>
  </Markers>

  <!-- Pre-aggregated county totals (~24 counties) -->
  <Counties>
    <County>MONTGOMERY</County>
    <TotOut>5384</TotOut>
  </Counties>

  <!-- Overall status and broadcast alerts (1 record) -->
  <Message>
    <UMTime>null</UMTime>
    <UMessage>null</UMessage>
    <TotalOut>5495</TotalOut>
    <Outageat>9/5/2026 8:35:32 PM</Outageat>
  </Message>
</Incidents>
```
