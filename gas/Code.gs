/**
 * Criocaixas — mapa das arcas, caixas e criotubos do Ricardo.
 * App web sobre Google Sheets, publicada automaticamente pelo GitHub Actions (pasta gas/ do repositório criocaixas-app).
 *
 * Na primeira vez, correr a função configurar() no editor do Apps Script para dar as autorizações
 * e criar a folha "Criocaixas" no Drive. A app pede depois para escolher o código de entrada.
 */

const NOME_APP = 'Criocaixas';
const COR = '#1f5a85';
const PASTA_APPS_ID = '1wdgMJjSIzWr6DU_dIVQS-k2Qc2QPKIGE'; // O meu disco › Apps. A pasta da app fica lá dentro.
const PAGINA = 'https://rcruzdecarvalho.github.io/criocaixas-app/';

const EQ_COLS = [
  ['id', 'ID'], ['name', 'Nome'], ['kind', 'Tipo'], ['temp', 'Temperatura'], ['shelves', 'Divisões'],
  ['place', 'Local'], ['notes', 'Notas'], ['order', 'Ordem'], ['updatedAt', 'Actualizado em'],
  ['racks', 'Gavetas'], ['rackD', 'Caixas em profundidade'], ['rackH', 'Caixas em altura'], ['mtime', 'Modificado (ms)']
];
const EQ_EDITAVEIS = ['name', 'kind', 'temp', 'shelves', 'place', 'notes', 'order', 'racks', 'rackD', 'rackH'];

const CX_COLS = [
  ['id', 'ID'], ['name', 'Nome'], ['eq', 'Equipamento'], ['shelf', 'Divisão'], ['spot', 'Lugar'],
  ['rows', 'Linhas'], ['cols', 'Colunas'], ['color', 'Cor'], ['notes', 'Notas'], ['updatedAt', 'Actualizado em'],
  ['kind', 'Formato'], ['rack', 'Gaveta'], ['slot', 'Lugar na gaveta'], ['mtime', 'Modificado (ms)']
];
const CX_EDITAVEIS = ['name', 'eq', 'shelf', 'spot', 'rows', 'cols', 'color', 'notes', 'kind', 'rack', 'slot'];

const AM_COLS = [
  ['id', 'ID'], ['box', 'Caixa'], ['pos', 'Posição'], ['name', 'Nome'], ['type', 'Tipo'], ['origin', 'Origem'],
  ['conc', 'Concentração'], ['unit', 'Unidade'], ['medium', 'Solvente ou meio'], ['vol', 'Volume'],
  ['date', 'Congelado em'], ['exp', 'Validade'], ['project', 'Projecto'], ['notes', 'Notas'],
  ['status', 'Estado'], ['outAt', 'Retirado em'], ['updatedAt', 'Actualizado em'], ['vessel', 'Recipiente'], ['mtime', 'Modificado (ms)'], ['exp', 'Experiência']
];
const AM_EDITAVEIS = ['box', 'pos', 'name', 'type', 'origin', 'conc', 'unit', 'medium', 'vol', 'date', 'exp',
  'project', 'notes', 'status', 'outAt', 'vessel', 'exp'];
const EX_COLS = [
  ['id', 'ID'], ['name', 'Nome'], ['start', 'Início'], ['dias', 'Dias'], ['status', 'Estado'], ['volume', 'Volume'],
  ['notes', 'Notas'], ['frascos', 'Frascos (JSON)'], ['layouts', 'Disposições (JSON)'], ['cond', 'Condições (JSON)'],
  ['endAt', 'Terminada em'], ['pdf', 'PDF'], ['updatedAt', 'Actualizado em'], ['mtime', 'Modificado (ms)']
];
const EX_EDITAVEIS = ['name', 'start', 'dias', 'status', 'volume', 'notes', 'frascos', 'layouts', 'cond', 'endAt', 'pdf'];
// Estados: "" ou "Na caixa" (no sítio), "Fora" (retirado mas volta, o lugar fica guardado), "Gasta" (acabou, o lugar fica livre)

