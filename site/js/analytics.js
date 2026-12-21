// Google Analytics 4 for aina.workelate.com: the same property as www.workelate.com
// (G-SKR3CBDFWZ), so both sites report into one place and a visitor moving between
// them stays one user (the _ga cookie is set on .workelate.com).
//
// Consent: GA4 Consent Mode v2. Storage is denied until the visitor accepts; until
// then Google receives cookieless pings only. The choice is kept in localStorage
// under "cookieConsent" ("accepted" / "rejected"), the same key www.workelate.com uses.
//
// Events sent (all through gtag, nothing else is collected):
//   cta_click      a link to /book-a-demo or /studio/contact is clicked (label = page + link text)
//   generate_lead  POST /api/lead answered ok (demo form or chat capture)
//   ask_question   POST /api/ask was sent (the on-page "ask" box)
//   outbound_click a link to another domain is clicked
(function () {
  var GA_ID = "G-SKR3CBDFWZ";
  var KEY = "cookieConsent";
  var w = window, d = document;

  w.dataLayer = w.dataLayer || [];
  function gtag() { w.dataLayer.push(arguments); }
  w.gtag = w.gtag || gtag;

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }

  w.gtag("consent", "default", {
    analytics_storage: saved === "accepted" ? "granted" : "denied",
    ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
    wait_for_update: 500
  });
  w.gtag("js", new Date());
  w.gtag("config", GA_ID, { cookie_domain: "workelate.com" });

  var s = d.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
  d.head.appendChild(s);

  function ev(name, params) { try { w.gtag("event", name, params || {}); } catch (e) {} }

  // Clicks: demo / contact CTAs and outbound links.
  d.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    var text = (a.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (url.host === location.host && /^\/(book-a-demo|studio\/contact)\b/.test(url.pathname)) {
      ev("cta_click", { cta_target: url.pathname, cta_text: text, page_path: location.pathname });
    } else if (url.host && url.host !== location.host && /^https?:$/.test(url.protocol)) {
      ev("outbound_click", { link_url: url.href, link_text: text });
    }
  }, true);

  // Leads and questions: observe the site's own fetch calls instead of editing each form.
  if (w.fetch) {
    var orig = w.fetch;
    w.fetch = function (input, init) {
      var u = typeof input === "string" ? input : (input && input.url) || "";
      var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
      var p = orig.apply(this, arguments);
      if (method === "POST" && /\/api\/ask\b/.test(u)) ev("ask_question", { page_path: location.pathname });
      if (method === "POST" && /\/api\/lead\b/.test(u)) {
        p.then(function (r) {
          if (!r.ok) return;
          r.clone().json().then(function (j) {
            if (j && j.ok) ev("generate_lead", { page_path: location.pathname, form: /book-a-demo/.test(location.pathname) ? "demo_form" : "chat" });
          }).catch(function () {});
        }).catch(function () {});
      }
      return p;
    };
  }

  // Consent banner: shown once, until the visitor chooses.
  if (saved === "accepted" || saved === "rejected") return;
  function banner() {
    var b = d.createElement("div");
    b.setAttribute("role", "dialog");
    b.setAttribute("aria-label", "Cookie choice");
    b.style.cssText = "position:fixed;left:16px;right:16px;bottom:16px;max-width:520px;margin:0 auto;z-index:2147483000;" +
      "background:#111;color:#f5f5f2;font:14px/1.45 system-ui,-apple-system,sans-serif;padding:14px 16px;border-radius:10px;" +
      "box-shadow:0 8px 30px rgba(0,0,0,.25);display:flex;gap:12px;align-items:center;flex-wrap:wrap";
    b.innerHTML = '<span style="flex:1 1 240px">We use analytics cookies to see which pages help. Nothing is sold or used for ads.</span>' +
      '<button type="button" data-c="rejected" style="background:transparent;color:inherit;border:1px solid #666;border-radius:6px;padding:7px 12px;cursor:pointer">Decline</button>' +
      '<button type="button" data-c="accepted" style="background:#f5f5f2;color:#111;border:0;border-radius:6px;padding:8px 14px;cursor:pointer;font-weight:600">Accept</button>';
    b.addEventListener("click", function (e) {
      var c = e.target && e.target.getAttribute && e.target.getAttribute("data-c");
      if (!c) return;
      try { localStorage.setItem(KEY, c); } catch (err) {}
      w.gtag("consent", "update", { analytics_storage: c === "accepted" ? "granted" : "denied" });
      b.remove();
    });
    d.body.appendChild(b);
  }
  if (d.body) banner(); else d.addEventListener("DOMContentLoaded", banner);
})();
