import { Fragment, useEffect, useState } from "react";
import { day, downloadCSV, pctPts, retStyle, useSort } from "./ui.jsx";

// Pre-built indexes: StockScans baskets. Each return is the simple average of the basket's stocks
// (equal-weighted), with prices from Yahoo Finance. Click a basket to see its stocks.
const PERIOD_LABELS = { "1M": "1 month", "3M": "3 months", "6M": "6 months", "12M": "12 months" };

export default function PreBuilt({ args, ask, pending }) {
  const d = args.prebuilt;
  const busy = Boolean(pending.prebuilt);
  const [open, setOpen] = useState({});
  const { apply, th } = useSort("index", "asc");

  useEffect(() => {
    if (!d && !busy) ask("prebuilt", {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (busy || !d) return <p className="working">Loading the pre-built indexes</p>;
  if (!d.ok) return <p className="problem">{d.error}</p>;

  const periods = d.periods || ["1M", "3M", "6M", "12M"];
  const shown = apply(d.rows, (r, k) => r[k]);
  const toggle = (name) => setOpen((o) => ({ ...o, [name]: !o[name] }));
  const save = () =>
    downloadCSV(`pre_built_indexes_${d.asOf}.csv`,
      ["Index", "Stocks", ...periods.map((p) => `${p} return %`)],
      d.rows.map((r) => [r.index, r.stocks, ...periods.map((p) => r[p])]));

  return (
    <>
      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Pre-built indexes</h2>
          <button type="button" className="btn small" onClick={save}>Download CSV</button>
        </div>
        <p className="section-note">
          Returns to {day(d.asOf)}, as the simple average of each basket&apos;s stocks. Prices from Yahoo Finance;
          {d.priceOnly ? " price returns only, dividends not included." : " dividends included."}
          {" "}Click a row to see its stocks.
        </p>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="data">
            <thead>
              <tr>
                {th("index", "Index")}
                {th("stocks", "Stocks", { className: "num" })}
                {periods.map((p) => th(p, PERIOD_LABELS[p] || p, { className: "num" }))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <Fragment key={r.index}>
                  <tr className="clickable" onClick={() => toggle(r.index)} style={{ cursor: "pointer" }}>
                    <td>{open[r.index] ? "▾" : "▸"} {r.index}</td>
                    <td className="num">{r.stocks}</td>
                    {periods.map((p) => (
                      <td key={p} className="num" style={retStyle(r[p], 15)} title={`${r[`${p}_n`] ?? 0} of ${r.stocks} stocks had data`}>
                        {pctPts(r[p])}
                      </td>
                    ))}
                  </tr>
                  {open[r.index] && (
                    <tr>
                      <td colSpan={2 + periods.length} style={{ background: "#f8faf8", whiteSpace: "normal" }}>
                        <table className="data" style={{ width: "100%" }}>
                          <thead>
                            <tr>
                              <th>Stock (NSE)</th>
                              {periods.map((p) => <th key={p} className="num">{p}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {(d.constituents[r.index] || []).map((s) => (
                              <tr key={s.symbol}>
                                <td>{s.symbol}</td>
                                {periods.map((p) => (
                                  <td key={p} className="num" style={retStyle(s[p], 15)}>
                                    {s[p] == null ? "no data" : pctPts(s[p])}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {d.missing?.length > 0 && (
          <p className="section-note" style={{ marginTop: 10 }}>
            No Yahoo Finance data for {d.missing.length} stock{d.missing.length === 1 ? "" : "s"}: {d.missing.join(", ")}.
            Check their symbols in pre_built_indexes.py (YAHOO_OVERRIDE).
          </p>
        )}
        <p className="section-note" style={{ marginTop: 6 }}>
          Updated {d.rendered}. Prices refresh each day after 16:30 IST.
        </p>
      </section>
    </>
  );
}
