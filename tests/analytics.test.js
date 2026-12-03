/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://contractmotion.com/"}
 */
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'analytics.js'), 'utf8');

const added = [];
const realAdd = document.addEventListener.bind(document);
document.addEventListener = (t, fn, c) => { added.push([t, fn, c]); realAdd(t, fn, c); };

function load(fetchImpl, host = 'contractmotion.com') {
  while (added.length) { const [t, fn, c] = added.pop(); document.removeEventListener(t, fn, c); }
  document.head.innerHTML = '';
  document.body.innerHTML = '<a id="call" href="tel:+15025550100">Call</a><a id="x" href="/x">x</a>';
  delete window.dataLayer;
  delete window.gtag;
  window.fetch = fetchImpl;
  // eslint-disable-next-line no-eval
  window.eval('(function(location){' + SRC + '\n})({ hostname: ' + JSON.stringify(host) + ', pathname: "/" })');
  return () => window.dataLayer.map((a) => Array.from(a)).filter((a) => a[0] === 'event');
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('analytics.js (GA4 G-52NGPQ9QZZ)', () => {
  test.each(['localhost', '127.0.0.1', 'foo.pages.dev', 'cm-pr-2.up.railway.app', 'contractmotion.com.evil.example'])(
    'does nothing on non-production host %s', (host) => {
      load(jest.fn(), host);
      expect(window.gtag).toBeUndefined();
      expect(window.dataLayer).toBeUndefined();
    });

  test('runs on healthcare subdomain', () => {
    load(jest.fn(), 'healthcare.contractmotion.com');
    expect(typeof window.gtag).toBe('function');
  });

  test('configures the right measurement ID and loads gtag.js', () => {
    load(jest.fn());
    const cfg = window.dataLayer.map((a) => Array.from(a)).find((a) => a[0] === 'config');
    expect(cfg[1]).toBe('G-52NGPQ9QZZ');
    window.dispatchEvent(new Event('load'));
    expect(document.head.querySelector('script').src).toBe('https://www.googletagmanager.com/gtag/js?id=G-52NGPQ9QZZ');
  });

  test('generate_lead fires on a 2xx lead webhook, not on failure', async () => {
    const ok = load(jest.fn().mockResolvedValue({ ok: true }));
    await window.fetch('https://entagency.app.n8n.cloud/webhook/contractmotion-signal-audit', { method: 'POST' });
    await flush();
    expect(ok().map((e) => e[1])).toEqual(['generate_lead']);

    const bad = load(jest.fn().mockResolvedValue({ ok: false }));
    await window.fetch('https://entagency.app.n8n.cloud/webhook/cm-direct-response-lead', { method: 'POST' });
    await flush();
    expect(bad()).toEqual([]);
  });

  test('subscribe webhook is newsletter_signup, other URLs fire nothing, rejections pass through', async () => {
    const ev = load(jest.fn().mockResolvedValue({ ok: true }));
    await window.fetch('https://entagency.app.n8n.cloud/webhook/contractmotion-subscribe', { method: 'POST' });
    await window.fetch('https://example.com/other', { method: 'POST' });
    await flush();
    expect(ev().map((e) => e[1])).toEqual(['newsletter_signup']);

    load(jest.fn().mockRejectedValue(new Error('net')));
    await expect(window.fetch('https://entagency.app.n8n.cloud/webhook/healthcare-referral-intake', { method: 'POST' })).rejects.toThrow('net');
  });

  test('does not fire for GET, other hosts, or look-alike paths', async () => {
    const ev = load(jest.fn().mockResolvedValue({ ok: true }));
    await window.fetch('https://entagency.app.n8n.cloud/webhook/contractmotion-signal-audit');
    await window.fetch('https://evil.example/webhook/contractmotion-signal-audit', { method: 'POST' });
    await window.fetch('https://entagency.app.n8n.cloud.evil.example/webhook/cm-direct-response-lead', { method: 'POST' });
    await flush();
    expect(ev()).toEqual([]);
  });

  test('tel: click fires generate_lead phone_click; other links do not', () => {
    const ev = load(jest.fn());
    document.getElementById('x').click();
    document.getElementById('call').click();
    const e = ev();
    expect(e).toHaveLength(1);
    expect(e[0][1]).toBe('generate_lead');
    expect(e[0][2].method).toBe('phone_click');
  });
});
