#!/usr/bin/env python3
"""patch PAYPHONE - "Record a customer payment" on a phone: the Apply box (the amount that goes on each invoice) hung off the right edge.
On a narrow screen each invoice is now two lines: its name, then due day, balance and the Apply box. Run: python3 tools/patch_PAYPHONE.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
if 'patch PAYPHONE' in s: print('already patched'); sys.exit(0)
a = """      +'<table style="width:100%;border-collapse:collapse;font-size:12.5px">'
        +'<thead><tr style="background:#f3f4f6;text-align:left">'
          +'<th style="padding:7px 6px;width:28px"></th><th style="padding:7px 6px">Invoice</th>'
"""
assert s.count(a) == 1, s.count(a)
css = ("@media(max-width:640px){#_gcPayOv table,#_gcPayOv #_pay_rows{display:block!important;width:100%!important;min-width:0!important}#_gcPayOv thead{display:none!important}"
       "#_gcPayOv #_pay_rows tr{display:grid;grid-template-columns:32px 1fr 1fr 118px;align-items:center;padding:4px 0}#_gcPayOv #_pay_rows td{white-space:normal;min-width:0}"
       "#_gcPayOv #_pay_rows td:nth-child(2){grid-column:2/5}#_gcPayOv #_pay_rows td:nth-child(3){grid-column:1/3}}")
s = s.replace(a, "      +'<style>" + css + "</style>'   /* patch PAYPHONE: on a phone the Apply box is on the screen */\n" + a)
open(p, 'w', encoding='utf-8').write(s); print('patched PAYPHONE')
