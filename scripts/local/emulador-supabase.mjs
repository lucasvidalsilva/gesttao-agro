/**
 * Emulador mínimo do Supabase (login e arquivos) para desenvolver e testar sem
 * Docker. Só atende em 127.0.0.1 e imita apenas as rotas que o sistema usa.
 * Passar aqui não prova o serviço real: conferir também em um projeto Supabase.
 */
import { createHmac, generateKeyPairSync, randomBytes, randomUUID, scryptSync, sign, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32(bytes) {
  const bits = [...bytes].map((b) => b.toString(2).padStart(8, "0")).join("");
  return bits.match(/.{5}/g).map((g) => BASE32[parseInt(g, 2)]).join("");
}

/** TOTP (RFC 6238), SHA-1, 6 dígitos, 30 s. */
export function codigoTotp(segredo, agora = Date.now()) {
  const bits = [...segredo].map((c) => BASE32.indexOf(c).toString(2).padStart(5, "0")).join("");
  const chave = Buffer.from(bits.match(/.{8}/g).map((g) => parseInt(g, 2)));
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(agora / 30000)));
  const h = createHmac("sha1", chave).update(contador).digest();
  const pos = h[19] & 15;
  return String((h.readUInt32BE(pos) & 0x7fffffff) % 1e6).padStart(6, "0");
}

