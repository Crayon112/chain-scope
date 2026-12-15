"""Regenerate GB/T 4754 titles from the NBS workbook with openpyxl.
https://www.stats.gov.cn/sj/tjbz/gmjjhyfl/202302/P020230213403084213497.xlsx
"""
from pathlib import Path
import json
import re
import sys
import openpyxl

ws = openpyxl.load_workbook(sys.argv[1], read_only=True).worksheets[0]
rows = []
for a, b, _, title in ws.iter_rows(max_col=4, values_only=True):
    for key, pattern in [(a, r'[A-T]|[0-9]{2,3}'), (b, r'[0-9]{4}')]:
        code = str(key or '').strip()
        if re.fullmatch(pattern, code):
            rows.append([code, re.sub(r'\s+', '', title).rstrip('*＊')])
assert len(set(k for k, _ in rows)) == len(rows)
assert [sum(len(r[0]) == n for r in rows) for n in range(1, 5)] == [20, 97, 473, 1382]
group = division = None
for code, title in rows:
    if len(code) == 2: division = code
    if len(code) == 3: group = code
    if len(code) >= 3: assert code.startswith(division)
    if len(code) == 4: assert code.startswith(group)
Path('data/industries.json').write_text(json.dumps(rows, ensure_ascii=False), encoding='utf-8')
