"""Synthetic finance data for CFO Intelligence (fixed seed: same numbers every run).

Writes data/csv/*.csv. A fictional five-entity banking group, Marrowind Financial Group,
fiscal year 2026, actuals January to October, budget for all twelve months.
Planted stories are described in data/README.md.

Run: python3 scripts/generate_data.py
"""
import csv
import os
import random

SEED = 2126
rng = random.Random(SEED)
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "csv")
os.makedirs(OUT, exist_ok=True)

MONTHS = [f"2026-{m:02d}-01" for m in range(1, 13)]
ACTUAL_MONTHS = MONTHS[:10]  # January to October 2026; books closed for October

ENTITIES = [
    # id, name, currency, country, parent
    ("MFG-US", "Marrowind Bank, N.A.", "USD", "United States", ""),
    ("MFG-UK", "Marrowind Bank UK plc", "GBP", "United Kingdom", "MFG-US"),
    ("MFG-EU", "Marrowind Europe S.A.", "EUR", "Luxembourg", "MFG-US"),
    ("MFG-CA", "Marrowind Bank Canada", "CAD", "Canada", "MFG-US"),
    ("MFG-SS", "Marrowind Shared Services LLC", "USD", "United States", "MFG-US"),
]

ACCOUNTS = [
    # account, name, type, pl_line, sort
    ("4000", "Interest income - loans", "REVENUE", "Net interest income", 10),
    ("4010", "Interest income - securities", "REVENUE", "Net interest income", 11),
    ("5000", "Interest expense - deposits", "EXPENSE", "Net interest income", 12),
    ("5010", "Interest expense - borrowings", "EXPENSE", "Net interest income", 13),
    ("4100", "Card and payments fees", "REVENUE", "Non-interest income", 20),
    ("4110", "Wealth and advisory fees", "REVENUE", "Non-interest income", 21),
    ("4140", "Commercial banking fees", "REVENUE", "Non-interest income", 22),
    ("4120", "Intercompany service revenue", "REVENUE", "Non-interest income", 23),
    ("6000", "Salaries and benefits", "EXPENSE", "Non-interest expense", 30),
    ("6100", "Technology and vendor services", "EXPENSE", "Non-interest expense", 31),
    ("6200", "Occupancy", "EXPENSE", "Non-interest expense", 32),
    ("6300", "Marketing", "EXPENSE", "Non-interest expense", 33),
    ("6400", "Professional fees", "EXPENSE", "Non-interest expense", 34),
    ("6500", "Intercompany service charges", "EXPENSE", "Non-interest expense", 35),
    ("6900", "Provision for credit losses", "EXPENSE", "Provision for credit losses", 40),
    ("1000", "Cash and due from banks", "ASSET", "Assets", 50),
    ("1100", "Investment securities", "ASSET", "Assets", 51),
    ("1200", "Loans, net", "ASSET", "Assets", 52),
    ("1300", "Other assets", "ASSET", "Assets", 53),
    ("1400", "Intercompany receivable", "ASSET", "Assets", 54),
    ("2000", "Deposits", "LIABILITY", "Liabilities", 60),
    ("2100", "Borrowings", "LIABILITY", "Liabilities", 61),
    ("2200", "Other liabilities", "LIABILITY", "Liabilities", 62),
    ("2300", "Intercompany payable", "LIABILITY", "Liabilities", 63),
    ("3000", "Shareholders' equity", "EQUITY", "Equity", 70),
]

# FX: USD per one unit of local currency. Budget rate is fixed for the year.
BUDGET_RATE = {"USD": 1.0, "GBP": 1.27, "EUR": 1.08, "CAD": 0.735}
AVG_RATE = {
    "USD": [1.0] * 10,
    "GBP": [1.268, 1.262, 1.271, 1.279, 1.284, 1.276, 1.281, 1.287, 1.279, 1.274],
    # Story 4: the euro strengthens sharply from July.
    "EUR": [1.079, 1.083, 1.091, 1.097, 1.089, 1.102, 1.148, 1.169, 1.181, 1.172],
    "CAD": [0.738, 0.734, 0.729, 0.731, 0.736, 0.733, 0.729, 0.727, 0.731, 0.734],
}
END_RATE = {
    "USD": [1.0] * 10,
    "GBP": [1.265, 1.267, 1.276, 1.282, 1.280, 1.279, 1.285, 1.284, 1.276, 1.271],
    "EUR": [1.081, 1.087, 1.094, 1.093, 1.096, 1.121, 1.162, 1.176, 1.179, 1.169],
    "CAD": [0.736, 0.731, 0.730, 0.733, 0.735, 0.731, 0.728, 0.729, 0.733, 0.735],
}

