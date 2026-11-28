/**
 * T20 - Identificar Criatura
 * Misticismo vs CD 15 + ND. Sucesso = 1 pergunta, +1 a cada 5 pontos acima da CD.
 * Falha por 5+ = o mestre dá uma informação errada.
 * Informações reveladas ficam salvas no token (flags) e visíveis a todos.
 */
const MOD = "t20-identificar-criatura";
const SOCKET = `module.${MOD}`;
const gp = (obj, path) => foundry.utils.getProperty(obj, path);

/* ------------------------------------------------------------------ */
/* Campos da ficha que podem ser revelados                             */
/* Cada campo tenta vários caminhos (versões diferentes do sistema).   */
/* ------------------------------------------------------------------ */
const first = (a, paths) => {
  for (const p of paths) {
    const v = gp(a, p);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};
const recurso = (a, base) => {
  const v = first(a, [`${base}.value`]);
  const m = first(a, [`${base}.max`]);
  if (v === undefined && m === undefined) return undefined;
  return m !== undefined ? `${v ?? "?"} / ${m}` : `${v}`;
};
const pericia = (a, key) => {
  const v = first(a, [`system.pericias.${key}.value`, `system.pericias.${key}.mod`, `system.pericias.${key}.total`]);
  return v === undefined ? undefined : (Number(v) >= 0 ? `+${v}` : `${v}`);
};
const ATRIBUTOS = { for: "For", des: "Des", con: "Con", int: "Int", sab: "Sab", car: "Car" };

const CAMPOS = {
  nd:          { label: "Nível de Desafio (ND)", get: a => first(a, ["system.attributes.nd", "system.detalhes.nd", "system.nd"]) },
  tipo:        { label: "Tipo / Tamanho", get: a => {
                   const t = first(a, ["system.detalhes.tipo", "system.detalhes.type", "system.tipo"]);
                   const s = first(a, ["system.tracos.tamanho", "system.attributes.tamanho", "system.detalhes.tamanho"]);
                   return [t, s].filter(Boolean).join(" · ") || undefined;
                 } },
  defesa:      { label: "Defesa", get: a => first(a, ["system.attributes.defesa.value", "system.attributes.defesa.total", "system.defesa.value"]) },
  pv:          { label: "Pontos de Vida", get: a => recurso(a, "system.attributes.pv") },
  pm:          { label: "Pontos de Mana", get: a => recurso(a, "system.attributes.pm") },
  fort:        { label: "Fortitude", get: a => pericia(a, "fort") },
  refl:        { label: "Reflexos", get: a => pericia(a, "refl") },
  vont:        { label: "Vontade", get: a => pericia(a, "vont") },
  atributos:   { label: "Atributos", get: a => {
                   const out = Object.entries(ATRIBUTOS).map(([k, l]) => {
                     const v = first(a, [`system.atributos.${k}.value`, `system.atributos.${k}.mod`]);
                     return v === undefined ? null : `${l} ${Number(v) >= 0 ? "+" : ""}${v}`;
                   }).filter(Boolean);
                   return out.length ? out.join(", ") : undefined;
                 } },
  deslocamento:{ label: "Deslocamento", get: a => {
                   const m = first(a, ["system.attributes.movement", "system.attributes.deslocamento"]);
                   if (m === undefined) return undefined;
                   if (typeof m !== "object") return m;
                   const nomes = { walk: "", burrow: "escavar", climb: "escalar", fly: "voo", swim: "natação" };
                   const parts = Object.entries(m).filter(([k, v]) => k in nomes && Number(v) > 0)
                     .map(([k, v]) => `${nomes[k] ? nomes[k] + " " : ""}${v}${m.unit ? m.unit : "m"}`);
                   return parts.join(", ") || undefined;
                 } },
  resistencias:{ label: "Resistências / RD / Imunidades", get: a => {
                   const r = first(a, ["system.tracos.resistencias", "system.tracos.rd", "system.attributes.rd"]);
                   if (r === undefined) return undefined;
                   if (typeof r !== "object") return r;
                   const parts = Object.entries(r).map(([k, v]) => {
                     const val = typeof v === "object" ? (v.value ?? v.total ?? "") : v;
                     return val ? `${k} ${val}` : null;
                   }).filter(Boolean);
                   return parts.join(", ") || undefined;
                 } },
  percepcao:   { label: "Percepção / Sentidos", get: a => {
                   const p = pericia(a, "perc");
                   const s = first(a, ["system.tracos.sentidos", "system.detalhes.sentidos"]);
                   return [p ? `Percepção ${p}` : null, typeof s === "string" ? s : null].filter(Boolean).join(" · ") || undefined;
                 } }
};

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */
function parseND(nd) {
  if (nd === undefined || nd === null) return 0;
  if (typeof nd === "number") return nd;
  const s = String(nd).trim();
  if (s.includes("/")) {
    const [a, b] = s.split("/").map(Number);
    return b ? a / b : 0;
  }
  return Number(s) || 0;
}
const fmt = v => (v === undefined ? "<span class='vazio'>não encontrado na ficha</span>" : foundry.utils.escapeHTML?.(String(v)) ?? String(v));
const esc = s => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "");
const toEl = html => (html instanceof HTMLElement ? html : html?.[0]);

