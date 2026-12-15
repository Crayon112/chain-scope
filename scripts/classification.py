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
examples = {}
current = None
included = False
for a, b, marker, title, detail in ws.iter_rows(max_col=5, values_only=True):
    if a or b:
        current, included = str(b or '').strip(), False
    if marker:
        included = str(marker).strip() == '◇'
    # Keep short product/activity labels from the NBS inclusion list only.
    if (included and title == '—' and detail and re.fullmatch(r'\d{4}', current)
            and not current.startswith(('093', '252', '26', '27', '374', '394', '402', '412', '843'))):
        label = re.split(r'[：；，、。]', re.sub(r'\s+', '', str(detail)))[0]
        if (2 <= len(label) <= 15 and re.fullmatch(r'[\w（）\-]+', label)
                and label.count('（') == label.count('）')
                and not re.search(r'其他|其它|包括|以及|^指|下列|未列|不含|武器|弹药|军用|核燃料|枪械|炸药|病毒|病原', label)):
            items = examples.setdefault(current, [])
            if label not in items and len(items) < 3:
                items.append(label)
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
assert set(examples).issubset(dict(rows))
Path('data/examples.json').write_text(json.dumps(examples, ensure_ascii=False), encoding='utf-8')
