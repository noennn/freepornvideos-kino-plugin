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

function parseCards(html) {
  const out = [];
  const seen = new Set();
  const re = /<a href="(https:\/\/www\.freepornvideos\.xxx\/(?:[a-z]{2}\/)?videos\/(\d+)\/[^"]+)"[^>]*title="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const ref = m[1];
    const id = m[2];
    if (seen.has(id)) continue;
    seen.add(id);
    const tail = html.slice(m.index, m.index + 3000);
    const imgM = tail.match(/data-src="(https:\/\/img\.freepornvideos\.xxx\/[^"]+)"/) || tail.match(/src="(https:\/\/img\.freepornvideos\.xxx\/[^"]+)"/);
    out.push({
      id,
      ref,
      title: clean(m[3]),
      poster: imgM ? imgM[1] : undefined,
      kind: "movie",
      adult: true,
    });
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
    { id: "latest", title: "Últimos videos", ref: "/latest-updates/", adult: true },
    { id: "top-rated", title: "Mejor valorados", ref: "/top-rated/", adult: true },
    { id: "popular", title: "Más vistos", ref: "/most-popular/", adult: true },
  ];
}

export async function browse(ref, cursor) {
  let base = typeof ref === "string" && ref ? ref : "/latest-updates/";
  if (base.charAt(base.length - 1) !== "/") base += "/";
  const p = cursor ? Math.max(1, parseInt(cursor)) : 1;
  const html = await fetchText(p > 1 ? base + p + "/" : base);
  const items = parseCards(html);
  const nextPath = base + (p + 1) + "/";
  const localizedPath = "/es" + nextPath;
  const next = html.indexOf('href="' + nextPath + '"') !== -1 || html.indexOf('href="' + BASE + nextPath + '"') !== -1 || html.indexOf('href="' + localizedPath + '"') !== -1 || html.indexOf('href="' + BASE + localizedPath + '"') !== -1 ? String(p + 1) : null;
  return { items, next };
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