const getRevealed = tokenDoc => tokenDoc?.getFlag(MOD, "revealed") ?? [];
const getNotas = tokenDoc => tokenDoc?.getFlag(MOD, "notas") ?? "";

function isResponsibleGM() {
  const gm = game.users.activeGM ?? game.users.find(u => u.isGM && u.active);
  return gm?.id === game.user.id;
}

/* ------------------------------------------------------------------ */
/* Teste de identificação                                              */
/* ------------------------------------------------------------------ */
async function identificar() {
  const target = game.user.targets.first();
  if (!target) return ui.notifications.warn("Selecione um alvo (target) para identificar.");
  const actor = canvas.tokens.controlled[0]?.actor ?? game.user.character;
  if (!actor) return ui.notifications.warn("Selecione o token do seu personagem.");
  const alvoActor = target.actor;
  if (!alvoActor) return ui.notifications.warn("O alvo não tem ficha.");

  const nd = parseND(CAMPOS.nd.get(alvoActor));
  const cd = 15 + nd;
  const bonus = Number(first(actor, ["system.pericias.mist.value", "system.pericias.mist.mod", "system.pericias.mist.total"]) ?? 0);

  const roll = await new Roll(`1d20 + ${bonus}`).evaluate();
  const total = roll.total;
  const diff = total - cd;
  const perguntas = diff >= 0 ? 1 + Math.floor(diff / 5) : 0;
  const falhaGrave = diff <= -5;
  const mostrarCD = game.settings.get(MOD, "mostrarCD");

  let resultado;
  if (perguntas > 0) resultado = `<div class="resultado sucesso">Sucesso! ${perguntas} pergunta${perguntas > 1 ? "s" : ""}.</div>`;
  else resultado = `<div class="resultado falha">Falha.</div>`;

  const botao = perguntas > 0
    ? `<button type="button" data-t20-ident-escolher>Escolher informações</button>`
    : "";

  const rollMsg = await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<div class="t20-ident-chat">
      <h3>Identificar Criatura: ${esc(target.name)}</h3>
      <div>Misticismo${mostrarCD ? ` vs CD ${cd}` : ""}</div>
      ${resultado}
      ${botao}
      <button type="button" data-t20-ident-ver="${target.document.uuid}">Ver informações conhecidas</button>
    </div>`,
    flags: { [MOD]: { tokenUuid: target.document.uuid, perguntas, userId: game.user.id, usado: false } }
  });

  // Aviso privado ao mestre
  const gmIds = game.users.filter(u => u.isGM).map(u => u.id);
  await ChatMessage.create({
    whisper: gmIds,
    speaker: { alias: "Identificar Criatura" },
    content: `<div class="t20-ident-chat"><b>${esc(actor.name)}</b> → <b>${esc(target.name)}</b><br>
      Total ${total} vs CD ${cd} (ND ${nd}) → ${perguntas} pergunta(s).
      ${falhaGrave ? "<br><b class='falha'>Falhou por 5 ou mais: o personagem tira uma conclusão ERRADA. Revele uma informação falsa (ex.: pelas notas no token).</b>" : ""}</div>`
  });

  if (perguntas > 0) abrirEscolha(target.document, perguntas, rollMsg);
}

/* ------------------------------------------------------------------ */
/* Modal do jogador: escolher N informações                            */
/* ------------------------------------------------------------------ */
function abrirEscolha(tokenDoc, perguntas, message) {
  const jaReveladas = new Set(getRevealed(tokenDoc));
  const checks = Object.entries(CAMPOS).map(([k, c]) => `
    <label><input type="checkbox" name="${k}" ${jaReveladas.has(k) ? "checked disabled" : ""}> ${c.label}${jaReveladas.has(k) ? " <i>(já conhecida)</i>" : ""}</label>`).join("");

  const content = `<form class="t20-ident-form">
    <p>Você pode fazer <b>${perguntas}</b> pergunta(s) sobre <b>${esc(tokenDoc.name)}</b>.</p>
    <div class="t20-ident-count">Escolhidas: <span>0</span> / ${perguntas}</div>
    <div class="t20-ident-grid">${checks}</div>
    <label><input type="checkbox" name="__livre"> Pergunta livre ao mestre (conta como 1):</label>
    <textarea name="livreTexto" placeholder="Ex.: Ela é vulnerável a fogo?"></textarea>
  </form>`;

  new Dialog({
    title: `Identificar: ${tokenDoc.name}`,
    content,
    buttons: {
      ok: {
        icon: '<i class="fas fa-eye"></i>',
        label: "Revelar",
        callback: async html => {
          const el = toEl(html);
          const keys = [...el.querySelectorAll("input[type=checkbox]:checked:not(:disabled)")]
            .map(i => i.name).filter(n => n !== "__livre");
          const livre = el.querySelector("input[name=__livre]").checked;
          const livreTexto = el.querySelector("textarea[name=livreTexto]").value.trim();
          if (keys.length + (livre ? 1 : 0) > perguntas) return ui.notifications.error("Perguntas demais selecionadas.");
          enviarRevelacao({ tokenUuid: tokenDoc.uuid, keys, livre: livre ? (livreTexto || "(sem texto)") : null, userId: game.user.id });
          if (message?.isOwner) await message.setFlag(MOD, "usado", true);
        }
      },
      cancel: { label: "Depois" }
    },
    default: "ok",
    render: html => {
      const el = toEl(html);
      const counter = el.querySelector(".t20-ident-count");
      const update = () => {
        const n = el.querySelectorAll("input[type=checkbox]:checked:not(:disabled)").length;
        counter.querySelector("span").textContent = n;
        counter.classList.toggle("over", n > perguntas);
        el.querySelectorAll("input[type=checkbox]:not(:checked):not(:disabled)")
          .forEach(i => { i.closest("label").style.opacity = n >= perguntas ? .5 : 1; });
      };
      el.querySelectorAll("input[type=checkbox]").forEach(i => i.addEventListener("change", ev => {
        const n = el.querySelectorAll("input[type=checkbox]:checked:not(:disabled)").length;
        if (n > perguntas) { ev.target.checked = false; ui.notifications.warn(`Máximo de ${perguntas} pergunta(s).`); }
        update();
      }));
      update();
    }
  }, { width: 460 }).render(true);
}

/* ------------------------------------------------------------------ */
/* Revelação (executada pelo mestre)                                   */
/* ------------------------------------------------------------------ */
function enviarRevelacao(data) {
  if (game.user.isGM) return aplicarRevelacao(data);
  if (!game.users.some(u => u.isGM && u.active)) return ui.notifications.warn("Nenhum mestre conectado para registrar a revelação.");
  game.socket.emit(SOCKET, { type: "revelar", ...data });
}

async function aplicarRevelacao({ tokenUuid, keys = [], livre = null, userId, notas, substituir = false }) {
  const tokenDoc = await fromUuid(tokenUuid);
  if (!tokenDoc) return;
  const antes = getRevealed(tokenDoc);
  const novas = substituir ? keys : [...new Set([...antes, ...keys])];
  const update = { [`flags.${MOD}.revealed`]: novas };
  if (notas !== undefined) update[`flags.${MOD}.notas`] = notas;
  await tokenDoc.update(update);

  const adicionadas = novas.filter(k => !antes.includes(k));
  const user = game.users.get(userId);
  if (adicionadas.length || (notas !== undefined && notas !== getNotas(tokenDoc))) {
    const linhas = adicionadas.map(k => `<tr><th>${CAMPOS[k].label}</th><td>${fmt(CAMPOS[k].get(tokenDoc.actor))}</td></tr>`).join("");
    await ChatMessage.create({
      speaker: { alias: "Identificar Criatura" },
      content: `<div class="t20-ident-chat t20-ident-info"><h3>${esc(tokenDoc.name)}</h3>
        ${linhas ? `<table>${linhas}</table>` : ""}
        ${notas ? `<p><b>Notas do mestre:</b> ${esc(notas)}</p>` : ""}
        <button type="button" data-t20-ident-ver="${tokenUuid}">Ver tudo que se sabe</button></div>`
    });
  }
  if (livre) {
    await ChatMessage.create({
      whisper: game.users.filter(u => u.isGM).map(u => u.id),
      speaker: { alias: "Identificar Criatura" },
      content: `<div class="t20-ident-chat"><b>${esc(user?.name ?? "Jogador")}</b> pergunta sobre <b>${esc(tokenDoc.name)}</b>:<br><i>${esc(livre)}</i><br>
        <small>Responda e, se quiser, registre nas notas do token (botão no HUD).</small></div>`
    });
  }
}

/* ------------------------------------------------------------------ */
/* Visualizar informações conhecidas (todos)                           */
/* ------------------------------------------------------------------ */
function htmlConhecido(tokenDoc) {
  const rev = getRevealed(tokenDoc);
  const notas = getNotas(tokenDoc);
  if (!rev.length && !notas) return `<p class="vazio">Nada se sabe sobre esta criatura ainda.</p>`;
  const linhas = rev.filter(k => CAMPOS[k]).map(k => `<tr><th>${CAMPOS[k].label}</th><td>${fmt(CAMPOS[k].get(tokenDoc.actor))}</td></tr>`).join("");
  return `<table>${linhas}</table>${notas ? `<p><b>Notas:</b> ${esc(notas)}</p>` : ""}`;
}

async function verInformacoes(tokenOrUuid) {
  let tokenDoc = tokenOrUuid;
  if (typeof tokenOrUuid === "string") tokenDoc = await fromUuid(tokenOrUuid);
  tokenDoc ??= game.user.targets.first()?.document ?? canvas.tokens.hover?.document;
  if (!tokenDoc) return ui.notifications.warn("Selecione um alvo (target).");
  new Dialog({
    title: `O que se sabe: ${tokenDoc.name}`,
    content: `<div class="t20-ident-info">${htmlConhecido(tokenDoc)}</div>`,
    buttons: { ok: { label: "Fechar" } }
  }, { width: 380 }).render(true);
}

/* ------------------------------------------------------------------ */
/* Modal do mestre: revelar/ocultar qualquer campo + notas             */
/* ------------------------------------------------------------------ */
function editorMestre(tokenDoc) {
  tokenDoc ??= canvas.tokens.controlled[0]?.document ?? game.user.targets.first()?.document;
  if (!tokenDoc) return ui.notifications.warn("Selecione um token.");
  const rev = new Set(getRevealed(tokenDoc));
  const checks = Object.entries(CAMPOS).map(([k, c]) => `
    <label title="${esc(c.get(tokenDoc.actor) ?? "não encontrado")}"><input type="checkbox" name="${k}" ${rev.has(k) ? "checked" : ""}> ${c.label}
      <small>(${esc(c.get(tokenDoc.actor) ?? "?")})</small></label>`).join("");
  new Dialog({
    title: `Revelar aos jogadores: ${tokenDoc.name}`,
    content: `<form class="t20-ident-form"><div class="t20-ident-grid">${checks}</div>
      <label>Notas visíveis aos jogadores (fraquezas, habilidades, informação falsa...):</label>
      <textarea name="notas">${esc(getNotas(tokenDoc))}</textarea></form>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-save"></i>', label: "Salvar",
        callback: html => {
          const el = toEl(html);
          const keys = [...el.querySelectorAll("input[type=checkbox]:checked")].map(i => i.name);
          const notas = el.querySelector("textarea[name=notas]").value.trim();
          aplicarRevelacao({ tokenUuid: tokenDoc.uuid, keys, notas, userId: game.user.id, substituir: true });
        }
      },
      cancel: { label: "Cancelar" }
    },
    default: "ok"
  }, { width: 520 }).render(true);
}

