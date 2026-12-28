/* BUSCA LINKS: barra fixa que procura em todas as páginas do site. */
(function () {
  "use strict";
  // Dentro de um quadro (iframe) deste mesmo site, a barra da página de fora já basta.
  try { if (window.top !== window && window.top.document.getElementById("bl-barra")) return; } catch (e) {}

  var RAIZ = new URL(".", document.currentScript.src);
  var LIMITE = 100;
  var indice = null, carregando = null;

  // Ignora maiúsculas e acentos: "videos" encontra "VÍDEOS".
  function limpa(s) { return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function decodifica(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function doSite(u) { return u.origin === RAIZ.origin && u.pathname.indexOf(RAIZ.pathname) === 0; }

  function nomeDaPagina(u) {
    var p = decodifica(u.pathname.slice(RAIZ.pathname.length)).split("/").filter(Boolean);
    var arq = p.pop() || "index.html";
    if (/^(index|1 - Copia|1)\.html?$/i.test(arq)) return p.length ? p[p.length - 1] : "Início";
    return arq.replace(/\.html?$/i, "");
  }

  // Lê a página inicial e segue os links para as outras páginas do site.
  function montaIndice() {
    var inicio = new URL("index.html", RAIZ).href;
    var vistas = new Set([inicio]), fila = [inicio], falhas = new Set();
    var links = new Map(), paginas = [];
    var ativos = 0;

    return new Promise(function (pronto) {
      function proximo() {
        if (!fila.length && !ativos) {
          var lista = Array.from(links.values()).filter(function (l) { return !falhas.has(l.url.split("#")[0]); });
          return pronto({ links: lista, paginas: paginas, falhas: falhas.size });
        }
        while (fila.length && ativos < 8) {
          ativos++;
          le(fila.shift()).then(function () { ativos--; proximo(); });
        }
      }
      function le(url) {
        return fetch(url).then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.text();
        }).then(function (html) {
          var doc = new DOMParser().parseFromString(html, "text/html");
          var pagina = nomeDaPagina(new URL(url));
          doc.querySelectorAll("a[href]").forEach(function (a) {
            var href = a.getAttribute("href").trim();
            if (!href || href.charAt(0) === "#") return;
            var u;
            try { u = new URL(href, url); } catch (e) { return; }
            if (!/^https?:$/.test(u.protocol)) return;
            var img = a.querySelector("img[alt]");
            var titulo = a.textContent.replace(/\s+/g, " ").trim() || (img && img.alt) || nomeDaPagina(u);
            // 🔴 e ⚫ marcam os modelos ainda não preenchidos.
            if (/[🔴⚫]/u.test(titulo + decodifica(u.href))) return;
            var chave = u.href + "|" + limpa(titulo);
            if (!links.has(chave)) links.set(chave, {
              titulo: titulo, url: u.href, pagina: pagina,
              busca: limpa(titulo + " " + decodifica(u.href) + " " + pagina)
            });
            u.hash = ""; u.search = "";
            if (doSite(u) && /\.html?$|\/$/i.test(u.pathname) && !vistas.has(u.href)) {
              vistas.add(u.href); fila.push(u.href);
            }
          });
          doc.querySelectorAll("script, style").forEach(function (n) { n.remove(); });
          var texto = doc.body ? doc.body.textContent.replace(/\s+/g, " ").trim() : "";
          paginas.push({ titulo: pagina, url: url, busca: limpa(pagina + " " + texto) });
        }).catch(function () { falhas.add(url); });
      }
      proximo();
    });
  }

  function cria(tag, pai, texto) {
    var e = document.createElement(tag);
    if (texto !== undefined) e.textContent = texto;
    if (pai) pai.appendChild(e);
    return e;
  }

  function inicia() {
    // Tira a busca antiga, que só filtrava a própria página.
    var antigo = document.getElementById("myInput");
    if (antigo) (antigo.closest(".navbar") && antigo.closest(".navbar").children.length === 1 ? antigo.closest(".navbar") : antigo).remove();

    cria("style", document.head,
      "#bl-barra{position:fixed;top:0;left:0;right:0;z-index:2147483000;background:#000;padding:6px;font-family:Arial,sans-serif;text-align:left}" +
      "#bl-campo{box-sizing:border-box;width:100%;margin:0;font-size:19px;padding:10px 14px;border:4px solid red;border-radius:6px;background:#fff;color:#000}" +
      "#bl-res{box-sizing:border-box;max-height:70vh;overflow-y:auto;background:#fff;color:#000;font-size:19px}" +
      "#bl-res a{display:block;padding:10px 14px;border-bottom:1px solid #ccc;color:#0000cd;font-size:19px;text-decoration:none;text-align:left;font-weight:bold;overflow-wrap:anywhere}" +
      "#bl-res a:hover,#bl-res a:focus{background:#ddd}" +
      "#bl-res small{display:block;color:#555;font-size:14px;font-weight:normal}" +
      "#bl-res p{margin:0;padding:10px 14px;font-size:19px}");

    var barra = cria("div"); barra.id = "bl-barra";
    document.body.insertBefore(barra, document.body.firstChild);
    var campo = cria("input", barra);
    campo.id = "bl-campo"; campo.type = "search"; campo.placeholder = "BUSCA LINKS"; campo.autocomplete = "off";
    campo.setAttribute("aria-label", "BUSCA LINKS");
    var res = cria("div", barra); res.id = "bl-res"; res.hidden = true;

    // Abre espaço para a barra não cobrir o começo da página.
    var main = document.querySelector(".main");
    var falta = barra.offsetHeight - (main ? parseFloat(getComputedStyle(main).marginTop) || 0 : 0);
    if (falta > 0) document.body.style.paddingTop = falta + "px";

    function item(titulo, url, detalhe) {
      var a = cria("a", res, titulo);
      a.href = url; a.target = "_top";
      cria("small", a, detalhe);
    }

    function mostra() {
      var termos = limpa(campo.value).split(/\s+/).filter(Boolean);
      res.textContent = "";
      res.hidden = !termos.length;
      if (!termos.length) return;
      if (!indice) { cria("p", res, "Procurando em todo o site..."); return; }
      function temTodas(x) { return termos.every(function (t) { return x.busca.indexOf(t) > -1; }); }
      var achados = indice.links.filter(temTodas);
      var paginas = indice.paginas.filter(function (p) {
        return temTodas(p) && !achados.some(function (l) { return l.url === p.url; });
      });
      var total = achados.length + paginas.length;
      if (!total) { cria("p", res, "Nada encontrado."); return; }
      cria("p", res, total + (total === 1 ? " resultado" : " resultados") + (total > LIMITE ? " (mostrando " + LIMITE + ")" : ""));
      achados.slice(0, LIMITE).forEach(function (l) { item(l.titulo, l.url, "em " + l.pagina + " · " + decodifica(l.url)); });
      paginas.slice(0, Math.max(0, LIMITE - achados.length)).forEach(function (p) { item(p.titulo, p.url, "página com esse texto"); });
    }

    function carrega() {
      if (carregando) return;
      carregando = montaIndice().then(function (i) {
        indice = i;
        // Se nem a primeira página abriu (sem internet), tenta de novo na próxima vez.
        if (!i.paginas.length) carregando = indice = null;
        mostra();
        if (!indice && !res.hidden) res.textContent = "Não foi possível ler o site. Confira a internet.";
      });
    }

    campo.addEventListener("focus", function () { carrega(); mostra(); });
    campo.addEventListener("input", function () { carrega(); mostra(); });
    barra.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { res.hidden = true; campo.blur(); }
      if (e.key === "Enter" && e.target === campo) { var a = res.querySelector("a"); if (a) a.click(); }
    });
    document.addEventListener("click", function (e) { if (!barra.contains(e.target)) res.hidden = true; });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", inicia);
  else inicia();
})();
