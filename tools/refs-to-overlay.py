# Turn the shared reference drawings into light line art on a transparent background, for the dark screen.
import sys
from PIL import Image, ImageFilter
U = 'C:/Users/Rugved/.claude/uploads/b783a728-582c-40cf-8d49-82e536071921/'
OUT = 'C:/Users/Rugved/Downloads/the-door-full/public/ui/guides/'
jobs = [
    ('36f85c9c-image.png', (0, 600, 864, 940), 'eyes-closed.png', 1),
    ('e1b0d01b-image.png', (170, 215, 700, 745), 'mouth-open.png', 1),   # red pencil lines
    ('de76ab2d-image.png', (215, 85, 730, 1108), 'snap-1.png', 1),
    ('de76ab2d-image.png', (505, 1212, 722, 1765), 'snap-2.png', 2),     # the small side view: scaled up
]
CREAM = (246, 241, 228)
for src, box, name, up in jobs:
    im = Image.open(U + src).convert('RGB').crop(box)
    if up > 1: im = im.resize((im.width * up, im.height * up), Image.LANCZOS)
    r, g, b = im.split()
    # darkness of the line: the green channel catches both black ink and red pencil
    paper = sorted(g.getdata())[int(len(g.getdata()) * 0.6)]  # the paper's brightness (most pixels)
    lo = paper - 10
    a = g.point(lambda v: 0 if v >= lo else min(255, int((lo - v) / max(1, lo - 40) * 255 * 1.25)))
    a = a.filter(ImageFilter.GaussianBlur(0.4))
    out = Image.new('RGBA', im.size, CREAM + (0,))
    out.putalpha(a)
    # trim to the drawing, with a margin
    bb = a.point(lambda v: 255 if v > 40 else 0).getbbox()
    if bb:
        m = 12
        out = out.crop((max(0, bb[0] - m), max(0, bb[1] - m), min(out.width, bb[2] + m), min(out.height, bb[3] + m)))
    out.save(OUT + name)
    print(name, out.size, 'paper', paper)
