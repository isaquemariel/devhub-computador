const fs = require("fs");
const path = require("path");
const { app, screen } = require("electron");
const arquivo = () => path.join(app.getPath("userData"), "janela.json");
const PADRAO = { width: 1280, height: 800, maximizada: false };
function lerJanela() {
  try {
    const j = JSON.parse(fs.readFileSync(arquivo(), "utf8"));
    const w = Math.max(960, Math.min(j.width || PADRAO.width, 4e3));
    const h = Math.max(620, Math.min(j.height || PADRAO.height, 3e3));
    const cabe = typeof j.x === "number" && typeof j.y === "number" && screen.getAllDisplays().some((d) => {
      const a = d.workArea;
      return j.x >= a.x - 40 && j.y >= a.y - 40 && j.x + 200 <= a.x + a.width && j.y + 120 <= a.y + a.height;
    });
    return { width: w, height: h, x: cabe ? j.x : void 0, y: cabe ? j.y : void 0, maximizada: !!j.maximizada };
  } catch {
    return { ...PADRAO };
  }
}
function lembrarJanela(win) {
  let t = null;
  const salvar = () => {
    if (win.isDestroyed()) return;
    const maximizada = win.isMaximized();
    const b = win.getNormalBounds();
    try {
      fs.writeFileSync(arquivo(), JSON.stringify({ ...b, maximizada }));
    } catch {
    }
  };
  const depois = () => {
    clearTimeout(t);
    t = setTimeout(salvar, 400);
  };
  win.on("resize", depois);
  win.on("move", depois);
  win.on("close", salvar);
}
module.exports = { lerJanela, lembrarJanela };
