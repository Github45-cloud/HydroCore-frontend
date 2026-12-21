import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, Heading, Plus, Trash2, Upload } from "lucide-react";
import "../runningBill.css";
import { useApp } from "../context";
import { useCollection } from "../useCollection";
import type { BillItem, Contractor, RunningBill } from "../types";
import {
  DEFAULT_ELECTRICAL_PCT,
  DEFAULT_PLUMBING_PCT,
  DEFAULT_VAT_PCT,
  calcBill,
  billName,
  calcItem,
  defaultBillName,
  newItemId,
  nextBillFrom,
} from "../billCalc";
import { exportBill, importBill } from "../billExcel";
import { confirmDelete, fmtDate, today } from "../utils";
import { Empty, NeedProject, PageHeader } from "../components/ui";

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Draft = RunningBill;

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

function NumInput({
  value,
  onChange,
  label,
  invalid,
}: {
  value?: number;
  onChange: (v: number | undefined) => void;
  label: string;
  invalid?: string;
}) {
  return (
    <input
      className={`rb-in num ${invalid ? "rb-bad" : ""}`}
      title={invalid}
      type="number"
      step="any"
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
    />
  );
}

export default function RunningBillPage() {
  const { project } = useApp();
  const filter = project ? { projectId: project.id } : null;
  const bills = useCollection("runningBills", filter);
  const contractors = useCollection("contractors", filter).rows;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  if (!project) return <NeedProject />;

  const sorted = [...bills.rows].sort((a, b) => b.raNo - a.raNo);
  const blank = (): Draft => ({
    id: "",
    createdAt: "",
    updatedAt: "",
    projectId: project.id,
    billDate: today(),
    natureOfWork: project.name,
    ...nextBillFrom(sorted[0]),
  });

  const importNew = async (file: File) => {
    setError("");
    try {
      const data = await importBill(file);
      const base = blank();
      setDraft({ ...base, ...stripUndefined(data), raNo: data.raNo ?? base.raNo, items: data.items });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file");
    }
  };

  if (draft) {
    return (
      <BillEditor
        key={draft.id || "new"}
        initial={draft}
        contractors={contractors}
        onClose={() => setDraft(null)}
        onSave={async (d) => {
          const { id, createdAt, updatedAt, ...data } = d;
          void createdAt;
          void updatedAt;
          const saved = id ? await bills.update(id, data) : await bills.create(data);
          return saved;
        }}
        onDelete={
          draft.id
            ? async () => {
                await bills.remove(draft.id);
                setDraft(null);
              }
            : undefined
        }
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Running Bill"
        subtitle="Abstract of cost for each RA bill: type the quantities in, or import an Excel sheet"
        actions={
          <>
            <button className="btn ghost" onClick={() => importRef.current?.click()}>
              <Upload size={16} /> Import Excel
            </button>
            <button className="btn primary" onClick={() => setDraft(blank())}>
              + New running bill
            </button>
          </>
        }
      />
      <input
        ref={importRef}
        type="file"
        accept=".xlsx"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void importNew(f);
        }}
      />
      {error && <p className="form-error">{error}</p>}
      {bills.error && <p className="form-error">{bills.error}</p>}
      {!sorted.length ? (
        <Empty
          action={
            <button className="btn primary" onClick={() => setDraft(blank())}>
              + New running bill
            </button>
          }
        >
          No running bills yet. Start the 1st RA bill, or import it from Excel.
        </Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bill</th>
                <th>Date</th>
                <th>Contractor</th>
                <th className="num">This bill (with VAT)</th>
                <th className="num">Cumulative (with VAT)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sorted.map((b) => {
                const t = calcBill(b);
                return (
                  <tr key={b.id} className="clickable" onClick={() => setDraft(b)}>
                    <td>
                      <strong>{billName(b)}</strong>
                    </td>
                    <td>{fmtDate(b.billDate)}</td>
                    <td>{b.contractorName || "—"}</td>
                    <td className="num">Rs {money(t.grand.thisBill)}</td>
                    <td className="num">Rs {money(t.grand.cum)}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn small ghost" onClick={(e) => { e.stopPropagation(); setDraft(b); }}>
                          Open
                        </button>
                        <button
                          className="btn small danger-ghost"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (confirmDelete(`“${billName(b)}”`)) await bills.remove(b.id);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const stripUndefined = <T extends object>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as Partial<T>;

function BillEditor({
  initial,
  contractors,
  onClose,
  onSave,
  onDelete,
}: {
  initial: Draft;
  contractors: Contractor[];
  onClose: () => void;
  onSave: (d: Draft) => Promise<Draft>;
  onDelete?: () => Promise<void>;
}) {
  const [bill, setBill] = useState<Draft>({ ...initial, name: billName(initial) });
  const [dirty, setDirty] = useState(!initial.id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [focusRow, setFocusRow] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  const t = useMemo(() => calcBill(bill), [bill]);
  const name = billName(bill);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // After "+ Add row", jump to the new row so you can start typing straight away.
  useEffect(() => {
    if (!focusRow) return;
    const row = document.querySelector<HTMLElement>(`[data-row="${focusRow}"]`);
    row?.scrollIntoView({ block: "center", behavior: "smooth" });
    row?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    setFocusRow("");
  }, [focusRow]);

  const edit = (patch: Partial<Draft>) => {
    setBill((b) => ({ ...b, ...patch }));
    setDirty(true);
    setNote("");
  };
  const editItem = (id: string, patch: Partial<BillItem>) => edit({ items: bill.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) });
  const addRow = () => {
    const id = newItemId();
    edit({ items: [...bill.items, { id, kind: "item", code: "", description: "", prevQty: 0, thisQty: 0 }] });
    setFocusRow(id);
  };
  const removeRow = (id: string) => edit({ items: bill.items.filter((it) => it.id !== id) });
  const move = (id: string, dir: -1 | 1) => {
    const i = bill.items.findIndex((it) => it.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= bill.items.length) return;
    const items = [...bill.items];
    [items[i], items[j]] = [items[j]!, items[i]!];
    edit({ items });
  };

  /** Changing the RA number also changes the name, unless you gave the bill a name of your own. */
  const setRaNo = (raNo: number) => {
    const wasDefault = !bill.name?.trim() || bill.name === defaultBillName(bill.raNo);
    edit({ raNo, ...(wasDefault && raNo >= 1 ? { name: defaultBillName(raNo) } : {}) });
  };

  const save = async () => {
    setError("");
    if (!Number.isInteger(bill.raNo) || bill.raNo < 1) return setError("RA bill number must be 1 or more");
    setSaving(true);
    try {
      const saved = await onSave({ ...bill, name: name });
      setBill(saved);
      setDirty(false);
      setNote("Saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (dirty && !window.confirm("You have unsaved changes. Leave without saving?")) return;
    onClose();
  };

  const doImport = async (file: File) => {
    setError("");
    try {
      const data = await importBill(file);
      if (bill.items.length && !window.confirm("Importing replaces the rows in this bill. Continue?")) return;
      edit({ ...stripUndefined(data), items: data.items });
      setNote(`Imported ${data.items.filter((i) => i.kind === "item").length} items. Check them, then Save.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file");
    }
  };

  const doExport = async () => {
    setError("");
    try {
      await exportBill({ ...bill, name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the Excel file");
    }
  };

  const pick = (id: string) => {
    const c = contractors.find((x) => x.id === id);
    edit({ contractorId: id || undefined, ...(c ? { contractorName: c.name } : {}) });
  };

  const itemCount = bill.items.filter((i) => i.kind === "item").length;

  return (
    <>
      <div className="page-header">
        <div className="rb-title-wrap">
          <input
            className="rb-title"
            aria-label="Bill name"
            title="Click to rename this bill"
            value={bill.name ?? ""}
            onChange={(e) => edit({ name: e.target.value })}
          />
          <p className="muted">{dirty ? "Unsaved changes" : note || "All changes saved"} · click the name to rename the bill</p>
        </div>
        <div className="page-actions">
          <button className="btn ghost" onClick={close}>
            ← All bills
          </button>
          <button className="btn ghost" onClick={() => importRef.current?.click()}>
            <Upload size={16} /> Import Excel
          </button>
          <button className="btn ghost" onClick={doExport} disabled={!bill.items.length}>
            <Download size={16} /> Export Excel
          </button>
          <button className="btn primary" onClick={save} disabled={saving || !dirty}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
      <input
        ref={importRef}
        type="file"
        accept=".xlsx"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void doImport(f);
        }}
      />
      {error && <p className="form-error">{error}</p>}

      <div className="rb-sections">
        {/* 1. who and what this bill is for */}
        <section className="card rb-section">
          <div className="rb-section-head">
            <span className="rb-step">1</span>
            <div>
              <h2>Bill details</h2>
              <p className="muted">Name, number and date of this bill, and who it is between.</p>
            </div>
          </div>
          <div className="rb-head">
            <label className="rb-wide">
              Bill name
              <input
                value={bill.name ?? ""}
                onChange={(e) => edit({ name: e.target.value })}
              />
            </label>
            <label>
              R.A. bill no.
              <input type="number" min={1} value={bill.raNo} onChange={(e) => setRaNo(Number(e.target.value))} />
            </label>
            <label>
              Bill date
              <input type="date" value={bill.billDate ?? ""} onChange={(e) => edit({ billDate: e.target.value })} />
            </label>
            <label>
              Employer
              <input value={bill.employer ?? ""} onChange={(e) => edit({ employer: e.target.value })} />
            </label>
            <label>
              Contractor
              <select value={bill.contractorId ?? ""} onChange={(e) => pick(e.target.value)}>
                <option value="">Choose a contractor…</option>
                {contractors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="or type the contractor name"
                value={bill.contractorName ?? ""}
                onChange={(e) => edit({ contractorName: e.target.value })}
              />
            </label>
            <label>
              PAN no.
              <input value={bill.panNo ?? ""} onChange={(e) => edit({ panNo: e.target.value })} />
            </label>
            <label className="rb-wide">
              Nature of work
              <input value={bill.natureOfWork ?? ""} onChange={(e) => edit({ natureOfWork: e.target.value })} />
            </label>
            <label>
              Work amount (Rs)
              <NumInput label="Work amount" value={bill.workAmount} onChange={(v) => edit({ workAmount: v })} />
            </label>
          </div>
        </section>

        {/* 2. the measured work */}
        <section className="card rb-section">
          <div className="rb-section-head">
            <span className="rb-step">2</span>
            <div>
              <h2>Abstract of cost</h2>
              <p className="muted">
                {itemCount} item{itemCount === 1 ? "" : "s"}. Fill in the white cells. Grey cells work themselves out. Cumulative and This bill are linked: change one and the other follows.
              </p>
            </div>
          </div>
          <div className="rb-wrap">
            <table className="rb-table">
              <thead>
                <tr>
                  <th rowSpan={2} className="rb-act-h">Row</th>
                  <th rowSpan={2}>Item no</th>
                  <th rowSpan={2} className="rb-desc">Description of works</th>
                  <th rowSpan={2}>Unit</th>
                  <th colSpan={3} className="rb-g-boq">As per BOQ</th>
                  <th colSpan={3} className="rb-g-qty">Quantity</th>
                  <th colSpan={3} className="rb-g-amt">Amount (Rs)</th>
                  <th rowSpan={2}>Remarks</th>
                </tr>
                <tr>
                  <th className="rb-g-boq">Quantity</th>
                  <th className="rb-g-boq">Rate</th>
                  <th className="rb-g-boq">Amount</th>
                  <th className="rb-g-qty">Cumulative upto this bill</th>
                  <th className="rb-g-qty">This bill</th>
                  <th className="rb-g-qty">Previous bill</th>
                  <th className="rb-g-amt">Cumulative upto this bill</th>
                  <th className="rb-g-amt">This bill</th>
                  <th className="rb-g-amt">Previous bill</th>
                </tr>
              </thead>
              <tbody>
                {bill.items.map((it, i) => {
                  const actions = (
                    <td className="rb-actions">
                      <button
                        className={`icon-btn ${it.kind === "group" ? "on" : ""}`}
                        aria-label={it.kind === "group" ? "Make this a normal item" : "Make this a heading"}
                        title={it.kind === "group" ? "Heading row (click to make it an item)" : "Make this row a heading"}
                        onClick={() => editItem(it.id, { kind: it.kind === "group" ? "item" : "group" })}
                      >
                        <Heading size={14} />
                      </button>
                      <button className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(it.id, -1)}>
                        <ArrowUp size={14} />
                      </button>
                      <button className="icon-btn" aria-label="Move down" disabled={i === bill.items.length - 1} onClick={() => move(it.id, 1)}>
                        <ArrowDown size={14} />
                      </button>
                      <button className="icon-btn" aria-label="Delete row" onClick={() => removeRow(it.id)}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  );
                  if (it.kind === "group") {
                    return (
                      <tr key={it.id} data-row={it.id} className="rb-group">
                        {actions}
                        <td>
                          <input className="rb-in" aria-label="Item no" value={it.code} onChange={(e) => editItem(it.id, { code: e.target.value })} />
                        </td>
                        <td colSpan={12}>
                          <input
                            className="rb-in"
                            aria-label="Heading"
                            placeholder="Heading, e.g. Earthwork"
                            value={it.description}
                            onChange={(e) => editItem(it.id, { description: e.target.value })}
                          />
                        </td>
                      </tr>
                    );
                  }
                  const c = calcItem(it);
                  return (
                    <tr key={it.id} data-row={it.id}>
                        {actions}
                      <td>
                        <input className="rb-in" aria-label="Item no" value={it.code} onChange={(e) => editItem(it.id, { code: e.target.value })} />
                      </td>
                      <td className="rb-desc">
                        <textarea
                          className="rb-in"
                          rows={2}
                          aria-label="Description"
                          value={it.description}
                          onChange={(e) => editItem(it.id, { description: e.target.value })}
                        />
                      </td>
                      <td>
                        <input className="rb-in rb-unit" aria-label="Unit" value={it.unit ?? ""} onChange={(e) => editItem(it.id, { unit: e.target.value })} />
                      </td>
                      <td><NumInput label="BOQ quantity" value={it.boqQty} onChange={(v) => editItem(it.id, { boqQty: v })} /></td>
                      <td><NumInput label="Rate" value={it.rate} onChange={(v) => editItem(it.id, { rate: v })} /></td>
                      <td className="num rb-calc">{money(c.boqAmount)}</td>
                      <td>
                        <NumInput
                          label="Cumulative quantity"
                          value={round6(c.cumQty)}
                          invalid={(it.thisQty ?? 0) < 0 ? "Cumulative is less than the previous quantity" : undefined}
                          onChange={(v) => editItem(it.id, { thisQty: round6((v ?? 0) - (it.prevQty ?? 0)) })}
                        />
                      </td>
                      <td><NumInput label="This bill quantity" value={it.thisQty} onChange={(v) => editItem(it.id, { thisQty: v })} /></td>
                      <td><NumInput label="Previous quantity" value={it.prevQty} onChange={(v) => editItem(it.id, { prevQty: v })} /></td>
                      <td className="num rb-calc">{money(c.cumAmount)}</td>
                      <td className="num rb-calc">{money(c.thisAmount)}</td>
                      <td className="num rb-calc">{money(c.prevAmount)}</td>
                      <td className="rb-status">
                        <input className="rb-in" aria-label="Remarks" value={it.remarks ?? ""} onChange={(e) => editItem(it.id, { remarks: e.target.value })} />
                      </td>
                    </tr>
                  );
                })}
                {!bill.items.length && (
                  <tr>
                    <td colSpan={14}>
                      <Empty>No rows yet. Click “Add row”, or use Import Excel.</Empty>
                    </td>
                  </tr>
                )}
                <tr className="rb-add">
                  <td colSpan={14}>
                    <button className="btn small primary" onClick={addRow}>
                      <Plus size={14} /> Add row
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. what the bill adds up to */}
        <section className="card rb-section">
          <div className="rb-section-head">
            <span className="rb-step">3</span>
            <div>
              <h2>Bill summary</h2>
              <p className="muted">Totals from the table above, with plumbing, electrical and VAT. You can change the percentages.</p>
            </div>
          </div>
          <div className="rb-tiles">
            <div className="rb-tile">
              <span>This bill (with VAT)</span>
              <strong>Rs {money(t.grand.thisBill)}</strong>
            </div>
            <div className="rb-tile">
              <span>Cumulative upto this bill</span>
              <strong>Rs {money(t.grand.cum)}</strong>
            </div>
            <div className="rb-tile">
              <span>Previous bills</span>
              <strong>Rs {money(t.grand.prev)}</strong>
            </div>
          </div>
          <div className="rb-wrap rb-summary-wrap">
            <table className="rb-summary">
              <thead>
                <tr>
                  <th />
                  <th className="num">As per BOQ</th>
                  <th className="num">Cumulative upto this bill</th>
                  <th className="num">This bill</th>
                  <th className="num">Previous bill</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Total of works</td>
                  <td className="num">{money(t.works.boq)}</td>
                  <td className="num">{money(t.works.cum)}</td>
                  <td className="num">{money(t.works.thisBill)}</td>
                  <td className="num">{money(t.works.prev)}</td>
                </tr>
                <PctRow
                  label="Plumbing (piping work)"
                  pct={bill.plumbingPct ?? DEFAULT_PLUMBING_PCT}
                  onPct={(v) => edit({ plumbingPct: v })}
                  boq={t.plumbing}
                />
                <PctRow
                  label="Electrical"
                  pct={bill.electricalPct ?? DEFAULT_ELECTRICAL_PCT}
                  onPct={(v) => edit({ electricalPct: v })}
                  boq={t.electrical}
                />
                <tr className="rb-sub">
                  <td>Total</td>
                  <td className="num">{money(t.subtotal.boq)}</td>
                  <td className="num">{money(t.subtotal.cum)}</td>
                  <td className="num">{money(t.subtotal.thisBill)}</td>
                  <td className="num">{money(t.subtotal.prev)}</td>
                </tr>
                <PctRow
                  label="VAT"
                  pct={bill.vatPct ?? DEFAULT_VAT_PCT}
                  onPct={(v) => edit({ vatPct: v })}
                  boq={t.vat.boq}
                  cum={t.vat.cum}
                  thisBill={t.vat.thisBill}
                  prev={t.vat.prev}
                />
                <tr className="rb-grand">
                  <td>Grand total</td>
                  <td className="num">{money(t.grand.boq)}</td>
                  <td className="num">{money(t.grand.cum)}</td>
                  <td className="num">{money(t.grand.thisBill)}</td>
                  <td className="num">{money(t.grand.prev)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {onDelete && (
            <div className="rb-danger">
              <button
                className="btn danger-ghost"
                onClick={async () => {
                  if (confirmDelete(`“${name}”`)) await onDelete();
                }}
              >
                Delete this bill
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function PctRow({
  label,
  pct,
  onPct,
  boq,
  cum,
  thisBill,
  prev,
}: {
  label: string;
  pct: number;
  onPct: (v: number | undefined) => void;
  boq: number;
  cum?: number;
  thisBill?: number;
  prev?: number;
}) {
  const cell = (v?: number) => <td className="num">{v != null ? money(v) : <span className="muted">—</span>}</td>;
  return (
    <tr className="rb-pct">
      <td>
        {label}
        <span className="rb-pct-in">
          <NumInput label={`${label} percent`} value={pct} onChange={onPct} />%
        </span>
      </td>
      {cell(boq)}
      {cell(cum)}
      {cell(thisBill)}
      {cell(prev)}
    </tr>
  );
}