/* ------------------------------------------------------------------ */
/* Tooltip ao passar o mouse no token                                  */
/* ------------------------------------------------------------------ */
let tooltip;
function mostrarTooltip(token, hovered) {
  tooltip ??= Object.assign(document.createElement("div"), { id: "t20-ident-tooltip" });
  if (!tooltip.isConnected) {
    Object.assign(tooltip.style, {
      position: "fixed", zIndex: 100, pointerEvents: "none", maxWidth: "280px",
      background: "rgba(0,0,0,.85)", color: "#eee", padding: "6px 8px", borderRadius: "5px",
      border: "1px solid #c9a227", fontSize: "12px", display: "none"
    });
    document.body.appendChild(tooltip);
  }
  const doc = token.document;
  const tem = getRevealed(doc).length || getNotas(doc);
  if (!hovered || !tem || !game.settings.get(MOD, "tooltip")) { tooltip.style.display = "none"; return; }
  tooltip.innerHTML = `<div class="t20-ident-info"><b>${esc(doc.name)}</b>${htmlConhecido(doc)}</div>`;
  const b = token.bounds ?? { right: token.x + token.w, y: token.y };
  const pt = canvas.clientCoordinatesFromCanvas({ x: b.right ?? token.x + token.w, y: b.y ?? token.y });
  tooltip.style.left = `${pt.x + 8}px`;
  tooltip.style.top = `${pt.y}px`;
  tooltip.style.display = "block";
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */
Hooks.once("init", () => {
  game.settings.register(MOD, "mostrarCD", {
    name: "Mostrar a CD aos jogadores", hint: "Se desmarcado, a CD (e portanto o ND) só aparece para o mestre.",
    scope: "world", config: true, type: Boolean, default: false
  });
  game.settings.register(MOD, "tooltip", {
    name: "Tooltip ao passar o mouse", hint: "Mostra as informações reveladas ao passar o mouse sobre o token.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.keybindings.register(MOD, "identificar", {
    name: "Identificar Criatura (alvo)", editable: [{ key: "KeyI", modifiers: ["Shift"] }],
    onDown: () => { identificar(); return true; }
  });
  game.keybindings.register(MOD, "ver", {
    name: "Ver informações conhecidas do alvo", editable: [{ key: "KeyI", modifiers: ["Alt"] }],
    onDown: () => { verInformacoes(); return true; }
  });
});

Hooks.once("ready", () => {
  game.modules.get(MOD).api = { identificar, verInformacoes, editorMestre, CAMPOS };
  game.socket.on(SOCKET, data => {
    if (data?.type === "revelar" && isResponsibleGM()) aplicarRevelacao(data);
  });

  // Botões dos cards de chat (delegação global: funciona v11-v13)
  document.addEventListener("click", async ev => {
    const ver = ev.target.closest?.("[data-t20-ident-ver]");
    if (ver) { ev.preventDefault(); return verInformacoes(ver.dataset.t20IdentVer); }
    const escBtn = ev.target.closest?.("[data-t20-ident-escolher]");
    if (escBtn) {
      ev.preventDefault();
      const msgId = escBtn.closest("[data-message-id]")?.dataset.messageId;
      const msg = game.messages.get(msgId);
      const f = msg?.flags?.[MOD];
      if (!f) return;
      if (f.userId !== game.user.id && !game.user.isGM) return ui.notifications.warn("Apenas quem rolou pode escolher.");
      if (f.usado) return ui.notifications.info("Essas perguntas já foram usadas.");
      const tokenDoc = await fromUuid(f.tokenUuid);
      if (tokenDoc) abrirEscolha(tokenDoc, f.perguntas, msg);
    }
  });
});

Hooks.on("hoverToken", mostrarTooltip);
Hooks.on("canvasPan", () => { if (tooltip) tooltip.style.display = "none"; });
Hooks.on("updateToken", (doc, change) => {
  if (foundry.utils.hasProperty(change, `flags.${MOD}`) && canvas.tokens.hover?.document === doc) mostrarTooltip(doc.object, true);
});

// Botão no HUD do token
Hooks.on("renderTokenHUD", (hud, html) => {
  const el = toEl(html);
  const col = el.querySelector(".col.right") ?? el.querySelector(".right");
  if (!col) return;
  const doc = hud.object?.document ?? hud.document;
  const btn = document.createElement("div");
  btn.className = `control-icon t20-ident-hud ${getRevealed(doc).length ? "revealed" : ""}`;
  btn.dataset.tooltip = game.user.isGM ? "Revelar informações (Identificar Criatura)" : "Informações conhecidas";
  btn.innerHTML = `<i class="fas fa-book-open"></i>`;
  btn.addEventListener("click", ev => { ev.preventDefault(); game.user.isGM ? editorMestre(doc) : verInformacoes(doc); });
  col.appendChild(btn);
});

// Ferramentas na barra de controles de token (v11-v13)
Hooks.on("getSceneControlButtons", controls => {
  const tools = [
    { name: "t20-identificar", title: "Identificar Criatura (alvo)", icon: "fas fa-hat-wizard", fn: identificar },
    { name: "t20-ident-ver", title: "Ver informações conhecidas do alvo", icon: "fas fa-book-open", fn: () => verInformacoes() }
  ];
  if (Array.isArray(controls)) {
    const tok = controls.find(c => c.name === "token");
    tools.forEach(t => tok?.tools.push({ name: t.name, title: t.title, icon: t.icon, button: true, onClick: t.fn }));
  } else {
    const tok = controls.tokens ?? controls.token;
    if (!tok) return;
    tools.forEach((t, i) => {
      tok.tools[t.name] = { name: t.name, title: t.title, icon: t.icon, button: true, order: 100 + i, onChange: () => t.fn() };
    });
  }
});
