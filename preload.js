const { contextBridge, ipcRenderer } = require("electron");
const arg = (nome) => (process.argv.find((a) => a.startsWith(`--${nome}=`)) || "").split("=").slice(1).join("=");
const ORIGEM = arg("dz-origem");
const VERSAO = arg("dz-versao");
const nossa = location.protocol === "file:" && /\/offline\.html$/.test(location.pathname) || !!ORIGEM && location.origin === ORIGEM;
if (nossa) {
  contextBridge.exposeInMainWorld("dzDesktop", {
    versao: VERSAO,
    plataforma: process.platform,
    estado: () => ipcRenderer.invoke("dz:estado"),
    verificarAtualizacao: () => ipcRenderer.invoke("dz:verificar"),
    reiniciarParaAtualizar: () => ipcRenderer.invoke("dz:reiniciar"),
    abrirNoNavegador: (url) => ipcRenderer.invoke("dz:abrir-fora", String(url)),
    tentarDeNovo: () => ipcRenderer.invoke("dz:tentar-de-novo"),
    meuBuild: (build) => ipcRenderer.invoke("dz:build", String(build)),
    aoAtualizar: (fn) => {
      const f = (_e, estado) => {
        try {
          fn(estado);
        } catch {
        }
      };
      ipcRenderer.on("dz:atualizacao", f);
      return () => ipcRenderer.removeListener("dz:atualizacao", f);
    }
  });
}
