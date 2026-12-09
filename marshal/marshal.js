/* Marshal · Regel-Assistent für Birdie Book (eigenständiges Modul)
   Schnittstelle zur App:
     - Jeder Knopf mit dem Attribut data-marshal öffnet den Marshal.
       Optional data-crs="<Platz-ID>" und data-crsn="<Platzname>" für die Platz-Hinweise.
     - window.Marshal.open({crs, crsn}) / window.Marshal.close()
   Inhalte: marshal/regeln.js (offline). KI-Antworten: marshal/ki.js (nur mit Internet, wird erst bei Bedarf geladen).
   Die App selbst kennt nur diese Schnittstelle; hier kann unabhängig gearbeitet werden. */
(() => {
const VERSION = 'Marshal 1.4';
// App Check (von Firebase AI Logic erzwungen): Schlüssel aus Google Cloud Fraud Defense (früher reCAPTCHA Enterprise),
// Typ Web, punktebasiert, Domain noahsembacher.github.io. Öffentlich, gratis bis 10.000 Prüfungen im Monat ohne Bezahlkonto.
// (Der alte reCAPTCHA-v3-Schlüssel 6Ld_LkMu… geht nicht mehr, Firebase unterstützt reCAPTCHA Classic nicht mehr.)
const RECAPTCHA = '6LdwGEMuAAAAAAGxRa7bNbpK0zoaht0W7r079hSc';
const KI_LIMIT = 40;              // höchstens so viele KI-Fragen pro Gerät und Tag (Schutz für das Gratis-Kontingent)
const M = () => window.MARSHAL_REGELN;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s).toLowerCase().replace(/ä/g,'a').replace(/ö/g,'o').replace(/ü/g,'u').replace(/ß/g,'ss');
const url = u => M().quelle + '/' + u;

const css = `
.mr-ov{position:fixed;inset:0;z-index:60;background:var(--bg,#f3f5f8);color:var(--ink,#16212c);display:flex;flex-direction:column;opacity:0;transition:opacity .15s}
.mr-ov.on{opacity:1}
.mr-hd{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:var(--card,#fff);box-shadow:0 1px 0 var(--line,#e3e8ee)}
.mr-hd b{display:block;font-size:17px}.mr-hd small{display:block;font-size:12px;color:var(--mut,#5b6878)}
.mr-hd .mr-t{flex:1;min-width:0}
.mr-ib{min-width:44px;min-height:44px;border:0;background:none;color:inherit;border-radius:12px;display:grid;place-items:center;font:inherit}
.mr-ib svg{width:22px;height:22px}
.mr-bd{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:14px 16px calc(28px + env(safe-area-inset-bottom))}
.mr-in{max-width:640px;margin:0 auto}
.mr-q{width:100%;box-sizing:border-box;min-height:48px;padding:10px 14px;border-radius:14px;border:1px solid var(--line,#d5dbe3);background:var(--card,#fff);color:inherit;font:inherit;font-size:16px}
.mr-h{font-size:15px;font-weight:700;margin:20px 0 8px;color:var(--mut,#5b6878)}
.mr-l{display:flex;flex-direction:column;gap:8px}
.mr-o{display:flex;align-items:center;gap:10px;width:100%;min-height:50px;text-align:left;padding:10px 14px;border-radius:14px;border:1px solid var(--line,#e3e8ee);background:var(--card,#fff);color:inherit;font:inherit;font-weight:600}
.mr-o span{flex:1}.mr-o small{font-weight:500;color:var(--mut,#5b6878);display:block}
.mr-o:after{content:'›';font-size:22px;color:var(--mut,#5b6878)}
.mr-o.ki{border-style:dashed}
.mr-o[disabled]{opacity:.5}
.mr-rn{display:inline-block;font-size:13px;font-weight:700;padding:3px 10px;border-radius:20px;background:light-dark(#e6f4ec,#183326);color:#1f8a55;text-decoration:none}
.mr-s{font-size:18px;font-weight:700;line-height:1.35;margin:10px 0 14px}
.mr-c{background:var(--card,#fff);border:1px solid var(--line,#e3e8ee);border-radius:16px;padding:12px 14px;margin:10px 0}
.mr-c ol,.mr-c ul{margin:0;padding-left:20px}.mr-c li{margin:6px 0;line-height:1.4}
.mr-p{border-left:4px solid var(--r,#e2414b)}
.mr-p b{display:block;font-size:13px;color:var(--mut,#5b6878);margin-bottom:2px}
.mr-f{font-size:13px;color:var(--mut,#5b6878);line-height:1.4;margin-top:16px}
.mr-f a,.mr-c a{color:var(--b,#2f6eb5)}
.mr-ki{line-height:1.45}.mr-ki p{margin:0 0 8px}.mr-ki p:last-child{margin:0}.mr-ki ul,.mr-ki ol{margin:0 0 8px}
.mr-ld{color:var(--mut,#5b6878)}
.grecaptcha-badge{visibility:hidden}
.mlink{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:4px 6px;border:0;background:none;color:var(--mut,#5b6878);font:inherit;font-size:14px}
.mlink svg{width:18px;height:18px}
`;
const ICON = {
 back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
 x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'};

let ov = null, ctx = {}, stack = [], q = '', ki = {};

const STOP = new Set('ball balle im in ins der die das den dem des mein meine meinen meiner ich ist auf am an was wie wo darf man mit und oder mir mich ein eine einen beim vom von zum zur liegt hat habe es er sie bei nach fur uber unter kann muss soll'.split(' '));
function search(text) {
 const w = norm(text).split(/[^a-z0-9.]+/).filter(x => x.length > 1 && !STOP.has(x));
 if (!w.length) return [];
 return Object.entries(M().R).map(([id, r]) => {
  const t = norm(r.t), k = norm(r.k + ' ' + r.r), o = norm([r.s, ...(r.d || []), ...(r.n || [])].join(' '));
  let hit = 0, sc = 0;
  for (const x of w) { const a = t.includes(x) ? 3 : k.includes(x) ? 2 : o.includes(x) ? 1 : 0; if (a) { hit++; sc += a } }
  return {id, r, hit, sc};
 }).filter(x => x.hit).sort((a, b) => b.hit - a.hit || b.sc - a.sc).filter((x, i, a) => x.hit === a[0].hit).slice(0, 6);
}

function kiCount(add) {
 const key = 'mr-ki-' + new Date().toISOString().slice(0, 10);
 let n = 0; try { n = +localStorage.getItem(key) || 0; if (add) localStorage.setItem(key, ++n) } catch (e) {}
 return n;
}

/* ===== Ansichten ===== */
function vHome() {
 const res = q.trim() ? search(q) : null, on = navigator.onLine, p = ctx.crs && M().P[ctx.crs];
 let h = `<input class="mr-q" type="search" data-mq placeholder="Regelfrage suchen, z. B. Wasser, Aus, Bunker" value="${esc(q)}" enterkeyhint="search" aria-label="Regeln durchsuchen">`;
 if (res) {
  h += `<div class="mr-h">${res.length ? 'Passende Regeln' : 'Nichts Passendes gefunden'}</div><div class="mr-l">` +
   res.map(x => `<button class="mr-o" data-m="r:${x.id}"><span>${esc(x.r.t)}<small>Regel ${esc(x.r.r)}</small></span></button>`).join('') +
   `<button class="mr-o ki" data-m="ki"${on ? '' : ' disabled'}><span>KI fragen: „${esc(q.trim())}“<small>${on ? 'Antwort mit Regelnummer, braucht Internet' : 'Nur mit Internet verfügbar'}</small></span></button></div>`;
 } else {
  h += vNode('start', true);
  if (p) h += `<div class="mr-h">Platz-Hinweise ${esc(p.n)}</div><div class="mr-c"><ul>${p.h.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
  h += `<div class="mr-h">Pfähle und Platzregeln</div><div class="mr-c"><ul>${M().ALLG.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
 }
 return h + foot();
}
function vNode(id, home) {
 const n = M().Q[id];
 return `<div class="mr-h"${home ? '' : ' style="margin-top:4px"'}>${esc(n.q)}</div><div class="mr-l">` +
  n.o.map(([l, t]) => `<button class="mr-o" data-m="${t.startsWith('n:') ? t : 'r:' + t}"><span>${esc(l)}</span></button>`).join('') + '</div>' + (home ? '' : foot());
}
function vRule(id) {
 const r = M().R[id];
 return `<a class="mr-rn" href="${esc(url(r.u))}" target="_blank" rel="noopener">Regel ${esc(r.r)}</a>
 <h2 style="margin:10px 0 0;font-size:22px">${esc(r.t)}</h2><p class="mr-s">${esc(r.s)}</p>
 ${r.d && r.d.length ? `<div class="mr-c"><${r.d.length > 1 ? 'ol' : 'ul'}>${r.d.map(x => `<li>${esc(x)}</li>`).join('')}</${r.d.length > 1 ? 'ol' : 'ul'}></div>` : ''}
 <div class="mr-c mr-p"><b>Strafe</b>${esc(r.p)}</div>
 ${r.n && r.n.length ? `<div class="mr-c"><ul>${r.n.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
 <p class="mr-f"><a href="${esc(url(r.u))}" target="_blank" rel="noopener">Offizieller Regeltext ${esc(r.r)} (R&amp;A, Deutsch)</a> · Platzregeln deines Clubs gehen vor.</p>` + foot(1);
}
function vKi() {
 let body;
 if (ki.busy) body = ki.part ? `<div class="mr-c mr-ki">${md(ki.part)}</div><p class="mr-ld">schreibt …</p>` : `<p class="mr-ld">${esc(ki.step || 'Der Marshal schlägt nach …')}</p>`;
 else if (ki.err) body = `<div class="mr-c mr-p"><b>Keine KI-Antwort</b>${esc(ki.err)}</div><p class="mr-f">Die Regeln oben im Marshal funktionieren immer, auch ohne Internet.</p>`;
 else body = `<div class="mr-c mr-ki">${md(ki.a || '')}</div>${related(ki.a || '')}<p class="mr-f">KI-Antwort (Google Gemini). Sie kann sich irren. Prüf im Zweifel die verlinkte Regel oder frag die Spielleitung. Geschützt durch reCAPTCHA: es gelten die <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Datenschutzerklärung</a> und <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Nutzungsbedingungen</a> von Google.</p>`;
 return `<div class="mr-h" style="margin-top:4px">Deine Frage</div><p style="margin:0 0 10px;font-weight:600">${esc(ki.q)}</p>${body}` + foot(1);
}
/* Einfaches Markdown der KI (fett, Listen) sicher darstellen: erst escapen, dann umwandeln */
function md(t) {
 const lines = esc(t).split(/\n/); let h = '', list = null;
 const inl = x => link(x.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*(?!\s)(.+?)\*(?=\s|[.,;:!?)]|$)/g, '$1<i>$2</i>').replace(/^#+\s*/, ''));
 for (const l of lines) {
  const m = l.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
  if (m) { const typ = m[1] ? 'ol' : 'ul'; if (list !== typ) { if (list) h += `</${list}>`; h += `<${typ}>`; list = typ } h += `<li>${inl(m[2])}</li>`; continue }
  if (list) { h += `</${list}>`; list = null }
  if (l.trim()) h += `<p>${inl(l)}</p>`;
 }
 if (list) h += `</${list}>`;
 return h;
}
/* passende Offline-Karten zu den Regelnummern in der KI-Antwort */
function related(t) {
 const nums = [...new Set((t.match(/Regel\s+\d{1,2}(?:\.\d+[a-z]?)?/g) || []).map(x => x.replace(/Regel\s+/, '')))];
 const hits = Object.entries(M().R).filter(([, r]) => nums.some(n => r.r === n || (n.includes('.') && r.r.startsWith(n)))).slice(0, 4);
 return hits.length ? `<div class="mr-h">Im Marshal nachlesen</div><div class="mr-l">${hits.map(([id, r]) => `<button class="mr-o" data-m="r:${id}"><span>${esc(r.t)}<small>Regel ${esc(r.r)}</small></span></button>`).join('')}</div>` : '';
}
/* „Regel 17.1d“ im KI-Text wird zum Link auf den offiziellen Text */
function link(t) {
 return t.replace(/Regel\s+(\d{1,2})(\.\d+[a-z]?)?(\(\d\))?/g, (m, a, b) => {
  const u = 'rule-' + a + (b ? '#' + a + '_' + b.slice(1) : '');
  return `<a href="${esc(url(u))}" target="_blank" rel="noopener">${m}</a>`;
 });
}
function foot(short) {
 return short ? '' : `<p class="mr-f">Zusammenfassung in eigenen Worten nach den offiziellen ${esc(M().ausgabe)}. Verbindlich ist der <a href="${esc(M().quelle)}" target="_blank" rel="noopener">offizielle Regeltext</a> und die Platzregeln des Clubs. ${VERSION}</p>`;
}

function render(keepFocus) {
 if (!ov) return;
 const cur = stack[stack.length - 1] || 'home';
 const html = cur === 'home' ? vHome() : cur === 'ki' ? vKi() : cur.startsWith('n:') ? vNode(cur.slice(2)) : vRule(cur.slice(2));
 ov.querySelector('[data-mback]').style.visibility = stack.length ? 'visible' : 'hidden';
 const bd = ov.querySelector('.mr-in');
 if (keepFocus) { // beim Tippen nur die Treffer neu zeichnen, das Eingabefeld behält den Fokus
  const tmp = document.createElement('div'); tmp.innerHTML = html; tmp.firstElementChild.remove();
  [...bd.children].slice(1).forEach(e => e.remove()); bd.append(...tmp.childNodes); return;
 }
 bd.innerHTML = html; ov.querySelector('.mr-bd').scrollTop = 0;
}
function go(to) { stack.push(to); render() }

async function askKi() {
 const frage = q.trim(); if (!frage) return;
 ki = {q: frage, busy: true}; go('ki');
 if (!navigator.onLine) { ki = {q: frage, err: 'Kein Internet. Die KI geht nur mit Netz.'}; return render() }
 if (kiCount() >= KI_LIMIT) { ki = {q: frage, err: 'Für heute sind die KI-Fragen auf diesem Gerät aufgebraucht. Morgen geht es wieder.'}; return render() }
 try {
  await loadKi();
  kiCount(true);
  const a = await window.MARSHAL_KI_SDK.ask(frage, {platz: ctx.crsn || ''}, t => { ki.step = t; if (stack[stack.length - 1] === 'ki') render() }, t => { ki.part = t; if (stack[stack.length - 1] === 'ki') render() });
  ki = {q: frage, a};
 } catch (e) {
  const c = e && (e.code || e.message) ? ((e.code || '') + ' ' + (e.message || '')).trim() : String(e);
  ki = {q: frage, err: /noch nicht fertig|Schritt/.test(c) ? c.slice(0, 300) : /app-check|appCheck|recaptcha/i.test(c) ? 'Der Schutz vor Missbrauch (App Check) hat die Anfrage blockiert. (' + c.slice(0, 260) + ')' : /api-not-enabled|not enabled|permission|403|PERMISSION|app-check|appCheck/i.test(c)
   ? 'Die KI ist in Firebase noch nicht eingeschaltet. (' + c.slice(0, 120) + ')'
   : /quota|429|RESOURCE_EXHAUSTED/i.test(c) ? 'Das Gratis-Kontingent ist gerade aufgebraucht. Bitte später noch einmal.' : 'Das hat nicht geklappt: ' + c.slice(0, 260)};
 }
 if (stack[stack.length - 1] === 'ki') render();
}
let kiLoad = null;
function loadKi() {
 if (window.MARSHAL_KI_SDK) return Promise.resolve();
 if (!RECAPTCHA) return Promise.reject(new Error('Die KI ist noch nicht fertig eingerichtet (App-Check-Schlüssel fehlt).'));
 window.MARSHAL_KI_CFG = Object.assign({recaptcha: RECAPTCHA}, window.MARSHAL_KI_CFG);
 return kiLoad = kiLoad || new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'marshal/ki.js'; s.onload = ok; s.onerror = () => { kiLoad = null; no(new Error('KI-Modul konnte nicht geladen werden')) };
  document.head.appendChild(s);
 });
}

/* ===== Öffnen und Schließen ===== */
function open(c) {
 if (!M()) return;
 ctx = c || {}; stack = []; q = '';
 if (!ov) {
  ov = document.createElement('div'); ov.className = 'mr-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Marshal Regel-Assistent');
  ov.innerHTML = `<div class="mr-hd"><button class="mr-ib" data-mback aria-label="Zurück">${ICON.back}</button><div class="mr-t"><b>Marshal</b><small>Regel-Assistent · offizielle Golfregeln</small></div><button class="mr-ib" data-mclose aria-label="Schließen">${ICON.x}</button></div><div class="mr-bd"><div class="mr-in"></div></div>`;
  ov.addEventListener('click', e => {
   const b = e.target.closest('[data-m],[data-mback],[data-mclose]'); if (!b) return;
   if (b.hasAttribute('data-mclose')) return close();
   if (b.hasAttribute('data-mback')) { stack.pop(); return render() }
   const m = b.dataset.m; if (m === 'ki') return askKi(); go(m);
  });
  ov.addEventListener('input', e => { if (e.target.matches('[data-mq]')) { q = e.target.value; render(true); if (q.trim().length > 2 && navigator.onLine && RECAPTCHA) loadKi().then(() => window.MARSHAL_KI_SDK.vorwaermen && window.MARSHAL_KI_SDK.vorwaermen()).catch(() => {}) } });
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.matches('[data-mq]')) { const f = search(q)[0]; if (f) go('r:' + f.id) } });
 }
 document.body.appendChild(ov); document.documentElement.style.overflow = 'hidden';
 render(); requestAnimationFrame(() => ov.classList.add('on'));
 try { history.pushState({marshal: 1}, '', location.href) } catch (e) {}
}
function close(fromPop) {
 if (!ov || !ov.isConnected) return;
 ov.classList.remove('on'); ov.remove(); document.documentElement.style.overflow = '';
 if (!fromPop && history.state && history.state.marshal) history.back();
}
window.addEventListener('popstate', () => close(true));
document.addEventListener('click', e => {
 const b = e.target.closest('[data-marshal]'); if (!b) return;
 e.preventDefault(); open({crs: b.dataset.crs, crsn: b.dataset.crsn});
});
const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
window.Marshal = {open, close, search, version: VERSION};
})();
