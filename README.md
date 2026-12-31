# Wardwise

An interactive waste collection simulation for PS065. A planner can see a citywide surplus of truck capacity and still find unserved waste because the capacity is assigned to the wrong wards. Wardwise tests which trips to change, what that will cost and whether the change fits the fuel budget.

[Open the public dashboard](https://wardwise-vizianagaram.dryspruce2048.chatgpt.site) · [Rehearse the 90-second demo](DEMO.md)

## Running locally

Use Node.js 24 and npm. In this directory run the following commands.

```sh
npm ci
npm test
npm run dev
```

Open [the local dashboard](http://127.0.0.1:4173/). For the compiled app run `npm run build`, then `npm start`. The Express server uses loopback and port 4173 by default. Set `HOST` and `PORT` as needed.

React and Vite render the dashboard. Node and Express provide the local API. Set the server environment variable `MONGODB_URI` to use MongoDB with the `wardwise.plans` collection. Never put the URI in browser code. A clean checkout runs without a separate database using Node's SQLite module in `data/plans.sqlite`. The Sites deployment runs the same React bundle and shared API handler with a Cloudflare Worker and D1. Its schema is in `drizzle/0000_plans.sql`.

## Comparing schedules

By default, **Plan comparison** and the dashboard show only the **Current** plan. Click **Show proposed solution** to preview an optimization using the selected priority and fuel limit (or **Hide proposed solution** to return to the current view), and click **Use as draft** to copy it into the planner for review. **Optimize allocation** updates the draft directly. Manual assignments take precedence over any preview. When no alternative is available the table shows the current plan once and explains why.

On **Analytics**, toggle **Show proposed solution** (or edit a draft) to switch between **Current** and **Proposed** across all charts. The cards include the other schedule’s values. Demand stays the same because the schedules serve the same waste load. After dispatch, **Previous** and **Current** compare the last two rosters against the same demand, including new reports. **Show proposed solution** starts a fresh proposal preview. Earlier software versions did not save the replaced roster, so historical comparisons begin with the next dispatch. The CSV and printable report use the same schedules as the comparison.

## Planner workflow

1. Open **Quick guide** for a walkthrough. Each KPI opens its calculation and 14-day trend. Select a map legend category to highlight the matching wards. Select it again to clear the filter. Switch the layer, search by number or area, or open one of the five highest-backlog wards. The ward view shows its outline, demand, seven-day mean, assigned workers and tools, trucks and simulated stops.
2. Use **Allocate work** to select a reserve trip, pick an **Under-used** truck from a surplus ward, or redirect any truck from another ward. In **Manage**, planners can also move an assigned truck directly from one ward to another. The top option favors a trip within budget that reduces the most citywide backlog. Use **Manage** to release an assigned truck. The donor impact appears before redirecting. Active shifts include morning, afternoon and night in that order. Reducing shifts parks assignments on disabled shifts. Enabling the shifts again restores their slots.
3. Select a planning objective and fuel ceiling, then choose **Optimize allocation** (or **Reduce cost & waste** to cut total operational spend and idle capacity). Use **Current** and **Proposed** to compare the map, KPIs, analytics and resource counts. **Undo last change** reverses the most recent draft edit. On mobile, switch between **Assignments** and **Comparison**. Compare its costs, backlog, wasted capacity, route changes and utilization with the current plan. Discard or dispatch it. Dispatch replaces the current simulated plan and worker roster.
4. Use **Field reports** to report extra waste or send a message with zero tons. Share a session link with a second browser to see the worker and planner views together. The worker roster shows dispatched work. Reports add to that day's demand in both plans. Acknowledging a message leaves its reported waste in place. **Review reroute** prioritizes that ward while keeping dispatch under planner control.
5. Export the current and proposed plans to CSV, or print the comparison and assignment sheet to PDF. The MP menu contains export, session sharing, methodology and a reset for just the selected day.

## Data and calculations

- The user-supplied Vizianagaram Municipal Corporation *Secretariat Wards Boundary Plan* (June 2020) labels 60 Secretariat wards and separately counts 50 election wards. The geographic layer uses the numbered Secretariat boundaries. The original PDF and handwritten pages are excluded from the published build.
- `scripts/wards.py` isolates the blue boundaries and municipal perimeter in the supplied CAD plot, closes gaps, pairs regions with the plotted numbers and simplifies shared edges. Run `python scripts/wards.py "path/to/the-supplied.pdf"` with pypdf, numpy, opencv-python and shapely 2.2 to reproduce `src/wards.json`. The extraction targets this exact PDF. The city view enlarges the dense centre, while the individual outlines preserve the plotted proportions. The decorative street layer is illustrative.
- All locality associations, stops, depots, route distances, truck types, costs, demand, carry-in and historic records are simulated. No identifying employee records or live municipal feeds are used. Routes are ordered pickup instructions, with no turn-by-turn navigation. Dates use India time. Each day is an independent scenario. The trend displays 13 generated prior days plus the selected day.
- Daily demand equals generated volume plus extra tons from reports. Add carried waste to obtain the load to collect. At each ward, projected collection is the lesser of that load and active truck capacity. Remaining backlog is the positive difference. City backlog sums ward backlogs. An 82% load marks near capacity and over 100% marks overload.
- The fleet has 36 vehicles carrying 3, 5, 8 or 12 metric tons. Each truck has one trip per shift, one driver and a fixed crew size of two to five including that driver. Crews come with PPE, shovels, brooms and a handcart. These are bundled with the trip. Utilization by type assumes loads are shared proportionally within a ward.
- Daily cost adds fuel at ₹94 per litre, loaded crew costs at ₹480 per worker per shift or ₹600 at night, and maintenance at ₹4–11 per km. Costs use each truck's fuel efficiency and simulated circuit length. Cost per ton uses projected collection. The fuel ceiling applies to fuel alone.
- The optimizer evaluates paired swaps, reserve trips, reassignments and releases. It compares searches from the draft, the dispatched schedule and an empty roster. **Use reserves only** starts from the draft and retains all existing assignments, so its starting fuel spend must be within budget. **Balance cost and coverage** allows small backlogs to avoid expensive marginal trips. It prioritizes budget feasibility, penalizes unserved wards and residual waste, and adjusts penalties for the chosen objective and any targeted report. The priority term uses carry-in, the previous seven-day mean, proximity and reports. See `src/model.mjs` for the complete objective. Local search is bounded to 120 improving moves per search. It does not certify a global minimum. A tight budget can leave some wards unserved.

## Demo boundaries

Each browser receives a random simulation ID. A shared URL gives anyone holding it edit access to the simulation. Reports and plans refresh approximately every six seconds while online. Revision checks reject stale writes. Independent reports merge with a draft edit. Conflicting assignments or a stale dispatch require a review. The UI caches edits locally during interruptions. Use fictional messages only. The planner and worker interfaces are demo views without employee authentication. A municipal rollout would need verified boundaries and roads, authorized accounts, audited dispatch and integration with actual fleet data.

See [DEMO.md](DEMO.md) for a short presentation using reproducible numbers.
