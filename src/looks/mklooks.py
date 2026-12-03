#!/usr/bin/env python3
"""Builds 01c-looks.css.

Glass and Arcade are the two stylesheets of the board this one grew from, taken rule for rule and scoped to a look.
Nothing in them is rewritten by hand, so every shape, size and animation of the original carries over. What the
work board has and the original lacks is styled in the *-adapt.css files. Pane and the picker are written here.

  ref-pro.css     -> Glass   (keyframes renamed lg-*)
  ref-arcade.css  -> Arcade  (keyframes renamed la-*)

Each rule becomes  :where(:root[data-look="x"]) selector{...}  so it keeps the weight it had in the original
sheet and wins over the Classic rule of the same weight by coming later. Token blocks keep normal weight.
"""
import base64, re, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.dirname(HERE)
FONTS = os.path.join(SRC, 'fonts') + os.sep
OUT = os.path.join(SRC, '.build')
os.makedirs(OUT, exist_ok=True)

def read(n): return open(os.path.join(HERE, n), encoding='utf-8').read()

def blocks(css):
    """Top-level statements of a stylesheet as (prelude, body). Comments outside rules are dropped."""
    out, i, n = [], 0, len(css)
    while i < n:
        if css.startswith('/*', i):
            j = css.find('*/', i); i = n if j < 0 else j + 2; continue
        if css[i].isspace(): i += 1; continue
        j = css.find('{', i)
        if j < 0: break
        depth, k = 1, j + 1
        while k < n and depth:
            if css.startswith('/*', k):
                e = css.find('*/', k); k = n if e < 0 else e + 2; continue
            if css[k] == '{': depth += 1
            elif css[k] == '}': depth -= 1
            k += 1
        out.append((css[i:j].strip(), css[j + 1:k - 1]))
        i = k
    return out

def split_sel(sel):
    parts, depth, cur = [], 0, ''
    for ch in sel:
        if ch in '([': depth += 1
        elif ch in ')]': depth -= 1
        if ch == ',' and depth == 0: parts.append(cur.strip()); cur = ''
        else: cur += ch
    if cur.strip(): parts.append(cur.strip())
    return parts

def scope(look, css, kf_prefix, mode_attr='data-mode', alias=()):
    root = ':root[data-look="%s"]' % look
    where = ':where(%s)' % root
    names = [p.split()[1] for p, _ in blocks(css) if p.startswith('@keyframes')]
    for p, b in blocks(css):
        if p.startswith('@media') or p.startswith('@supports'):
            names += [q.split()[1] for q, _ in blocks(b) if q.startswith('@keyframes')]
    names = sorted(set(names), key=len, reverse=True)
    pat = re.compile(r'(?<![\w-])(' + '|'.join(map(re.escape, names)) + r')(?![\w-])') if names else None
    def fix_anim(body):
        if not pat: return body
        return re.sub(r'(animation(?:-name)?\s*:)([^;}]*)', lambda m: m.group(1) + pat.sub(lambda x: kf_prefix + x.group(1), m.group(2)), body)
    def rule(p, b):
        if p.startswith('@keyframes'):
            return '@keyframes %s%s{%s}' % (kf_prefix, p.split()[1], b.strip())
        if p == '*': return ''
        if p == 'html,body': return '%s,%s body{%s}' % (root, where, b.strip())
        if p == ':root': return '%s{%s}' % (root, b.strip())
        if p == ':root[data-theme="dark"]': return '%s[%s="dark"]{%s}' % (root, mode_attr, b.strip())
        if p.startswith(':root:not('): return ''          # system dark without a pinned theme: data-mode covers it
        if p.startswith('@media') or p.startswith('@supports'):
            if 'prefers-color-scheme' in p: return ''       # same reason
            inner = '\n'.join(x for x in (rule(q, c) for q, c in blocks(b)) if x)
            return '%s{\n%s\n}' % (p, inner) if inner else ''
        parts = split_sel(p)
        for a, b2 in alias:                                 # the work board's name for the same part
            parts += [s.replace(a, b2) for s in list(parts) if a in s and s.replace(a, b2) not in parts]
        sels = ','.join(where + ' ' + s for s in parts)
        return '%s{%s}' % (sels, fix_anim(b.strip()))
    return '\n'.join(x for x in (rule(p, b) for p, b in blocks(css)) if x), names

def font_faces():
    faces = [('Barlow Condensed', 'italic', '700', 'barlow-condensed-latin-700-italic.woff2'),
             ('Barlow Condensed', 'italic', '800', 'barlow-condensed-latin-800-italic.woff2'),
             ('Barlow', 'normal', '500', 'barlow-latin-500-normal.woff2'),
             ('Barlow', 'normal', '600', 'barlow-latin-600-normal.woff2'),
             ('Barlow', 'normal', '700', 'barlow-latin-700-normal.woff2'),
             ('Inter', 'normal', '100 900', 'inter-latin-wght-normal.woff2')]
    out = []
    for fam, style, w, path in faces:
        b = base64.b64encode(open(FONTS + path, 'rb').read()).decode()
        out.append('@font-face{font-family:"%s";font-style:%s;font-weight:%s;font-display:swap;src:url(data:font/woff2;base64,%s) format("woff2")}' % (fam, style, w, b))
    return '\n'.join(out)

def ref_selectors(css, alias=()):
    """Every selector a sheet styles, in or out of a media block, with the work board's names for the same parts."""
    out = set()
    def take(css):
        for p, b in blocks(css):
            if p.startswith('@keyframes') or p.startswith('@font-face'): continue
            if p.startswith('@'): take(b); continue
            for s in split_sel(p):
                out.add(norm_sel(s))
                for a, b2 in alias:
                    if a in s: out.add(norm_sel(s.replace(a, b2)))
    take(css)
    return out

