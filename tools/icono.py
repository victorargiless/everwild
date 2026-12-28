"""Dibuja el logo de Everwild: la Brasa en forma de llama y, dentro, una casa en silueta que no toca los bordes. Dos colores.
Uso: python3 tools/icono.py public [logo.png]   (necesita Pillow)"""
import sys
from PIL import Image
LUZ, CASA = (255, 178, 62, 255), (43, 23, 32, 255)
# Cada fila: primera y última columna. Hay una versión para tamaño normal y otra redibujada para la pestaña.
GRANDE = (24, {1: (13, 13), 2: (12, 13), 3: (12, 14), 4: (11, 14), 5: (10, 15), 6: (10, 16), 7: (9, 17), 8: (8, 17), 9: (8, 18), 10: (4, 18), 11: (4, 19), 12: (4, 19), 13: (4, 19), 14: (3, 20), 15: (3, 20), 16: (3, 20), 17: (3, 20), 18: (4, 19), 19: (4, 19), 20: (5, 18), 21: (6, 17), 22: (8, 15)},
          {9: (11, 12), 10: (10, 13), 11: (9, 14), 12: (8, 15), 13: (7, 16), 14: (6, 17), 15: (8, 15), 16: (8, 15), 17: (8, 15), 18: (8, 15), 19: (8, 15)}, (11, 12, 16, 19), [(5, 6), (5, 7), (5, 8), (6, 8), (4, 9), (5, 9), (6, 9)])
CHICA = (16, {0: (8, 8), 1: (7, 8), 2: (7, 9), 3: (6, 10), 4: (6, 11), 5: (5, 11), 6: (3, 12), 7: (3, 12), 8: (2, 13), 9: (2, 13), 10: (2, 13), 11: (2, 13), 12: (2, 13), 13: (3, 12), 14: (4, 11)},
         {6: (7, 8), 7: (6, 9), 8: (5, 10), 9: (4, 11), 10: (5, 10), 11: (5, 10), 12: (5, 10)}, (7, 8, 11, 12), [(3, 4), (3, 5)])
def logo(forma=GRANDE):
    n, llama, casa, (a, b, c, d), lengua = forma; im = Image.new('RGBA', (n, n))
    for filas, color in ((llama, LUZ), (casa, CASA)):
        for y, (i, j) in filas.items():
            for x in range(i, j + 1): im.putpixel((x, y), color)
    for y in range(c, d + 1):
        for x in range(a, b + 1): im.putpixel((x, y), LUZ)
    for q in lengua: im.putpixel(q, LUZ)
    return im
def fondo(lado, k):
    b = Image.new('RGBA', (lado, lado), CASA); w = 24 * k; b.alpha_composite(logo().resize((w, w), 0), ((lado - w) // 2,) * 2); return b.convert('RGB')
if __name__ == '__main__':
    o, L, S = sys.argv[1], logo(), logo(CHICA)
    L.resize((96, 96), 0).save(f'{o}/favicon.png'); L.resize((48, 48), 0).save(f'{o}/favicon.ico', format='ICO', append_images=[S, S.resize((32, 32), 0)], sizes=[(16, 16), (32, 32), (48, 48)])
    fondo(180, 6).save(f'{o}/icono-180.png'); fondo(192, 6).save(f'{o}/icono-192.png'); fondo(512, 16).save(f'{o}/icono-512.png')
    if len(sys.argv) > 2: L.resize((1200, 1200), 0).save(sys.argv[2])