const DEF_INICIAIS = {
  tipos: 'Extracto SPE=#2f6fb3 | Cultura de diatomáceas=#3c8d4f | Reagente ou solução-mãe=#c4572a | Amostra diversa=#8a5bb5',
  projectos: 'ONEBLUE, BIOTOX',
  unidades: 'µM, mM, M, mg/L, µg/L, ng/L, mg/mL, %, x',
  meios: 'Metanol, Água, DMSO, Acetonitrilo, Glicerol 15%, f/2, Meio de cultura',
  recipientes: 'Criotubo 2 mL, Criotubo 1,2 mL, Criotubo 5 mL, Microtubo 0,5 mL, Microtubo 1,5 mL, Microtubo 2 mL, ' +
    'Tubo de PCR 0,2 mL, Vial âmbar 2 mL, Vial transparente 2 mL, Vial 4 mL, Vial de cintilação 20 mL, ' +
    'Falcon 15 mL, Falcon 50 mL, Frasco de vidro, Poço de placa, Palhinha (straw), Saco',
  fitoclima: '{"temp":"20","luz":"100","foto":"16:8","hum":"70"}'
};

const EQ_INICIAIS = [
  ['Arca −80 °C', '-80', '-80', '5'],
  ['Arca −20 °C', '-20', '-20', '4'],
  ['Frigorífico 4 °C', '4', '4', '4'],
  ['Azoto líquido', 'LN2', '-196', '6']
];

/* ================= INSTALAÇÃO ================= */

/** Correr UMA vez no editor: dá as autorizações e cria a folha no Drive. */
function configurar() {
  const ss = folha_();
  try { DriveApp.getFileById(ScriptApp.getScriptId()).moveTo(pastaBase_()); } catch (e) { Logger.log('Não consegui mover o script: ' + e.message); }
  Logger.log('Pronto. Folha: ' + ss.getUrl());
  Logger.log('Abre agora a app e escolhe o código de entrada.');
}

function props_() { return PropertiesService.getScriptProperties(); }

function pastaBase_() {
  const p = props_(), id = p.getProperty('pastaBase');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  let pai;
  try { pai = DriveApp.getFolderById(PASTA_APPS_ID); } catch (e) { pai = DriveApp.getRootFolder(); }
  const it = pai.getFoldersByName(NOME_APP);
  const f = it.hasNext() ? it.next() : pai.createFolder(NOME_APP);
  p.setProperty('pastaBase', f.getId());
  return f;
}

function cabecalho_(sh, nomes) {
  sh.getRange(1, 1, 1, nomes.length).setValues([nomes]).setFontWeight('bold').setBackground(COR).setFontColor('#ffffff');
  sh.getRange(1, 1, 2000, nomes.length).setNumberFormat('@');
  sh.setFrozenRows(1);
}

/** Junta ao fim do cabeçalho as colunas que versões novas da app acrescentaram. */
function garantirColunas_(sh, cols) {
  const n = Math.max(1, sh.getLastColumn());
  const head = sh.getRange(1, 1, 1, n).getValues()[0].map(String);
  const faltam = cols.map(c => c[1]).filter(h => head.indexOf(h) < 0);
  if (!faltam.length) return;
  const c0 = head.filter(String).length + 1;
  sh.getRange(1, c0, 1, faltam.length).setValues([faltam]).setFontWeight('bold').setBackground(COR).setFontColor('#ffffff');
  sh.getRange(2, c0, 1999, faltam.length).setNumberFormat('@');
}

