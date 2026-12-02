/*
 * Motor de búsqueda del portal de normativa.
 * - Sin dependencias; funciona abriendo index.html directamente (file://).
 * - Normaliza tildes y mayúsculas; los códigos se comparan sin guiones, espacios ni ceros a la izquierda
 *   (por ejemplo "trm 15", "EH-TRM-015" y "ehtrm015" encuentran la misma norma).
 * - Búsqueda AND por términos, frases entre comillas y ranking por campo.
 */
(function (global) {
  'use strict';

  var ACCENTS = /[̀-ͯ]/g;
  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(ACCENTS, '')
      .toLowerCase()
      .replace(/[ɸøØ]/g, 'o')
      .replace(/\s+/g, ' ')
      .trim();
  }
  /** Clave compacta de un código: letras y números sin separadores ni ceros iniciales. */
  function codeKey(s) {
    var parts = norm(s).match(/[a-z]+|\d+/g) || [];
    return parts.map(function (p) { return /^\d+$/.test(p) ? String(parseInt(p, 10)) : p; }).join('');
  }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function parseQuery(q) {
    var phrases = [], rest = String(q || '');
    rest = rest.replace(/"([^"]+)"/g, function (_, p) { phrases.push(norm(p)); return ' '; });
    var terms = norm(rest).split(' ').filter(function (t) { return t.length > 0; });
    // Términos muy cortos sin dígitos (de, la, en…) no filtran.
    var STOP = { de: 1, la: 1, el: 1, en: 1, y: 1, a: 1, para: 1, con: 1, del: 1, los: 1, las: 1, o: 1, por: 1 };
    terms = terms.filter(function (t) { return !STOP[t]; });
    return { raw: String(q || '').trim(), terms: terms.concat(phrases), key: codeKey(q) };
  }

  function Index(docs) {
    this.docs = docs;
    this.textLoaded = false;
    docs.forEach(function (d, i) {
      d._i = i;
      var codes = [d.codigo, d.codigoRotulo, d.codigoIndiceNTC];
      (d.hojas || []).forEach(function (h) { codes.push(h.codigo); });
      d._codes = codes.filter(Boolean).map(codeKey).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
      var titles = [d.nombre, d.tituloRotulo, d.nombreIndiceNTC];
      (d.hojas || []).forEach(function (h) { titles.push(h.titulo); });
      d._main = norm(titles.filter(Boolean).join(' · '));
      d._codeTxt = norm(codes.filter(Boolean).join(' '));
      d._ctx = norm([d.capitulo, d.capituloNombre, d.nivel, d.seccion, d.tipo, d.tema, d.subgrupo, d.fuente, d.indice, d.capituloNTC].filter(Boolean).join(' · '));
      d._txt = '';
    });
  }

  Index.prototype.attachTexts = function (map) {
    this.docs.forEach(function (d) { d._raw = map[d.id] || ''; d._txt = norm(d._raw); });
    this.textLoaded = true;
  };

  function wordStart(hay, t) {
    var i = hay.indexOf(t);
    while (i !== -1) {
      if (i === 0 || /[^a-z0-9]/.test(hay.charAt(i - 1))) return true;
      i = hay.indexOf(t, i + 1);
    }
    return false;
  }

  /** Devuelve [{doc, score, inText}] para la consulta. */
  Index.prototype.search = function (q, opts) {
    opts = opts || {};
    var pq = parseQuery(q);
    var out = [];
    if (!pq.terms.length && !pq.key) {
      this.docs.forEach(function (d) { out.push({ doc: d, score: 0, inText: false }); });
      return { hits: out, query: pq };
    }
    var useText = opts.fullText && this.textLoaded;
    var keyLooksLikeCode = /\d/.test(pq.key) && /[a-z]/.test(pq.key) && pq.key.length >= 3;
    this.docs.forEach(function (d) {
      var score = 0, inText = false, ok = true, textOnly = 0;
      // Coincidencia de código completo
      if (pq.key) {
        for (var c = 0; c < d._codes.length; c++) {
          var k = d._codes[c];
          if (k === pq.key || k === 'eh' + pq.key) { score += 1000; break; }
          if (keyLooksLikeCode && (k.indexOf(pq.key) === 0 || k.indexOf('eh' + pq.key) === 0)) { score += 450; break; }
          if (keyLooksLikeCode && k.indexOf(pq.key) > 0) { score += 220; break; }
        }
      }
      var codeHit = score > 0;
      for (var t = 0; t < pq.terms.length; t++) {
        var term = pq.terms[t], s = 0, tk = codeKey(term);
        if (d._main.indexOf(term) !== -1) s += wordStart(d._main, term) ? 40 : 22;
        if (d._codeTxt.indexOf(term) !== -1 || (tk.length >= 2 && /\d/.test(tk) && d._codes.some(function (k) { return k.indexOf(tk) !== -1; }))) s += 35;
        if (d._ctx.indexOf(term) !== -1) s += 10;
        if (!s && useText && d._txt.indexOf(term) !== -1) { s += 4; inText = true; textOnly++; }
        else if (useText && d._txt.indexOf(term) !== -1) s += 1;
        if (!s) { ok = false; break; }
        score += s;
      }
      if (codeHit && !ok) { ok = true; }
      if (ok && pq.terms.length > 1 && !textOnly) score += 60;
      if (ok && score > 0) {
        if (d.tipo && d.tipo.indexOf('Ítem listado') === 0) score -= 2;
        out.push({ doc: d, score: score, inText: inText });
      }
    });
    return { hits: out, query: pq };
  };

  /** Resalta los términos en un texto ya escapado. */
  function highlight(htmlSafe, terms) {
    if (!terms || !terms.length) return htmlSafe;
    // Construye un patrón tolerante a tildes: cada letra admite su variante acentuada.
    var map = { a: '[aáàä]', e: '[eéèë]', i: '[iíìï]', o: '[oóòöøɸ]', u: '[uúùü]', n: '[nñ]' };
    var pats = terms.filter(function (t) { return t.length > 1; }).map(function (t) {
      return t.split('').map(function (ch) { return map[ch] || escapeRe(ch); }).join('');
    });
    if (!pats.length) return htmlSafe;
    var re = new RegExp('(' + pats.join('|') + ')', 'gi');
    return htmlSafe.split(/(<[^>]+>)/).map(function (part) {
      return part.charAt(0) === '<' ? part : part.replace(re, '<mark>$1</mark>');
    }).join('');
  }

  /** Fragmento de texto alrededor del primer término encontrado en el contenido. */
  function snippet(raw, terms, len) {
    if (!raw) return '';
    len = len || 180;
    var n = norm(raw);
    var pos = -1;
    for (var i = 0; i < terms.length && pos < 0; i++) pos = n.indexOf(terms[i]);
    if (pos < 0) return '';
    // norm() puede acortar espacios; aproximamos la posición en el texto original.
    var start = Math.max(0, pos - 60);
    var s = raw.replace(/\s+/g, ' ').substr(start, len);
    return (start > 0 ? '… ' : '') + s + '…';
  }

  global.EHSearch = { Index: Index, norm: norm, codeKey: codeKey, highlight: highlight, snippet: snippet, parseQuery: parseQuery };
})(window);
