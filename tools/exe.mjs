// Monta Everwild.exe: motor de Node para Windows + servidor + juego compilado, en un solo archivo.
// Uso: npm run build && node tools/exe.mjs   (necesita node-win-x64, esbuild, postject y resedit; NODE local de la misma versión)
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative, resolve } from 'node:path'
const T = resolve(process.env.EXE_TOOLS ?? 'node_modules'), req = createRequire(join(T, 'x.js')), out = resolve('salida'), ver = JSON.parse(readFileSync('package.json', 'utf8')).version
mkdirSync(out, { recursive: true })
await req('esbuild').build({ entryPoints: ['server/escritorio.ts'], bundle: true, platform: 'node', format: 'cjs', target: 'node22', outfile: join(out, 'main.cjs'), define: { 'import.meta.url': '__u' }, banner: { js: 'const __u=require("node:url").pathToFileURL(process.execPath).href;' }, external: ['bufferutil', 'utf-8-validate'] })
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const assets = Object.fromEntries(walk('dist').map((p) => [relative('dist', p).replaceAll('\\', '/'), resolve(p)]))
writeFileSync(join(out, 'sea.json'), JSON.stringify({ main: join(out, 'main.cjs'), output: join(out, 'sea.blob'), disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false, assets }))
execFileSync(process.execPath, ['--experimental-sea-config', join(out, 'sea.json')], { stdio: 'inherit' })
const fuse = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2', blob = readFileSync(join(out, 'sea.blob'))
// Windows: icono, ficha y sin consola
const R = await import(req.resolve('resedit')), { NtExecutable, NtExecutableResource, Resource, Data } = R.default ?? R
const exe = NtExecutable.from(readFileSync(join(T, 'node-win-x64/bin/node.exe')), { ignoreCert: true }), res = NtExecutableResource.from(exe)
const ico = Data.IconFile.from(readFileSync('tools/everwild.ico')); const g = Resource.IconGroupEntry.fromEntries(res.entries)[0]
Resource.IconGroupEntry.replaceIconsForResource(res.entries, g?.id ?? 1, g?.lang ?? 1033, ico.icons.map((i) => i.data))
const v = Resource.VersionInfo.fromEntries(res.entries)[0], n = ver.split('.').map(Number); v.setFileVersion(...n, 0, 1033); v.setProductVersion(...n, 0, 1033)
v.setStringValues({ lang: v.getAllLanguagesForStringValues()[0]?.lang ?? 1033, codepage: 1200 }, { FileDescription: 'Everwild', ProductName: 'Everwild', CompanyName: 'ARGI', OriginalFilename: 'Everwild.exe', InternalName: 'Everwild', LegalCopyright: 'Incluye Node.js (MIT)', FileVersion: ver, ProductVersion: ver }); v.outputToResourceEntries(res.entries)
// El juego viaja como un recurso más del programa
res.entries.push({ type: 10, id: 'NODE_SEA_BLOB', lang: 0, codepage: 0, bin: blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.length) })
res.outputResource(exe); const file = join(out, 'Everwild.exe'); writeFileSync(file, Buffer.from(exe.generate()))
const b = readFileSync(file), at = b.indexOf(fuse + ':0'); if (at < 0) throw new Error('No encuentro el fusible de Node'); b[at + fuse.length + 1] = 49
const pe = b.readUInt32LE(0x3c); b.writeUInt16LE(2, pe + 24 + 68); writeFileSync(file, b)
if (process.env.EXE_LINUX) { const l = join(out, 'everwild-linux'); copyFileSync(process.execPath, l); await req('postject').inject(l, 'NODE_SEA_BLOB', blob, { sentinelFuse: fuse }) }
console.log(file, (b.length / 1e6).toFixed(1) + ' MB')