# Cost centers: id, entity, name, segment
COST_CENTERS = []
CC_ACCOUNTS = {}  # cost center -> {account: monthly budget in local millions}
SIZE = {"MFG-US": 1.0, "MFG-UK": 0.19, "MFG-EU": 0.15, "MFG-CA": 0.11}
for e, _, cur, _, _ in ENTITIES:
    if e == "MFG-SS":
        continue
    s = SIZE[e]
    ccs = [
        ("RET", "Retail Banking", "Consumer", {"4100": 42 * s, "6000": 31 * s, "6300": 6 * s, "6900": 11 * s}),
        ("COM", "Commercial Banking", "Commercial", {"4140": 15 * s, "6000": 22 * s, "6900": 7 * s}),
        ("TRS", "Treasury", "Corporate", {"6000": 3 * s}),
        ("TEC", "Technology", "Corporate", {"6000": 17 * s, "6100": 22 * s}),
        ("OPS", "Operations", "Corporate", {"6000": 14 * s, "6100": 4 * s, "6200": 9 * s}),
        ("FIN", "Finance and Administration", "Corporate", {"6000": 8 * s, "6400": 5 * s, "6200": 2 * s}),
    ]
    if e in ("MFG-US", "MFG-UK"):
        ccs.insert(2, ("WLT", "Wealth Management", "Wealth", {"4110": 18 * s / (0.6 if e == "MFG-UK" else 1), "6000": 7 * s}))
    for code, name, seg, accts in ccs:
        cid = f"{e[4:]}-{code}"
        COST_CENTERS.append((cid, e, name, seg, ""))
        CC_ACCOUNTS[cid] = dict(accts)
    if e == "MFG-US":
        # Story 1: an outsourced card-processing vendor, its own cost center with no staff.
        COST_CENTERS.append(("US-OPS-340", e, "Card Processing Vendor Services", "Consumer", "Quellbrook Processing (outsourced)"))
        CC_ACCOUNTS["US-OPS-340"] = {"6100": 4.2}
COST_CENTERS += [
    ("SS-TEC", "MFG-SS", "Shared Technology Services", "Corporate", ""),
    ("SS-OPS", "MFG-SS", "Shared Operations", "Corporate", ""),
    ("SS-FIN", "MFG-SS", "Shared Finance and Billing", "Corporate", ""),
]
CC_ACCOUNTS["SS-TEC"] = {"6000": 3.1, "6100": 2.4}
CC_ACCOUNTS["SS-OPS"] = {"6000": 1.2, "6200": 0.4}
CC_ACCOUNTS["SS-FIN"] = {"6000": 0.3, "6400": 0.2}

# NII drivers: average balance (local millions) and annual rate. Product -> cost center and account.
PRODUCTS = [
    # product, cc code, account, budget balance (US scale), budget rate
    ("Retail loans", "RET", "4000", 28000, 0.064),
    ("Commercial loans", "COM", "4000", 22000, 0.069),
    ("Investment securities", "TRS", "4010", 15000, 0.042),
    ("Retail deposits", "RET", "5000", 38000, 0.026),
    ("Commercial deposits", "COM", "5000", 20000, 0.036),
    ("Borrowings", "TRS", "5010", 4000, 0.050),
]

# Intercompany service billing from Shared Services, in USD (the billing currency), per month.
IC_BILLING = {"MFG-US": 3.0, "MFG-UK": 2.4, "MFG-EU": 1.6, "MFG-CA": 1.0}


def noise(sd=0.018):
    return 1 + rng.gauss(0, sd)


def money(x_millions):
    return round(x_millions * 1_000_000, 2)


gl, budget, drivers, ic, headcount, forecast = [], [], [], [], [], []

