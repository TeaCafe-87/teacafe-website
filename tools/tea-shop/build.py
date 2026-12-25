"""Builds the tea shop pictures (dist/assets/scenes/market-01) from the drawings in the project's
scene-assets folder: python3 tools/tea-shop/build.py <facade.png> <interior.png> <tea-doors.webp>"""
import shutil, sys
from pathlib import Path
from PIL import Image

facade, interior, doors = sys.argv[1:4]
out = Path(__file__).resolve().parents[2] / 'dist/assets/scenes/market-01'
f = Image.open(facade).convert('RGBA')
f.save(out / 'facade.webp', quality=86, method=6)
# Phones see about 460px of the front, less than the 706px sign: a smaller sign on the same beam.
sign, small = (411, 183, 1121, 308), .58
plate = f.crop(sign)
p = f.copy()
p.paste(f.crop((358, sign[1], 408, sign[3])).resize((900, sign[3] - sign[1])), (318, sign[1]))
plate = plate.resize((round(plate.width * small), round(plate.height * small)), Image.LANCZOS)
p.paste(plate, (768 - plate.width // 2, 246 - plate.height // 2), plate)
p.crop((318, 0, 1218, 1024)).save(out / 'facade-portrait.webp', quality=86, method=6)
Image.open(interior).convert('RGB').save(out / 'interior.webp', quality=88, method=6)
shutil.copy(doors, out / 'doors.webp')
