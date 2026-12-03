/* GA4 for contractmotion.com — property 567016274, measurement ID G-52NGPQ9QZZ (public ID, not a secret).
 *
 * Key event: generate_lead
 *   - fires when a lead-form webhook POST (audit / direct-response / healthcare intake) returns 2xx
 *   - fires on any tel: link click (method=phone_click)
 * Newsletter subscribe fires newsletter_signup (not a lead).
 * Wrapping fetch means every page's form is covered, and a failed webhook never counts as a lead.
 */
(function () {
  // Production hosts only (contractmotion.com and its subdomains). Skips localhost, 127.0.0.1, *.up.railway.app, *.pages.dev, previews.
  if (!/(^|\.)contractmotion\.com$/i.test(location.hostname)) return;
  var GA_ID = 'G-52NGPQ9QZZ';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { send_page_view: true });

  // Inject gtag.js after window.load so a slow Google response never delays the page's own load handlers.
  // Events queue in dataLayer meanwhile.
  function loadGtag() {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
  }
  if (document.readyState === 'complete') { loadGtag(); } else { window.addEventListener('load', loadGtag); }

  var LEAD_HOOKS = [
    'contractmotion-signal-audit',
    'cm-direct-response-lead',
    'healthcare-referral-intake'
  ];

  // Exact origin + path match only.
  function hookName(url) {
    var m = /^https:\/\/entagency\.app\.n8n\.cloud\/webhook\/([a-z0-9-]+)\/?(?:[?#].*)?$/.exec(String(url || ''));
    return m ? m[1] : null;
  }

  function methodOf(input, init) {
    var m = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
    return String(m).toUpperCase();
  }

  function onWebhookOk(name) {
    if (LEAD_HOOKS.indexOf(name) !== -1) {
      window.gtag('event', 'generate_lead', { method: 'form_submit', form_id: name, page_path: location.pathname });
    } else if (name === 'contractmotion-subscribe') {
      window.gtag('event', 'newsletter_signup', { form_id: name, page_path: location.pathname });
    }
  }

  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url);
      var name = methodOf(input, init) === 'POST' ? hookName(url) : null;
      var p = origFetch.apply(this, arguments);
      if (name) {
        p.then(function (res) { if (res && res.ok) { try { onWebhookOk(name); } catch (e) {} } }, function () {});
      }
      return p;
    };
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="tel:"]') : null;
    if (!a) return;
    window.gtag('event', 'generate_lead', { method: 'phone_click', link_url: a.getAttribute('href'), page_path: location.pathname });
  }, true);
})();
