// Compila el tablero en un único index.html autocontenido.
// Fuentes: src/head.html, src/body.html, src/data.js, src/app.js, font.css,
// y tailwind.input.css (se compila contra el HTML ya ensamblado).
const fs = require('fs');
const { execFileSync } = require('child_process');

const read = (p) => fs.readFileSync(p, 'utf8');
const head = read('src/head.html');
const body = read('src/body.html');
const data = read('src/data.js');
const app = read('src/app.js');
const font = read('font.css').trim();

const shell = `${head}\n${body}\n<script>\n${data}\n${app}\n</script>\n</body>\n</html>\n`;
const PLACEHOLDER = '/*__CSS__*/';
if (!shell.includes(PLACEHOLDER)) throw new Error('Falta el marcador de CSS en src/head.html');

// 1) HTML ensamblado (sin CSS final) para que Tailwind pueda escanear las clases.
fs.writeFileSync('index.html', shell);

// 2) Tailwind compila contra el HTML real.
execFileSync('npx', ['tailwindcss', '-i', 'tailwind.input.css', '-o', 'tailwind.compiled.css', '--content', './index.html'], {
  stdio: 'inherit',
  shell: true
});

// 3) Incrusta fuente + CSS compilado en el HTML final.
const css = read('tailwind.compiled.css');
// La CSS compilada abre con el sello de Hallmark; la fuente va después para que
// el sello siga siendo la primera línea del CSS embebido.
const out = shell.replace(PLACEHOLDER, () => `${css}\n${font}`);
fs.writeFileSync('index.html', out);

const kb = (n) => (n / 1024).toFixed(1) + ' kB';
console.log(
  'index.html listo ·',
  kb(Buffer.byteLength(out)), '· CSS', kb(css.length),
  '·', out.includes('fonts.gstatic') ? 'OJO: fuente externa' : 'sin fuentes externas',
  '· tres.js', fs.existsSync('three.module.min.js') ? 'local' : 'FALTA'
);
