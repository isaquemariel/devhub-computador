const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { app, BrowserWindow, Menu, shell, session, ipcMain, dialog } = require("electron");
const { autoUpdater } = require("electron-updater");
const { lerJanela, lembrarJanela } = require("./janela");
const { criarRegras, atalhoDe, mesmaOrigem } = require("./regras");
const URL_APP = !app.isPackaged && process.env.DZ_URL || "https://devocionalzeiros.com.br/";
const ORIGEM_APP = new URL(URL_APP).origin;
const PROTOCOLO = "devocionalzeiros";
const PAGINA_DE_DOWNLOAD = "https://github.com/isaquemariel/devhub-computador/releases/latest";
const MAC = process.platform === "darwin";
const OFFLINE = path.join(__dirname, "offline.html");
const URL_OFFLINE = pathToFileURL(OFFLINE).toString();
const { podeDentroDe, urlDoLink, doApp } = criarRegras(ORIGEM_APP, PROTOCOLO, [URL_OFFLINE]);
const ehLinkDoApp = (a) => typeof a === "string" && a.toLowerCase().startsWith(`${PROTOCOLO}:`);
const abrirFora = (url) => {
  let u;
  try {
    u = new URL(url);
  } catch {
    return;
  }
  if (/^(https?:|mailto:)$/i.test(u.protocol)) shell.openExternal(u.toString()).catch(() => void 0);
};
let janela = null;
let estadoAtualizacao = { estado: app.isPackaged ? "parado" : "dev" };
let linkPendente = null;
let ultimaDoApp = URL_APP;
const primeira = app.requestSingleInstanceLock();
if (!primeira) app.quit();
else iniciar();
function iniciar() {
  app.on("second-instance", (_e, argv) => {
    const link = argv.find(ehLinkDoApp);
    if (janela) {
      if (janela.isMinimized()) janela.restore();
      janela.show();
      janela.focus();
    }
    if (link) abrirLink(link);
  });
  if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient(PROTOCOLO, process.execPath, [path.resolve(process.argv[1])]);
  else app.setAsDefaultProtocolClient(PROTOCOLO);
  app.on("open-url", (e, url) => {
    e.preventDefault();
    if (janela) abrirLink(url);
    else {
      linkPendente = url;
      if (app.isReady()) criarJanela();
    }
  });
  const primeiroLink = process.argv.find(ehLinkDoApp);
  if (primeiroLink) linkPendente = primeiroLink;
  app.on("web-contents-created", (_e, wc) => {
    wc.on("will-attach-webview", (ev) => ev.preventDefault());
  });
  app.whenReady().then(async () => {
    if (process.platform === "win32") app.setAppUserModelId("br.com.devocionalzeiros.desktop");
    configurarSessao();
    montarMenu();
    montarPonte();
    await conferirSiteNaAbertura();
    criarJanela();
    configurarAtualizacao();
    vigiarSite();
    app.on("activate", () => {
      if (!janela) criarJanela();
    });
  });
  app.on("window-all-closed", () => {
    if (!MAC) app.quit();
  });
}
function abrirLink(link) {
  if (!janela) return;
  janela.loadURL(urlDoLink(link, URL_APP));
}
function criarJanela() {
  const est = lerJanela();
  janela = new BrowserWindow({
    width: est.width,
    height: est.height,
    x: est.x,
    y: est.y,
    minWidth: 960,
    minHeight: 620,
    show: false,
    backgroundColor: "#0e1a3d",
    title: "Devocionalzeiros",
    icon: path.join(__dirname, "recursos", "icone-app.png"),
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: true,
      additionalArguments: [`--dz-origem=${ORIGEM_APP}`, `--dz-versao=${app.getVersion()}`]
    }
  });
  if (!MAC) janela.setMenu(null);
  janela.setMenuBarVisibility(false);
  if (est.maximizada) janela.maximize();
  lembrarJanela(janela);
  const mostrar = () => {
    if (janela && !janela.isDestroyed() && !janela.isVisible()) janela.show();
  };
  janela.once("ready-to-show", mostrar);
  setTimeout(mostrar, 5e3);
  const wc = janela.webContents;
  wc.setVisualZoomLevelLimits(1, 1).catch(() => void 0);
  wc.setWindowOpenHandler(({ url }) => {
    if (mesmaOrigem(url, ORIGEM_APP)) wc.loadURL(url);
    else if (ehLinkDoApp(url)) abrirLink(url);
    else abrirFora(url);
    return { action: "deny" };
  });
  const vigiar = (e) => {
    if (e.isMainFrame === false) return;
    const url = e.url;
    if (podeDentroDe(url, wc.getURL())) return;
    e.preventDefault();
    if (ehLinkDoApp(url)) abrirLink(url);
    else abrirFora(url);
  };
  wc.on("will-navigate", vigiar);
  wc.on("will-redirect", vigiar);
  const lembrar = (_e, url) => {
    if (mesmaOrigem(url, ORIGEM_APP)) ultimaDoApp = url;
  };
  wc.on("did-navigate", (e, url) => {
    lembrar(e, url);
    buildDaPagina = null;
    carregouEm = Date.now();
  });
  const sumiu = () => {
    if (!escondidaDesde) escondidaDesde = Date.now();
  };
  const voltou = () => {
    const longe = escondidaDesde && Date.now() - escondidaDesde >= VOLTA_CONTA_COMO_ABERTURA_MS;
    escondidaDesde = 0;
    if (longe) void conferirSite(true).then(() => aplicarSiteNovo("volta"));
    else void conferirSite();
  };
  janela.on("minimize", sumiu);
  janela.on("hide", sumiu);
  janela.on("restore", voltou);
  janela.on("show", voltou);
  janela.on("focus", () => {
    if (!escondidaDesde) void conferirSite();
  });
  wc.on("did-navigate-in-page", (e, url, principal) => {
    if (principal) lembrar(e, url);
  });
  if (!MAC) {
    wc.on("before-input-event", (e, input) => {
      const acao = atalhoDe(input);
      if (acao && executar(acao)) e.preventDefault();
    });
    janela.on("app-command", (_e, cmd) => {
      if (cmd === "browser-backward") executar("voltar");
      else if (cmd === "browser-forward") executar("avancar");
    });
  }
  wc.on("did-fail-load", (_e, codigo, _desc, url, principal) => {
    if (!principal || codigo === -3) return;
    if (url.startsWith("file://")) return;
    if (mesmaOrigem(url, ORIGEM_APP)) ultimaDoApp = url;
    janela.loadFile(OFFLINE);
  });
  const quedas = [];
  wc.on("render-process-gone", (_e, d) => {
    if (d.reason === "clean-exit") return;
    const agora = Date.now();
    while (quedas.length && agora - quedas[0] > 2 * 60 * 1e3) quedas.shift();
    quedas.push(agora);
    if (quedas.length <= 3) {
      setTimeout(() => {
        if (janela && !janela.isDestroyed()) janela.loadURL(ultimaDoApp);
      }, 800 * quedas.length);
      return;
    }
    quedas.length = 0;
    dialog.showMessageBox(janela, {
      type: "warning",
      buttons: ["Recarregar", "Fechar o app"],
      defaultId: 0,
      cancelId: 0,
      title: "Devocionalzeiros",
      message: "O app parou algumas vezes seguidas.",
      detail: "Pode ser falta de memória ou o vídeo do computador. Feche outros programas pesados e tente de novo."
    }).then(({ response }) => {
      if (response === 1) app.quit();
      else if (janela && !janela.isDestroyed()) janela.loadURL(URL_APP);
    }).catch(() => void 0);
  });
  const inicial = linkPendente ? urlDoLink(linkPendente, URL_APP) : URL_APP;
  linkPendente = null;
  janela.loadURL(inicial);
  janela.on("closed", () => {
    janela = null;
  });
}
function executar(acao) {
  if (!janela || janela.isDestroyed()) return false;
  const wc = janela.webContents;
  const nav = wc.navigationHistory;
  const zoom = (d) => wc.setZoomLevel(d === 0 ? 0 : Math.max(-3, Math.min(3, wc.getZoomLevel() + d)));
  switch (acao) {
    case "recarregar":
      wc.reload();
      return true;
    case "recarregar-tudo":
      wc.reloadIgnoringCache();
      return true;
    case "tela-cheia":
      janela.setFullScreen(!janela.isFullScreen());
      return true;
    case "aumentar":
      zoom(0.5);
      return true;
    case "diminuir":
      zoom(-0.5);
      return true;
    case "tamanho-normal":
      zoom(0);
      return true;
    case "voltar":
      if (nav.canGoBack()) nav.goBack();
      return true;
    case "avancar":
      if (nav.canGoForward()) nav.goForward();
      return true;
    case "inicio":
      janela.loadURL(URL_APP);
      return true;
    case "ferramentas":
      wc.toggleDevTools();
      return true;
    default:
      return false;
  }
}
function montarMenu() {
  if (!MAC) {
    Menu.setApplicationMenu(null);
    return;
  }
  const item = (label, accelerator, acao) => ({ label, accelerator, click: () => executar(acao) });
  const modelo = [
    { role: "appMenu", label: "Devocionalzeiros" },
    { role: "editMenu", label: "Editar" },
    {
      label: "Visualizar",
      submenu: [
        item("Página inicial", "Cmd+Shift+H", "inicio"),
        item("Voltar", "Cmd+[", "voltar"),
        item("Avançar", "Cmd+]", "avancar"),
        { type: "separator" },
        item("Recarregar", "Cmd+R", "recarregar"),
        item("Recarregar tudo", "Cmd+Shift+R", "recarregar-tudo"),
        { type: "separator" },
        item("Tela cheia", "Ctrl+Cmd+F", "tela-cheia"),
        item("Aumentar", "Cmd+=", "aumentar"),
        item("Diminuir", "Cmd+-", "diminuir"),
        item("Tamanho normal", "Cmd+0", "tamanho-normal"),
        { type: "separator" },
        { label: "Procurar atualização", click: () => verificarAtualizacao(true) },
        item("Ferramentas do desenvolvedor", "Alt+Cmd+I", "ferramentas")
      ]
    },
    { role: "windowMenu", label: "Janela" }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo));
}
function enviar(estado) {
  estadoAtualizacao = { ...estadoAtualizacao, ...estado };
  if (janela && !janela.isDestroyed()) janela.webContents.send("dz:atualizacao", estadoAtualizacao);
}
function verificarAtualizacao(pedida = false) {
  if (!app.isPackaged) {
    enviar({ estado: "dev" });
    return;
  }
  if (estadoAtualizacao.estado === "pronta" || estadoAtualizacao.estado === "baixando") {
    enviar({});
    return;
  }
  autoUpdater.checkForUpdates().catch((e) => {
    if (pedida) enviar({ estado: "erro", mensagem: String(e && e.message || e).slice(0, 200) });
  });
}
function configurarAtualizacao() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = !MAC;
  autoUpdater.autoInstallOnAppQuit = !MAC;
  autoUpdater.allowPrerelease = false;
  autoUpdater.on("checking-for-update", () => enviar({ estado: "procurando" }));
  autoUpdater.on("update-available", (i) => enviar({ estado: MAC ? "disponivel" : "baixando", versao: i.version, porcento: 0 }));
  autoUpdater.on("update-not-available", () => enviar({ estado: "em-dia", versao: void 0 }));
  autoUpdater.on("download-progress", (p) => enviar({ estado: "baixando", porcento: Math.round(p.percent || 0) }));
  autoUpdater.on("update-downloaded", (i) => enviar({ estado: "pronta", versao: i.version }));
  autoUpdater.on("error", (e) => {
    if (estadoAtualizacao.estado === "pronta") return;
    enviar({ estado: "erro", mensagem: String(e && e.message || e).slice(0, 200) });
  });
  setTimeout(() => verificarAtualizacao(), 8e3);
  setInterval(() => verificarAtualizacao(), 4 * 60 * 60 * 1e3);
}
const ARQ_BUILD = () => path.join(app.getPath("userData"), "site-build.txt");
const buildValido = (b) => typeof b === "string" && /^[\w.-]{1,64}$/.test(b);
let buildDoServidor = null;
let buildDaPagina = null;
let carregouEm = 0;
let siteNovo = null;
let escondidaDesde = 0;
const VOLTA_CONTA_COMO_ABERTURA_MS = 30 * 6e4;
let conferindo = false;
let ultimaConferencia = 0;
function lerBuildGuardado() {
  try {
    const b = fs.readFileSync(ARQ_BUILD(), "utf8").trim();
    return buildValido(b) ? b : null;
  } catch {
    return null;
  }
}
function guardarBuild(b) {
  try {
    fs.writeFileSync(ARQ_BUILD(), b);
  } catch {
  }
}
async function buildPublicado(prazo = 8e3) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), prazo);
  try {
    const r = await session.defaultSession.fetch(`${ORIGEM_APP}/version.json?t=${Date.now()}`, {
      cache: "no-store",
      headers: { "cache-control": "no-cache" },
      signal: ctl.signal
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j && buildValido(j.build) ? j.build : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
async function apagarConteudoVelho() {
  const s = session.defaultSession;
  await Promise.allSettled([
    s.clearCache(),
    s.clearStorageData({ origin: ORIGEM_APP, storages: ["serviceworkers", "cachestorage"] })
  ]);
}
async function conferirSiteNaAbertura() {
  const b = await buildPublicado(3500);
  if (!b) return;
  buildDoServidor = b;
  if (b !== lerBuildGuardado()) {
    await apagarConteudoVelho();
    guardarBuild(b);
  }
}
async function conferirSite(forcar = false) {
  if (conferindo || !forcar && Date.now() - ultimaConferencia < 6e4) return;
  conferindo = true;
  ultimaConferencia = Date.now();
  try {
    const b = await buildPublicado();
    if (!b) return;
    buildDoServidor = b;
    const pagina = buildDaPagina ?? (Date.now() - carregouEm > 2e4 ? null : b);
    const aberta = pagina ?? lerBuildGuardado();
    if (b === aberta) {
      siteNovo = null;
      guardarBuild(b);
      return;
    }
    if (!siteNovo || siteNovo.build !== b) siteNovo = { build: b, desde: Date.now() };
  } finally {
    conferindo = false;
  }
}
async function aplicarSiteNovo(_quando) {
  if (!siteNovo || !janela || janela.isDestroyed()) return;
  const url = janela.webContents.getURL();
  if (!mesmaOrigem(url, ORIGEM_APP)) return;
  const { build } = siteNovo;
  siteNovo = null;
  await apagarConteudoVelho();
  guardarBuild(build);
  if (janela && !janela.isDestroyed()) janela.loadURL(ultimaDoApp);
}
function vigiarSite() {
  setInterval(() => {
    conferirSite(true);
  }, 5 * 6e4);
}
function confiavel(evento) {
  const f = evento.senderFrame;
  if (!f || f.parent) return false;
  return doApp(f.url || "");
}
function montarPonte() {
  ipcMain.handle("dz:estado", (e) => {
    if (!confiavel(e)) return null;
    return { versao: app.getVersion(), plataforma: process.platform, atualizacao: estadoAtualizacao };
  });
  ipcMain.handle("dz:verificar", (e) => {
    if (confiavel(e)) verificarAtualizacao(true);
    return true;
  });
  ipcMain.handle("dz:reiniciar", (e) => {
    if (!confiavel(e)) return false;
    if (estadoAtualizacao.estado === "pronta") {
      setImmediate(() => autoUpdater.quitAndInstall(false, true));
      return true;
    }
    if (estadoAtualizacao.estado === "disponivel") {
      abrirFora(PAGINA_DE_DOWNLOAD);
      return true;
    }
    return false;
  });
  ipcMain.handle("dz:abrir-fora", (e, url) => {
    if (confiavel(e) && typeof url === "string") abrirFora(url);
    return true;
  });
  ipcMain.handle("dz:build", (e, build) => {
    if (!confiavel(e) || !buildValido(build)) return false;
    buildDaPagina = build;
    if (build === buildDoServidor) siteNovo = null;
    return true;
  });
  ipcMain.handle("dz:tentar-de-novo", (e) => {
    if (confiavel(e) && janela) janela.loadURL(ultimaDoApp);
    return true;
  });
}
function configurarSessao() {
  const s = session.defaultSession;
  const ua = s.getUserAgent().replace(/\s*Electron\/\S+/i, "").replace(new RegExp(`\\s*${app.getName().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\/\\S+`, "i"), "").replace(/\s*devocionalzeiros-desktop\/\S+/i, "");
  s.setUserAgent(ua);
  app.userAgentFallback = ua;
  const PERMITIDAS = /* @__PURE__ */ new Set(["notifications", "media", "clipboard-read", "clipboard-sanitized-write", "fullscreen", "pointerLock", "keyboardLock", "persistent-storage"]);
  const noApp = (wc) => {
    try {
      return !!wc && mesmaOrigem(wc.getURL(), ORIGEM_APP);
    } catch {
      return false;
    }
  };
  const pode = (wc, permissao, quem) => {
    if (!PERMITIDAS.has(permissao)) return false;
    if (mesmaOrigem(quem, ORIGEM_APP)) return true;
    return permissao === "fullscreen" && noApp(wc);
  };
  s.setPermissionRequestHandler((wc, permissao, responder, detalhes) => {
    responder(pode(wc, permissao, detalhes && detalhes.requestingUrl || wc && wc.getURL() || ""));
  });
  s.setPermissionCheckHandler((wc, permissao, origem) => pode(wc, permissao, origem || ""));
  s.on("will-download", (_e, item) => {
    try {
      item.setSaveDialogOptions({ defaultPath: path.join(app.getPath("downloads"), item.getFilename()) });
    } catch {
    }
  });
}
