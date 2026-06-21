import sys
sys.stdout.reconfigure(encoding='utf-8')
from app.agent.router import route

tests = [
    'كم منتج عندي',
    'كم منتج عندي بالماركت',
    'تقرير مبيعات اليوم',
    'ماذا أطلب',
    'هامش الربح',
    'ما الأكثر مبيعاً',
]
for q in tests:
    r = route(q)
    status = 'MATCHED' if r else 'NO MATCH'
    print(f"{status:10} | {q!r} -> {r}")
