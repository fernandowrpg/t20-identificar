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
  const raw = gp(a, `system.pericias.${key}`);
  if (raw === undefined) return undefined;
  const v = perVal(raw);
  return v >= 0 ? `+${v}` : `${v}`;
};
const num = v => {
  if (v === null || v === undefined) return NaN;
  if (typeof v !== "object") return Number(v);
  for (const k of ["value", "total", "base"]) if (v[k] !== undefined && v[k] !== null && !Number.isNaN(Number(v[k])) && Number(v[k]) !== 0) return Number(v[k]);
  return 0;
};
const TIPOS_CRIATURA = { ani: "Animal", con: "Construto", esp: "Espírito", hum: "Humanoide", mon: "Monstro", mor: "Morto-vivo" };
const TAMANHOS = { min: "Minúsculo", peq: "Pequeno", med: "Médio", gra: "Grande", eno: "Enorme", col: "Colossal" };
const CONDICOES = {
  abalado: "abalado", agarrado: "agarrado", alquebrado: "alquebrado", apavorado: "apavorado", atordoado: "atordoado",
  caido: "caído", cego: "cego", confuso: "confuso", debilitado: "debilitado", desprevenido: "desprevenido",
  doente: "doença", enjoado: "enjoado", enredado: "enredado", envenenado: "veneno", esmorecido: "esmorecido",
  exausto: "exausto", fascinado: "fascinado", fatigado: "fatigado", fraco: "fraco", frustrado: "frustrado",
  imovel: "imóvel", inconsciente: "inconsciente", indefeso: "indefeso", lento: "lento", metamorfose: "metamorfose",
  ofuscado: "ofuscado", paralisado: "paralisado", pasmo: "pasmo", petrificado: "petrificado", sangrando: "sangramento",
  surdo: "surdo", surpreendido: "surpreendido", vulneravel: "vulnerável", adivinhacao: "adivinhação",
  mental: "efeitos mentais", medo: "medo", sono: "sono", veneno: "veneno", doenca: "doença", critico: "acertos críticos",
  movimento: "efeitos de movimento", liberdade: "efeitos de movimento", cansaco: "cansaço", atordoamento: "atordoamento"
};
const SENTIDOS = { escuro: "visão no escuro", penumbra: "visão na penumbra", cegas: "percepção às cegas", faro: "faro" };
const perVal = v => (v && typeof v === "object") ? (Number(v.value) || Number(v.outros) || 0) : (Number(v) || 0);
const ATRIBUTOS = { for: "For", des: "Des", con: "Con", int: "Int", sab: "Sab", car: "Car" };

