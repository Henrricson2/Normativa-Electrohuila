/*
 * Portal de consulta de Normas Técnicas para Construcción — Electrohuila S.A. E.S.P.
 * Aplicación de una sola página sin servidor: rutas con hash (#/, #/explorar, #/norma/<id>, #/acerca).
 * Datos: data/normas.js (catálogo) y data/textos.js (texto completo, carga diferida).
 */
(function () {
  'use strict';

  var DATA = window.EH_NORMAS || { normas: [], fuente: {} };
  var DOCS = DATA.normas;
  var S = window.EHSearch;
  var index = new S.Index(DOCS);
  var BYID = {};
  DOCS.forEach(function (d) { BYID[d.id] = d; });

  var PAGE = 40;
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------------- Facetas ---------------- */
  function chapLabel(d) { return d.capitulo ? d.capitulo + ' · ' + d.capituloNombre : d.capituloNombre; }
  var FACETS = [
    { key: 'cap', label: 'Capítulo', get: chapLabel, open: true, order: 'doc' },
    { key: 'niv', label: 'Nivel de tensión', get: function (d) { return d.nivel; }, open: true, order: 'doc' },
    { key: 'tipo', label: 'Tipo de documento', get: function (d) { return d.tipo; }, open: true },
    { key: 'sec', label: 'Sección', get: function (d) { return d.seccion; }, open: true, search: true, order: 'alpha' },
    { key: 'idx', label: 'Índice de contenido', get: function (d) { return d.indice; }, search: true, order: 'doc' },
    { key: 'tema', label: 'Tema (puesta a tierra)', get: function (d) { return d.tema; }, order: 'doc' },
    { key: 'sub', label: 'Agrupación en índice', get: function (d) { return d.subgrupo; } },
    { key: 'fecha', label: 'Fecha de aprobación', get: function (d) { return d.fecha; } }
  ];
  var FMAP = {}; FACETS.forEach(function (f) { FMAP[f.key] = f; });

  /* ---------------- Estado ---------------- */
  var state = { q: '', f: {}, sort: 'rel', view: 'list', page: 1, fullText: true };
  try {
    var saved = JSON.parse(localStorage.getItem('eh-pref') || '{}');
    if (saved.view) state.view = saved.view;
    if (typeof saved.fullText === 'boolean') state.fullText = saved.fullText;
  } catch (e) { /* almacenamiento no disponible */ }
  function savePrefs() { try { localStorage.setItem('eh-pref', JSON.stringify({ view: state.view, fullText: state.fullText })); } catch (e) { } }

  function stateToHash() {
    var p = [];
    if (state.q) p.push('q=' + encodeURIComponent(state.q));
    Object.keys(state.f).forEach(function (k) { state.f[k].forEach(function (v) { p.push(k + '=' + encodeURIComponent(v)); }); });
    if (state.sort !== 'rel') p.push('orden=' + state.sort);
    return '#/' + (p.length ? '?' + p.join('&') : '');
  }
  function hashToState(qs) {
    state.q = ''; state.f = {}; state.sort = 'rel'; state.page = 1;
    (qs || '').split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('='), k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
      if (k === 'q') state.q = v;
      else if (k === 'orden') state.sort = v;
      else if (FMAP[k]) (state.f[k] = state.f[k] || []).push(v);
    });
  }
  var silentHash = false;
  function pushState() {
    var h = stateToHash();
    if (location.hash !== h) { silentHash = true; history.replaceState(null, '', h); silentHash = false; }
  }

  /* ---------------- Carga diferida del texto completo ---------------- */
  var textPromise = null;
  function loadTexts() {
    if (textPromise) return textPromise;
    textPromise = new Promise(function (resolve) {
      if (window.EH_TEXTOS) { index.attachTexts(window.EH_TEXTOS); return resolve(); }
      var s = document.createElement('script');
      s.src = 'data/textos.js';
      s.onload = function () { index.attachTexts(window.EH_TEXTOS || {}); resolve(); };
      s.onerror = function () { resolve(); };
      document.body.appendChild(s);
    });
    return textPromise;
  }

  /* ---------------- Búsqueda + filtros ---------------- */
  function compute() {
    var res = index.search(state.q, { fullText: state.fullText });
    var hits = res.hits;
    function passes(d, skip) {
      for (var k in state.f) {
        if (k === skip || !state.f[k].length) continue;
        if (state.f[k].indexOf(FMAP[k].get(d) || '') === -1) return false;
      }
      return true;
    }
    var filtered = hits.filter(function (h) { return passes(h.doc); });
    var counts = {};
    FACETS.forEach(function (f) {
      var c = {};
      hits.forEach(function (h) { if (passes(h.doc, f.key)) { var v = f.get(h.doc); if (v) c[v] = (c[v] || 0) + 1; } });
      counts[f.key] = c;
    });
    var cmp = {
      rel: function (a, b) { return (b.score - a.score) || (a.doc._i - b.doc._i); },
      doc: function (a, b) { return a.doc._i - b.doc._i; },
      code: function (a, b) { return a.doc.codigo.localeCompare(b.doc.codigo, 'es', { numeric: true }); },
      name: function (a, b) { return (a.doc.nombre || '').localeCompare(b.doc.nombre || '', 'es'); }
    }[state.q || state.sort !== 'rel' ? state.sort : 'doc'] ;
    filtered.sort(cmp || function (a, b) { return a.doc._i - b.doc._i; });
    return { hits: filtered, counts: counts, query: res.query, total: hits.length };
  }

  /* ---------------- Render: facetas ---------------- */
  var facetQuery = {};
  var facetOpen = {};
  function allValues(f) {
    var seen = {}, arr = [];
    DOCS.forEach(function (d) { var v = f.get(d); if (v && !seen[v]) { seen[v] = 1; arr.push(v); } });
    if (f.order === 'alpha') arr.sort(function (a, b) { return a.localeCompare(b, 'es'); });
    else if (f.order !== 'doc') arr.sort(function (a, b) { return (FCOUNT[f.key][b] || 0) - (FCOUNT[f.key][a] || 0); });
    return arr;
  }
  var FCOUNT = {};
  FACETS.forEach(function (f) { var c = {}; DOCS.forEach(function (d) { var v = f.get(d); if (v) c[v] = (c[v] || 0) + 1; }); FCOUNT[f.key] = c; });
  var FVALUES = {}; FACETS.forEach(function (f) { FVALUES[f.key] = allValues(f); });

  function renderFacets(counts) {
    var box = $('#facetBox');
    var html = FACETS.map(function (f) {
      var vals = FVALUES[f.key];
      if (vals.length < 2) return '';
      var sel = state.f[f.key] || [];
      var fq = S.norm(facetQuery[f.key] || '');
      var shown = vals.filter(function (v) { return !fq || S.norm(v).indexOf(fq) !== -1; });
      var limit = facetOpen[f.key + ':all'] ? Infinity : 10;
      var opts = shown.slice(0, limit).map(function (v) {
        var n = counts[f.key][v] || 0, on = sel.indexOf(v) !== -1;
        return '<label class="opt' + (n || on ? '' : ' is-zero') + '"><input type="checkbox" data-f="' + f.key + '" value="' + esc(v) + '"' + (on ? ' checked' : '') + '><span>' + esc(v) + '</span><em>' + n + '</em></label>';
      }).join('');
      var more = shown.length > 10 ? '<button type="button" class="link facet__more" data-more="' + f.key + '">' + (facetOpen[f.key + ':all'] ? 'Ver menos' : 'Ver todas (' + shown.length + ')') + '</button>' : '';
      var open = facetOpen[f.key] != null ? facetOpen[f.key] : (f.open || sel.length > 0);
      var search = f.search ? '<input class="facet__search" type="search" id="fs-' + f.key + '" data-fs="' + f.key + '" placeholder="Filtrar ' + esc(f.label.toLowerCase()) + '…" value="' + esc(facetQuery[f.key] || '') + '">' : '';
      return '<details class="facet" data-facet="' + f.key + '"' + (open ? ' open' : '') + '><summary>' + esc(f.label) + (sel.length ? ' · ' + sel.length : '') + '</summary>' + search + '<div class="facet__list">' + opts + '</div>' + more + '</details>';
    }).join('');
    var focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.fs;
    var caret = focused ? document.activeElement.selectionStart : 0;
    box.innerHTML = html;
    if (focused) { var el = $('#fs-' + focused); if (el) { el.focus(); el.setSelectionRange(caret, caret); } }
    var n = Object.keys(state.f).reduce(function (a, k) { return a + state.f[k].length; }, 0);
    var badge = $('#filterCount'); badge.hidden = !n; badge.textContent = n;
    $('#activeFilters').innerHTML = Object.keys(state.f).map(function (k) {
      return state.f[k].map(function (v) { return '<button type="button" class="pill" data-rm="' + k + '" data-v="' + esc(v) + '"><b>' + esc(FMAP[k].label) + ':</b> ' + esc(v) + ' <i aria-hidden="true">×</i><span class="sr-only">Quitar filtro</span></button>'; }).join('');
    }).join('');
  }

  /* ---------------- Render: resultados ---------------- */
  function tipoClass(t) {
    if (!t) return '';
    if (t.indexOf('Plano') === 0) return 'tag--plano';
    if (t.indexOf('Norma') === 0) return 'tag--texto';
    if (t.indexOf('Índice') === 0) return 'tag--indice';
    return 'tag--solo';
  }
  function tipoShort(t) {
    if (!t) return '';
    if (t.indexOf('Plano') === 0) return 'Plano / estructura';
    if (t.indexOf('Norma') === 0) return 'Norma (texto)';
    if (t.indexOf('Índice') === 0) return 'Índice de contenido';
    return 'Solo en índice';
  }
  function pages(d) { return d.pIni === d.pFin ? 'Pág. ' + d.pIni : 'Págs. ' + d.pIni + '–' + d.pFin; }
  function thumb(d) {
    if (d.soloIndice) return '<div class="card__thumb card__thumb--idx">Listado en<br>' + esc(d.indice) + '</div>';
    return '<div class="card__thumb"><img loading="lazy" src="' + ((window.EH_THUMBS || {})[d.id] || '') + '" alt=""></div>';
  }
  function crumbs(d) {
    var c = [d.capitulo || null, d.nivel, d.seccion].filter(Boolean);
    if (!c.length) c = [d.capituloNombre];
    return '<ul class="crumbs">' + c.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  }

  var last = null;
  function renderResults() {
    var r = compute(); last = r;
    renderFacets(r.counts);
    var terms = r.query.terms;
    var n = r.hits.length;
    $('#count').innerHTML = '<strong>' + n.toLocaleString('es-CO') + '</strong> ' + (n === 1 ? 'resultado' : 'resultados') +
      (state.q ? ' para «' + esc(state.q) + '»' : '') + (state.q && state.fullText && !index.textLoaded ? ' · cargando contenido…' : '');
    var list = $('#list');
    list.classList.toggle('is-grid', state.view === 'grid');
    $$('.seg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === state.view)); });
    $('#sort').value = state.sort;
    if (!n) {
      list.innerHTML = '<li class="empty"><h3>No hay normas que coincidan</h3><p>Revise la ortografía, use menos palabras o quite algún filtro. Puede buscar por código (por ejemplo <code>EH-RSS-040</code>) o por palabras del nombre.</p></li>';
      $('#pager').innerHTML = ''; return;
    }
    var slice = r.hits.slice(0, state.page * PAGE);
    list.innerHTML = slice.map(function (h) {
      var d = h.doc;
      var alt = '';
      if (d.tituloRotulo && S.norm(d.tituloRotulo) !== S.norm(d.nombre)) alt += '<p class="card__alt"><b>Rótulo:</b> ' + S.highlight(esc(d.tituloRotulo), terms) + '</p>';
      var codeAlt = d.codigoRotulo && S.codeKey(d.codigoRotulo) !== S.codeKey(d.codigo) ? ' <span class="muted mono" title="Código en el rótulo">(' + S.highlight(esc(d.codigoRotulo), terms) + ')</span>' : '';
      var snip = h.inText && terms.length ? '<p class="snippet">' + S.highlight(esc(S.snippet(d._raw, terms)), terms) + '</p>' : '';
      var meta = [pages(d)];
      if (d.hojas && d.hojas.length) meta.push(d.hojas.length + (d.hojas.length === 1 ? ' hoja' : ' hojas'));
      if (d.fecha) meta.push('Aprobación ' + d.fecha);
      if (d.indice && !d.soloIndice && d.tipo.indexOf('Índice') !== 0) meta.push('Índice ' + d.indice + (d.item ? ' · ítem ' + d.item : ''));
      return '<li class="card">' + thumb(d) +
        '<div class="card__body">' +
        '<div class="card__top"><span class="code">' + S.highlight(esc(d.codigo), terms) + '</span>' + codeAlt + '<span class="tag ' + tipoClass(d.tipo) + '">' + tipoShort(d.tipo) + '</span>' + (d.nivel ? '<span class="tag tag--nivel">' + esc(d.nivel) + '</span>' : '') + '</div>' +
        '<h3 class="card__title"><a href="#/norma/' + encodeURIComponent(d.id) + '">' + S.highlight(esc(d.nombre), terms) + '</a></h3>' +
        alt + crumbs(d) + snip +
        '<div class="card__meta">' + meta.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</div>' +
        '</div></li>';
    }).join('');
    $('#pager').innerHTML = slice.length < n ? '<button type="button" class="btn btn--ghost" id="more">Mostrar más (' + (n - slice.length) + ' restantes)</button>' : '';
  }

  /* ---------------- Render: detalle ---------------- */
  function kv(label, val) { return val ? '<dt>' + esc(label) + '</dt><dd>' + val + '</dd>' : ''; }
  function renderDetail(id) {
    var d = BYID[id];
    var box = $('#detail');
    if (!d) { box.innerHTML = '<a class="back" href="#/">← Volver a la búsqueda</a><div class="empty"><h3>Norma no encontrada</h3><p>El enlace no corresponde a ninguna norma del catálogo.</p></div>'; return; }
    document.title = d.codigo + ' · Normativa Técnica Electrohuila';
    var pdf = d.soloIndice ? null : 'docs/' + encodeURIComponent(d.id) + '.pdf';
    var idxDoc = d.indice ? DOCS.filter(function (x) { return x.tipo.indexOf('Índice') === 0 && x.codigo === d.indice; })[0] : null;
    var related = DOCS.filter(function (x) { return x !== d && x.seccion && x.seccion === d.seccion && x.nivel === d.nivel && x.capitulo === d.capitulo; });
    var info =
      '<dl class="kv">' +
      kv('Código', '<span class="mono">' + esc(d.codigo) + '</span>') +
      (d.codigoRotulo && d.codigoRotulo !== d.codigo ? kv('Código en el rótulo', '<span class="mono">' + esc(d.codigoRotulo) + '</span>') : '') +
      kv(d.indice && d.item ? 'Descripción en el índice' : 'Nombre', esc(d.nombre)) +
      (d.tituloRotulo && d.tituloRotulo !== d.nombre ? kv('Título en el rótulo', esc(d.tituloRotulo)) : '') +
      kv('Tipo de documento', esc(d.tipo)) +
      kv('Capítulo', esc(chapLabel(d))) +
      kv('Nivel de tensión', esc(d.nivel)) +
      kv('Sección', esc(d.seccion)) +
      kv('Índice de contenido', idxDoc ? '<a href="#/norma/' + encodeURIComponent(idxDoc.id) + '" class="mono">' + esc(d.indice) + '</a>' + (d.item ? ' · ítem ' + d.item : '') : (d.indice ? esc(d.indice) : '')) +
      kv('Agrupación en índice', esc(d.subgrupo)) +
      kv('Tema', esc(d.tema)) +
      (d.nombreIndiceNTC && d.nombreIndiceNTC !== d.nombre ? kv('Nombre en EH-NTC-001', esc(d.nombreIndiceNTC) + (d.codigoIndiceNTC ? ' <span class="mono muted">(' + esc(d.codigoIndiceNTC) + (d.itemNTC ? ', ítem ' + esc(d.itemNTC) : '') + ')</span>' : '')) : '') +
      kv('Capítulo según EH-NTC-001', esc(d.capituloNTC)) +
      kv('Fuente', esc(d.fuente)) +
      '</dl>';
    var aprob = d.fecha ? '<dl class="kv">' + kv('Elaboró', esc(d.elaboro)) + kv('Revisó', esc(d.reviso)) + kv('Aprobó', esc(d.aprobo)) + kv('Fecha de aprobación', esc(d.fecha)) + kv('Ubicación en el documento', pages(d) + ' de ' + (DATA.fuente.paginas || '')) + '</dl>' : '';
    var sheets = (d.hojas || []).map(function (h, i) {
      return '<li><button type="button" data-sheet="' + (i + 1) + '"' + (i === 0 ? ' aria-current="true"' : '') + '>Pág. ' + h.p + '</button><span>' + esc(h.titulo || '—') + '</span><small>' + esc([h.codigo, h.hoja ? 'Página ' + h.hoja : ''].filter(Boolean).join(' · ')) + '</small></li>';
    }).join('');
    box.innerHTML =
      '<a class="back" href="' + (lastSearchHash || '#/') + '">← Volver a los resultados</a>' +
      '<div class="detail">' +
      '<div class="detail__info">' +
      '<div class="detail__head">' +
      '<div class="detail__code"><span class="code">' + esc(d.codigo) + '</span><button type="button" class="copy" data-copy="' + esc(d.codigo) + '">Copiar código</button><span class="tag ' + tipoClass(d.tipo) + '">' + tipoShort(d.tipo) + '</span></div>' +
      '<h1>' + esc(d.nombre) + '</h1>' + crumbs(d) +
      '</div>' +
      '<div class="actions">' +
      (pdf ? '<a class="btn btn--primary" href="' + pdf + '" target="_blank" rel="noopener">Abrir PDF de la norma</a><a class="btn btn--ghost" href="' + pdf + '" download>Descargar</a>' : '') +
      (d.soloIndice && idxDoc ? '<a class="btn btn--primary" href="#/norma/' + encodeURIComponent(idxDoc.id) + '">Ver índice ' + esc(idxDoc.codigo) + '</a>' : '') +
      '</div>' +
      (d.soloIndice ? '<p class="note">Este ítem figura en el índice ' + esc(d.indice) + ' (página ' + d.pIni + ' del documento), pero el documento original no incluye hojas con este plano.</p>' : '') +
      '<section class="panel"><h2>Identificación</h2>' + info + '</section>' +
      (aprob ? '<section class="panel"><h2>Rótulo y aprobación</h2>' + aprob + '</section>' : '') +
      (sheets ? '<section class="panel"><h2>Hojas (' + d.hojas.length + ')</h2><ol class="sheets">' + sheets + '</ol></section>' : '') +
      (related.length ? '<section class="panel"><h2>Misma sección (' + related.length + ')</h2><div class="related">' + related.slice(0, 40).map(function (x) {
        return '<a href="#/norma/' + encodeURIComponent(x.id) + '"><span class="code">' + esc(x.codigo) + '</span><span>' + esc(x.nombre) + '</span></a>';
      }).join('') + '</div></section>' : '') +
      '</div>' +
      (pdf ? '<div class="viewer"><div class="viewer__bar"><span id="viewerLabel">Hoja 1 · página ' + d.pIni + ' del documento</span><a href="' + pdf + '" target="_blank" rel="noopener">Pantalla completa ↗</a></div><iframe id="pdfFrame" title="Vista del PDF de ' + esc(d.codigo) + '" src="' + pdf + '#page=1&view=FitH"></iframe>' +
        '<a class="viewer__mobile" href="' + pdf + '" target="_blank" rel="noopener">' +
          ((window.EH_THUMBS || {})[d.id] ? '<img src="' + window.EH_THUMBS[d.id] + '" alt="">' : '') +
          '<span class="btn btn--primary">Abrir PDF (' + d.hojas.length + (d.hojas.length === 1 ? ' hoja' : ' hojas') + ')</span>' +
        '</a></div>' : '') +
      '</div>';
    window.scrollTo(0, 0);
  }

  /* ---------------- Render: explorar ---------------- */
  function renderTree() {
    var chaps = [];
    DOCS.forEach(function (d) {
      var k = chapLabel(d);
      var c = chaps.filter(function (x) { return x.k === k; })[0];
      if (!c) { c = { k: k, num: d.capitulo, name: d.capituloNombre, n: 0, lv: [] }; chaps.push(c); }
      c.n++;
      var lk = d.nivel || 'General';
      var l = c.lv.filter(function (x) { return x.k === lk; })[0];
      if (!l) { l = { k: lk, real: d.nivel, secs: [] }; c.lv.push(l); }
      var sk = d.seccion || '(sin sección) ' + tipoShort(d.tipo);
      var s = l.secs.filter(function (x) { return x.k === sk; })[0];
      if (!s) { s = { k: sk, sec: d.seccion, tipo: d.seccion ? null : d.tipo, n: 0, idx: d.indice || null }; l.secs.push(s); }
      s.n++; if (!s.idx && d.indice) s.idx = d.indice;
    });
    $('#tree').innerHTML = chaps.map(function (c, ci) {
      return '<details class="chap"' + (ci < 3 ? ' open' : '') + '><summary><span class="chap__num">' + esc(c.num || 'Introducción') + '</span><span class="chap__name">' + esc(c.name) + '</span><span class="chap__count">' + c.n + (c.n === 1 ? ' registro' : ' registros') + '</span></summary><div class="chap__body">' +
        c.lv.map(function (l) {
          return '<div class="lvl"><h3>' + esc(l.real || 'Documentos generales') + '</h3><div class="secs">' + l.secs.map(function (s) {
            var p = ['cap=' + encodeURIComponent(c.k)];
            if (l.real) p.push('niv=' + encodeURIComponent(l.real));
            if (s.sec) p.push('sec=' + encodeURIComponent(s.sec)); else p.push('tipo=' + encodeURIComponent(s.tipo));
            return '<a class="sec" href="#/?' + p.join('&') + '&orden=doc"><strong>' + esc(s.sec || tipoShort(s.tipo)) + '</strong><span>' + s.n + (s.n === 1 ? ' registro' : ' registros') + (s.idx && s.sec ? ' · <span class="code">' + esc(s.idx) + '</span>' : '') + '</span></a>';
          }).join('') + '</div></div>';
        }).join('') + '</div></details>';
    }).join('');
  }

  /* ---------------- Estadísticas y accesos rápidos ---------------- */
  function renderStats() {
    var c = function (fn) { return DOCS.filter(fn).length; };
    var st = [
      [c(function (d) { return d.tipo.indexOf('Plano') === 0; }), 'planos y estructuras'],
      [c(function (d) { return d.tipo.indexOf('Norma') === 0; }), 'normas de texto'],
      [c(function (d) { return d.tipo.indexOf('Índice') === 0; }), 'índices de contenido'],
      [DATA.fuente.paginas || 0, 'páginas indexadas']
    ];
    $('#stats').innerHTML = st.map(function (s) { return '<div><dt>' + s[1] + '</dt><dd>' + s[0].toLocaleString('es-CO') + '</dd></div>'; }).join('');
    var quick = [['Puesta a tierra', 'cap', 'CAPÍTULO 3 · SISTEMA DE PUESTA A TIERRA'], ['Redes compactas', 'sec', 'REDES COMPACTAS'], ['Retenidas', 'q', 'retenida'], ['Medida indirecta', 'q', 'medida indirecta'], ['Cámaras de inspección', 'sec', 'CÁMARAS DE INSPECCIÓN']];
    $('#quick').innerHTML = quick.map(function (x) { return '<button type="button" class="chip" data-qk="' + x[1] + '" data-qv="' + esc(x[2]) + '">' + esc(x[0]) + '</button>'; }).join('');
    $('#srcName').textContent = DATA.fuente.archivo || '';
    $('#footSrc').textContent = 'Fuente: ' + (DATA.fuente.archivo || '') + ' · ' + (DATA.fuente.paginas || '') + ' páginas';
  }

  /* ---------------- Router ---------------- */
  var lastSearchHash = '#/';
  function route() {
    if (silentHash) return;
    var h = location.hash || '#/';
    var m;
    var view = 'buscar';
    if ((m = h.match(/^#\/norma\/(.+)$/))) view = 'norma';
    else if (h.indexOf('#/explorar') === 0) view = 'explorar';
    else if (h.indexOf('#/acerca') === 0) view = 'acerca';
    ['buscar', 'explorar', 'norma', 'acerca'].forEach(function (v) { $('#view-' + v).hidden = v !== view; });
    $$('.nav a').forEach(function (a) { if (a.dataset.nav === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#hero').hidden = view === 'norma';
    document.body.setAttribute('data-view', view);
    if (view !== 'norma') document.title = 'Normativa Técnica Electrohuila';
    if (view === 'buscar') {
      var qs = h.indexOf('?') !== -1 ? h.slice(h.indexOf('?') + 1) : '';
      hashToState(qs);
      $('#q').value = state.q;
      lastSearchHash = h;
      renderResults();
      if (state.q && state.fullText && !index.textLoaded) loadTexts().then(renderResults);
    } else if (view === 'norma') renderDetail(decodeURIComponent(m[1]));
    else if (view === 'explorar') renderTree();
  }

  /* ---------------- Eventos ---------------- */
  function go() { state.page = 1; pushState(); lastSearchHash = location.hash || '#/'; renderResults(); }
  var debounce;
  $('#q').addEventListener('input', function (e) {
    clearTimeout(debounce);
    debounce = setTimeout(function () {
      state.q = e.target.value.trim();
      if (location.hash.indexOf('#/norma') === 0 || location.hash.indexOf('#/explorar') === 0 || location.hash.indexOf('#/acerca') === 0) { location.hash = stateToHash(); return; }
      if (state.q && state.fullText && !index.textLoaded) loadTexts().then(renderResults);
      go();
    }, 140);
  });
  $('#searchForm').addEventListener('submit', function (e) {
    e.preventDefault();
    state.q = $('#q').value.trim(); state.page = 1;
    location.hash = stateToHash();
    route();
    var r = $('#view-buscar'); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#fullText').checked = state.fullText;
  $('#fullText').addEventListener('change', function (e) {
    state.fullText = e.target.checked; savePrefs();
    if (state.fullText) loadTexts().then(renderResults); else renderResults();
  });
  $('#sort').addEventListener('change', function (e) { state.sort = e.target.value; go(); });
  $$('.seg button').forEach(function (b) { b.addEventListener('click', function () { state.view = b.dataset.view; savePrefs(); renderResults(); }); });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.f) {
      var k = t.dataset.f, arr = state.f[k] = state.f[k] || [];
      if (t.checked) { if (arr.indexOf(t.value) === -1) arr.push(t.value); }
      else state.f[k] = arr.filter(function (v) { return v !== t.value; });
      if (!state.f[k].length) delete state.f[k];
      go();
    }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.fs) { facetQuery[t.dataset.fs] = t.value; renderFacets(last ? last.counts : compute().counts); }
  });
  document.addEventListener('toggle', function (e) {
    var t = e.target; if (t.classList && t.classList.contains('facet')) facetOpen[t.dataset.facet] = t.open;
  }, true);
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button, a') : null;
    if (!t) return;
    if (t.dataset.more) { facetOpen[t.dataset.more + ':all'] = !facetOpen[t.dataset.more + ':all']; renderFacets(last.counts); }
    else if (t.dataset.rm) { var k = t.dataset.rm; state.f[k] = (state.f[k] || []).filter(function (v) { return v !== t.dataset.v; }); if (!state.f[k].length) delete state.f[k]; go(); }
    else if (t.id === 'clearAll') { state.f = {}; go(); }
    else if (t.id === 'more') { state.page++; renderResults(); }
    else if (t.dataset.qk) {
      state.f = {}; state.q = '';
      if (t.dataset.qk === 'q') state.q = t.dataset.qv; else state.f[t.dataset.qk] = [t.dataset.qv];
      state.sort = t.dataset.qk === 'q' ? 'rel' : 'doc';
      location.hash = stateToHash();
    }
    else if (t.dataset.copy) {
      var txt = t.dataset.copy;
      var done = function () { toast('Código copiado: ' + txt); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); done(); });
      else { fallbackCopy(txt); done(); }
    }
    else if (t.dataset.sheet) {
      var f = $('#pdfFrame'); if (!f) return;
      var base = f.src.split('#')[0];
      f.src = base + '#page=' + t.dataset.sheet + '&view=FitH';
      $$('.sheets button').forEach(function (b) { b.removeAttribute('aria-current'); });
      t.setAttribute('aria-current', 'true');
      var d = BYID[decodeURIComponent(location.hash.replace('#/norma/', ''))];
      if (d) $('#viewerLabel').textContent = 'Hoja ' + t.dataset.sheet + ' · página ' + (d.pIni + Number(t.dataset.sheet) - 1) + ' del documento';
      if (window.innerWidth <= 1080) f.scrollIntoView({ behavior: 'smooth' });
    }
    else if (t.id === 'openFilters') { $('#filters').classList.add('is-open'); }
    else if (t.id === 'closeFilters') { $('#filters').classList.remove('is-open'); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); if (location.hash.indexOf('#/norma') === 0) location.hash = lastSearchHash; $('#q').focus(); }
    if (e.key === 'Escape') $('#filters').classList.remove('is-open');
  });
  function fallbackCopy(txt) {
    var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (err) { } document.body.removeChild(ta);
  }
  var toastT;
  function toast(msg) { var el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 2200); }

  /* Tema claro/oscuro */
  try { var th = localStorage.getItem('eh-theme'); if (th) document.documentElement.setAttribute('data-theme', th); } catch (e) { }
  $('#themeBtn').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('eh-theme', next); } catch (e) { }
  });

  window.addEventListener('hashchange', route);
  renderStats();
  route();
  // Precarga el texto completo cuando el navegador esté libre.
  (window.requestIdleCallback || function (fn) { setTimeout(fn, 800); })(function () { if (state.fullText) loadTexts().then(function () { if (state.q && !$('#view-buscar').hidden) renderResults(); }); });
})();
