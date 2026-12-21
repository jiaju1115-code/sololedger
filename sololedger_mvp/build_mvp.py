"""Bundle the authored HTML shell and local assets into one offline HTML file."""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'

def build():
    rows = json.loads((SRC / 'sample_data.json').read_text(encoding='utf-8-sig'))
    seed = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    style = (SRC / 'style.css').read_text(encoding='utf-8-sig')
    engine = (SRC / 'engine.js').read_text(encoding='utf-8-sig')
    app = (SRC / 'app.js').read_text(encoding='utf-8-sig')
    html = f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="壹人账 SoloLedger：离线经营流水核对与项目分析。">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>壹人账 SoloLedger · 离线账本</title>
<style>{style}</style>
</head>
<body>
<noscript><div class="no-js">请开启 JavaScript 以在本设备运行账本。</div></noscript>
<header class="topbar" id="topbar"></header>
<div class="app-layout"><aside class="sidebar" id="sidebar"></aside><main class="content" id="content"></main></div>
<div id="modal-root"></div>
<div id="toasts" class="toast-region" aria-live="polite"></div>
<script>window.SOLOLEDGER_SAMPLE={seed};</script>
<script>{engine}</script>
<script>{app}</script>
</body>
</html>'''
    target = ROOT / 'SoloLedger_MVP.html'
    target.write_text(html, encoding='utf-8')
    print(f'Built {target.name}: {target.stat().st_size:,} bytes')

if __name__ == '__main__':
    build()
