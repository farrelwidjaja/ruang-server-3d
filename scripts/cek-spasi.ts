// Pemeriksa kata tergabung: membaca semua teks berbahasa Indonesia di kode (string, template, dan teks JSX)
// lalu mencari pola kata yang menempel. Jalankan: npm run cek:spasi
import ts from 'typescript'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : []
  })
}

// pola yang memang benar ditulis tanpa spasi (kode rak, satuan, singkatan)
const ALLOW = /^(?:[A-B][1-6]|U\d{1,2}|\d+U|\d+(?:[.,]\d+)?(?:kW|kWh|W|L|cm|m|px|ms|s|em|%|°C)|N\+1|3D|2D|1U|2U|4U|42U|404|CRAC\d?|A[1-6]–A[1-6]|B[1-6]–B[1-6]|v\d+|x\d+|power\d|\d+deg)$/
// kata Indonesia yang sering tergabung bila spasi hilang
const JOINED = /\b(?:dari|dan|yang|untuk|dengan|jam|istilah|jalan|jaga|soal|langkah|rak|server|menit|detik|hari)(?:dari|dan|yang|untuk|dengan|jam|istilah|jalan|jaga)\b/i
const problems: string[] = []
let checked = 0

function checkText(text: string, where: string) {
  // lewati warna, nama kelas, kunci data, dan pengenal tanpa spasi (bukan teks untuk dibaca orang)
  if (/^#[0-9a-f]{3,8}$/i.test(text.trim()) || /^[a-z0-9_.:\/-]+$/i.test(text.trim()) && !/\d[a-z]{3,}|[a-z]{3,}\d/i.test(text)) return
  if (/^[a-z][a-z0-9-]*$/.test(text.trim())) return
  const t = text.replace(/\$\{[^}]*\}/g, ' X ')
  if (!/[a-z]{3}/i.test(t)) return
  checked++
  for (const w of t.split(/[\s"“”'‘’(),.:;!?·/→←–—\-\[\]{}…=+×÷<>|]+/)) {
    if (!w || ALLOW.test(w)) continue
    // huruf kecil menempel angka, atau angka menempel kata (contoh: Soal1dari12, 24jam, 31istilah)
    if (/[a-z]{2,}\d|\d[a-z]{3,}/.test(w)) problems.push(`${where}: "${w}" dalam "${text.trim().slice(0, 70)}"`)
  }
  if (JOINED.test(t)) problems.push(`${where}: kata tergabung dalam "${text.trim().slice(0, 70)}"`)
}

for (const f of files('src')) {
  const src = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const visit = (n: ts.Node) => {
    const line = () => `${f}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      // lewati import, nama kelas CSS, warna, dan kunci data
      const p = n.parent
      if (!ts.isImportDeclaration(p) && !(ts.isJsxAttribute(p) && /^(className|id|key|name|type|href|fill|stroke|d|viewBox|role|autoComplete)$/.test(p.name.getText()))) checkText(n.text, line())
    } else if (ts.isTemplateExpression(n)) {
      checkText(n.getText().slice(1, -1), line())
    } else if (ts.isJsxText(n)) {
      checkText(n.text, line())
      // teks JSX yang berakhir di ujung baris lalu disambung elemen/ekspresi: React membuang spasinya
      const raw = n.getFullText()
      const prev = n.parent.getChildren().length
      if (prev && /\S\s*\n\s*$/.test(raw) && raw.trim() && !/[>(]$/.test(raw.trim())) {
        const after = src.text.slice(n.end, n.end + 40)
        // aman bila yang menyambung diawali spasi sendiri, atau berupa ganti baris / blok
        const safe = /^\{[^}]*?\?\s*['`] |^\{\s*['`] |^<br|^<\/|^<(p|div|ul|ol|li|section|header|h[1-6])\b/.test(after)
        if (!safe && (after.startsWith('{') || /^<[a-z]/i.test(after))) problems.push(`${line()}: spasi hilang setelah "${raw.trim().slice(-30)}" (teks JSX di ujung baris)`)
      }
      if (/^\s*\n\s*\S/.test(raw) && n.getStart() > 0) {
        const before = src.text.slice(n.getFullStart() - 1, n.getFullStart())
        if (before === '}' || before === '>') {
          const prevNode = src.text.slice(Math.max(0, n.getFullStart() - 3), n.getFullStart())
          if (!/\/>$|<\/[a-z]*>$/i.test(prevNode) || before === '}') problems.push(`${line()}: spasi hilang sebelum "${raw.trim().slice(0, 30)}" (teks JSX di awal baris)`)
        }
      }
    }
    // teks yang dipecah React menjadi beberapa potongan (teks biasa bersebelahan dengan {ekspresi}):
    // alat pembaca teks yang memotong spasi tepi tiap potongan akan menyambungnya tanpa spasi
    if (ts.isJsxElement(n)) {
      const kids = n.children.filter((c) => !(ts.isJsxText(c) && !c.text.trim()) && !(ts.isJsxExpression(c) && (!c.expression || /^['"`]\s*['"`]$/.test(c.expression.getText()))))
      for (let i = 1; i < kids.length; i++) {
        const a = kids[i - 1], b2 = kids[i]
        const textish = (c: ts.Node) => ts.isJsxText(c) || (ts.isJsxExpression(c) && !!c.expression && !ts.isJsxElement(c.expression) && !ts.isJsxSelfClosingElement(c.expression) && !ts.isConditionalExpression(c.expression) && !ts.isBinaryExpression(c.expression) && !ts.isCallExpression(c.expression) || (ts.isJsxExpression(c) && !!c.expression && ts.isCallExpression(c.expression) && /^(fmt\d|String|Math)/.test(c.expression.expression.getText())))
        if (textish(a) && textish(b2) && (ts.isJsxText(a) || ts.isJsxText(b2))) problems.push(`${line()}: teks terpecah "${a.getText().trim().slice(-25)}" + "${b2.getText().trim().slice(0, 25)}"`)
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(src)
}

console.log(`Teks diperiksa: ${checked}`)
if (problems.length) { console.log(`Kata tergabung ditemukan: ${problems.length}`); for (const p of problems) console.log('  ' + p); process.exit(1) }
console.log('Kata tergabung ditemukan: 0')
