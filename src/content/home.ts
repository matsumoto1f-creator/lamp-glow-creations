/**
 * Words for the home page and the Funding options page, in one place.
 * Merchant-facing copy never uses a lending word (Lamp Legal & Compliance; tests/public-wording).
 */

/**
 * The track-record line on the home page: "Our team has helped businesses raise over
 * {TRACK_RECORD}." Asad's figure (2026-12-18): the combined career total of Asad and Stevie,
 * not Lamp's own funded files (those carry no amounts). Keep the records that back it on file.
 * Set to null to hide the line.
 */
export const TRACK_RECORD: string | null = "$1.7 billion";

export const MOTTO = "One application, everything funding.";

/** Business types from Lamp's funded files (My Account > Funded). Names are kept private. */
export const FUNDED_TYPES = [
  "Auto battery shop",
  "Trucking company",
  "Warehouse",
  "Towing company",
  "Doctor's office",
  "Marketing firm",
  "Restaurants",
  "Wireless store operator",
  "Grocery market",
  "Diamond store",
  "Pest control company",
  "Diner",
  "Contractor",
] as const;

export interface Product {
  name: string;
  short: string;
  how: string;
  payback: string;
  fits: string;
}

export const PRODUCTS: readonly Product[] = [
  {
    name: "Working capital",
    short: "Cash now, paid back from future sales.",
    how: "A funder buys a share of your future sales at a set price. You get the cash up front, usually within a few days.",
    payback:
      "A fixed amount each weekday or week, or a share of your card sales, until the agreed total is paid.",
    fits: "Payroll, inventory, slow seasons, and owners who need speed more than the lowest price.",
  },
  {
    name: "SBA financing",
    short: "Longer terms and lower cost, backed by the U.S. Small Business Administration.",
    how: "A bank provides the money and the SBA guarantees part of it, which allows longer terms. It takes more paperwork and more time, often weeks.",
    payback: "Monthly payments over several years, at a rate set within SBA limits.",
    fits: "Established businesses with good credit that can wait: property, equipment, refinancing, steady growth.",
  },
  {
    name: "Line of credit",
    short: "Draw what you need, when you need it.",
    how: "You are approved for a limit. Take money out when you need it, pay it back, and draw again. You pay only on what you have drawn.",
    payback:
      "Weekly or monthly payments on the amount drawn; the limit frees up again as you repay.",
    fits: "Uneven cash flow, seasonal stock, and a cushion for surprises.",
  },
  {
    name: "Term financing",
    short: "A fixed amount, paid back on a set schedule.",
    how: "One amount up front, repaid with interest over an agreed term, usually one to five years.",
    payback: "Fixed weekly or monthly payments until the term ends.",
    fits: "A planned project with a clear cost: a second location, a big order, a renovation.",
  },
  {
    name: "Business credit cards",
    short: "Everyday spending, kept apart from personal credit.",
    how: "A card in the business's name with its own limit. Many come with rewards and a short interest-free period.",
    payback:
      "A monthly statement. Pay the balance in full to avoid interest, or a minimum and carry the rest.",
    fits: "Day-to-day costs, travel, software, and building the business's own credit history.",
  },
];

export interface FundingOption {
  id: string;
  name: string;
  short: string;
  what: string;
  how: string;
  cost: string;
  need: string;
  fits: string;
}

export const FUNDING_OPTIONS: readonly FundingOption[] = [
  {
    id: "invoice-factoring",
    name: "Invoice factoring",
    short: "Turn unpaid invoices into cash now instead of waiting 30 to 90 days.",
    what: "You sell your unpaid invoices to a factoring company at a discount. It pays you most of the invoice value now and collects from your customer.",
    how: "Send the invoices, get an advance of most of their value within a day or two, and the rest, minus the fee, when your customer pays.",
    cost: "A fee that grows with how long your customer takes to pay.",
    need: "Invoices to other businesses or government, and customers with a record of paying.",
    fits: "Trucking, staffing, wholesale and contractors who bill on 30 to 90 day terms.",
  },
  {
    id: "equipment-financing",
    name: "Equipment financing",
    short: "Trucks, ovens, lifts, chairs. The equipment itself helps secure it.",
    what: "Funding to buy or lease equipment, where the equipment is the collateral.",
    how: "Pick the equipment and get a quote from the seller. The funder pays the seller, and you pay the funder over the equipment's useful life.",
    cost: "Fixed monthly payments. Rates depend on your credit, your time in business and the equipment.",
    need: "The seller's quote, recent bank statements, and some time in business.",
    fits: "Anything with a serial number that earns its keep: vehicles, kitchens, machines, medical devices.",
  },
  {
    id: "line-of-credit",
    name: "Line of credit",
    short: "Draw what you need, when you need it, and pay only on what you use.",
    what: "An approved limit you can draw from, repay and draw again.",
    how: "Take money out as you need it. Each draw is repaid on a set schedule, and the limit frees up as you repay.",
    cost: "Interest or a fee on what you have drawn, sometimes a small fee to keep the line open.",
    need: "Usually a year or more in business, steady deposits and fair credit.",
    fits: "Seasonal swings, stocking up, and a cushion you hope not to use.",
  },
  {
    id: "term-financing",
    name: "Term financing",
    short: "A fixed amount, paid back on a set schedule.",
    what: "One amount up front, repaid over an agreed term, usually one to five years. SBA financing is the longest, lowest-cost kind.",
    how: "Apply once; we show you the offers side by side by payment, length and total cost.",
    cost: "Interest over the term, plus any fees, always shown to you in writing before you sign.",
    need: "Often two years in business, good credit, and recent statements and tax returns.",
    fits: "Planned projects with a clear cost: a new location, a renovation, buying out a partner.",
  },
  {
    id: "working-capital",
    name: "Working capital",
    short: "Cash now, paid back from future sales.",
    what: "A funder buys a share of your future sales at a set price. It is a purchase of future receivables.",
    how: "Apply with recent bank statements. Offers usually come back the same day, and funds can arrive within a few days.",
    cost: "A fixed total set up front (the amount you receive times a factor). You see the total, the payment and how long it runs before you sign.",
    need: "Usually six months or more in business and steady monthly deposits.",
    fits: "Payroll, inventory, slow seasons, and owners who need speed more than the lowest price.",
  },
];
