import { Fragment, useEffect, useMemo, useState } from "react";
import { Field, Seg, Toggle, day, downloadCSV, num, pct, rankColor, retStyle, useSort } from "./ui.jsx";
import { Bump, QUAD, RankHeat, RRGChart, RSChart, quadOf, shortName } from "./charts.jsx";

const GROUPS = [
  ["Sector", "Sectors"],
  ["Theme", "Themes"],
  ["Benchmark", "Benchmarks"],
];
const bold = (s) => s.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));

export default function Sectors({ args, ask, pending }) {
  const d = args.sectors;
  const dflt = args.defaults?.sectors || { scope: "major", groups: ["Sector", "Theme", "Benchmark"], weeks: 12, basis: "composite", days3m: 90 };
  const [s, setS] = useState(d?.settings || dflt);
  const busy = Boolean(pending.sectors);
  const bases = args.defaults?.bases || { composite: "Rank(1,3,6), as in your sheet", r_3m: "3M return", away_low: "Away from 52W low" };
  const d3 = args.defaults?.days3m || { true: 90, sheet: 60 };
  const maxWeeks = args.defaults?.maxWeeks || 26;

  useEffect(() => {
    if (!d && !busy) ask("sectors", s);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (patch) => {
    const next = { ...s, ...patch };
    if (!next.groups.length) return;
    setS(next);
    ask("sectors", next);
  };
  const toggleGroup = (g) => change({ groups: s.groups.includes(g) ? s.groups.filter((x) => x !== g) : [...s.groups, g] });

  return (
    <>
      <div className="controls">
        <Field label="Indices">
          <Seg label="Which indices" value={s.scope || "major"} onChange={(v) => change({ scope: v })}
            options={[["major", "Major"], ["all", "All NSE"]]} />
        </Field>
        <Field label="Include">
          <div className="chips" role="group" aria-label="Index groups">
            {GROUPS.map(([g, label]) => (
              <button key={g} type="button" className="chip toggleable" aria-pressed={s.groups.includes(g)} onClick={() => toggleGroup(g)}>
                {label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Rank by">
          <select className="select" value={s.basis} onChange={(e) => change({ basis: e.target.value })}>
            {Object.entries(bases).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="3M return looks back">
          <Seg label="3M look-back" value={s.days3m} onChange={(v) => change({ days3m: v })}
            options={[[d3.true, `${d3.true} days`], [d3.sheet, `${d3.sheet} days, as in the sheet`]]} />
        </Field>
        <Field label="Rank history">
          <select className="select" value={s.weeks} onChange={(e) => change({ weeks: Number(e.target.value) })}>
            {[4, 8, 12, 16, 20, maxWeeks].map((w) => <option key={w} value={w}>{w} weeks</option>)}
          </select>
        </Field>
        {busy && <span className="working">{d ? "Updating" : "Ranking every sector and thematic index. The first load can take about a minute."}</span>}
      </div>
      {d && !d.ok && <p className="problem">{d.error}</p>}
      {d && d.ok && <SectorBody d={d} args={args} ask={ask} pending={pending} />}
      {d && d.coverage && <Coverage c={d.coverage} />}
      {d && d.ok && <Method d={d} drill={args.drill} />}
    </>
  );
}

function SectorBody({ d, args, ask, pending }) {
  const rows = d.rows;
  const n = rows.length;
  const top = rows.slice(0, 5);
  const ddef = args.defaults?.drill || { topK: 3, noLenders: true, threshold: 100, history: 6, use_ema: true, cr: 75, mr: 5 };
  const lenderSet = useMemo(() => new Set(d.lenderIndices || []), [d.lenderIndices]);
  const drillable = rows.filter((r) => r.drillable && r.group !== "Benchmark");
  const defaultPicks = (noLenders) => drillable.filter((r) => !(noLenders && lenderSet.has(r.name))).slice(0, ddef.topK).map((r) => r.name);
  const [rsSet, setRsSet] = useState(args.drill?.settings ? { ...ddef, ...args.drill.settings } : ddef);
  const loaded = new Set(rows.map((r) => r.name));
  const [picks, setPicks] = useState((args.drill?.indices || []).filter((x) => loaded.has(x)).length
    ? args.drill.indices.filter((x) => loaded.has(x)) : drillable.map((r) => r.name));   // default: every index

  // first visit: screen the default indices once the ranking is in
  useEffect(() => {
    if (!args.drill && !pending.drill && picks.length) ask("drill", { indices: picks, ...rsSet });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePick = (name) => setPicks((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));
  const runDrill = () => picks.length && ask("drill", { indices: picks, ...rsSet });

  return (
    <>
      <section className="leaders" aria-label="Leadership">
        <div>
          <p className="leaders-date">Strongest indices after the close of {day(d.asOf)}, out of {n}</p>
          <ol className="podium">
            {top.map((r) => {
              const mv = r.prevPos == null ? null : r.prevPos - r.pos;
              return (
                <li key={r.name}>
                  <span className="p-rank">{r.pos}</span>
                  <span>
                    <span className="p-name">{r.name}</span>
                    <span style={{ display: "block", marginTop: 4 }}><Trail trail={r.trail} n={n} /></span>
                  </span>
                  <span className="p-side">
                    <span className="ret" style={retStyle(r.r1m, 0.12)}>{pct(r.r1m)} in 1M</span>
                    <small>{mv == null ? "" : mv === 0 ? "same place as last week" : `${mv > 0 ? "up" : "down"} ${Math.abs(mv)} since last week`}</small>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <div>
          <h2 className="section-title" style={{ marginBottom: 10 }}>This week's rotation</h2>
          <ul className="notes">{d.notes.map((t, i) => <li key={i}>{bold(t)}</li>)}</ul>
        </div>
      </section>

      <Leaderboard d={d} picks={picks} togglePick={togglePick} />

      <Drill args={args} ask={ask} pending={pending} picks={picks} togglePick={togglePick} setPicks={setPicks}
        rsSet={rsSet} setRsSet={setRsSet} runDrill={runDrill} drillable={drillable} lenderSet={lenderSet}
        resetPicks={() => setPicks(defaultPicks(rsSet.noLenders))}
        selectAll={() => setPicks(drillable.map((r) => r.name))} clearPicks={() => setPicks([])} />

      <Rotation weekly={d.rrg} monthly={args.rrgm} ask={ask} pending={pending} />

      <History d={d} />
    </>
  );
}

function Trail({ trail, n, size }) {
  return (
    <span className="trail" title={`Rank over the last ${trail.length} weeks, oldest first: ${trail.map((p) => p ?? "—").join(", ")}`}>
      {trail.map((p, i) => <i key={i} style={{ background: rankColor(p, n), ...(size ? { width: size, height: size * 2 } : {}) }} />)}
    </span>
  );
}

function Leaderboard({ d, picks, togglePick }) {
  const n = d.rows.length;
  const [q, setQ] = useState("");
  const { apply, th } = useSort("pos", "asc");
  const get = (r, k) => (k === "move" ? (r.prevPos == null ? null : r.prevPos - r.pos) : r[k]);
  const shown = apply(d.rows.filter((r) => r.name.toLowerCase().includes(q.toLowerCase())), get);
  const save = () =>
    downloadCSV(`sector_ranking_${d.asOf}.csv`,
      ["Rank", "Index", "Type", "Rank last week", "Close", "52W high", "52W low", "1W", "1M", "3M", "6M ex 1M", "6M", "1Y", "Away from 52W low", "Off 52W high", "Rank(1,3,6)"],
      d.rows.map((r) => [r.pos, r.name, r.group, r.prevPos, r.close, r.high52, r.low52, r.r1w, r.r1m, r.r3m, r.r6mx1m, r.r6m, r.r1y, r.awayLow, r.offHigh, r.score]));
  const RET = [["r1w", "1W"], ["r1m", "1M"], ["r3m", "3M"], ["r6mx1m", "6M ex 1M"], ["r6m", "6M"], ["r1y", "1Y"]];
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">All {n} indices, ranked</h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input className="search" type="search" placeholder="Find an index" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find an index" />
          <button type="button" className="btn small" onClick={save}>Download CSV</button>
        </div>
      </div>
      <p className="section-note" style={{ marginBottom: 10 }}>
        Tick an index to screen its stocks below. The coloured strip is its rank over the last {d.weeks.length} weeks, oldest on the left; green is near the top.
      </p>
      <div className="table-wrap" style={{ maxHeight: 640 }}>
        <table className="data">
          <thead>
            <tr>
              <th aria-label="Screen its stocks" />
              {th("pos", "Rank", { firstDir: "asc" })}
              {th("move", "Move")}
              {th("name", "Index", { firstDir: "asc" })}
              <th>Rank trail</th>
              {RET.map(([k, l]) => th(k, l, { className: "num" }))}
              {th("offHigh", "vs 52W high", { className: "num" })}
              {th("awayLow", "vs 52W low", { className: "num" })}
              {th("score", "Score", { className: "num", firstDir: "asc" })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const mv = r.prevPos == null ? null : r.prevPos - r.pos;
              return (
                <tr key={r.name}>
                  <td>
                    {r.drillable && r.group !== "Benchmark" && (
                      <input type="checkbox" className="pick" checked={picks.includes(r.name)} onChange={() => togglePick(r.name)} aria-label={`Screen ${r.name}`} />
                    )}
                  </td>
                  <td><span className="rank-num">{r.pos}</span></td>
                  <td>{mv == null ? "" : mv === 0 ? <span className="faint">—</span> : <span className={`mv ${mv > 0 ? "up" : "down"}`}>{mv > 0 ? "▲" : "▼"} {Math.abs(mv)}</span>}</td>
                  <td><b style={{ fontWeight: 600 }}>{r.name}</b> <span className="type-tag">{r.group === "Sector" ? "" : r.group.toLowerCase()}</span></td>
                  <td><Trail trail={r.trail} n={n} /></td>
                  {RET.map(([k]) => <td key={k} className="num"><span className="ret" style={retStyle(r[k], k === "r1y" ? 0.4 : k === "r1w" ? 0.05 : 0.18)}>{pct(r[k])}</span></td>)}
                  <td className="num">{pct(r.offHigh)}</td>
                  <td className="num">{pct(r.awayLow)}</td>
                  <td className="num">{num(r.score, 2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Drill({ args, ask, pending, picks, togglePick, setPicks, rsSet, setRsSet, runDrill, drillable, lenderSet, resetPicks, selectAll, clearPicks }) {
  const r = args.drill;
  const busy = Boolean(pending.drill);
  const [adding, setAdding] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [currentOnly, setCurrentOnly] = useState(true);   // default: only stocks at or above the threshold this month
  const [openRow, setOpenRow] = useState(null);
  const [chartMonths, setChartMonths] = useState(24);
  const lastLabel = r?.labels?.[r.labels.length - 1] || "the latest month";
  const stocks = r?.stocks ? (currentOnly ? r.stocks.filter((x) => x.cells[x.cells.length - 1]?.[1]) : r.stocks) : [];
  const chipsShown = showAll || picks.length <= 6 ? picks : picks.slice(0, 6);
  const nameList = (list) => (list.length > 4 ? `${list.length} indices` : list.join(", "));
  const set = (patch) => setRsSet((x) => ({ ...x, ...patch }));
  const changed = !r || JSON.stringify([...(r.indices || [])].sort()) !== JSON.stringify([...picks].sort()) ||
    ["threshold", "history", "use_ema", "cr", "mr", "noLenders"].some((k) => r.settings?.[k] !== rsSet[k]);
  const multi = (s) => s.indices.length > 1;
  const save = () =>
    downloadCSV(`strong_stocks_${r.lastMonth || ""}.csv`,
      ["Symbol", "Company", "Industry", "In strong indices", ...r.labels, "Run", "Close in range", "Month return", "vs 12M EMA", "Price"],
      stocks.map((s) => [s.symbol, s.company, s.industry, s.indices.join("; "), ...s.cells.map((c) => c[0]), s.run, s.cr, s.mr, s.emaGap, s.price]));
  return (
    <section className="section" aria-label="Strong stocks">
      <div className="section-head">
        <h2 className="section-title">Strong stocks inside the leading indices</h2>
        <span className="section-note">Screened with the Abu Abdullah RS rules: RS at or near a 12-month high against Nifty 50.</span>
      </div>
      <div className="panel">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <div className="chips">
            {chipsShown.map((p) => (
              <span key={p} className="chip">{p}{lenderSet.has(p) && rsSet.noLenders ? " (lenders only)" : ""}
                <button type="button" aria-label={`Remove ${p}`} onClick={() => togglePick(p)}>×</button>
              </span>
            ))}
            {picks.length > 6 && (
              <button type="button" className="chip toggleable" onClick={() => setShowAll((x) => !x)}>
                {showAll ? "Show fewer" : `+${picks.length - 6} more`}
              </button>
            )}
            {!picks.length && <span className="muted">No index chosen yet.</span>}
          </div>
          <select className="select" value={adding} aria-label="Add an index"
            onChange={(e) => { if (e.target.value) togglePick(e.target.value); setAdding(""); }}>
            <option value="">Add an index</option>
            {drillable.filter((x) => !picks.includes(x.name)).map((x) => <option key={x.name} value={x.name}>{x.pos}. {x.name}</option>)}
          </select>
          <button type="button" className="linkish" onClick={resetPicks}>Top-ranked</button>
          <button type="button" className="linkish" onClick={selectAll}>Select all {drillable.length}</button>
          {picks.length > 0 && <button type="button" className="linkish" onClick={clearPicks}>Clear</button>}
        </div>
        <div className="controls" style={{ margin: "14px 0 0" }}>
          <Field label="RS threshold"><input className="numin" type="number" min={50} max={100} value={rsSet.threshold} onChange={(e) => set({ threshold: Number(e.target.value) })} /></Field>
          <Field label="Months shown"><input className="numin" type="number" min={3} max={12} value={rsSet.history} onChange={(e) => set({ history: Number(e.target.value) })} /></Field>
          <Field label="Min close in range %"><input className="numin" type="number" min={0} max={100} step={5} value={rsSet.cr} onChange={(e) => set({ cr: Number(e.target.value) })} /></Field>
          <Field label="Min month return %"><input className="numin" type="number" min={-50} max={100} value={rsSet.mr} onChange={(e) => set({ mr: Number(e.target.value) })} /></Field>
          <Toggle checked={rsSet.use_ema} onChange={(v) => set({ use_ema: v })}>Above 12-month EMA</Toggle>
          <Toggle checked={rsSet.noLenders} onChange={(v) => set({ noLenders: v })}>Leave out lenders</Toggle>
          <button type="button" className="btn primary" disabled={busy || !picks.length || !changed} onClick={runDrill}>
            {busy ? "Screening…" : changed ? "Screen these indices" : "Screened"}
          </button>
        </div>
      </div>

      {busy && <p className="working">Screening the stocks of {picks.length} {picks.length === 1 ? "index" : "indices"}</p>}
      {r && !busy && (
        <div style={{ marginTop: 14 }}>
          {r.error && <p className="problem">{r.error}</p>}
          {r.errors?.length > 0 && <p className="notice">No stock list for: {r.errors.join("; ")}</p>}
          {r.ok && (
            <>
              <div className="section-head">
                <p>
                  <b>{r.stocks.length}</b> of {r.members} stocks in {nameList(r.indices)} pass
                  {r.excluded?.length ? ` (${r.excluded.length} lending companies left out)` : ""}.
                  {r.provisional && <span className="muted"> {r.labels[r.labels.length - 1]} is still running, so the last month is provisional.</span>}
                </p>
                {r.stocks.length > 0 && <button type="button" className="btn small" onClick={save}>Download CSV</button>}
              </div>
              {r.stocks.length > 0 && (
                <div style={{ margin: "-2px 0 10px" }}>
                  <Toggle checked={currentOnly} onChange={setCurrentOnly}>
                    Only stocks at or above the RS threshold in {lastLabel}
                    {currentOnly ? ` (${stocks.length} of ${r.stocks.length})` : ""}
                  </Toggle>
                </div>
              )}
              {stocks.length > 0 ? (
                <div className="table-wrap" style={{ maxHeight: 620 }}>
                  <table className="data">
                    <thead>
                      <tr>
                        <th aria-label="Show chart" /><th className="sticky-col">Stock</th><th>Industry</th><th>In leading indices</th>
                        {r.labels.map((l) => <th key={l} className="num">{l}</th>)}
                        <th className="num">Run</th><th className="num">Close in range</th><th className="num">Month return</th><th className="num">vs 12M EMA</th><th className="num">Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stocks.map((s) => (
                        <Fragment key={s.symbol}>
                        <tr className={openRow === s.symbol ? "is-open" : undefined}>
                          <td>
                            <button type="button" className="expander" aria-expanded={openRow === s.symbol}
                              aria-label={`${openRow === s.symbol ? "Hide" : "Show"} the RS chart of ${s.symbol}`}
                              onClick={() => setOpenRow((o) => (o === s.symbol ? null : s.symbol))}>
                              {openRow === s.symbol ? "▾" : "▸"}
                            </button>
                          </td>
                          <td className="sticky-col"><b>{s.symbol}</b><div className="faint" style={{ fontSize: 12, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }}>{s.company}</div></td>
                          <td>{s.industry}</td>
                          <td className={multi(s) ? "multi" : ""}>{s.indices.join(", ")}</td>
                          {s.cells.map((c, i) => (
                            <td key={i} className="num">
                              <span className={`rs ${c[2] ? "high" : c[1] ? "mark" : "no"}`}>{c[0] == null ? "—" : c[0] >= 100 ? "100" : Math.floor(c[0])}</span>
                            </td>
                          ))}
                          <td className="num">{s.run}</td>
                          <td className="num">{num(s.cr * 100, 0)}%</td>
                          <td className="num">{pct(s.mr)}</td>
                          <td className="num">{pct(s.emaGap)}</td>
                          <td className="num">{num(s.price, 2)}</td>
                        </tr>
                        {openRow === s.symbol && (
                          <tr className="detail-row">
                            <td colSpan={9 + r.labels.length}>
                              <div className="rs-detail">
                                <div className="rs-detail-head">
                                  <b>{s.symbol}</b> <span className="muted">relative strength against Nifty 50, month-end closes</span>
                                  <Seg label="Months shown in the chart" value={chartMonths} onChange={setChartMonths}
                                    options={[[6, "6 months"], [12, "12 months"], [24, "24 months"]]} />
                                </div>
                                {s.trail?.rs?.length > 1 ? <RSChart trail={s.trail} months={chartMonths} /> : <p className="muted">Not enough monthly history for a chart.</p>}
                                <p className="section-note" style={{ marginTop: 6 }}>
                                  RS = the stock's month-end close divided by Nifty 50's, rescaled so the first month shown is 100.
                                  The dashed steps are its highest RS of the 12 months up to each month; a dot is a new 12-month high (the
                                  dark 100 cells in the table). {r.provisional ? `${r.labels[r.labels.length - 1]} is still running.` : ""}{" "}
                                  <a href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`NSE:${s.symbol}`)}`} target="_blank" rel="noopener noreferrer">Open the price chart on TradingView</a>
                                </p>
                              </div>
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted">{r.stocks.length > 0
                  ? `None of these stocks is at or above the RS threshold in ${lastLabel}. Switch the filter off to see all ${r.stocks.length}.`
                  : "No stock in these indices meets the RS rules right now. Try more indices, or a lower RS threshold."}</p>
              )}
              <p className="section-note" style={{ marginTop: 8 }}>
                Month cells show RS as a percentage of its 12-month high. Dark: a new 12-month high. Light: at or above the threshold ({r.settings.threshold}%). Run: marked months in a row up to the latest. Bold: the stock is in more than one leading index.
              </p>
              {r.excluded?.length > 0 && (
                <details className="more" style={{ marginTop: 14 }}>
                  <summary>Lending companies left out ({r.excluded.length})</summary>
                  <div className="body">
                    <ul>{r.excluded.map((x) => <li key={x.symbol}><b>{x.symbol}</b> {x.name}: {x.label} <span className="faint">({x.source})</span></li>)}</ul>
                  </div>
                </details>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

const QUAD_ORDER = ["Leading", "Weakening", "Lagging", "Improving"];   // the usual clockwise path
const TF = { W: { unit: "week", label: "Weekly", tail: 8 }, M: { unit: "month", label: "Monthly", tail: 6 } };

function Rotation({ weekly, monthly, ask, pending }) {
  const [tf, setTf] = useState("W");
  const [bench, setBench] = useState("Nifty 50");
  const [tail, setTail] = useState(TF.W.tail);
  const [hidden, setHidden] = useState(() => new Set());
  const [focus, setFocus] = useState(null);
  // the monthly view needs about 6 years of history, so it is fetched only when first asked for
  useEffect(() => {
    if (tf === "M" && !monthly && !pending.rrgm) ask("rrgm");
  }, [tf]); // eslint-disable-line react-hooks/exhaustive-deps
  const chooseTf = (v) => { setTf(v); setTail(TF[v].tail); };
  const unit = TF[tf].unit;
  const src = tf === "W" ? weekly : monthly;
  const loading = tf === "M" && (pending.rrgm || !monthly);
  const benches = Object.keys(src?.bench || {});
  const b = src?.bench?.[bench] || src?.bench?.[benches[0]];
  const benchName = src?.bench?.[bench] ? bench : benches[0];

  const head = (
    <>
      <div className="section-head">
        <h2 className="section-title">Relative rotation graph</h2>
        {b && <span className="section-note">{b.series.length} major sector and thematic indices against {benchName}, {TF[tf].label.toLowerCase()}. The newest point is the {unit} so far ({day(b.dates[b.dates.length - 1])}).</span>}
      </div>
      <p className="lede-small">
        Right of centre: beating the benchmark over recent {unit}s. Above centre: that lead is growing (or the lag is shrinking).
        Indices usually travel clockwise: Improving, then Leading, then Weakening, then Lagging. Each tail is the path over the last {tail} {unit}s; the big dot is now.
      </p>
      <div className="controls" style={{ marginBottom: 12 }}>
        <Field label="Time frame"><Seg label="Time frame" value={tf} onChange={chooseTf} options={[["W", "Weekly"], ["M", "Monthly"]]} /></Field>
        <Field label="Benchmark"><Seg label="Benchmark" value={benchName || bench} onChange={setBench} options={(benches.length ? benches : ["Nifty 50", "Nifty 500"]).map((x) => [x, x])} /></Field>
        <Field label="Tail"><Seg label="Tail length" value={tail} onChange={setTail} options={[4, 6, 8, 12].map((n) => [n, `${n} ${unit}s`])} /></Field>
      </div>
    </>
  );

  if (loading || !b) {
    return (
      <section className="section" aria-label="Relative rotation graph">
        {head}
        <div className="panel">
          {loading ? <p className="working" style={{ margin: 0 }}>Building the monthly view. The first time each day this downloads about 6 years of index history and can take a minute or two.</p>
            : <p className="faint" style={{ margin: 0 }}>{src?.error || "Not available: the benchmark's prices did not load. The data status list at the bottom shows what each index returned."}</p>}
        </div>
        <RRGGuide />
      </section>
    );
  }

  // last period's direction, scaled like the chart (each axis spans its own range)
  const k = b.dates.length - 1;
  const sx = Math.max(0.6, ...b.series.map((s) => Math.abs((s.x[k] ?? 100) - 100)));
  const sy = Math.max(0.3, ...b.series.map((s) => Math.abs((s.y[k] ?? 100) - 100)));
  const latest = b.series.map((s) => {
    const x = s.x[k], y = s.y[k], px = s.x[k - 1], py = s.y[k - 1];
    return { name: s.name, x, y, quad: x == null || y == null ? null : quadOf(x, y),
             angle: px == null || py == null ? null : (Math.atan2((y - py) / sy, (x - px) / sx) * 180) / Math.PI };
  }).filter((r) => r.quad);
  const shown = b.series.filter((s) => !hidden.has(s.name));
  const toggle = (n) => setHidden((h) => { const c = new Set(h); c.has(n) ? c.delete(n) : c.add(n); return c; });
  const onlyQuad = (q) => setHidden(new Set(latest.filter((r) => r.quad !== q).map((r) => r.name)));
  return (
    <section className="section" aria-label="Relative rotation graph">
      {head}
      <div className="rrg">
        <div className="panel rrg-plot">
          {shown.length ? <RRGChart series={shown} dates={b.dates} tail={tail} unit={unit} focus={focus} setFocus={setFocus} />
            : <p className="faint">Every index is hidden. Pick some from the list.</p>}
        </div>
        <div className="panel rrg-list">
          <div className="rrg-list-head">
            <span>Click a name to show or hide it</span>
            <span>
              <button type="button" className="linkbtn" onClick={() => setHidden(new Set())}>Show all</button>
              <button type="button" className="linkbtn" onClick={() => setHidden(new Set(latest.map((r) => r.name)))}>Hide all</button>
            </span>
          </div>
          {QUAD_ORDER.map((q) => {
            const inQ = latest.filter((r) => r.quad === q).sort((a, c) => c.x - a.x);
            return (
              <div key={q} className="rrg-q">
                <h4 style={{ color: QUAD[q].ink }}>
                  {q} <span className="faint">{inQ.length}</span>
                  {inQ.length > 0 && <button type="button" className="linkbtn" onClick={() => onlyQuad(q)}>only these</button>}
                </h4>
                {inQ.length === 0 && <p className="faint" style={{ margin: "2px 0 0" }}>None</p>}
                <ul>
                  {inQ.map((r) => (
                    <li key={r.name}>
                      <button type="button" aria-pressed={!hidden.has(r.name)} onClick={() => toggle(r.name)}
                        onMouseEnter={() => !hidden.has(r.name) && setFocus(r.name)} onMouseLeave={() => setFocus(null)}
                        title={`RS-Ratio ${num(r.x, 2)}, RS-Momentum ${num(r.y, 2)}`}>
                        <i style={{ background: QUAD[q].ink }} />
                        <span className="nm">{shortName(r.name)}</span>
                        {r.angle != null && <span className="dir" aria-label={`direction of the last ${unit}'s move`} style={{ transform: `rotate(${-r.angle}deg)` }}>→</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {b.short?.length > 0 && <p className="faint" style={{ margin: "8px 0 0", fontSize: 12 }}>Not enough {unit}ly history to plot: {b.short.map(shortName).join(", ")}.</p>}
        </div>
      </div>
      <RRGGuide />
    </section>
  );
}

/* ---------- beginner's guide to the RRG ---------- */
function GuideMap() {
  // the four quadrants with the usual clockwise path drawn through them
  return (
    <svg viewBox="0 0 320 250" className="guide-map" role="img" aria-label="The four quadrants and the usual clockwise path">
      <rect x="20" y="10" width="140" height="105" fill={QUAD.Improving.tint} />
      <rect x="160" y="10" width="140" height="105" fill={QUAD.Leading.tint} />
      <rect x="20" y="115" width="140" height="105" fill={QUAD.Lagging.tint} />
      <rect x="160" y="115" width="140" height="105" fill={QUAD.Weakening.tint} />
      <line x1="160" x2="160" y1="10" y2="220" stroke="#84928a" />
      <line x1="20" x2="300" y1="115" y2="115" stroke="#84928a" />
      <text x="28" y="28" style={{ fill: QUAD.Improving.ink, fontWeight: 700 }}>Improving</text>
      <text x="292" y="28" textAnchor="end" style={{ fill: QUAD.Leading.ink, fontWeight: 700 }}>Leading</text>
      <text x="28" y="212" style={{ fill: QUAD.Lagging.ink, fontWeight: 700 }}>Lagging</text>
      <text x="292" y="212" textAnchor="end" style={{ fill: QUAD.Weakening.ink, fontWeight: 700 }}>Weakening</text>
      <defs><marker id="gArr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#13221b" /></marker></defs>
      <path d="M110,150 C70,110 95,55 150,58 C205,60 235,80 228,112" fill="none" stroke="#13221b" strokeWidth="1.8" markerEnd="url(#gArr)" />
      <path d="M226,128 C222,170 190,185 160,178 C120,172 100,165 104,156" fill="none" stroke="#13221b" strokeWidth="1.8" markerEnd="url(#gArr)" />
      <text x="160" y="241" textAnchor="middle" style={{ fill: "#56665e", fontSize: 11 }}>RS-Ratio: behind ← 100 → ahead of the benchmark</text>
      <text transform="translate(10 115) rotate(-90)" textAnchor="middle" style={{ fill: "#56665e", fontSize: 11 }}>RS-Momentum</text>
    </svg>
  );
}

function PatternSketch({ path, quads = ["Improving", "Leading", "Lagging", "Weakening"], label }) {
  return (
    <svg viewBox="0 0 120 90" className="guide-sketch" role="img" aria-label={label}>
      <rect x="0" y="0" width="60" height="45" fill={QUAD[quads[0]].tint} />
      <rect x="60" y="0" width="60" height="45" fill={QUAD[quads[1]].tint} />
      <rect x="0" y="45" width="60" height="45" fill={QUAD[quads[2]].tint} />
      <rect x="60" y="45" width="60" height="45" fill={QUAD[quads[3]].tint} />
      <line x1="60" x2="60" y1="0" y2="90" stroke="#84928a" strokeWidth="0.8" />
      <line x1="0" x2="120" y1="45" y2="45" stroke="#84928a" strokeWidth="0.8" />
      <path d={path} fill="none" stroke="#13221b" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx={path.split(" ").slice(-1)[0].split(",")[0]} cy={path.split(" ").slice(-1)[0].split(",")[1]} r="4" fill="#13221b" stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
}

function RRGGuide() {
  return (
    <details className="more guide">
      <summary>New to RRG? How to read this chart</summary>
      <div className="body">
        <div className="guide-intro">
          <div>
            <h4>The idea in one line</h4>
            <p>The chart answers one question for every sector at once: is it beating the market, and is that getting better or worse?
              "The market" is the benchmark you pick (Nifty 50 or Nifty 500). Every number on the chart is relative to it, so 100 means "exactly level with the market".</p>
            <h4>The two directions</h4>
            <p><b>Left to right (RS-Ratio): who is ahead.</b> Right of the centre line, the sector has done better than the market over recent weeks or months; left of it, worse. The further right, the bigger the lead.</p>
            <p><b>Bottom to top (RS-Momentum): who is speeding up.</b> Above the centre line, the sector's lead is growing (or its lag is shrinking). Below it, the lead is shrinking (or the lag is growing).</p>
            <p>Think of a race. Being right of centre means you are ahead of the pack. Being above centre means you are gaining on the pack right now. A runner can be ahead but slowing down, which is exactly what the Weakening box shows.</p>
          </div>
          <GuideMap />
        </div>

        <h4>The four boxes</h4>
        <table className="guide-table">
          <thead><tr><th>Box</th><th>What it means</th><th>What to look for</th></tr></thead>
          <tbody>
            <tr><td style={{ color: QUAD.Leading.ink }}><b>Leading</b> (top right)</td><td>Ahead of the market and still pulling away.</td><td>The current leaders. Strong stocks usually come from here.</td></tr>
            <tr><td style={{ color: QUAD.Weakening.ink }}><b>Weakening</b> (bottom right)</td><td>Still ahead, but the lead is shrinking.</td><td>A warning to watch, not to panic. Strong sectors often dip in here and turn back up into Leading.</td></tr>
            <tr><td style={{ color: QUAD.Lagging.ink }}><b>Lagging</b> (bottom left)</td><td>Behind the market and falling further behind.</td><td>Usually the place to avoid new buying.</td></tr>
            <tr><td style={{ color: QUAD.Improving.ink }}><b>Improving</b> (top left)</td><td>Still behind, but catching up.</td><td>The early-warning box: tomorrow's leaders often pass through here first. Many also fail and fall back.</td></tr>
          </tbody>
        </table>

        <h4>Reading the tails</h4>
        <ul>
          <li><b>The big dot is now</b>; the small dots are the previous weeks or months, oldest faintest. The newest dot moves until the week or month closes.</li>
          <li><b>Direction matters more than position.</b> A tail pointing up and to the right (towards Leading) is the healthiest shape, wherever it sits. A tail pointing down and to the left is the weakest.</li>
          <li><b>Long tail = big, fast change</b> in relative strength. A short, bunched-up tail means little is changing.</li>
          <li><b>Distance from the centre = how strong.</b> A dot far out to the right is a strong leader; one hugging the centre is close to the market's pace.</li>
          <li><b>Smooth curves are more trustworthy than zig-zags.</b> A tail that keeps flipping direction means no clear trend.</li>
        </ul>

        <h4>Four patterns worth knowing</h4>
        <div className="guide-patterns">
          <figure><PatternSketch label="Tail moving from Improving into Leading" path="M18,40 C30,22 45,14 62,16 C75,17 85,19 94,16" /><figcaption><b>Entering Leading.</b> Crossing from Improving into Leading: a new leader may be emerging. Stronger if it holds for a few periods.</figcaption></figure>
          <figure><PatternSketch label="Tail rolling over from Leading into Weakening" path="M70,30 C85,12 100,16 104,30 C107,40 104,52 98,60" /><figcaption><b>Rolling over.</b> Leading curling down into Weakening: the lead is fading. Time to watch closely.</figcaption></figure>
          <figure><PatternSketch label="Tail hooking back up from Weakening into Leading" path="M66,18 C80,26 92,46 98,56 C104,62 110,50 106,30" /><figcaption><b>Hook back up.</b> A dip into Weakening that turns back up without reaching the left side: the uptrend is resuming. Common in strong sectors.</figcaption></figure>
          <figure><PatternSketch label="Tail turning up from Lagging into Improving" path="M48,80 C32,74 22,62 26,50 C30,40 38,34 50,30" /><figcaption><b>Turning up from Lagging.</b> A first sign of recovery. Many of these fail, so wait for it to keep going.</figcaption></figure>
        </div>

        <h4>Weekly or monthly?</h4>
        <ul>
          <li><b>Monthly</b> is the big picture: slow, steady rotations that play out over many months. Use it to decide which sectors deserve attention at all.</li>
          <li><b>Weekly</b> is the medium term: it shows turns sooner but changes its mind more often. Use it for timing within the sectors the monthly view likes.</li>
          <li>When both agree (for example, Leading on monthly and heading up-right on weekly), the picture is clearer. When they disagree, the weekly move is often just a short pause inside the monthly trend.</li>
        </ul>

        <h4>A simple routine</h4>
        <ol>
          <li>Switch to <b>Monthly</b>. Note the sectors right of centre, or in Improving and heading right.</li>
          <li>Switch to <b>Weekly</b>. Of those, prefer the ones whose tails point up and to the right.</li>
          <li>Check them in the ranking table above, then use "Strong stocks" to find the leading stocks inside them.</li>
        </ol>

        <h4>Common mistakes</h4>
        <ul>
          <li><b>Relative is not absolute.</b> In a falling market, a Leading sector can still lose money; it is just losing less than Nifty. Always check the sector's own price trend too.</li>
          <li><b>It is not a buy or sell signal.</b> RRG helps you decide where to look. Its inventor calls it an idea generator, not a trading system.</li>
          <li><b>Rotation is not always clockwise.</b> Sectors can stall, hook back, or skip a box. Do not assume the next box is guaranteed.</li>
          <li><b>Do not overreact to the newest dot.</b> It is the week or month so far and can change before it closes.</li>
        </ul>

        <h4>Watch and read more</h4>
        <ul>
          <li><a href="https://youtu.be/AEKLNkFi8mQ" target="_blank" rel="noreferrer">Strike Money: Sector Analysis with Relative Rotation Graphs, the ultimate guide for investors</a> (YouTube)</li>
          <li><a href="https://www.youtube.com/watch?v=3uoRGj9ogl4" target="_blank" rel="noreferrer">Strike Money: RRG demo</a> (YouTube)</li>
          <li><a href="https://www.youtube.com/@Strike-money" target="_blank" rel="noreferrer">Strike Money's YouTube channel</a>, for their other RRG videos and webinars with RRG Research</li>
          <li><a href="https://chartschool.stockcharts.com/table-of-contents/chart-analysis/chart-types/relative-rotation-graphs-rrg-charts" target="_blank" rel="noreferrer">StockCharts ChartSchool: Relative Rotation Graphs</a>, the reference written with the inventor, Julius de Kempenaer</li>
        </ul>
        <p className="faint">Strike and StockCharts use the official RRG formulas, which are not public. This chart uses a close approximation, so their numbers and tail shapes will differ a little from this one; the quadrants usually agree.</p>
      </div>
    </details>
  );
}

function History({ d }) {
  const n = d.rows.length;
  const [chosen, setChosen] = useState(d.rows.slice(0, 5).map((r) => r.name));
  const [adding, setAdding] = useState("");
  const bumpRows = chosen.map((name) => d.rows.find((r) => r.name === name)).filter(Boolean);
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">Rank history</h2>
        <span className="section-note">The last trading day of each week; the newest column is provisional until Friday.</span>
      </div>
      <div className="panel">
        <h3 style={{ marginBottom: 10 }}>How the leaders moved</h3>
        <div className="chips" style={{ marginBottom: 6 }}>
          {chosen.map((c) => (
            <span key={c} className="chip">{c}<button type="button" aria-label={`Remove ${c}`} onClick={() => setChosen((x) => x.filter((y) => y !== c))}>×</button></span>
          ))}
          <select className="select" value={adding} aria-label="Add an index to the chart"
            onChange={(e) => { if (e.target.value && chosen.length < 8) setChosen((x) => [...x, e.target.value]); setAdding(""); }}>
            <option value="">Add an index</option>
            {d.rows.filter((r) => !chosen.includes(r.name)).map((r) => <option key={r.name} value={r.name}>{r.pos}. {r.name}</option>)}
          </select>
        </div>
        {bumpRows.length > 0 && <Bump rows={bumpRows} weeks={d.weeks} n={n} />}
      </div>
      <div className="panel" style={{ marginTop: 14 }}>
        <h3 style={{ marginBottom: 10 }}>Every index, week by week</h3>
        <RankHeat rows={d.rows} weeks={d.weeks} n={n} />
      </div>
    </section>
  );
}

function Coverage({ c }) {
  const ok = c.status.filter((s) => s.source && s.source !== "FAILED" && s.source !== "not requested").length;
  return (
    <details className="more">
      <summary>Which indices are included, and where the data came from ({ok} of {c.status.length} loaded{ok < c.status.length ? "; the rest are left out" : ""})</summary>
      <div className="body" style={{ maxWidth: "none" }}>
        <p>{c.scope === "all" ? "Every NSE sectoral and thematic index" : "The major NSE sector and thematic indices (switch to All NSE above for the full list)"}, plus Nifty 50, 200 and 500 as benchmarks. An index that does not load is left out of the ranking and the screen; it appears only in the table below. Checked against niftyindices.com on {c.checked}; new NSE indices are added automatically ({c.discoveryNote}).</p>
        {c.newFound.length > 0 && <p style={{ marginTop: 6 }}><b>Added since then:</b> {c.newFound.map((x) => `${x.name} (${x.group.toLowerCase()})`).join(", ")}.</p>}
        <h4>Left out on purpose</h4>
        <ul>{c.excluded.map((x) => <li key={x.name}><b>{x.name}</b>: {x.why}</li>)}</ul>
        <h4>BSE indices</h4>
        <p>Every BSE sectoral and thematic index either matches an NSE index already here or mixes sectors already covered, except: {c.bse.map((x) => `${x.name}, ${x.why}`).join("; ")}.</p>
        <h4>Data status</h4>
        <div className="table-wrap" style={{ maxHeight: 420, marginTop: 6 }}>
          <table className="data">
            <thead><tr><th>Index</th><th>Group</th><th>Source</th><th>Name used</th><th className="num">Days</th><th>Last close</th><th>Note</th></tr></thead>
            <tbody>
              {c.status.map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td><td>{s.group}</td>
                  <td style={{ color: s.source === "FAILED" ? "var(--down)" : undefined, fontWeight: s.source === "FAILED" ? 650 : 400 }}>{s.source}</td>
                  <td>{s.api}</td><td className="num">{s.rows || ""}</td><td>{s.last ? day(s.last) : ""}</td>
                  <td className="wrap" style={{ minWidth: 200 }}>{s.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

function Method({ d, drill }) {
  const days = d.cfg.days;
  return (
    <details className="more">
      <summary>How the numbers are worked out</summary>
      <div className="body">
        <h4>Ranking (your Google Sheet's method)</h4>
        <ul>
          <li>Returns: the latest close divided by the first close on or after the date N calendar days earlier, minus 1. N is {days["1w"]} for 1W, {days["1m"]} for 1M, {d.settings.days3m} for 3M, {days["6m"]} for 6M and {days["1y"]} for 1Y.</li>
          <li>6M ex 1M: the close a month ago against the close six months ago (your sheet subtracts the two percentages instead).</li>
          <li>52-week high and low: the highest daily high and lowest daily low of the last 365 days.</li>
          <li>Rank(1,3,6) = {d.cfg.w_1m} × rank of 1M + {d.cfg.w_3m} × rank of 3M + {d.cfg.w_6m} × rank of 6M, where rank 1 is the best return and ties share a rank. Lower is better; ties go to the better 1M return.</li>
          <li>Rank history repeats the same calculation as of the last trading day of each week.</li>
        </ul>
        <h4>Relative rotation graph</h4>
        <ul>
          <li>Weekly view: closes on the last trading day of each week. Monthly view: closes on the last trading day of each month, from about {d.rrg?.cfg?.monthly_years ?? 6} years of history. The newest point is the week or month so far.</li>
          <li>RS = the index divided by the benchmark (Nifty 50 or Nifty 500), smoothed with an EMA over {d.rrg?.cfg?.W?.pre ?? 3} weeks (weekly) or {d.rrg?.cfg?.M?.pre ?? 2} months (monthly) to take out noise.</li>
          <li>RS-Ratio = 100 × EMA of RS over {d.rrg?.cfg?.W?.fast ?? 6} periods ÷ EMA of RS over {d.rrg?.cfg?.W?.slow ?? 20} periods (weekly), or {d.rrg?.cfg?.M?.fast ?? 4} and {d.rrg?.cfg?.M?.slow ?? 12} months (monthly). Above 100 means relative strength is in an uptrend.</li>
          <li>RS-Momentum = 100 × RS-Ratio ÷ its own EMA over {d.rrg?.cfg?.W?.signal ?? 6} weeks or {d.rrg?.cfg?.M?.signal ?? 4} months. Above 100 means RS-Ratio is rising.</li>
          <li>Tails are drawn as smooth curves through the weekly or monthly points; the points themselves are the calculated values.</li>
          <li>The original RRG formulas (Julius de Kempenaer) are not published, so this is an approximation built the same way. Quadrants and direction agree with commercial RRG charts in most cases, but the numbers will not match them exactly.</li>
          <li>It always shows the major sector and thematic indices, whatever the filters at the top of the page. An index with too little history for a view is listed under the chart instead of plotted.</li>
        </ul>
        <h4>Strong stocks (the Abu Abdullah screener, same defaults)</h4>
        <ul>
          <li>RS is the stock's month-end close divided by Nifty 50's. The RS ratio is this month's RS as a share of its highest month-end RS in the last 12 months; 100% is a new 12-month high.</li>
          <li>A stock is listed when, in the latest month, it closes at or above its 12-month EMA, its close sits in the top part of the month's range and the month's return clears the minimum, and its RS ratio reached the threshold in at least one of the months shown.</li>
          <li>Banks, NBFCs, housing finance companies and government lenders are left out by default, with the same rule as the Abu Abdullah app.</li>
          <li>Stock lists come from each index's page on niftyindices.com; prices from Yahoo Finance (monthly, adjusted for splits and dividends).</li>
        </ul>
        <p className="faint" style={{ marginTop: 10 }}>Rankings and screens are rule outputs, not investment advice. Updated {d.rendered}{drill?.lastMonth ? `; stock prices to ${day(drill.lastMonth)}` : ""}.</p>
      </div>
    </details>
  );
}
