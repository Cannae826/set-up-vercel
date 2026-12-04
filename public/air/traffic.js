// @ts-check
import { $, badge, f, note, src } from "/eqd/ui.js";
import { fred } from "/commerce/data.js";
export async function mount(root) {
  const F = await fred(["LOADFACTOR", "AIRRPMTSID11", "CUSR0000SETG01"]), d = F.mode === "dummy";
  root.innerHTML = `${d ? `<div class="beta dummy" style="margin:10px 0 0">BETA · dummy data (FRED unreachable) — simulated, not real.</div>` : ""}<section class="card"><header><h2>Passenger & Cargo Traffic</h2><span>${badge(d ? "dummy" : "FRED / BTS", d ? "warn" : "obs")}</span></header>
    <div class="grid2"><div><h3>Revenue passenger-miles (US, SA)</h3><div id="a"></div></div><div><h3>Load factor (%)</h3><div id="b"></div></div></div><h3>CPI — airline fares</h3><div id="c"></div>
    ${note("Cargo: BTS publishes air freight ton-miles (TSI) and T-100 segment data; airline-level passenger and cargo statistics from BTS T-100 are the next public dataset to ingest (no key required).")}${src(d ? "BETA dummy series" : "BTS Transportation Services Index and Air Carrier statistics via FRED; BLS CPI via FRED")}</section>`;
  const s = F.series; lineChart($("#a", root), [{ name: "RPMs", data: s.AIRRPMTSID11?.data || [] }], { yfmt: (v) => new Intl.NumberFormat("en-US", { notation: "compact" }).format(v), h: 220 }); lineChart($("#b", root), [{ name: "Load factor", data: s.LOADFACTOR?.data || [], color: "#00897B" }], { yfmt: (v) => f(v, 0), h: 220 }); lineChart($("#c", root), [{ name: "CPI airline fares", data: s.CUSR0000SETG01?.data || [], color: "#7B1FA2" }], { yfmt: (v) => f(v, 0), h: 200 });
}
import { lineChart } from "/eqd/ui.js";
