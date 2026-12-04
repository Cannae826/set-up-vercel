// @ts-check
/* Contract library & clause intelligence (shared by PICN and SIMBA AIR).
 * Initial case study: New York State OGS – American Express Card Acceptance Agreement, contract PS69501 (award NEG-23234),
 * a public State record. Clause summaries are paraphrased from the public PDFs with section and page citations; every
 * clause starts as "machine-extracted" and must be human-verified against the PDF before it is relied on.
 * Missing terms are recorded as "not stated" — never filled in. Private consumer documents and personal data are not
 * stored: pasted text is screened and refused if it looks like it contains card numbers, SSNs, emails or phone numbers. */

export const CONTRACT_TYPES = {
  merchant_acceptance: "Merchant acceptance agreement (merchant ↔ network / acquirer)",
  processing_services: "Payment processing services agreement (merchant ↔ processor)",
  cardmember: "Consumer cardmember agreement (issuer ↔ cardholder)",
  corporate_card: "Corporate / purchasing card agreement (issuer ↔ organisation)",
  loyalty_terms: "Loyalty program terms (program ↔ member)",
  cobrand: "Co-brand partnership agreement (brand ↔ issuer)",
};
export const CATEGORIES = {
  pricing: "Pricing & discount rate", fees: "Gateway / other fees", settlement: "Settlement & payment timing", chargebacks: "Chargebacks, disputes & recourse",
  amendments: "Amendments & change procedures", term: "Term, renewal & termination", obligations: "Commercial obligations", reporting: "Reporting & statements",
  security: "Data security & cardmember information", confidentiality: "Confidentiality & publicity", protective: "Credit protections & risk actions", legal: "Disputes, law & compliance", scope: "Scope, definitions & precedence",
};
const NYS_EC = "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823234EC.pdf", NYS_C = "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823234pricing.pdf";
const K = (id, section, heading, page, category, summary, values = {}, src = NYS_EC) => ({ id, section, heading, page, category, summary, values, src, extraction: "machine-extracted", verified: false });

