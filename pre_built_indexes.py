"""
Pre-built indexes (StockScans theme baskets) with returns calculated from Yahoo Finance.

Plain-language summary
----------------------
* INDEXES holds each basket's name and its stocks (NSE symbols). Edit this list to change a basket.
* yahoo_symbol() turns an NSE symbol into the Yahoo Finance code (adds ".NS").
* fetch_prices() downloads daily closing prices from Yahoo Finance (cached by the app).
* index_returns() gives each basket's 1M, 3M, 6M and 12M return: the simple average of its
  stocks' returns (equal-weighted). Stocks without data are skipped and counted.
"""

from __future__ import annotations

import pandas as pd

# ════════════════════════════════════════════════════════════════════════════
# 1. THE BASKETS — name -> NSE symbols (as listed by StockScans on 17 Dec 2026)
# ════════════════════════════════════════════════════════════════════════════
INDEXES: dict[str, list[str]] = {
    "Affordable Housing Finance": ["HOMEFIRST", "AAVAS", "APTUS", "INDIASHLTR", "AADHARHFC"],
    "Agrochemical Domestic": ["DHANUKA", "IPL", "INSECTICID", "HERANBA", "BESTAGRO", "DHARMAJ"],
    "Alcoholic Beverages": ["UNITDSPR", "UBL", "RADICO", "ABDL", "PICCADIL", "TI", "INDIAGLYCO", "SULA",
                            "GLOBUSSPR", "SDBL", "GMBREW", "ASALCBR", "JAGAJITIND"],
    "CDMO": ["SYNGENE", "GRANULES", "HIKAL", "JUBLPHARMA", "WINDLAS", "DIVISLAB", "BLUEJET", "ONESOURCE",
             "GLAND", "CONCORDBIO", "ANTHEM", "MOREPENLAB", "SHILPAMED", "SUPRIYA", "SAILIFE", "NEULANDLAB",
             "LAURUSLABS", "ACUTAAS", "PPLPHARMA", "COHANCE"],
    "Cables - Power": ["KEI", "POLYCAB", "HAVELLS", "APARINDS", "RRKABEL", "UNIVCABLES", "DIACABS", "VMARCIND"],
    "Cements": ["ULTRACEMCO", "AMBUJACEM", "SHREECEM", "JKCEMENT", "DALBHARAT", "ACC", "RAMCOCEM", "NUVOCO",
                "JKLAKSHMI", "BIRLACORPN", "INDIACEM", "STARCEMENT", "PRSMJOHNSN", "RAIN", "ORIENTCEM",
                "HEIDELBERG", "SAGCEM", "KCP"],
    "Commercial Vehicle Finance": ["CHOLAFIN", "SHRIRAMFIN", "SUNDARMFIN", "M&MFIN"],
    "Consumer Electronics EMS": ["DIXON", "KAYNES", "AMBER", "PGEL", "SYRMA", "AVALON", "EPACK"],
    "Contract Manufacturing": ["DIXON", "AMBER", "EPACK", "PGEL", "INFLAME", "OPTIEMUS"],
    "Co-Working": ["AWFIS", "EFCIL", "WEWORK", "SMARTWORKS"],
    "Credit Ratings": ["CRISIL", "ICRA", "CARERATING"],
    "Data Centre": ["NETWEB", "ANANTRAJ", "TECHNOE", "BBOX", "E2E"],
    "Diagnostics": ["VIJAYA", "THYROCARE", "LALPATHLAB", "KRSNAA", "METROPOLIS", "3BBLACKBIO", "SURAKSHA"],
    "Diamonds, Gems & Jewellery": ["TITAN", "KALYANKJIL", "SENCO", "PNGJL", "SKYGOLD", "THANGAMAYL",
                                   "VAIBHAVGBL", "GOLDIAM", "DPABHUSHAN", "MOTISONS", "TBZ", "RGL",
                                   "KHAZANCHI", "MVGJL", "GARGI", "RBZJEWEL", "BLUESTONE", "SHRINGARMS"],
    "Finance - AMC": ["HDFCAMC", "NAM-INDIA", "UTIAMC", "ABSLAMC", "SRAMSET", "ICICIAMC", "CRAMC", "SBIFUNDS"],
    "FMCG - DAIRY": ["MILKYMIST", "HATSUN", "PARAGMILK", "NESTLEIND", "DODLA", "VADILALIND", "HERITGFOOD"],
    "Geospatial": ["GENESYS", "MAPMYINDIA"],
    "Gold Loan Finance": ["MUTHOOTFIN", "MANAPPURAM", "IIFL", "CSBBANK", "FEDFINA"],
    "Heavy Engineering Equipment": ["GMMPFAUDLR", "BEWLTD", "HLEGLAS", "KLBRENG-B", "THERMAX", "PRAJIND"],
    "Hospitals": ["APOLLOHOSP", "ARTEMISMED", "ASTERDM", "DRAGARWQ", "FORTIS", "GPTHEALTH", "MEDANTA", "HCG",
                  "INDRAMEDCO", "JLHL", "KMCSHIL", "KOVAI", "KIMS", "NH", "MAXHEALTH", "RAINBOW", "SAKAR",
                  "SHALBY", "YATHARTH", "MANIPALHOS"],
    "Hotels": ["INDHOTEL", "EIHOTEL", "CHALET", "LEMONTREE", "JUNIPER", "SAMHI", "PARKHOTELS", "ORIENTHOT",
               "TAJGVK", "EIHAHOTELS", "HLVLTD", "BENARAS", "ROHLTD", "UPHOT", "VHLTD", "KAMATHOTEL",
               "SINCLAIR", "ASIANHOTNR", "ADVANIHOTR", "SAYAJIHOTL"],
    "Liquid Handling Terminals": ["GPPL", "GANESHBE", "ADANIPORTS", "AEGISLOG"],
    "Logistics": ["DELHIVERY", "TVSSCS", "VRLLOG", "ALLCARGO", "MAHLOG", "TCIEXP", "NAVKARCORP"],
    "Micro Finance": ["CREDITACC", "FUSION", "SPANDANA", "SATIN", "ARMANFIN"],
    "Middle Class Apparel": ["MANYAVAR", "TRENT", "SHOPERSTOP", "ARVINDFASN", "GOCOLORS", "CANTABIL"],
    "Mining / Minerals": ["COALINDIA", "VEDL", "KIOCL", "GMDCLTD", "MOIL", "ASHAPURMIN", "ORISSAMINE", "DECNGOLD"],
    "Opalware / Kitchenware": ["LAOPALA", "CELLO", "STOVEKRAFT", "TTKPRESTIG", "BOROLTD", "HAWKINCOOK"],
    "Paints": ["KANSAINER", "ASIANPAINT", "BERGEPAINT", "INDIGOPNTS", "SIRCA", "SHALPAINTS", "KAMOPAINTS"],
    "Paper": ["JKPAPER", "WSTCSTPAPR", "SESHAPAPER", "ANDHRAPAP", "PDMJEPAPER", "TNPL"],
    "PET Waste Recycling": ["GANECOS", "ECORECO", "GRAVITA", "POCL"],
    "Polyester Films": ["GRWRHITECH", "JINDALPOLY", "POLYPLEX", "COSMOFIRST", "ESTER"],
    "Pre-Engineered Buildings": ["EPACKPEB", "INTERARCH", "PENIND", "MBEL", "EVERESTIND"],
    "Private Large Banks": ["AXISBANK", "ICICIBANK", "HDFCBANK", "KOTAKBANK"],
    "PSU Banks": ["SBIN", "BANKBARODA", "PNB", "CANBK", "UNIONBANK", "INDIANB", "IDBI", "IOB", "BANKINDIA",
                  "MAHABANK", "UCOBANK", "CENTRALBK", "PSB"],
    "QSR": ["DEVYANI", "SAPPHIRE", "WESTLIFE", "JUBLFOOD", "SPECIALITY", "RBA"],
    "Railways": ["KERNEX", "RVNL", "TITAGARH", "JWL", "ORIRAIL", "HBLENGINE"],
    "Refrigerant Gas": ["JUBLINGREA", "SRF", "FLUOROCHEM", "NAVINFLUOR"],
    "Shipping": ["GESHIP", "SCI", "KMEW", "SEAMECLTD", "DREDGECORP"],
    "Small Finance Banks": ["AUBANK", "UJJIVANSFB", "EQUITASBNK", "JSFB", "FINOPB", "SURYODAY"],
    "Solar": ["INA", "SOLEX", "ALPEXSOLAR", "WAAREEENER", "WEBELSOLAR", "SWSOLAR", "WAAREERTL", "ORIANA"],
    "Steel Pipes": ["JTLIND", "HARIOMPIPE", "HITECH", "APLAPOLLO", "RAMASTEEL"],
    "Sugar": ["DCMSHRIRAM", "EIDPARRY", "BALRAMCHIN", "TRIVENI", "RENUKA", "MVKAGRO", "DALMIASUG", "BAJAJHIND",
              "GODAVARIB"],
    "Transformer / CRGO": ["JAYBEE", "VILAS", "SIEMENS", "ABB", "SHILCTECH", "VOLTAMP", "TARIL", "POWERINDIA",
                           "CGPOWER", "BBL", "INDOTECH"],
    "Transmission": ["APARINDS", "BBL", "VOLTAMP", "SHILCTECH", "SKIPPER", "TECHNOE", "POLYCAB", "KEI",
                     "POWERGRID", "TARIL"],
    "Tubes & Tyres": ["GOODYEAR", "MRF", "BALKRISIND", "APOLLOTYRE", "CEATLTD", "JKTYRE", "TVSSRICHAK"],
    "Water EPC": ["WABAG", "IONEXCHANG", "VPRPL", "WELENT", "EMSLIMITED", "JASH"],
}

