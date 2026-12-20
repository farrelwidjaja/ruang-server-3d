// Pemeriksa sambungan JSX: mencari dua anak JSX yang berdampingan dan sama-sama bisa berisi teks,
// tetapi tidak dipisahkan spasi sungguhan. JSX membuang baris baru + indentasi di antara elemen, jadi
//   <span>Beban UPS</span>
//   <span>38,9 kW</span>
// terlihat terpisah karena CSS (gap, margin, flex), tetapi teks yang diekstrak menjadi "Beban UPS38,9 kW".
// Jalankan: npm run cek:sambungan        (laporan)
//           npm run cek:sambungan -- --perbaiki   (sisipkan {' '} di setiap sambungan yang ditemukan)
import ts from 'typescript'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const FIX = process.argv.includes('--perbaiki')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    // src/three berisi pohon React Three Fiber (mesh, grup), bukan HTML: teks tidak boleh ada di sana
    if (p === join('src', 'three')) return []
    return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(f) ? [p] : []
  })
}

// elemen dan komponen yang tidak pernah berisi teks: sambungannya tidak memengaruhi teks terbaca
const NO_TEXT = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'defs', 'marker',
  'linearGradient', 'radialGradient', 'stop', 'clipPath', 'br', 'hr', 'img', 'input', 'select', 'textarea', 'canvas',
  'meter', 'progress', 'Icon', 'Canvas', 'Scene', 'Suspense'])
// elemen yang isinya memang satu kata utuh bila disambung (cetak atas/bawah, penanda hasil cari)
const IN_WORD = new Set(['sub', 'sup', 'mark'])

function tagName(n: ts.Node): string | null {
  if (ts.isJsxElement(n)) return n.openingElement.tagName.getText()
  if (ts.isJsxSelfClosingElement(n)) return n.tagName.getText()
  if (ts.isJsxFragment(n)) return '<>'
  return null
}

// {' '} dan sejenisnya adalah pemisah, bukan isi
function isSpacer(n: ts.JsxChild): boolean {
  return ts.isJsxExpression(n) && !!n.expression && (ts.isStringLiteral(n.expression) || ts.isNoSubstitutionTemplateLiteral(n.expression)) && /^\s+$/.test(n.expression.text)
}

function canHoldText(n: ts.JsxChild): boolean {
  if (ts.isJsxText(n)) return n.text.trim().length > 0
  if (ts.isJsxExpression(n)) {
    if (!n.expression) return false // komentar {/* */}
    return true
  }
  const t = tagName(n)
  if (!t) return false
  if (NO_TEXT.has(t)) return false
  if (ts.isJsxSelfClosingElement(n) && /^[a-z]/.test(t)) return false
  return true
}

// isi pertama yang bisa jadi teks di dalam ekspresi/elemen sudah diawali spasi, contoh {x && ' padam'}
function startsWithSpace(n: ts.Node): boolean {
  let first: string | null = null
  const find = (k: ts.Node) => {
    if (first !== null) return
    if (ts.isStringLiteral(k) || ts.isNoSubstitutionTemplateLiteral(k)) { if (k.text) first = k.text; return }
    if (ts.isJsxText(k)) { if (k.text.trim()) first = k.text; return }
    if (ts.isJsxAttributes(k)) return
    ts.forEachChild(k, find)
  }
  ts.forEachChild(n, find)
  return first !== null && /^\s/.test(first)
}

type Hit = { file: string; line: number; a: string; b: string; pos: number; auto: boolean }
const hits: Hit[] = []
const edits = new Map<string, number[]>()

for (const f of files('src')) {
  const text = readFileSync(f, 'utf8')
  const src = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const visit = (n: ts.Node) => {
    // isi <Canvas> juga pohon 3D
    if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === 'Canvas') return
    let kids: ts.NodeArray<ts.JsxChild> | null = null
    let parentTag = ''
    if (ts.isJsxElement(n)) { kids = n.children; parentTag = n.openingElement.tagName.getText() }
    if (ts.isJsxFragment(n)) { kids = n.children; parentTag = '<>' }
    if (kids && parentTag !== 'pre' && parentTag !== 'style' && parentTag !== 'option') {
      const sig = kids.filter((k) => !(ts.isJsxText(k) && !k.text.trim()) && !(ts.isJsxExpression(k) && !k.expression))
      for (let i = 0; i + 1 < sig.length; i++) {
        const a = sig[i], b = sig[i + 1]
        if (isSpacer(a) || isSpacer(b)) continue
        if (!canHoldText(a) || !canHoldText(b)) continue
        if (IN_WORD.has(tagName(a) ?? '') || IN_WORD.has(tagName(b) ?? '')) continue
        const between = text.slice(a.getEnd(), b.getStart())
        // ada spasi sungguhan bila teks di antaranya berisi spasi tanpa baris baru, atau ada {' '}
        const realSpace = (/^[ \t]+$/.test(between)) || /\{\s*['"`]\s+['"`]\s*\}/.test(between)
        if (realSpace) continue
        // teks JSX yang sendiri berujung/berawal spasi (di baris yang sama) juga sudah aman
        if (ts.isJsxText(a) && /[ \t]$/.test(a.getFullText().replace(/\s*\n\s*$/, (m) => (m.includes('\n') ? '' : m)))) {
          const raw = a.text
          if (!/\n\s*$/.test(raw) && /\s$/.test(raw)) continue
        }
        if (ts.isJsxText(b) && /^[ \t]/.test(b.text) && !/^\s*\n/.test(b.text)) continue
        if (ts.isJsxText(a) && startsWithSpace(b)) continue
        // teks yang menempel langsung ke elemen di baris yang sama (contoh "(<b>x</b>)") ditinjau manual
        const auto = !ts.isJsxText(a) && !ts.isJsxText(b)
        const line = src.getLineAndCharacterOfPosition(a.getEnd()).line + 1
        const show = (k: ts.Node) => k.getText().replace(/\s+/g, ' ').slice(0, 40)
        hits.push({ file: f, line, a: show(a), b: show(b), pos: a.getEnd(), auto })
        if (auto) { if (!edits.has(f)) edits.set(f, []); edits.get(f)!.push(a.getEnd()) }
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(src)
}

for (const h of hits) console.log(`${h.auto ? '' : '[tinjau] '}${h.file}:${h.line}  ${h.a}  |  ${h.b}`)
console.log(`Sambungan tanpa spasi: ${hits.length} (otomatis ${hits.filter((h) => h.auto).length}, tinjau manual ${hits.filter((h) => !h.auto).length})`)

if (FIX) {
  for (const [f, list] of edits) {
    let t = readFileSync(f, 'utf8')
    for (const p of [...list].sort((x, y) => y - x)) t = t.slice(0, p) + "{' '}" + t.slice(p)
    writeFileSync(f, t)
  }
  console.log('Spasi disisipkan.')
}
if (hits.length && !FIX) process.exitCode = 1
