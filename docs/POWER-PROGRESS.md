# Power Intelligence: progress

Branch `feature/power-intelligence`. Vercel Preview only; not merged.

- **Navigation:** Terminal → Energy → Power Intelligence (`/terminal/energy/power`), with 10 workspaces at the routes in the spec.
- **Access:** members only (the same Terminal sign-in check as other sections).
- **Changes outside `public/power`:** one sidebar link in the Terminal and two rewrites. Delta One, Global Macro, Space, Climate and the homepage are untouched.

## Done (initial version)
1. **Market observations (NYISO):**
   - zonal DA and RT LBMP, load and fuel mix for any date, plus a comparison date;
   - a 30-day DA history with volatility, negative hours and skew;
   - Henry Hub gas and a disclosed-mismatch spark spread.
2. **Merit-order dispatch:**
   - an illustrative generic fleet, with sliders for demand, gas, coal, carbon, renewable availability, thermal availability and imports;
   - a stepwise supply stack;
   - shortages are reported with no price cap;
   - demand can be initialised from the observed NYISO peak.
3. **LMP and congestion lab:**
   - two lossless nodes with an exact LP solution (cost is linear in flow);
   - LMP = upward incremental cost;
   - binding-line detection, congestion rent, explicit infeasibility, and a network diagram.
4. **Spark spread engine and Power Trading Lab:**
   - spark, dark, calendar and basis spreads;
   - INC/DEC virtual bids; heat-rate call payoff; FTR payoff;
   - consumer hedge with volume and basis risk; generator hedge with heat rate as the gas ratio;
   - a historical spark spread.
5. **Duck curve and battery:**
   - rule-based battery with exact energy conservation, SOC and power limits, and split efficiency;
   - curtailment and 3-hour ramp;
   - flexible demand split into new load vs shifted load;
   - observed NYCA load shape as an option.
6. **AI data center economics:**
   - IT vs facility demand (PUE); full cost stack; sensitivity to price;
   - five procurement structures (hypothetical inputs);
   - an observed comparison of NYISO zones;
   - project monitor (Homer City, sourced).
7. **Project finance:**
   - construction drawdown with IDC; level-payment or straight-line debt;
   - project vs equity cash flows; DSCR; NPV; project and equity IRR; break-even price.
8. **Also:**
   - US regional market profiles with a two-market comparison;
   - plant economics (CC vs CT); power balance;
   - EIA-860M inventory (needs the free key);
   - scenario stress table (10 scenarios across dispatch, data center and finance);
   - empirical cost-at-risk and expected shortfall from NYISO history.

## Formulas
- Marginal cost = HR × fuel + VOM + HR × EF × carbon.
- Spark spread = P − HR × G.
- Facility demand = IT × PUE.
- MWh = average MW × hours.
- DSCR = CFADS ÷ debt service.
- SOC(t+1) = SOC(t) + c√η − d/√η.

## Tests
`npm run test:power`: 15/15, all checked against hand calculations. They cover:
- units, spreads and plant economics, power balance;
- dispatch, including the boundary price, shortage and imports;
- two-node uncongested, binding, infeasible and scarcity cases;
- battery conservation and limits; data center costs;
- payoff signs; NPV, IRR and annuity; project finance (IDC, CF split, DSCR, break-even);
- empirical risk with negatives and zeros;
- DST and fall-back parsing; ZIP fallback; failure caching; routes and the sign-in gate.

Other suites are unchanged: Delta One 38/38, Global Macro 14/14, Space 11/11.

## Limitations / unverified
- **NYISO, FRED and EIA:** cannot be reached from the build sandbox. Parsers were tested on hand-written samples of the formats documented by GridStatus; the first live check is the Vercel preview.
- **`next build`, `tsc` and lint:** not run locally (npm registry blocked); `next.config.mjs` ignores TS errors.
- **Language:** the models are JavaScript with `@ts-check`/JSDoc types (the repo's static-module convention) rather than `.ts`.
- **Dispatch:** single-hour and unconstrained.
- **Two-node model:** lossless.
- **Battery:** rule-based, not optimised.
- **Finance:** annual periods, no tax credits or loss carry-forward.
- **Risk:** about one month of data, so the tail estimates are illustrative.

## Remaining / pending approvals
- **EIA:** owner adds `EIA_API_KEY` (free); then EIA-923 generation and fuel use, plus heat rates.
- **PJM:** needs a free Data Miner key; ERCOT needs a free subscription key; CAISO OASIS needs no key.
- **Phase 6 optimisation:** PyPSA/HiGHS via an approved Python service or offline precomputed scenarios, or a HiGHS WebAssembly build for small LPs; MATPOWER test cases to validate multi-node models.
- **Not built yet:** optimised battery schedule, Monte Carlo/bootstrap, seasonality, and more ISOs.
