const BASE = "https://www.freepornvideos.xxx";
const UA = "Mozilla/5.0 (X11; Linux x86_64; rv:154.0) Gecko/20100101 Firefox/154.0";

function clean(s) {
  if (!s) return "";
  return s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#0?38;|&amp;/g, "&")
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n)))
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchText(url) {
  const r = await kino.fetch(url.indexOf("http") === 0 ? url : BASE + url, {
    maxBytes: 2000000,
    headers: {
      "User-Agent": UA,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "es-MX,es;q=0.9,en;q=0.7",
      "Referer": BASE + "/",
    },
  });
  if (!r.ok) throw kino.error("unavailable", "http " + r.status);
  return r.text();
}

function modelsFromChunk(chunk) {
  const out = [];
  const seen = new Set();
  const add = (slug, name) => {
    const cleanName = clean(name);
    if (!slug || !cleanName || seen.has(slug)) return;
    seen.add(slug);
    out.push({ slug, name: cleanName });
  };
  let m;
  const reSpan = /\/models\/([^"/]+)\/"[^>]*>(?:(?!<\/a>)[\s\S])*?<span>([^<]+)<\/span>/g;
  while ((m = reSpan.exec(chunk)) !== null) add(m[1], m[2]);
  const reText = /class="btn_model" href="https:\/\/www\.freepornvideos\.xxx\/(?:[a-z]{2}\/)?models\/([^"/]+)\/">([^<]+)<\/a>/g;
  while ((m = reText.exec(chunk)) !== null) add(m[1], m[2]);
  return out.slice(0, 5);
}

function parseCards(html) {
  const out = [];
  const seen = new Set();
  const re = /<a href="(https:\/\/www\.freepornvideos\.xxx\/(?:[a-z]{2}\/)?videos\/(\d+)\/[^"]+)"[^>]*title="([^"]+)"/g;
  const matches = [];
  let m;
  while ((m = re.exec(html)) !== null) matches.push({ ref: m[1], id: m[2], title: m[3], index: m.index });
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    if (seen.has(cur.id)) continue;
    seen.add(cur.id);
    const end = i + 1 < matches.length ? matches[i + 1].index : cur.index + 4000;
    const tail = html.slice(cur.index, Math.min(end, cur.index + 4000));
    const imgM = tail.match(/data-src="(https:\/\/img\.freepornvideos\.xxx\/[^"]+)"/) || tail.match(/src="(https:\/\/img\.freepornvideos\.xxx\/[^"]+)"/);
    const models = modelsFromChunk(tail);
    const item = {
      id: cur.id,
      ref: cur.ref,
      title: clean(cur.title) + (models.length ? " ⭐ " + models[0].name : ""),
      poster: imgM ? imgM[1] : undefined,
      kind: "movie",
      open: { screen: { route: "video", args: { ref: cur.ref } } },
    };
    if (models.length) {
      item.badges = [models[0].name.slice(0, 20)];
      item.overview = "⭐ " + models.map((x) => x.name).join(", ");
      item.genres = models.slice(0, 3).map((x) => x.name.slice(0, 30));
    }
    out.push(item);
  }
  return out;
}

export async function search(query) {
  const q = query && typeof query === "object" ? query.q : query;
  if (!q || !String(q).trim()) return [];
  const html = await fetchText("/search/?q=" + encodeURIComponent(String(q).trim()));
  return parseCards(html);
}

export async function home() {
  const defs = [
    { id: "latest", title: "Últimos videos", ref: "/latest-updates/" },
    { id: "top-rated", title: "Mejor valorados", ref: "/top-rated/" },
    { id: "popular", title: "Más vistos", ref: "/most-popular/" },
  ];
  const rows = [];
  for (const def of defs) {
    try {
      const html = await fetchText(def.ref);
      const items = parseCards(html).slice(0, 24);
      if (items.length) rows.push({ id: def.id, title: def.title, ref: def.ref, items });
    } catch (e) {}
  }
  return rows;
}

export async function categories() {
  return [
    { id: "latest", title: "Últimos videos", ref: "/latest-updates/" },
    { id: "top-rated", title: "Mejor valorados", ref: "/top-rated/" },
    { id: "popular", title: "Más vistos", ref: "/most-popular/" },
  ];
}

