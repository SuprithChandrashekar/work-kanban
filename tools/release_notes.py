#!/usr/bin/env python3
"""Prints the release notes for the version in package.json, taken from CHANGELOG.md.

    python3 tools/release_notes.py            prints the notes, with the SHA-256 of index.html
    python3 tools/release_notes.py --title    prints the release title

It exits with an error when the top entry of CHANGELOG.md is not this version, or has no date yet. The release
job in .github/workflows/ci.yml uses that as its gate: a version is released only once its entry is dated.
"""
import hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def read(name):
    with open(os.path.join(ROOT, name), encoding='utf-8') as f: return f.read()

def main():
    version = json.loads(read('package.json'))['version']
    log = read('CHANGELOG.md')
    heads = list(re.finditer(r'^## (\d+\.\d+\.\d+), (.+)$', log, re.M))
    if not heads or heads[0].group(1) != version:
        sys.exit('CHANGELOG.md: the top entry is not %s' % version)
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', heads[0].group(2).strip()):
        sys.exit('CHANGELOG.md: %s has no release date yet (%s)' % (version, heads[0].group(2).strip()))
    body = log[heads[0].end():heads[1].start() if len(heads) > 1 else len(log)].strip()
    if '--title' in sys.argv:
        first = body.split('\n\n', 1)[0].replace('\n', ' ').strip()
        print('v%s: %s' % (version, first[:1].lower() + first[1:].rstrip('.')) if len(first) <= 80 else 'v' + version)
        return
    with open(os.path.join(ROOT, 'index.html'), 'rb') as f: digest = hashlib.sha256(f.read()).hexdigest()
    link = 'https://github.com/SuprithChandrashekar/work-kanban/blob/v%s/' % version
    body = re.sub(r'\]\((UPGRADING|DEVELOPERS|README|CHANGELOG)\.md', lambda m: '](' + link + m.group(1) + '.md', body)
    print(body + '\n\n## Upgrade\n\nRead [UPGRADING.md](%sUPGRADING.md) first. Download `index.html` below and put it where the old one was.\n\nSHA-256 of `index.html`: `%s`' % (link, digest))

if __name__ == '__main__':
    main()