function folha_() {
  const p = props_();
  let ss = null;
  const id = p.getProperty('folhaId');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    const lock = LockService.getScriptLock(); lock.waitLock(30000);
    try {
      const id2 = p.getProperty('folhaId');
      if (id2) { try { ss = SpreadsheetApp.openById(id2); } catch (e) { ss = null; } }
      if (!ss) {
        ss = SpreadsheetApp.create(NOME_APP);
        DriveApp.getFileById(ss.getId()).moveTo(pastaBase_());
        p.setProperty('folhaId', ss.getId());
      }
    } finally { lock.releaseLock(); }
  }
  if (!ss.getSheetByName('Amostras')) {
    const s0 = ss.getSheets()[0];
    const sh = (s0.getName() === 'Sheet1' || s0.getName() === 'Folha1') ? s0.setName('Amostras') : ss.insertSheet('Amostras');
    cabecalho_(sh, AM_COLS.map(c => c[1]));
    sh.setFrozenColumns(4);
  }
  garantirColunas_(ss.getSheetByName('Amostras'), AM_COLS);
  if (!ss.getSheetByName('Caixas')) cabecalho_(ss.insertSheet('Caixas'), CX_COLS.map(c => c[1]));
  garantirColunas_(ss.getSheetByName('Caixas'), CX_COLS);
  if (!ss.getSheetByName('Equipamentos')) {
    const sh = ss.insertSheet('Equipamentos');
    cabecalho_(sh, EQ_COLS.map(c => c[1]));
    const agora = agora_();
    const linhas = EQ_INICIAIS.map((e, i) => ['EQ-' + (i + 1), e[0], e[1], e[2], e[3], '', '', String(i + 1), agora]);
    sh.getRange(2, 1, linhas.length, EQ_COLS.length).setValues(linhas);
    props_().setProperty('seq:EQ', String(EQ_INICIAIS.length));
  }
  garantirColunas_(ss.getSheetByName('Equipamentos'), EQ_COLS);
  if (!ss.getSheetByName('Experiencias')) cabecalho_(ss.insertSheet('Experiencias'), EX_COLS.map(c => c[1]));
  garantirColunas_(ss.getSheetByName('Experiencias'), EX_COLS);
  if (!ss.getSheetByName('Historico')) cabecalho_(ss.insertSheet('Historico'), ['Data', 'ID', 'Alteração']);
  if (!ss.getSheetByName('Definicoes')) {
    const sh = ss.insertSheet('Definicoes');
    cabecalho_(sh, ['Chave', 'Valor']);
    const linhas = Object.keys(DEF_INICIAIS).map(k => [k, DEF_INICIAIS[k]]);
    sh.getRange(2, 1, linhas.length, 2).setValues(linhas);
  }
  return ss;
}

/* ================= ACESSO ================= */

function hash_(s) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'criocaixas:' + String(s).trim(), Utilities.Charset.UTF_8);
  return b.map(x => ('0' + (x & 255).toString(16)).slice(-2)).join('');
}

/** Sem código: diz só se a app já tem código escolhido. */
function estado() {
  return { configurado: !!props_().getProperty('codigoHash'), nome: NOME_APP };
}

/** Primeira entrada: escolher o código. Só funciona enquanto não houver código. */
function definirCodigo(codigo) {
  codigo = String(codigo || '').trim();
  if (codigo.length < 4) throw new Error('O código tem de ter pelo menos 4 caracteres.');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (props_().getProperty('codigoHash')) throw new Error('JA_CONFIGURADO');
    props_().setProperty('codigoHash', hash_(codigo));
    registar_('—', 'Código de entrada escolhido');
  } finally { lock.releaseLock(); }
  return getData(codigo);
}

function verificar_(pin) {
  const h = props_().getProperty('codigoHash');
  if (!h || hash_(pin) !== h) throw new Error('CODIGO_ERRADO');
}

function mudarCodigo(pin, novo) {
  verificar_(pin);
  novo = String(novo || '').trim();
  if (novo.length < 4) throw new Error('O código novo tem de ter pelo menos 4 caracteres.');
  props_().setProperty('codigoHash', hash_(novo));
  registar_('—', 'Código de entrada mudado');
  return true;
}

/* ================= APP WEB ================= */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(NOME_APP)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function texto_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Lisbon', 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : String(v);
}
function agora_() { return Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm'); }

function ler_(sh, cols) {
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getDataRange().getValues();
  const head = vals[0].map(String);
  const idx = cols.map(c => head.indexOf(c[1]));
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const row = vals[i];
    if (idx[0] < 0 || !row[idx[0]]) continue;
    const o = {};
    cols.forEach((c, j) => { o[c[0]] = idx[j] >= 0 ? texto_(row[idx[j]]) : ''; });
    out.push(o);
  }
  return out;
}

function lerDefinicoes_(ss) {
  const sh = ss.getSheetByName('Definicoes');
  const d = Object.assign({}, DEF_INICIAIS);
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { if (r[0]) d[String(r[0])] = String(r[1]); });
  const lista = (s, sep) => String(s || '').split(sep).map(x => x.trim()).filter(Boolean);
  return {
    tipos: lista(d.tipos, /\s*\|\s*/).map(t => { const k = t.lastIndexOf('='); return k > 0 ? { name: t.slice(0, k).trim(), color: t.slice(k + 1).trim() } : { name: t, color: '#777777' }; }),
    projectos: lista(d.projectos, /\s*,\s*/),
    unidades: lista(d.unidades, /\s*,\s*/),
    meios: lista(d.meios, /\s*,\s*/),
    recipientes: lista(d.recipientes || DEF_INICIAIS.recipientes, /\s*,\s*(?![0-9])/),
    fitoclima: (function () { try { return JSON.parse(d.fitoclima || DEF_INICIAIS.fitoclima); } catch (e) { return JSON.parse(DEF_INICIAIS.fitoclima); } })()
  };
}

