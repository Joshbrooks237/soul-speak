from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parents[1] / "build"
root.mkdir(exist_ok=True)
size = 1024
image = Image.new("RGB", (size, size), "#070B16")
glow = Image.new("RGB", (size, size), "#070B16")
draw = ImageDraw.Draw(glow)
draw.ellipse((160, 620, 900, 1180), fill="#E6A15A")
glow = glow.filter(ImageFilter.GaussianBlur(70))
image = Image.blend(image, glow, 0.65)
mask = Image.new("L", (size, size), 0)
pen = ImageDraw.Draw(mask)
outer = [(512, 800), (220, 250), (804, 250)]
inner = [(512, 640), (340, 340), (684, 340)]
pen.polygon(outer, fill=255)
pen.polygon(inner, fill=0)
white = Image.new("RGB", (size, size), "white")
image.paste(white, mask=mask)
png = root / "icon.png"
image.save(png)
image.save(root / "icon.ico", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
print(png)