const CAMPOS = {
  nd:          { label: "Nível de Desafio (ND)", get: a => first(a, ["system.attributes.nd", "system.detalhes.nd", "system.nd"]) },
  tipo:        { label: "Tipo / Tamanho", get: a => {
                   const t = first(a, ["system.detalhes.tipo", "system.detalhes.type", "system.tipo"]);
                   const s = first(a, ["system.tracos.tamanho", "system.attributes.tamanho", "system.detalhes.tamanho"]);
                   return [TIPOS_CRIATURA[t] ?? t, TAMANHOS[s] ?? s].filter(Boolean).join(" · ") || undefined;
                 } },
  defesa:      { label: "Defesa", get: a => {
                   const d = first(a, ["system.attributes.defesa", "system.defesa"]);
                   if (d === undefined || typeof d !== "object") return d;
                   const v = Number(d.value ?? d.total) || 0, b = Number(d.base) || 0;
                   return Math.max(v, b) || undefined;
                 } },
  pv:          { label: "Pontos de Vida", get: a => recurso(a, "system.attributes.pv") },
  pm:          { label: "Pontos de Mana", get: a => recurso(a, "system.attributes.pm") },
  fort:        { label: "Fortitude", get: a => pericia(a, "fort") },
  refl:        { label: "Reflexos", get: a => pericia(a, "refl") },
  vont:        { label: "Vontade", get: a => pericia(a, "vont") },
  atributos:   { label: "Atributos", get: a => {
                   const out = Object.entries(ATRIBUTOS).map(([k, l]) => {
                     const at = gp(a, `system.atributos.${k}`);
                     const v = at === undefined ? undefined : (typeof at === "object" ? (Number(at.value) || Number(at.base) || 0) : at);
                     return v === undefined ? null : `${l} ${Number(v) >= 0 ? "+" : ""}${v}`;
                   }).filter(Boolean);
                   return out.length ? out.join(", ") : undefined;
                 } },
  deslocamento:{ label: "Deslocamento", get: a => {
                   const m = first(a, ["system.attributes.movement", "system.attributes.deslocamento"]);
                   if (m === undefined) return undefined;
                   if (typeof m !== "object") return m;
                   const nomes = { walk: "", burrow: "escavar", climb: "escalar", fly: "voo", swim: "natação" };
                   const parts = Object.entries(m).filter(([k]) => k in nomes)
                     .map(([k, v]) => [k, num(v)]).filter(([, v]) => v > 0)
                     .map(([k, v]) => `${nomes[k] ? nomes[k] + " " : ""}${v}${m.unit || "m"}`);
                   if (m.hover) parts.push("pairar");
                   return parts.join(", ") || undefined;
                 } },
  resistencias:{ label: "Resistências / RD / Imunidades", get: a => {
                   const partes = [];
                   const txt = first(a, ["system.detalhes.resistencias"]);
                   if (typeof txt === "string" && txt.trim()) partes.push(txt.trim());
                   const r = first(a, ["system.tracos.resistencias"]);
                   if (r && typeof r === "object") {
                     const imu = [], vul = [], rd = [];
                     for (const [k, v] of Object.entries(r)) {
                       if (typeof v !== "object") continue;
                       const nome = k === "dano" ? "geral" : k;
                       if (v.imunidade) imu.push(nome);
                       if (v.vulnerabilidade) vul.push(nome);
                       const val = num(v);
                       if (val > 0) rd.push(`${nome} ${val}`);
                     }
                     if (imu.length) partes.push(`__IMU__${imu.join(", ")}`);
                     if (vul.length) partes.push(`Vulnerável: ${vul.join(", ")}`);
                     if (rd.length && !txt) partes.push(`RD: ${rd.join(", ")}`);
                   }
                   // Imunidade a condições/efeitos (system.tracos.ic): ex. metamorfose, adivinhação
                   const ic = first(a, ["system.tracos.ic", "system.tracos.imunidades", "system.tracos.ci"]);
                   if (ic && typeof ic === "object") {
                     const lista = [...(ic.value ?? []).map(x => CONDICOES[x] ?? x),
                       ...String(ic.custom ?? "").split(/[;,]/).map(x => x.trim()).filter(Boolean)];
                     if (lista.length) partes.push(`__IMU__${lista.join(", ")}`);
                   } else if (typeof ic === "string" && ic.trim()) partes.push(`__IMU__${ic.trim()}`);
                   // Imunidades descritas em poderes/habilidades (ex.: "imune a efeitos de movimento")
                   for (const it of a.items ?? []) {
                     if (!TIPOS_HABILIDADE.includes(it.type)) continue;
                     const desc = textoLimpo(first(it, ["system.description.value"]), 5000);
                     for (const m of desc.matchAll(/imun(?:e|es|idade)\s+(?:a|à|ao|aos|às)\s+([^.;()]+)/gi)) {
                       const frase = m[1].trim().replace(/\s+e\s+/g, ", ");
                       if (frase && frase.length < 80) partes.push(`__IMU__${frase}`);
                     }
                   }
                   // Imunidades padrão do tipo de criatura (configuráveis nas opções do módulo)
                   const tipoCri = first(a, ["system.detalhes.tipo"]);
                   if (tipoCri && TIPOS_CRIATURA[tipoCri]) {
                     try { const pad = game.settings.get(MOD, `imunidades.${tipoCri}`); if (pad?.trim()) partes.push(`__IMU__${pad.trim()}`); } catch (e) {}
                   }
                   const imunes = [...new Set(partes.filter(x => x.startsWith("__IMU__")).flatMap(x => x.slice(7).split(/,\s*/)).map(x => x.trim()).filter(Boolean))];
                   const resto = partes.filter(x => !x.startsWith("__IMU__"));
                   if (imunes.length) resto.push(`Imune a: ${imunes.join(", ")}`);
                   return resto.join(" · ") || undefined;
                 } },
  percepcao:   { label: "Percepção / Sentidos", get: a => {
                   const p = pericia(a, "perc");
                   const s = first(a, ["system.attributes.sentidos", "system.tracos.sentidos", "system.detalhes.sentidos"]);
                   let sent = null;
                   if (typeof s === "string") sent = s;
                   else if (s && typeof s === "object") {
                     sent = [...(s.value ?? []).map(x => SENTIDOS[x] ?? x), s.custom].filter(Boolean).join(", ") || null;
                   }
                   return [p ? `Percepção ${p}` : null, sent].filter(Boolean).join(" · ") || undefined;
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

/**
 * O conhecimento fica salvo na ficha BASE da criatura (ator do mundo), então vale
 * para todos os tokens dela, em qualquer cena, e é visto por todos os jogadores.
 * (Versões antigas salvavam no token; isso continua sendo lido.)
 */
const armazem = tokenDoc => tokenDoc?.baseActor ?? game.actors?.get(tokenDoc?.actorId) ?? tokenDoc;
const lerFlag = (tokenDoc, k, def) => {
  const base = armazem(tokenDoc)?.getFlag?.(MOD, k);
  const tok = tokenDoc?.getFlag?.(MOD, k);
  if (Array.isArray(def)) return [...new Set([...(base ?? []), ...(tok ?? [])])];
  return base || tok || def;
};
const getRevealed = tokenDoc => lerFlag(tokenDoc, "revealed", []);
const getNotas = tokenDoc => lerFlag(tokenDoc, "notas", "");
const getRevItems = tokenDoc => lerFlag(tokenDoc, "revealedItems", []);

/* ------------------------------------------------------------------ */
/* Categorias de itens/habilidades da ameaça.                          */
/* O jogador escolhe só a CATEGORIA (sem ver a lista); o módulo revela */
/* o próximo item ainda não revelado daquela categoria.                */
/* ------------------------------------------------------------------ */
const TIPOS_ATAQUE = ["arma", "ataque", "weapon", "attack"];
const TIPOS_HABILIDADE = ["poder", "habilidade", "feat", "feature", "ability"];
const TIPOS_MAGIA = ["magia", "spell"];
const NOMES_PERICIA = {
  acro: "Acrobacia", ades: "Adestramento", atle: "Atletismo", atua: "Atuação", cava: "Cavalgar", conh: "Conhecimento",
  cura: "Cura", dipl: "Diplomacia", enga: "Enganação", fort: "Fortitude", furt: "Furtividade", guer: "Guerra",
  inic: "Iniciativa", inti: "Intimidação", intu: "Intuição", inve: "Investigação", joga: "Jogatina", ladi: "Ladinagem",
  luta: "Luta", mist: "Misticismo", nobr: "Nobreza", ofic: "Ofício", perc: "Percepção", pilo: "Pilotagem",
  pont: "Pontaria", refl: "Reflexos", reli: "Religião", sobr: "Sobrevivência", vont: "Vontade"
};
const PERICIAS_FIXAS = ["fort", "refl", "vont", "perc"]; // já são campos próprios

const textoLimpo = (html, max = 400) => {
  const t = String(html ?? "")
    .replace(/<section[^>]*class="[^"]*secret[^"]*"[^>]*>[\s\S]*?<\/section>/gi, " ") // nunca mostrar segredos do mestre
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")   // @UUID[...]{Nome} -> Nome
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max) + "…" : t;
};
const descricaoItem = item => textoLimpo(first(item, ["system.description.value", "system.descricao.value", "system.description", "system.descricao"]));

/** Soma as partes de uma rolagem T20: números e chaves de perícia/atributo viram bônus. */
function bonusDeParts(actor, parts) {
  let bonus = 0, dados = [];
  for (const p of parts ?? []) {
    const f = String(Array.isArray(p) ? p[0] : p ?? "").trim();
    if (!f || /^1d20$/i.test(f)) continue;
    if (/^[+-]?\d+$/.test(f)) bonus += Number(f);
    else if (gp(actor, `system.pericias.${f}`) !== undefined) bonus += perVal(gp(actor, `system.pericias.${f}`));
    else if (gp(actor, `system.atributos.${f}`) !== undefined) { const at = gp(actor, `system.atributos.${f}`); bonus += Number(at?.value) || Number(at?.base) || 0; }
    else dados.push(f);
  }
  return { bonus, dados };
}

function ataqueEscrito(actor, nome) {
  const txt = [gp(actor, "system.detalhes.ataquescac"), gp(actor, "system.detalhes.ataquesad")].filter(Boolean).join(", ");
  const nomeRe = nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = txt.match(new RegExp(nomeRe + "[^+\\-\\d(]*([+-]\\d+)", "i"));
  return m ? Number(m[1]) : null;
}

function detalheArma(item) {
  const actor = item.actor ?? item.parent;
  const partes = [];
  const rolls = gp(item, "system.rolls");
  if (Array.isArray(rolls) && rolls.length) {
    for (const r of rolls) {
      if (r.type === "ataque") {
        const escrito = ataqueEscrito(actor, item.name);
        const bonus = escrito ?? bonusDeParts(actor, r.parts).bonus;
        partes.push(`Ataque ${bonus >= 0 ? "+" : ""}${bonus}`);
      } else if (r.type === "dano") {
        const d = (r.parts ?? []).map(p => (Array.isArray(p) ? [p[0], p[1]].filter(Boolean).join(" ") : p)).filter(Boolean);
        if (d.length) partes.push(`Dano ${d.join(" + ")}`);
      }
    }
  } else {
    const dano = first(item, ["system.dano", "system.damage.parts"]);
    if (typeof dano === "string") partes.push(`Dano ${dano}`);
  }
  const crit = first(item, ["system.criticoM"]);
  const critX = first(item, ["system.criticoX"]);
  if (crit !== undefined) partes.push(`Crítico ${crit < 20 ? crit + "+" : crit}/x${critX ?? 2}`);
  const alc = first(item, ["system.alcance"]);
  if (alc && alc !== "none") partes.push(`Alcance ${alc}`);
  return partes.join(" · ");
}

const CATEGORIAS = {
  ataque:     { label: "Um ataque", filtro: i => TIPOS_ATAQUE.includes(i.type) },
  habilidade: { label: "Uma habilidade / poder", filtro: i => TIPOS_HABILIDADE.includes(i.type) },
  magia:      { label: "Uma magia", filtro: i => TIPOS_MAGIA.includes(i.type) },
  outro:      { label: "Outra característica (equipamento, item...)", filtro: i => ![...TIPOS_ATAQUE, ...TIPOS_HABILIDADE, ...TIPOS_MAGIA].includes(i.type) },
  pericia:    { label: "Uma perícia", pericia: true }
};

/** Lista de entradas reveláveis de uma categoria: {id, nome, detalhe} */
function entradasCategoria(actor, cat) {
  if (!actor) return [];
  const c = CATEGORIAS[cat];
  if (c.pericia) {
    const per = gp(actor, "system.pericias") ?? {};
    return Object.entries(per)
      .filter(([k]) => !PERICIAS_FIXAS.includes(k))
      .map(([k, v]) => ({ k, val: perVal(v), label: v?.label }))
      .filter(p => !Number.isNaN(p.val) && p.val !== 0)
      .sort((a, b) => b.val - a.val)
      .map(p => ({ id: `per:${p.k}`, nome: `${p.label || NOMES_PERICIA[p.k] || NOMES_PERICIA[p.k.slice(0, 3) + "c"] || p.k} ${p.val >= 0 ? "+" : ""}${p.val}`, detalhe: "" }));
  }
  return actor.items.filter(c.filtro).map(i => ({
    id: i.id,
    nome: i.name,
    detalhe: [TIPOS_ATAQUE.includes(i.type) ? detalheArma(i) : "", descricaoItem(i)].filter(Boolean).join(" — ")
  }));
}

function buscarEntrada(actor, id) {
  for (const cat of Object.keys(CATEGORIAS)) {
    const e = entradasCategoria(actor, cat).find(x => x.id === id);
    if (e) return { ...e, cat };
  }
  return null;
}
const htmlEntrada = e => `<li><b>${esc(e.nome)}</b>${e.detalhe ? `<br><small>${esc(e.detalhe)}</small>` : ""}</li>`;

function isResponsibleGM() {
  const gm = game.users.activeGM ?? game.users.find(u => u.isGM && u.active);
  return gm?.id === game.user.id;
}

/* ------------------------------------------------------------------ */
/* Teste de identificação                                              */
/* ------------------------------------------------------------------ */
/**
 * Abre a caixa de rolagem de perícia do próprio sistema Tormenta20 (com poderes,
 * bônus, gasto de PM etc.) e devolve o total, ou null se o jogador cancelar.
 */
async function rolarMisticismo(actor, nomeAlvo) {
  if (typeof actor.rollPericia !== "function") {
    const roll = await new Roll(`1d20 + ${perVal(gp(actor, "system.pericias.mist"))}`).evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `Misticismo (Identificar ${esc(nomeAlvo)})` });
    return roll.total;
  }
  const totalDe = x => {
    if (typeof x === "number") return x;
    const t = x?.total ?? x?.roll?.total ?? x?.rolls?.[0]?.total ?? (Array.isArray(x) ? x[0]?.total : undefined);
    return typeof t === "number" ? t : null;
  };
  return new Promise(resolve => {
    let feito = false;
    const fim = v => {
      if (feito) return;
      feito = true;
      Hooks.off("createChatMessage", hookId);
      clearTimeout(timer);
      resolve(v);
    };
    // Captura a mensagem de rolagem que o sistema cria após a caixa ser confirmada.
    const hookId = Hooks.on("createChatMessage", msg => {
      const autor = msg.author?.id ?? msg.user?.id ?? msg.user;
      if (autor !== game.user.id || !msg.rolls?.length) return;
      if (msg.speaker?.actor && msg.speaker.actor !== actor.id) return;
      // Só aceita a rolagem de Misticismo (evita capturar outra rolagem se a caixa for cancelada).
      const texto = `${msg.flavor ?? ""} ${msg.content ?? ""} ${JSON.stringify(msg.flags?.tormenta20 ?? {})}`.toLowerCase();
      if (!texto.includes("misticismo") && !texto.includes("mist")) return;
      fim(msg.rolls[0].total);
    });
    const timer = setTimeout(() => fim(null), 2 * 60 * 1000);
    Promise.resolve(actor.rollPericia("mist", { message: true }))
      .then(ret => { const t = totalDe(ret); if (t !== null) fim(t); else if (ret === null || ret === false) fim(null); })
      .catch(err => { console.error(MOD, err); fim(null); });
  });
}