def norm_sel(s): return re.sub(r'\s*([>+~])\s*', r'\1', re.sub(r'\s+', ' ', s.strip())).replace("'", '"')

def gate(base, in_glass, in_arcade):
    """The Classic sheet with every rule the original also wrote switched off in that look.

    A rule of the Classic sheet whose selector the Glass or Arcade sheet also has would add its own declarations to
    theirs, and whichever the original never wrote would show through. So that rule is made to match only outside
    that look. :where() keeps its weight as it was, so Classic and Pane read exactly as before."""
    NOT = {(1, 0): ':where(:root:not([data-look="glass"])) ', (0, 1): ':where(:root:not([data-look="arcade"])) ',
           (1, 1): ':where(:root:not([data-look="glass"],[data-look="arcade"])) '}
    count = [0]
    def walk(css):
        out, i, n = [], 0, len(css)
        while i < n:
            if css.startswith('/*', i):
                j = css.find('*/', i); j = n if j < 0 else j + 2; out.append(css[i:j]); i = j; continue
            if css[i].isspace(): out.append(css[i]); i += 1; continue
            j = css.find('{', i)
            if j < 0: out.append(css[i:]); break
            depth, k = 1, j + 1
            while k < n and depth:
                if css.startswith('/*', k):
                    e = css.find('*/', k); k = n if e < 0 else e + 2; continue
                if css[k] == '{': depth += 1
                elif css[k] == '}': depth -= 1
                k += 1
            pre, body = css[i:j], css[j + 1:k - 1]; p = pre.strip(); i = k
            if p.startswith('@media') or p.startswith('@supports'):
                out.append(pre + '{' + (body if 'print' in p else walk(body)) + '}'); continue
            if p.startswith('@'): out.append(pre + '{' + body + '}'); continue
            groups = {}
            for s in split_sel(p):
                key = (0, 0) if re.match(r'(:root|html|\*)', s) else (int(norm_sel(s) in in_glass), int(norm_sel(s) in in_arcade))
                groups.setdefault(key, []).append(s)
            if list(groups) == [(0, 0)]: out.append(pre + '{' + body + '}'); continue
            for key, sels in groups.items():
                if key != (0, 0): count[0] += len(sels)
                out.append(','.join(NOT.get(key, '') + s for s in sels) + '{' + body + '}')
        return ''.join(out)
    return walk(base), count[0]

def leaks(base_css, ref_css, label):
    """Declarations the Classic sheet makes on a selector that the original sheet does not: candidates for a reset."""
    def table(css):
        t = {}
        for p, b in blocks(css):
            if p.startswith('@'): continue
            props = set(d.split(':')[0].strip() for d in b.split(';') if ':' in d)
            for s in split_sel(p): t.setdefault(s, set()).update(props)
        return t
    A, B = table(base_css), table(ref_css)
    rows = []
    for s in sorted(A):
        if s in B:
            only = sorted(x for x in A[s] - B[s] if not x.startswith('--'))
            if only: rows.append('%s: %s' % (s, ', '.join(only)))
    open(os.path.join(OUT, 'leaks-%s.txt' % label), 'w').write('\n'.join(rows) + '\n')
    return len(rows)

if __name__ == '__main__':
    head = open(os.path.join(SRC, '01-head.html'), encoding='utf-8').read()
    base = head[head.index('<style>') + 7:head.index('</style>')]
    pro, arc = read('ref-pro.css'), read('ref-arcade.css')
    glass, kg = scope('glass', pro, 'lg-', alias=[('.ava.cl', '.ava.ai')])
    arcade, ka = scope('arcade', arc, 'la-', alias=[('.ava.cl', '.ava.ai'), ('.btn.gold', '.btn.primary'), ('.icon-btn', '.ib')])
    al_g, al_a = [('.ava.cl', '.ava.ai')], [('.ava.cl', '.ava.ai'), ('.btn.gold', '.btn.primary'), ('.icon-btn', '.ib')]
    gated, ng = gate(base, ref_selectors(pro, al_g), ref_selectors(arc, al_a))
    a, b = head.index('<style>') + 7, head.index('</style>')
    open(os.path.join(OUT, '01-head.gated.html'), 'w', encoding='utf-8').write(head[:a] + gated + head[b:])
    parts = ['/* ============ LOOKS ============\n   Built by looks/mklooks.py. The sheet above is the Classic look. Glass and Arcade are the two sheets of the board\n   this one grew from, rule for rule, each scoped to its look. Pane is written for this board. data-mode is the\n   resolved theme. The three font families are inside this file as data, so nothing is fetched. */',
             '/* Fonts stored in this file as data, so two looks read the same on every computer and nothing is downloaded:\n   Inter, Copyright 2016 The Inter Project Authors. Barlow and Barlow Condensed, Copyright 2017 The Barlow Project Authors.\n   SIL Open Font License 1.1, full text in licenses/OFL-fonts.txt and at https://openfontlicense.org */', font_faces(),
             read('picker.css').split('*/', 1)[1].strip(),
             '/* ---------- Glass ---------- */', read('glass-tokens.css').strip(), glass, read('glass-adapt.css').strip(),
             read('pane.css').strip(),
             '/* ---------- Arcade ---------- */', read('arcade-tokens.css').strip(), arcade, read('arcade-adapt.css').strip()]
    out = '\n'.join(parts) + '\n'
    open(os.path.join(OUT, '01c-looks.css'), 'w', encoding='utf-8').write(out)
    print('looks css', len(out), 'bytes | glass keyframes', len(kg), '| arcade keyframes', len(ka), '| leaks glass', leaks(base, pro, 'glass'), 'arcade', leaks(base, arc, 'arcade'))
