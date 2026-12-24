// Pesos colombianos (COP) a bolivianos (BOB): COP -> USD por la TRM, USD -> BOB por el oficial o el paralelo.
const DATA = "https://raw.githubusercontent.com/enzonotario/dolarapi.com/main/datos/";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const GROUND = "#121214", KEY = "#303036", INK = "#FFFFFF", GRAY = "#FFFFFFB3", ACCENT = "#F4CE23";
const NOTES = [100000, 50000, 20000, 10000, 5000, 2000];                       // los billetes de Colombia
const STEPS = [3, 4, 5, 6, 7, 8].flatMap(e => [1, 2, 5].map(n => n * 10 ** e)); // montos de los botones - y +
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const F0 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }), F2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bs = v => "Bs " + F2.format(v);

// Todo lo que se dibuja sale de aqui: el tipo elegido manda, el otro queda como segunda linea.
const values = ctx => {
  const { trm, oficial, paralelo, at, typed } = ctx.state, cop = Number(typed || 0);
  if (!(trm > 0 && oficial > 0 && paralelo > 0)) return null;
  const main = settingsOf(ctx).option === "Paralelo" ? { name: "paralelo", rate: paralelo } : { name: "oficial", rate: oficial };
  const other = main.name === "oficial" ? { name: "Paralelo", rate: paralelo } : { name: "Oficial", rate: oficial };
  return { cop, main, other, to: (c, r) => c * r / trm, old: ctx.now - at > 2 * 3600000 ? at : 0 };
};
const step = (cop, dir) => (dir > 0 ? STEPS.find(s => s > cop) : [...STEPS].reverse().find(s => s < cop));

const key = (k, w, h) => {
  const back = k === "back";
  const face = { width: w, height: h, background: back ? ACCENT : KEY, cornerRadius: 12 };
  return Button({ action: "key", args: { k }, label: back ? "Borrar" : k }, back ? Icon("arrow-left", { font: 17, style: "bold", color: GROUND, label: "Borrar", ...face }) : t(k, w < 50 ? 15 : 17, "semibold", face));
};
const keypad = (rows, w, h, gap = 8) => VStack({ spacing: gap }, rows.map(r => HStack({ spacing: gap }, r.map(k => key(k, (w - gap * (r.length - 1)) / r.length, h)))));
const PAD3 = [["7", "8", "9"], ["4", "5", "6"], ["1", "2", "3"], ["000", "0", "back"]], PAD4 = [["7", "8", "9", "back"], ["4", "5", "6", "0"], ["1", "2", "3", "000"]];

const again = side => Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Actualizar", font: 17, style: "bold", color: GRAY, width: 32, height: 32, frameAlign: side }));
const hero = (v, font) => t(bs(v.to(v.cop, v.main.rate)), font, "bold", { color: ACCENT, contentTransition: "numericText", accentable: true, minScale: 0.5, height: font === 48 ? 58 : 34, ...LEFT });
const pesos = (v, font) => t(F0.format(v.cop) + " COP", font, "semibold", { minScale: 0.6, contentTransition: "numericText", ...LEFT });
const second = v => t(v.other.name + " " + F2.format(v.to(v.cop, v.other.rate)), 15, "regular", { color: GRAY, minScale: 0.7, ...LEFT });
// Con datos de hace mas de 2 horas, su edad ocupa el lugar del tipo de cambio.
const rate = (v, o) => (v.old ? Text({ date: v.old, style: "relative" }, { font: 15, color: ACCENT, lineLimit: 1, minScale: 0.7, ...LEFT, ...o }) : t("Dólar " + v.main.name + " " + F2.format(v.main.rate), 15, "regular", { color: GRAY, minScale: 0.7, ...LEFT, ...o }));

const calculator = (v, w, pad, ...below) => VStack({ align: "leading", spacing: 0, width: w },
  HStack({ height: 32 }, pesos(v, 20), w > 310 ? null : again("trailing")),
  hero(v, 48),
  HStack({ spacing: 8, height: 20 }, rate(v), t(v.other.name + " " + F2.format(v.to(v.cop, v.other.rate)), 15, "regular", { color: GRAY, minScale: 0.7, maxWidth: "infinity", frameAlign: "trailing" })),
  Spacer({ minLength: 8 }),
  HStack({ margin: { horizontal: -4, bottom: below.length ? 0 : -4 } }, pad), below);

const table = (v, h, n = 6) => {
  const row = (cells, weight, color) => HStack({ spacing: 8, height: h, maxWidth: "infinity" }, cells.map((c, i) => t(c, 13, i === 1 ? weight : "regular", { color: i === 1 ? color : GRAY, monospacedDigit: true, maxWidth: "infinity", frameAlign: i ? "trailing" : "leading" })));
  return VStack({ spacing: 0, maxWidth: "infinity" }, row(["Billete COP", v.main.name === "oficial" ? "Oficial" : "Paralelo", v.other.name], "semibold", INK),
    NOTES.slice(0, n).map(n => row([F0.format(n), bs(v.to(n, v.main.rate)), bs(v.to(n, v.other.rate))], "semibold", INK)));
};