export async function iniciarEmulador({ porta, chavePublica, chaveSecreta }) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const kid = randomUUID();
  const url = `http://127.0.0.1:${porta}`;
  const usuarios = new Map();
  const sessoes = new Map(); // refresh token -> { userId, aal, sessionId }
  const arquivos = new Map();

  const hash = (senha, sal) => scryptSync(senha, sal, 32);
  const publico = (u) => ({
    id: u.id, aud: "authenticated", role: "authenticated", email: u.email,
    email_confirmed_at: u.criado, created_at: u.criado, updated_at: u.criado,
    app_metadata: {}, user_metadata: {}, identities: [],
    factors: u.fatores.map(({ id, status, segredo: _s, ...f }) => ({ id, status, ...f })),
  });

  function novaSessao(u, aal, sessionId = randomUUID()) {
    const agora = Math.floor(Date.now() / 1000);
    const parte = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const corpo = `${parte({ alg: "ES256", typ: "JWT", kid })}.${parte({
      iss: `${url}/auth/v1`, sub: u.id, aud: "authenticated", role: "authenticated", email: u.email,
      iat: agora, exp: agora + 3600, aal, session_id: sessionId, amr: [{ method: "password", timestamp: agora }],
    })}`;
    const assinatura = sign("sha256", Buffer.from(corpo), { key: privateKey, dsaEncoding: "ieee-p1363" });
    const refresh = randomBytes(12).toString("hex");
    sessoes.set(refresh, { userId: u.id, aal, sessionId });
    return {
      access_token: `${corpo}.${assinatura.toString("base64url")}`, token_type: "bearer",
      expires_in: 3600, expires_at: agora + 3600, refresh_token: refresh, user: publico(u),
    };
  }

  function quemE(req) {
    const [cab, dados, ass] = (req.headers.authorization ?? "").replace(/^Bearer /, "").split(".");
    if (!cab || !dados || !ass) return null;
    const esperado = JSON.parse(Buffer.from(cab, "base64url")).kid === kid;
    const claims = JSON.parse(Buffer.from(dados, "base64url"));
    return esperado && usuarios.has(claims.sub) ? { usuario: usuarios.get(claims.sub), claims } : null;
  }

  const servidor = createServer(async (req, res) => {
    const responder = (status, corpo) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(corpo === undefined ? "" : JSON.stringify(corpo));
    };
    const falhar = (status, code) => responder(status, { code: status, error_code: code, msg: code });
    try {
      const partes = [];
      for await (const p of req) partes.push(p);
      const bruto = Buffer.concat(partes);
      const json = () => (bruto.length ? JSON.parse(bruto) : {});
      const { pathname, searchParams } = new URL(req.url, url);
      const rota = `${req.method} ${pathname}`;
      const admin = req.headers.apikey === chaveSecreta;
      let m;

      if (rota === "GET /auth/v1/.well-known/jwks.json") {
        return responder(200, { keys: [{ ...publicKey.export({ format: "jwk" }), kid, alg: "ES256", use: "sig", key_ops: ["verify"] }] });
      }
      if (!admin && req.headers.apikey !== chavePublica) return falhar(401, "no_authorization");

      if (rota === "POST /auth/v1/token") {
        const c = json();
        if (searchParams.get("grant_type") === "refresh_token") {
          const s = sessoes.get(c.refresh_token);
          if (!s || !usuarios.has(s.userId)) return falhar(400, "refresh_token_not_found");
          sessoes.delete(c.refresh_token);
          return responder(200, novaSessao(usuarios.get(s.userId), s.aal, s.sessionId));
        }
        const u = [...usuarios.values()].find((x) => x.email === c.email);
        if (!u || !timingSafeEqual(u.hash, hash(c.password, u.sal))) return falhar(400, "invalid_credentials");
        return responder(200, novaSessao(u, "aal1"));
      }

      if (pathname.startsWith("/auth/v1/admin/users")) {
        if (!admin) return falhar(403, "not_admin");
        const c = json();
        if (req.method === "POST") {
          if ([...usuarios.values()].some((x) => x.email === c.email)) return falhar(422, "email_exists");
          const sal = randomBytes(16);
          const u = { id: c.id ?? randomUUID(), email: c.email, sal, hash: hash(c.password, sal), criado: new Date().toISOString(), fatores: [] };
          usuarios.set(u.id, u);
          return responder(200, publico(u));
        }
        const u = usuarios.get(pathname.split("/").pop());
        if (!u) return falhar(404, "user_not_found");
        if (req.method === "DELETE") usuarios.delete(u.id);
        else if (c.password) u.hash = hash(c.password, u.sal);
        return responder(200, publico(u));
      }

      if ((m = pathname.match(/^\/storage\/v1\/object\/([^/]+)\/?(.*)$/))) {
        if (!admin) return falhar(403, "Unauthorized");
        const nome = decodeURIComponent(m[2]);
        if (req.method === "POST") {
          if (arquivos.has(nome)) return falhar(409, "Duplicate");
          arquivos.set(nome, { bytes: bruto, tipo: req.headers["content-type"] });
          return responder(200, { Id: randomUUID(), Key: `${m[1]}/${nome}` });
        }
        if (req.method === "DELETE") {
          json().prefixes.forEach((p) => arquivos.delete(p));
          return responder(200, []);
        }
        const a = arquivos.get(nome);
        if (!a) return falhar(404, "not_found");
        res.writeHead(200, { "content-type": a.tipo });
        return res.end(a.bytes);
      }

      const eu = quemE(req);
      if (!eu) return falhar(401, "bad_jwt");
      const { usuario, claims } = eu;

      if (rota === "GET /auth/v1/user") return responder(200, publico(usuario));
      if (rota === "POST /auth/v1/logout") {
        for (const [t, s] of sessoes) if (s.sessionId === claims.session_id) sessoes.delete(t);
        return responder(204);
      }
      if (rota === "POST /auth/v1/factors") {
        const segredo = base32(randomBytes(20));
        const f = { id: randomUUID(), status: "unverified", factor_type: "totp", friendly_name: "", segredo };
        usuario.fatores.push(f);
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text y="6" font-size="3">QR local</text></svg>';
        return responder(200, { id: f.id, type: "totp", friendly_name: "", totp: { qr_code: svg, secret: segredo, uri: `otpauth://totp/local?secret=${segredo}` } });
      }
      if ((m = pathname.match(/^\/auth\/v1\/factors\/([^/]+)(?:\/(challenge|verify))?$/))) {
        const f = usuario.fatores.find((x) => x.id === m[1]);
        if (!f) return falhar(404, "mfa_factor_not_found");
        if (req.method === "DELETE") {
          if (f.status === "verified" && claims.aal !== "aal2") return falhar(403, "insufficient_aal");
          usuario.fatores = usuario.fatores.filter((x) => x !== f);
          return responder(200, { id: f.id });
        }
        if (m[2] === "challenge") return responder(200, { id: randomUUID(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 });
        const codigo = json().code;
        if (![0, -30000, 30000].some((d) => codigoTotp(f.segredo, Date.now() + d) === codigo)) return falhar(422, "mfa_verification_failed");
        f.status = "verified";
        return responder(200, novaSessao(usuario, "aal2", claims.session_id));
      }
      return falhar(404, `rota_nao_emulada ${rota}`);
    } catch (e) {
      console.error("[emulador]", e);
      if (!res.headersSent) falhar(500, "unexpected_failure");
    }
  });

  await new Promise((ok, erro) => servidor.once("error", erro).listen(porta, "127.0.0.1", ok));
  return { url, arquivos, parar: () => new Promise((ok) => { servidor.closeAllConnections(); servidor.close(ok); }) };
}