async function identificar() {
  const target = game.user.targets.first();
  if (!target) return ui.notifications.warn("Selecione um alvo (target) para identificar.");
  const actor = canvas.tokens.controlled[0]?.actor ?? game.user.character;
  if (!actor) return ui.notifications.warn("Selecione o token do seu personagem.");
  const alvoActor = target.actor;
  if (!alvoActor) return ui.notifications.warn("O alvo não tem ficha.");

  const nd = parseND(CAMPOS.nd.get(alvoActor));
  const cd = 15 + nd;
  const total = await rolarMisticismo(actor, target.name);
  if (total === null) return; // caixa fechada/cancelada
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

  const rollMsg = await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="t20-ident-chat">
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

  const cats = Object.entries(CATEGORIAS).map(([k, c]) => `
    <label>${c.label}: <input type="number" name="cat:${k}" value="0" min="0" max="${perguntas}" step="1" style="width:4em"></label>`).join("");

  const content = `<form class="t20-ident-form">
    <p>Você pode fazer <b>${perguntas}</b> pergunta(s) sobre <b>${esc(tokenDoc.name)}</b>.</p>
    <div class="t20-ident-count">Escolhidas: <span>0</span> / ${perguntas}</div>
    <h4>Estatísticas</h4>
    <div class="t20-ident-grid">${checks}</div>
    <h4>Habilidades da criatura</h4>
    <div class="t20-ident-grid">${cats}</div>
    <label><input type="checkbox" name="__livre"> Pergunta livre ao mestre (conta como 1):</label>
    <textarea name="livreTexto" placeholder="Ex.: Ela é vulnerável a fogo?"></textarea>
  </form>`;

  const contar = el => {
    const checks = el.querySelectorAll("input[type=checkbox]:checked:not(:disabled)").length;
    const nums = [...el.querySelectorAll("input[type=number]")].reduce((s, i) => s + Math.max(0, parseInt(i.value) || 0), 0);
    return checks + nums;
  };

  new Dialog({
    title: `Identificar: ${tokenDoc.name}`,
    content,
    buttons: {
      ok: {
        icon: '<i class="fas fa-eye"></i>',
        label: "Revelar",
        callback: async html => {
          const el = toEl(html);
          if (contar(el) > perguntas) return ui.notifications.error("Perguntas demais selecionadas.");
          const keys = [...el.querySelectorAll("input[type=checkbox]:checked:not(:disabled)")]
            .map(i => i.name).filter(n => n !== "__livre");
          const cats = {};
          el.querySelectorAll("input[type=number]").forEach(i => {
            const n = Math.max(0, parseInt(i.value) || 0);
            if (n) cats[i.name.slice(4)] = n;
          });
          const livre = el.querySelector("input[name=__livre]").checked;
          const livreTexto = el.querySelector("textarea[name=livreTexto]").value.trim();
          enviarRevelacao({ tokenUuid: tokenDoc.uuid, keys, cats, livre: livre ? (livreTexto || "(sem texto)") : null, userId: game.user.id });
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
        const n = contar(el);
        counter.querySelector("span").textContent = n;
        counter.classList.toggle("over", n > perguntas);
        el.querySelectorAll("input[type=checkbox]:not(:checked):not(:disabled)")
          .forEach(i => { i.closest("label").style.opacity = n >= perguntas ? .5 : 1; });
      };
      el.querySelectorAll("input").forEach(i => i.addEventListener("change", ev => {
        if (contar(el) > perguntas) {
          if (ev.target.type === "checkbox") ev.target.checked = false;
          else ev.target.value = Math.max(0, (parseInt(ev.target.value) || 0) - (contar(el) - perguntas));
          ui.notifications.warn(`Máximo de ${perguntas} pergunta(s).`);
        }
        update();
      }));
      update();
    }
  }, { width: 500 }).render(true);
}

/* ------------------------------------------------------------------ */
/* Revelação (executada pelo mestre)                                   */
/* ------------------------------------------------------------------ */
function enviarRevelacao(data) {
  if (game.user.isGM) return aplicarRevelacao(data);
  if (!game.users.some(u => u.isGM && u.active)) return ui.notifications.warn("Nenhum mestre conectado para registrar a revelação.");
  game.socket.emit(SOCKET, { type: "revelar", ...data });
}

async function aplicarRevelacao({ tokenUuid, keys = [], cats = {}, items, livre = null, userId, notas, substituir = false }) {
  const tokenDoc = await fromUuid(tokenUuid);
  if (!tokenDoc) return;
  const actor = tokenDoc.actor;
  const antes = getRevealed(tokenDoc);
  const antesItems = getRevItems(tokenDoc);
  const novas = substituir ? keys : [...new Set([...antes, ...keys])];

  // Itens: o mestre define a lista inteira; o jogador pede por categoria.
  let novosItems = substituir && items ? [...items] : [...antesItems];
  const semMais = [];
  for (const [cat, n] of Object.entries(cats)) {
    if (!CATEGORIAS[cat]) continue;
    const pendentes = entradasCategoria(actor, cat).filter(e => !novosItems.includes(e.id));
    novosItems.push(...pendentes.slice(0, n).map(e => e.id));
    if (pendentes.length < n) semMais.push(CATEGORIAS[cat].label.toLowerCase());
  }

  const notasAntes = getNotas(tokenDoc);
  const update = { [`flags.${MOD}.revealed`]: novas, [`flags.${MOD}.revealedItems`]: novosItems };
  if (notas !== undefined) update[`flags.${MOD}.notas`] = notas;
  const alvo = armazem(tokenDoc);
  await alvo.update(update);
  // migra/limpa dados antigos salvos direto no token
  if (alvo !== tokenDoc && tokenDoc.flags?.[MOD]) await tokenDoc.update({ [`flags.-=${MOD}`]: null });

  const adicionadas = novas.filter(k => !antes.includes(k));
  const itensNovos = novosItems.filter(id => !antesItems.includes(id)).map(id => buscarEntrada(actor, id)).filter(Boolean);
  const user = game.users.get(userId);
  const notasMudaram = notas !== undefined && notas !== notasAntes;
  if (adicionadas.length || itensNovos.length || notasMudaram || semMais.length) {
    const linhas = adicionadas.map(k => `<tr><th>${CAMPOS[k].label}</th><td>${fmt(CAMPOS[k].get(actor))}</td></tr>`).join("");
    await ChatMessage.create({
      speaker: { alias: "Identificar Criatura" },
      content: `<div class="t20-ident-chat t20-ident-info"><h3>${esc(tokenDoc.name)}</h3>
        ${linhas ? `<table>${linhas}</table>` : ""}
        ${itensNovos.length ? `<ul>${itensNovos.map(htmlEntrada).join("")}</ul>` : ""}
        ${semMais.length ? `<p class="vazio">Não há mais nada a descobrir em: ${esc(semMais.join(", "))}.</p>` : ""}
        ${notasMudaram && notas ? `<p><b>Notas do mestre:</b> ${esc(notas)}</p>` : ""}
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
function temAlgo(tokenDoc) {
  return getRevealed(tokenDoc).length || getRevItems(tokenDoc).length || getNotas(tokenDoc);
}

function htmlConhecido(tokenDoc) {
  if (!temAlgo(tokenDoc)) return `<p class="vazio">Nada se sabe sobre esta criatura ainda.</p>`;
  const actor = tokenDoc.actor;
  const notas = getNotas(tokenDoc);
  const linhas = getRevealed(tokenDoc).filter(k => CAMPOS[k]).map(k => `<tr><th>${CAMPOS[k].label}</th><td>${fmt(CAMPOS[k].get(actor))}</td></tr>`).join("");
  const porCat = {};
  for (const id of getRevItems(tokenDoc)) {
    const e = buscarEntrada(actor, id);
    if (e) (porCat[e.cat] ??= []).push(e);
  }
  const titulos = { ataque: "Ataques", habilidade: "Habilidades / Poderes", magia: "Magias", outro: "Outras características", pericia: "Perícias" };
  const blocos = Object.keys(CATEGORIAS).filter(c => porCat[c]).map(c => `<h4>${titulos[c]}</h4><ul>${porCat[c].map(htmlEntrada).join("")}</ul>`).join("");
  return `${linhas ? `<table>${linhas}</table>` : ""}${blocos}${notas ? `<p><b>Notas:</b> ${esc(notas)}</p>` : ""}`;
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
  }, { width: 420 }).render(true);
}

/* ------------------------------------------------------------------ */
/* Modal do mestre: revelar/ocultar qualquer campo, item + notas       */
/* ------------------------------------------------------------------ */
function editorMestre(tokenDoc) {
  tokenDoc ??= canvas.tokens.controlled[0]?.document ?? game.user.targets.first()?.document;
  if (!tokenDoc) return ui.notifications.warn("Selecione um token.");
  const actor = tokenDoc.actor;
  const rev = new Set(getRevealed(tokenDoc));
  const revItems = new Set(getRevItems(tokenDoc));
  const checks = Object.entries(CAMPOS).map(([k, c]) => `
    <label><input type="checkbox" name="${k}" ${rev.has(k) ? "checked" : ""}> ${c.label}
      <small>(${esc(c.get(actor) ?? "?")})</small></label>`).join("");
  const titulos = { ataque: "Ataques", habilidade: "Habilidades / Poderes", magia: "Magias", outro: "Outras características", pericia: "Perícias" };
  const itens = Object.keys(CATEGORIAS).map(cat => {
    const es = entradasCategoria(actor, cat);
    if (!es.length) return "";
    return `<h4>${titulos[cat]}</h4><div class="t20-ident-grid">${es.map(e => `
      <label title="${esc(e.detalhe)}"><input type="checkbox" data-item="${esc(e.id)}" ${revItems.has(e.id) ? "checked" : ""}> ${esc(e.nome)}</label>`).join("")}</div>`;
  }).join("");
  new Dialog({
    title: `Revelar aos jogadores: ${tokenDoc.name}`,
    content: `<form class="t20-ident-form" style="max-height:70vh;overflow-y:auto">
      <h4>Estatísticas</h4><div class="t20-ident-grid">${checks}</div>
      ${itens}
      <label>Notas visíveis aos jogadores (fraquezas, informação falsa...):</label>
      <textarea name="notas">${esc(getNotas(tokenDoc))}</textarea></form>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-save"></i>', label: "Salvar",
        callback: html => {
          const el = toEl(html);
          const keys = [...el.querySelectorAll("input[type=checkbox][name]:checked")].map(i => i.name);
          const items = [...el.querySelectorAll("input[type=checkbox][data-item]:checked")].map(i => i.dataset.item);
          const notas = el.querySelector("textarea[name=notas]").value.trim();
          aplicarRevelacao({ tokenUuid: tokenDoc.uuid, keys, items, notas, userId: game.user.id, substituir: true });
        }
      },
      cancel: { label: "Cancelar" }
    },
    default: "ok"
  }, { width: 560 }).render(true);
}