# ---- NII drivers and the interest lines they produce ----
for e, _, cur, _, _ in ENTITIES:
    if e == "MFG-SS":
        continue
    s = SIZE[e]
    for prod, code, acct, bal, rate in PRODUCTS:
        cid = f"{e[4:]}-{code}"
        growth = 0.0025 if "deposits" in prod.lower() else 0.003
        for i, m in enumerate(MONTHS):
            b_bal = bal * s * (1 + growth) ** i
            b_rate = rate
            budget.append((m, e, cid, acct, money(b_bal * b_rate / 12)))
            if i >= 10:
                continue
            a_bal = b_bal * noise(0.006)
            a_rate = b_rate + rng.gauss(0, 0.0006)
            if e == "MFG-US":
                # Story 3: loan volume runs below plan from spring, but deposit rates paid
                # stay far below the plan's assumed deposit beta, so NII beats plan on rate.
                ramp = min(1.0, max(0.0, (i - 2) / 4))
                if "loans" in prod.lower():
                    a_bal = b_bal * (1 - 0.034 * ramp) * noise(0.003)
                    a_rate = b_rate + rng.gauss(0, 0.0003)
                if prod == "Retail deposits":
                    a_rate = b_rate - 0.0042 * ramp - 0.0004
                if prod == "Commercial deposits":
                    a_rate = b_rate - 0.0026 * ramp
            if e == "MFG-EU" and i >= 6 and "loans" in prod.lower():
                # Story 4: euro-area loan books shrink in local currency from July.
                a_bal = b_bal * (1 - 0.046) * noise(0.004)
            a_rate = round(a_rate, 5)
            a_bal = round(a_bal, 1)
            drivers.append((m, e, prod, cid, acct, a_bal, a_rate, round(b_bal, 1), round(b_rate, 5)))
            gl.append((m, e, cid, acct, money(a_bal * a_rate / 12)))

# ---- Fees and operating expense lines ----
for cid, accts in CC_ACCOUNTS.items():
    e = next(c[1] for c in COST_CENTERS if c[0] == cid)
    for acct, base in accts.items():
        for i, m in enumerate(MONTHS):
            season = 1 + 0.03 * ((i % 3) - 1) if acct in ("4100", "6300") else 1.0
            b = base * season * (1.002 ** i)
            budget.append((m, e, cid, acct, money(b)))
            if i >= 10:
                continue
            a = b * noise(0.02 if acct != "6900" else 0.06)
            if cid == "US-OPS-340" and i >= 6:
                # Story 1: the processing vendor's per-transaction price resets in July.
                a = b * [1.64, 1.69, 1.76, 1.71][i - 6]
            if e == "MFG-EU" and i >= 6 and acct in ("4100", "4140"):
                a = b * 0.95 * noise(0.006)  # Story 4: fee income misses in local currency too
            gl.append((m, e, cid, acct, money(a)))

# ---- Intercompany billing (Shared Services -> each bank), recorded on both sides ----
for i, m in enumerate(MONTHS):
    for buyer, usd in IC_BILLING.items():
        b_usd = usd * (1.002 ** i)
        cur = next(x[2] for x in ENTITIES if x[0] == buyer)
        budget.append((m, "MFG-SS", "SS-FIN", "4120", money(b_usd)))
        budget.append((m, buyer, f"{buyer[4:]}-FIN", "6500", money(b_usd / BUDGET_RATE[cur])))
        if i >= 10:
            continue
        seller = round(b_usd * noise(0.01), 4)
        recorded = seller
        doc = f"ICB-{m[:7].replace('-', '')}-{buyer[4:]}"
        note = ""
        if buyer == "MFG-UK" and m == "2026-09-01":
            # Story 2: Shared Services bills a one-off migration invoice the UK bank never books.
            seller = round(seller + 1.8, 4)
            note = "Includes one-off core banking migration support invoice ICB-202609-UK-M"
        ic.append((m, "MFG-SS", buyer, "4120", "6500", money(seller), money(recorded), "USD", doc, note))
        gl.append((m, "MFG-SS", "SS-FIN", "4120", money(seller)))
        gl.append((m, buyer, f"{buyer[4:]}-FIN", "6500", money(recorded / AVG_RATE[cur][i])))

