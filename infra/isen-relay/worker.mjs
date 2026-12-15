/* ============ worker.mjs — relais ISEN de PokéSurvivor ISEN (Cloudflare Worker) ============
 * Pourquoi un relais : le navigateur n'a pas le droit de lire webAurion depuis le site du jeu
 * (CORS). Ce petit programme se connecte à l'ISEN à la place du joueur et lui rend son planning.
 * Il est le SEUL code du relais, public exprès : chacun peut vérifier ce qui suit.
 *
 *  - Le mot de passe n'est utilisé que dans login(), pour UNE requête vers auth3.isen-ouest.fr
 *    (le SSO de l'école), puis oublié. Il n'est écrit nulle part : pas de base de données, pas de
 *    KV, aucun console.* dans ce fichier. L'hébergeur (Vercel, voir api/relay.mjs) ne garde que peu de
 *    temps l'adresse appelée et le code de réponse, jamais le contenu des requêtes.
 *  - Ce que le relais rend : le planning, le nom affiché par Aurion et un jeton chiffré (AES-GCM,
 *    clé secrète TOKEN_KEY) qui contient la session SSO de l'école (ses cookies), jamais le mot de
 *    passe. Le jeton reste sur l'appareil du joueur et ne sert qu'à relire le planning ; il expire
 *    au bout de TOKEN_DAYS jours, ou avant si l'école ferme la session.
 *  - /unlink ferme la session à l'école (déconnexion SSO) : le jeton ne vaut plus rien.
 *  - Il ne parle qu'à web.isen-ouest.fr et auth3.isen-ouest.fr, en HTTPS, et ne répond qu'aux pages
 *    du jeu (ALLOWED_ORIGINS : un autre site ne peut pas s'en servir depuis un navigateur).
 *  - Lecture seule : il ne fait que ce qu'un élève fait en ouvrant son planning.
 *
 * Routes (POST, JSON) :
 *   /link      { user, pass, from, to }  → { name, events, token }
 *   /planning  { token, from, to }        → { name, events, token }   (401 expired : se reconnecter)
 *   /unlink    { token }                  → { ok }
 *   /ping      {}                         → { status, ms, to }   (diagnostic : l'ISEN répond-elle au relais ?)
 * from / to : millisecondes (au plus MAX_DAYS jours d'écart).
 * Événements : { id, title, start, end, cls, allDay } tels qu'Aurion les donne ; le jeu les lit
 * dans js/systems/isen.js (G.Isen.parse).
 *
 * Le chemin dans Aurion (SSO Keycloak en CAS, page d'accueil, lien « Planning », calendrier
 * PrimeFaces) suit celui d'isenjs (CorentinMre, licence MIT), réécrit sans dépendance.
 */
const AURION = 'https://web.isen-ouest.fr/webAurion';
const SSO = 'https://auth3.isen-ouest.fr/realms/ISEN/protocol/cas';
const HOSTS = /^(web|auth3)\.isen-ouest\.fr$/;
const UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0';
const MAX_DAYS = 120;     // planning demandé en une fois, au plus
const TOKEN_DAYS = 30;    // durée de vie maximale d'un jeton
const MAX_BODY = 8192;    // octets

class Fail extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

// ---------------- cookies (un petit bocal par hôte) ----------------

function setCookies(res) {
  if (typeof res.headers.getSetCookie === 'function') return res.headers.getSetCookie();
  const raw = res.headers.get('set-cookie');
  return raw ? raw.split(/,(?=\s*[^;,=\s]+=)/) : [];
}

/** jar : { 'hôte' ou '.domaine' : { nom: valeur } } */
function jarAdd(jar, url, res) {
  const host = new URL(url).hostname;
  for (const sc of setCookies(res)) {
    const [pair, ...attrs] = sc.split(';').map(s => s.trim());
    const i = pair.indexOf('=');
    if (i < 1) continue;
    const name = pair.slice(0, i), value = pair.slice(i + 1);
    const attr = k => { const a = attrs.find(x => x.toLowerCase().startsWith(k + '=')); return a ? a.slice(k.length + 1) : null; };
    const dom = attr('domain');
    const key = dom ? '.' + dom.replace(/^\./, '').toLowerCase() : host;
    const maxAge = attr('max-age'), exp = attr('expires');
    const dead = !value || (maxAge !== null && +maxAge <= 0) || (exp && Date.parse(exp) < Date.now());
    jar[key] = jar[key] || {};
    if (dead) delete jar[key][name]; else jar[key][name] = value;
  }
}

function cookieHeader(jar, host) {
  const out = [];
  for (const [k, list] of Object.entries(jar)) {
    const hit = k === host || (k[0] === '.' && (host === k.slice(1) || host.endsWith(k)));
    if (hit) for (const [n, v] of Object.entries(list)) out.push(n + '=' + v);
  }
  return out.join('; ');
}

