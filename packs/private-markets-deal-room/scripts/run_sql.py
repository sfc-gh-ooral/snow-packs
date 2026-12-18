# Runs a SQL file statement by statement with the demo_keypair connection and prints timings.
#   PYTHONDONTWRITEBYTECODE=1 python3 scripts/run_sql.py sql/setup.sql
import sys, time, snowflake.connector as sc
from snowflake.connector.util_text import split_statements
from io import StringIO
c = sc.connect(connection_name='demo_keypair')
cur = c.cursor()
t0 = time.time()
for stmt, _ in split_statements(StringIO(open(sys.argv[1]).read()), remove_comments=True):
    if not stmt.strip(): continue
    t = time.time()
    try:
        cur.execute(stmt)
        rows = cur.fetchall() if cur.description else []
    except Exception as e:
        print(f'FAILED after {time.time()-t:.1f}s: {stmt[:160]}\n  {e}'); sys.exit(1)
    head = ' '.join(stmt.split())[:90]
    print(f'{time.time()-t:7.1f}s  {head}')
    if stmt.lstrip().upper().startswith('SELECT') and rows:
        for r in rows[:20]: print('          ', r)
print(f'TOTAL {time.time()-t0:.1f}s')
