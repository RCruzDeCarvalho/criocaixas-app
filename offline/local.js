/*
 * Criocaixas offline: os dados vivem no telemóvel (IndexedDB) e sincronizam com a folha do Drive quando há rede.
 *
 * A interface é a mesma da app web (gerada a partir de gas/Index.html). Em vez de falar com o Apps Script
 * a cada toque, chama estas funções, que mudam os dados locais, guardam a alteração numa fila
 * e enviam a fila ao Apps Script (doPost) quando há rede. A resposta traz os dados todos da folha,
 * e as alterações que ainda estiverem na fila são aplicadas outra vez por cima.
 */
(function () {
  'use strict';

  const API = () => window.CRIOCAIXAS_APP_URL || '';
  const L = { d: null, fila: [], pin: '', hash: '', aSincronizar: false, ultimaSync: 0, erroSync: '', ouvintes: [] };

  /* ---------- IndexedDB (uma tabela chave → valor) ---------- */
  let dbP = null;
  function db() {
    if (!dbP) dbP = new Promise((res, rej) => {
      const r = indexedDB.open('criocaixas', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbP;
  }
  async function ler(k) {
    const d = await db();
    return new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  }
  async function gravar(obj) {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
      Object.keys(obj).forEach(k => st.put(obj[k], k));
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }
  const guardarTudo = () => gravar({ dados: L.d, fila: L.fila, ultimaSync: L.ultimaSync });

  async function sha(s) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('criocaixas-local:' + String(s).trim()));
    return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  }

  /* ---------- conversa com o Apps Script ---------- */
  async function post(corpo) {
    if (!API()) throw new Error('A app ainda não sabe o endereço da folha.');
    const r = await fetch(API(), { method: 'POST', body: JSON.stringify(corpo), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
    if (!r.ok) throw new Error('A folha respondeu ' + r.status);
    const j = await r.json();
    if (j && j.erro) throw new Error(j.erro);
    return j;
  }
  const temRede = () => navigator.onLine !== false;

  /* ---------- utilidades ---------- */
  const copia = o => JSON.parse(JSON.stringify(o));
  const TAB = { eq: 'eqs', cx: 'caixas', am: 'amostras', ex: 'exps' };
  let ultimoM = 0;
  function agoraM() { const t = Math.max(Date.now(), ultimoM + 1); ultimoM = t; return t; }
  function agoraTxt(m) { const d = new Date(m || Date.now()), z = n => String(n).padStart(2, '0'); return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function novoId(pref, existentes) {
    let id;
    do { id = pref + '-' + Math.random().toString(36).slice(2, 7).toUpperCase(); } while (existentes.some(x => x.id === id));
    return id;
  }
  function posRC(p) { const m = /^([A-Z])(\d+)$/.exec(String(p || '').trim().toUpperCase()); return m ? { r: m[1].charCodeAt(0) - 65, c: parseInt(m[2], 10) - 1 } : null; }
  const lista = (s, sep) => String(s || '').split(sep).map(x => x.trim()).filter(Boolean);
  function defsDeTexto(d, atual) {
    const o = Object.assign({}, atual || {});
    if ('tipos' in d) o.tipos = lista(d.tipos, /\s*\|\s*/).map(t => { const k = t.lastIndexOf('='); return k > 0 ? { name: t.slice(0, k).trim(), color: t.slice(k + 1).trim() } : { name: t, color: '#777777' }; });
    if ('projectos' in d) o.projectos = lista(d.projectos, /\s*,\s*/);
    if ('unidades' in d) o.unidades = lista(d.unidades, /\s*,\s*/);
    if ('meios' in d) o.meios = lista(d.meios, /\s*,\s*/);
    if ('recipientes' in d) o.recipientes = lista(d.recipientes, /\s*,\s*(?![0-9])/);
    if ('fitoclima' in d) { try { o.fitoclima = JSON.parse(d.fitoclima); } catch (e) { /* fica como estava */ } }
    return o;
  }

  /* Aplica uma alteração aos dados (usada ao mexer e ao repor a fila por cima dos dados da folha). */
  function aplicar(d, op) {
    if (op.t === 'hist') { d.hist.unshift({ at: op.m, id: op.id, txt: op.txt }); return; }
    if (op.t === 'defs') { d.defs = defsDeTexto(op.d, d.defs); return; }
    if (op.t === 'pdf') return;
    if (!d[TAB[op.tab]]) d[TAB[op.tab]] = [];
    const arr = d[TAB[op.tab]];
    if (op.t === 'del') { const i = arr.findIndex(x => x.id === op.id); if (i >= 0) arr.splice(i, 1); return; }
    const i = arr.findIndex(x => x.id === op.o.id);
    if (i >= 0) {
      if (Number(arr[i].mtime || 0) > op.m) return;
      arr[i] = Object.assign({}, arr[i], op.o, { mtime: String(op.m), updatedAt: agoraTxt(op.m) });
    } else arr.push(Object.assign({}, op.o, { mtime: String(op.m), updatedAt: agoraTxt(op.m) }));
  }
  function mudar(ops) {
    ops.forEach(op => { aplicar(L.d, op); L.fila.push(op); });
    guardarTudo();
    estadoMudou();
    agendarSync(1200);
  }
  const up = (tab, o) => ({ t: 'up', tab, o: copia(o), m: agoraM() });
  const hist = (id, txt) => ({ t: 'hist', id: id || '—', txt, m: agoraM() });

  /* ---------- as mesmas funções do Code.gs, mas no telemóvel ---------- */
  function verificarLocal(pin) { return sha(pin).then(h => { if (!L.hash || h !== L.hash) throw new Error('CODIGO_ERRADO'); }); }

  function validarPosicoes(lista) {
    const d = L.d, mudam = {}, ocup = {}, caixas = {};
    lista.forEach(o => { if (o.id) mudam[o.id] = true; });
    d.amostras.filter(a => a.status !== 'Gasta' && !mudam[a.id]).forEach(a => { ocup[a.box + '|' + String(a.pos).toUpperCase()] = a.name || a.id; });
    d.caixas.forEach(c => { caixas[c.id] = c; });
    lista.forEach(o => {
      if (o.status === 'Gasta') return;
      const cx = caixas[o.box];
      if (!cx) throw new Error('Caixa não encontrada: ' + o.box);
      const p = posRC(o.pos);
      if (!p || p.r >= parseInt(cx.rows, 10) || p.c >= parseInt(cx.cols, 10)) throw new Error('Posição inválida nesta caixa: ' + o.pos);
      const k = o.box + '|' + String(o.pos).toUpperCase();
      if (ocup[k]) throw new Error('A posição ' + o.pos + ' já está ocupada (' + ocup[k] + ').');
      ocup[k] = o.name || 'novo';
    });
  }

  const H = {
    async estado() {
      if (L.hash) return { configurado: true, nome: 'Criocaixas' };
      if (!temRede()) throw new Error('Na primeira vez a app precisa de rede para ir buscar os dados à folha.');
      return post({ acao: 'estado' });
    },
    async definirCodigo(pin) {
      const d = await post({ acao: 'definirCodigo', pin });
      await entrouComServidor(pin, d);
      return copia(L.d);
    },
    async getData(pin) {
      if (L.hash && L.d) {
        await verificarLocal(pin).catch(async e => {
          /* o código pode ter mudado noutro sítio: confirma com a folha, se houver rede */
          if (!temRede()) throw e;
          const d = await post({ acao: 'sync', pin, ops: [] });
          await entrouComServidor(pin, d);
        });
        L.pin = pin;
        agendarSync(300);
        return copia(L.d);
      }
      const d = await post({ acao: 'sync', pin, ops: [] });
      await entrouComServidor(pin, d);
      return copia(L.d);
    },
    async mudarCodigo(pin, novo) {
      await verificarLocal(pin);
      if (!temRede()) throw new Error('Para mudar o código é preciso ter rede.');
      await post({ acao: 'mudarCodigo', pin, novo });
      L.pin = String(novo).trim(); L.hash = await sha(L.pin);
      await gravar({ hash: L.hash });
      return true;
    },
    async guardarAmostras(pin, lista, nota) {
      await verificarLocal(pin);
      lista = (lista || []).map(o => Object.assign({}, o, { pos: String(o.pos || '').toUpperCase() }));
      validarPosicoes(lista);
      const ops = [], ids = [];
      lista.forEach(o => {
        const ex = o.id && L.d.amostras.find(a => a.id === o.id);
        const id = ex ? o.id : novoId('T', L.d.amostras);
        ops.push(up('am', Object.assign({}, ex ? {} : { status: '' }, o, { id })));
        ids.push(id);
      });
      if (nota) ops.push(hist(lista.length === 1 ? ids[0] : (lista[0].box || '—'), nota));
      else if (lista.length === 1) ops.push(hist(ids[0], (lista[0].id ? 'Tubo alterado: ' : 'Tubo novo: ') + (lista[0].name || '') + ' em ' + lista[0].pos));
      else ops.push(hist(lista[0].box || '—', lista.length + ' tubos gravados'));
      mudar(ops);
      const d = copia(L.d); d.ids = ids; return d;
    },
    async apagarAmostra(pin, id) {
      await verificarLocal(pin);
      mudar([{ t: 'del', tab: 'am', id, m: agoraM() }, hist(id, 'Tubo apagado')]);
      return copia(L.d);
    },
    async guardarCaixa(pin, o) {
      await verificarLocal(pin);
      const novo = !o.id;
      if (!novo) {
        const r = parseInt(o.rows, 10), c = parseInt(o.cols, 10);
        const fora = L.d.amostras.filter(a => a.box === o.id && a.status !== 'Gasta').filter(a => { const p = posRC(a.pos); return !p || p.r >= r || p.c >= c; });
        if (fora.length) throw new Error('Há ' + fora.length + ' tubo(s) em posições que deixam de existir com este formato.');
      }
      const id = novo ? novoId('CX', L.d.caixas) : o.id;
      mudar([up('cx', Object.assign({}, o, { id })), hist(id, (novo ? 'Caixa nova: ' : 'Caixa alterada: ') + (o.name || ''))]);
      const d = copia(L.d); d.ultimo = id; return d;
    },
    async apagarCaixa(pin, id) {
      await verificarLocal(pin);
      if (L.d.amostras.some(a => a.box === id && a.status !== 'Gasta')) throw new Error('A caixa ainda tem tubos. Esvazia-a primeiro.');
      mudar([{ t: 'del', tab: 'cx', id, m: agoraM() }, hist(id, 'Caixa apagada')]);
      return copia(L.d);
    },
    async guardarEquip(pin, o) {
      await verificarLocal(pin);
      const novo = !o.id, id = novo ? novoId('EQ', L.d.eqs) : o.id;
      mudar([up('eq', Object.assign({}, o, { id })), hist(id, (novo ? 'Equipamento novo: ' : 'Equipamento alterado: ') + (o.name || ''))]);
      return copia(L.d);
    },
    async apagarEquip(pin, id) {
      await verificarLocal(pin);
      if (L.d.caixas.some(c => c.eq === id)) throw new Error('Este equipamento ainda tem caixas. Muda-as de sítio ou apaga-as primeiro.');
      mudar([{ t: 'del', tab: 'eq', id, m: agoraM() }, hist(id, 'Equipamento apagado')]);
      return copia(L.d);
    },
    async guardarExperiencia(pin, o) {
      await verificarLocal(pin);
      if (!L.d.exps) L.d.exps = [];
      const novo = !o.id, id = novo ? novoId('EX', L.d.exps) : o.id;
      mudar([up('ex', Object.assign({}, o, { id })), hist(id, (novo ? 'Experiência nova: ' : 'Experiência alterada: ') + (o.name || ''))]);
      const d = copia(L.d); d.ultimo = id; return d;
    },
    async apagarExperiencia(pin, id) {
      await verificarLocal(pin);
      mudar([{ t: 'del', tab: 'ex', id, m: agoraM() }, hist(id, 'Experiência apagada')]);
      return copia(L.d);
    },
    async guardarPdfExp(pin, id, nome, b64) {
      await verificarLocal(pin);
      mudar([{ t: 'pdf', id, nome, b64, m: agoraM() }]);
      return copia(L.d);
    },
    async guardarDefinicoes(pin, d) {
      await verificarLocal(pin);
      mudar([{ t: 'defs', d: copia(d), m: agoraM() }, hist('—', 'Definições alteradas')]);
      return copia(L.d);
    }
  };

  async function entrouComServidor(pin, d) {
    L.pin = String(pin).trim();
    L.hash = await sha(L.pin);
    receberDaFolha(d, 0);
    await gravar({ hash: L.hash });
  }
  /* Dados acabados de chegar da folha: as alterações ainda na fila (as que não foram enviadas) voltam a ser aplicadas por cima. */
  function receberDaFolha(d, enviadas) {
    const novo = copia(d);
    delete novo.erros; delete novo.agora;
    L.fila = L.fila.slice(enviadas);
    L.fila.forEach(op => aplicar(novo, op));
    const mudou = JSON.stringify(novo) !== JSON.stringify(L.d);
    L.d = novo;
    L.ultimaSync = Date.now();
    guardarTudo();
    return mudou;
  }

  /* ---------- sincronização ---------- */
  let tSync = 0;
  function agendarSync(ms) { clearTimeout(tSync); tSync = setTimeout(sincronizar, ms || 0); }
  async function sincronizar() {
    if (L.aSincronizar || !L.pin || !L.hash || !API()) return;
    if (!temRede()) { L.erroSync = 'sem rede'; estadoMudou(); return; }
    L.aSincronizar = true; estadoMudou();
    const ops = L.fila.slice();
    try {
      const d = await post({ acao: 'sync', pin: L.pin, ops });
      const mudou = receberDaFolha(d, ops.length);
      L.erroSync = (d.erros && d.erros.length) ? 'A folha recusou ' + d.erros.length + ' alteração(ões)' : '';
      if (d.erros && d.erros.length) console.warn('Criocaixas: alterações recusadas pela folha', d.erros);
      if (mudou && typeof window.upd === 'function' && window.S && window.S.d) {
        /* não mexe no ecrã enquanto a pessoa está a escrever numa ficha ou na tabela */
        const ocupado = document.querySelector('#sheetHost .sheet') || (window.S.edit && Object.keys(window.S.edit).length);
        if (!ocupado) window.upd(copia(L.d)); else window.S.d = copia(L.d);
      }
    } catch (e) {
      const m = String(e && e.message || e);
      L.erroSync = /CODIGO_ERRADO/.test(m) ? 'o código de entrada mudou' : (/Failed to fetch|NetworkError|Load failed/i.test(m) ? 'sem rede' : m);
    } finally {
      L.aSincronizar = false; estadoMudou();
      if (L.fila.length && !L.erroSync) agendarSync(1500);
    }
  }
  addEventListener('online', () => agendarSync(500));
  addEventListener('offline', () => { L.erroSync = 'sem rede'; estadoMudou(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) agendarSync(300); });
  setInterval(() => { if (!document.hidden) sincronizar(); }, 90000);

  /* ---------- indicador discreto no cabeçalho ---------- */
  function estadoMudou() {
    let el = document.getElementById('syncEl');
    const row = document.querySelector('.hrow');
    if (!el && row) {
      el = document.createElement('button');
      el.id = 'syncEl'; el.type = 'button'; el.className = 'sync';
      el.onclick = () => { agendarSync(0); mostrarEstado(); };
      row.insertBefore(el, row.querySelector('.hbtn'));
    }
    if (!el) return;
    const n = L.fila.length;
    let txt, cls;
    if (L.aSincronizar) { txt = 'A sincronizar…'; cls = 'a'; }
    else if (L.erroSync === 'sem rede') { txt = n ? 'Sem rede · ' + n + ' por enviar' : 'Sem rede'; cls = 'off'; }
    else if (L.erroSync) { txt = n ? n + ' por enviar' : 'Atenção'; cls = 'err'; }
    else if (n) { txt = n + ' por enviar'; cls = 'q'; }
    else { txt = 'Sincronizado'; cls = 'ok'; }
    el.textContent = txt; el.dataset.s = cls;
    el.setAttribute('aria-label', 'Estado da sincronização: ' + txt);
  }
  function mostrarEstado() {
    const t = window.toast || (() => {});
    const quando = L.ultimaSync ? new Date(L.ultimaSync).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca';
    t((L.fila.length ? L.fila.length + ' alteração(ões) à espera de rede. ' : 'Tudo enviado para a folha. ') + 'Última sincronização: ' + quando + (L.erroSync && L.erroSync !== 'sem rede' ? '. ' + L.erroSync + '.' : '.'), 5000);
  }
  window.CriocaixasSync = { sincronizar, estado: () => ({ fila: L.fila.length, erro: L.erroSync, ultima: L.ultimaSync }) };

  /* ---------- a mesma interface que o google.script.run ---------- */
  let pronto = null;
  function carregar() {
    if (!pronto) pronto = Promise.all([ler('dados'), ler('fila'), ler('hash'), ler('ultimaSync')]).then(([d, f, h, u]) => {
      L.d = d || null; L.fila = Array.isArray(f) ? f : []; L.hash = h || ''; L.ultimaSync = u || 0;
      L.fila.forEach(op => { ultimoM = Math.max(ultimoM, op.m || 0); });
    }).catch(() => {});
    return pronto;
  }
  carregar();
  function corredor(ok, falha) {
    const r = { withSuccessHandler: f => corredor(f, falha), withFailureHandler: f => corredor(ok, f) };
    Object.keys(H).forEach(k => {
      r[k] = (...a) => { carregar().then(() => H[k](...a)).then(v => { setTimeout(estadoMudou, 0); ok && ok(v); }, e => falha && falha(e instanceof Error ? e : new Error(String(e)))); };
    });
    return r;
  }
  window.google = {
    script: {
      get run() { return corredor(null, null); },
      url: { getLocation(cb) { const p = {}; new URLSearchParams(location.search).forEach((v, k) => { p[k] = v; }); cb({ parameter: p }); } }
    }
  };

  /* ---------- o que a página de fora fazia (abrir etiquetas, botão voltar do Android, sair) ---------- */
  addEventListener('message', async e => {
    const d = e.data || {};
    if (d.type === 'cc-sair') { if (window.CriocaixasAndroid && window.CriocaixasAndroid.sair) window.CriocaixasAndroid.sair(); return; }
    if (d.type !== 'cc-open') return;
    const reply = extra => { try { window.postMessage(Object.assign({ type: 'cc-open-r', id: d.id }, extra), '*'); } catch (_) {} };
    reply({ ack: true });
    const A = window.CriocaixasAndroid;
    try {
      if (A && A.abrirFicheiro) return reply({ ok: !!A.abrirFicheiro(String(d.url || ''), String(d.name || 'etiquetas.png')), done: true });
      const blob = await (await fetch(d.url)).blob();
      const u = URL.createObjectURL(blob);
      const w = window.open(u, '_blank');
      if (!w) { const a = document.createElement('a'); a.href = u; a.download = d.name || 'etiquetas.png'; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(() => URL.revokeObjectURL(u), 60000);
      reply({ ok: true, done: true });
    } catch (err) { reply({ ok: false, done: true }); }
  });
  window.ccVoltar = function () { try { return typeof window.voltarApp === 'function' ? !!window.voltarApp() : false; } catch (_) { return false; } };

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
