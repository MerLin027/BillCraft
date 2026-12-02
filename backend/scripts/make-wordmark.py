"""
Regenerates backend/assets/brand/billcraft-wordmark.png, the BillCraft wordmark
used in Word documents (PDFs draw the same wordmark as live Pacifico text).

The site's logo is the word "BillCraft" set in Pacifico in the brand green
(#22c55e); this renders exactly that on a transparent background, cropped to
the ink, at a resolution that stays sharp when printed.

Usage (from backend/):  python scripts/make-wordmark.py      (needs Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'assets' / 'fonts' / 'Pacifico-Regular.ttf'
OUT = ROOT / 'assets' / 'brand' / 'billcraft-wordmark.png'

SIZE = 400            # font size in px; the image is downscaled in the document
GREEN = (34, 197, 94, 255)  # #22c55e
PAD = 8

font = ImageFont.truetype(str(FONT), SIZE)
left, top, right, bottom = font.getbbox('BillCraft')
img = Image.new('RGBA', (right - left + PAD * 2, bottom - top + PAD * 2), (0, 0, 0, 0))
ImageDraw.Draw(img).text((PAD - left, PAD - top), 'BillCraft', font=font, fill=GREEN)
OUT.parent.mkdir(parents=True, exist_ok=True)
img.save(OUT, optimize=True)
print(f'{OUT.name}: {img.width}x{img.height}px, ink height / font size = {(bottom - top) / SIZE:.3f}')
