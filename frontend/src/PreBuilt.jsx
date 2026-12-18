import { Fragment, useEffect, useMemo, useState } from "react";
import { day, downloadCSV, pctPts, retStyle, useSort } from "./ui.jsx";

// Pre-built indexes: StockScans baskets. Each return is the simple average of the basket's stocks
// (equal-weighted), with prices from Yahoo Finance. Click a basket to see its stocks.
// The stocks are drawn as rows of the same table, so their numbers sit exactly under the basket's columns.
const PERIOD_LABELS = { "1M": "1 month", "3M": "3 months", "6M": "6 months", "12M": "12 months" };

function Ret({ v, n, of }) {
  return (
    <>
      {v == null ? <span className="faint">—</span> : <span className="ret" style={retStyle(v, 15)}>{pctPts(v)}</span>}
      {/* the slot is always there (empty when every stock counts) so all numbers line up in the column */}
      {n != null && of != null && n < of && v != null
        ? <small className="pb-n" title={`${n} of ${of} stocks had prices for this period`}>{n}/{of}</small>
        : <small className="pb-n" aria-hidden="true" />}
    </>
  );
}

export default function PreBuilt({ args, ask, pending }) {
  const d = args.prebuilt;
  const busy = Boolean(pending.prebuilt);
  const [open, setOpen] = useState({});
  const [q, setQ] = useState("");
  const { apply, th } = useSort("3M", "desc");   // default: strongest 3-month return first

  useEffect(() => {
    if (!d && !busy) ask("prebuilt", {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const periods = d?.periods || ["1M", "3M", "6M", "12M"];
  const rows = useMemo(() => {
    if (!d?.ok) return [];
    const s = q.trim().toLowerCase();
    if (!s) return d.rows;
    // match a basket's name or any of its stocks
    return d.rows.filter((r) => r.index.toLowerCase().includes(s)
      || (d.constituents[r.index] || []).some((c) => c.symbol.toLowerCase().includes(s)));
  }, [d, q]);

  if (busy || !d) return <p className="working">Loading the pre-built indexes. The first load of the day downloads prices for about 340 stocks and can take a minute or two.</p>;
  if (!d.ok) return <p className="problem">{d.error}</p>;

  const shown = apply(rows, (r, k) => r[k]);
  const toggle = (name) => setOpen((o) => ({ ...o, [name]: !o[name] }));
  const allOpen = shown.length > 0 && shown.every((r) => open[r.index]);
  const setAll = (v) => setOpen(Object.fromEntries(shown.map((r) => [r.index, v])));
  const save = () =>
    downloadCSV(`pre_built_indexes_${d.asOf}.csv`,
      ["Index", "Stocks", ...periods.map((p) => `${p} return %`), ...periods.map((p) => `${p} stocks with data`)],
      d.rows.map((r) => [r.index, r.stocks, ...periods.map((p) => r[p]), ...periods.map((p) => r[`${p}_n`])]));
  const best = [...d.rows].filter((r) => r["3M"] != null).sort((a, b) => b["3M"] - a["3M"]).slice(0, 5);
  const needle = q.trim().toLowerCase();

  return (
    <>
      <section className="pb-hero">
        <div>
          <p className="pb-kicker">Theme baskets from StockScans, priced to {day(d.asOf)}</p>
          <h1 className="pb-title">Pre-built indexes</h1>
          <p className="pb-lede">
            {d.rows.length} baskets. Each return is the simple average of the basket&apos;s stocks, every stock weighted equally.
            Prices from Yahoo Finance, {d.priceOnly ? "price only (dividends not included)" : "dividends included"}.
          </p>
        </div>
        {best.length > 0 && (
          <ol className="pb-best" aria-label="Top 5 baskets by 3-month return">
            {best.map((r, i) => (
              <li key={r.index}>
                <span className="pb-best-rank">{i + 1}</span>
                <span className="pb-best-name">{r.index}</span>
                <span className="ret" style={retStyle(r["3M"], 15)}>{pctPts(r["3M"])}</span>
              </li>
            ))}
            <li className="pb-best-cap">Top 5 by 3-month return</li>
          </ol>
        )}
      </section>

      <section className="section">
        <div className="pb-toolbar">
          <input className="search" type="search" placeholder="Find a basket or stock" value={q}
            onChange={(e) => setQ(e.target.value)} aria-label="Find a basket or stock" />
          <span className="faint">{shown.length} of {d.rows.length} baskets</span>
          <span className="pb-toolbar-right">
            <button type="button" className="btn small" onClick={() => setAll(!allOpen)}>{allOpen ? "Collapse all" : "Expand all"}</button>
            <button type="button" className="btn small gold" onClick={save}>Download CSV</button>
          </span>
        </div>

        <div className="table-wrap">
          <table className="data pb-table">
            <colgroup>
              <col className="pb-col-name" />
              <col className="pb-col-count" />
              {periods.map((p) => <col key={p} className="pb-col-ret" />)}
            </colgroup>
            <thead>
              <tr>
                {th("index", "Index", { firstDir: "asc" })}
                {th("stocks", "Stocks", { className: "num" })}
                {periods.map((p) => th(p, PERIOD_LABELS[p] || p, { className: "num" }))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const isOpen = Boolean(open[r.index]);
                const stocks = d.constituents[r.index] || [];
                return (
                  <Fragment key={r.index}>
                    <tr className={`pb-row${isOpen ? " is-open" : ""}`} onClick={() => toggle(r.index)}>
                      <td>
                        <button type="button" className="pb-toggle" aria-expanded={isOpen}
                          onClick={(e) => { e.stopPropagation(); toggle(r.index); }}>
                          <span className="pb-chev" aria-hidden="true" />
                          {r.index}
                        </button>
                      </td>
                      <td className="num">{r.stocks}</td>
                      {periods.map((p) => (
                        <td key={p} className="num"><Ret v={r[p]} n={r[`${p}_n`]} of={r.stocks} /></td>
                      ))}
                    </tr>
                    {isOpen && stocks.map((s, i) => (
                      <tr key={s.symbol} className={`pb-sub${i === stocks.length - 1 ? " last" : ""}${needle && s.symbol.toLowerCase().includes(needle) ? " hit" : ""}`}>
                        <td><span className="pb-sym">{s.symbol}</span></td>
                        <td className="num faint">{i + 1}</td>
                        {periods.map((p) => (
                          <td key={p} className="num">
                            {s[p] == null ? <span className="faint pb-nodata">no data</span> : <span className="ret" style={retStyle(s[p], 15)}>{pctPts(s[p])}</span>}
                            <small className="pb-n" aria-hidden="true" />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
              {shown.length === 0 && (
                <tr><td colSpan={2 + periods.length} className="faint" style={{ padding: 18 }}>No basket or stock matches “{q}”.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pb-notes">
          <p>A small figure such as <b>14/20</b> under a return means only 14 of the basket&apos;s 20 stocks had prices for that whole period (usually recent listings), so the average covers those 14.</p>
          {d.missing?.length > 0 && (
            <p>No Yahoo Finance prices for {d.missing.length} stock{d.missing.length === 1 ? "" : "s"}: {d.missing.join(", ")}. They are left out of every average.</p>
          )}
          <p className="faint">Updated {d.rendered}. Prices refresh each day after 16:30 IST.</p>
        </div>
      </section>
    </>
  );
}
