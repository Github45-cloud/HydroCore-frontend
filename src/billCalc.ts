import type { BillItem, RunningBill } from "./types";

/** Same rules as the "Abstract of Cost" sheet. */
export const DEFAULT_PLUMBING_PCT = 3;
export const DEFAULT_ELECTRICAL_PCT = 3;
export const DEFAULT_VAT_PCT = 13;

const n = (v: number | undefined | null) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export interface ItemCalc {
  boqAmount: number;
  cumQty: number;
  cumAmount: number;
  thisAmount: number;
  prevAmount: number;
}

/** Cumulative = this bill + previous; every amount = quantity x rate. */
export function calcItem(it: BillItem): ItemCalc {
  const rate = n(it.rate);
  const boqAmount = n(it.boqQty) * rate;
  const cumQty = n(it.thisQty) + n(it.prevQty);
  const cumAmount = cumQty * rate;
  return {
    boqAmount,
    cumQty,
    cumAmount,
    thisAmount: n(it.thisQty) * rate,
    prevAmount: n(it.prevQty) * rate,
  };
}

export interface Amounts {
  boq: number;
  cum: number;
  thisBill: number;
  prev: number;
}

export interface BillTotals {
  /** Sum of all items. */
  works: Amounts;
  /** Plumbing and electrical are added to the BOQ column only, as in the sheet. */
  plumbing: number;
  electrical: number;
  /** Works + plumbing + electrical. */
  subtotal: Amounts;
  vat: Amounts;
  grand: Amounts;
}

export function calcBill(bill: Pick<RunningBill, "items" | "plumbingPct" | "electricalPct" | "vatPct">): BillTotals {
  const works: Amounts = { boq: 0, cum: 0, thisBill: 0, prev: 0 };
  for (const it of bill.items) {
    if (it.kind !== "item") continue;
    const c = calcItem(it);
    works.boq += c.boqAmount;
    works.cum += c.cumAmount;
    works.thisBill += c.thisAmount;
    works.prev += c.prevAmount;
  }
  const plumbing = (works.boq * n(bill.plumbingPct ?? DEFAULT_PLUMBING_PCT)) / 100;
  const electrical = (works.boq * n(bill.electricalPct ?? DEFAULT_ELECTRICAL_PCT)) / 100;
  const subtotal: Amounts = { ...works, boq: works.boq + plumbing + electrical };
  const v = n(bill.vatPct ?? DEFAULT_VAT_PCT) / 100;
  const vat: Amounts = {
    boq: subtotal.boq * v,
    cum: subtotal.cum * v,
    thisBill: subtotal.thisBill * v,
    prev: subtotal.prev * v,
  };
  const grand: Amounts = {
    boq: subtotal.boq + vat.boq,
    cum: subtotal.cum + vat.cum,
    thisBill: subtotal.thisBill + vat.thisBill,
    prev: subtotal.prev + vat.prev,
  };
  return { works, plumbing, electrical, subtotal, vat, grand };
}

export const ordinal = (k: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = k % 100;
  return k + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Default name for an RA number, e.g. "2nd RA Bill". */
export const defaultBillName = (raNo: number) => `${ordinal(raNo)} RA Bill`;
/** The name to show: the one the user typed, or the default. */
export const billName = (b: { name?: string; raNo: number }) => b.name?.trim() || defaultBillName(b.raNo);

export const newItemId = () => Math.random().toString(36).slice(2, 10);

/**
 * Starting point for the next RA bill. It copies the bill details and the item list (numbers, descriptions,
 * units, BOQ quantities and rates) so nothing has to be retyped, but it does NOT carry any claimed
 * quantity over: "This bill" and "Previous bill" both start at 0 and are always entered by hand.
 */
export function nextBillFrom(prev: RunningBill | undefined): Omit<RunningBill, "id" | "createdAt" | "updatedAt" | "projectId"> {
  if (!prev) return { raNo: 1, items: [] };
  return {
    raNo: prev.raNo + 1,
    contractorId: prev.contractorId,
    employer: prev.employer,
    contractorName: prev.contractorName,
    panNo: prev.panNo,
    natureOfWork: prev.natureOfWork,
    workAmount: prev.workAmount,
    plumbingPct: prev.plumbingPct,
    electricalPct: prev.electricalPct,
    vatPct: prev.vatPct,
    items: prev.items.map((it) =>
      it.kind === "group"
        ? { ...it, id: newItemId() }
        : { ...it, id: newItemId(), prevQty: 0, thisQty: 0, remarks: "" },
    ),
  };
}