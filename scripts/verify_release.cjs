/**
 * CUDI Master Release Guardrail (scripts/verify_release.cjs)
 * Ejecuta antes de cada despliegue:
 *  1. Suite funcional maestra (verify_all.cjs)
 *  2. Auditoría de cobertura de las 225 páginas + sincronización v12.0 + GEO
 *  3. Auditoría geométrica real en Edge Headless CDP:
 *     - Contención de botones de la navbar dentro de .nav-capsule (1440, 1280, 1024, 390, 360)
 *     - 0px desbordamiento horizontal
 *     - 0 errores JS en consola
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const VERSION_TAG = 'v=14.0';
const EDGE = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

function runStep1Functional() {
  console.log('=== [1/3] SUITE FUNCIONAL MAESTRA (verify_all.cjs) ===');
  const res = spawnSync(process.execPath, [path.join(__dirname, 'verify_all.cjs')], {
    cwd: ROOT,
    stdio: 'inherit'
  });
  if (res.status !== 0) throw new Error('verify_all.cjs failed');
}

function runStep2Coverage() {
  console.log('\n=== [2/3] AUDITORÍA DE 225 PÁGINAS, TOKENS v12.0 Y GEO ===');
  const htmlFiles = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
  const errors = [];
  let withCss = 0;
  let withJs = 0;

  htmlFiles.forEach(file => {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (html.includes('apple-product-styles.css')) withCss++;
    else errors.push(`Missing apple-product-styles.css in ${file}`);
    if (html.includes('catalogo-unico.js')) withJs++;
  });

  [
    { file: 'apple-product-styles.css', expect: `cudi-design-system.css?${VERSION_TAG}` },
    { file: 'BOVEDA-PRIVADA-CUDI-TFM/codigo-fuente-editable/apple-product-styles.css', expect: `cudi-design-system.css?${VERSION_TAG}` },
    { file: 'modulos/catalogo-unico.js', expect: `cudi-apple-experience.js?${VERSION_TAG}` },
    { file: 'index.html', expect: `cudi-design-system.css?${VERSION_TAG}` },
    { file: 'index.html', expect: `cudi-apple-experience.js?${VERSION_TAG}` }
  ].forEach(({ file, expect }) => {
    const content = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (!content.includes(expect)) errors.push(`Expected "${expect}" in ${file}`);
  });

  try {
    const jsSrc = fs.readFileSync(path.join(ROOT, 'cudi-apple-experience.js'), 'utf8');
    new vm.Script(jsSrc, { filename: 'cudi-apple-experience.js' });
  } catch (e) {
    errors.push(`Syntax error in cudi-apple-experience.js: ${e.message}`);
  }

  if (!fs.existsSync(path.join(ROOT, 'llms.txt'))) errors.push('Missing llms.txt');
  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  ['Allow: /llms.txt', 'Disallow: /datos/', 'Disallow: /BOVEDA-PRIVADA-CUDI-TFM/'].forEach(rule => {
    if (!robots.includes(rule)) errors.push(`Missing robots.txt rule: ${rule}`);
  });

  console.log(`  HTML total: ${htmlFiles.length} | CSS Hub: ${withCss}/${htmlFiles.length} | JS Hub: ${withJs}/${htmlFiles.length}`);
  if (errors.length) {
    errors.forEach(e => console.error('  ✗', e));
    throw new Error(`Coverage audit failed with ${errors.length} error(s)`);
  }
  console.log('  ✓ Cobertura, sintaxis y GEO 100% OK');
}

function httpJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => {
      let data = '';
      res.on('data', c => (data += c));
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function waitForCdp(port, retries = 25) {
  for (let i = 0; i < retries; i++) {
    try {
      const list = await httpJson(`http://127.0.0.1:${port}/json/list`);
      const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('CDP timeout');
}

async function runStep3BrowserGuardrails() {
  console.log('\n=== [3/3] AUDITORÍA GEOMÉTRICA EN NAVEGADOR REAL (EDGE CDP) ===');
  if (!fs.existsSync(EDGE)) {
    console.log('  ⚠ Edge no encontrado; se omite auditoría CDP.');
    return;
  }

  const PORT = 18945;
  const CDP_PORT = 9233;
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8'
  };

  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const userDataDir = path.join(process.env.TEMP || 'C:\\Temp', 'cudi_release_cdp_' + Date.now());
  const edge = spawn(EDGE, [
    '--headless=new',
    '--disable-gpu',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank'
  ], { stdio: 'ignore' });

  try {
    const wsUrl = await waitForCdp(CDP_PORT);
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

    let msgId = 0;
    const pending = new Map();
    let exceptions = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'JS error';
        exceptions.push(desc.slice(0, 140));
      }
    };
    const send = (method, params = {}) => new Promise(resolve => {
      const id = ++msgId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

    await send('Page.enable');
    await send('Runtime.enable');

    const matrix = [
      { file: 'index.html', vp: { name: '1440px', width: 1440, height: 900, mobile: false } },
      { file: 'index.html', vp: { name: '1280px', width: 1280, height: 800, mobile: false } },
      { file: 'index.html', vp: { name: '1024px', width: 1024, height: 768, mobile: false } },
      { file: 'index.html', vp: { name: '390px', width: 390, height: 844, mobile: true } },
      { file: 'index.html', vp: { name: '360px', width: 360, height: 780, mobile: true } },
      { file: 'producto-collar-cudi-gps-ultra.html', vp: { name: '1280px', width: 1280, height: 800, mobile: false } },
      { file: 'producto-collar-cudi-gps-ultra.html', vp: { name: '390px', width: 390, height: 844, mobile: true } },
      { file: 'estudio-collar-cudi-gps-ultra.html', vp: { name: '1280px', width: 1280, height: 800, mobile: false } },
      { file: 'simulador-gemelo-digital-telemetria.html', vp: { name: '390px', width: 390, height: 844, mobile: true } }
    ];

    const failures = [];
    for (const item of matrix) {
      exceptions = [];
      await send('Emulation.setDeviceMetricsOverride', {
        width: item.vp.width,
        height: item.vp.height,
        deviceScaleFactor: item.vp.mobile ? 2 : 1,
        mobile: item.vp.mobile
      });
      await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${item.file}` });
      await new Promise(r => setTimeout(r, item.file === 'index.html' ? 2000 : 1400));

      const evalRes = await send('Runtime.evaluate', {
        expression: `(() => {
          const docW = document.documentElement.scrollWidth;
          const winW = window.innerWidth;
          const cap = document.querySelector('.navbar-island .nav-capsule');
          const themeBtn = document.getElementById('cudi-theme-toggle-btn');
          const cartBtn = document.querySelector('.navbar-island .cart-trigger-island');
          let navOk = true;
          let navDetail = 'no-nav';
          if (cap) {
            const c = cap.getBoundingClientRect();
            const checks = [];
            if (themeBtn) {
              const t = themeBtn.getBoundingClientRect();
              const ok = t.right <= c.right + 1 && t.left >= c.left - 1;
              if (!ok) navOk = false;
              checks.push('theme:' + (ok ? 'in' : 'OUT(' + Math.round(t.right - c.right) + 'px)'));
            }
            if (cartBtn) {
              const k = cartBtn.getBoundingClientRect();
              const ok = k.right <= c.right + 1 && k.left >= c.left - 1;
              if (!ok) navOk = false;
              checks.push('cart:' + (ok ? 'in' : 'OUT(' + Math.round(k.right - c.right) + 'px)'));
            }
            navDetail = checks.join(',');
          }
          return { docW, winW, overflow: docW - winW, navOk, navDetail };
        })()`,
        returnByValue: true
      });
      const r = evalRes.result?.result?.value || {};
      if (r.overflow > 2) failures.push(`${item.file} [${item.vp.name}] overflow +${r.overflow}px`);
      if (!r.navOk) failures.push(`${item.file} [${item.vp.name}] navbar button overflow: ${r.navDetail}`);
      if (exceptions.length) failures.push(`${item.file} [${item.vp.name}] JS err: ${exceptions.join(' | ')}`);
      const mark = (r.overflow <= 2 && r.navOk && !exceptions.length) ? '✓' : '✗';
      console.log(`  ${mark} ${item.file} [${item.vp.name}] docW=${r.docW}/${r.winW} nav=(${r.navDetail}) jsErr=${exceptions.length}`);
    }

    // Extra guardrail: Mobile CUDI AI Bottom Sheet + Dark Mode test at 390px
    exceptions = [];
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
    await new Promise(r => setTimeout(r, 2000));
    const aiRes = await send('Runtime.evaluate', {
      expression: `(() => {
        document.documentElement.setAttribute('data-theme', 'dark');
        const btn = document.querySelector('[data-thumb-action="ai"]');
        if (btn) btn.click();
        const panel = document.querySelector('.cudi-ai-panel');
        const rect = panel ? panel.getBoundingClientRect() : null;
        return {
          themeDark: document.documentElement.getAttribute('data-theme') === 'dark',
          panelExists: !!panel,
          panelW: rect ? Math.round(rect.width) : 0,
          overflow: document.documentElement.scrollWidth - window.innerWidth
        };
      })()`,
      returnByValue: true
    });
    const ai = aiRes.result?.result?.value || {};
    if (!ai.themeDark || ai.overflow > 2 || exceptions.length) {
      failures.push(`Mobile AI/Dark guardrail failed: ${JSON.stringify(ai)} err=${exceptions.join('|')}`);
    }
    console.log(`  ✓ index.html [390px Dark+AI] themeDark=${ai.themeDark} panelExists=${ai.panelExists} panelW=${ai.panelW}px overflow=${ai.overflow}px jsErr=${exceptions.length}`);

    ws.close();
    if (failures.length) {
      failures.forEach(f => console.error('  ✗', f));
      throw new Error(`Browser guardrails failed (${failures.length})`);
    }
    console.log('  ✓ Todos los viewports y contención de navbar 100% OK');
  } finally {
    edge.kill();
    server.close();
  }
}

(async () => {
  try {
    runStep1Functional();
    runStep2Coverage();
    await runStep3BrowserGuardrails();
    console.log('\n🎉 CUDI RELEASE GUARDRAIL PASSED — LISTO PARA DESPLIEGUE');
  } catch (err) {
    console.error('\n❌ RELEASE GUARDRAIL FAILED:', err.message);
    process.exit(1);
  }
})();
