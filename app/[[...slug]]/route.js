// Catch-all delivery layer. Serves the statically generated site (site/) and
// the scrub frame deck (assets/) that the generators in scripts/ keep writing.
//
// Vercel note: this route is STATICALLY PRERENDERED. generateStaticParams()
// enumerates every servable file at build time, force-static makes Next emit
// each GET as a CDN artifact, and dynamicParams=false turns any unknown path
// into a real 404. Files are read at BUILD (cwd is fully present then), so
// there is no runtime filesystem dependency on the serverless bundle.
import { readdirSync, statSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-static";
export const dynamicParams = false;

const SITE = path.join(process.cwd(), "site");
const ASSETS = path.join(process.cwd(), "assets");
const NOT_FOUND = path.join(SITE, "404.html");

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".json": "application/json",
  ".xml": "application/xml; charset=utf-8", ".ico": "image/x-icon", ".png": "image/png",
  ".txt": "text/plain; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".woff2": "font/woff2"
};

// A file's public URL is its path minus the .html extension; index.html maps to
// its directory. Assets keep their extension. Returns a slug array for the
// optional catch-all ([] == site root "/").
function toSlug(base, filePath) {
  let rel = path.relative(base, filePath).split(path.sep);
  if (base === ASSETS) rel = ["assets", ...rel];
  const last = rel[rel.length - 1];
  if (last === "index.html") rel.pop();
  else if (last.endsWith(".html")) rel[rel.length - 1] = last.slice(0, -".html".length);
  return rel;
}

function walk(dir, base, out) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith(".")) continue; // never publish dotfiles (agent receipts, .DS_Store)
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, base, out);
    else if (base === SITE && p === NOT_FOUND) continue; // app/not-found.js renders it, with a real 404 status
    else out.push(toSlug(base, p));
  }
}

export function generateStaticParams() {
  const out = [];
  if (existsSync(SITE)) walk(SITE, SITE, out);
  if (existsSync(ASSETS)) walk(ASSETS, ASSETS, out);
  return out.map(slug => ({ slug }));
}

// Reverse the clean-URL mapping back to a file on disk.
function resolve(slug = []) {
  let base = SITE, parts = slug;
  if (parts[0] === "assets") { base = ASSETS; parts = parts.slice(1); }

  // A dot-prefixed segment is never a public URL. Blocks /img/.verify-live/*
  // (internal agent receipts) being served even though the file is on disk.
  if (parts.some(seg => seg.startsWith("."))) return null;

  let p = path.normalize(path.join(base, ...parts));
  if (!p.startsWith(base)) return null; // path traversal guard

  if (existsSync(p) && statSync(p).isDirectory()) p = path.join(p, "index.html");
  if (p === NOT_FOUND || p + ".html" === NOT_FOUND) return null;
  if (existsSync(p)) return p;
  if (existsSync(p + ".html")) return p + ".html"; // extensionless clean URL
  return null;
}

function cacheFor(p) {
  if (/[\\/](frames|fonts)[\\/]/.test(p)) return "public, max-age=31536000, immutable";
  // 7d was wrong for generated artifacts: regenerating a mockup left returning
  // visitors on a week-old copy of the OLD palette. Photos are stable, the
  // generated PNGs are not, so they revalidate.
  if (/[\\/]img[\\/](?:dispatch-board|invoice-match|agent-log|order-extract)\.png$/.test(p))
    return "public, max-age=0, must-revalidate";
  if (/[\\/]img[\\/]/.test(p)) return "public, max-age=604800";       // 7d — photos are stable
  // Was max-age=3600. A palette change therefore did not reach anyone who had
  // loaded the page in the last hour — the founder reviewed a cream site while
  // the server was serving white. Stylesheets and scripts now revalidate; the
  // fingerprinted assets above still cache hard.
  if (/\.(css|js|mjs)$/.test(p)) return "public, max-age=0, must-revalidate";
  if (p.endsWith(".html")) return "public, max-age=0, must-revalidate";
  return "public, max-age=3600";
}

export async function GET(_req, { params }) {
  const { slug } = await params;
  const p = resolve(slug);
  if (!p) return new Response("404", { status: 404, headers: { "content-type": "text/plain" } });

  // Every HTML page gets the analytics loader (GA4, same property as www.workelate.com).
  // Injected here, at the delivery layer, so no generator in scripts/ has to know about it
  // and a regenerated page can never lose it.
  let body = readFileSync(p);
  if (p.endsWith(".html")) {
    const html = body.toString("utf8");
    if (!html.includes("/js/analytics.js") && html.includes("</head>"))
      body = html.replace("</head>", '<script src="/js/analytics.js" defer></script>\n</head>');
  }

  return new Response(body, {
    status: 200,
    headers: {
      "content-type": MIME[path.extname(p)] || "application/octet-stream",
      "cache-control": cacheFor(p)
    }
  });
}
