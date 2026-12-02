const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const htmlFiles = fs.readdirSync(root).filter(f => f.endsWith('.html'));

let errors = [];

// 1. Check all HTML pages load apple-product-styles.css
let withAppleCss = 0;
let withCatalogoJs = 0;
htmlFiles.forEach(file => {
  const content = fs.readFileSync(path.join(root, file), 'utf8');
  if (content.includes('apple-product-styles.css')) withAppleCss++;
  else errors.push(`Missing apple-product-styles.css in ${file}`);
  if (content.includes('catalogo-unico.js')) withCatalogoJs++;
});

// 2. Check v11.0 version sync in hub files
const hubChecks = [
  { file: 'apple-product-styles.css', expect: "cudi-design-system.css?v=11.0" },
  { file: 'BOVEDA-PRIVADA-CUDI-TFM/codigo-fuente-editable/apple-product-styles.css', expect: "cudi-design-system.css?v=11.0" },
  { file: 'modulos/catalogo-unico.js', expect: "cudi-apple-experience.js?v=11.0" },
  { file: 'index.html', expect: "cudi-design-system.css?v=11.0" },
  { file: 'index.html', expect: "cudi-apple-experience.js?v=11.0" }
];
hubChecks.forEach(({ file, expect }) => {
  const content = fs.readFileSync(path.join(root, file), 'utf8');
  if (!content.includes(expect)) errors.push(`Expected "${expect}" in ${file}`);
});

// 3. Syntax-check cudi-apple-experience.js
try {
  const jsSrc = fs.readFileSync(path.join(root, 'cudi-apple-experience.js'), 'utf8');
  new vm.Script(jsSrc, { filename: 'cudi-apple-experience.js' });
} catch (e) {
  errors.push(`Syntax error in cudi-apple-experience.js: ${e.message}`);
}

// 4. Check GEO files (llms.txt + robots.txt)
if (!fs.existsSync(path.join(root, 'llms.txt'))) {
  errors.push('Missing llms.txt');
}
const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
['Allow: /llms.txt', 'Disallow: /datos/', 'Disallow: /BOVEDA-PRIVADA-CUDI-TFM/'].forEach(rule => {
  if (!robots.includes(rule)) errors.push(`Missing robots.txt rule: ${rule}`);
});

console.log(`[V11 AUDIT] Total HTML pages: ${htmlFiles.length}`);
console.log(`[V11 AUDIT] CSS Hub coverage: ${withAppleCss}/${htmlFiles.length}`);
console.log(`[V11 AUDIT] JS Hub coverage:  ${withCatalogoJs}/${htmlFiles.length}`);
console.log(`[V11 AUDIT] Errors found:     ${errors.length}`);
if (errors.length) {
  errors.forEach(e => console.error('  ✗', e));
  process.exit(1);
}
console.log('[V11 AUDIT] ALL CHECKS PASSED ✓');
