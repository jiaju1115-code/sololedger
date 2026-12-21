"""Validate the offline bundle, exact money arithmetic and browser workflows."""
from collections import Counter
from decimal import Decimal
from pathlib import Path
import argparse
import base64
import csv
import json
import os
import re
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parent
HTML = ROOT / 'SoloLedger_MVP.html'
SHOTS = ROOT / 'screenshots'
CSV_DIR = ROOT / 'sample_csvs'

def validate_dataset_and_engine():
    csv_rows = []
    counts = {}
    for source, count, suffix in [('微信',74,'账单'),('支付宝',57,'账单'),('银行',19,'流水')]:
        with (CSV_DIR / f'{source}{suffix}_202611.csv').open(encoding='utf-8-sig', newline='') as f:
            rows = list(csv.DictReader(f))
        assert len(rows) == count and all(r['source'] == source for r in rows)
        for row in rows:
            assert row['currency'] == 'CNY' and row['date'][:7] == '2026-11'
            assert abs(int(row['amount_cents'])) == Decimal(row['amount'])*100
        counts[source] = count
        csv_rows += rows
    assert len({r['raw_id'] for r in csv_rows}) == 150
    positives = sum(int(r['amount_cents']) for r in csv_rows if int(r['amount_cents']) > 0)
    negatives = -sum(int(r['amount_cents']) for r in csv_rows if int(r['amount_cents']) < 0)
    assert (positives, negatives, positives-negatives) == (2160000, 924400, 1235600)
    source = HTML.read_text(encoding='utf-8')
    assert not re.search(r'\b(?:src|href)\s*=\s*["\'](?:https?:)?//',source,re.I)
    assert "connect-src 'none'" in source and len(re.findall(r'<script>', source)) == 3
    node_result = subprocess.run(['node',str(ROOT / 'verify_engine.cjs')], cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
    if node_result.returncode:
        raise AssertionError(node_result.stderr or node_result.stdout)
    print('CSV: 74 / 57 / 19, totals checked. Engine arithmetic and validation passed.')

def launch(p, browser):
    if browser == 'edge':
        exe = Path(os.environ.get('PROGRAMFILES(X86)',r'C:\Program Files (x86)')) / 'Microsoft/Edge/Application/msedge.exe'
    else:
        exe = Path(os.environ.get('PROGRAMFILES',r'C:\Program Files')) / 'Google/Chrome/Application/chrome.exe'
    return p.chromium.launch(executable_path=str(exe) if exe.exists() else None, timeout=12000)

def browser_checks(browser_name, full=True):
    from playwright.sync_api import sync_playwright, expect
    SHOTS.mkdir(exist_ok=True)
    with sync_playwright() as p, launch(p, browser_name) as browser:
        ctx = browser.new_context(viewport={'width':1440,'height':1000},offline=True,accept_downloads=True)
        page = ctx.new_page(); page.set_default_timeout(4000)
        errors, requests = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('request',lambda r: requests.append(r.url) if r.url.startswith(('http://','https://')) else None)
        page.goto(HTML.as_uri())
        by = page.get_by_test_id
        def see(key, value):
            expect(by(key)).to_contain_text(value)
        def check_layout(tab):
            assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),tab.title()
            bad=tab.evaluate(r'''() => [...document.querySelectorAll("body *")].filter(el => {
              if(!el.getClientRects().length || ![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()))return false;
              const s=getComputedStyle(el), rgb=s.color.match(/\d+/g).map(Number);
              return parseFloat(s.fontSize)<16 || (rgb[0]===rgb[1] && rgb[1]===rgb[2] && rgb[0]>0 && rgb[0]<255);
            }).map(el=>el.textContent.slice(0,50))''')
            assert not bad,bad
        def shot(filename):
            if full:
                page.locator('#toasts button').evaluate_all('(buttons) => buttons.forEach(b=>b.click())')
                check_layout(page)
                page.screenshot(path=str(SHOTS/filename),full_page=True, animations='disabled')
        def scene(name):
            by('presenter').click()
            by('scene-'+name).click()
        expect(page).to_have_title(re.compile('SoloLedger'))
        expect(page.get_by_role('heading',name='还有 2 笔待确认')).to_be_visible()
        see('side-raw','150 条'); see('side-dedup','134 条'); see('side-pending','2 项')
        assert by('queue-panel').locator('.status-circle.confirmed').count() == 2
        shot('01_账单确认.png')
        if not full:
            scene('complete'); see('cash-value','¥15,200'); see('contribution-value','¥15,500'); by('nav-quote').click(); see('quote-value','¥23,875')
            assert not errors and not requests, (errors,requests)
            print(f'{browser_name}: offline file and complete dashboard smoke passed.')
            return
        by('queue-R02').click(); by('ai-open').click()
        assert '13800000000' not in by('ai-redacted').inner_text()
        shot('02_AI授权脱敏.png')
        by('ai-reject').click()
        expect(by('manual-confirm')).to_be_visible()
        page.keyboard.press('Escape')
        by('queue-R02').click(); by('ai-open').click(); by('ai-allow').click(); see('ai-calculation','20,000 × 40% = 8,000')
        by('ai-confirm').click()
        by('start-review').click(); shot('14_逐笔确认.png'); by('confirm-R12').click(); by('confirm-R08').click()
        see('side-pending','0 项')
        by('go-dashboard').click()
        for k,v in [('cash-value','¥15,200'),('contribution-value','¥15,500'),('cost-value','¥4,500')]:
            see(k,v)
        shot('03_经营看板.png')
        by('go-quote').click()
        for k,v in [('hour-value','¥387.50/h'),('next-hour-value','¥310.00/h'),('quote-value','¥23,875')]:
            see(k,v)
        shot('11_报价测算.png')
        by('choose-20').click(); see('quote-value','¥27,750')
        by('choose-10').click(); see('quote-value','¥23,875')
        by('nav-dashboard').click()
        by('ratio-range').focus(); page.keyboard.press('End')
        for k,v in [('cash-value','¥15,200'),('contribution-value','¥15,200'),('cost-value','¥4,800'),('delta-value','¥0')]:
            see(k,v)
        shot('04_分摊百分百.png')
        by('nav-quote').click(); see('hour-value','¥380.00/h'); by('nav-dashboard').click(); by('ratio-0').click(); see('cost-value','¥4,200')
        by('ratio-50').click(); by('nav-quote').click()
        by('hours').fill(''); see('hour-value','尚未填写工时')
        by('hours').press('Tab'); by('hours').fill('40'); by('hours').press('Tab')
        by('nav-dashboard').click(); by('trace-material').click(); expect(page.get_by_role('dialog')).to_contain_text('INV-S01')
        expect(page.get_by_role('dialog')).to_contain_text('R05')
        shot('05_素材下钻.png')
        page.keyboard.press('Escape')
        by('trace-font').click(); expect(page.get_by_role('dialog')).to_contain_text('R07')
        page.keyboard.press('Escape')
        by('nav-match').click(); shot('12_去重核对.png'); by('split-s01').click()
        see('dedup-count','135'); see('side-cash','¥14,901')
        by('nav-dashboard').click(); see('contribution-value','¥15,201')
        by('nav-audit').click(); by('flow-tab').click(); see('waterfall-svg','14,901')
        by('logs-tab').click(); see('audit-log','拆开 S01')
        by('log-undo').click(); see('side-dedup','134 条')
        scene('revoke'); see('blocked-banner','¥12,000'); see('contribution-value','待补确认')
        shot('06_尾款撤回保护.png')
        scene('allocation'); see('ratio-value','100%'); see('cash-value','¥15,200')
        scene('complete')
        by('nav-handover').click(); see('proof-state','待补事项（1 项）')
        by('tax-identity').select_option('company'); see('tax-warning','暂缓生成确定税额')
        by('tax-identity').select_option('individual')
        by('package-tab').click(); by('show-personal').check()
        expect(page.get_by_role('heading',name='被隐藏的个人记录（124 条）')).to_be_visible()
        by('check-tab').click(); by('proof-text').fill('客户已验收，已留存交付确认单。'); by('proof-submit').click()
        see('tax-ready','已补齐'); see('proof-state','待补事项（0 项）')
        expect(page.get_by_text('如旧版已发给会计，请发送 v1.1 替换。')).to_be_visible()
        by('package-tab').click(); by('show-personal').uncheck()
        shot('07_会计交接.png')
        with tempfile.TemporaryDirectory() as tmp:
            def downloaded(key):
                with page.expect_download() as info:
                    by(key).click()
                dl=info.value
                file=Path(tmp)/dl.suggested_filename
                dl.save_as(file)
                return file
            with zipfile.ZipFile(downloaded('export-zip')) as z:
                assert len(z.namelist()) == 5 and z.testzip() is None
                assert all(z.read(k).startswith(b'\xef\xbb\xbf') for k in z.namelist())
                assert 'R12' not in ''.join(z.read(k).decode('utf-8-sig') for k in z.namelist())
                notes=z.read('05_待补事项.csv').decode('utf-8-sig')
                assert '已补齐' in notes and '客户已验收' in notes
            assert downloaded('export-csv').read_bytes().startswith(b'\xef\xbb\xbf')
            assert '会计交接报告 v1.1' in downloaded('export-html').read_text(encoding='utf-8')
            data=json.loads(downloaded('export-json').read_text(encoding='utf-8'))
            assert len(data['ledger']['raw'])==150 and data['version']=='v1.1'
            assert data['summary']['cash']==1520000
        page.reload(); see('proof-state','待补事项（0 项）')
        by('nav-audit').click(); by('raw-tab').click()
        see('raw-table-count','150 / 150')
        by('raw-source').select_option('支付宝'); see('raw-table-count','57 / 150')
        by('raw-source').select_option('all'); by('raw-status').select_option('personal'); see('raw-table-count','124 / 150')
        by('raw-status').select_option('all'); by('raw-search').fill('R12')
        see('raw-table-count','1 / 150'); by('record-R12').click(); by('reclassify-R12').select_option('operating'); see('side-cash','¥15,700')
        by('global-undo').click(); see('side-cash','¥15,200')
        by('raw-search').fill(''); by('raw-status').select_option('operating')
        page.locator('#raw-sort').select_option('amount')
        with page.expect_download() as info:
            by('export-filtered').click()
        rows=list(csv.reader(info.value.path().read_text(encoding='utf-8-sig').splitlines()))
        assert len(rows)==9 and rows[1][0]=='R01' and 'R12' not in [r[0] for r in rows]
        shot('13_流水查询.png'); by('flow-tab').click(); shot('08_瀑布溯源.png')
        scene('clear'); see('side-raw','0 条')
        names=[{'name':c.name,'bytes':base64.b64encode(c.read_bytes()).decode()} for c in sorted(CSV_DIR.glob('*.csv'))]
        drop=page.evaluate_handle("""files => { const dt = new DataTransfer(); for(const f of files){const a=Uint8Array.from(atob(f.bytes),c=>c.charCodeAt(0));dt.items.add(new File([a], f.name,{type:'text/csv'}));}return dt; }""",names)
        by('dropzone').dispatch_event('drop',{'dataTransfer':drop})
        expect(page.get_by_role('heading',name='字段映射与解析预览')).to_be_visible()
        shot('09_CSV拖入与预览.png')
        by('process-import').click(); see('side-raw','150 条'); see('side-dedup','134 条')
        by('run-rules').click();by('go-reconcile').click()
        by('start-review').click(); by('confirm-R12').click(); by('confirm-R08').click(); by('nav-dashboard').click()
        see('cash-value','¥15,200'); see('contribution-value','¥15,500')
        by('nav-import').click(); by('missing-bank').check(); see('bank-warning','银行流水未覆盖')
        see('side-raw','131 条'); by('missing-bank').uncheck(); see('side-raw','150 条')
        scene('clear')
        by('csv-input').set_input_files({'name':'微信_测试.csv','mimeType':'text/csv','buffer':'日期,摘要,金额,收支方向\n2026-11-12,有效支出,3,支出\n2026-11-13,金额无效,坏值,支出\n'.encode()})
        by('process-import').click(); see('side-raw','1 条'); expect(by('error-download')).to_be_visible()
        with page.expect_download() as info:
            by('error-download').click()
        assert '金额格式无效' in info.value.path().read_text(encoding='utf-8-sig')
        assert not errors and not requests, (errors, requests)
        mobile = browser.new_context(viewport={'width':390,'height':844},offline=True,is_mobile=True,device_scale_factor=1)
        m=mobile.new_page();m.goto(HTML.as_uri())
        expect(m.get_by_role('heading',name='还有 2 笔待确认')).to_be_visible()
        assert m.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        m.screenshot(path=str(SHOTS/'10_小屏适配.png'),full_page=True)
        m.set_default_timeout(4000)
        m.on('pageerror',lambda e:errors.append(str(e)))
        m.on('request',lambda r:requests.append(r.url) if r.url.startswith(('https://','http://')) else None)
        mb=m.get_by_test_id
        mb('pending-tab').click()
        assert m.locator('.task').count()==2
        mb('start-review').click();mb('confirm-R12').click()
        m.locator('#review-ratio').fill('75');mb('confirm-R08').click()
        mb('go-dashboard').click();expect(mb('contribution-value')).to_contain_text('¥15,350')
        mb('global-undo').click();expect(mb('start-review')).to_be_visible()
        for w,h in [(390,844),(768,920),(1024,768),(1280,740),(1440,1000)]:
            m.set_viewport_size({'width':w,'height':h})
            for name in ['reconcile','match','audit','dashboard','quote','handover','import']:
                if w<=960:m.locator('.mobile').click()
                mb('nav-'+name).click()
                check_layout(m)
                if w==390 and name in ['audit','quote']:
                    m.locator('#toasts button').evaluate_all('(buttons)=>buttons.forEach(b=>b.click())')
                    m.screenshot(path=str(SHOTS/('15_小屏流水.png' if name=='audit' else '16_小屏报价.png')),full_page=True)
            if w==390:
                m.locator('.mobile').click(); mb('nav-audit').click()
                m.locator('[data-action=record]').first.click()
                expect(m.get_by_role('dialog')).to_be_visible()
                m.keyboard.press('Escape')
        assert not errors and not requests,(errors,requests)
        print('Chrome: 7 views, 5 widths, inline confirmations, scenarios, 5 exports, no JS errors or network requests.')

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--engine-only',action='store_true')
    parser.add_argument('--edge',action='store_true',help='Also run an offline smoke test in installed Microsoft Edge')
    args=parser.parse_args()
    validate_dataset_and_engine()
    if not args.engine_only:
        browser_checks('chrome')
        if args.edge:
            browser_checks('edge',False)

if __name__ == '__main__':
    main()