function lerTudo_() {
  const ss = folha_();
  const eqs = ler_(ss.getSheetByName('Equipamentos'), EQ_COLS);
  const caixas = ler_(ss.getSheetByName('Caixas'), CX_COLS);
  const amostras = ler_(ss.getSheetByName('Amostras'), AM_COLS);
  const exps = ler_(ss.getSheetByName('Experiencias'), EX_COLS);
  const h = ss.getSheetByName('Historico');
  const n = h.getLastRow() - 1;
  const hv = n > 0 ? h.getRange(Math.max(2, h.getLastRow() - 299), 1, Math.min(300, n), 3).getValues() : [];
  const hist = hv.reverse().map(x => ({ at: x[0] instanceof Date ? x[0].getTime() : Date.parse(x[0]) || 0, id: String(x[1]), txt: String(x[2]) }));
  return { eqs, caixas, amostras, exps, hist, defs: lerDefinicoes_(ss), folha: ss.getUrl(), pagina: PAGINA };
}

function getData(pin) {
  verificar_(pin);
  return lerTudo_();
}

function registar_(id, txt) {
  folha_().getSheetByName('Historico').appendRow([new Date(), id, txt]);
}

function proximoId_(pref, digitos) {
  const p = props_(), k = 'seq:' + pref;
  const n = (parseInt(p.getProperty(k), 10) || 0) + 1;
  p.setProperty(k, String(n));
  return pref + '-' + String(n).padStart(digitos, '0');
}

/** Lê o cabeçalho e devolve { head, linhaPorId } para escrever por nome de coluna. */
function mapa_(sh) {
  const last = sh.getLastRow(), lc = sh.getLastColumn();
  const head = sh.getRange(1, 1, 1, lc).getValues()[0].map(String);
  const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [];
  const linha = {};
  ids.forEach((r, i) => { if (r[0]) linha[String(r[0])] = i + 2; });
  return { head, linha, lc };
}

/**
 * Grava uma lista de objectos (novos sem id, existentes com id). Só escreve os campos editáveis.
 * Devolve os ids pela mesma ordem.
 */
function gravar_(sh, cols, editaveis, objs, pref, digitos) {
  const m = mapa_(sh);
  const col = {};
  cols.forEach(c => { col[c[0]] = m.head.indexOf(c[1]); });
  const agora = agora_();
  const ids = [];
  const novas = [];
  objs.forEach(o => {
    let id = o.id, r = id ? m.linha[id] : 0;
    if (r) {
      const row = sh.getRange(r, 1, 1, m.lc).getValues()[0];
      editaveis.forEach(k => { if (k in o && col[k] >= 0) row[col[k]] = String(o[k] === null || o[k] === undefined ? '' : o[k]); });
      if (col.updatedAt >= 0) row[col.updatedAt] = agora;
      if (col.mtime >= 0) row[col.mtime] = String(Date.now());
      sh.getRange(r, 1, 1, m.lc).setValues([row]);
    } else {
      id = proximoId_(pref, digitos);
      const row = new Array(m.lc).fill('');
      row[col.id] = id;
      editaveis.forEach(k => { if (k in o && col[k] >= 0) row[col[k]] = String(o[k] === null || o[k] === undefined ? '' : o[k]); });
      if (col.updatedAt >= 0) row[col.updatedAt] = agora;
      if (col.mtime >= 0) row[col.mtime] = String(Date.now());
      novas.push(row);
    }
    ids.push(id);
  });
  if (novas.length) sh.getRange(sh.getLastRow() + 1, 1, novas.length, m.lc).setNumberFormat('@').setValues(novas);
  return ids;
}

function apagar_(sh, id) {
  const m = mapa_(sh);
  const r = m.linha[id];
  if (r) sh.deleteRow(r);
  return !!r;
}

