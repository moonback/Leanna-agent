#!/usr/bin/env node
'use strict';
const playwrightModule = process.env.LEANNA_PLAYWRIGHT_MODULE || 'playwright';
const { chromium } = require(playwrightModule);
const { lookup } = require('node:dns/promises');
const net = require('node:net');
const readline = require('node:readline');

const MAX_INPUT = 64 * 1024;
const MAX_OUTPUT = 512 * 1024;
const MAX_ACTIONS = 20;
const forbiddenHosts = /^(localhost|.*\.localhost|.*\.local)$/i;

function isAllowedHost(host, allowed) {
  const name = host.toLowerCase().replace(/\.$/, '');
  if (!name || forbiddenHosts.test(name) || /^\d{1,3}(\.\d{1,3}){3}$/.test(name) || name.includes(':')) return false;
  return allowed.some((entry) => {
    const rule = String(entry).toLowerCase().trim();
    return rule.startsWith('*.') ? name.endsWith('.' + rule.slice(2)) : name === rule;
  });
}
function isPublicIp(value) {
  if (net.isIP(value) === 4) {
    const p=value.split('.').map(Number);
    return !(p[0]===0||p[0]===10||p[0]===127||p[0]>=224||
      (p[0]===100&&p[1]>=64&&p[1]<=127)||(p[0]===169&&p[1]===254)||
      (p[0]===172&&p[1]>=16&&p[1]<=31)||(p[0]===192&&p[1]===168)||
      (p[0]===192&&p[1]===0)||(p[0]===192&&p[1]===88&&p[2]===99)||
      (p[0]===198&&(p[1]===18||p[1]===19))||(p[0]===198&&p[1]===51&&p[2]===100)||
      (p[0]===203&&p[1]===0&&p[2]===113));
  }
  if (net.isIP(value) === 6) {
    const v=value.toLowerCase();
    if (v.startsWith('::ffff:')) return isPublicIp(v.slice(7));
    const parts=v.split(':');
    const first=parseInt(parts[0] || '0',16);
    const second=parseInt(parts[1] || '0',16);
    return (first & 0xe000)===0x2000 && !(first===0x2001 && second<=0x01ff) && first!==0x2002 && !(first===0x3fff && (second & 0xf000)===0);
  }
  return false;
}
function checkedUrl(raw, allowed) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !isAllowedHost(url.hostname, allowed)) {
    throw new Error('URL refusée : seuls les domaines explicitement autorisés sont accessibles.');
  }
  return url;
}
async function main(input) {
  if (!Array.isArray(input.actions) || input.actions.length > MAX_ACTIONS) throw new Error('20 actions maximum par session.');
  const allowed = Array.isArray(input.allowedDomains) ? input.allowedDomains : [];
  if (!allowed.length) throw new Error('Aucun domaine autorisé pour cet agent.');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: false, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/*', async route => {
    try {
      const target = checkedUrl(route.request().url(), allowed);
      const records = await lookup(target.hostname, { all: true, verbatim: true });
      if (!records.length || records.some(record => !isPublicIp(record.address))) return route.abort('blockedbyclient');
      return route.continue();
    } catch { return route.abort('blockedbyclient'); }
  });
  page.setDefaultTimeout(10000);
  const responses = [];
  try {
    for (const action of input.actions) {
      switch (action.type) {
        case 'search': {
          const searchUrl = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(String(action.query || '').slice(0, 500));
          await page.goto(checkedUrl(searchUrl, allowed).href, { waitUntil: 'domcontentloaded', timeout: 20000 });
          const results = await page.locator('.result').evaluateAll(nodes => nodes.slice(0, 10).map(node => {
            const anchor = node.querySelector('.result__a');
            const snippet = node.querySelector('.result__snippet');
            if (!anchor) return null;
            let href = anchor.href;
            try { const parsed = new URL(href); href = parsed.searchParams.get('uddg') || href; } catch {}
            return { title: (anchor.innerText || '').trim().slice(0, 300), url: href, snippet: (snippet?.innerText || '').trim().slice(0, 500) };
          }).filter(Boolean));
          responses.push({ type: 'search_results', query: String(action.query || '').slice(0, 500), results });
          break;
        }
        case 'goto': {
          const target = checkedUrl(action.url, allowed);
          await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 20000 });
          const finalUrl = checkedUrl(page.url(), allowed);
          responses.push({ type: 'navigated', url: finalUrl.href, title: await page.title() });
          break;
        }
        case 'click':
          if (typeof action.selector !== 'string' || action.selector.length > 500) throw new Error('Sélecteur invalide.');
          await page.locator(action.selector).first().click();
          responses.push({ type: 'clicked', selector: action.selector });
          break;
        case 'fill':
          if (typeof action.selector !== 'string' || action.selector.length > 500 || typeof action.value !== 'string' || action.value.length > 10000) throw new Error('Paramètres de saisie invalides.');
          await page.locator(action.selector).first().fill(action.value);
          responses.push({ type: 'filled', selector: action.selector });
          break;
        case 'scroll':
          await page.mouse.wheel(0, Math.max(-3000, Math.min(3000, Number(action.deltaY) || 0)));
          responses.push({ type: 'scrolled' });
          break;
        case 'read':
          responses.push({
            type: 'page',
            url: checkedUrl(page.url(), allowed).href,
            title: await page.title(),
            text: (await page.locator('body').innerText({ timeout: 5000 })).slice(0, 30000),
            links: (await page.locator('a[href]').evaluateAll(nodes => nodes.slice(0, 100).map(a => ({ text: (a.innerText || '').trim().slice(0, 200), href: a.href })))).filter(link => {
              try { return isAllowedHost(new URL(link.href).hostname, allowed); } catch { return false; }
            })
          });
          break;
        default: throw new Error('Action navigateur inconnue.');
      }
    }
    const output = JSON.stringify({ ok: true, actions: responses });
    if (Buffer.byteLength(output) > MAX_OUTPUT) throw new Error('Réponse navigateur trop volumineuse.');
    process.stdout.write(output);
  } finally {
    await context.close();
    await browser.close();
  }
}
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let raw = '';
rl.on('line', line => { raw += line; if (Buffer.byteLength(raw) > MAX_INPUT) { process.stderr.write('Entrée trop volumineuse.'); process.exit(2); } });
rl.on('close', async () => {
  try { await main(JSON.parse(raw)); }
  catch (error) { process.stderr.write(String(error && error.message || error).slice(0, 2000)); process.exitCode = 1; }
});
