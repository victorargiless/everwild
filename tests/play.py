"""Partida completa en un navegador real, con entradas de teclado simuladas y sin teletransportes.
Uso: npm run build && npm start, y en otra terminal: python3 tests/play.py [url] [carpeta de capturas]"""
import sys, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8787/'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp'
GO = """([x,z,stop])=>{const g=__ew,q=Math.SQRT1_2;let n=0,path=g.way(x,z),stuck=0;if(!path.length)return [99,0];
 while(n++<16000){const p=g.pos;if(__state().cine)return [0,n];if(Math.hypot(x-p.x,z-p.z)<stop)break;if(path.length<3&&Math.hypot(path[path.length-1][0]-p.x,path[path.length-1][1]-p.z)<1.2&&Math.hypot(path[path.length-1][0]-x,path[path.length-1][1]-z)>2)path=g.way(x,z);if(!path.length)return [98,n];while(path.length>1&&Math.hypot(path[0][0]-p.x,path[0][1]-p.z)<.45)path.shift();
 const [tx,tz]=path[0],d=Math.hypot(tx-p.x,tz-p.z)||1,dx=(tx-p.x)/d,dz=(tz-p.z)/d,ox=p.x,oz=p.z;g.input.move={x:q*(dx-dz),y:-q*(dx+dz)};g.step(.05);
 stuck=Math.hypot(p.x-ox,p.z-oz)<.02?stuck+1:0;if(stuck>25){if(path.length===1)break;path=g.way(x,z);stuck=0}}
 g.input.move={x:0,y:0};for(let i=0;i<10;i++)g.step(.05);return [Math.hypot(x-g.pos.x,z-g.pos.z),n]}"""
STEER = "([x,z])=>{const g=__ew,q=Math.SQRT1_2;for(let i=0;i<14;i++){const w=g.way(x,z)[1]??[x,z],p=g.pos,d=Math.hypot(w[0]-p.x,w[1]-p.z)||1,dx=(w[0]-p.x)/d,dz=(w[1]-p.z)/d;g.input.move={x:.7*q*(dx-dz),y:-.7*q*(dx+dz)};g.step(.05)}g.input.move={x:0,y:0}}"
STEP = "(n)=>{for(let i=0;i<n;i++)__ew.step(.05)}"
def state(pg): return pg.evaluate("""()=>({inv:__state().inv,prompt:__state().prompt?.text,panel:__state().panel,world:{...__ew.world,taken:0},pos:__ew.pos.toArray()})""")
def shot(pg, name): pg.evaluate("()=>{__ew.step(.03);__ew.draw()}"); pg.wait_for_timeout(300); pg.evaluate("()=>{__ew.step(.03);__ew.draw()}"); pg.screenshot(path=f'{OUT}/{name}.png')
def go(pg, x, z, stop=1.2):
    r = pg.evaluate(GO, [x, z, stop]); assert r[0] < stop + 1, ('no llega', x, z, r, state(pg)['pos'])
def launch(p, q='baja', w=960, h=540, **k):
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    return b, b.new_context(viewport={'width': w, 'height': h}, **k)
def page(c, q='baja'):
    pg = c.new_page(); pg.set_default_timeout(240000); pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e))); pg.on('console', lambda m: pg.errors.append(m.text[:300]) if m.type == 'error' else None)
    pg.add_init_script(f"if(!localStorage.getItem('terrazas.settings'))localStorage.setItem('terrazas.settings',JSON.stringify({{quality:'{q}',auto:false}}))")
    pg.goto(URL + '?manual'); pg.wait_for_selector('.menu'); return pg

