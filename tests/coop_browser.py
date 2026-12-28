"""Dos navegadores independientes en el mismo mundo. Uso: python3 tests/coop_browser.py [url] [carpeta]"""
from play import *
with sync_playwright() as p:
    b, ca = launch(p, w=1280, h=720); cb = b.new_context(viewport={'width': 960, 'height': 540}); A, B = page(ca, 'media'), page(cb)
    S = "()=>__ew.step(.05)"
    def both(n):
        for _ in range(n): A.evaluate(S); B.evaluate(S); A.wait_for_timeout(35)
    A.get_by_text('Personaje').click(); A.get_by_label('Nombre').fill('Ana'); A.get_by_role('button', name='Trenza').click(); A.get_by_role('button', name='Capa 2').click(); A.evaluate(STEP, 60); shot(A, 'c_personaje'); A.get_by_text('Volver').click()
    A.get_by_text('Jugar con un amigo').click(); A.get_by_text('Lo creo yo').click(); A.get_by_label('Nombre del mundo').fill('Nuestro valle'); A.get_by_label('Semilla').fill('everwild'); A.get_by_label('Semilla').press('Enter'); A.wait_for_function("__state().screen==='game'")
    code = A.evaluate('__state().world.code'); print('código', code)
    B.get_by_text('Personaje').click(); B.get_by_label('Nombre').fill('Blai'); B.get_by_text('Volver').click(); B.get_by_text('Jugar con un amigo').click(); B.locator('input.code').fill(code); B.locator('input.code').press('Enter'); B.wait_for_function("__state().screen==='game'")
    both(4)
    for q in (A, B): q.keyboard.press('Escape'); q.evaluate(S); q.wait_for_timeout(200); q.keyboard.press('Escape')
    both(10); assert A.evaluate('__state().mates[0].name') == 'Blai' and B.evaluate('__state().mates[0].name') == 'Ana'
    # Blai camina; Ana lo ve moverse
    B.evaluate("()=>{__ew.input.move={x:.3,y:.95}}"); both(38); B.evaluate("()=>{__ew.input.move={x:0,y:0}}"); both(16)
    pa = B.evaluate('__ew.pos.toArray()'); pr = A.evaluate('__ew.mates()[0].pos.toArray()'); assert abs(pa[0] - pr[0]) < .3 and abs(pa[2] - pr[2]) < .3, (pa, pr)
    B.keyboard.press('t'); B.get_by_label('Mensaje').fill('¿Vamos al molino?'); B.keyboard.press('Enter'); both(12); assert 'molino' in A.evaluate('__state().chat.at(-1).text')
    both(4); shot(A, 'c_juntos')
    assert A.evaluate('__ew.world.step') == B.evaluate('__ew.world.step')
    # Chocar los cinco, y llevar al otro a caballo
    B.evaluate("()=>{const a=__ew.mates()[0].pos;__ew.input.move={x:0,y:0};window.__A=[a.x,a.z]}"); 
    for _ in range(40):
        if B.evaluate("()=>Math.hypot(__ew.pos.x-__A[0],__ew.pos.z-__A[1])") < 1.1: break
        B.evaluate(STEER, B.evaluate('__A')); both(2)
    both(6); assert B.evaluate('__state().prompt?.text') == 'Chocar los cinco con Ana', B.evaluate('__state().prompt'); B.keyboard.press('e'); both(12); shot(A, 'c_cinco'); assert A.evaluate('__state().xp') >= 15 and B.evaluate('__state().xp') >= 15
    cb.set_offline(True); cb.close(); both_a = [A.evaluate(S) or A.wait_for_timeout(40) for _ in range(20)]; assert not A.evaluate('__state().mates.length')
    assert not A.errors, A.errors; print('COOPERATIVO EN NAVEGADOR: correcto'); b.close()