/** Requête qui suit les redirections à la main (pour garder les cookies), seulement vers l'ISEN. */
async function go(jar, url, init = {}) {
  for (let n = 0; n < 12; n++) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !HOSTS.test(u.hostname)) throw new Fail(502, 'redirect');
    const headers = { 'User-Agent': UA, 'Accept-Language': 'fr-FR,fr;q=0.9', ...(init.headers || {}) };
    const ck = cookieHeader(jar, u.hostname);
    if (ck) headers.Cookie = ck;
    const res = await fetch(url, { method: init.method || 'GET', body: init.body, headers, redirect: 'manual' });
    jarAdd(jar, url, res);
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url).toString();
      if (res.status !== 307 && res.status !== 308) init = {};   // après un POST : GET
      continue;
    }
    return { url, status: res.status, text: await res.text() };
  }
  throw new Fail(502, 'redirects');
}

const form = obj => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(obj).toString() });
const onSso = p => new URL(p.url).hostname.startsWith('auth3.');

// ---------------- lecture du HTML (sans dépendance) ----------------

function decode(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|#39);/gi, (m, e) => {
    const l = e.toLowerCase();
    if (l[0] === '#') return String.fromCodePoint(l[1] === 'x' ? parseInt(l.slice(2), 16) : +l.slice(1));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[l];
  });
}

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = decode(m[3] !== undefined ? m[3] : m[4]);
  return out;
}

/** Tous les <input name value> de la page (comme isenjs). */
export function inputs(html) {
  const out = {};
  for (const m of html.matchAll(/<input\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (a.name) out[a.name] = a.value || '';
  }
  return out;
}

/** Adresse du formulaire de connexion de Keycloak. */
export function loginAction(html) {
  for (const m of html.matchAll(/<form\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (a.action && /login-actions\/authenticate/.test(a.action)) return a.action;
  }
  return null;
}

const text = h => decode(h.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Nom de l'élève en haut de webAurion. */
export function userName(html) {
  const m = html.match(/menuMonCompte[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>/i);
  return m ? text(m[1]).slice(0, 80) : '';
}

/** Paramètres du lien « Planning » de l'accueil : mojarra.jsfcljs(form, {'form:j_idt52':'form:j_idt52'}, ''). */
export function planningLink(html) {
  let best = null;
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const a = attrs('<a ' + m[1] + '>');
    const t = text(m[2]).toLowerCase();
    if (!a.onclick || !t.includes('planning') || /groupe|salle/.test(t)) continue;
    const params = {};
    for (const p of a.onclick.matchAll(/'([^']+)'\s*:\s*'([^']*)'/g)) params[p[1]] = p[2];
    if (!Object.keys(params).length) continue;
    if (t === 'planning' || t === 'mon planning') return params;
    best = best || params;
  }
  return best;
}

/** Id du calendrier PrimeFaces (le champ qui vaut « agendaWeek » s'appelle <id>_view). */
export function scheduleId(ins) {
  const k = Object.keys(ins).find(k => ins[k] === 'agendaWeek' && k.endsWith('_view'));
  return k ? k.slice(0, -5) : null;
}

/** Réponse partielle JSF : <update id="…"><![CDATA[{"events":[…]}]]></update> */
export function scheduleEvents(xml, id) {
  for (const m of xml.matchAll(/<update id="([^"]+)"><!\[CDATA\[([\s\S]*?)\]\]><\/update>/g)) {
    if (m[1] !== id) continue;
    const data = JSON.parse(m[2]);
    return (data.events || []).map(e => ({
      id: String(e.id || ''), title: String(e.title || ''), start: String(e.start || ''), end: String(e.end || ''),
      cls: String(e.className || ''), allDay: !!e.allDay
    }));
  }
  throw new Fail(502, 'schedule');
}

/** Décalage de Paris tel que le navigateur l'envoie (getTimezoneOffset en ms : -3600000 l'hiver). */
function parisOffset(ms) {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'shortOffset' })
      .formatToParts(new Date(ms)).find(x => x.type === 'timeZoneName').value;   // « GMT+1 »
    const m = p.match(/GMT([+-]\d+)(?::(\d+))?/);
    if (m) return -(+m[1] * 60 + (m[2] ? Math.sign(+m[1]) * +m[2] : 0)) * 60000;
  } catch (e) { /* plus bas */ }
  return -3600000;
}

// ---------------- Aurion ----------------

async function login(user, pass) {
  const jar = {};
  let p = await go(jar, AURION + '/');
  const action = onSso(p) ? loginAction(p.text) : null;
  if (!action) throw new Fail(502, 'sso');
  p = await go(jar, action, form({ username: user, password: pass, rememberMe: 'on', credentialId: '' }));
  if (onSso(p)) throw new Fail(401, 'bad_login');   // toujours sur la page de connexion
  return jar;
}

/** Reprend la session SSO du jeton : l'école renvoie vers Aurion sans mot de passe tant qu'elle est ouverte. */
async function resume(jar) {
  const p = await go(jar, AURION + '/');
  if (onSso(p)) throw new Fail(401, 'expired');
}

