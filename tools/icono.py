"""Dibuja el logo de Everwild en píxeles: la casa, la Brasa detrás y dos hojas que las sostienen.
Uso: python3 tools/icono.py public   (necesita Pillow)"""
import sys
from PIL import Image
OUT = sys.argv[1]
C = {'k': '#2b1720', 'G': '#c9d85a', 'g': '#9fb83f', 'd': '#6f8f34', 'L': '#d9784f', 'l': '#b85c3c', 'R': '#93432f', 'r': '#6f2f27', 'Y': '#fff1c2', 'y': '#ffc34d', 'o': '#ff8a2e', 'O': '#d9502a', '.': None}
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
from PIL import ImageDraw
def dibuja(n):
    """n: lado en píxeles (16 o 32). Una casa delante de una luz redonda, brotando de dos hojas."""
    im = Image.new('RGBA', (n, n)); d = ImageDraw.Draw(im); P = lambda c, L: d.polygon(L, fill=rgb(C[c])); R = lambda c, x0, y0, x1, y1: d.rectangle((x0, y0, x1, y1), fill=rgb(C[c]))
    if n == 32:
        P('d', [(1, 18), (7, 20), (12, 26), (15, 30), (9, 30), (4, 26)]); P('d', [(30, 18), (24, 20), (19, 26), (16, 30), (22, 30), (27, 26)])
        P('G', [(2, 19), (6, 21), (10, 25), (12, 28), (7, 26), (4, 23)]); P('g', [(29, 19), (25, 21), (21, 25), (19, 28), (24, 26), (27, 23)])
        for c, r in (('o', 11), ('y', 10), ('Y', 7)): d.ellipse((15.5 - r, 14 - r, 15.5 + r, 14 + r), fill=rgb(C[c]))
        P('k', [(15, 8), (16, 8), (24, 16), (24, 18), (7, 18), (7, 16)]); P('L', [(15, 10), (16, 10), (22, 16), (9, 16)]); P('R', [(16, 10), (22, 16), (16, 16)]); R('k', 20, 8, 22, 13); R('L', 21, 9, 21, 13)
        R('k', 9, 17, 22, 28); R('l', 10, 18, 15, 27); R('r', 16, 18, 21, 27)
        R('Y', 11, 20, 13, 22); R('y', 11, 22, 13, 22); R('y', 17, 20, 19, 27); R('Y', 17, 20, 18, 26)
        P('G', [(2, 19), (6, 21), (10, 25), (12, 28), (7, 26), (4, 23)]); P('g', [(29, 19), (25, 21), (21, 25), (19, 28), (24, 26), (27, 23)]); R('d', 11, 28, 20, 30)
    else:
        P('g', [(0, 9), (3, 10), (6, 14), (3, 14), (1, 12)]); P('d', [(15, 9), (12, 10), (9, 14), (12, 14), (14, 12)])
        for c, r in (('o', 5.5), ('y', 4.5)): d.ellipse((7.5 - r, 6.5 - r, 7.5 + r, 6.5 + r), fill=rgb(C[c]))
        P('k', [(7, 3), (8, 3), (12, 7), (12, 8), (3, 8), (3, 7)]); P('L', [(7, 4), (8, 4), (10, 7), (5, 7)]); R('k', 4, 8, 11, 13); R('l', 5, 8, 10, 13); R('Y', 7, 10, 8, 13)
        P('g', [(0, 9), (3, 11), (4, 14), (2, 13)]); P('d', [(15, 9), (12, 11), (11, 14), (13, 13)])
    p = im.load(); q = im.copy(); Q = q.load()
    for x in range(n):   # contorno oscuro: se lee en pestañas claras y oscuras
        for y in range(n):
            if p[x, y][3] == 0 and any(0 <= x + a < n and 0 <= y + b < n and p[x + a, y + b][3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): Q[x, y] = rgb(C['k'])
    return q
def fondo(im, lado, k):
    """Para el móvil y el escritorio: el dibujo sobre el color del menú, sin transparencias."""
    b = Image.new('RGBA', (lado, lado), rgb('#4a2731')); w = im.width * k; b.alpha_composite(im.resize((w, w), 0), ((lado - w) // 2, (lado - w) // 2)); return b.convert('RGB')
if __name__ == '__main__':
    a, b = dibuja(16), dibuja(32)
    b.resize((64, 64), 0).save(f'{OUT}/favicon.png'); b.save(f'{OUT}/favicon.ico', format='ICO', append_images=[a, b.resize((64, 64), 0)], sizes=[(16, 16), (32, 32), (64, 64)])
    fondo(b, 180, 5).save(f'{OUT}/icono-180.png'); fondo(b, 192, 5).save(f'{OUT}/icono-192.png'); fondo(b, 512, 13).save(f'{OUT}/icono-512.png'); b.resize((1024, 1024), 0).save(f'{OUT}/logo.png')
