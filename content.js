// PinHeat for Google Maps. Reads only what the Maps page already shows. It sends nothing unless you click "Show
// categories": then the search words (or the business name) and the map spot go to pinheat.com, which looks up main
// and extra categories with one Google Maps search through its data provider. No cookies, no account, no history.
// - Results list: each result gets its organic rank (ads skipped) and one-click copies of its Place ID and CID.
// - Floating card: for an open business, its rank in the list, how it compares with the top 3, its Place ID, CID
//   and review link; for a list, the top 3's numbers and the whole list as CSV.
// - Categories, on request: every business's main and extra categories (Maps shows only the main one).
// Place ID and CID come from the feature id in each Maps link (!1s0x<a>:0x<b>): CID = b, and the Place ID is
// base64url of the protobuf { 1: { 1: fixed64 a, 2: fixed64 b } }. Both match Google's own values.
(() => {
  "use strict";
  if (window.__pinheat) return;
  window.__pinheat = true;

  const SITE = "https://pinheat.com";
  const UTM = { utm_source: "chrome-extension", utm_medium: "extension" };
  const LOGO = "data:image/png;base64,__LOGO__";
  const FID = /!1s(0x[0-9a-f]+):(0x[0-9a-f]+)/i;
  const LATLNG = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/;
  const MIN = "pinheat:min";
  // "Sponsored" as Maps writes it in the languages it is most used in.
  const AD = /^(Sponsored|Gesponsert|Sponsorisé|Patrocinado|Patrocinada|Sponsorizzato|Gesponsord|Bersponsor|Sponsorlu|Sponsrad|Sponsoreret|Sponsoroitu|Sponsorowane|Реклама|スポンサー|贊助|赞助|광고|Ad|Ads|Anuncio|Annonce|Anzeige)$/i;
  const COUNTRY = {
    "United States": "US", USA: "US", "United Kingdom": "GB", UK: "GB", Canada: "CA", Australia: "AU", "New Zealand": "NZ",
    Ireland: "IE", India: "IN", Indonesia: "ID", Singapore: "SG", Malaysia: "MY", Philippines: "PH", "South Africa": "ZA",
    Germany: "DE", Deutschland: "DE", Austria: "AT", "Österreich": "AT", Switzerland: "CH", Schweiz: "CH", France: "FR",
    Belgium: "BE", "Belgique": "BE", Netherlands: "NL", Nederland: "NL", Spain: "ES", "España": "ES", Portugal: "PT",
    Italy: "IT", Italia: "IT", Poland: "PL", Polska: "PL", Sweden: "SE", Sverige: "SE", Denmark: "DK", Danmark: "DK",
    Norway: "NO", Norge: "NO", Finland: "FI", Suomi: "FI", Brazil: "BR", Brasil: "BR", Mexico: "MX", "México": "MX",
    Argentina: "AR", "United Arab Emirates": "AE", Turkey: "TR", "Türkiye": "TR", Japan: "JP",
  };
  const num = (s) => Number(String(s || "").replace(/[^\d]/g, "")) || 0;
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  /** { placeId, cid } from the two hex halves of a Maps feature id. */
  function ids(a, b) {
    const le = (x) => {
      const o = [];
      for (let i = 0; i < 8; i++) { o.push(Number(x & 0xffn)); x >>= 8n; }
      return o;
    };
    const A = BigInt(a), B = BigInt(b);
    const bytes = [0x0a, 0x12, 0x09, ...le(A), 0x11, ...le(B)];
    const placeId = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return { placeId, cid: B.toString() };
  }
  const fidOf = (s) => { const m = FID.exec(s || ""); return m ? ids(m[1], m[2]) : null; };
  const pinOf = (s) => { const m = LATLNG.exec(s || ""); return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null; };
  const reviewUrl = (placeId) => `https://search.google.com/local/writereview?placeid=${placeId}`;
  const cidUrl = (cid) => `https://maps.google.com/?cid=${cid}`;
  const qrUrl = (placeId) => `${SITE}/api/qr?id=${encodeURIComponent(placeId)}&fmt=png`;
  /** "3010 E Main St, Mesa, AZ 85213, United States" -> { addr (no country), city, cc }. */
  function splitAddress(full) {
    const parts = (full || "").split(",").map((s) => s.trim()).filter(Boolean);
    const cc = COUNTRY[parts[parts.length - 1]] || "";
    const rest = cc ? parts.slice(0, -1) : parts;
    const last = rest[rest.length - 1] || "";
    const city = rest.length >= 2 ? (/\d/.test(last) && rest.length >= 3 ? rest[rest.length - 2] : last.replace(/\s*\d[\d\s-]*$/, "")) : "";
    return { addr: rest.join(", "), city: city.trim(), cc };
  }
  /** The free check on pinheat.com with this business already picked: one click to run it. */
  function checkUrl(b, campaign) {
    const p = new URLSearchParams({ ...UTM, utm_campaign: campaign });
    if (b.cid && b.lat != null) {
      p.set("cid", b.cid);
      p.set("title", b.name.slice(0, 200));
      p.set("lat", String(b.lat));
      p.set("lng", String(b.lng));
      if (b.addr) p.set("address", b.addr.slice(0, 300));
      if (b.category) p.set("category", b.category.slice(0, 100));
      if (b.rating) p.set("rating", String(b.rating));
      if (b.reviews) p.set("votes", String(b.reviews));
      if (b.city) p.set("city", b.city.slice(0, 80));
    } else p.set("q", (b.addr ? `${b.name}, ${b.addr}` : b.name).slice(0, 120));
    if (b.cc) p.set("country", b.cc);
    return `${SITE}/free-google-maps-rank-checker?${p}#check`;
  }

  async function copy(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      t.style.cssText = "position:fixed;opacity:0";
      document.body.append(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    if (!btn) return;
    const was = btn.textContent;
    btn.textContent = "Copied ✓";
    btn.dataset.done = "1";
    setTimeout(() => { btn.textContent = was; delete btn.dataset.done; }, 1400);
  }

  const CSS = `
    :host { all: initial; display: block; --bg: #fff; --text: #202124; --muted: #5f6368; --line: #e8eaed; --soft: #f1f3f4; --hover: #f8f9fa;
      --accent: #c2185b; --accent-hover: #ad1457; --link: #b0124f;
      --top-bg: #e6f4ea; --top: #137333; --mid-bg: #fef7e0; --mid: #8a5300; }
    :host([data-theme="dark"]) { --bg: #202124; --text: #e8eaed; --muted: #9aa0a6; --line: #3c4043; --soft: #303134; --hover: #35363a;
      --accent: #d6246e; --accent-hover: #e0407f; --link: #f48fb1;
      --top-bg: #0d3a1c; --top: #81c995; --mid-bg: #3e2f00; --mid: #fdd663; }
    * { box-sizing: border-box; font-family: "Google Sans Text", "Google Sans", Roboto, Arial, sans-serif; }
    button, a { font: inherit; }
    :focus-visible { outline: 2px solid #1a73e8; outline-offset: 2px; }

    /* Each result: its rank as a numbered marker in the left gutter, level with the name (it carries the weight);
       one quiet line of copies under the card. Both sit above Google's full-card link (z-index), so they get the clicks. */
    .mark { position: absolute; z-index: 2; left: calc((var(--inset, 24px) - 21px) / 2); width: 21px; height: 21px; border-radius: 50%;
      display: grid; place-items: center; font-size: 10.5px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -.02em;
      background: var(--soft); color: var(--text); cursor: default; }
    .mark.top { background: var(--top-bg); color: var(--top); }
    .mark.mid { background: var(--mid-bg); color: var(--mid); }
    .mark.wide { font-size: 9px; }
    .row { position: relative; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 2px; margin: -4px 0 12px; padding: 0 var(--inset, 24px);
      font-size: 12px; line-height: 16px; color: var(--muted); }
    .row > img { width: 14px; height: 14px; margin-right: 4px; }
    .row .adnote { margin-right: 6px; }
    .cats { position: relative; z-index: 2; margin: -8px 0 12px; padding: 0 var(--inset, 24px); font-size: 12px; line-height: 17px; color: var(--muted); }
    .cats b { color: var(--text); font-weight: 600; }
    .q { border: 0; background: none; color: var(--muted); padding: 3px 6px; border-radius: 6px; cursor: pointer; text-decoration: none; white-space: nowrap; }
    .q:hover { background: var(--soft); color: var(--text); }
    .q[data-done] { color: var(--top); }
    .q.go { color: var(--link); font-weight: 600; }
    .dot { color: var(--line); }

    .card { position: fixed; right: 64px; bottom: 28px; z-index: 2147483000; width: 312px; max-width: calc(100vw - 88px); max-height: calc(100vh - 120px); overflow: auto;
      background: var(--bg); color: var(--text); border-radius: 16px; font-size: 13px; line-height: 1.45;
      box-shadow: 0 1px 3px rgba(60,64,67,.2), 0 8px 28px rgba(60,64,67,.22); }
    .head { display: flex; align-items: center; gap: 8px; padding: 10px 8px 10px 14px; }
    .head img { width: 20px; height: 20px; }
    .brand { font-weight: 700; font-size: 13px; letter-spacing: .01em; }
    .head .ctx { color: var(--muted); font-size: 12px; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .icon { border: 0; background: none; cursor: pointer; color: var(--muted); width: 28px; height: 28px; border-radius: 50%; font-size: 18px; line-height: 1; display: grid; place-items: center; }
    .icon:hover { background: var(--soft); color: var(--text); }
    .body { padding: 2px 14px 14px; display: grid; gap: 12px; }
    .title { font-size: 15px; font-weight: 600; line-height: 1.3; }
    .sub { color: var(--muted); font-size: 12px; margin-top: 2px; }
    .stat { display: flex; align-items: baseline; gap: 8px; }
    .big { font-size: 28px; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
    .big.top { color: var(--top); }
    .insight { background: var(--soft); border-radius: 10px; padding: 9px 11px; font-size: 12.5px; }
    .insight b { font-weight: 600; }
    .profile { display: grid; gap: 6px; }
    .flag { background: var(--mid-bg); color: var(--mid); border-radius: 10px; padding: 8px 11px; font-size: 12.5px; }
    .flag b { font-weight: 700; }
    .chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; list-style: none; }
    .chip { font-size: 11.5px; line-height: 16px; padding: 2px 8px; border-radius: 999px; }
    .chip.ok { background: var(--soft); color: var(--muted); }
    .chip.ok::before { content: "✓ "; color: var(--top); font-weight: 700; }
    .chip.miss { background: var(--mid-bg); color: var(--mid); font-weight: 500; }
    .chip.main { background: var(--top-bg); color: var(--top); font-weight: 600; }
    .chip.cat { background: var(--soft); color: var(--text); }
    .catbox { display: grid; gap: 6px; }
    .catbox .lbl { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--muted); }
    .tally { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 12.5px; }
    .tally li { display: flex; justify-content: space-between; gap: 8px; }
    .tally li span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tally .r { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .ids { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 2px 8px; margin: 0; font-size: 12px; border-top: 1px solid var(--line); padding-top: 10px; }
    .ids dt { color: var(--muted); }
    .ids dd { margin: 0; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ids dd.plain { font-family: inherit; font-size: 12px; color: var(--muted); }
    .btn { display: block; text-align: center; text-decoration: none; background: var(--accent); color: #fff; border: 0; border-radius: 999px; padding: 10px 14px; font-weight: 600; font-size: 13px; cursor: pointer; }
    .btn:hover { background: var(--accent-hover); }
    .btn.ghost { background: transparent; color: var(--text); box-shadow: inset 0 0 0 1px var(--line); font-weight: 500; }
    .btn.ghost:hover { background: var(--hover); }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .pair .btn { margin: 0; padding-left: 8px; padding-right: 8px; }
    .btn[data-done] { color: var(--top); }
    .note { color: var(--muted); font-size: 11.5px; text-align: center; margin-top: -4px; }
    .lead { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .lead li { display: grid; grid-template-columns: 22px 1fr auto; gap: 6px; align-items: baseline; font-size: 12.5px; }
    .lead li span:nth-child(2) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .lead .n { color: var(--top); font-weight: 700; font-variant-numeric: tabular-nums; }
    .lead .r { color: var(--muted); font-variant-numeric: tabular-nums; }
    .pill { position: fixed; right: 64px; bottom: 28px; z-index: 2147483000; display: flex; align-items: center; gap: 7px; height: 40px; padding: 0 14px 0 10px;
      border: 0; border-radius: 999px; background: var(--bg); color: var(--text); font-size: 13px; font-weight: 600; cursor: pointer;
      box-shadow: 0 1px 3px rgba(60,64,67,.2), 0 8px 28px rgba(60,64,67,.22); }
    .pill img { width: 20px; height: 20px; }
    .pill .tag { font-weight: 700; color: var(--top); font-variant-numeric: tabular-nums; }
  `;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    e.append(...kids.flat().filter((k) => k != null && k !== false && k !== ""));
    return e;
  };
  /** Clicks inside our UI must not reach Maps (a click on a result opens it). */
  const quiet = (root) => {
    for (const t of ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "keydown", "dblclick"]) root.addEventListener(t, (e) => e.stopPropagation());
  };
  const copyBtn = (cls, label, value, title) => el("button", { class: cls, type: "button", title, onclick: (e) => { e.preventDefault(); copy(value, e.currentTarget); } }, label);

  /** Maps has its own dark theme: follow what it paints, not the OS setting. */
  let theme = "light";
  function readTheme() {
    const probe = document.querySelector('[role="main"]') || document.body;
    const m = getComputedStyle(probe).backgroundColor.match(/\d+(\.\d+)?/g);
    if (!m || (m[3] != null && Number(m[3]) === 0)) return;
    const [r, g, b] = m.map(Number);
    theme = 0.2126 * r + 0.7152 * g + 0.0722 * b < 128 ? "dark" : "light";
  }
  const shade = (h) => (h.dataset.theme !== theme ? (h.dataset.theme = theme) : 0);

  // ---------- Results list ----------
  /** The current list, in order: the card's CSV and a business's rank come from here. */
  let list = [];

  function parseCard(article, a) {
    const leaves = [...article.querySelectorAll("span, div")].filter((n) => n.childElementCount === 0);
    const ad = leaves.some((n) => AD.test(n.textContent.trim()));
    const stars = article.querySelector('[role="img"][aria-label]');
    const sl = stars ? stars.getAttribute("aria-label") : "";
    const rating = Number(((sl.match(/(\d+(?:[.,]\d)?)/) || [])[1] || "").replace(",", ".")) || 0;
    // "4.9 stars 3,421 Reviews", or "4.9 stars" with "(3,421)" printed after it. Maps leaves the count out on some
    // results: then it is unknown (0), never the rating read as a number. "(480) 392-8827" is a phone: not after a rating.
    const reviews = /review/i.test(sl)
      ? num((sl.match(/([\d.,\s]+)\s*review/i) || [])[1])
      : num((article.innerText.match(/\d[.,]\d\s*\(\s*(\d[\d.,\s]*)\)/) || [])[1]);
    // The line after the stars reads "Plumber · 3010 E Main St": category first, street last.
    const lines = article.innerText.split("\n").map((s) => s.trim()).filter(Boolean);
    const info = lines.find((l) => l.includes("·") && !/^\d/.test(l)) || "";
    const bits = info.split("·").map((s) => s.trim()).filter(Boolean);
    // "Open 24 hours · +1 623-300-3149": a phone is the "·" piece made of digits and phone marks, 7 to 15 digits
    // ("5.0(105)" is a rating: too few digits).
    const phone = lines.flatMap((l) => l.split("·")).map((s) => s.trim())
      .find((s) => /^\+?[\d\s().-]+$/.test(s) && (s.match(/\d/g) || []).length >= 7 && (s.match(/\d/g) || []).length <= 15) || "";
    // Cards with a photo show no action buttons: there a missing Website button proves nothing (website stays null).
    const site = article.querySelector('a[data-value="Website"]');
    const hasActions = !!article.querySelector('[data-value="Directions"], [aria-label^="Get directions"]');
    return {
      name: a.getAttribute("aria-label") || "",
      ad, rating, reviews,
      category: bits[0] || "",
      addr: bits.length > 1 ? bits[bits.length - 1] : "",
      phone, website: site ? cleanUrl(site.href) : hasActions ? "" : null,
      ...fidOf(a.href), ...pinOf(a.href),
    };
  }

  /** A website without Google's tracking tags (utm_*), for the CSV. */
  function cleanUrl(href) {
    try {
      const u = new URL(href);
      for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
      return u.href;
    } catch { return href; }
  }

  function rankList() {
    const feed = document.querySelector('[role="feed"]');
    if (!feed) return void (list = []);
    const out = [];
    let organic = 0;
    for (const article of feed.querySelectorAll('[role="article"]')) {
      const a = article.querySelector('a[href*="/maps/place/"]');
      if (!a) continue;
      const r = parseCard(article, a);
      if (!r.cid) continue;
      r.rank = r.ad ? null : ++organic;
      out.push(r);
      row(article, r);
    }
    list = out;
  }

  function row(article, r) {
    const name = article.querySelector(".fontHeadlineSmall");
    const ar = article.getBoundingClientRect();
    const nr = name ? name.getBoundingClientRect() : null;
    const inset = nr ? Math.max(16, Math.round(nr.left - ar.left)) : 24;
    // Level with the first line of the name (its line box is ~20px).
    const top = nr ? Math.round(nr.top - ar.top) : 16;
    const cs = catsOf(r.cid);
    const key = `${r.cid}|${r.rank}|${r.website === "" ? 0 : 1}|${theme}|${inset}|${top}|${cs.join()}`;
    let h = article.querySelector(":scope > .pinheat-row");
    if (h && h.dataset.key === key) return;
    if (!h) {
      h = el("div", { class: "pinheat-row" });
      h.attachShadow({ mode: "open" }).adoptedStyleSheets = [sheet];
      quiet(h);
      article.append(h);
    }
    h.dataset.key = key;
    h.style.setProperty("--inset", `${inset}px`);
    shade(h);
    const sep = () => el("span", { class: "dot", "aria-hidden": "true" }, "·");
    const cls = r.rank <= 3 ? "mark top" : r.rank <= 10 ? "mark mid" : "mark";
    // replaceChildren() writes null as the text "null": only real nodes go in.
    h.shadowRoot.replaceChildren(...[
      r.ad ? null : el("span", { class: `${cls}${r.rank >= 100 ? " wide" : ""}`, style: `top:${top}px`, title: `PinHeat: #${r.rank} of the organic results in this list (ads skipped)`, "aria-label": `Rank ${r.rank}` }, String(r.rank)),
      el("div", { class: "row" },
        el("img", { src: LOGO, alt: "PinHeat", title: "PinHeat" }),
        r.ad ? el("span", { class: "adnote", title: "Paid placement: not counted in the ranking" }, "Ad, not ranked") : null,
        r.website === "" ? el("span", { class: "adnote", title: "This listing shows no website on Google Maps" }, "No website") : null,
        copyBtn("q", "Place ID", r.placeId, `Copy Place ID: ${r.placeId}`), sep(),
        copyBtn("q", "CID", r.cid, `Copy CID: ${r.cid}`), sep(),
        el("a", { class: "q go", href: checkUrl(r, "list-row"), target: "_blank", rel: "noopener", title: "See where it ranks across the area: free 3×3 grid on pinheat.com" }, "Grid check ↗"),
        cs.length ? [sep(), copyBtn("q", "Copy categories", cs.join(", "), "Copy its main and extra categories")] : null,
      ),
      cs.length ? el("div", { class: "cats", title: "Main category first, then the extra ones (PinHeat)" }, el("b", {}, cs[0]), cs.length > 1 ? ` · ${cs.slice(1).join(" · ")}` : "") : null,
    ].filter(Boolean));
  }

  // ---------- Categories, on request ----------
  // Maps shows a business's main category only. One click asks pinheat.com, which runs one Google Maps search from the
  // spot on screen through its data provider and answers with each business's main and extra categories.
  const cats = new Map(); // cid -> { category, extra }
  let cat = { key: "", status: "", msg: "", rows: [] }; // status: "" | "loading" | "done" | "error"
  /** The map's centre and zoom from the URL ("/@30.2672,-97.7431,13z"). */
  function mapSpot() {
    const m = location.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z/);
    return m ? { lat: Number(m[1]), lng: Number(m[2]), z: Math.round(Number(m[3])) } : null;
  }
  const catKey = (q, s) => (q && s ? `${q.toLowerCase()}|${s.lat.toFixed(3)}|${s.lng.toFixed(3)}|${s.z}` : "");
  async function loadCats(q, spot) {
    const key = catKey(q, spot);
    if (!key || (cat.key === key && cat.status !== "error")) return;
    cat = { key, status: "loading", msg: "", rows: [] };
    lastKey = "";
    render();
    try {
      const p = new URLSearchParams({ q, lat: String(spot.lat), lng: String(spot.lng), z: String(spot.z) });
      const r = await fetch(`${SITE}/api/ext/categories?${p}`, { credentials: "omit" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "The lookup failed. Try again in a minute.");
      for (const b of j.businesses || []) cats.set(String(b.cid), { category: b.category || "", extra: Array.isArray(b.extra) ? b.extra : [] });
      if (cat.key === key) cat = { key, status: "done", msg: "", rows: Array.isArray(j.rows) ? j.rows : [], n: (j.businesses || []).length };
    } catch (e) {
      if (cat.key === key) cat = { key, status: "error", msg: e instanceof TypeError ? "Couldn't reach pinheat.com. Try again." : e.message, rows: [] };
    }
    lastKey = "";
    tick();
  }
  const catsOf = (cid) => { const c = cats.get(cid); return c ? [c.category, ...c.extra].filter(Boolean) : []; };
  const catNote = "Main and extra categories, from one Google Maps search by pinheat.com. Sends the search words and the map spot, nothing else.";

  // ---------- Floating card ----------
  const host = el("div", { id: "pinheat-card" });
  const shadow = host.attachShadow({ mode: "open" });
  shadow.adoptedStyleSheets = [sheet];
  quiet(host);
  let min = sessionStorage.getItem(MIN) === "1";
  let lastKey = "";
  const setMin = (v) => { min = v; v ? sessionStorage.setItem(MIN, "1") : sessionStorage.removeItem(MIN); lastKey = ""; render(); };

  function placeNow() {
    if (!location.pathname.includes("/maps/place/")) return null;
    const f = fidOf(location.href);
    const main = document.querySelector('[role="main"][aria-label]');
    const name = (main && main.querySelector("h1")?.textContent.trim()) || "";
    if (!f || !name) return null;
    const full = (document.querySelector('button[data-item-id="address"]')?.getAttribute("aria-label") || "").replace(/^[^:]*:\s*/, "").trim();
    const { addr, city, cc } = splitAddress(full);
    const category = document.querySelector('button[jsaction*="category"]')?.textContent.trim() || "";
    const stars = main.querySelector('[role="img"][aria-label*="star" i]')?.getAttribute("aria-label") || "";
    const rating = Number(((stars.match(/(\d+(?:[.,]\d)?)/) || [])[1] || "").replace(",", ".")) || 0;
    const rv = [...main.querySelectorAll('[aria-label]')].map((n) => n.getAttribute("aria-label")).find((l) => /^\s*[\d.,\s]+\s+\S*review/i.test(l))
      || (main.innerText.match(/\d[.,]\d\s*\(\s*(\d[\d.,\s]*)\)/) || [])[1] || "";
    const inList = list.find((r) => r.cid === f.cid);
    // Profile basics, read only once the info rows are on the page (the address row is the first): until then a
    // missing row means "not loaded yet", not "not listed". Unclaimed = Google's own "Claim this business" link.
    const loaded = !!main.querySelector('[data-item-id="address"]');
    const profile = loaded ? {
      website: !!main.querySelector('[data-item-id="authority"]'),
      phone: !!main.querySelector('[data-item-id^="phone:tel:"]'),
      hours: !!main.querySelector('[aria-label="Hours"], [aria-label*="open hours" i]'),
      unclaimed: !!main.querySelector('a[data-item-id="merchant"]'),
    } : null;
    return {
      profile,
      ...f, ...(pinOf(location.href) || (inList && { lat: inList.lat, lng: inList.lng }) || {}),
      name, addr, city, cc, category, rating: rating || inList?.rating || 0, reviews: num(rv) || inList?.reviews || 0,
      rank: inList ? inList.rank : undefined, ad: inList ? inList.ad : false,
    };
  }

  function searchTerm() {
    const m = location.pathname.match(/\/maps\/search\/([^/@]+)/);
    return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
  }
  const organic = () => list.filter((r) => !r.ad);
  const top3 = () => organic().slice(0, 3);
  const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  /** Average review count of the top 3, from the ones Maps shows (it hides some); 0 when fewer than 2 are known. */
  const barOf = (t) => { const k = t.map((r) => r.reviews).filter(Boolean); return k.length >= 2 ? avg(k) : 0; };
  const starsOf = (t) => avg(t.map((r) => r.rating).filter(Boolean));

  /** The list as rows for a spreadsheet. A cell starting with = + - @ gets a leading ' so Excel and Sheets keep it as
   *  text: a business name on Maps could be a formula, and "+1 623…" phones would read as one. */
  function table() {
    const safe = (v) => { const t = String(v ?? ""); return /^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t) ? `'${t}` : t; };
    const head = ["rank", "name", "sponsored", "rating", "reviews", "category", "address", "phone", "website", "place_id", "cid", "lat", "lng", "maps_url", "review_url"];
    const rows = list.map((r) => [r.rank ?? "", r.name, r.ad ? "yes" : "", r.rating || "", r.reviews || "", r.category, r.addr, r.phone, r.website === "" ? "none" : r.website, r.placeId, r.cid, r.lat ?? "", r.lng ?? "", cidUrl(r.cid), reviewUrl(r.placeId)]);
    return [head, ...rows.map((r) => r.map(safe))];
  }
  const csv = () => table().map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  // Tabs paste straight into spreadsheet columns; a tab or line break inside a value would split it.
  const tsv = () => table().map((r) => r.map((v) => String(v).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
  function download(btn) {
    const name = `google-maps-${(searchTerm() || "results").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "results"}.csv`;
    const a = el("a", { href: URL.createObjectURL(new Blob(["\ufeff" + csv()], { type: "text/csv;charset=utf-8" })), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    const was = btn.textContent;
    btn.textContent = "Downloaded ✓";
    setTimeout(() => { btn.textContent = was; }, 1400);
  }

  /** What the listing shows: website, phone, hours, and whether anyone has claimed it. */
  function profileCheck(pr) {
    if (!pr) return null;
    const chip = (ok, label) => el("li", { class: ok ? "chip ok" : "chip miss" }, ok ? label : `No ${label.toLowerCase()}`);
    return el("div", { class: "profile" },
      pr.unclaimed ? el("div", { class: "flag" }, el("b", {}, "Unclaimed."), " No one manages this listing on Google, so anyone can claim it.") : null,
      el("ul", { class: "chips", "aria-label": "On the listing" }, chip(pr.website, "Website"), chip(pr.phone, "Phone"), chip(pr.hours, "Hours")));
  }

  /** All of a business's categories, looked up on a click (Maps shows the main one only). */
  function placeCats(p) {
    if (p.lat == null) return null;
    // Searching its name from where it stands; at 17z Google's box is too tight and can come back empty, 14z finds it.
    const spot = { lat: p.lat, lng: p.lng, z: 14 };
    const mine = cat.key === catKey(p.name, spot);
    const cs = catsOf(p.cid);
    if (cs.length) return el("div", { class: "catbox" },
      el("div", { class: "lbl" }, el("span", {}, `${cs.length} categor${cs.length === 1 ? "y" : "ies"}, main first`), copyBtn("q", "Copy", cs.join(", "), "Copy all its categories")),
      el("ul", { class: "chips", "aria-label": "Categories" }, cs.map((c, i) => el("li", { class: i ? "chip cat" : "chip main" }, c))));
    if (mine && cat.status === "loading") return el("div", { class: "sub" }, "Looking up its categories…");
    if (mine && cat.status === "error") return el("div", { class: "flag" }, cat.msg);
    if (mine && cat.status === "done") return el("div", { class: "sub" }, "PinHeat's search from this spot didn't return this business, so its categories are unknown.");
    return el("div", { class: "catbox" },
      el("button", { class: "btn ghost", type: "button", title: catNote, onclick: () => loadCats(p.name, spot) }, "Show all its categories"));
  }

  /** Categories across the list: the button, then the most used ones (each result shows its own under it). */
  function listCats(term) {
    const spot = mapSpot();
    if (!term || !spot) return null;
    const mine = cat.key === catKey(term, spot);
    if (mine && cat.status === "loading") return el("div", { class: "sub" }, "Looking up categories…");
    if (mine && cat.status === "error") return el("div", { class: "flag" }, cat.msg);
    if (mine && cat.status === "done" && cat.rows.length) {
      const tagged = list.filter((r) => cats.has(r.cid)).length;
      return el("div", { class: "catbox" },
        el("div", { class: "lbl" }, el("span", {}, `Most used categories, top ${cat.n}`), el("span", {}, "main / extra")),
        el("ol", { class: "tally", "aria-label": "Most used categories" }, cat.rows.slice(0, 6).map((x) =>
          el("li", {}, el("span", { title: x.name }, x.name), el("span", { class: "r" }, `${x.main} / ${x.extra}`)))),
        el("div", { class: "sub" }, `Each result's own categories are under it (${tagged} of ${list.length} matched).`));
    }
    return el("button", { class: "btn ghost", type: "button", title: catNote, onclick: () => loadCats(term, spot) }, "Show everyone's categories");
  }

  /** One plain sentence on how this business stacks up against the 3 that win this list. */
  function verdict(p) {
    const t = top3();
    if (t.length < 3) return null;
    const rv = barOf(t);
    if (p.rank && p.rank <= 3) return el("div", { class: "insight" }, "In the top 3 for this search, from this spot. ", el("b", {}, "From a few streets away it can drop:"), " a grid check shows where.");
    if (!rv || !p.reviews) return null;
    const x = rv / p.reviews;
    return el("div", { class: "insight" },
      "The top 3 here average ", el("b", {}, `${fmt(rv)} reviews`), ` and ${starsOf(t).toFixed(1)}★; this business has `,
      el("b", {}, fmt(p.reviews)), x >= 1.5 ? ` (${x.toFixed(1)}× fewer).` : ".");
  }

  function render() {
    readTheme();
    const p = placeNow();
    const term = searchTerm();
    const mode = p ? "place" : list.length ? "list" : "";
    const key = [min, mode, theme, cat.key, cat.status, cats.size, p ? `${p.cid}|${p.rank}|${p.category}|${p.addr}|${p.reviews}|${JSON.stringify(p.profile)}` : `${list.length}|${term}|${top3().map((r) => r.cid).join()}|${catKey(term, mapSpot())}`].join("|");
    if (key === lastKey) return;
    lastKey = key;
    if (!mode) return host.remove();
    if (!host.isConnected) document.body.append(host);
    shade(host);
    if (min) {
      const tag = p && p.rank ? `#${p.rank}` : "";
      return shadow.replaceChildren(el("button", { class: "pill", type: "button", title: "Show the PinHeat card", "aria-label": "Show the PinHeat card", onclick: () => setMin(false) },
        el("img", { src: LOGO, alt: "" }), "PinHeat", tag && el("span", { class: "tag" }, tag)));
    }
    const head = (ctx) => el("div", { class: "head" },
      el("img", { src: LOGO, alt: "" }), el("span", { class: "brand" }, "PinHeat"), el("span", { class: "ctx" }, ctx),
      el("button", { class: "icon", type: "button", title: "Minimise", "aria-label": "Minimise the PinHeat card", onclick: () => setMin(true) }, "–"));

    if (p) {
      const ranked = p.rank != null;
      return shadow.replaceChildren(el("section", { class: "card", "aria-label": "PinHeat: this business" }, head(term ? `“${term}”` : "This business"),
        el("div", { class: "body" },
          el("div", {},
            el("div", { class: "title" }, p.name),
            el("div", { class: "sub" }, [p.category, p.rating ? `${p.rating.toFixed(1)}★` : "", p.reviews ? `${fmt(p.reviews)} reviews` : ""].filter(Boolean).join(" · "))),
          ranked
            ? el("div", { class: "stat" }, el("span", { class: `big${p.rank <= 3 ? " top" : ""}` }, `#${p.rank}`), el("span", { class: "sub" }, `of ${organic().length} in this list, ads skipped`))
            : p.ad ? el("div", { class: "sub" }, "A paid placement in this list.") : null,
          verdict(p),
          placeCats(p),
          profileCheck(p.profile),
          el("a", { class: "btn", href: checkUrl(p, "card"), target: "_blank", rel: "noopener" }, "See its rank across the area"),
          el("div", { class: "note" }, "Free 3×3 grid on pinheat.com. No signup."),
          el("dl", { class: "ids" },
            el("dt", {}, "Place ID"), el("dd", { title: p.placeId }, p.placeId), copyBtn("q", "Copy", p.placeId, "Copy the Place ID"),
            el("dt", {}, "CID"), el("dd", { title: p.cid }, p.cid), copyBtn("q", "Copy", p.cid, "Copy the CID"),
            el("dt", {}, "Review link"), el("dd", { class: "plain", title: reviewUrl(p.placeId) }, "Google review form"),
            el("span", {}, copyBtn("q", "Copy", reviewUrl(p.placeId), "Copy the link that opens Google's review form"),
              el("a", { class: "q", href: qrUrl(p.placeId), target: "_blank", rel: "noopener", title: "QR code of the review link (PNG, print-ready)" }, "QR")),
          ),
        ),
      ));
    }

    const t = top3();
    const ads = list.length - organic().length;
    shadow.replaceChildren(el("section", { class: "card", "aria-label": "PinHeat: this list" }, head(term ? `“${term}”` : "This list"),
      el("div", { class: "body" },
        el("div", {},
          el("div", { class: "title" }, `${organic().length} ranked results`),
          el("div", { class: "sub" }, `${ads ? `${ads} ad${ads > 1 ? "s" : ""} not counted. ` : ""}Scroll the list to load more.`)),
        t.length ? el("ol", { class: "lead", "aria-label": "Top 3" },
          t.map((r) => el("li", {}, el("span", { class: "n" }, `#${r.rank}`), el("span", { title: r.name }, r.name), el("span", { class: "r" }, r.reviews ? `${fmt(r.reviews)} rev.` : "")))) : null,
        t.length === 3 && barOf(t) ? el("div", { class: "insight" }, "To break into this top 3, the bar is about ", el("b", {}, `${fmt(barOf(t))} reviews`), ` at ${starsOf(t).toFixed(1)}★.`) : null,
        listCats(term),
        el("div", { class: "pair" },
          el("button", { class: "btn ghost", type: "button", title: "A .csv file with rank, name, rating, reviews, category, address, phone, website, IDs and links", onclick: (e) => download(e.currentTarget) }, "Download CSV"),
          el("button", { class: "btn ghost", type: "button", title: "Copies the same table, ready to paste into Google Sheets or Excel", onclick: (e) => copy(tsv(), e.currentTarget) }, "Copy for Sheets")),
        el("a", { class: "btn", href: `${SITE}/?${new URLSearchParams({ ...UTM, utm_campaign: "list" })}`, target: "_blank", rel: "noopener" }, "Track this search across an area"),
        el("div", { class: "note" }, "This list is one search from one spot. PinHeat runs it from a grid of points."),
      ),
    ));
  }

  // ---------- Loop ----------
  let timer = 0;
  const tick = () => { timer = 0; try { readTheme(); rankList(); render(); } catch (e) { console.warn("[pinheat]", e); } };
  const later = () => { if (!timer) timer = setTimeout(tick, 250); };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  // Maps writes the map position into the URL without touching the page (the map is a canvas): check it each second.
  let href = location.href;
  setInterval(() => { if (location.href !== href) { href = location.href; later(); } }, 1000);
  tick();
})();