AT = "([x,z])=>{const g=__ew;g.draw();const v=g.pos.clone();v.set(x,g.view.terrain.height(x,z),z).project(g.camera);const r=g.renderer.domElement.getBoundingClientRect();return [r.left+(v.x*.5+.5)*r.width,r.top+(.5-v.y*.5)*r.height]}"
class Robot:
    """Juega como una persona: sigue la guía, anda, pulsa E, usa el menú y coloca piezas con el ratón."""
    def __init__(s, pg): s.pg = pg; s.eco = 0
    def ev(s, js, a=None): return s.pg.evaluate(js, a)
    def tick(s, n=8):
        s.ev(STEP, n)
        if s.eco and s.ev("()=>!!__state().cine"): s.eco += 1; s.film(f'p_eco{s.eco}_', (14,)); s.ev(STEP, 2)
    def step(s): return s.ev("()=>__ew.world.step")
    def id(s): return s.ev("()=>__ew.story.g.world.step")
    def have(s, k): return sum(q['n'] for q in state(s.pg)['inv'] if q['id'] == k)
    def key(s, k, n=8): s.pg.keyboard.press(k); s.tick(n)
    def goal(s, stop=.7): s.tick(12); q = s.ev("()=>__ew.story.goal()"); assert q, ('la guía no dice adónde ir', s.ev("()=>({w:__ew.world.step,p:__state().plan})")); go(s.pg, q[0], q[1], stop)
    def use(s, text): s.tick(2); assert (state(s.pg)['prompt'] or '').startswith(text), (text, state(s.pg)['prompt'], state(s.pg)['pos']); s.key('e', 14)
    def near(s, k):
        if s.ev("(k)=>!!__ew.builds.near([k],__ew.pos.x,__ew.pos.z,3.4)", k): return
        q = s.ev("(k)=>{const g=__ew,b=g.builds.near([k],g.pos.x,g.pos.z,999);return b&&[b.x,b.z]}", k); assert q, k
        go(s.pg, q[0] + 1, q[1] + 1.6, 1.4)
    def gather(s, k, n):
        """Reúne n unidades yendo a donde diga la guía para ese recurso."""
        for _ in range(90):
            if s.have(k) >= n: return
            if k == 'tablon':
                if s.have('madera') < 1: s.gather('madera', min(16, (n - s.have(k) + 3) // 4))
                s.near('mesa')
                s.craft(k); continue
            if k == 'tela':
                if s.have('fibra') < 3: s.gather('fibra', min(36, 3 * (n - s.have(k))))
                s.near('mesa')
                s.craft(k); continue
            q = s.ev("(k)=>__ew.story.source(k)", k); assert q and q['go'], ('sin origen', k, q); go(s.pg, q['go'][0], q['go'][1], 1.0); s.tick(2)
            tree = k in ('madera', 'resina', 'cristal'); t = state(s.pg)['prompt'] or ''
            if not t.startswith(('Talar', 'Picar') if tree else ('Recoger', 'Coger', 'Cortar')): go(s.pg, q['go'][0], q['go'][1], .35); s.tick(2)
            for _ in range(5 if tree else 1):
                if (state(s.pg)['prompt'] or '').startswith(('Talar', 'Picar', 'Recoger', 'Coger', 'Cortar')): s.key('e', 11)
        shot(s.pg, 'p_fallo'); raise AssertionError(('no reúne', k, n, s.have(k), s.ev("(k)=>[__ew.story.source(k),__ew.view.city.standing('olmo').length,__ew.world.felled.length,__state().sub]", k), state(s.pg)['prompt'], state(s.pg)['pos']))
    def hunt(s, k, n):
        """Caza andando, sin correr, hasta reunir n."""
        for _ in range(90):
            if s.have(k) >= n: return
            q = s.ev("(k)=>__ew.story.source(k)", k); assert q['go'], q
            for _ in range(12):
                s.tick(2); t = state(s.pg)['prompt'] or ''
                if t.startswith('Cazar'): s.key('e', 20); break
                q = s.ev("(k)=>__ew.story.source(k)", k)['go']; s.ev(STEER, q)
        raise AssertionError(('no caza', k, n, s.have(k), state(s.pg)['prompt'], state(s.pg)['pos']))
    def craft(s, k): s.ev("(k)=>__ew.craft(k)", k); s.tick(4)
    def put(s, k, x, z, stand=None):
        """Coloca una pieza apuntando con el ratón a ese punto del suelo."""
        if stand: go(s.pg, *stand, .8)
        s.ev("(k)=>{if(__state().build?.k!==k)__ew.startBuild(k)}", k); n = s.ev("()=>__ew.builds.all.size"); a = s.ev(AT, [x, z]); s.pg.mouse.move(*a); s.tick(2); why = s.ev("()=>__state().build.why"); assert not why, (k, x, z, why, state(s.pg)['pos'])
        s.pg.mouse.down(); s.pg.mouse.up(); s.tick(3); assert s.ev("()=>__ew.builds.all.size") > n, ('no se coloca', k, x, z, s.ev("()=>__state().toasts.map(t=>t.text)"))
    def off(s): s.ev("()=>__ew.stopBuild()"); s.tick(2)
    def film(s, name, at=()):
        n = 0
        while s.ev("()=>!!__state().cine"):
            s.ev("()=>{for(let i=0;i<5;i++)__ew.step(.05)}"); s.pg.wait_for_timeout(12); n += 1; assert n < 900, name
            if n in at: shot(s.pg, f'{name}{n}')

if __name__ == '__main__':
    from pathlib import Path
    ids = [m for m in __import__('re').findall(r"\{ id: '(\w+)', ch:", (Path(__file__).parent.parent / 'src/shared/story.ts').read_text())]
    SX, SZ = 51, 22
    with sync_playwright() as p:
        b, c = launch(p, w=1120, h=640); pg = page(c, 'media'); r = Robot(pg); t0 = time.time()
        pg.get_by_text('Mundo nuevo').click(); pg.get_by_label('Nombre').fill('Prueba'); pg.get_by_label('Semilla').fill('everwild'); pg.get_by_text('Emprender el viaje').click()
        pg.wait_for_timeout(1500); r.tick(3); pg.wait_for_function("__state().screen==='game'")
        def at_step(k): r.tick(40); assert ids[r.step()] == k, (k, ids[r.step()], state(pg)); print(f'{time.time() - t0:5.0f}s día {pg.evaluate("()=>__ew.world.day")} {pg.evaluate("()=>__ew.hour"):4.1f}h  {k}', flush=True)
        def night():
            if 5.4 < pg.evaluate("()=>__ew.hour") < 20.1: r.near('cama' if pg.evaluate("()=>__ew.builds.count('cama')") else 'tienda'); r.use('Dormir') if (state(pg)['prompt'] or '').startswith('Dormir') else r.key('e', 12); pg.wait_for_timeout(900); r.tick(12); pg.wait_for_timeout(1000); r.tick(4)
            assert not 5.4 < pg.evaluate("()=>__ew.hour") < 20, pg.evaluate("()=>__ew.hour")
        # ── Capítulo 1 ──
        assert pg.evaluate("()=>!!__state().cine"); pg.keyboard.press('Escape'); r.tick(3); assert state(pg)['panel'] == 'carta'; pg.get_by_text('Guardar la nota').click(); r.eco = 1; at_step('materiales'); shot(pg, 'p_llegada')
        for _ in range(12):
            if ids[r.step()] != 'materiales': break
            r.goal(.8); r.key('e', 12)
        at_step('hacha'); r.gather('rama', 2); r.gather('piedra', 2); pg.keyboard.press('Tab'); pg.get_by_role('tab', name='Fabricar').click(); pg.locator('.cell', has_text='Hacha').first.click(); pg.locator('.card .go').click(); r.tick(4); pg.keyboard.press('Tab'); at_step('madera')
        r.goal(.8); shot(pg, 'p_arbol')
        for i in range(8):
            r.key('e', 11)
            if i == 2: shot(pg, 'p_tala')
            if ids[r.step()] != 'madera': break
        at_step('hoguera'); r.gather('piedra', 4); r.gather('rama', 3); pg.keyboard.press('b'); pg.locator('.cell.want').click(); pg.locator('.card .go').first.click(); P0 = state(pg)['pos']
        def flat(k, near):
            """Un hueco llano cerca, como buscaría cualquiera."""
            q = pg.evaluate("([k,x,z])=>{const g=__ew;let b=null,d=1e9;for(let i=-9;i<9;i++)for(let j=-9;j<9;j++){const X=Math.floor(x)+i,Z=Math.floor(z)+j,D=Math.hypot(i,j);if(D>2.2&&D<d&&!g.builds.why({k,x:X,z:Z,r:0})&&g.way(X+1,Z+3).length){d=D;b=[X,Z]}}return b}", [k, *near]); assert q, k; return q
        def camp(k, w, d, base): q = flat(k, base); r.off(); go(pg, q[0] + w / 2, q[1] + d + 1.6, 1.0); r.put(k, q[0] + w / 2, q[1] + d / 2); r.off(); return q
        base = [P0[0], P0[2]]; h = camp('hoguera', 1, 1, base); at_step('tienda'); shot(pg, 'p_hoguera'); r.gather('rama', 4); r.gather('fibra', 4); camp('tienda', 2, 2, h); at_step('dormir'); shot(pg, 'p_tienda'); r.goal(1.2); r.use('Dormir'); pg.wait_for_timeout(900); r.tick(12); pg.wait_for_timeout(1000); r.tick(6)
        # ── Capítulo 2 ──
        at_step('taller'); r.gather('madera', 3); r.gather('piedra', 2); camp('mesa', 2, 1, h); at_step('tablones'); shot(pg, 'p_taller'); r.gather('madera', 2); r.goal(1.2)
        for _ in range(5):
            if state(pg)['panel'] != 'fabricar': r.key('e', 14)
        assert state(pg)['panel'] == 'fabricar', state(pg)['prompt']; shot(pg, 'p_fabricar')
        for _ in range(2): pg.locator('.cell', has_text='Tablón').click(); pg.locator('.card .go').click(); r.tick(4)
        pg.keyboard.press('Tab'); at_step('escalera'); r.goal(); shot(pg, 'p_escalera0'); r.use('Reparar la escalera'); at_step('plaza'); shot(pg, 'p_escalera1')
        r.gather('piedra', 8); r.gather('rama', 2); r.goal(); shot(pg, 'p_plaza0'); r.use('Levantar la plaza'); at_step('cazar'); shot(pg, 'p_plaza1')
        r.gather('madera', 4); r.gather('piedra', 5); r.gather('fibra', 2); camp('mesa', 2, 1, [38, 45]); r.craft('lanza'); r.tick(8); shot(pg, 'p_lanza'); r.hunt('carne', 1); at_step('cocinar'); r.gather('piedra', 4); r.gather('rama', 3); camp('hoguera', 1, 1, [38, 45]); r.near('hoguera'); r.craft('carneasada'); pg.keyboard.press('Tab'); pg.wait_for_timeout(300); shot(pg, 'p_mochila'); pg.locator('.cell', has_text='Carne asada').click(); pg.get_by_text('Comer').click(); r.tick(4); pg.keyboard.press('Tab'); at_step('lavar'); r.goal(.6); r.use('Lavarte'); at_step('solar')
        # ── Capítulo 3 ──
        r.goal(2); at_step('casa'); shot(pg, 'p_solar'); H = state(pg)['pos']; r.gather('piedra', 5); r.gather('madera', 4); camp('mesa', 2, 1, [SX + 3, SZ + 9]); r.craft('pico'); r.gather('tablon', 48); r.gather('resina', 2); r.gather('fibra', 12); go(pg, SX + 3, SZ + 5.4, .8)
        cells = [(SX + 1 + x, SZ + 1 + z) for x in range(4) for z in range(3)]
        for x, z in cells: r.put('suelo', x + .5, z + .5)
        for x in range(4): r.put('ventana' if x == 1 else 'pared', SX + 1.5 + x, SZ + 1.06)
        for z in range(3): r.put('pared', SX + 1.06, SZ + 1.5 + z); r.put('pared', SX + 5.06, SZ + 1.5 + z)
        go(pg, SX + 3, SZ + 5.6, .4); pg.mouse.move(*r.ev(AT, [SX + 2.5, SZ + 4.06])); r.tick(2); shot(pg, 'p_obra'); r.off(); r.gather('tablon', 9); go(pg, SX + 3, SZ + 5.4, .8); 
        for x in range(4): r.put('puerta' if x == 1 else 'ventana' if x == 3 and r.have('resina') else 'pared', SX + 1.5 + x, SZ + 4.06)
        r.off(); r.gather('tablon', 12); r.gather('fibra', 12); go(pg, SX + 3, SZ + 5.4, .8); r.ev("()=>__ew.startBuild('tejado')"); pg.mouse.move(*r.ev(AT, [SX + 3.5, SZ + 3.5])); r.tick(2); shot(pg, 'p_fantasma')
        n0 = r.ev("()=>__ew.builds.count('tejado')"); r.put('tejado', SX + 3.5, SZ + 2.5); assert r.ev("()=>__ew.builds.count('tejado')") == n0 + 12, 'un clic cubre la casa'
        r.off(); at_step('hogar'); go(pg, SX + 3, SZ + 6.5, .8); shot(pg, 'p_casa')
        r.gather('tablon', 9); r.gather('tela', 4); r.gather('resina', 1); r.gather('rama', 1); go(pg, SX + 2.5, SZ + 2.6, .5); shot(pg, 'p_dentro0')
        r.put('cama', SX + 1.5, SZ + 2); r.put('comedor', SX + 4.5, SZ + 1.5); r.put('silla', SX + 3.5, SZ + 1.5); r.put('silla', SX + 4.5, SZ + 2.5); r.put('alfombra', SX + 3, SZ + 3) if False else None; r.put('lampara', SX + 1.5, SZ + 3.5); r.off(); shot(pg, 'p_dentro1')
        # ── Capítulo 4 ──
        at_step('caja'); r.goal(.6); r.use('Abrir la caja'); assert r.have('dibujo') == 1; at_step('cuadro'); r.gather('tablon', 1); go(pg, SX + 2.8, SZ + 2.8, .5); r.put('cuadro', SX + 4.5, SZ + 3.5); r.off(); shot(pg, 'p_cuadro'); at_step('bosque'); r.gather('fibra', 6)
        r.goal(1); at_step('restos'); shot(pg, 'p_campamento'); r.goal(1); shot(pg, 'p_colina'); r.use('Leer el cuaderno'); assert state(pg)['panel'] == 'cuaderno'; shot(pg, 'p_cuaderno'); pg.get_by_text('Cerrar el cuaderno').click(); at_step('cueva'); r.goal(.8); r.tick(40); shot(pg, 'p_boca')
        def door(text): r.tick(2); assert (state(pg)['prompt'] or '') == text, (text, state(pg)['prompt']); pg.keyboard.press('e'); r.tick(2); pg.wait_for_timeout(700); r.tick(6); pg.wait_for_timeout(500)
        door('Entrar en la cueva'); assert state(pg)['pos'][0] < -300; r.key('f', 20); shot(pg, 'p_cueva0'); r.goal(1.2); shot(pg, 'p_cueva1'); r.use('Abrir el cofre'); assert r.have('cuero') >= 4; at_step('pasarela'); r.goal(1); door('Salir de la cueva'); assert state(pg)['pos'][0] > 0; r.key('f')
        # Caballo: bayas, lazo y a montar
        r.hunt('cuero', 10); r.gather('piedra', 4); r.gather('rama', 3); P = state(pg)['pos']; camp('hoguera', 1, 1, [P[0], P[2]]); r.craft('carneasada'); r.craft('carneasada'); r.craft('carneasada'); r.tick(4)
        while pg.evaluate('()=>__state().st.cazar') < 5: r.hunt('carne', r.have('carne') + 1)
        r.gather('baya', 3); print('nivel', pg.evaluate('()=>__ew.level'), pg.evaluate('()=>__state().xp')); r.gather('fibra', 6); r.gather('madera', 6); r.gather('piedra', 5); P = state(pg)['pos']; camp('mesa', 2, 1, [P[0], P[2]])
        if pg.evaluate('()=>__ew.level') >= 6:
            r.craft('lazo'); go(pg, 170, 146, 3)
            for _ in range(60):
                q = pg.evaluate("()=>{const L=[...__ew.beasts.values()].map(b=>[b.buf.at(-1).s,b.body.root.position]).filter(b=>b[0].kind==='caballo').sort((a,b)=>a[1].distanceTo(__ew.pos)-b[1].distanceTo(__ew.pos));return L[0]&&[L[0][1].x,L[0][1].z,L[0][0].owner||'']}")
                if q[2]: break
                t = state(pg)['prompt'] or ''
                if t.startswith(('Darle', 'Echarle')): r.key('e', 16); shot(pg, 'p_caballo0')
                else: r.ev(STEER, q[:2])
            assert q[2], 'no se deja domar'
            for _ in range(20):
                if (state(pg)['prompt'] or '') == 'Montar': break
                r.ev(STEER, pg.evaluate("()=>{const b=[...__ew.beasts.values()].find(b=>b.buf.at(-1).s.owner);return [b.body.root.position.x,b.body.root.position.z]}"))
            r.key('e', 12); assert pg.evaluate("()=>__ew.mounted!==null"), 'no monta'; pg.keyboard.down('Shift'); t = pg.evaluate("()=>{const g=__ew;g.input.move={x:-.7,y:.2};for(let i=0;i<30;i++)g.step(.05);return g.speed}"); shot(pg, 'p_caballo1'); pg.evaluate("()=>{__ew.input.move={x:0,y:0}}"); pg.keyboard.up('Shift'); print('a caballo:', round(t, 1), 'm/s'); r.key('e', 20); assert pg.evaluate("()=>__ew.mounted===null"); shot(pg, 'p_caballo2')
        r.gather('tablon', 10); r.gather('fibra', 6); r.hunt('cuero', 2); r.goal(.6); shot(pg, 'p_colgante0'); r.use('Arreglar el puente colgante'); at_step('abrigo'); shot(pg, 'p_colgante1'); r.hunt('cuero', 4)
        go(pg, 53, 833, .5); r.ev(STEER, [48, 833]); r.tick(4); assert state(pg)['pos'][0] > 50.5, ('se cuela sin abrigo', state(pg)['pos'])
        go(pg, 64, 833, 1); r.gather('fibra', 6); r.gather('madera', 3); r.gather('piedra', 2); P = state(pg)['pos']; camp('mesa', 2, 1, [P[0], P[2]]); r.gather('tela', 2); r.near('mesa'); r.craft('abrigo'); at_step('cumbre'); r.goal(.8); at_step('cristal'); shot(pg, 'p_cumbre'); r.gather('cristal', 3); shot(pg, 'p_cristal'); at_step('faro')
        r.gather('resina', 4); r.gather('piedra', 10); r.gather('tablon', 8); go(pg, 74, 13.5, .7); shot(pg, 'p_faro0'); r.use('Construir el faro'); at_step('encender'); r.tick(100); shot(pg, 'p_faro1'); night(); go(pg, SX + 3, SZ + 6.5, .8); r.tick(80); shot(pg, 'p_casa_noche'); r.goal(); r.eco = 0; r.use('Encender el faro'); r.film('p_faro', (12, 30, 60)); r.eco = 30; at_step('puente')
        r.gather('tablon', 8); r.gather('fibra', 4); go(pg, 24.6, 16, .7); shot(pg, 'p_puente0'); r.use('Reparar el puente'); at_step('isla'); shot(pg, 'p_puente1'); q = pg.evaluate("()=>__ew.story.goal()"); r.eco = 0; r.goal(1.5); r.tick(2); assert pg.evaluate('()=>!!__state().cine'), 'no hay final'; r.film('p_final', (20, 55, 75, 95, 125)); at_step('libre')
        # ── Encargos ──
        assert len(pg.evaluate("()=>__state().plan.needs")); go(pg, *(q[0] + 2, q[1]), 1.5); pg.keyboard.press('j'); pg.wait_for_timeout(300); shot(pg, 'p_historia'); pg.keyboard.press('j'); pg.keyboard.press('m'); pg.wait_for_timeout(500); pg.screenshot(path=f'{OUT}/p_mapa.png'); pg.keyboard.press('m')
        r.gather('madera', 3); r.gather('resina', 4); go(pg, 47.4, 43.6, 1); r.use('Poner las farolas'); r.tick(20); shot(pg, 'p_farolas'); r.gather('tablon', 8); r.gather('tela', 3); go(pg, 63.5, 45, 1); r.use('Levantar el mercado'); r.tick(20); shot(pg, 'p_mercado'); r.tick(100); go(pg, 72, 15, 1.5); r.tick(80); shot(pg, 'p_faro_luz')
        assert {'farolas', 'mercado'} <= set(state(pg)['world']['favors'])
        # ── Más allá de las tierras de la historia: andar, abrir un cofre y construir ──
        far = pg.evaluate("()=>{const t=__ew.view.terrain,L=[];for(let i=3;i<11;i++)for(let j=0;j<9;j++)for(const k of t.zones(i*88+40,j*88+40))if(k.key&&['campamento','ruinas','cristales'].includes(k.id))L.push([k.x,k.z,k.key]);L.sort((a,b)=>Math.hypot(a[0]-150,a[1]-110)-Math.hypot(b[0]-150,b[1]-110));return L[0]}"); print('claro lejano', far)
        go(pg, far[0] + .5, far[1] + 2, 1.5); r.tick(6); go(pg, far[0] + 2, far[1] + 2.3, .6); r.use('Abrir el cofre'); shot(pg, 'p_cofre'); assert far[2] in state(pg)['world']['found'] and 'c' + far[2][1:] in state(pg)['world']['found']
        L = pg.evaluate("()=>{const c=__ew.view.city,L=[];for(let i=0;i<12;i++){const t=performance.now();c.load(40+i,30);L.push(performance.now()-t)}for(let i=0;i<12;i++)c.unload((40+i)+':30');return L}"); print('crear un trozo: media %.0f ms, peor %.0f ms' % (sum(L) / len(L), max(L)))
        r.gather('piedra', 4); r.gather('rama', 3); P = state(pg)['pos']; camp('hoguera', 1, 1, [P[0], P[2]]); shot(pg, 'p_lejos')
        # ── El vacío no se pisa, y todo sigue ahí al volver ──
        for k in range(8): pg.evaluate("(a)=>{__ew.input.move={x:Math.cos(a),y:Math.sin(a)};for(let i=0;i<60;i++)__ew.step(.05);__ew.input.move={x:0,y:0}}", k * .785); assert state(pg)['pos'][1] >= 1.5, ('se cae', state(pg)['pos'])
        q = state(pg); n = pg.evaluate("()=>__ew.builds.all.size"); pg.keyboard.press('Escape'); pg.get_by_text('Guardar y salir').click(); pg.wait_for_timeout(600); pg.reload(); pg.wait_for_selector('.menu'); shot(pg, 'p_titulo'); pg.get_by_text('Continuar').click(); pg.wait_for_timeout(1500); r.tick(3)
        s = state(pg); assert ids[r.step()] == 'libre' and pg.evaluate("()=>__ew.builds.all.size") == n and s['inv'] == q['inv'] and not pg.evaluate('()=>!!__state().cine')
        print('piezas:', n, 'errores:', pg.errors); assert not pg.errors; b.close(); print('PARTIDA COMPLETA: correcta')