/* ------------------------------------------------------------------ */
/* Tooltip ao passar o mouse no token                                  */
/* ------------------------------------------------------------------ */
/** Versão compacta para o tooltip: estatísticas em grade, itens só pelo nome. */
function htmlTooltip(tokenDoc) {
  const actor = tokenDoc.actor;
  const stats = getRevealed(tokenDoc).filter(k => CAMPOS[k]).map(k => {
    const v = CAMPOS[k].get(actor);
    const curto = { nd: "ND", tipo: "Tipo", defesa: "Defesa", pv: "PV", pm: "PM", fort: "Fort", refl: "Ref", vont: "Von",
      atributos: "Atrib.", deslocamento: "Desloc.", resistencias: "Resist.", percepcao: "Sentidos" }[k] ?? CAMPOS[k].label;
    const longo = ["atributos", "resistencias", "percepcao", "tipo"].includes(k);
    return `<div class="st${longo ? " largo" : ""}"><span class="k">${esc(curto)}</span> <span class="v">${v === undefined ? "?" : esc(v)}</span></div>`;
  }).join("");
  const porCat = {};
  for (const id of getRevItems(tokenDoc)) {
    const e = buscarEntrada(actor, id);
    if (e) (porCat[e.cat] ??= []).push(e);
  }
  const icones = { ataque: "fa-swords", habilidade: "fa-star", magia: "fa-wand-sparkles", outro: "fa-gem", pericia: "fa-dice-d20" };
  const titulos = { ataque: "Ataques", habilidade: "Habilidades", magia: "Magias", outro: "Outros", pericia: "Perícias" };
  const cats = Object.keys(CATEGORIAS).filter(c => porCat[c]).map(c => {
    const nomes = porCat[c].map(e => {
      // ataques mostram números (curtos); o resto só o nome
      const extra = c === "ataque" && e.detalhe ? ` <span class="v">${esc(e.detalhe.split(" — ")[0])}</span>` : "";
      return `<span class="chip">${esc(e.nome)}${extra}</span>`;
    }).join("");
    return `<div class="cat"><div class="ct"><i class="fas ${icones[c]}"></i> ${titulos[c]}</div><div class="chips">${nomes}</div></div>`;
  }).join("");
  const notas = getNotas(tokenDoc);
  return `${stats ? `<div class="stats">${stats}</div>` : ""}${cats}${notas ? `<div class="notas"><b>Notas:</b> ${esc(notas)}</div>` : ""}`;
}

