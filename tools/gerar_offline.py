#!/usr/bin/env python3
"""Gera offline/index.html a partir de gas/Index.html.

A interface é a mesma. Muda só o que está à volta:
- as bibliotecas vêm da pasta vendor/ (funcionam sem rede);
- antes do código da app entra o offline/local.js, que guarda os dados no telemóvel
  e faz de google.script.run;
- manifesto, ícones e o estilo do indicador de sincronização.

Correr sempre que se mudar gas/Index.html:  python3 tools/gerar_offline.py [versão]
"""
import datetime
import pathlib
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
src = (RAIZ / 'gas' / 'Index.html').read_text(encoding='utf-8')
versao = sys.argv[1] if len(sys.argv) > 1 else 'offline ' + datetime.date.today().isoformat()


def troca(t, a, b):
    if a not in t:
        sys.exit(f'Não encontrei no Index.html: {a[:80]}')
    return t.replace(a, b, 1)


t = src
t = troca(t, '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>',
          '<script src="../vendor/qrcode.js"></script>')
t = troca(t, '<script src="https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js"></script>',
          '<script src="../vendor/jsQR.js"></script>')
t = troca(t, '"https:\\/\\/cdnjs.cloudflare.com\\/ajax\\/libs\\/three.js\\/r128\\/three.min.js"', '"..\\/vendor\\/three.min.js"')
t = troca(t, '"https:\\/\\/cdn.jsdelivr.net\\/npm\\/three@0.128.0\\/examples\\/js\\/controls\\/OrbitControls.js"', '"..\\/vendor\\/OrbitControls.js"')
t = troca(t, '"https:\\/\\/cdnjs.cloudflare.com\\/ajax\\/libs\\/jspdf\\/2.5.1\\/jspdf.umd.min.js"', '"..\\/vendor\\/jspdf.umd.min.js"')
t = troca(t, '<head><base target="_top"><meta charset="utf-8">',
          '<head><meta charset="utf-8">\n'
          '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
          '<meta name="theme-color" content="#1f5a85">\n'
          '<link rel="manifest" href="manifest.json">\n'
          '<link rel="icon" href="../icons/icon-192.png">\n'
          '<link rel="apple-touch-icon" href="../icons/icon-180.png">\n'
          '<script src="../config.js"></script>\n'
          '<script src="local.js"></script>')
t = troca(t, '.ver{', '''.sync{min-height:30px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--line);background:var(--surface2);color:var(--muted);margin-left:auto;white-space:nowrap}
.sync[data-s="ok"]::before,.sync[data-s="q"]::before,.sync[data-s="off"]::before,.sync[data-s="err"]::before,.sync[data-s="a"]::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;vertical-align:1px;background:#3c8d4f}
.sync[data-s="q"]::before,.sync[data-s="a"]::before{background:#e0a020}
.sync[data-s="off"]::before{background:#8a98a4}
.sync[data-s="err"]{color:var(--bad)}.sync[data-s="err"]::before{background:var(--bad)}
.sync~.hbtn{margin-left:8px}
@media (max-width:400px){.hbtn span{display:none}}
.ver{''')
t = t.replace('__VERSAO__', versao)
(RAIZ / 'offline' / 'index.html').write_text(t, encoding='utf-8')
print('offline/index.html gerado,', versao)