# ---- Balance sheet (month-end, local currency) ----
bs = []
for e, _, cur, _, _ in ENTITIES:
    for i, m in enumerate(ACTUAL_MONTHS):
        d = {p: next((r[5] for r in drivers if r[0] == m and r[1] == e and r[2] == p), 0.0) for p, *_ in PRODUCTS}
        if e == "MFG-SS":
            assets = {"1000": 14.0 * noise(0.02), "1300": 21.0 * noise(0.01),
                      "1400": sum(r[5] for r in ic if r[0] == m) / 1e6}
            liabs = {"2200": 9.5 * noise(0.02)}
        else:
            s = SIZE[e]
            loans = d["Retail loans"] + d["Commercial loans"]
            assets = {"1000": 6200 * s * noise(0.03), "1100": d["Investment securities"], "1200": loans * 0.985,
                      "1300": 2100 * s * noise(0.01)}
            liabs = {"2000": d["Retail deposits"] + d["Commercial deposits"], "2100": d["Borrowings"], "2200": 1500 * s * noise(0.02),
                     "2300": next(r[6] for r in ic if r[0] == m and r[2] == e) / 1e6 / AVG_RATE[cur][i]}
        equity = sum(assets.values()) - sum(liabs.values())
        for a, v in {**assets, **liabs, "3000": equity}.items():
            bs.append((m, e, f"{e[4:]}-BS", a, money(v)))

# ---- Headcount (FTE) ----
for cid, e, name, seg, _ in COST_CENTERS:
    base = round(CC_ACCOUNTS[cid].get("6000", 0) * 1e6 * 12 / 150_000 / (BUDGET_RATE["USD"]))
    for i, m in enumerate(MONTHS):
        b = base
        a = None if i >= 10 else max(0, round(base * noise(0.012)))
        headcount.append((m, e, cid, a, b))

# ---- Q2 reforecast for July to December (approved in July) ----
for m, e, cid, acct, amt in budget:
    if m >= "2026-07-01":
        adj = 1 + rng.gauss(0, 0.01)
        forecast.append((m, e, cid, acct, round(amt * adj, 2), "Q2 reforecast"))

# ---- FX table ----
fx = []
for cur in ("USD", "GBP", "EUR", "CAD"):
    for i, m in enumerate(MONTHS):
        a = AVG_RATE[cur][i] if i < 10 else None
        en = END_RATE[cur][i] if i < 10 else None
        fx.append((m, cur, a, en, BUDGET_RATE[cur]))


def write(name, header, rows):
    with open(os.path.join(OUT, name), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)
    print(f"{name}: {len(rows)} rows")


write("entities.csv", ["ENTITY_ID", "ENTITY_NAME", "CURRENCY", "COUNTRY", "PARENT_ENTITY_ID"], ENTITIES)
write("chart_of_accounts.csv", ["ACCOUNT", "ACCOUNT_NAME", "ACCOUNT_TYPE", "REPORT_LINE", "SORT_ORDER"], ACCOUNTS)
write("cost_centers.csv", ["COST_CENTER_ID", "ENTITY_ID", "COST_CENTER_NAME", "SEGMENT", "VENDOR"], COST_CENTERS)
write("fx_rates.csv", ["MONTH", "CURRENCY", "AVG_RATE", "END_RATE", "BUDGET_RATE"], fx)
write("gl_balances.csv", ["MONTH", "ENTITY_ID", "COST_CENTER_ID", "ACCOUNT", "AMOUNT_LC"], gl + bs)
write("budget.csv", ["MONTH", "ENTITY_ID", "COST_CENTER_ID", "ACCOUNT", "AMOUNT_LC"], budget)
write("forecast.csv", ["MONTH", "ENTITY_ID", "COST_CENTER_ID", "ACCOUNT", "AMOUNT_LC", "VERSION"], forecast)
write("intercompany.csv", ["MONTH", "SELLER_ENTITY_ID", "BUYER_ENTITY_ID", "SELLER_ACCOUNT", "BUYER_ACCOUNT",
                           "SELLER_AMOUNT", "BUYER_AMOUNT", "CURRENCY", "DOCUMENT_ID", "NOTE"], ic)
write("headcount.csv", ["MONTH", "ENTITY_ID", "COST_CENTER_ID", "FTE_ACTUAL", "FTE_BUDGET"], headcount)
write("nii_drivers.csv", ["MONTH", "ENTITY_ID", "PRODUCT", "COST_CENTER_ID", "ACCOUNT", "AVG_BALANCE_M", "RATE",
                          "BUDGET_BALANCE_M", "BUDGET_RATE"], drivers)