# Symbols whose Yahoo code differs from "<NSE symbol>.NS". Fill in after checking Yahoo Finance.
# Example: {"BBOX": "BLACKBOX.NS"}
YAHOO_OVERRIDE: dict[str, str] = {}

# True = price returns only (no dividends), same basis as StockScans' return numbers.
# False = dividends included, via Yahoo's adjusted close.
PRICE_ONLY = True

PERIODS = {"1M": pd.DateOffset(months=1), "3M": pd.DateOffset(months=3),
           "6M": pd.DateOffset(months=6), "12M": pd.DateOffset(months=12)}


def yahoo_symbol(symbol: str) -> str:
    return YAHOO_OVERRIDE.get(symbol, f"{symbol}.NS")


def all_symbols() -> list[str]:
    """Every unique NSE symbol across all baskets, in a stable order."""
    seen: dict[str, None] = {}
    for stocks in INDEXES.values():
        for s in stocks:
            seen.setdefault(s, None)
    return list(seen)


def fetch_prices(symbols: list[str], start: pd.Timestamp, end: pd.Timestamp) -> pd.DataFrame:
    """Daily closes from Yahoo Finance, one column per NSE symbol. Missing stocks come back as NaN.

    Called by the app (wrapped in st.cache_data) so Yahoo is not hit on every page view.
    """
    import yfinance as yf  # imported here so the rest of the file works without it

    tickers = [yahoo_symbol(s) for s in symbols]
    raw = yf.download(tickers, start=start, end=end, progress=False,
                      auto_adjust=not PRICE_ONLY, group_by="column", threads=True)
    close = raw["Close"] if isinstance(raw.columns, pd.MultiIndex) else raw[["Close"]].rename(columns={"Close": tickers[0]})
    back = {yahoo_symbol(s): s for s in symbols}
    close = close.rename(columns=back)
    return close.sort_index().dropna(how="all")