export const CONTRACTS = [{
  id: "CT-NYS-AXP-PS69501", title: "Agreement for American Express® Card Acceptance — New York State OGS and American Express Travel Related Services Company, Inc.",
  type: "merchant_acceptance", parties: ["CO-NYSOGS", "CO-AXP"], industry: "IND-92", contractNo: "PS69501", award: "NEG-23234 (replaces NEG-22265)",
  period: { from: "2021-11-16", to: "2026-11-15", renewal: "One additional five-year term by mutual agreement (Section 9)" }, public: true,
  sources: [{ label: "Base agreement (49 pp.)", url: NYS_EC }, { label: "Appendix C — Other Important Provisions (pricing)", url: NYS_C }, { label: "Award notice", url: "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823234a.pdf" }, { label: "Program memo, 1 Mar 2024 (Section 8 reminder)", url: "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823234pm.pdf" }, { label: "Contract specifics", url: "https://ogs.ny.gov/Award-23234-Specifics" }],
  versions: [
    { v: "1.0", date: "2021-11-16", label: "Base agreement effective (contract period start)", src: NYS_EC },
    { v: "1.0-C", date: "2021-11-16", label: "Appendix C pricing — initial Discount effective within 30 days of last signature", src: NYS_C },
    { v: "1.1", date: "2022-01-19", label: "Program memo issued to Authorized Users", src: "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823234pm.pdf" },
    { v: "1.2", date: "2024-03-01", label: "Program memo: reminder of Section 8 transition requirements", src: "https://www.ogs.state.ny.us/purchase/snt/awardnotes/7900823234pm.pdf" },
  ],
  notStated: ["Gateway Fee amounts", "Discount rates for Puerto Rico, USVI and other territories", "One-day payment plan cutoff time", "Basis of the Utilities-Unregulated $0.75 charge", "Convenience Fee amounts (set per Authorized User Work Order)", "Contents of Appendices A, B (beyond amended clauses), D–I and of the Merchant Regulations", "Any amendment or renewal after 2026-11-15"],
  clauses: [
    K("s1", "1", "Scope", "3–4", "scope", "Covers authorization, processing, settlement and reporting of American Express Card transactions for Authorized Users in the U.S. Amendments need mutual written agreement and Attorney General and State Comptroller approval."),
    K("s4", "4", "Order of Precedence", "8", "scope", "Ranks the agreement components (Appendix A first through Appendix I); earlier items control conflicts."),
    K("s7", "7", "Merchant Regulations", "9–10", "scope", "The network's Merchant Regulations are incorporated by reference as amended, subject to the agreement's order of precedence."),
    K("s8", "8", "Transition Period / Authorized Users", "10", "term", "Users of the prior contract (PS65669) may continue accepting the Card until they sign a new Work Order Form, for no longer than twelve consecutive months.", { transitionMonths: 12 }),
    K("s9", "9", "Contract Term", "10", "term", "Five-year term from Comptroller approval, with one additional five-year term by mutual agreement.", { termYears: 5, renewalYears: 5 }),
    K("s10", "10", "Contract Amendments", "10–12", "amendments", "Changes need a signed writing approved by both parties, the AG and the OSC. The network may also change the Merchant Regulations under scheduled and unscheduled procedures."),
    K("s10-1", "10(1)", "Scheduled Changes", "11", "amendments", "Merchant Regulations change releases are published each April and October and take effect in the following edition.", { releaseMonths: "April, October" }),
    K("s10-2", "10(2)", "Unscheduled Changes", "11–12", "amendments", "Unscheduled changes generally take effect ten days after notice; the network sends OGS a copy within 30 days; OGS may object within 60 days, with termination rights if unresolved.", { effectiveDaysAfterNotice: 10, copyWithinDays: 30, objectionDays: 60 }),
    K("s12", "12", "Accepting the Card", "12–13", "obligations", "Authorized Users accept the Card for all goods and services at all Establishments, except as the Merchant Regulations allow; they are jointly and severally liable for their Establishments."),
    K("s12b1", "12.b.i", "Format", "12–13", "obligations", "Charge and Credit records follow the Technical Specifications; a purchase may not be split into several Charges except Delayed Delivery Charges."),
    K("s12b2", "12.b.ii", "Authorization", "13", "chargebacks", "Every Charge needs an authorization approval code; approval does not guarantee payment or protect against Chargeback."),
    K("s12b3", "12.b.iii", "Submitting Charges and Credits", "13", "settlement", "Submissions in U.S. dollars only; Credits go to the original Card against a corresponding Charge.", { currency: "USD" }),
    K("s12b4", "12.b.iv", "Payment for Charges", "13", "pricing", "The network pays the face value of Charges under the payment plan, less the Discount, amounts owed, Chargebacks and Credits. The Discount is set in Appendix C; processing/gateway fees are the only other permitted fee."),
    K("s12b5", "12.b.v", "Chargeback", "13", "chargebacks", "Chargeback rights follow the Merchant Regulations and Section 14; not demanding payment does not waive them."),
    K("s12b6", "12.b.vi", "Protecting Cardmember Information", "13", "security", "Cardmember information must be protected per the Merchant Regulations, including volume-based PCI DSS documentation."),
    K("s13", "13", "Agreement Costs", "13–14", "pricing", "All costs are listed in Appendix C; Merchant Regulations fees not in Appendix C do not apply, except Gateway Fees. Appendix C fee changes go through Appendix H."),
    K("s13a", "13.A", "Discount Rate", "14–15", "pricing", "The Discount Rate is a percentage of each Transaction set in Appendix C. The network may seek adjustments each April 1 after the first full calendar year; increases need 60 days' advance written notice.", { adjustmentDate: "April 1", increaseNoticeDays: 60 }),
    K("s13b", "13.B", "Gateway Fees", "14", "fees", "Visa and Mastercard gateway fees are passed through at cost, with no markup by the contractor.", { markup: "none" }),
    K("s14", "14", "Contractor Payments", "14–15", "settlement", "The network pays the face amount of Charges and invoices each Authorized User monthly for the Discount, Gateway Fees and Credits. Chargebacks are deducted from the current month's transactions or referred to the debit balance team. Charges are submitted electronically and paid by ACH.", { invoicing: "monthly" }),
    K("s15", "15", "Settlement Payment Method", "15–16", "settlement", "Electronic payment by ACH to a designated bank account; payment initiated within one day under the one-day payment plan.", { method: "ACH", settlementDays: 1 }),
    K("s16", "16", "Authorized User Payments", "16", "settlement", "State agencies pay per State Finance Law Article XI-A; other users pay within 30 calendar days of a complete invoice unless the Work Order sets longer terms.", { nonStatePaymentDays: 30 }),
    K("s17", "17", "Card Services", "16", "obligations", "The Authorized User procures a front-end processor (FSP) for data capture and routing; the network uses commercially reasonable efforts to accept that FSP and is not responsible for its errors."),
    K("s19", "19", "Full Recourse / Chargeback", "17", "chargebacks", "The network has full recourse for Authorized User non-compliance even after payment and authorization. For internet electronic-delivery card-not-present disputes, full recourse applies immediately without a prior inquiry."),
    K("s20", "20", "Convenience Fees", "17–18", "fees", "Supersedes Merchant Regulations 12.11: convenience fees only at the Authorized User's direction, disclosed as administrative cost, not above the fee on other payment products (except EFT, cash, checks); the Discount applies to the Charge."),
    K("s21", "21", "Procedures for Updating Pricing or Product Listings", "18", "amendments", "Service and pricing changes use the Contract Update Form in Appendix H."),
    K("s22a", "22.a", "Suspension", "18", "protective", "The network may suspend card acceptance on written notice if the user cannot perform or creates financial exposure; the user stays liable for prior amounts."),
    K("s22b", "22.b", "Other Protections", "18–19", "protective", "The network may change payment speed or method, exercise Chargebacks and offset amounts owed under this or any other agreement."),
    K("s22c", "22.c", "Providing Information", "19", "protective", "On request the user provides financial, creditworthiness and operational information and recent certified financial statements."),
    K("s24", "24", "Connectivity", "19", "obligations", "The network maintains only its FSP interfaces; its authorization system exceeds 99% uptime, excluding external telecom and non-network hardware delays.", { uptime: ">99%" }),
    K("s26a", "26.A", "Monthly Merchant Financial Activity Statement", "20", "reporting", "Monthly statement of submission, transaction and credit counts, Discount, Gateway Fees and settlement amounts.", { frequency: "monthly" }),
    K("s26b", "26.B", "Semi-Annual Summary Reports", "20–21", "reporting", "Summary reports to OGS and the EVTA due within 30 days of January 1 and June 30, plus a separate State Agency summary.", { dueDays: 30, dates: "Jan 1, Jun 30" }),
    K("s26c", "26.C", "Various Reports", "21–23", "reporting", "Online portal, PCI compliance reporting and ad hoc reports within 30 calendar days; custom reports may carry an approved fee.", { adHocDays: 30 }),
    K("s29", "29", "Late Payment Remedy", "23–24", "settlement", "If the network's payment is five or more days late (not caused by the user), simple daily interest accrues at the Federal Reserve H.15 one-month commercial paper rate, paid monthly in arrears.", { lateDays: 5, rate: "H.15 1-month CP" }),
    K("s33", "33", "Confidentiality", "25–26", "confidentiality", "Mutual confidentiality; the agreement itself is a State public record. Cardmember names, addresses and account numbers belong to the network."),
    K("s39", "39", "Dispute Resolution / Governing Law", "29", "legal", "Best efforts to resolve disputes while continuing to perform; New York law; exclusive jurisdiction of New York federal or state courts."),
    K("s40", "40", "Termination", "29–30", "term", "A Work Order terminates automatically on insolvency; the network may terminate immediately on listed events; post-termination duties and survival listed."),
    K("b43a", "App. B cl. 43(a) (as amended)", "Termination for Cause", "37–38", "term", "Termination for a material breach uncured for more than 30 days; the user remains liable for accrued amounts.", { cureDays: 30 }),
    K("b46b", "App. B cl. 46(b) (as amended)", "Failure to Make Payment", "40", "settlement", "Users pay within 60 days of delivery and acceptance; the contractor may suspend after 10 days' advance written notice.", { paymentDays: 60, suspensionNoticeDays: 10 }),
    K("c1a", "App. C 1.a", "Discount and Fees", "C-1", "pricing", "Initial Discount and payment terms take effect within 30 days of the last signature; Gateway Fees for processing may be charged (amount not stated); adjustments follow Section 21 and Appendix H.", { effectiveWithinDays: 30, gatewayFee: "not stated" }, NYS_C),
    K("c1b", "App. C 1.b", "Standard Discount Rates (U.S., electronic submissions)", "C-1", "pricing", "Non-CPC Discount Rate 2.15%; CPC Discount Rate 2.05% (requires additional/reformatted transaction data per the Technical Specifications); Prepaid Card rate 1.15%; one-day payment plan. Excludes Puerto Rico, USVI and other territories.", { nonCPC: 0.0215, CPC: 0.0205, prepaid: 0.0115, plan: "one-day" }, NYS_C),
    K("c1c", "App. C 1.c", "Debit Card Transactions", "C-1", "pricing", "Unregulated debit Discount Rate 1.20%; Utilities-Unregulated $0.75 (unit basis not stated); one-day payment plan.", { debitUnregulated: 0.012, utilitiesUnregulatedUSD: 0.75 }, NYS_C),
    K("c1fn", "App. C 1 (footnote)", "One-day payment plan", "C-1", "settlement", "Payment is initiated one day after the cutoff time (cutoff not stated). Receipt Sun→Mon … Thu→Fri; Fri and Sat receipts settle Monday because the ACH network does not operate on weekends and Federal Reserve holidays.", { settlementDays: 1, cutoff: "not stated" }, NYS_C),
    K("c1d", "App. C 1.d", "Third-Party Providers", "C-2", "scope", "Authorized Users may contract for card acceptance through third parties, whose rates may differ from this agreement.", {}, NYS_C),
    K("c2", "App. C 2", "Exceptions to the Merchant Regulations", "C-2", "scope", "Declares superseded: Merchant Regulations 2.12 (Marketing Programs), 7.2 (Settlement Amount), 7.3 (Discount), 7.5 (Speed of Payment), 8.6 (Data-incident indemnity), 8.9 (Disclaimer), 12.1–12.10 and 12.12–12.15 (Specific Industries), 13 (Payment Aggregator), 14 (Merchant Fees) and Appendix A.1 (Arbitration).", {}, NYS_C),
  ],
}];
/** Pricing schedules extracted from contracts (feeds the pricing engine as a public benchmark). */
export const PRICING_SCHEDULES = [{
  id: "PS-NYS-AXP-2021", contract: "CT-NYS-AXP-PS69501", label: "NYS–AmEx Appendix C standard rates (2021)", structure: "mdr", clause: "c1b",
  rates: [{ name: "Credit — Non-CPC", mdr: 0.0215 }, { name: "Credit — CPC", mdr: 0.0205 }, { name: "Prepaid", mdr: 0.0115 }, { name: "Debit — unregulated", mdr: 0.012 }],
  settlementDays: 1, gatewayFees: "Visa/Mastercard gateway fees passed through at cost (amount not stated)",
}];

