"""Dibuja el logo de Everwild: una casa en silueta delante de la luz de la Brasa. Dos colores, 16 × 16 píxeles.
Uso: python3 tools/icono.py public   (necesita Pillow)"""
import sys
from PIL import Image
LUZ, CASA = (255, 178, 62, 255), (43, 23, 32, 255)
ANCHO = [6, 10, 12, 14, 14, 16, 16, 16, 16, 16, 16, 14, 14, 12, 10, 6]
TEJADO, CUERPO, PUERTA = {4: 2, 5: 4, 6: 6, 7: 8, 8: 10, 9: 12}, range(10, 16), range(11, 16)
def logo():
    im = Image.new('RGBA', (16, 16))
    for y, w in enumerate(ANCHO):
        c = TEJADO.get(y, 8 if y in CUERPO else 0)
        for x in range(8 - w // 2, 8 + w // 2):
            dentro = abs(x - 7.5) < c / 2 and not (y in PUERTA and x in (7, 8)); im.putpixel((x, y), CASA if dentro else LUZ)
    return im
def fondo(lado, k):
    b = Image.new('RGBA', (lado, lado), CASA); w = 16 * k; b.alpha_composite(logo().resize((w, w), 0), ((lado - w) // 2,) * 2); return b.convert('RGB')
if __name__ == '__main__':
    o, L = sys.argv[1], logo(); g = lambda n: L.resize((n, n), 0)
    g(64).save(f'{o}/favicon.png'); g(64).save(f'{o}/favicon.ico', format='ICO', append_images=[L, g(32)], sizes=[(16, 16), (32, 32), (64, 64)])
    fondo(180, 7).save(f'{o}/icono-180.png'); fondo(192, 8).save(f'{o}/icono-192.png'); fondo(512, 20).save(f'{o}/icono-512.png')
    if len(sys.argv) > 2: g(1024).save(sys.argv[2])
