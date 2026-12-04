// @ts-check
/* Shared deal assumptions used by Pricing, Deal Economics, Negotiation, RFP and Consulting (browser-local). All values
 * are hypothetical until replaced; the merchant prefill uses SEC revenue (reported) + the transaction-economics model. */
import { byId, industryOf } from "/commerce/entities.js";
import { latest, sec } from "/commerce/data.js";
import { DEFAULTS, TEMPLATES, vals } from "/commerce/txecon.js";
const KEY = "simba.picn.deal";
export const D0 = {
  co: null, perspective: "merchant",
  p: { volume: 1e9, txns: 2.5e6, crossBorderShare: 0.1, crossBorderFee: 0.008, fxShare: 0.05, fxMarkup: 0.01, gatewayPerTxn: 0, monthlyFee: 0, rebateRate: 0, signingBonus: 0, termYears: 5, marketingFund: 0, settlementDays: 1, costOfCapital: 0.06 },
  s: { type: "mdr", rate: 0.0215, perTxn: 0, interchange: 0.017, interchangePerTxn: 0.1, scheme: 0.0013, schemePerTxn: 0.02, markup: 0.0025, markupPerTxn: 0.05, tiers: [{ upTo: 5e8, rate: 0.022 }, { upTo: 2e9, rate: 0.02 }, { upTo: null, rate: 0.018 }], tierMethod: "marginal" },
  prov: { passThrough: 0.012, passThroughPerTxn: 0, processingPerTxn: 0.03, lossRate: 0.0004, collectDays: 25, costOfFunds: 0.05, fixedCost: 500000 },
  o: { years: 5, growth: 0.04, merchantRate: 0.08, providerRate: 0.1, rateStep: 0 },
  m: { altEffRate: 0.019, switchingCost: 2000000, termYears: 5, valueAdd: 0 }, pr: { hurdle: 1000000 }, source: "hypothetical defaults",
};
export function load() { try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); return s ? { ...D0, ...s, p: { ...D0.p, ...s.p }, s: { ...D0.s, ...s.s }, prov: { ...D0.prov, ...s.prov }, o: { ...D0.o, ...s.o }, m: { ...D0.m, ...s.m }, pr: { ...D0.pr, ...s.pr } } : structuredClone(D0); } catch { return structuredClone(D0); } }
export function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} }
/** Modeled card volume for a company: SEC revenue (reported) → industry template (hypothetical assumptions). */
export async function modelFor(co) {
  const ind = industryOf(co), tpl = ind?.template; if (!tpl || !co.ticker || co.ticker.includes(".")) return { ok: false, why: tpl ? "No SEC filer ticker — enter revenue manually" : "No payment template for this industry" };
  let rev = null; try { const j = await sec([co.ticker]); rev = latest(j.companies?.[co.ticker], "revenue"); } catch (e) { return { ok: false, why: `SEC unavailable (${/** @type {any} */ (e).message})`, tpl }; }
  if (!rev) return { ok: false, why: "Revenue not found in SEC XBRL facts", tpl };
  const a = vals(DEFAULTS[tpl]), r = TEMPLATES[tpl]({ revenue: rev.val }, a);
  return { ok: true, tpl, rev, a, r };
}
/** Prefill the shared deal from a company (volume, transactions, cross-border share). */
export async function prefill(d, coId) {
  const co = byId(coId); if (!co) return d; d.co = co.id;
  const m = await modelFor(co); if (m.ok) { d.p.volume = Math.round(m.r.total); d.p.txns = Math.round(m.r.txns); d.p.crossBorderShare = m.r.crossBorderShare || 0; d.source = `modeled from ${co.name} revenue (SEC, FY ${m.rev.end}) and ${m.tpl} template assumptions`; }
  else d.source = `hypothetical defaults (${m.why})`;
  save(d); return d;
}