function comLock_(fn) {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ================= EQUIPAMENTOS ================= */

function guardarEquip(pin, o) {
  verificar_(pin);
  return comLock_(() => {
    const ss = folha_();
    const novo = !o.id;
    const id = gravar_(ss.getSheetByName('Equipamentos'), EQ_COLS, EQ_EDITAVEIS, [o], 'EQ', 1)[0];
    registar_(id, (novo ? 'Equipamento novo: ' : 'Equipamento alterado: ') + (o.name || ''));
    return lerTudo_();
  });
}

function apagarEquip(pin, id) {
  verificar_(pin);
  return comLock_(() => {
    const ss = folha_();
    if (ler_(ss.getSheetByName('Caixas'), CX_COLS).some(c => c.eq === id)) throw new Error('Este equipamento ainda tem caixas. Muda-as de sítio ou apaga-as primeiro.');
    apagar_(ss.getSheetByName('Equipamentos'), id);
    registar_(id, 'Equipamento apagado');
    return lerTudo_();
  });
}

/* ================= CAIXAS ================= */

function guardarCaixa(pin, o) {
  verificar_(pin);
  return comLock_(() => {
    const ss = folha_();
    const novo = !o.id;
    if (!novo) {
      const r = parseInt(o.rows, 10), c = parseInt(o.cols, 10);
      const fora = ler_(ss.getSheetByName('Amostras'), AM_COLS).filter(a => a.box === o.id && a.status !== 'Gasta').filter(a => {
        const p = pos_(a.pos); return !p || p.r >= r || p.c >= c;
      });
      if (fora.length) throw new Error('Há ' + fora.length + ' tubo(s) em posições que deixam de existir com este formato.');
    }
    const id = gravar_(ss.getSheetByName('Caixas'), CX_COLS, CX_EDITAVEIS, [o], 'CX', 3)[0];
    registar_(id, (novo ? 'Caixa nova: ' : 'Caixa alterada: ') + (o.name || ''));
    const d = lerTudo_(); d.ultimo = id; return d;
  });
}

function apagarCaixa(pin, id) {
  verificar_(pin);
  return comLock_(() => {
    const ss = folha_();
    if (ler_(ss.getSheetByName('Amostras'), AM_COLS).some(a => a.box === id && a.status !== 'Gasta')) throw new Error('A caixa ainda tem tubos. Esvazia-a primeiro.');
    apagar_(ss.getSheetByName('Caixas'), id);
    registar_(id, 'Caixa apagada');
    return lerTudo_();
  });
}

/* ================= AMOSTRAS ================= */

function pos_(p) {
  const m = /^([A-Z])(\d+)$/.exec(String(p || '').trim().toUpperCase());
  return m ? { r: m[1].charCodeAt(0) - 65, c: parseInt(m[2], 10) - 1 } : null;
}

/** Confirma que nenhuma posição fica com dois tubos. */
function validarPosicoes_(ss, lista) {
  const ativos = ler_(ss.getSheetByName('Amostras'), AM_COLS).filter(a => a.status !== 'Gasta');
  const ocup = {};
  const mudam = {};
  lista.forEach(o => { if (o.id) mudam[o.id] = true; });
  ativos.forEach(a => { if (!mudam[a.id]) ocup[a.box + '|' + String(a.pos).toUpperCase()] = a.name || a.id; });
  const caixas = {};
  ler_(ss.getSheetByName('Caixas'), CX_COLS).forEach(c => { caixas[c.id] = c; });
  lista.forEach(o => {
    if (o.status === 'Gasta') return;
    const cx = caixas[o.box];
    if (!cx) throw new Error('Caixa não encontrada: ' + o.box);
    const p = pos_(o.pos);
    if (!p || p.r >= parseInt(cx.rows, 10) || p.c >= parseInt(cx.cols, 10)) throw new Error('Posição inválida nesta caixa: ' + o.pos);
    const k = o.box + '|' + String(o.pos).toUpperCase();
    if (ocup[k]) throw new Error('A posição ' + o.pos + ' já está ocupada (' + ocup[k] + ').');
    ocup[k] = o.name || 'novo';
  });
}

/** Grava um ou vários tubos de uma vez (a ficha, a tabela e o preenchimento em série usam esta). */
function guardarAmostras(pin, lista, nota) {
  verificar_(pin);
  return comLock_(() => {
    const ss = folha_();
    lista = (lista || []).map(o => { o = Object.assign({}, o); o.pos = String(o.pos || '').toUpperCase(); return o; });
    validarPosicoes_(ss, lista);
    const ids = gravar_(ss.getSheetByName('Amostras'), AM_COLS, AM_EDITAVEIS, lista, 'T', 5);
    if (nota) registar_(lista.length === 1 ? ids[0] : (lista[0].box || '—'), nota);
    else if (lista.length === 1) registar_(ids[0], (lista[0].id ? 'Tubo alterado: ' : 'Tubo novo: ') + (lista[0].name || '') + ' em ' + lista[0].pos);
    else registar_(lista[0].box || '—', lista.length + ' tubos gravados');
    const d = lerTudo_(); d.ids = ids; return d;
  });
}

function apagarAmostra(pin, id) {
  verificar_(pin);
  return comLock_(() => {
    apagar_(folha_().getSheetByName('Amostras'), id);
    registar_(id, 'Tubo apagado');
    return lerTudo_();
  });
}

function guardarDefinicoes(pin, d) {
  verificar_(pin);
  return comLock_(() => {
    const sh = folha_().getSheetByName('Definicoes');
    const vals = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
    Object.keys(d).forEach(k => {
      if (!(k in DEF_INICIAIS)) return;
      const i = vals.findIndex(r => String(r[0]) === k);
      if (i >= 0) sh.getRange(i + 2, 2).setValue(String(d[k]));
      else sh.appendRow([k, String(d[k])]);
    });
    registar_('—', 'Definições alteradas');
    return lerTudo_();
  });
}

/* ================= SINCRONIZAÇÃO (app offline no telemóvel) =================
 * A app offline guarda tudo no telemóvel e envia uma fila de alterações quando há rede.
 * Cada alteração traz a hora (ms) em que foi feita. Se a folha tiver uma versão mais recente
 * do mesmo registo, essa ganha. A resposta traz sempre os dados todos, já com as alterações.
 * Pedido (POST, texto JSON): { pin, acao: 'sync' | 'estado' | 'definirCodigo' | 'mudarCodigo', ops: [...], novo }
 *   op { t: 'up', tab: 'eq'|'cx'|'am', o: {...registo com id}, m }
 *   op { t: 'del', tab, id, m }
 *   op { t: 'hist', id, txt, m }
 *   op { t: 'defs', d: {...}, m }
 */
const TABS_ = {
  eq: { folha: 'Equipamentos', cols: EQ_COLS, ed: EQ_EDITAVEIS },
  cx: { folha: 'Caixas', cols: CX_COLS, ed: CX_EDITAVEIS },
  am: { folha: 'Amostras', cols: AM_COLS, ed: AM_EDITAVEIS },
  ex: { folha: 'Experiencias', cols: EX_COLS, ed: EX_EDITAVEIS }
};

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let p = {};
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ erro: 'PEDIDO_INVALIDO' }); }
  try {
    if (p.acao === 'estado') return json_(estado());
    if (p.acao === 'definirCodigo') return json_(Object.assign(definirCodigo(p.pin), { agora: Date.now() }));
    verificar_(p.pin);
    if (p.acao === 'mudarCodigo') { mudarCodigo(p.pin, p.novo); return json_({ ok: true }); }
    const erros = comLock_(() => aplicarOps_(p.ops || []));
    const d = lerTudo_();
    d.erros = erros;
    d.agora = Date.now();
    return json_(d);
  } catch (err) {
    const m = String(err && err.message || err);
    return json_({ erro: /CODIGO_ERRADO|JA_CONFIGURADO/.test(m) ? m.match(/CODIGO_ERRADO|JA_CONFIGURADO/)[0] : m });
  }
}

