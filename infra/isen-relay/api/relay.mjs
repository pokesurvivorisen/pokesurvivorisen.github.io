/* api/relay.mjs — le relais ISEN sur Vercel (le pare-feu de l'ISEN bloque Cloudflare : 522 le 15-12-2026).
 * Simple adaptateur : tout le travail est dans ../worker.mjs, le même fichier que sur Cloudflare.
 * vercel.json envoie toutes les adresses ici avec ?route=<chemin> ; on rend à worker.mjs l'adresse
 * d'origine (/link, /planning, /unlink, /ping) et les variables ALLOWED_ORIGINS et TOKEN_KEY.
 */
import relay from '../worker.mjs';

async function handle(req) {
  const u = new URL(req.url);
  const r = u.searchParams.get('route');
  u.pathname = r !== null ? '/' + r.replace(/^\/+/, '') : (u.pathname.replace(/^\/api\/relay/, '') || '/');
  u.search = '';
  const body = req.method === 'POST' ? await req.text() : undefined;
  return relay.fetch(new Request(u, { method: req.method, headers: req.headers, body }),
    { ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS, TOKEN_KEY: process.env.TOKEN_KEY });
}

export const GET = handle, POST = handle, OPTIONS = handle;
