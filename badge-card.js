{ // bloc isolé
/*
 * Badge Card (FR)
 * Carte Home Assistant « badges du portail » : photo du portail en tête, une ligne par personne avec initiales,
 * heure du dernier passage (relative et absolue), passages récents mis en avant, anciens estompés.
 * v2 : droit d'accès (autorisé / bloqué) et musique de chaque personne réglables depuis la carte, écoute de la musique,
 * bandeau « vient de badger » en direct.
 * v2.1 : « Remplacer le badge » (le prochain badge lu sur le lecteur devient celui de la personne).
 * v2.2 : musique « Selon la saison » (4 musiques, une par saison, saison en cours mise en avant).
 * v2.3 : onglet « Sonnette » (musique aléatoire à chaque appui : marche/arrêt, dernière musique, musiques du tirage).
 * Style verre, thème clair/sombre automatique, éditeur visuel, textes en français.
 */
const CARD_VERSION = "2.3.0";

/* === NUANCE COMMUNE v2 (cartes Johan854) ===
 * Bloc identique dans toutes les cartes. Options : nuance, nuance_perso, intensite.
 * nuance "theme" (par défaut) : suit la variable carte-nuance du thème Home Assistant ;
 * si elle n'existe pas, la carte garde ses couleurs d'origine. Intensité : 0 = neutre, 1 = normal, 2 = très coloré. */
const GV_NUANCES = [["braise", "Braise (rouge)", "#e0524f"], ["ocean", "Océan (bleu)", "#2f8fd8"], ["lagon", "Lagon (turquoise)", "#1fb5a8"], ["foret", "Forêt (vert)", "#3fae5a"], ["lavande", "Lavande (violet)", "#8a63d8"], ["framboise", "Framboise (rose)", "#e05597"], ["ambre", "Ambre (orange)", "#e8902c"], ["ardoise", "Ardoise (neutre)", "#7d8595"]];
const GV_DEFAULTS = { nuance: "theme", intensite: 1 };
const gvAccent = (c) => {
  const p = c && c.nuance_perso;
  if (c && c.nuance === "perso") {
    if (Array.isArray(p) && p.length === 3) return "#" + p.map((v) => Math.max(0, Math.min(255, Math.round(+v || 0))).toString(16).padStart(2, "0")).join("");
    if (typeof p === "string" && /^#?[0-9a-f]{6}$/i.test(p.trim())) return "#" + p.trim().replace("#", "");
  }
  const n = GV_NUANCES.find((x) => x[0] === (c && c.nuance));
  return n ? n[2] : "var(--carte-nuance)";
};
/* Variables posées sur <ha-card> : --g-bg-x (fond dégradé teinté) et --acc-ui-x (couleur d'accent).
 * Sans nuance (thème sans carte-nuance), elles sont invalides : chaque carte retombe alors sur ses couleurs d'origine. */
const gvStyle = (c, dark) => {
  const i = Number(c && c.intensite), ai = Number.isFinite(i) ? Math.max(0, Math.min(2, i)) : 1;
  const m = (pct, base) => `color-mix(in srgb,var(--acc-ui) ${+(pct * ai).toFixed(1)}%,${base})`;
  const bg = dark ? `linear-gradient(160deg,${m(5, "#1b1e32")} 0%,${m(11, "#1f1b2c")} 55%,${m(22, "#1c1620")} 100%)`
    : `linear-gradient(160deg,${m(2, "#f8f9fd")} 0%,${m(5, "#eef1f8")} 55%,${m(11, "#f8f8fa")} 100%)`;
  return `--acc-ui:${gvAccent(c)};--g-bg-x:${bg};--acc-ui-x:color-mix(in srgb,var(--acc-ui) ${dark ? "80%,#fff" : "82%,#000"})`;
};
const GV_FIELDS = [
  { name: "nuance", selector: { select: { mode: "dropdown", options: [{ value: "theme", label: "Selon le thème (couleurs d'origine)" }, ...GV_NUANCES.map((n) => ({ value: n[0], label: n[1] })), { value: "perso", label: "Personnalisée" }] } } },
  { name: "nuance_perso", selector: { color_rgb: {} } },
  { name: "intensite", selector: { number: { min: 0, max: 2, step: 0.1, mode: "slider" } } }];
const GV_LABELS = { nuance: "Nuance de couleur", nuance_perso: "Couleur personnalisée (nuance « Personnalisée »)", intensite: "Intensité de la nuance" };
/* === FIN NUANCE COMMUNE === */
const DEFAULTS = {
  title: "Accès", theme: "auto", ...GV_DEFAULTS,
  people: [], // [{ entity, name, icon, autorise, musique }] ou noms d'entités (input_text, sensor, datetime…)
  recent_minutes: 60, // passage « récent » (mis en avant)
  old_days: 7, // au-delà, la ligne est estompée
  sort_by_recent: false,
  time_source: "auto", // auto = valeur lue dans l'entité, sinon date de changement ; value ; changed
  empty_text: "Pas encore de passage",
  image: "", // photo du portail en tête, ex. /local/image/portail.jpg
  image_height: 170, // hauteur de la photo (px)
  image_position: "center", // cadrage de la photo (CSS object-position)
  controls: true, // droit + musique réglables (entités trouvées automatiquement)
  live_entity: "", // ex. sensor.nom_du_badge : bandeau « vient de badger »
  music_prefix: "switch.espbadgesportail_", // interrupteur de la musique = préfixe + nom en slug
  learn_entity: "input_text.badge_apprentissage", // prénom (slug) qui attend son nouveau badge
  learn_message: "input_text.badge_apprentissage_message", // résultat « slug|ok|texte »
  season_entity: "sensor.saison_meteo", // saison en cours (spring/summer/autumn/winter ou en français)
  doorbell_entity: "binary_sensor.portail_visiteur", // bouton de sonnette
  doorbell_random: "input_boolean.sonnette_musique_aleatoire", // musique aléatoire marche/arrêt (onglet affiché s'il existe)
  doorbell_last: "input_text.sonnette_derniere_musique", // dernière musique jouée (entity_id)
  doorbell_excluded: "input_text.sonnette_musiques_exclues", // musiques retirées du tirage, « noel,dracula »
};
const SEASON_CHOICE = "Selon la saison";
/* [clé de l'entité, valeurs reconnues dans le capteur de saison, libellé, icône] */
const SEASONS = [["printemps", ["spring", "printemps"], "Printemps", "mdi:flower"], ["ete", ["summer", "ete", "été"], "Été", "mdi:white-balance-sunny"],
  ["automne", ["autumn", "fall", "automne"], "Automne", "mdi:leaf-maple"], ["hiver", ["winter", "hiver"], "Hiver", "mdi:snowflake"]];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMPTY = ["", "unknown", "unavailable", "none", "null", "-", "--", "0"];
const NO_MUSIC = ["", "aucune", "aucun", "none", "unknown", "unavailable"];
const IDLE = ["", "aucun", "apprentissage", "unknown", "unavailable", "none"];
const MSG_SECONDS = 45; // durée d'affichage du résultat d'un remplacement de badge
const p2 = (n) => String(n).padStart(2, "0");
/* Même règle que le filtre slugify de Home Assistant (accents retirés, minuscules, « _ ») */
const slug = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/* Lit une date dans des formats courants : ISO, « 28/10/2026 18:42 », « 18:42 », timestamp */
function parseWhen(raw, now = new Date()) {
  const v = String(raw ?? "").trim();
  if (EMPTY.includes(v.toLowerCase())) return null;
  if (/^\d{9,13}(\.\d+)?$/.test(v)) { const n = Number(v); return new Date(n < 1e12 ? n * 1000 : n); }
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(.*)$/);
  if (m) { const t = Date.parse(v.replace(" ", "T")); return isNaN(t) ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : new Date(t); }
  m = v.match(/(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?[ T,àa]*(\d{1,2})[:hH](\d{2})(?::(\d{2}))?/);
  if (m) { let y = m[3] ? +m[3] : now.getFullYear(); if (y < 100) y += 2000; return new Date(y, +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)); }
  m = v.match(/^(\d{1,2})[:hH](\d{2})(?::(\d{2}))?$/);
  if (m) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), +m[1], +m[2], +(m[3] || 0)); if (d > now) d.setDate(d.getDate() - 1); return d; }
  const t = Date.parse(v); return isNaN(t) ? null : new Date(t);
}
function rel(d, now) {
  const s = Math.max(0, Math.round((now - d) / 1000));
  if (s < 60) return "à l'instant";
  const mn = Math.floor(s / 60); if (mn < 60) return `il y a ${mn} min`;
  const h = Math.floor(mn / 60); if (h < 24) return `il y a ${h} h${mn % 60 ? " " + p2(mn % 60) : ""}`;
  const j = Math.floor(h / 24); return `il y a ${j} j`;
}
function abs(d, now) {
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(now) - day(d)) / 864e5), hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  if (diff === 0) return `Aujourd'hui à ${hm}`;
  if (diff === 1) return `Hier à ${hm}`;
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}${d.getFullYear() !== now.getFullYear() ? "/" + d.getFullYear() : ""} à ${hm}`;
}
const initials = (n) => { const w = String(n).trim().split(/[\s_-]+/).filter(Boolean); return ((w[0] || "?")[0] + (w.length > 1 ? w[1][0] : "")).toUpperCase(); };

class BadgeCard extends HTMLElement {
  static getConfigElement() { return document.createElement("badge-card-editor"); }
  static getStubConfig(hass) {
    const st = (hass && hass.states) || {};
    const t = Object.keys(st).filter((k) => /^input_text\.badge_[a-z0-9_]+$/.test(k) && !/_numero$|^input_text\.badge_apprentissage/.test(k)).slice(0, 8);
    return { ...DEFAULTS, people: t, live_entity: st["sensor.nom_du_badge"] ? "sensor.nom_du_badge" : "" };
  }
  constructor() { super(); this.attachShadow({ mode: "open" }); this._sig = ""; this._open = null; }
  connectedCallback() { this._iv = setInterval(() => { this._sig = ""; if (this._hass) this._render(); }, 30000); }
  disconnectedCallback() { clearInterval(this._iv); }
  setConfig(config) {
    if (!config) throw new Error("Configuration invalide");
    this._config = { ...DEFAULTS, ...config };
    if (!Array.isArray(this._config.people)) this._config.people = [];
    this._sig = ""; if (this._hass) this._render();
  }
  set hass(hass) {
    this._hass = hass; if (!this._config) return;
    const c = this._config;
    const ids = this._people().flatMap((p) => [p.entity, p.autorise, p.musique, p.numero, ...Object.values(p.saisons || {})])
      .concat(c.live_entity || [], c.learn_entity || [], c.learn_message || [], c.season_entity || [], c.doorbell_entity || [], c.doorbell_random || [], c.doorbell_last || [], c.doorbell_excluded || []);
    const sig = ids.map((e) => { const s = e && hass.states[e]; return s ? s.state + "|" + s.last_changed : "x"; }).join(";") + (this._isDark() ? "d" : "l");
    if (sig !== this._sig) { this._sig = sig; this._render(); }
  }
  getCardSize() { return 1 + this._people().length + (this._config.image ? 3 : 0); }
  /* Entités liées : input_text.badge_<x> -> input_boolean.badge_<x>_autorise / input_select.badge_<x>_musique / input_text.badge_<x>_numero */
  _people() {
    const c = this._config, st = (this._hass && this._hass.states) || {};
    return (c.people || []).map((i) => (typeof i === "string" ? { entity: i } : { ...i })).filter((i) => i && i.entity).map((p) => {
      if (c.controls !== false) {
        const obj = p.entity.split(".")[1] || "";
        const a = `input_boolean.${obj}_autorise`, m = `input_select.${obj}_musique`;
        if (p.autorise === undefined && st[a]) p.autorise = a;
        if (p.musique === undefined && st[m]) p.musique = m;
        const n = `input_text.${obj}_numero`;
        if (p.numero === undefined && st[n]) p.numero = n;
        if (p.saisons === undefined) {
          const ss = {}; SEASONS.forEach(([k]) => { const e = `input_select.${obj}_musique_${k}`; if (st[e]) ss[k] = e; });
          if (Object.keys(ss).length) p.saisons = ss;
        }
      } else { delete p.autorise; delete p.musique; delete p.numero; delete p.saisons; }
      p.slug = p.slug || (p.entity.split(".")[1] || "").replace(/^badge_/, "");
      return p;
    });
  }
  _isDark() {
    const t = this._config && this._config.theme;
    if (t === "dark") return true; if (t === "light") return false;
    const dm = this._hass && this._hass.themes && this._hass.themes.darkMode;
    return typeof dm === "boolean" ? dm : !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }
  _when(s, now) {
    const c = this._config; if (!s || s.state === "unavailable") return { d: null, raw: "" };
    const empty = EMPTY.includes(String(s.state).trim().toLowerCase());
    if (c.time_source === "changed") return { d: new Date(s.last_changed), raw: s.state };
    const d = parseWhen(s.state, now);
    if (d) return { d, raw: s.state };
    if (c.time_source === "auto" && !empty && s.state) return { d: null, raw: s.state };
    return { d: null, raw: "" };
  }
  _call(domain, service, data) { if (this._hass) this._hass.callService(domain, service, data); }
  _more(entityId) { this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true })); }
  /* Musiques de l'ESP : interrupteurs <music_prefix>*, sauf mute */
  _bellTracks(h) {
    const pre = this._config.music_prefix || "";
    const list = Object.keys(h.states).filter((k) => pre && k.startsWith(pre) && !/mute/i.test(k)).map((k) => ({ key: k.slice(pre.length), entity: k, name: String(h.states[k].attributes.friendly_name || k) }));
    const first = list.length > 1 && list.every((t) => t.name.split(" ")[0] === list[0].name.split(" ")[0]) ? list[0].name.split(" ")[0] + " " : "";
    return list.map((t) => ({ ...t, name: first && t.name.startsWith(first) ? t.name.slice(first.length) : t.name }));
  }
  _bell(c, h, now) {
    const rnd = h.states[c.doorbell_random], on = rnd && rnd.state === "on";
    const db = c.doorbell_entity && h.states[c.doorbell_entity];
    const ring = db && db.state === "on" ? "Ça sonne !" : db ? rel(new Date(db.last_changed), now) : "";
    const tracks = this._bellTracks(h);
    const exS = c.doorbell_excluded && h.states[c.doorbell_excluded];
    const ex = new Set(exS ? String(exS.state || "").split(",").map((x) => x.trim()).filter((x) => x && !EMPTY.includes(x)) : []);
    const lastS = c.doorbell_last && h.states[c.doorbell_last], lastE = lastS && h.states[lastS.state] ? lastS.state : "";
    const lastT = tracks.find((t) => t.entity === lastE);
    const nIn = tracks.filter((t) => !ex.has(t.key)).length;
    return `<div class="bell${on ? "" : " dis"}">
      <div class="card">
        <div class="stat"><span class="av"><ha-icon icon="mdi:bell"></ha-icon></span><span class="who"><b>Dernier appui</b><small>${esc(ring ? ring.charAt(0).toUpperCase() + ring.slice(1) : "Inconnu")}${db && db.state !== "on" ? ` · ${esc(abs(new Date(db.last_changed), now))}` : ""}</small></span></div>
        <button class="ctl sw ${on ? "on" : ""}" data-act="bell" data-e="${esc(c.doorbell_random)}" role="switch" aria-checked="${on}">
          <ha-icon icon="mdi:music-circle"></ha-icon><span class="lbl">Musique aléatoire${on ? "" : " (arrêtée)"}</span><span class="knob"><i></i></span></button>
        ${lastT ? `<div class="ctl music"><ha-icon icon="mdi:history"></ha-icon><span class="lbl" style="flex:1;font-weight:600;font-size:.92em">Dernière : ${esc(lastT.name)}</span>
          <button class="play" data-act="play" data-m="${esc(lastT.key)}" data-raw="1" aria-label="Écouter"><ha-icon icon="mdi:play"></ha-icon></button></div>` : ""}
      </div>
      ${exS && tracks.length ? `<div class="card">
        <div class="sub"><span>Musiques du tirage · ${nIn} / ${tracks.length}</span><span><button data-act="chips-all">Toutes</button></span></div>
        <div class="chips">${tracks.map((t) => `<button class="chip${ex.has(t.key) ? " off" : ""}${t.entity === lastE ? " last" : ""}" data-act="chip" data-k="${esc(t.key)}" aria-pressed="${!ex.has(t.key)}">${esc(t.name)}</button>`).join("")}</div>
      </div>` : ""}
    </div>`;
  }
  _render() {
    const c = this._config, h = this._hass; if (!c || !h) return;
    const dark = this._isDark(), now = new Date();
    const ses = c.season_entity && h.states[c.season_entity], sv = ses ? String(ses.state).trim().toLowerCase() : "";
    const curDef = SEASONS.find((x) => x[1].includes(sv)), curSeason = curDef ? curDef[0] : "";
    const rows = this._people().map((p) => {
      const s = h.states[p.entity];
      const fn = (s && s.attributes.friendly_name) || p.entity;
      const name = p.name || String(fn).replace(/^(badge|accès|acces)\s+/i, "").replace(/\s*-\s*dernier pointage$/i, "");
      const a = p.autorise && h.states[p.autorise], m = p.musique && h.states[p.musique];
      const blocked = !!a && a.state === "off";
      const seasonal = !!(m && m.state === SEASON_CHOICE);
      const se = seasonal && p.saisons && p.saisons[curSeason] && h.states[p.saisons[curSeason]];
      const eff = seasonal ? (se ? se.state : "") : m ? m.state : "";
      const music = eff && !NO_MUSIC.includes(String(eff).toLowerCase()) ? eff : "";
      const n = p.numero && h.states[p.numero], num = n && !EMPTY.includes(String(n.state).trim().toLowerCase()) ? String(n.state).trim() : "";
      return { p, s, name, a, m, n, num, blocked, music, seasonal, ...this._when(s, now) };
    });
    if (c.sort_by_recent) rows.sort((a, b) => (b.d ? +b.d : -1) - (a.d ? +a.d : -1));
    const recentMs = Number(c.recent_minutes) * 60000, oldMs = Number(c.old_days) * 864e5;
    const nRecent = rows.filter((r) => r.d && now - r.d < recentMs).length;
    const nBlocked = rows.filter((r) => r.blocked).length;
    const sub = [nRecent ? `${nRecent} passage${nRecent > 1 ? "s" : ""} récent${nRecent > 1 ? "s" : ""}` : "Derniers passages", nBlocked ? `${nBlocked} bloqué${nBlocked > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");

    /* Remplacement de badge en cours / résultat */
    const le = c.learn_entity && h.states[c.learn_entity], lm = c.learn_message && h.states[c.learn_message];
    const learning = le && !EMPTY.includes(String(le.state).trim().toLowerCase()) ? String(le.state).trim() : "";
    let msg = null;
    if (lm && lm.state && now - new Date(lm.last_changed) < MSG_SECONDS * 1000) {
      const [ms, mk, ...mt] = String(lm.state).split("|");
      if (mk) msg = { slug: ms, ok: mk === "ok", text: mt.join("|") };
    }

    /* Bandeau en direct */
    let live = "";
    const lr = learning && rows.find((x) => x.p.slug === learning);
    const ls = c.live_entity && h.states[c.live_entity];
    if (ls && !IDLE.includes(String(ls.state).trim().toLowerCase())) {
      const who = String(ls.state).trim(), unk = /^inconnu$/i.test(who);
      const r = rows.find((x) => x.name.toLowerCase() === who.toLowerCase() || slug(x.name) === slug(who));
      const cls = unk || (r && r.blocked) ? "ko" : "ok";
      const txt = unk ? "Badge inconnu au portail" : r && r.blocked ? `${who} : accès refusé` : `${who} vient de badger`;
      live = `<div class="live ${cls}"><ha-icon icon="${cls === "ok" ? "mdi:door-open" : "mdi:shield-alert"}"></ha-icon><span>${esc(txt)}</span></div>`;
    }
    const db = c.doorbell_entity && h.states[c.doorbell_entity];
    if (db && db.state === "on" && !live) live = `<div class="live ring"><ha-icon icon="mdi:bell-ring"></ha-icon><span>On sonne au portail !</span></div>`;
    if (learning) live = `<div class="live learn"><ha-icon icon="mdi:contactless-payment"></ha-icon><span>${esc(`Passe le nouveau badge${lr ? " de " + lr.name : ""} sur le lecteur…`)}</span></div>`;

    const html = rows.map((r) => {
      const age = r.d ? now - r.d : null, cls = !r.d ? (r.raw ? "raw" : "none") : age < recentMs ? "recent" : age > oldMs ? "old" : "";
      const l1 = r.d ? rel(r.d, now) : r.raw ? r.raw : c.empty_text, l2 = r.d ? abs(r.d, now) : r.raw ? "Valeur lue" : "";
      const hasCtl = !!(r.a || r.m || r.n), open = hasCtl && this._open === r.p.entity;
      const waiting = learning && learning === r.p.slug, rmsg = msg && msg.slug === r.p.slug ? msg : null;
      const tag = r.blocked ? `<span class="tag ko">Bloqué</span>` : "";
      const note = r.m ? `<span class="mus${r.music ? "" : " mut"}"><ha-icon icon="${r.seasonal && curDef ? curDef[3] : "mdi:music-note"}"></ha-icon>${esc(r.music || "Sans musique")}</span>` : "";
      let panel = "";
      if (open) {
        const opts = ((r.m && r.m.attributes.options) || []).filter((o) => o !== SEASON_CHOICE || r.p.saisons || o === r.m.state);
        const seasonGrid = r.seasonal && r.p.saisons ? `<div class="seasons">${SEASONS.filter(([k]) => r.p.saisons[k]).map(([k, , lbl, ic]) => {
          const st = h.states[r.p.saisons[k]], val = st ? st.state : "", ok = val && !NO_MUSIC.includes(String(val).toLowerCase());
          return `<div class="ctl season${k === curSeason ? " cur" : ""}"><ha-icon icon="${ic}"></ha-icon><span class="sl">${lbl}${k === curSeason ? "<small>en cours</small>" : ""}</span>
            <select data-act="musique" data-e="${esc(r.p.saisons[k])}" aria-label="Musique de ${esc(r.name)} en ${lbl}">${((st && st.attributes.options) || []).map((o) => `<option value="${esc(o)}"${o === val ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>
            <button class="play sm" data-act="play" data-m="${esc(ok ? val : "")}" ${ok ? "" : "disabled"} aria-label="Écouter"><ha-icon icon="mdi:play"></ha-icon></button></div>`;
        }).join("")}</div>` : "";
        panel = `<div class="panel">
          ${r.a ? `<button class="ctl sw ${r.blocked ? "" : "on"}" data-act="droit" data-e="${esc(r.p.autorise)}" role="switch" aria-checked="${!r.blocked}">
            <ha-icon icon="${r.blocked ? "mdi:lock" : "mdi:lock-open-variant"}"></ha-icon><span class="lbl">${r.blocked ? "Badge bloqué" : "Accès autorisé"}</span><span class="knob"><i></i></span></button>` : ""}
          ${r.m ? `<div class="ctl music"><ha-icon icon="mdi:music"></ha-icon>
            <select data-act="musique" data-e="${esc(r.p.musique)}" aria-label="Musique de ${esc(r.name)}">${opts.map((o) => `<option value="${esc(o)}"${o === r.m.state ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>
            ${r.seasonal ? "" : `<button class="play" data-act="play" data-m="${esc(r.music)}" ${r.music ? "" : "disabled"} aria-label="Écouter"><ha-icon icon="mdi:play"></ha-icon></button>`}</div>${seasonGrid}` : ""}
          ${r.n ? (waiting
            ? `<div class="ctl badge wait"><ha-icon icon="mdi:contactless-payment"></ha-icon><span class="lbl">Passe le nouveau badge sur le lecteur…<small>1 minute maximum</small></span><button class="btn" data-act="cancel">Annuler</button></div>`
            : `<div class="ctl badge"><ha-icon icon="mdi:card-account-details"></ha-icon><span class="lbl">Badge<small>${r.num ? "n° …" + esc(r.num.slice(-4)) : "Aucun badge enregistré"}</small></span><button class="btn" data-act="learn" data-s="${esc(r.p.slug)}">${r.num ? "Remplacer" : "Enregistrer"}</button></div>`) : ""}
          ${rmsg ? `<div class="msg ${rmsg.ok ? "ok" : "ko"}"><ha-icon icon="${rmsg.ok ? "mdi:check-circle" : "mdi:alert-circle"}"></ha-icon>${esc(rmsg.text)}</div>` : ""}
          <button class="more" data-act="more" data-e="${esc(r.p.entity)}"><ha-icon icon="mdi:history"></ha-icon>Historique</button>
        </div>`;
      }
      return `<div class="item ${cls}${r.blocked ? " blocked" : ""}${open ? " open" : ""}">
        <button class="row" data-act="${hasCtl ? "toggle" : "more"}" data-e="${esc(r.p.entity)}" aria-expanded="${open}"><span class="av">${r.p.icon ? `<ha-icon icon="${esc(r.p.icon)}"></ha-icon>` : esc(initials(r.name))}</span>
          <span class="who"><b>${esc(r.name)}${tag}</b><small>${note || esc(l2)}</small></span><span class="when ${r.d ? "" : "mut"}">${esc(l1)}${note && l2 ? `<small>${esc(l2)}</small>` : ""}</span>
          ${hasCtl ? `<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon>` : ""}</button>${panel}</div>`;
    }).join("");

    const hasBell = !!(c.doorbell_random && h.states[c.doorbell_random]);
    const tab = hasBell && this._tab === "sonnette" ? "sonnette" : "badges";
    const tabs = hasBell ? `<div class="tabs" role="tablist">
      <button role="tab" class="${tab === "badges" ? "on" : ""}" aria-selected="${tab === "badges"}" data-act="tab" data-t="badges"><ha-icon icon="mdi:badge-account-horizontal"></ha-icon>Badges</button>
      <button role="tab" class="${tab === "sonnette" ? "on" : ""}" aria-selected="${tab === "sonnette"}" data-act="tab" data-t="sonnette"><ha-icon icon="mdi:bell"></ha-icon>Sonnette</button></div>` : "";
    const body = tab === "sonnette" ? this._bell(c, h, now) : (html || `<div class="empty">Ajoute des personnes dans la configuration.</div>`);
    const head = c.image
      ? `<div class="hero" style="--ih:${Math.max(60, Number(c.image_height) || 170)}px"><img src="${esc(c.image)}" alt="" style="object-position:${esc(c.image_position || "center")}"><div class="shade"></div>
          <div class="ht"><b>${esc(c.title)}</b><small>${esc(sub)}</small></div>${live}</div>`
      : `<div class="head"><b>${esc(c.title)}</b><small>${esc(sub)}</small></div>${live}`;

    this.shadowRoot.innerHTML = `<style>
      * { box-sizing:border-box; }
      ha-card.dark { --bg-text:#f4f6fb; --bg-muted:#a9afc0; --bg-bg:var(--g-bg-x,linear-gradient(160deg,#1b1e32 0%,#1d2230 55%,#162a2a 100%)); --bg-border:rgba(255,255,255,.14); --bg-shadow:0 .6em 2em rgba(0,0,0,.35); --bg-glass:rgba(255,255,255,.07); --bg-glass-b:rgba(255,255,255,.13); --bg-fill:rgba(255,255,255,.12); --bg-ok:#4ee0a0; --bg-ko:#ff6b6b; --bg-acc:var(--acc-ui-x,#7fb3ff); }
      ha-card.light { --bg-text:#1c2030; --bg-muted:#5d6477; --bg-bg:var(--g-bg-x,linear-gradient(160deg,#f8f9fd 0%,#eef1f8 55%,#eaf5f1 100%)); --bg-border:rgba(20,24,40,.12); --bg-shadow:0 .4em 1.4em rgba(20,24,40,.12); --bg-glass:rgba(255,255,255,.7); --bg-glass-b:rgba(20,24,40,.1); --bg-fill:rgba(20,24,40,.08); --bg-ok:#0f9d63; --bg-ko:#d93b3b; --bg-acc:var(--acc-ui-x,#2d6fd6); }
      ha-card { container-type:inline-size; display:flex; flex-direction:column; gap:10px; padding:16px; color:var(--bg-text); border-radius:24px; border:1px solid var(--bg-border); background:var(--bg-bg); box-shadow:var(--bg-shadow); overflow:hidden; }
      button { font:inherit; color:inherit; cursor:pointer; border:0; background:none; padding:0; text-align:left; -webkit-tap-highlight-color:transparent; }
      ha-icon { --mdc-icon-size:1.3em; }
      .head { display:flex; align-items:center; justify-content:space-between; gap:12px; } .head b { font-size:1.1em; font-weight:650; } .head small { color:var(--bg-muted); font-size:.8em; }
      .hero { position:relative; margin:-16px -16px 2px; height:var(--ih); overflow:hidden; }
      .hero img { width:100%; height:100%; object-fit:cover; display:block; }
      .hero .shade { position:absolute; inset:0; background:linear-gradient(180deg,rgba(0,0,0,.05) 30%,rgba(0,0,0,.62) 100%); }
      .hero .ht { position:absolute; left:16px; right:16px; bottom:12px; display:flex; align-items:flex-end; justify-content:space-between; gap:10px; color:#fff; text-shadow:0 1px 4px rgba(0,0,0,.5); }
      .hero .ht b { font-size:1.25em; font-weight:700; } .hero .ht small { font-size:.8em; opacity:.92; text-align:right; }
      .hero .live { position:absolute; top:12px; left:12px; right:12px; }
      .live { display:flex; align-items:center; gap:.5em; padding:.5em .8em; border-radius:.9em; font-weight:620; font-size:.9em; color:#fff; -webkit-backdrop-filter:blur(14px); backdrop-filter:blur(14px); animation:bg-in .35s ease-out; }
      .live.ok { background:color-mix(in srgb,var(--bg-ok) 82%,transparent); } .live.ko { background:color-mix(in srgb,var(--bg-ko) 85%,transparent); }
      @keyframes bg-in { from { opacity:0; transform:translateY(-6px); } }
      .item { border-radius:1em; background:var(--bg-glass); border:1px solid var(--bg-glass-b); -webkit-backdrop-filter:blur(18px) saturate(140%); backdrop-filter:blur(18px) saturate(140%); overflow:hidden; }
      .row { width:100%; display:flex; align-items:center; gap:.8em; padding:.6em .85em; }
      .av { flex:none; width:2.5em; height:2.5em; border-radius:50%; display:grid; place-items:center; font-weight:700; font-size:.85em; background:var(--bg-fill); color:var(--bg-text); }
      .who { flex:1; min-width:0; display:flex; flex-direction:column; } .who b { font-weight:620; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:flex; align-items:center; gap:.45em; }
      .who small { color:var(--bg-muted); font-size:.78em; min-height:1em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .mus { display:inline-flex; align-items:center; gap:.15em; } .mus ha-icon { --mdc-icon-size:1.05em; } .mus.mut { opacity:.7; }
      .tag { font-size:.68em; font-weight:700; padding:.15em .55em; border-radius:1em; letter-spacing:.02em; } .tag.ko { background:color-mix(in srgb,var(--bg-ko) 18%,transparent); color:var(--bg-ko); }
      .when { font-weight:650; font-size:.9em; text-align:right; white-space:nowrap; display:flex; flex-direction:column; align-items:flex-end; } .when small { font-weight:500; font-size:.78em; color:var(--bg-muted); } .when.mut { color:var(--bg-muted); font-weight:500; font-size:.82em; white-space:normal; }
      .chev { flex:none; color:var(--bg-muted); transition:transform .2s; } .open .chev { transform:rotate(180deg); }
      .item.recent { border-color:var(--bg-ok); background:color-mix(in srgb, var(--bg-ok) 14%, transparent); } .item.recent .av { background:var(--bg-ok); color:#06241a; } .item.recent .when { color:var(--bg-ok); }
      .item.blocked .av { background:color-mix(in srgb,var(--bg-ko) 22%,transparent); color:var(--bg-ko); }
      .item.old:not(.open), .item.none:not(.open) { opacity:.55; }
      .item.recent .av { animation:bg-pulse 2.4s ease-out infinite; } @keyframes bg-pulse { 0% { box-shadow:0 0 0 0 color-mix(in srgb, var(--bg-ok) 55%, transparent); } 100% { box-shadow:0 0 0 .7em transparent; } }
      @media (prefers-reduced-motion: reduce) { .item.recent .av, .live, .live ha-icon, .badge.wait ha-icon { animation:none; } }
      .panel { display:flex; flex-direction:column; gap:.5em; padding:0 .85em .8em; animation:bg-in .2s ease-out; }
      .ctl { display:flex; align-items:center; gap:.6em; padding:.55em .7em; border-radius:.8em; background:var(--bg-fill); }
      .sw .lbl { flex:1; font-weight:600; font-size:.92em; } .sw ha-icon { color:var(--bg-ko); } .sw.on ha-icon { color:var(--bg-ok); }
      .knob { flex:none; width:2.6em; height:1.5em; border-radius:1em; background:color-mix(in srgb,var(--bg-ko) 55%,transparent); position:relative; transition:background .2s; }
      .knob i { position:absolute; top:.2em; left:.2em; width:1.1em; height:1.1em; border-radius:50%; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,.3); transition:left .2s; }
      .sw.on .knob { background:var(--bg-ok); } .sw.on .knob i { left:1.3em; }
      .music ha-icon { color:var(--bg-acc); flex:none; }
      .music select { flex:1; min-width:0; font:inherit; font-size:.92em; font-weight:600; color:var(--bg-text); background:transparent; border:0; outline:none; padding:.15em 0; cursor:pointer; appearance:auto; }
      .music select option { color:#1c2030; background:#fff; }
      .play { flex:none; width:2.2em; height:2.2em; border-radius:50%; display:grid; place-items:center; background:var(--bg-acc); color:#fff; } .play ha-icon { color:#fff; --mdc-icon-size:1.2em; } .play[disabled] { opacity:.35; cursor:default; }
      .play.ping { animation:bg-pulse 1s ease-out; }
      .seasons { display:grid; grid-template-columns:1fr; gap:.4em; }
      @container (min-width: 520px) { .seasons { grid-template-columns:1fr 1fr; } }
      .season { padding:.4em .6em; gap:.5em; } .season ha-icon { color:var(--bg-muted); flex:none; } .season .sl { flex:none; width:5.2em; font-size:.8em; font-weight:600; color:var(--bg-muted); display:flex; flex-direction:column; line-height:1.15; } .season .sl small { font-size:.85em; font-weight:700; }
      .season select { flex:1; min-width:0; font:inherit; font-size:.88em; font-weight:600; color:var(--bg-text); background:transparent; border:0; outline:none; cursor:pointer; }
      .season select option { color:#1c2030; background:#fff; }
      .season.cur { background:color-mix(in srgb,var(--bg-acc) 18%,transparent); box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--bg-acc) 55%,transparent); } .season.cur ha-icon, .season.cur .sl { color:var(--bg-acc); }
      .play.sm { width:1.9em; height:1.9em; } .season .play.sm ha-icon { --mdc-icon-size:1.05em; color:#fff; }
      .badge .lbl { flex:1; display:flex; flex-direction:column; font-weight:600; font-size:.92em; } .badge .lbl small { font-weight:500; font-size:.82em; color:var(--bg-muted); }
      .badge ha-icon { color:var(--bg-acc); flex:none; }
      .btn { flex:none; font-size:.82em; font-weight:650; padding:.45em .9em; border-radius:2em; background:var(--bg-acc); color:#fff; }
      .badge.wait { background:color-mix(in srgb,var(--bg-acc) 16%,transparent); } .badge.wait ha-icon { animation:bg-blink 1.2s ease-in-out infinite; } .badge.wait .btn { background:var(--bg-fill); color:var(--bg-text); }
      @keyframes bg-blink { 50% { opacity:.3; } }
      .msg { display:flex; align-items:center; gap:.45em; font-size:.85em; font-weight:600; padding:.45em .7em; border-radius:.8em; } .msg ha-icon { --mdc-icon-size:1.15em; }
      .msg.ok { color:var(--bg-ok); background:color-mix(in srgb,var(--bg-ok) 14%,transparent); } .msg.ko { color:var(--bg-ko); background:color-mix(in srgb,var(--bg-ko) 14%,transparent); }
      .live.learn { background:color-mix(in srgb,var(--bg-acc) 85%,transparent); }
      .live.ring { background:color-mix(in srgb,#e8902c 88%,transparent); } .live.ring ha-icon { animation:bg-ring .5s ease-in-out infinite alternate; }
      @keyframes bg-ring { from { transform:rotate(-14deg); } to { transform:rotate(14deg); } }
      .tabs { display:flex; gap:.3em; padding:.25em; border-radius:1em; background:var(--bg-fill); }
      .tabs button { flex:1; display:flex; align-items:center; justify-content:center; gap:.4em; padding:.5em; border-radius:.8em; font-weight:600; font-size:.9em; color:var(--bg-muted); }
      .tabs button.on { background:var(--bg-glass); color:var(--bg-text); box-shadow:0 1px 4px rgba(0,0,0,.12); } .tabs button.on ha-icon { color:var(--bg-acc); }
      .bell { display:flex; flex-direction:column; gap:.55em; }
      .bell .card { padding:.75em .85em; border-radius:1em; background:var(--bg-glass); border:1px solid var(--bg-glass-b); -webkit-backdrop-filter:blur(18px) saturate(140%); backdrop-filter:blur(18px) saturate(140%); display:flex; flex-direction:column; gap:.55em; }
      .bell .stat { display:flex; align-items:center; gap:.7em; } .bell .stat .av { background:color-mix(in srgb,#e8902c 22%,transparent); color:#e8902c; }
      .bell .stat .who small { white-space:normal; }
      .bell .sw.on ha-icon { color:var(--bg-ok); } .bell .sw ha-icon { color:var(--bg-muted); }
      .bell .sub { display:flex; align-items:center; justify-content:space-between; font-size:.82em; font-weight:650; color:var(--bg-muted); padding:0 .2em; }
      .bell .sub button { font-size:1em; color:var(--bg-acc); font-weight:650; }
      .chips { display:flex; flex-wrap:wrap; gap:.4em; }
      .chip { font-size:.8em; font-weight:600; padding:.4em .75em; border-radius:2em; background:color-mix(in srgb,var(--bg-acc) 16%,transparent); color:var(--bg-text); border:1px solid color-mix(in srgb,var(--bg-acc) 40%,transparent); }
      .chip.off { background:transparent; color:var(--bg-muted); border-color:var(--bg-glass-b); text-decoration:line-through; opacity:.75; }
      .chip.last { box-shadow:0 0 0 2px var(--bg-acc); }
      .bell.dis .chips, .bell.dis .sub { opacity:.5; }
      .more { align-self:flex-end; display:flex; align-items:center; gap:.3em; font-size:.8em; color:var(--bg-muted); padding:.2em .3em; } .more ha-icon { --mdc-icon-size:1.1em; }
      .empty { color:var(--bg-muted); text-align:center; padding:.6em; font-size:.85em; }
      @container (max-width: 340px) { .when { font-size:.8em; } .row { gap:.6em; padding:.55em .7em; } }
    </style>
    <ha-card class="${dark ? "dark" : "light"}" style="${gvStyle(c, dark)}">
      ${head}
      ${tabs}
      ${body}
    </ha-card>`;

    const root = this.shadowRoot;
    root.querySelectorAll("[data-act]").forEach((el) => {
      const act = el.dataset.act, e = el.dataset.e;
      if (act === "musique") { el.addEventListener("change", () => this._call("input_select", "select_option", { entity_id: e, option: el.value })); return; }
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (act === "toggle") { this._open = this._open === e ? null : e; this._sig = ""; this._render(); }
        else if (act === "tab") { this._tab = el.dataset.t; this._sig = ""; this._render(); }
        else if (act === "bell") this._call("input_boolean", "toggle", { entity_id: e });
        else if (act === "chip" || act === "chips-all" || act === "chips-none") {
          const ce = this._config.doorbell_excluded, cs = ce && this._hass.states[ce]; if (!cs) return;
          const all = this._bellTracks(this._hass).map((t) => t.key);
          let ex = new Set(String(cs.state || "").split(",").map((x) => x.trim()).filter((x) => x && !EMPTY.includes(x)));
          if (act === "chips-all") ex = new Set();
          else if (act === "chips-none") ex = new Set(all);
          else if (ex.has(el.dataset.k)) ex.delete(el.dataset.k);
          else { if (all.filter((k) => !ex.has(k)).length <= 1) return; ex.add(el.dataset.k); } // garder au moins 1 musique
          this._call("input_text", "set_value", { entity_id: ce, value: [...ex].join(",").slice(0, 255) });
        }
        else if (act === "more") this._more(e);
        else if (act === "droit") this._call("input_boolean", "toggle", { entity_id: e });
        else if (act === "learn" && this._config.learn_entity) this._call("input_text", "set_value", { entity_id: this._config.learn_entity, value: el.dataset.s });
        else if (act === "cancel" && this._config.learn_entity) this._call("input_text", "set_value", { entity_id: this._config.learn_entity, value: "" });
        else if (act === "play" && el.dataset.m) {
          const sw = `${this._config.music_prefix || ""}${slug(el.dataset.m)}`;
          this._call("switch", "turn_on", { entity_id: sw });
          el.classList.remove("ping"); void el.offsetWidth; el.classList.add("ping");
        }
      });
    });
  }
}

