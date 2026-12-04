// @ts-check
import { shell } from "/commerce/shell.js";
const L = (f) => () => import(f);
export const GROUPS = [
  ["Overview", [["", "Commercial Intelligence Overview", "OV", L("./overview.js")]]],
  ["Intelligence", [["industries", "Industry Intelligence", "IND", L("./industries.js")], ["merchants", "Merchant Intelligence", "MER", L("./merchants.js")], ["merchant", "Merchant profile", "MER", L("./merchant.js"), "merchants"]]],
  ["Pricing & Contracts", [["pricing", "Pricing Intelligence", "PRC", L("./pricing.js")], ["contracts", "Customized Contract Intelligence", "CTR", L("./contracts.js")], ["deal", "Deal Economics", "DE", L("./deal.js")]]],
  ["Negotiation", [["negotiation", "Contract Negotiation", "NEG", L("./negotiation.js")], ["rfp", "RFP & Competitive Intelligence", "RFP", L("./rfp.js")], ["loyalty", "Loyalty & Partnership Economics", "LOY", L("./loyalty.js")]]],
  ["Governance & Delivery", [["governance", "Contract Governance", "GOV", L("./governance.js")], ["consulting", "Consulting Workspace", "CW", L("./consulting.js")]]],
];
shell({ base: "/terminal/picn", title: "Pricing Intelligence & Contract Negotiation", groups: GROUPS, other: [["/terminal/air", "SIMBA AIR ↗", "AIR"], ["/terminal", "Terminal", "←"]] });
