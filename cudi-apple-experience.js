/**
 * ============================================================================
 * CUDI APPLE EXPERIENCE ENGINE (cudi-apple-experience.js) — v9.0
 * Motor transversal de interacción inspirado en Apple.com, Linear y Stripe:
 *  1. Buscador Spotlight Instantáneo (⌘K / Ctrl+K / Lupa Navbar) sobre los 90 productos,
 *     90 estudios clínicos y 6 categorías maestras.
 *  2. Sticky Buy Bar tipo Apple Store en las 90 fichas de producto.
 *  3. Efecto Specular Spotlight en Bento Cards (acelerado con rAF, desactivado en móvil/reduced-motion).
 *  4. Revelado suave por scroll con IntersectionObserver (GPU composited).
 * Desarrollo 100% realizado por Sergio Alejandro Ospina Rocha
 * ============================================================================
 */
(function () {
    'use strict';

    if (window.__cudiAppleExperienceLoaded) return;
    window.__cudiAppleExperienceLoaded = true;

    const CATEGORIES = [
        { title: 'Smart Collar & Hardware IoT', sub: '15 dispositivos biométricos GPS + ECG', url: 'smart-collar-cudi-gps.html', img: 'cudi-collar-hardware-hero.jpg', price: 'Hardware' },
        { title: 'Seguros Veterinarios & RC', sub: '15 pólizas adaptadas a la Ley 7/2023', url: 'seguros-salud-mascotas-barcelona.html', img: 'cudi-seguros-salud-hero.jpg', price: 'Seguros' },
        { title: 'Telemedicina & Clínicas 24/7', sub: '15 servicios médicos y urgencias VetHome', url: 'telemedicina-veterinaria-24-7.html', img: 'cudi-veterinaria-clinica-hero.jpg', price: 'Salud 24/7' },
        { title: 'Nutrición BARF & Microbioma', sub: '15 dietas clínicas y suplementación', url: 'nutricion-personalizada-perros-gatos.html', img: 'cudi-nutricion-organica-hero.jpg', price: 'Nutrición' },
        { title: 'Paseadores & Cuidadores GPS', sub: '15 servicios auditados sin jaulas', url: 'paseadores-perros-certificados-barcelona.html', img: 'cudi-paseos-aventura-hero.jpg', price: 'Paseos' },
        { title: 'Peluquería, Ozonoterapia & Spa', sub: '15 tratamientos ISFM antiestrés', url: 'bienestar-integral-multiespecie.html', img: 'cudi-estetica-spa-hero.jpg', price: 'Estética' },
        { title: 'Simulador Demo App (Gemelo Digital)', sub: 'Telemetría en vivo, Triaje IA y Tienda', url: 'simulador-gemelo-digital-telemetria.html', img: 'cudi-digital-twin-software-hero.jpg', price: 'Demo Live' }
    ];

    function normalizeText(str) {
        return String(str || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /* ------------------------------------------------------------------------
       1. BUSCADOR SPOTLIGHT (⌘K / Ctrl+K)
       ------------------------------------------------------------------------ */
    function initSpotlightSearch() {
        if (document.body.classList.contains('app-demo-body')) return;
        if (document.getElementById('cudi-spotlight-backdrop')) return;

        const backdrop = document.createElement('div');
        backdrop.id = 'cudi-spotlight-backdrop';
        backdrop.className = 'cudi-spotlight-backdrop';
        backdrop.setAttribute('role', 'dialog');
        backdrop.setAttribute('aria-modal', 'true');
        backdrop.setAttribute('aria-label', 'Buscador Spotlight CUDI');
        backdrop.innerHTML = `
            <div class="cudi-spotlight-dialog">
                <div class="cudi-spotlight-header">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="text" id="cudi-spotlight-input" class="cudi-spotlight-input" placeholder="Buscar collares, seguros, estudios clínicos, veterinaria..." autocomplete="off">
                    <button type="button" class="cudi-spotlight-esc" id="cudi-spotlight-close">ESC</button>
                </div>
                <div class="cudi-spotlight-filters" id="cudi-spotlight-filters">
                    <button type="button" class="cudi-spotlight-pill active" data-filter="all">Todo</button>
                    <button type="button" class="cudi-spotlight-pill" data-filter="products">Productos (90)</button>
                    <button type="button" class="cudi-spotlight-pill" data-filter="studies">Estudios Clínicos (90)</button>
                    <button type="button" class="cudi-spotlight-pill" data-filter="categories">Categorías</button>
                </div>
                <div class="cudi-spotlight-results" id="cudi-spotlight-results"></div>
                <div class="cudi-spotlight-footer">
                    <span><i class="fa-solid fa-sparkles" style="color:#0071e3;"></i> Búsqueda Instantánea CUDI Spotlight</span>
                    <span>↑↓ Navegar &bull; ↵ Abrir &bull; ESC Cerrar</span>
                </div>
            </div>
        `;
        document.body.appendChild(backdrop);

        const input = document.getElementById('cudi-spotlight-input');
        const resultsEl = document.getElementById('cudi-spotlight-results');
        const closeBtn = document.getElementById('cudi-spotlight-close');
        const filtersEl = document.getElementById('cudi-spotlight-filters');

        let activeFilter = 'all';
        let selectedIdx = 0;

        function getDataset() {
            const products = (window.CudiCatalog && typeof window.CudiCatalog.getAll === 'function')
                ? window.CudiCatalog.getAll()
                : (window.CUDI_PRODUCTS_MASTER || []);

            const items = [];
            if (activeFilter === 'all' || activeFilter === 'categories') {
                CATEGORIES.forEach(c => items.push({
                    type: 'category',
                    title: c.title,
                    sub: c.sub,
                    url: c.url,
                    img: c.img,
                    price: c.price,
                    haystack: normalizeText(c.title + ' ' + c.sub + ' ' + c.price)
                }));
            }
            if (activeFilter === 'all' || activeFilter === 'products') {
                products.forEach(p => items.push({
                    type: 'product',
                    title: p.name || p.shortTitle,
                    sub: (p.category || 'Catálogo') + ' • ★ ' + (p.rating || '4.9'),
                    url: p.url || 'index.html#store-grid',
                    img: p.img || 'cudi-collar-hardware-hero.jpg',
                    price: p.priceFormatted || (typeof p.price === 'number' ? p.price.toFixed(2) + ' €' : ''),
                    haystack: normalizeText((p.name || '') + ' ' + (p.category || '') + ' ' + (p.desc || '') + ' ' + (p.species || ''))
                }));
            }
            if (activeFilter === 'studies' || (activeFilter === 'all' && input.value.trim().length >= 2)) {
                products.forEach(p => {
                    if (p.studyUrl && p.studyTitle) {
                        items.push({
                            type: 'study',
                            title: p.studyTitle,
                            sub: 'Estudio Clínico • ' + (p.studyJournal || 'CUDI Journal'),
                            url: p.studyUrl,
                            img: p.img || 'cudi-digital-twin-software-hero.jpg',
                            price: p.studyMetricVal || 'Paper',
                            haystack: normalizeText(p.studyTitle + ' ' + (p.studyJournal || '') + ' ' + (p.name || '') + ' estudio clinico ciencia')
                        });
                    }
                });
            }
            return items;
        }

        function renderResults(query) {
            const q = normalizeText(query).trim();
            const dataset = getDataset();
            let filtered = dataset;

            if (q) {
                const tokens = q.split(/\s+/).filter(Boolean);
                filtered = dataset.filter(item => tokens.every(t => item.haystack.includes(t)));
            }

            const top = filtered.slice(0, 14);
            selectedIdx = 0;

            if (top.length === 0) {
                resultsEl.innerHTML = `
                    <div style="text-align:center; padding:36px 20px; color:#6e6e73;">
                        <i class="fa-solid fa-magnifying-glass" style="font-size:1.6rem; opacity:0.35; margin-bottom:10px; display:block;"></i>
                        <div style="font-weight:700; color:#1d1d1f; margin-bottom:4px;">Sin coincidencias directas</div>
                        <div style="font-size:0.82rem;">Prueba con "collar", "seguro", "barf", "vacunas" o consulta a CUDI AI.</div>
                    </div>
                `;
                return;
            }

            resultsEl.innerHTML = top.map((item, idx) => `
                <a href="${escapeHtml(item.url)}" class="cudi-spotlight-item ${idx === 0 ? 'selected' : ''}" data-idx="${idx}">
                    <img src="${escapeHtml(item.img)}" alt="" class="cudi-spotlight-thumb" loading="lazy" onerror="this.src='cudi-collar-hardware-hero.jpg'">
                    <div class="cudi-spotlight-meta">
                        <div class="cudi-spotlight-title">${escapeHtml(item.title)}</div>
                        <div class="cudi-spotlight-sub">${escapeHtml(item.sub)}</div>
                    </div>
                    <div class="cudi-spotlight-price">${escapeHtml(item.price)}</div>
                </a>
            `).join('');
        }

        function updateSelection(newIdx) {
            const nodes = resultsEl.querySelectorAll('.cudi-spotlight-item');
            if (!nodes.length) return;
            selectedIdx = (newIdx + nodes.length) % nodes.length;
            nodes.forEach((n, i) => n.classList.toggle('selected', i === selectedIdx));
            nodes[selectedIdx].scrollIntoView({ block: 'nearest' });
        }

        function openSpotlight(initialQuery) {
            backdrop.classList.add('open');
            if (typeof initialQuery === 'string') input.value = initialQuery;
            renderResults(input.value);
            setTimeout(() => input.focus(), 40);
        }

        function closeSpotlight() {
            backdrop.classList.remove('open');
        }

        window.openCudiSpotlight = openSpotlight;
        window.closeCudiSpotlight = closeSpotlight;

        input.addEventListener('input', () => renderResults(input.value));
        closeBtn.addEventListener('click', closeSpotlight);
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) closeSpotlight();
        });

        filtersEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.cudi-spotlight-pill');
            if (!btn) return;
            activeFilter = btn.dataset.filter || 'all';
            filtersEl.querySelectorAll('.cudi-spotlight-pill').forEach(b => b.classList.toggle('active', b === btn));
            renderResults(input.value);
            input.focus();
        });

        document.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (backdrop.classList.contains('open')) closeSpotlight();
                else openSpotlight('');
                return;
            }
            if (!backdrop.classList.contains('open')) return;
            if (e.key === 'Escape') {
                closeSpotlight();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                updateSelection(selectedIdx + 1);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                updateSelection(selectedIdx - 1);
            } else if (e.key === 'Enter') {
                const activeLink = resultsEl.querySelector('.cudi-spotlight-item.selected');
                if (activeLink) {
                    e.preventDefault();
                    window.location.href = activeLink.getAttribute('href');
                }
            }
        });

        // Vincular cualquier .nav-search-island para abrir Spotlight al hacer clic
        document.querySelectorAll('.nav-search-island').forEach(box => {
            box.addEventListener('click', (e) => {
                e.preventDefault();
                const inp = box.querySelector('input');
                openSpotlight(inp ? inp.value : '');
            });
            const inp = box.querySelector('input');
            if (inp) {
                inp.setAttribute('readonly', 'readonly');
                inp.setAttribute('aria-label', 'Abrir buscador Spotlight');
            }
        });
    }

    /* ------------------------------------------------------------------------
       2. STICKY BUY BAR EN LAS 90 PÁGINAS DE PRODUCTO (APPLE STORE PDP)
       ------------------------------------------------------------------------ */
    function initStickyProductBuyBar() {
        const fileName = (window.location.pathname || '').split('/').pop() || '';
        if (!fileName.startsWith('producto-')) return;
        // Evitar duplicación si la ficha ya incluye #apple-sticky-dock nativo
        if (document.getElementById('apple-sticky-dock')) return;
        if (!window.CudiCatalog || typeof window.CudiCatalog.getProductByUrl !== 'function') return;

        const product = window.CudiCatalog.getProductByUrl(fileName);
        if (!product || document.getElementById('cudi-sticky-buy-bar')) return;

        const bar = document.createElement('div');
        bar.id = 'cudi-sticky-buy-bar';
        bar.className = 'cudi-sticky-buy-bar';
        bar.innerHTML = `
            <div class="cudi-sticky-buy-inner">
                <div class="cudi-sticky-buy-left">
                    <img src="${escapeHtml(product.img)}" alt="" class="cudi-sticky-buy-thumb" onerror="this.style.display='none'">
                    <div class="cudi-sticky-buy-title">${escapeHtml(product.shortTitle || product.name)}</div>
                </div>
                <div class="cudi-sticky-buy-right">
                    <span class="cudi-sticky-buy-price">${escapeHtml(product.priceFormatted || (product.price + ' €'))}</span>
                    <button type="button" class="cudi-sticky-buy-btn" id="cudi-sticky-add-btn">
                        <i class="fa-solid fa-bag-shopping"></i> Añadir
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(bar);

        document.getElementById('cudi-sticky-add-btn').addEventListener('click', () => {
            if (typeof window.addToCart === 'function') {
                window.addToCart(product.name, product.price, product.img);
            }
        });

        let ticking = false;
        window.addEventListener('scroll', () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => {
                const show = (window.scrollY || document.documentElement.scrollTop) > 480;
                bar.classList.toggle('visible', show);
                ticking = false;
            });
        }, { passive: true });
    }

    /* ------------------------------------------------------------------------
       0. DETECCIÓN DE PÁGINA + ATRIBUCIÓN SEM/UTM EN DATALAYER (v11.0)
       ------------------------------------------------------------------------ */
    function isProtectedSimulatorPage() {
        const file = ((window.location && window.location.pathname) || '').split('/').pop() || '';
        return (
            document.body.classList.contains('app-demo-body') ||
            file.startsWith('simulador-') ||
            file === 'modelo_financiero.html'
        );
    }

    function getPageType() {
        const file = ((window.location && window.location.pathname) || '').split('/').pop() || 'index.html';
        if (file === '' || file === 'index.html') return 'home';
        if (file.startsWith('producto-')) return 'product';
        if (file.startsWith('estudio-')) return 'study';
        if (file.startsWith('politica-') || file.startsWith('terminos-') || file === 'legal.html') return 'legal';
        if (file.startsWith('simulador-') || file === 'modelo_financiero.html') return 'simulator';
        if (
            file === 'smart-collar-cudi-gps.html' ||
            file === 'seguros-salud-mascotas-barcelona.html' ||
            file === 'telemedicina-veterinaria-24-7.html' ||
            file === 'nutricion-personalizada-perros-gatos.html' ||
            file === 'paseadores-perros-certificados-barcelona.html' ||
            file === 'bienestar-integral-multiespecie.html'
        ) return 'category';
        return 'editorial';
    }

    function trackCudiEvent(eventName, params) {
        try {
            window.dataLayer = window.dataLayer || [];
            const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
            const payload = Object.assign({
                cudi_module: getPageType(),
                theme_mode: theme
            }, params || {});
            window.dataLayer.push(Object.assign({ event: eventName }, payload));
            if (typeof window.gtag === 'function') {
                window.gtag('event', eventName, payload);
            }
            if (typeof window.clarity === 'function') {
                window.clarity('event', eventName);
            }
        } catch (_) {}
    }

    function initCudiEnterpriseTracking() {
        if (window.__cudiTrackingInit) return;
        window.__cudiTrackingInit = true;
        trackCudiEvent('cudi_module_view');

        document.addEventListener('click', (e) => {
            const target = e.target && e.target.closest ? e.target.closest('a, button, [data-add-to-cart], [data-checkout], [data-ai-trigger], [data-quote]') : null;
            if (!target) return;
            if (target.matches('.add-to-cart, [data-add-to-cart], .btn-add-cart')) {
                trackCudiEvent('add_to_cart');
            } else if (target.matches('.cart-trigger-island, .checkout-btn, [data-checkout]')) {
                trackCudiEvent('begin_checkout');
            } else if (target.matches('#cudi-ai-trigger, .cudi-ai-fab, [data-ai-trigger]')) {
                trackCudiEvent('ai_companion_open');
            } else if (target.matches('[data-quote], .quote-btn, #calcular-seguro, .cotizador-btn')) {
                trackCudiEvent('cudi_quote_interact');
            } else if (target.matches('a[href*="alejandroospina.vercel.app"]')) {
                trackCudiEvent('cudi_outbound_portfolio');
            }
        }, { passive: true });

        const firedDepths = new Set();
        window.addEventListener('scroll', () => {
            const doc = document.documentElement;
            const maxScroll = (doc.scrollHeight - window.innerHeight) || 1;
            const pct = Math.round((window.scrollY / maxScroll) * 100);
            [50, 90].forEach(m => {
                if (pct >= m && !firedDepths.has(m)) {
                    firedDepths.add(m);
                    trackCudiEvent('scroll_milestone', { scroll_depth: m });
                }
            });
        }, { passive: true });
    }

    window.cudiTrackEvent = trackCudiEvent;

    /* ------------------------------------------------------------------------
       0B. OPTICAL AMBIENT CANVAS + TOGGLE LIGHT/DARK GLOBAL (v11.0)
       ------------------------------------------------------------------------ */
    function initAmbientCanvasAndTheme() {
        if (isProtectedSimulatorPage()) return;

        // Restaurar preferencia de tema guardada
        try {
            const savedTheme = localStorage.getItem('cudi_theme');
            if (savedTheme === 'dark') {
                document.documentElement.setAttribute('data-theme', 'dark');
            }
        } catch (_) {}

        // Inyectar Layer 0: Optical Ambient Light Field (3 orbes + rejilla 64px + micro-grano)
        if (!document.getElementById('cudi-ambient-canvas')) {
            const canvas = document.createElement('div');
            canvas.id = 'cudi-ambient-canvas';
            canvas.className = 'cudi-ambient-canvas';
            canvas.setAttribute('aria-hidden', 'true');
            canvas.innerHTML = `
                <div class="cudi-ambient-orb orb-1"></div>
                <div class="cudi-ambient-orb orb-2"></div>
                <div class="cudi-ambient-orb orb-3"></div>
                <div class="cudi-ambient-grid"></div>
                <div class="cudi-ambient-grain"></div>
            `;
            document.body.insertBefore(canvas, document.body.firstChild);
        }

        // Inyectar botón circular Sol/Luna en la cápsula de navegación
        const navRight = document.querySelector('.nav-right-island');
        if (navRight && !document.getElementById('cudi-theme-toggle-btn')) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'cudi-theme-toggle-btn';
            btn.className = 'cudi-theme-toggle-btn';
            btn.setAttribute('aria-label', 'Cambiar tema claro u oscuro');
            const syncIcon = () => {
                const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                btn.innerHTML = isDark
                    ? '<i class="fa-solid fa-sun"></i>'
                    : '<i class="fa-solid fa-moon"></i>';
                btn.title = isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
            };
            syncIcon();
            btn.addEventListener('click', () => {
                const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                if (isDark) {
                    document.documentElement.removeAttribute('data-theme');
                    try { localStorage.setItem('cudi_theme', 'light'); } catch (_) {}
                } else {
                    document.documentElement.setAttribute('data-theme', 'dark');
                    try { localStorage.setItem('cudi_theme', 'dark'); } catch (_) {}
                }
                syncIcon();
                trackCudiEvent('cudi_theme_toggle', { next_theme: isDark ? 'light' : 'dark' });
            });
            const cartBtn = navRight.querySelector('.cart-trigger-island');
            if (cartBtn) navRight.insertBefore(btn, cartBtn);
            else navRight.appendChild(btn);
        }
    }

    /* ------------------------------------------------------------------------
       5. CÁPSULA MÓVIL INFERIOR ESTILO ONE UI (<= 720px)
       ------------------------------------------------------------------------ */
    function initMobileThumbBar() {
        if (isProtectedSimulatorPage()) return;
        if (document.getElementById('cudi-mobile-thumb-bar')) return;

        document.body.classList.add('has-cudi-thumb-bar');

        const nav = document.createElement('nav');
        nav.id = 'cudi-mobile-thumb-bar';
        nav.className = 'cudi-mobile-thumb-bar';
        nav.setAttribute('aria-label', 'Accesos rápidos móviles CUDI');
        nav.innerHTML = `
            <a class="cudi-thumb-btn primary" href="simulador-gemelo-digital-telemetria.html" data-thumb-action="demo">
                <i class="fa-solid fa-mobile-screen-button" aria-hidden="true"></i>
                <span>Demo</span>
            </a>
            <button type="button" class="cudi-thumb-btn" data-thumb-action="search" aria-label="Abrir buscador Spotlight">
                <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                <span>Buscar</span>
            </button>
            <button type="button" class="cudi-thumb-btn" data-thumb-action="ai" aria-label="Abrir asistente CUDI IA">
                <i class="fa-solid fa-sparkles" aria-hidden="true"></i>
                <span>IA</span>
            </button>
            <button type="button" class="cudi-thumb-btn" data-thumb-action="cart" aria-label="Abrir carrito">
                <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>
                <span>Carrito</span>
                <span class="cudi-thumb-badge" id="cudi-thumb-cart-badge" data-count="0">0</span>
            </button>
        `;
        document.body.appendChild(nav);

        const badge = document.getElementById('cudi-thumb-cart-badge');
        const syncCartBadge = () => {
            if (!badge) return;
            try {
                const items = JSON.parse(localStorage.getItem('cudi_cart') || '[]');
                const count = Array.isArray(items)
                    ? items.reduce((acc, it) => acc + (Number(it.qty || it.quantity || 1) || 1), 0)
                    : 0;
                badge.textContent = String(count);
                badge.setAttribute('data-count', String(count));
            } catch (_) {
                badge.textContent = '0';
                badge.setAttribute('data-count', '0');
            }
        };
        syncCartBadge();
        window.addEventListener('storage', syncCartBadge);
        document.addEventListener('click', () => setTimeout(syncCartBadge, 120), { passive: true });

        nav.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-thumb-action]');
            if (!btn) return;
            const action = btn.getAttribute('data-thumb-action');
            trackCudiEvent('cudi_mobile_bar_click', { action: action });

            if (action === 'search') {
                const backdrop = document.getElementById('cudi-spotlight-backdrop');
                if (backdrop) {
                    backdrop.classList.add('open');
                    const input = document.getElementById('cudi-spotlight-input');
                    if (input) setTimeout(() => input.focus(), 60);
                    trackCudiEvent('cudi_spotlight_open', { source: 'mobile_thumb_bar' });
                }
            } else if (action === 'ai') {
                const trigger = document.querySelector('.cudi-ai-trigger');
                if (trigger) {
                    trigger.click();
                } else if (window.CudiAI && typeof window.CudiAI.toggleChat === 'function') {
                    window.CudiAI.toggleChat();
                }
            } else if (action === 'cart') {
                if (typeof window.toggleCart === 'function') {
                    window.toggleCart();
                } else {
                    const cartBtn = document.querySelector('.cart-trigger-island');
                    if (cartBtn) cartBtn.click();
                }
            }
        });
    }

    /* ------------------------------------------------------------------------
       6. ACCESIBILIDAD GLOBAL ESCAPE PARA MODALES / CARRITO
       ------------------------------------------------------------------------ */
    function initGlobalEscapeClose() {
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            const sideCart = document.querySelector('.side-cart.open, .cart-drawer.open, #side-cart.active');
            if (sideCart && typeof window.toggleCart === 'function') {
                window.toggleCart();
            }
        });
    }

    /* ------------------------------------------------------------------------
       3. SPECULAR CURSOR SPOTLIGHT EN LIQUID GLASS & BENTO CARDS (DESKTOP)
       ------------------------------------------------------------------------ */
    function initBentoSpotlight() {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (window.matchMedia('(pointer: coarse)').matches) return;

        const cards = document.querySelectorAll('.cudi-bento-card, .apple-glass-card, .cudi-liquid-glass');
        cards.forEach(card => {
            let rafId = null;
            card.addEventListener('mousemove', (e) => {
                if (rafId) return;
                rafId = requestAnimationFrame(() => {
                    const rect = card.getBoundingClientRect();
                    card.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
                    card.style.setProperty('--my', (e.clientY - rect.top) + 'px');
                    rafId = null;
                });
            }, { passive: true });
        });
    }

    /* ------------------------------------------------------------------------
       4. REVELADO SUAVE POR SCROLL (INTERSECTION OBSERVER)
       ------------------------------------------------------------------------ */
    function initScrollReveal() {
        const els = document.querySelectorAll('.cudi-reveal');
        if (!els.length) return;

        if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            els.forEach(el => el.classList.add('in-view'));
            return;
        }

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('in-view');
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

        els.forEach(el => observer.observe(el));
    }

    function boot() {
        initAmbientCanvasAndTheme();
        initSpotlightSearch();
        initStickyProductBuyBar();
        initMobileThumbBar();
        initGlobalEscapeClose();
        initBentoSpotlight();
        initScrollReveal();
        trackCudiEvent('cudi_page_view');
        initCudiEnterpriseTracking();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
