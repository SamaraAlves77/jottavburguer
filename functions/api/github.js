// functions/api/github.js
// Cloudflare Pages Function — proxy do painel admin para a API do GitHub.
// Segurança: só aceita quem manda a senha do painel (conferida aqui no servidor)
// e só mexe nas pastas data/ e imagens/ deste repositório.

const DONO = 'SamaraAlves77';
const REPO = 'jottavburguer';
const BASE = `${DONO}/${REPO}/contents/`;
const PASTAS = /^(data|imagens)\/[A-Za-z0-9._\-\/]+$/;

async function sha256(texto) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function iguais(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function onRequest(context) {
  const { request, env } = context;
  const origem = new URL(request.url).origin;
  const headers = {
    'Access-Control-Allow-Origin': origem,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
  const resposta = (obj, status) => new Response(JSON.stringify(obj), { status, headers });

  if (request.method === 'OPTIONS') return new Response('', { status: 204, headers });
  if (request.method !== 'POST') return resposta({ error: 'Método não permitido' }, 405);

  const token = env.GITHUB_TOKEN;
  if (!token) return resposta({ error: 'GITHUB_TOKEN não configurado' }, 500);

  let body;
  try { body = await request.json(); } catch (e) { return resposta({ error: 'Body inválido' }, 400); }

  const { caminho, metodo = 'GET', payload = null, senha } = body || {};
  const gh = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'Cloudflare-Pages-Function',
    'Content-Type': 'application/json',
  };

  // 1) senha do painel, conferida no servidor
  if (!senha || typeof senha !== 'string') return resposta({ message: 'Entre de novo no painel.' }, 401);
  let hashCerto = env.ADMIN_SENHA_HASH || '';
  if (!hashCerto) {
    try {
      const r = await fetch(`https://api.github.com/repos/${BASE}data/config.json`, { headers: gh });
      const j = await r.json();
      const cfg = JSON.parse(decodeURIComponent(escape(atob(String(j.content || '').replace(/\n/g, '')))));
      hashCerto = (cfg.admin && cfg.admin.senha_hash) || '';
    } catch (e) { return resposta({ error: 'Não deu para conferir a senha.' }, 500); }
  }
  if (!hashCerto || !iguais(await sha256(senha), hashCerto)) return resposta({ message: 'Senha incorreta.' }, 401);

  // 2) só este repositório, só data/ e imagens/, só ler e gravar
  if (typeof caminho !== 'string' || !caminho.startsWith(BASE)) return resposta({ error: 'Caminho não permitido' }, 403);
  const arquivo = caminho.slice(BASE.length);
  if (!PASTAS.test(arquivo) || arquivo.includes('..')) return resposta({ error: 'Caminho não permitido' }, 403);
  if (metodo !== 'GET' && metodo !== 'PUT') return resposta({ error: 'Operação não permitida' }, 403);

  const opcoes = { method: metodo, headers: gh };
  if (payload && metodo === 'PUT') opcoes.body = JSON.stringify(payload);
  try {
    const r = await fetch(`https://api.github.com/repos/${caminho}`, opcoes);
    const data = await r.json();
    return resposta(data, r.status);
  } catch (e) {
    return resposta({ error: e.message }, 500);
  }
}
