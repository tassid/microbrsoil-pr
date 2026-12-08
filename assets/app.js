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

  // Padrão do Direcionamento de Coletas: macro + cidade + genótipo + nº da coleta + "." + nº corrido (ex.: OPCEDM1.7)
  function codigo(cfg, l, p) {
    const k = cfg.codigo;
    const gen = p.amb === 'M' ? (k.nativa || 'NA') : (l.sigla_genotipo || '__');
    return k.modelo
      .replace('{macro}', k.macro || '')
      .replace('{cidade}', l.sigla_cidade || propId(l).slice(0, 2))
      .replace('{genotipo}', gen)
      .replace('{coleta}', coletaNum(l))
      .replace('{seq}', p.seq);
  }
  function faltaGenotipo(l) { return !l.sigla_genotipo; }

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

  // ----- Transecto em zigue-zague (protocolo de coleta) -----
  // n pontos no meio de cada trecho de "intervalo" metros, começando depois de "borda" metros
  // a partir do início, na direção "rumo". Lavoura: 200 m, a cada 20 m. Mata: 250 m, a cada 25 m, após 10 m de borda.
  // Zigue-zague: cada ponto alterna para a esquerda e a direita da linha central, a "lateral" metros dela
  function transecto(inicio, rumoGraus, n, intervalo, borda, lateral) {
    const out = [];
    for (let k = 0; k < n; k++) {
      const c = destino(inicio[0], inicio[1], rumoGraus, (borda || 0) + intervalo * (k + 0.5));
      out.push(lateral ? destino(c[0], c[1], (rumoGraus + (k % 2 ? 90 : 270)) % 360, lateral) : c);
    }
    return out;
  }
  function dentroPoligono(poly, c) {
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[0] > c[0]) !== (b[0] > c[0]) && c[1] < (b[1] - a[1]) * (c[0] - a[0]) / (b[0] - a[0]) + a[1]) d = !d;
    }
    return d;
  }
  // Escolhe a direção (de 5 em 5 graus) em que todos os pontos caem dentro da área, o mais longe possível da borda
  function melhorRumo(poly, inicio, n, intervalo, borda, preferido, lateral) {
    let melhor = null;
    for (let r = 0; r < 360; r += 5) {
      const pts = transecto(inicio, r, n, intervalo, borda, lateral);
      if (!pts.every(c => dentroPoligono(poly, c))) continue;
      const folga = Math.min(...pts.map(c => Math.min(...poly.map(v => distM(c, v)))));
      const pena = preferido == null ? 0 : Math.abs(((r - preferido + 540) % 360) - 180) / 1000;
      if (!melhor || folga - pena > melhor.f) melhor = { r, f: folga - pena };
    }
    return melhor ? melhor.r : null;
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

  function ehEstimada(p) { return p.origem === 'estimada'; }

  function param(nome) { return new URLSearchParams(location.search).get(nome); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function resumoCoords(l) {
    const com = l.pontos.filter(p => p.lat != null && p.lon != null && !p.aprox && p.origem !== 'estimada').length;
    const est = l.pontos.filter(p => p.lat != null && p.origem === 'estimada').length;
    return { com, est, total: l.pontos.length };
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
    codigo, ehEstimada, faltaGenotipo, statusColeta, ETAPAS, etapaLote, diaSemana, quando, transecto, dentroPoligono, melhorRumo, rumoArea, destino, distM, rumo, lerCoord, descProt, enderecoHTML, rotulo, propId, coletaNum, ehCorreios, linkRastreio, dataBR, somaDias, hojeISO, diasEntre, coord, urlPonto, param, esc, pad, resumoCoords, bannerLocal, lerPrivado, salvarPrivado, importarPrivadoDoLink };
})();
