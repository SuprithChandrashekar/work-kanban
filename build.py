#!/usr/bin/env python3
"""Builds index.html from the parts in src/. Needs Python 3.9 or later and nothing else.

    python3 build.py           writes index.html
    python3 build.py --check   builds in memory and fails if index.html differs

The board ships as one file, so this script only joins parts. It does not minify or rewrite anything:
what you read in src/ is what runs. The order of the script parts matters, because each part uses names
the parts before it define.
"""
import hashlib, os, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'src')
PARTS = ['02-core.js', '02b-mesh.js', '02c-sync.js', '02d-intake.js', '02e-code.js',
         '02f-assist.js', '02g-contract.js', '02h-skins.js', '02i-vault.js', '02j-spc.js', '02k-tidy.js', '02l-hours.js', '02m-crew.js', '02n-steps.js', '03-ui.js']

def read(*p):
    with open(os.path.join(*p), encoding='utf-8', newline='') as f: return f.read()

def build():
    # The looks builder scopes the Glass and Arcade sheets, stores the fonts as data and gates the Classic sheet.
    subprocess.run([sys.executable, os.path.join(SRC, 'looks', 'mklooks.py')], check=True, stdout=subprocess.DEVNULL)
    head = read(SRC, '.build', '01-head.gated.html')
    looks = read(SRC, '.build', '01c-looks.css')
    mark = '<!--LOOKS-->\n'
    assert head.count(mark) == 1, 'src/01-head.html needs exactly one <!--LOOKS--> line'
    head = head.replace(mark, '<style id="looks">\n' + looks + '</style>\n')
    script = ''.join(read(SRC, p) for p in PARTS)
    return head + '<script>\n' + script + '</script>\n<script src="connector.local.js"></script>\n</body>\n</html>\n'

if __name__ == '__main__':
    out = build().encode('utf-8')
    target = os.path.join(ROOT, 'index.html')
    digest = hashlib.sha256(out).hexdigest()
    if '--check' in sys.argv:
        with open(target, 'rb') as f: same = f.read() == out
        print('index.html matches src/' if same else 'index.html does not match src/. Run: python3 build.py')
        sys.exit(0 if same else 1)
    with open(target, 'wb') as f: f.write(out)
    print('index.html: %d bytes, sha256 %s' % (len(out), digest))