def _close_on_or_before(close: pd.Series, when: pd.Timestamp) -> float | None:
    s = close.loc[:when].dropna()
    return float(s.iloc[-1]) if len(s) else None


def stock_returns(prices: pd.DataFrame, asof: pd.Timestamp) -> pd.DataFrame:
    """Per stock: % return over 1M, 3M, 6M, 12M, from the last close on/before `asof`."""
    prices = prices.loc[:asof]
    out = {}
    for sym in prices.columns:
        s = prices[sym].dropna()
        if s.empty:
            continue
        last = float(s.iloc[-1])
        row = {}
        for label, off in PERIODS.items():
            base = _close_on_or_before(s, asof - off)
            row[label] = (last / base - 1) * 100 if base else None
        out[sym] = row
    return pd.DataFrame(out).T.reindex(columns=list(PERIODS))


def index_returns(prices: pd.DataFrame, asof: pd.Timestamp) -> pd.DataFrame:
    """One row per basket: equal-weighted average return per period, plus how many stocks had data."""
    per_stock = stock_returns(prices, asof)
    rows = []
    for name, stocks in INDEXES.items():
        sub = per_stock.reindex(stocks)
        row = {"index": name, "stocks": len(stocks)}
        for label in PERIODS:
            vals = sub[label].dropna()
            row[label] = round(vals.mean(), 2) if len(vals) else None
            row[f"{label}_n"] = int(len(vals))
        rows.append(row)
    return pd.DataFrame(rows)


def cutoff_for(now: pd.Timestamp) -> pd.Timestamp:
    """Data refreshes after 16:30 IST on each trading day; before that, use the previous day's close."""
    t = now.tz_convert("Asia/Kolkata") if now.tzinfo else now.tz_localize("Asia/Kolkata")
    day = t.normalize()
    if t.time() < pd.Timestamp("16:30").time():
        day = day - pd.Timedelta(days=1)
    return day.tz_localize(None)
