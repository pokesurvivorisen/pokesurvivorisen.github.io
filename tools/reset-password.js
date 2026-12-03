// Donne un nouveau mot de passe à un compte « pseudo + mot de passe » qui l'a oublié.
//
// Pourquoi ce script : Firebase ne garde que le hash des mots de passe (personne ne peut
// les relire), et ces comptes ont un e-mail interne qui ne reçoit rien (voir nameToEmail
// dans js/core/db.js), donc le lien « réinitialiser » de la console n'arrive jamais.
// On passe par l'API d'administration avec la clé du compte de service.
//
// Sans dépendance (Node 18+ : crypto et fetch intégrés), pour ne pas ajouter de node_modules.
// La clé du compte de service donne TOUS les droits sur le projet : la garder hors du dépôt.
//
// Usage (dans WSL) :
//   node tools/reset-password.js <clé.json> <pseudo>                  -> affiche le compte
//   node tools/reset-password.js <clé.json> <pseudo> <nouveau-mdp>    -> change le mot de passe
// La sauvegarde n'est pas touchée : l'uid reste le même.
'use strict';
const crypto = require('node:crypto'), fs = require('node:fs');

const NAME_DOMAIN = 'jugadores.pokesurvivor.net';   // le même que dans js/core/db.js

const [keyPath, name, pass] = process.argv.slice(2);
if (!keyPath || !name) {
  console.error('Usage : node tools/reset-password.js <clé.json> <pseudo> [nouveau-mdp]');
  process.exit(1);
}
if (pass !== undefined && pass.length < 6) {
  console.error('Firebase exige au moins 6 caractères.');
  process.exit(1);
}

/** Même codage que nameToEmail() dans js/core/db.js. */
function nameToEmail(n) {
  return [...Buffer.from(n.trim().toLowerCase(), 'utf8')].map(b => b.toString(16).padStart(2, '0')).join('') + '@' + NAME_DOMAIN;
}

const b64u = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');

/** Jeton OAuth du compte de service (JWT signé RS256 échangé chez Google). */
async function accessToken(key) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u({ alg: 'RS256', typ: 'JWT' });
  const body = b64u({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/identitytoolkit',
    aud: key.token_uri, iat: now, exp: now + 600 });
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(key.private_key).toString('base64url');
  const r = await fetch(key.token_uri, { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${sig}` }) });
  const j = await r.json();
  if (!r.ok) throw new Error('jeton refusé : ' + JSON.stringify(j));
  return j.access_token;
}

async function api(key, token, op, payload) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${key.project_id}/accounts:${op}`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload) });
  const j = await r.json();
  if (!r.ok) throw new Error(op + ' : ' + (j.error && j.error.message || JSON.stringify(j)));
  return j;
}

(async () => {
  const key = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
  const token = await accessToken(key);
  const email = nameToEmail(name);
  const found = await api(key, token, 'lookup', { email: [email] });
  const u = found.users && found.users[0];
  if (!u) { console.error(`Aucun compte pour « ${name} » (${email}).`); process.exit(2); }
  const google = (u.providerUserInfo || []).find(p => p.providerId === 'google.com');
  console.log(`Compte « ${name} » : uid ${u.localId}` + (google ? `, Gmail lié : ${google.email}` : '') +
    (u.disabled ? ' (DÉSACTIVÉ)' : ''));
  if (pass === undefined) return;
  await api(key, token, 'update', { localId: u.localId, password: pass });
  console.log('Mot de passe changé.');
})().catch(e => { console.error(e.message); process.exit(1); });
