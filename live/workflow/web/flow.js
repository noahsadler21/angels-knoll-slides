// Shared bits for the three workflow plates (In and out, The score, The pile). Noah, 11 Dec:
// "it is supposed to represent our workflow and insane amount of information we are grappling with".
// Data: acts.json.gz + files.bin.gz + meta.json, made by deck_source/flow_extract.py.
export const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const WHO = ['Sam', 'Henry', 'Noah', 'Nicole', 'shared'];
export const WHOCOL = ['#6fa8dc', '#e8a64e', '#ef6f5e', '#93cf7c', '#8a8a8a'];   // the threads slide's colours
export const T0 = Date.UTC(2026, 8, 14);   // minutes in the data count from 14 Sep 00:00 UTC
const LA = { timeZone: 'America/Los_Angeles' };
export function clock(min) {
  const d = new Date(T0 + min * 60000);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'America/New_York' }) + '  ' +
         d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York' });
}
export function dayLabel(min) { return new Date(T0 + min * 60000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'America/New_York' }); }
export function hourOf(min) { const d = new Date(T0 + min * 60000); return +d.toLocaleString('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }) + d.getUTCMinutes() / 60; }
async function gz(url) { return new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))); }
export async function loadActs() { return (await gz('acts.json.gz')).json(); }
export async function loadFiles() { return new Float32Array(await (await gz('files.bin.gz')).arrayBuffer()); }
export async function loadMeta() { return (await fetch('meta.json')).json(); }

// canvas at device resolution; draw in CSS pixels
export function canvas(id) {
  const cv = $(id), cx = cv.getContext('2d');
  const fit = () => { const r = devicePixelRatio || 1; cv.width = innerWidth * r; cv.height = innerHeight * r; cx.setTransform(r, 0, 0, r, 0, 0); };
  fit(); return { cv, cx, fit, get W() { return innerWidth; }, get H() { return innerHeight; } };
}
// running text stream, newest at the bottom (same as the other plates)
export function stream(id, max = 40) {
  const el = $(id), rows = [];
  return { push(html) { rows.push(html); if (rows.length > max) rows.shift(); }, draw() { el.innerHTML = rows.map(r => `<div>${r}</div>`).join(''); }, clear() { rows.length = 0; el.innerHTML = ''; } };
}
export const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
// play once, hold; Space pauses, R restarts. Calls step(dt, t) every frame.
export function run(step, onRestart) {
  let last = 0, t = 0, paused = false;
  addEventListener('keydown', e => {
    if (e.key === ' ' && !e.shiftKey) { e.preventDefault(); paused = !paused; }
    if (e.key === 'r' || e.key === 'R') { t = 0; onRestart && onRestart(); }
  });
  let idle; addEventListener('mousemove', () => { document.documentElement.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.documentElement.classList.add('idle'), 1500); });
  function tick(now) { requestAnimationFrame(tick); const dt = last ? Math.min(.1, (now - last) / 1000) : 0; last = now; if (!paused) t += dt; step(paused ? 0 : dt, t); }
  window.__FLOW = { set t(v) { t = v; }, get t() { return t; }, step: (dt) => { t += dt; step(dt, t); } };
  requestAnimationFrame(tick);
}
