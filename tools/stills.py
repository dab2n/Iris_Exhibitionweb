# rec/05-04.png·05-05.png(3360x2100 정지 화면) → slides/KEY-hi.png(1920x1200, 둥근 모서리 r8@1x) + slides/KEY.png 의 (480,400) 960x600 자리
import sys
from PIL import Image, ImageDraw
def mask(w, h, r, k=4):
    m = Image.new('L', (w * k, h * k), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w * k - 1, h * k - 1), r * k, fill=255)
    return m.resize((w, h), Image.LANCZOS)
for key in sys.argv[1:] or ['05-04', '05-05']:
    src = Image.open(f'rec/{key}.png').convert('RGB')
    hi = src.resize((1920, 1200), Image.LANCZOS); hi.putalpha(mask(1920, 1200, 16)); hi.save(f'slides/{key}-hi.png')
    lo = src.resize((960, 600), Image.LANCZOS); s = Image.open(f'slides/{key}.png').convert('RGB')
    s.paste(lo, (480, 400), mask(960, 600, 8)); s.save(f'slides/{key}.png')