function aplicarOps_(ops) {
  const ss = folha_();
  const erros = [];
  const mapas = {};
  function info(tab) {
    if (!mapas[tab]) {
      const T = TABS_[tab], sh = ss.getSheetByName(T.folha), m = mapa_(sh), col = {};
      T.cols.forEach(c => { col[c[0]] = m.head.indexOf(c[1]); });
      mapas[tab] = { T: T, sh: sh, m: m, col: col };
    }
    return mapas[tab];
  }
  const hist = [];
  ops.forEach(op => {
    try {
      if (op.t === 'pdf') { guardarPdf_(ss, op.id, op.nome, op.b64); return; }
      if (op.t === 'hist') { hist.push([new Date(op.m || Date.now()), String(op.id || '—'), String(op.txt || '')]); return; }
      if (op.t === 'defs') {
        const sh = ss.getSheetByName('Definicoes');
        const vals = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
        Object.keys(op.d || {}).forEach(k => {
          if (!(k in DEF_INICIAIS)) return;
          const i = vals.findIndex(r => String(r[0]) === k);
          if (i >= 0) sh.getRange(i + 2, 2).setValue(String(op.d[k])); else sh.appendRow([k, String(op.d[k])]);
        });
        return;
      }
      const I = info(op.tab);
      if (!I) throw new Error('tabela desconhecida');
      const id = op.t === 'del' ? op.id : op.o && op.o.id;
      if (!id) throw new Error('sem id');
      let r = I.m.linha[id];
      let atual = 0;
      if (r && I.col.mtime >= 0) atual = Number(I.sh.getRange(r, I.col.mtime + 1).getValue()) || 0;
      if (r && atual > Number(op.m || 0)) return; /* a folha tem uma versão mais recente */
      if (op.t === 'del') {
        if (r) { I.sh.deleteRow(r); mapas[op.tab] = null; }
        return;
      }
      const o = op.o;
      const row = r ? I.sh.getRange(r, 1, 1, I.m.lc).getValues()[0] : new Array(I.m.lc).fill('');
      row[I.col.id] = id;
      I.T.ed.forEach(k => { if (k in o && I.col[k] >= 0) row[I.col[k]] = String(o[k] === null || o[k] === undefined ? '' : o[k]); });
      if (I.col.updatedAt >= 0) row[I.col.updatedAt] = Utilities.formatDate(new Date(op.m || Date.now()), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm');
      if (I.col.mtime >= 0) row[I.col.mtime] = String(op.m || Date.now());
      if (r) I.sh.getRange(r, 1, 1, I.m.lc).setValues([row]);
      else {
        const nr = I.sh.getLastRow() + 1;
        I.sh.getRange(nr, 1, 1, I.m.lc).setNumberFormat('@').setValues([row]);
        I.m.linha[id] = nr;
      }
    } catch (err) {
      erros.push((op.t || '?') + ' ' + (op.id || (op.o && op.o.id) || '') + ': ' + (err && err.message || err));
    }
  });
  if (hist.length) {
    const h = ss.getSheetByName('Historico');
    h.getRange(h.getLastRow() + 1, 1, hist.length, 3).setValues(hist);
  }
  return erros;
}

/* ================= FITOCLIMA: experiências ================= */

/** Guarda o PDF de uma experiência na pasta Criocaixas › Experiências e liga-o à experiência. */
function guardarPdf_(ss, id, nome, b64) {
  const base = pastaBase_(), it = base.getFoldersByName('Experiências');
  const pasta = it.hasNext() ? it.next() : base.createFolder('Experiências');
  const nomeF = String(nome || id || 'experiencia').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf';
  const velhos = pasta.getFilesByName(nomeF);
  while (velhos.hasNext()) velhos.next().setTrashed(true);
  const f = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(String(b64 || '')), 'application/pdf', nomeF));
  const sh = ss.getSheetByName('Experiencias'), m = mapa_(sh), r = m.linha[id];
  if (r) sh.getRange(r, m.head.indexOf('PDF') + 1).setValue(f.getUrl());
  return f.getUrl();
}

function guardarExperiencia(pin, o) {
  verificar_(pin);
  return comLock_(() => {
    const ss = folha_();
    const novo = !o.id;
    const id = gravar_(ss.getSheetByName('Experiencias'), EX_COLS, EX_EDITAVEIS, [o], 'EX', 3)[0];
    registar_(id, (novo ? 'Experiência nova: ' : 'Experiência alterada: ') + (o.name || ''));
    const d = lerTudo_(); d.ultimo = id; return d;
  });
}

function apagarExperiencia(pin, id) {
  verificar_(pin);
  return comLock_(() => {
    apagar_(folha_().getSheetByName('Experiencias'), id);
    registar_(id, 'Experiência apagada');
    return lerTudo_();
  });
}

function guardarPdfExp(pin, id, nome, b64) {
  verificar_(pin);
  return comLock_(() => { guardarPdf_(folha_(), id, nome, b64); return lerTudo_(); });
}