async function planning(jar, from, to) {
  const home = await go(jar, AURION + '/?portail=false');
  if (onSso(home)) throw new Fail(401, 'expired');
  const main = inputs(home.text);
  const link = planningLink(home.text);
  if (!link) throw new Fail(502, 'menu');
  await go(jar, AURION + '/faces/MainMenuPage.xhtml', form({ ...main, ...link }));
  const page = await go(jar, AURION + '/faces/Planning.xhtml');
  const ins = inputs(page.text);
  const id = scheduleId(ins);
  if (!id) throw new Fail(502, 'calendar');
  const res = await go(jar, AURION + '/faces/Planning.xhtml', {
    ...form({
      ...ins,
      'javax.faces.partial.ajax': 'true', 'javax.faces.source': id,
      'javax.faces.partial.execute': id, 'javax.faces.partial.render': id,
      [id]: id, [id + '_start']: String(from), [id + '_end']: String(to),
      'form:offsetFuseauNavigateur': String(parisOffset(from))
    }),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Faces-Request': 'partial/ajax' }
  });
  return { name: userName(home.text), events: scheduleEvents(res.text, id) };
}

// ---------------- jeton chiffré (AES-GCM) ----------------

const b64 = {
  enc: u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
};

async function key(env) {
  if (!env.TOKEN_KEY) throw new Fail(500, 'config');
  const raw = b64.dec(env.TOKEN_KEY);
  if (raw.length !== 32) throw new Fail(500, 'config');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Seuls les cookies du SSO partent dans le jeton (pas ceux d'Aurion, qui expirent vite). */
async function seal(env, jar, exp) {
  const sso = {};
  for (const [k, v] of Object.entries(jar)) if (k.includes('auth3') || k === '.isen-ouest.fr') sso[k] = v;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify({ v: 1, exp, jar: sso }));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(env), data));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return b64.enc(out);
}

async function unseal(env, token) {
  if (typeof token !== 'string' || token.length > 6000) throw new Fail(401, 'expired');
  let t;
  try {
    const raw = b64.dec(token);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, await key(env), raw.slice(12));
    t = JSON.parse(new TextDecoder().decode(pt));
  } catch (e) {
    if (e instanceof Fail) throw e;
    throw new Fail(401, 'expired');
  }
  if (!t || t.v !== 1 || !(t.exp > Date.now())) throw new Fail(401, 'expired');
  return t;
}

function span(b) {
  const from = Math.floor(+b.from), to = Math.floor(+b.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > MAX_DAYS * 864e5) throw new Fail(400, 'range');
  return [from, to];
}

// ---------------- point d'entrée ----------------

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const ok = allowed.includes(origin);
    const cors = ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
                        'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
                    : { Vary: 'Origin' };
    const json = (status, body) => new Response(JSON.stringify(body),
      { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: cors });
    if (!ok) return json(403, { error: 'origin' });
    if (req.method !== 'POST') return json(405, { error: 'method' });

    let b;
    try {
      const t = await req.text();
      if (t.length > MAX_BODY) throw 0;
      b = JSON.parse(t);
      if (!b || typeof b !== 'object') throw 0;
    } catch (e) { return json(400, { error: 'body' }); }

    const path = new URL(req.url).pathname.replace(/\/+$/, '');
    try {
      if (path === '/link') {
        const [from, to] = span(b);
        const user = typeof b.user === 'string' ? b.user.trim() : '';
        const pass = typeof b.pass === 'string' ? b.pass : '';
        if (!user || !pass || user.length > 100 || pass.length > 200) throw new Fail(400, 'fields');
        const jar = await login(user, pass);
        const out = await planning(jar, from, to);
        return json(200, { ...out, token: await seal(env, jar, Date.now() + TOKEN_DAYS * 864e5) });
      }
      if (path === '/planning') {
        const [from, to] = span(b);
        const t = await unseal(env, b.token);
        await resume(t.jar);
        const out = await planning(t.jar, from, to);
        return json(200, { ...out, token: await seal(env, t.jar, t.exp) });
      }
      if (path === '/ping') {
        // Diagnostic : l'ISEN répond-elle au relais ? Une requête sur l'accueil d'Aurion, aucune donnée d'élève.
        const t = Date.now();
        try {
          const r = await fetch(AURION + '/', { headers: { 'User-Agent': UA }, redirect: 'manual' });
          return json(200, { status: r.status, ms: Date.now() - t, to: (r.headers.get('location') || '').split('?')[0] });
        } catch (e) { return json(200, { fail: String((e && e.message) || e).slice(0, 200), ms: Date.now() - t }); }
      }
      if (path === '/unlink') {
        try { const t = await unseal(env, b.token); await go(t.jar, SSO + '/logout'); } catch (e) { /* déjà fermée */ }
        return json(200, { ok: true });
      }
      return json(404, { error: 'path' });
    } catch (e) {
      // Jamais le message d'une erreur inconnue (il pourrait contenir une réponse de l'école).
      return e instanceof Fail ? json(e.status, { error: e.code }) : json(502, { error: 'aurion' });
    }
  }
};