widget = {
  layout: 2,
  settings: { option: { title: "Tipo de cambio", type: "list", choices: ["Oficial", "Paralelo"], default: "Oficial" } },
  initialState: { typed: "100000", last: 0, trm: 0, oficial: 0, paralelo: 0, at: 0 },
  refreshMinutes: 60,
  async load(ctx) {
    const get = async (path, name) => {
      const r = await fetch(DATA + path);
      if (!r.ok) throw new Error("HTTP " + r.status + " for " + name + ": " + (await r.text()).slice(0, 200));
      return r.json();
    };
    const [bo, co] = await Promise.all([get("bo/v1/dolares/index.json", "dolares Bolivia"), get("co/v1/trm/index.json", "TRM Colombia")]);
    const of = bo.find(d => d.casa === "oficial"), pa = bo.find(d => d.casa === "binance");
    if (!(of?.venta > 0 && pa?.venta > 0 && co?.valor > 0)) throw new Error("sin tipo de cambio");
    // Si la fuente dejo de publicar (mas de 6 dias, por feriados largos), cuenta la fecha del dato y no la de la consulta.
    const oldest = Math.min(Date.parse(of.fechaActualizacion) || ctx.now, Date.parse(co.fechaActualizacion) || ctx.now);
    Object.assign(ctx.state, { trm: co.valor, oficial: of.venta, paralelo: pa.venta, at: ctx.now - oldest > 6 * 86400000 ? oldest : ctx.now });
  },
  leftOut: { small: ["refresh", "key"], medium: ["step"], large: ["step"], extraLarge: ["step"] },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    step(ctx, { dir }) { const n = step(Number(ctx.state.typed || 0), dir); if (n) ctx.state.typed = String(n); ctx.state.last = 0; },
    // Tras un minuto sin tocar, la primera cifra empieza un monto nuevo.
    key(ctx, { k }) {
      const s = ctx.state, idle = ctx.now - s.last > 60000;
      if (k === "back") s.typed = s.typed.slice(0, -1);
      else { const next = ((idle ? "" : s.typed) + k).replace(/^0+/, ""); if (next.length <= 9) s.typed = next; }
      s.last = ctx.now;
    },
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const v = values(ctx); return VStack({ spacing: 0 }, t(v ? F0.format(v.to(100000, v.main.rate)) : "–", 20, "semibold", { minScale: 0.6 }), t("100 mil", 13, "regular", { color: "secondary", minScale: 0.6 })); },
    rectangular: ctx => { const v = values(ctx); return VStack({ align: "leading", spacing: 0, ...LEFT }, t(v ? F0.format(v.cop) + " COP" : "Pesos a bolivianos", 15, "semibold", { minScale: 0.6 }), t(v ? bs(v.to(v.cop, v.main.rate)) : "Sin datos", 15, "regular", { minScale: 0.6 }), v ? t("Dólar " + v.main.name + " " + F2.format(v.main.rate), 15, "regular", { color: "secondary", minScale: 0.6 }) : null); },
    inline: ctx => { const v = values(ctx); return Text(v ? "100 mil COP = Bs " + F0.format(v.to(100000, v.main.rate)) : "COP a bolivianos"); },
  },
  render(ctx) {
    const W = ctx.width - 40, H = ctx.height - 40, f = ctx.family, v = values(ctx);
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: ACCENT, color: INK, design: "rounded", lineGap: 3, padding: 4, align: "leading", spacing: 0, ...FULL };
    if (!v) return VStack({ ...root, align: "center", spacing: 12 }, Icon("coins", { font: 48, style: "duotone", color: INK, fill: ACCENT, label: "Monedas" }), t("COP a Bs", 17, "semibold"), t(ctx.loadError ? "Sin datos ahora" : "Buscando…", 15, "regular", { color: GRAY }));
    if (f === "small") {
      const w = (W + 8 - 8) / 2, face = { font: 17, style: "bold", width: w, height: 36, cornerRadius: 12 };
      return VStack(root, pesos(v, 15), hero(v, 28), Spacer({ minLength: 0 }), v.old ? rate(v) : second(v), Spacer({ minLength: 0 }),
        HStack({ spacing: 8, margin: { horizontal: -4, bottom: -4 } },
          Button({ action: "step", args: { dir: -1 }, hidden: !step(v.cop, -1) }, Icon("minus", { ...face, label: "Menos pesos", color: INK, background: KEY })),
          Button({ action: "step", args: { dir: 1 }, hidden: !step(v.cop, 1) }, Icon("plus", { ...face, label: "Más pesos", color: GROUND, background: ACCENT }))));
    }
    if (f === "medium") return HStack({ ...root, align: "top", spacing: 12 },
      HStack({ margin: { vertical: -4, leading: -4 } }, keypad(PAD4, 160, (H + 8 - 16) / 3)),
      VStack({ align: "leading", spacing: 0, height: H, ...LEFT }, HStack({ height: 32, spacing: 4 }, pesos(v, 15), again("trailing")), hero(v, 28), Spacer({ minLength: 0 }), v.old ? rate(v) : t((v.main.name === "oficial" ? "Oficial " : "Paralelo ") + F2.format(v.main.rate), 15, "bold", { color: GROUND, background: ACCENT, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, minScale: 0.8 })));
    if (f === "large") return VStack(root, calculator(v, W, keypad(PAD4, W + 8, 36), Spacer({ minLength: 0 }), table(v, 21, 2)));
    if (f === "extraLarge") return VStack(root, HStack({ height: 326 }, calculator(v, W, keypad(PAD3, W + 8, 42))), Spacer({ minLength: 0 }), table(v, 24));
    return HStack({ ...root, align: "top", spacing: 32 }, calculator(v, (W - 32) / 2, keypad(PAD3, (W - 32) / 2 + 8, 42)), VStack({ spacing: 0, ...FULL }, HStack({ height: 32 }, t("Billetes de Colombia", 17, "semibold", LEFT), again("trailing")), Spacer({ minLength: 0 }), table(v, 39)));
  },
};
