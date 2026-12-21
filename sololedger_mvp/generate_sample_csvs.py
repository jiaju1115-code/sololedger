"""Build the complete SoloLedger classroom dataset. Amounts are integer cents."""
from pathlib import Path
from collections import Counter
import csv
import json
from datetime import datetime, timedelta

ROOT = Path(__file__).resolve().parent
SOURCES = {'微信': '微信账单_202611.csv', '支付宝': '支付宝账单_202611.csv', '银行': '银行流水_202611.csv'}
FIELDS = ['raw_id', 'source', 'date', 'summary', 'direction', 'amount', 'amount_cents', 'currency', 'payment_method', 'card_tail', 'transaction_no', 'order_ref']

def record(raw_id, source, date, summary, amount, method, tail='', ref=''):
    return dict(raw_id=raw_id, source=source, date=date, summary=summary,
                direction='收入' if amount > 0 else '支出', amount=f'{abs(amount):.2f}',
                amount_cents=amount * 100, currency='CNY', payment_method=method,
                card_tail=tail, transaction_no=f'{source[:1]}-202611-{raw_id}', order_ref=ref)

def generate():
    rows = [
        record('R01','银行','2026-11-01 10:10:00','设计首款（XX品牌有限公司）',12000,'银行转账','8842','BRAND-01'),
        record('R02','微信','2026-11-27 14:28:00','无备注入账（对方：*林）',8000,'微信转账','',''),
        record('R03','微信','2026-11-08 09:24:00','转账给画师（对方：*明）',-3000,'微信转账','','BRAND-01'),
        record('R04','微信','2026-11-10 14:32:12','设计素材授权（银行卡尾号 8842 付款）',-299,'银行卡支付','8842','S01'),
        record('R05','银行','2026-11-10 14:32:34','微信支付扣款（卡尾号 8842）',-299,'微信支付扣款','8842','S01'),
        record('R06','支付宝','2026-11-09 15:20:00','字体授权购买（订单 F01）',-401,'支付宝余额','','F01'),
        record('R07','支付宝','2026-11-15 11:01:00','字体授权部分退款（关联订单 F01）',100,'支付宝余额','','F01'),
        record('R08','银行','2026-11-12 08:00:00','设计软件工具月费（自动扣款）',-600,'自动扣款','8842','TOOL-11'),
        record('R09','微信','2026-11-18 12:00:00','零钱提现至银行卡（尾号 8842）',-1000,'零钱提现','8842','T01'),
        record('R10','银行','2026-11-18 12:00:22','微信提现到账（卡尾号 8842）',1000,'微信提现到账','8842','T01'),
        record('R11','支付宝','2026-11-22 16:15:00','项目专用商用授权（订单 P11）',-600,'支付宝余额','','P11'),
        record('R12','微信','2026-11-25 19:06:00','微信转账（对方：陈某）',500,'微信转账','',''),
    ]
    paired_merchants = ['便利店','咖啡','打车','餐饮','超市','面包店','地铁','便利店','咖啡','外卖','水果店','奶茶','超市','打车','早餐']
    for i, amount in enumerate(range(23, 38), 1):
        at = datetime(2026, 11, i+1, 18, i, 10)
        ref = f'L{i:02d}'
        rows.append(record(f'{ref}-W','微信',at.isoformat(' '),f'{paired_merchants[i-1]}（日常消费·绑卡）',-amount,'银行卡支付','8842',ref))
        rows.append(record(f'{ref}-B','银行',(at+timedelta(seconds=17)).isoformat(' '),'微信支付扣款（日常消费·卡尾号 8842）',-amount,'微信支付扣款','8842',ref))
    merchants = ['外卖','地铁','超市','饮品','早餐','便利店','水果','咖啡','公交','餐饮']
    for i in range(108):
        amount = [10,15,20,25,30][i % 5]
        source = '微信' if i % 2 == 0 else '支付宝'
        at = datetime(2026,11,1+i%30,9+i%12,(i*7)%60,0)
        rows.append(record(f'G{i+1:03d}',source,at.isoformat(' '),f'{merchants[i%len(merchants)]}（日常消费）',-amount,'余额支付','',''))
    assert len(rows) == 150 and len({r['raw_id'] for r in rows}) == 150
    assert Counter(r['source'] for r in rows) == {'微信':74,'支付宝':57,'银行':19}
    assert sum(r['amount_cents'] for r in rows) == 1235600
    assert sum(r['amount_cents'] for r in rows if r['amount_cents'] > 0) == 2160000
    return rows

def main():
    rows = generate()
    out = ROOT / 'sample_csvs'
    out.mkdir(exist_ok=True)
    for source, filename in SOURCES.items():
        with (out / filename).open('w', encoding='utf-8-sig', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=FIELDS)
            writer.writeheader()
            writer.writerows(r for r in rows if r['source'] == source)
    (ROOT/'src'/'sample_data.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf-8')
    print('已生成 150 条流水：微信 74 / 支付宝 57 / 银行 19。')

if __name__ == '__main__':
    main()
