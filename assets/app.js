/* MicroBRSoil PR: núcleo compartilhado entre as páginas */
const MBS = (() => {
  const LS_PREFIX = 'mbs-lote-';

  async function getJSON(path) {
    const r = await fetch(path + '?v=' + Date.now());
    if (!r.ok) throw new Error('Não consegui ler ' + path);
    return r.json();
  }

  async function config() {
    if (!MBS._config) MBS._config = await getJSON('config.json');
    return MBS._config;
  }

  async function listaLotes() {
    return getJSON('data/lotes/index.json');
  }

  // Lê o lote do repositório e aplica por cima as edições locais (navegador)
  async function lote(id) {
    const base = await getJSON('data/lotes/' + id + '.json');
    const local = lerLocal(id);
    if (local) {
      local._local = true;
      local._base = base;
      return local;
    }
    return base;
  }

  function lerLocal(id) {
    try { const s = localStorage.getItem(LS_PREFIX + id); return s ? JSON.parse(s) : null; }
    catch (e) { return null; }
  }

  function salvarLocal(l) {
    const copia = JSON.parse(JSON.stringify(l));
    delete copia._local; delete copia._base;
    try { localStorage.setItem(LS_PREFIX + l.id, JSON.stringify(copia)); return true; }
    catch (e) { alert('O navegador não deixou salvar localmente. Baixe o JSON para não perder.'); return false; }
  }

  function descartarLocal(id) {
    try { localStorage.removeItem(LS_PREFIX + id); } catch (e) {}
  }

  function baixarJSON(l) {
    const copia = JSON.parse(JSON.stringify(l));
    delete copia._local; delete copia._base;
    const blob = new Blob([JSON.stringify(copia, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = l.id + '.json';
    a.click();
  }

  function urlEdicaoGitHub(id) {
    return 'https://github.com/tassid/microbrsoil-pr/edit/main/data/lotes/' + id + '.json';
  }

  const pad = (n, w = 2) => String(n).padStart(w, '0');

  function codigo(cfg, l, p) {
    return cfg.codigo.modelo
      .replace('{prefixo}', cfg.codigo.prefixo)
      .replace('{propriedade}', propId(l))
      .replace('{coleta}', pad(coletaNum(l), 3))
      .replace('{lote}', l.id)
      .replace('{amb}', p.amb)
      .replace('{seq}', pad(p.seq));
  }

  // Lote = propriedade + coleta (ex.: CAZ001-001). Aceita o id sozinho se os campos faltarem.
  function propId(l) { return l.propriedade_id || String(l.id || '').split('-')[0]; }
  function coletaNum(l) { return l.coleta || +(String(l.id || '').split('-')[1] || 1); }

  function dataBR(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.slice(0, 10).split('-');
    return d + '/' + m + '/' + y;
  }

  function somaDias(iso, dias) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + dias);
    return d.toISOString().slice(0, 10);
  }

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function diasEntre(a, b) {
    return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  }

  function coord(v) { return v == null || v === '' ? '' : Number(v).toFixed(6); }

  function urlPonto(cfg, l, p) {
    return cfg.site + 'lote.html?id=' + encodeURIComponent(l.id) + '#p' + pad(p.seq);
  }

  // Código de objeto dos Correios: 2 letras, 9 dígitos, 2 letras (ex.: AB123456789BR)
  function ehCorreios(cod) { return /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(String(cod || '').trim().toUpperCase()); }

  function linkRastreio(cod) {
    cod = String(cod || '').trim().toUpperCase();
    if (!cod) return '';
    if (!ehCorreios(cod)) return '<span class="mono">' + esc(cod) + '</span>';
    return '<a href="https://rastreamento.correios.com.br/app/index.php?objetos=' + cod + '" target="_blank" rel="noopener" ' +
      'onclick="navigator.clipboard && navigator.clipboard.writeText(\'' + cod + '\')" ' +
      'title="Abre o rastreio dos Correios e copia o código (se não vier preenchido, é só colar)">Rastrear ' + cod + ' nos Correios</a>' +
      ' <a class="pequeno" href="https://app.melhorrastreio.com.br/app/correios/' + cod + '" target="_blank" rel="noopener">ou no Melhor Rastreio</a>';
  }

  // Descrição curta de um protocolo, pulando campos vazios
  function descProt(p) {
    return [p.massa + (p.copias > 1 ? ' × ' + p.copias + ' saquinhos' : ''), p.preparo, p.conservacao, p.embalagem]
      .filter(Boolean).map(esc).join(' · ');
  }
  function enderecoHTML(cfg, destino) {
    const d = (cfg.destinos || {})[destino];
    if (!d) return '';
    return '<div class="endereco">' + esc(d.nome) + '<br>' + esc(d.endereco) + '<br>' + esc(d.cidade) + ' · CEP ' + esc(d.cep) + '</div>';
  }
  function rotulo(p) { return p.rotulo || p.analise; }

  // ----- Geometria (esfera, suficiente para distâncias de centenas de metros) -----
  const R_TERRA = 6371000, rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
  function destino(lat, lon, rumoGraus, distM) {
    const d = distM / R_TERRA, t = rad(rumoGraus), p1 = rad(lat), l1 = rad(lon);
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(t));
    const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [+deg(p2).toFixed(7), +deg(l2).toFixed(7)];
  }
  function distM(a, b) {
    const dp = rad(b[0] - a[0]), dl = rad(b[1] - a[1]);
    const h = Math.sin(dp / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dl / 2) ** 2;
    return 2 * R_TERRA * Math.asin(Math.sqrt(h));
  }
  function rumo(a, b) {
    const p1 = rad(a[0]), p2 = rad(b[0]), dl = rad(b[1] - a[1]);
    return (deg(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))) + 360) % 360;
  }
  // Lê "-25.1213, -53.8345" ou 25°07'16.6"S 53°50'04.4"W
  function lerCoord(txt) {
    txt = String(txt || '').trim();
    const dms = [...txt.matchAll(/(\d+(?:[.,]\d+)?)\s*°\s*(?:(\d+(?:[.,]\d+)?)\s*['’′]\s*)?(?:(\d+(?:[.,]\d+)?)\s*(?:["”″]|'')\s*)?([NSEWLO])/gi)];
    if (dms.length >= 2) {
      const v = m => {
        const n = x => x ? Number(x.replace(',', '.')) : 0;
        let g = n(m[1]) + n(m[2]) / 60 + n(m[3]) / 3600;
        return /[SWO]/i.test(m[4]) ? -g : g;
      };
      return [+v(dms[0]).toFixed(7), +v(dms[1]).toFixed(7)];
    }
    const nums = (txt.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (nums.length >= 2) return [nums[0], nums[1]];
    return null;
  }

  // ----- Pontos em zigue-zague solto dentro de uma área desenhada -----
  // Faixas paralelas à direção escolhida cobrem a área; os pontos são distribuídos ao longo
  // do caminho em serpentina, alternando para um lado e outro (zigue-zague) com uma variação
  // aleatória pequena e fixa, sempre a uma distância mínima da borda do talhão.
  function zigueArea(poly, n, inicio, pr) {
    const lat0 = poly.reduce((s, c) => s + c[0], 0) / poly.length, lon0 = poly.reduce((s, c) => s + c[1], 0) / poly.length;
    const kx = R_TERRA * Math.PI / 180 * Math.cos(rad(lat0)), ky = R_TERRA * Math.PI / 180;
    const toXY = c => [(c[1] - lon0) * kx, (c[0] - lat0) * ky];
    const toLL = q => [+(lat0 + q[1] / ky).toFixed(7), +(lon0 + q[0] / kx).toFixed(7)];
    const P = poly.map(toXY);
    const t = rad(pr.rumo), u = [Math.sin(t), Math.cos(t)], v = [Math.cos(t), -Math.sin(t)];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
    const dentro = q => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const distBorda = q => { let m = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[j], b = P[i], ab = [b[0] - a[0], b[1] - a[1]], L2 = dot(ab, ab) || 1;
      const k = Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1]) / L2));
      m = Math.min(m, Math.hypot(q[0] - a[0] - k * ab[0], q[1] - a[1] - k * ab[1])); } return m; };
    const ok = q => dentro(q) && distBorda(q) >= pr.borda;
    const vs = P.map(q => dot(q, v)), vmin = Math.min(...vs), vmax = Math.max(...vs);
    function faixasEm(g) {
      const rows = [];
      for (let c = vmin + g / 2; c < vmax; c += g) {
        const us = [];
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const a = P[j], b = P[i], va = dot(a, v) - c, vb = dot(b, v) - c;
          if ((va > 0) !== (vb > 0)) { const k = va / (va - vb); us.push(dot([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])], u)); }
        }
        if (us.length < 2) continue;
        const a0 = Math.min(...us) + pr.borda, a1 = Math.max(...us) - pr.borda;
        if (a1 - a0 < 5) continue;
        rows.push([c, a0, a1]);
      }
      return rows;
    }
    // área (shoelace) para o modo espalhado
    let A = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) A += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]);
    A = Math.abs(A) / 2;
    const ini = inicio ? toXY(inicio) : null;
    const vIni = ini ? dot(ini, v) : vmin;
    const sobe = (vIni - vmin) <= (vmax - vIni);
    const g = pr.espalhar ? Math.max(20, Math.sqrt(A / n)) : Math.max(pr.espaco * 1.2, pr.largura + 10);
    let rows = faixasEm(g);
    rows.sort((r1, r2) => sobe ? r1[0] - r2[0] : r2[0] - r1[0]);
    if (!pr.espalhar && ini) rows = rows.filter(r => sobe ? r[0] >= vIni - g / 2 - 1e-6 : r[0] <= vIni + g / 2 + 1e-6);
    if (!rows.length) return [];
    // primeira faixa: no modo padrão sai do ponto de coleta para a ponta mais distante;
    // no espalhado, começa pela ponta mais perto do início
    const u0 = ini ? Math.max(rows[0][1], Math.min(rows[0][2], dot(ini, u))) : rows[0][1];
    const paraMax = pr.espalhar ? Math.abs(u0 - rows[0][1]) <= Math.abs(u0 - rows[0][2]) : (rows[0][2] - u0) >= (u0 - rows[0][1]);
    let path = rows.map((r, i) => ((i % 2 === 0) === paraMax) ? [[r[1], r[0]], [r[2], r[0]]] : [[r[2], r[0]], [r[1], r[0]]]);
    if (!pr.espalhar && ini && dentro(ini)) path[0][0] = [dot(ini, u), dot(ini, v)];
    path = path.flat().map(([aa, c]) => [aa * u[0] + c * v[0], aa * u[1] + c * v[1]]);
    const seg = []; let L = 0;
    for (let i = 1; i < path.length; i++) { const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push([L, d, path[i - 1], path[i]]); L += d; }
    if (!seg.length) return [];
    const passo = pr.espalhar ? L / (n - 1) : Math.min(pr.espaco, L / (n - 1));
    let semente = 7;
    const rnd = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647 - .5; };
    const out = [];
    for (let i = 0; i < n; i++) {
      const alvo = Math.min(L, i * passo);
      const sg = seg.find(x => alvo <= x[0] + x[1] + 1e-6) || seg[seg.length - 1];
      const k = sg[1] ? (alvo - sg[0]) / sg[1] : 0;
      const base = [sg[2][0] + k * (sg[3][0] - sg[2][0]), sg[2][1] + k * (sg[3][1] - sg[2][1])];
      const dir = [(sg[3][0] - sg[2][0]) / (sg[1] || 1), (sg[3][1] - sg[2][1]) / (sg[1] || 1)], perp = [-dir[1], dir[0]];
      let q = base;
      for (let tent = 0; tent < 12; tent++) {
        const f = 1 - tent / 12;
        const lado = (i % 2 ? 1 : -1) * pr.largura / 2 * f + rnd() * 2 * pr.variacao * f;
        const cand = [base[0] + perp[0] * lado + dir[0] * rnd() * pr.variacao * f, base[1] + perp[1] * lado + dir[1] * rnd() * pr.variacao * f];
        if (ok(cand)) { q = cand; break; }
      }
      out.push(toLL(q));
    }
    if (inicio && pr.fixar_inicio && dentro(toXY(inicio))) out[0] = [inicio[0], inicio[1]];
    return out;
  }
  // Direção do maior comprimento da área (para começar com faixas ao longo dela)
  function rumoArea(poly) {
    const lat0 = poly[0][0], kx = Math.cos(rad(lat0));
    const xs = poly.map(c => c[1] * kx), ys = poly.map(c => c[0]);
    const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    let sxx = 0, syy = 0, sxy = 0; xs.forEach((x, i) => { sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; sxy += (x - mx) * (ys[i] - my); });
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return Math.round((90 - deg(ang) + 360) % 180);
  }

  // ----- Etapa do lote no quadro -----
  // coleta: "agendada" | "realizada" | "cancelada" (sem o campo: data no futuro = agendada)
  function statusColeta(l) {
    if (l.coleta_status) return l.coleta_status;
    return l.data > hojeISO() ? 'agendada' : 'realizada';
  }
  const ETAPAS = [
    { id: 'agendada', nome: 'Agendada' },
    { id: 'coletada', nome: 'Coletada' },
    { id: 'aguardando', nome: 'Aguardando envio' },
    { id: 'enviado', nome: 'Enviado' },
    { id: 'recebido', nome: 'Recebido' }
  ];
  function etapaLote(cfg, l) {
    const sc = statusColeta(l);
    if (sc === 'cancelada') return 'cancelada';
    if (sc === 'agendada') return 'agendada';
    const st = cfg.protocolos.filter(p => p.ativo).map(p => ((l.envios || {})[p.id] || {}).status || 'pendente');
    if (st.length && st.every(s => s === 'recebido')) return 'recebido';
    if (st.some(s => s === 'enviado' || s === 'recebido')) return 'enviado';
    if (st.some(s => s === 'preparado')) return 'aguardando';
    return 'coletada';
  }
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  function diaSemana(iso) { return DIAS[new Date(iso + 'T12:00:00').getDay()]; }
  function quando(iso) {
    const d = diasEntre(hojeISO(), iso);
    if (d === 0) return 'hoje'; if (d === 1) return 'amanhã'; if (d === -1) return 'ontem';
    return d > 0 ? 'em ' + d + ' dias' : 'há ' + (-d) + ' dias';
  }

  function param(nome) { return new URLSearchParams(location.search).get(nome); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function resumoCoords(l) {
    const com = l.pontos.filter(p => p.lat != null && p.lon != null).length;
    return { com, total: l.pontos.length };
  }

  // Dados de terceiros (contato do produtor): ficam só neste navegador, nunca no JSON do lote
  const PRIV = 'mbs-privado-';
  function lerPrivado(id) { try { return JSON.parse(localStorage.getItem(PRIV + id) || '{}'); } catch (e) { return {}; } }
  function salvarPrivado(id, d) { try { localStorage.setItem(PRIV + id, JSON.stringify(d)); return true; } catch (e) { return false; } }
  // Permite preencher por um link com #privado=... (o trecho depois do # não vai para o servidor)
  function importarPrivadoDoLink(id) {
    const m = location.hash.match(/privado=([^&]+)/);
    if (!m) return false;
    try {
      const d = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
      salvarPrivado(id, Object.assign(lerPrivado(id), d));
      history.replaceState(null, '', location.pathname + location.search);
      return true;
    } catch (e) { return false; }
  }

  function bannerLocal(l, alvo) {
    if (!l._local) return;
    const div = document.createElement('div');
    div.className = 'aviso';
    div.innerHTML = '<strong>Há alterações salvas só neste navegador.</strong> ' +
      'Para elas aparecerem no site para todos, baixe o JSON e substitua o arquivo no GitHub. ' +
      '<button data-a="baixar">Baixar ' + esc(l.id) + '.json</button> ' +
      '<a class="btn" target="_blank" href="' + urlEdicaoGitHub(l.id) + '">Abrir o arquivo no GitHub</a> ' +
      '<button data-a="descartar" class="secundario">Descartar alterações locais</button>';
    div.querySelector('[data-a=baixar]').onclick = () => baixarJSON(l);
    div.querySelector('[data-a=descartar]').onclick = () => {
      if (confirm('Descartar as alterações locais de ' + l.id + '? Isso não pode ser desfeito.')) { descartarLocal(l.id); location.reload(); }
    };
    (alvo || document.body).prepend(div);
  }

  return { config, listaLotes, lote, salvarLocal, descartarLocal, baixarJSON, urlEdicaoGitHub,
    codigo, statusColeta, ETAPAS, etapaLote, diaSemana, quando, zigueArea, rumoArea, destino, distM, rumo, lerCoord, descProt, enderecoHTML, rotulo, propId, coletaNum, ehCorreios, linkRastreio, dataBR, somaDias, hojeISO, diasEntre, coord, urlPonto, param, esc, pad, resumoCoords, bannerLocal, lerPrivado, salvarPrivado, importarPrivadoDoLink };
})();
