#!/usr/bin/env python3
"""Cut the site's font files to the characters its pages use.

    pip install fonttools brotli
    python3 scripts/cut-fonts.py <folder holding the source fonts>

src/assets/fonts/chars.json is the record: for each font file, the characters it carries. To add a
character (the build warns when a page uses one that no file has), add it to the right file's line in
chars.json and run this again. The source fonts are not kept in the repository; they are looked for by
file name anywhere under the folder given:

    CourierPrime-Regular.ttf  CourierPrime-Bold.ttf      Courier Prime: text set on the typewriter
    TW-Kai-98_1.ttf                                      全字庫正楷體: Chinese beside the typewriter text
    GenRyuMin2TW-R.otf  GenRyuMin2TW-B.otf               源流明體: song titles, 序, the stamp
    NotoSansTC-VF.ttf                                    Noto Sans TC: small labels, the cover
    Besley-VF.ttf                                        Besley: the key and metre
"""
import io
import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

# font file of the site -> (source font, weight to pin a variable font at, carries the ideographic space)
FILES = {
    'courier-prime-400': ('CourierPrime-Regular.ttf', None, False),
    'courier-prime-700': ('CourierPrime-Bold.ttf', None, False),
    'tw-kai-400': ('TW-Kai-98_1.ttf', None, True),
    'genryumin2-tw-400': ('GenRyuMin2TW-R.otf', None, True),
    'genryumin2-tw-700-900': ('GenRyuMin2TW-B.otf', None, True),
    'noto-sans-tc-400-500': ('NotoSansTC-VF.ttf', 500, True),
    'noto-sans-tc-600-700': ('NotoSansTC-VF.ttf', 700, True),
    'noto-sans-tc-900': ('NotoSansTC-VF.ttf', 900, True),
    'besley-700': ('Besley-VF.ttf', 700, False),
}

if len(sys.argv) != 2:
    sys.exit(__doc__)
sources = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'src' / 'assets' / 'fonts'
record = json.loads((out / 'chars.json').read_text())


def find(name):
    hits = sorted(sources.rglob(name))
    if not hits:
        sys.exit(f'{name} is not under {sources}')
    return hits[0]


def cut(src, text, wght):
    font = TTFont(src, lazy=True, recalcTimestamp=False)
    opts = subset.Options()
    opts.notdef_outline = True
    opts.ignore_missing_unicodes = True
    opts.name_IDs = ['*']  # the copyright and licence names stay in the file
    opts.drop_tables += ['SVG']
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    if wght is not None and 'fvar' in font:  # pin the weight after subsetting: far fewer glyphs to instance
        buf = io.BytesIO()
        font.save(buf)
        buf.seek(0)
        font = instancer.instantiateVariableFont(TTFont(buf, recalcTimestamp=False), {'wght': wght})
    font.flavor = 'woff2'
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


total = 0
for name, (source, wght, wide) in FILES.items():
    text = ''.join(sorted(set(record.get(name, ''))))
    if not text:
        continue
    src = find(source)
    have = TTFont(src, lazy=True).getBestCmap()
    lacking = [c for c in text if ord(c) not in have]
    if lacking:
        print(f'{name}: {source} has no glyph for {"".join(lacking)}')
    data = cut(src, ' ' + text + ('　' if wide else ''), wght)
    (out / f'{name}.woff2').write_bytes(data)
    total += len(data)
    print(f'{name:24} {len(text):4} characters {len(data):7} bytes')
print(f'{"total":24} {"":15} {total:7} bytes')