const LABELS = { ...GV_LABELS, title: "Titre", people: "Personnes (entités « dernier pointage »)", recent_minutes: "Passage récent (minutes)", old_days: "Estompé après (jours)", sort_by_recent: "Trier du plus récent au plus ancien", time_source: "Source de l'heure", empty_text: "Texte si aucun passage", theme: "Thème",
  image: "Photo du portail (ex. /local/image/portail.jpg)", image_height: "Hauteur de la photo (px)", image_position: "Cadrage de la photo", controls: "Droit d'accès et musique réglables", live_entity: "Capteur du badge lu (bandeau en direct)", music_prefix: "Préfixe des interrupteurs de musique", learn_entity: "Entité « enregistrement en cours » (remplacer le badge)", learn_message: "Entité « résultat de l'enregistrement »", season_entity: "Capteur de saison (musique « Selon la saison »)",
  doorbell_entity: "Bouton de sonnette", doorbell_random: "Interrupteur « musique aléatoire » (affiche l'onglet Sonnette)", doorbell_last: "Entité « dernière musique jouée »", doorbell_excluded: "Entité « musiques exclues du tirage »" };
class BadgeCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...DEFAULTS, ...config }; this._keep = (config.people || []).filter((x) => x && typeof x === "object"); if (!this._form) this._build(); else this._form.data = this._data(); }
  set hass(h) { this._hass = h; if (this._form) this._form.hass = h; }
  _data() { return { ...this._config, people: (this._config.people || []).map((i) => (typeof i === "string" ? i : i.entity)) }; }
  _build() {
    const el = document.createElement("ha-form");
    el.hass = this._hass; el.data = this._data(); el.computeLabel = (s) => LABELS[s.name] || s.name;
    el.schema = [
      { name: "title", selector: { text: {} } },
      { name: "people", selector: { entity: { multiple: true, domain: ["input_text", "input_datetime", "sensor", "text"] } } },
      { type: "expandable", name: "", title: "Photo du portail", schema: [
        { name: "image", selector: { text: {} } },
        { type: "grid", name: "", schema: [{ name: "image_height", selector: { number: { min: 60, max: 500, step: 10, mode: "box" } } },
          { name: "image_position", selector: { select: { mode: "dropdown", options: [{ value: "center", label: "Centre" }, { value: "top", label: "Haut" }, { value: "bottom", label: "Bas" }] } } }] }] },
      { type: "expandable", name: "", title: "Droits, musique et direct", schema: [
        { name: "controls", selector: { boolean: {} } },
        { name: "live_entity", selector: { entity: { domain: ["sensor", "input_text"] } } },
        { name: "music_prefix", selector: { text: {} } },
        { name: "learn_entity", selector: { entity: { domain: ["input_text"] } } },
        { name: "learn_message", selector: { entity: { domain: ["input_text"] } } },
        { name: "season_entity", selector: { entity: { domain: ["sensor", "input_select", "select"] } } }] },
      { type: "expandable", name: "", title: "Onglet Sonnette", schema: [
        { name: "doorbell_entity", selector: { entity: { domain: ["binary_sensor", "event", "sensor"] } } },
        { name: "doorbell_random", selector: { entity: { domain: ["input_boolean"] } } },
        { name: "doorbell_last", selector: { entity: { domain: ["input_text"] } } },
        { name: "doorbell_excluded", selector: { entity: { domain: ["input_text"] } } }] },
      { type: "grid", name: "", schema: [{ name: "recent_minutes", selector: { number: { min: 1, max: 1440, mode: "box" } } }, { name: "old_days", selector: { number: { min: 1, max: 365, mode: "box" } } },
        { name: "time_source", selector: { select: { mode: "dropdown", options: [{ value: "auto", label: "Automatique (valeur de l'entité)" }, { value: "value", label: "Valeur uniquement" }, { value: "changed", label: "Date de dernier changement" }] } } },
        { name: "theme", selector: { select: { mode: "dropdown", options: [{ value: "auto", label: "Automatique" }, { value: "light", label: "Clair" }, { value: "dark", label: "Sombre" }] } } }] },
      { name: "empty_text", selector: { text: {} } },
      { name: "sort_by_recent", selector: { boolean: {} } },
      { type: "expandable", name: "", title: "Nuance de couleur", schema: GV_FIELDS },
    ];
    el.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const cfg = { ...ev.detail.value };
      cfg.people = (cfg.people || []).map((id) => this._keep.find((x) => x.entity === id) || id);
      this._config = cfg;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
    });
    this._form = el; this.appendChild(el);
  }
}

customElements.define("badge-card", BadgeCard);
customElements.define("badge-card-editor", BadgeCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: "badge-card", name: "Badge Card (FR)", description: "Badges du portail : photo, derniers passages, droit d'accès, musique (fixe ou selon la saison), remplacement du badge, onglet sonnette.", preview: true });
console.info(`%c BADGE-CARD %c v${CARD_VERSION} `, "color:#fff;background:#0f9d63;font-weight:700;border-radius:3px 0 0 3px;padding:2px 4px", "color:#0f9d63;background:#fff;font-weight:700;border-radius:0 3px 3px 0;padding:2px 4px");
}