let tooltip;
function mostrarTooltip(token, hovered) {
  if (!tooltip) {
    tooltip = Object.assign(document.createElement("div"), { id: "t20-ident-tooltip", className: "t20-ident-tooltip" });
    document.body.appendChild(tooltip);
  }
  const doc = token?.document;
  if (!doc || !hovered || !temAlgo(doc) || !game.settings.get(MOD, "tooltip")) { tooltip.style.display = "none"; return; }

  const n = getRevealed(doc).length + getRevItems(doc).length + (getNotas(doc) ? 3 : 0);
  tooltip.classList.toggle("grande", n > 10);
  tooltip.innerHTML = `<div class="titulo">${esc(doc.name)}</div><div class="corpo">${htmlTooltip(doc)}</div>
    <div class="dica">Alt+I: ver tudo</div>`;
  tooltip.style.visibility = "hidden";
  tooltip.style.display = "block";

  // Posiciona ao lado do token, sem sair da tela (vira para a esquerda/ajusta a altura).
  const m = 8;
  const b = token.bounds ?? { x: token.x, y: token.y, right: token.x + token.w, bottom: token.y + token.h };
  const dir = canvas.clientCoordinatesFromCanvas({ x: b.right ?? b.x + b.width, y: b.y });
  const esq = canvas.clientCoordinatesFromCanvas({ x: b.x, y: b.y });
  const r = tooltip.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  let left = dir.x + m;
  if (left + r.width > vw - m) left = esq.x - r.width - m;
  left = Math.max(m, Math.min(left, vw - r.width - m));
  let top = Math.max(m, Math.min(dir.y, vh - r.height - m));
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
  // A dica só aparece quando o conteúdo foi cortado.
  const corpo = tooltip.querySelector(".corpo");
  const cortado = corpo.scrollHeight > corpo.clientHeight + 2;
  corpo.classList.toggle("cortado", cortado);
  tooltip.querySelector(".dica").style.display = cortado ? "block" : "none";
  tooltip.style.visibility = "visible";
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */
Hooks.once("init", () => {
  game.settings.register(MOD, "mostrarCD", {
    name: "Mostrar a CD aos jogadores", hint: "Se desmarcado, a CD (e portanto o ND) só aparece para o mestre.",
    scope: "world", config: true, type: Boolean, default: false
  });
  // Imunidades padrão por tipo (Tormenta20). Editáveis pelo mestre; deixe vazio para nenhuma.
  const PADRAO = {
    mor: "cansaço, efeitos metabólicos, trevas, veneno",
    con: "cansaço, efeitos metabólicos, veneno",
    ani: "", esp: "", hum: "", mon: ""
  };
  for (const [k, v] of Object.entries(PADRAO)) {
    game.settings.register(MOD, `imunidades.${k}`, {
      name: `Imunidades padrão: ${TIPOS_CRIATURA[k]}`,
      hint: "Separadas por vírgula. Somadas às imunidades da ficha no campo Resistências/Imunidades.",
      scope: "world", config: true, type: String, default: v
    });
  }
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
  game.modules.get(MOD).api = { identificar, verInformacoes, editorMestre, CAMPOS, CATEGORIAS, entradasCategoria, htmlTooltip };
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
Hooks.on("updateActor", (actor, change) => {
  const hov = canvas.tokens?.hover;
  if (foundry.utils.hasProperty(change, `flags.${MOD}`) && hov && armazem(hov.document) === actor) mostrarTooltip(hov, true);
});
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
  btn.className = `control-icon t20-ident-hud ${temAlgo(doc) ? "revealed" : ""}`;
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