export async function browse(ref, cursor) {
  let base = typeof ref === "string" && ref ? ref : "/latest-updates/";
  if (base.charAt(base.length - 1) !== "/") base += "/";
  const p = cursor ? Math.max(1, parseInt(cursor)) : 1;
  const html = await fetchText(p > 1 ? base + p + "/" : base);
  const items = parseCards(html);
  const nextPath = base + (p + 1) + "/";
  const localizedPath = base.indexOf("/es/") === 0 ? nextPath : "/es" + nextPath;
  const hasNext =
    html.indexOf('href="' + nextPath + '"') !== -1 ||
    html.indexOf('href="' + BASE + nextPath + '"') !== -1 ||
    html.indexOf('href="' + localizedPath + '"') !== -1 ||
    html.indexOf('href="' + BASE + localizedPath + '"') !== -1;
  return { items, next: hasNext ? String(p + 1) : null };
}

export async function details(ref) {
  const html = await fetchText(ref);
  const titleM = html.match(/<meta property="og:title" content="([^"]+)"/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const posterM = html.match(/<meta property="og:image" content="([^"]+)"/i);
  const models = modelsFromChunk(html);
  const out = {
    title: (titleM ? clean(titleM[1]) : "") + (models.length ? " ⭐ " + models[0].name : ""),
    poster: posterM ? clean(posterM[1]) : undefined,
  };
  if (models.length) {
    out.overview = "⭐ Estrellas: " + models.map((x) => x.name).join(", ");
    out.genres = models.slice(0, 3).map((x) => x.name.slice(0, 30));
  }
  return out;
}

export async function screen({ route, args } = {}) {
  const p = (route && route.params) || {};
  const ref =
    p.ref ||
    (p.args && p.args.ref) ||
    (args && args.ref) ||
    ((route && route.args && route.args.ref) || "");
  const html = await fetchText(ref);
  const titleM = html.match(/<meta property="og:title" content="([^"]+)"/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const posterM = html.match(/<meta property="og:image" content="([^"]+)"/i);
  const models = modelsFromChunk(html);
  const children = [{ type: "Text", text: titleM ? clean(titleM[1]) : "", style: "h1" }];
  if (posterM) children.push({ type: "Image", url: clean(posterM[1]), width: 320, height: 200, borderRadius: "small" });
  const idM = String(ref).match(/videos\/(\d+)\//);
  children.push({
    type: "Button",
    label: "▶ Reproducir",
    variant: "primary",
    onTap: { go: { title: { ref, kind: "movie", id: idM ? idM[1] : undefined, title: titleM ? clean(titleM[1]) : undefined } } },
  });
  if (models.length) {
    children.push({ type: "Text", text: "⭐ Estrellas — toca una estrella para ver todos sus videos:", style: "h3" });
    for (const model of models) {
      children.push({
        type: "Button",
        label: "⭐ " + model.name,
        onTap: { go: { browse: { ref: "/es/models/" + model.slug + "/", title: model.name } } },
      });
    }
  }
  return { type: "SingleChildScrollView", children: [{ type: "Column", padding: 16, gap: 12, children }] };
}

export async function screenEvent() {
  return null;
}

export async function resolve(ref) {
  const html = await fetchText(ref);
  const matches = html.match(/https:\/\/www\.freepornvideos\.xxx\/(?:[a-z]{2}\/)?get_file\/[^"'\\\s]+?_\d+m\.mp4\/?/g) || [];
  const urls = [];
  const seen = new Set();
  for (const url of matches) {
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }
  urls.sort((a, b) => {
    const qa = parseInt((a.match(/_(\d+)m\.mp4/) || [0, 0])[1]);
    const qb = parseInt((b.match(/_(\d+)m\.mp4/) || [0, 0])[1]);
    return qb - qa;
  });
  if (!urls.length) throw kino.error("unavailable", "no video found");
  return {
    url: urls[0],
    headers: { "Referer": BASE + "/", "User-Agent": UA },
    mime: "video/mp4",
  };
}