export const contract = (id) => CONTRACTS.find((c) => c.id === id) || null;
/** Group clauses of a contract by category. */
export function byCategory(ct) { const m = {}; for (const k of ct.clauses) (m[k.category] ||= []).push(k); return m; }
/** Compare two contracts (or two versions) category by category: which categories each covers and the clause headings. */
export function compare(a, b) {
  const A = byCategory(a), B = byCategory(b);
  return Object.keys(CATEGORIES).map((cat) => ({ cat, label: CATEGORIES[cat], a: (A[cat] || []).map((k) => `${k.section} ${k.heading}`), b: (B[cat] || []).map((k) => `${k.section} ${k.heading}`), status: A[cat] && B[cat] ? "both" : A[cat] ? "only A" : B[cat] ? "only B" : "neither" }));
}

/* ---------- user-supplied contract text: screening, segmentation, tagging, diff ---------- */
const luhn = (d) => { let s = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let x = +d[i]; if (alt) { x *= 2; if (x > 9) x -= 9; } s += x; alt = !alt; } return s % 10 === 0; };
/** Screen text for personal data. Returns a list of findings; anything found blocks storage. */
export function piiScan(text) {
  const out = [];
  for (const m of text.matchAll(/\b(?:\d[ -]?){13,19}\b/g)) { const d = m[0].replace(/\D/g, ""); if (d.length >= 13 && d.length <= 19 && luhn(d)) out.push("possible card number"); }
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(text)) out.push("possible SSN");
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) out.push("email address");
  if (/\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/.test(text)) out.push("phone number");
  if (/\b(cardmember agreement|dear [A-Z][a-z]+|account ending in)\b/i.test(text)) out.push("looks like a consumer document");
  return [...new Set(out)];
}
const KEYWORDS = {
  pricing: /discount rate|\bdiscount\b|interchange|pricing|rate of|basis points|\bmdr\b|tier/i, fees: /\bfee(s)?\b|gateway|surcharge|convenience fee/i,
  settlement: /settle|payment plan|\bach\b|remit|pay(ment)? within|funding|deposit/i, chargebacks: /chargeback|dispute|recourse|retrieval|inquiry/i,
  amendments: /amend|modif|change(s)? to|update(s)? to|notice of change/i, term: /\bterm\b|renew|terminat|expire|cure/i,
  reporting: /report|statement|reconcil/i, security: /pci|security|data incident|cardmember information|encrypt/i, confidentiality: /confidential|press release|publicity|marks/i,
  protective: /suspend|offset|collateral|reserve|creditworth|financial statements/i, legal: /governing law|jurisdiction|arbitrat|indemn|liabilit/i, obligations: /shall accept|must accept|honor|obligat|comply/i,
};
export function tagClause(text) { for (const [cat, re] of Object.entries(KEYWORDS)) if (re.test(text)) return cat; return "scope"; }
export function extractValues(text) {
  const v = {}; const pct = [...text.matchAll(/(\d+(?:\.\d+)?)\s?%/g)].map((m) => +m[1] / 100), days = [...text.matchAll(/(\d+)\)?\s*(?:calendar |business )?days?/gi)].map((m) => +m[1]), usd = [...text.matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)/g)].map((m) => +m[1].replace(/,/g, ""));
  if (pct.length) v.percent = pct; if (days.length) v.days = days; if (usd.length) v.usd = usd; return v;
}
/** Split pasted contract text into clauses on numbered headings ("12.", "12.b.iv", "Section 4", "A."). */
export function segment(text) {
  const lines = text.replace(/\r/g, "").split("\n"), out = []; let cur = null;
  const head = /^\s*(?:section\s+)?((?:\d+(?:\.\d+)*|[A-Z])(?:\.[a-z]+)*(?:\([a-z0-9]+\))?)[.)]?\s+(.{2,120})$/i;
  for (const raw of lines) { const l = raw.trim(); if (!l) continue; const m = l.match(head); if (m && (m[2].length < 90 || /^[A-Z]/.test(m[2]))) { cur = { section: m[1], heading: m[2].replace(/[.:]$/, ""), body: [] }; out.push(cur); } else if (cur) cur.body.push(l); else { cur = { section: "—", heading: "Preamble", body: [l] }; out.push(cur); } }
  return out.map((c, i) => { const body = c.body.join(" "); return { id: `u${i}`, section: c.section, heading: c.heading, page: "", category: tagClause(`${c.heading} ${body}`), summary: body.slice(0, 600), values: extractValues(body), extraction: "rule-based", verified: false }; });
}
/** Word-level diff (LCS) for comparing two versions of a clause or document. */
export function diffWords(a, b) {
  const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean), n = A.length, m = B.length;
  if (n * m > 4e6) return [{ op: "=", t: "(texts too long to diff word by word)" }];
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0; const push = (op, t) => { const l = out[out.length - 1]; if (l && l.op === op) l.t += " " + t; else out.push({ op, t }); };
  while (i < n && j < m) { if (A[i] === B[j]) { push("=", A[i]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) push("-", A[i++]); else push("+", B[j++]); }
  while (i < n) push("-", A[i++]); while (j < m) push("+", B[j++]);
  return out;
}
/** Obligations calendar derived from verified/extracted clause values (governance). */
export function obligations(ct, today = new Date().toISOString().slice(0, 10)) {
  const y = +today.slice(0, 4), out = [];
  const add = (date, what, clause) => out.push({ date, what, clause });
  for (const yy of [y, y + 1]) { add(`${yy}-01-31`, "Semi-annual summary report due (30 days after Jan 1)", "26.B"); add(`${yy}-07-30`, "Semi-annual summary report due (30 days after Jun 30)", "26.B"); add(`${yy}-04-01`, "Earliest annual Discount Rate adjustment date (60 days' notice for increases → notice by ~Jan 31)", "13.A"); add(`${yy}-04-15`, "Merchant Regulations scheduled change release (April)", "10(1)"); add(`${yy}-10-15`, "Merchant Regulations scheduled change release (October)", "10(1)"); }
  if (ct.period?.to) add(ct.period.to, "Contract period ends (renewal by mutual agreement — Section 9)", "9");
  return out.sort((a, b) => (a.date < b.date ? -1 : 1)).map((o) => ({ ...o, past: o.date < today }));
}
