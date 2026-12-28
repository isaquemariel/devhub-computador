const HOSTS_DENTRO = [
  /^(www\.)?devocionalzeiros\.com\.br$/,
  /^devocionalzeiros\.lovable\.app$/,
  /^oauth\.lovable\.app$/,
  /^lovable\.dev$/,
  /^qwkitwlppplhiabquxsx\.supabase\.co$/,
  /^accounts\.google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/,
  /^accounts\.youtube\.com$/,
  /^gds\.google\.com$/
];
function mesmaOrigem(url, origem) {
  try {
    return new URL(url).origin === origem;
  } catch {
    return false;
  }
}
const chaveLocal = (url) => {
  try {
    const u = new URL(String(url));
    return u.protocol === "file:" ? decodeURIComponent(u.pathname).replace(/\\/g, "/").toLowerCase() : null;
  } catch {
    return null;
  }
};
function criarRegras(origemDoApp, protocolo, paginasLocais = []) {
  const locais = paginasLocais.map(chaveLocal).filter(Boolean);
  const hostDe = (url) => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  };
  const ehLocal = (url) => {
    const k = typeof url === "string" && url.startsWith("file:") ? chaveLocal(url) : null;
    return !!k && locais.includes(k);
  };
  const doApp = (url) => typeof url === "string" && (mesmaOrigem(url, origemDoApp) || ehLocal(url));
  const podeDentro = (url) => {
    if (typeof url !== "string") return false;
    if (doApp(url)) return true;
    if (!/^https:\/\//i.test(url)) return false;
    const h = hostDe(url);
    return HOSTS_DENTRO.some((r) => r.test(h));
  };
  const caminhoDoLink = (link) => {
    const resto = String(link).replace(/[\u0000-\u001f\u007f]/g, "").replace(new RegExp(`^${protocolo}:\\/*`, "i"), "");
    const caminho = "/" + resto.replace(/^\/+/, "");
    return caminho === "/" || /^\/[^/\\]/.test(caminho) ? caminho : "/";
  };
  const urlDoLink = (link, urlDoApp) => {
    try {
      const u = new URL(caminhoDoLink(link), urlDoApp);
      if (u.origin !== origemDoApp) return urlDoApp;
      u.pathname = u.pathname.replace(/^\/{2,}/, "/");
      if (/^\/auth\/app\b/i.test(u.pathname)) return urlDoApp;
      return u.toString();
    } catch {
      return urlDoApp;
    }
  };
  const emLogin = (urlAtual) => {
    try {
      const u = new URL(String(urlAtual));
      if (u.protocol !== "https:") return false;
      if (u.origin === origemDoApp) return u.pathname.startsWith("/~oauth");
      return /^oauth\.lovable\.app$/.test(u.hostname) || /^accounts\.google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(u.hostname);
    } catch {
      return false;
    }
  };
  const podeDentroDe = (url, urlAtual) => podeDentro(url) || emLogin(urlAtual) && /^https:\/\//i.test(String(url));
  return { podeDentro, podeDentroDe, emLogin, caminhoDoLink, urlDoLink, doApp, ehLocal };
}
function atalhoDe(input) {
  if (!input || input.type !== "keyDown") return null;
  const k = input.key || "", c = input.code || "";
  const ctrl = !!input.control && !input.alt && !input.meta;
  const alt = !!input.alt && !input.control && !input.meta && !input.shift;
  if (k === "F5" && !input.alt && !input.meta) return input.control || input.shift ? "recarregar-tudo" : "recarregar";
  if (ctrl && (k === "r" || k === "R")) return input.shift ? "recarregar-tudo" : "recarregar";
  if (k === "F11" && !input.control && !input.alt && !input.meta) return "tela-cheia";
  if (ctrl && (k === "=" || k === "+" || c === "NumpadAdd")) return "aumentar";
  if (ctrl && (k === "-" || k === "_" || c === "NumpadSubtract")) return "diminuir";
  if (ctrl && !input.shift && (k === "0" || c === "Numpad0")) return "tamanho-normal";
  if (alt && (k === "ArrowLeft" || k === "BrowserBack")) return "voltar";
  if (alt && (k === "ArrowRight" || k === "BrowserForward")) return "avancar";
  if (!input.control && !input.alt && !input.meta && k === "BrowserBack") return "voltar";
  if (!input.control && !input.alt && !input.meta && k === "BrowserForward") return "avancar";
  if (alt && k === "Home") return "inicio";
  if (ctrl && input.shift && (k === "i" || k === "I")) return "ferramentas";
  return null;
}
module.exports = { criarRegras, atalhoDe, mesmaOrigem, HOSTS_DENTRO };
