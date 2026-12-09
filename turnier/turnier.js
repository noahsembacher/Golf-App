/* Turnier · Turniermodus mit Live-Scorekarten für Birdie Book (eigenständiges Modul)
   Schnittstelle zur App:
     - Jeder Knopf mit dem Attribut data-turnier öffnet die Turniere.
     - Links: ?t=<Turnier-Code> (zuschauen) und ?t=<Code>&j=<Einladung> (mitspielen und eintragen).
     - window.Turnier.open(id?) / window.Turnier.close()
   Von der App wird nur window.BirdieApp benutzt (Firebase, Plätze, Spielformen, Wertung).
   Daten in Firestore (Regeln in firestore.rules):
     tour/<id>          {owner, j, upd, fin}   Turnier (Platz, Spielform, Flights), lesbar für alle mit Link
     tourkey/<id>       {owner, inv}           geheimer Einladungscode, nur für den Veranstalter lesbar
     tour/<id>/p/<uid>  {inv, name, at}        Mitspieler (dürfen Scores eintragen)
     tour/<id>/sc/<fid> {j, upd, by}           Scores eines Flights
     users/<uid>/data/turniere {j, upd}         meine Turnierliste (geräteübergreifend) */
(() => {
const VERSION = 'Turnier 1.0';
const A = () => window.BirdieApp;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rcode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
const okCode = c => typeof c === 'string' && /^[a-z0-9]{10,24}$/.test(c);
const sgn = x => x > 0 ? '+' + x : x === 0 ? '±0' : String(x);
const dDE = s => { const [y, m, d] = String(s || '').split('-'); return d ? `${+d}.${+m}.${y}` : '' };
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } };
const lsSet = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)) } catch (e) {} };
const addMin = (t, m) => { const [h, mi] = String(t || '09:00').split(':').map(Number); const x = ((h * 60 + mi + m) % 1440 + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0') };
const TOURN_MODES = ['stroke', 'stable'];

const css = `
.tn-ov{position:fixed;inset:0;z-index:60;background:var(--bg,#f3f5f8);color:var(--ink,#16212c);display:flex;flex-direction:column;opacity:0;transition:opacity .15s}
.tn-ov.on{opacity:1}
.tn-hd{display:flex;align-items:center;gap:6px;padding:calc(8px + env(safe-area-inset-top)) 8px 8px;background:var(--card,#fff);box-shadow:0 1px 0 var(--line,#e3e8ee)}
.tn-hd .t{flex:1;min-width:0}.tn-hd b{display:block;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tn-hd small{display:block;font-size:12px;color:var(--mut)}
.tn-ib{min-width:44px;min-height:44px;border:0;background:none;color:inherit;border-radius:12px;display:grid;place-items:center}
.tn-ib svg{width:22px;height:22px}
.tn-bd{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 14px calc(28px + env(safe-area-inset-bottom))}
.tn-in{max-width:640px;margin:0 auto}
.tn-ov h2{font-size:15px;color:var(--mut);margin:20px 0 8px}
.tn-ov label.f{display:block;font-size:13px;color:var(--mut);font-weight:600;margin:12px 0 4px}
.tn-seg{display:flex;gap:4px;background:light-dark(#e4e9ef,#1c2836);border-radius:14px;padding:4px;margin:4px 0 12px;position:sticky;top:-12px;z-index:2}
.tn-seg button{flex:1;min-height:40px;border:0;border-radius:10px;background:none;font-weight:600;color:var(--mut);font-size:14px}
.tn-seg button[aria-current=true]{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(16,24,40,.1)}
.tn-it{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px 14px;min-height:60px;border-radius:16px;border:0;background:var(--card);box-shadow:var(--sh);color:inherit;margin:8px 0}
.tn-it .tx{flex:1;min-width:0}.tn-it .tx b{display:block}.tn-it .tx span{display:block;color:var(--mut);font-size:14px}
.tn-it:after{content:'›';font-size:22px;color:var(--mut)}
.tn-pl{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:20px;background:light-dark(#eef2f6,#223042);color:var(--mut);white-space:nowrap}
.tn-pl.live{background:light-dark(#e6f4ec,#183326);color:#1f8a55}.tn-pl.fin{background:light-dark(#fff6c2,#3a3510);color:light-dark(#6b5d00,#f6e500)}
.tn-lb{background:var(--card);border-radius:16px;box-shadow:var(--sh);overflow:hidden}
.tn-r{display:flex;align-items:center;gap:10px;width:100%;min-height:56px;padding:8px 12px;border:0;border-top:1px solid var(--line);background:none;color:inherit;text-align:left}
.tn-r:first-child{border-top:0}
.tn-r .tps{width:30px;text-align:center;font-weight:800;font-size:17px;flex:none}
.tn-r .tnm{flex:1;min-width:0}.tn-r .tnm b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tn-r .tnm span{display:block;font-size:13px;color:var(--mut)}
.tn-r .tth{font-size:13px;color:var(--mut);text-align:right;flex:none;min-width:52px}
.tn-r .tsc{font-size:20px;font-weight:800;min-width:48px;text-align:right;flex:none}
.tn-r .tsc small{display:block;font-size:12px;font-weight:600;color:var(--mut)}
.tn-r.p1 .tps{color:#b08d00}.tn-r.p2 .tps{color:#7d8a99}.tn-r.p3 .tps{color:#a4632f}
.tn-r .tsc.u{color:var(--r)}.tn-r .tsc.d{color:#1f8a55}
.tn-fl{background:var(--card);border-radius:16px;box-shadow:var(--sh);padding:12px 14px;margin:10px 0}
.tn-fl .hd{display:flex;align-items:center;gap:8px;margin-bottom:6px}.tn-fl .hd b{flex:1}
.tn-p{display:grid;grid-template-columns:minmax(0,1fr) 72px 98px 40px;gap:6px;align-items:center;margin:6px 0}
.tn-p.tm{grid-template-columns:minmax(0,1fr) 64px 84px 56px 40px}
.tn-p input,.tn-p select{padding:6px 8px}
.tn-x{min-width:40px;min-height:44px;border:0;background:none;color:var(--mut);font-size:18px;border-radius:10px}
.tn-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
.tn-chips .chip{min-height:40px;font-size:14px}
.tn-hole{display:flex;align-items:center;gap:8px;margin:4px 0 10px}
.tn-hole .n{flex:1;text-align:center}.tn-hole .n b{display:block;font-size:28px;line-height:1.1}.tn-hole .n span{font-size:14px;color:var(--mut)}
.tn-hole .btn{min-width:56px;min-height:52px}
.tn-e{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:16px;box-shadow:var(--sh);padding:10px 12px;margin:8px 0}
.tn-e .tnm{flex:1;min-width:0}.tn-e .tnm b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tn-e .tnm span{font-size:13px;color:var(--mut)}
.tn-st{display:flex;align-items:center;gap:6px}
.tn-st button{width:52px;height:52px;border-radius:14px;border:1px solid var(--line);background:light-dark(#f7f9fb,#101924);font-size:24px;font-weight:700;color:inherit}
.tn-st output{min-width:44px;text-align:center;font-size:26px;font-weight:800}
.tn-st output.e{color:var(--mut);font-weight:600}
.tn-xb{min-height:36px;padding:0 10px;border-radius:18px;border:1px solid var(--line);background:none;font-size:13px;font-weight:600;color:var(--mut)}
.tn-xb[aria-pressed=true]{background:var(--r);border-color:var(--r);color:#fff}
.tn-strip{display:flex;gap:4px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}
.tn-strip button{flex:none;width:40px;height:40px;border-radius:10px;border:1px solid var(--line);background:var(--card);font-weight:700;font-size:14px;color:var(--mut)}
.tn-strip button.ok{color:var(--ink);background:light-dark(#e6f4ec,#183326);border-color:transparent}
.tn-strip button[aria-current=true]{border:2px solid var(--b);color:var(--ink)}
.tn-tb{width:100%;border-collapse:collapse;background:var(--card);border-radius:16px;overflow:hidden;box-shadow:var(--sh)}
.tn-tb td,.tn-tb th{padding:9px 8px;text-align:center;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
.tn-tb th{font-size:13px;color:var(--mut);font-weight:600;border-top:0}
.tn-tb tr.sum td{font-weight:800}
.tn-tb .bd{display:inline-block;min-width:28px;border-radius:50%;padding:2px 0}.tn-tb .bd.bi{background:light-dark(#ffe1e3,#4a1c20)}.tn-tb .bd.ea{border-radius:50%;background:#e2414b;color:#fff}.tn-tb .bd.bo{border-radius:4px;background:light-dark(#dfe8f4,#1f3047)}
.tn-msg{padding:10px 12px;border-radius:12px;background:light-dark(#eaf1fa,#1a2c44);margin:10px 0;line-height:1.4}
.tn-msg.err{background:light-dark(#ffe1e3,#4a1c20)}
.tn-mod{position:absolute;inset:0;background:rgba(0,0,0,.45);display:grid;place-items:center;padding:16px;z-index:5}
.tn-mod .box{max-width:400px;width:100%}
.tn-pod{display:flex;gap:8px;align-items:flex-end;margin:6px 0 14px}
.tn-pod div{flex:1;text-align:center;background:var(--card);border-radius:14px;box-shadow:var(--sh);padding:10px 6px}
.tn-pod b{display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tn-pod span{font-size:13px;color:var(--mut)}.tn-pod i{display:block;font-style:normal;font-size:22px;font-weight:800}
.tn-pod .g1{padding-top:22px;border-top:4px solid #d4af37}.tn-pod .g2{border-top:4px solid #a8b3bf}.tn-pod .g3{border-top:4px solid #c07a3c}
.tkic{width:54px;height:54px;flex:none;border-radius:12px;display:grid;place-items:center;background:light-dark(#fff6c2,#3a3510);color:light-dark(#8a7400,#f6e500)}
.tkic svg{width:28px;height:28px}
`;
const IC = {
 back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
 x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'};

/* ===== Zustand ===== */
let ov = null, view = 'home', tab = 'lb', msg = null, modal = null;
let TID = null, T = null, TERR = null, SC = {}, PP = {}, MEMBER = false, unsub = [], COURSE = {}, sel = null, draft = null, found = null, net = true;
const pend = {}, wt = {};
let MY = lsGet('tn-my') || {};      // {id: {n, date, role:'own'|'mit'|'zu', inv?, upd}}
let PJ = lsGet('tn-join');          // offene Einladung {t, j}

const fb = () => A() && A().fb();
const uid = () => { const u = A() && A().user(); return u ? u.uid : null };

/* ===== Meine Turniere (lokal + im Konto) ===== */
let myT = null;
function mySave(id, o) {
 if (id) MY[id] = Object.assign({}, MY[id] || {}, o, {upd: Date.now()});
 lsSet('tn-my', MY);
 clearTimeout(myT); myT = setTimeout(() => { const F = fb(), u = uid(); if (F && u) F.d('users/' + u + '/data/turniere').set({j: JSON.stringify(MY), upd: Date.now()}).catch(() => {}) }, 800);
}
function myDel(id) { MY[id] = {del: 1, upd: Date.now()}; mySave() }
async function mySync() {
 const F = fb(), u = uid(); if (!F || !u) return;
 try {
  const d = await F.d('users/' + u + '/data/turniere').get(); let o = null; try { o = d && JSON.parse(d.j) } catch (e) {}
  let ch = false;
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (okCode(k) && v && (!MY[k] || (v.upd || 0) > (MY[k].upd || 0))) { MY[k] = v; ch = true }
  lsSet('tn-my', MY); if (ch || !o) mySave(); if (ch) render();
 } catch (e) {}
}

/* ===== Turnier laden und beobachten ===== */
function stop() { unsub.forEach(f => { try { f() } catch (e) {} }); unsub = [] }
function watch(id) {
 stop(); TID = id; T = null; TERR = null; SC = {}; PP = {}; MEMBER = false; sel = lsGet('tn-fl-' + id);
 const F = fb(); if (!F) return;
 unsub.push(F.d('tour/' + id).watch(d => {
  if (!d) { T = null; TERR = 'Dieses Turnier gibt es nicht (mehr). Vielleicht wurde es gelöscht.'; render(); return }
  let j = null; try { j = JSON.parse(d.j) } catch (e) {}
  if (!j) { TERR = 'Das Turnier konnte nicht gelesen werden.'; render(); return }
  const first = !T; T = {id, owner: d.owner, fin: !!d.fin, upd: d.upd, d: j}; TERR = null;
  if (!COURSE[j.crs]) A().course(j.crs).then(c => { COURSE[j.crs] = c; render() });
  const role = T.owner === uid() ? 'own' : (MY[id] && MY[id].role) || 'zu';
  if (!MY[id] || MY[id].n !== j.n || MY[id].date !== j.date || MY[id].fin !== T.fin || MY[id].role !== role) mySave(id, {n: j.n, date: j.date, cn: j.cn, fin: T.fin, role});
  if (first) { memberCheck(); if (T.owner === uid()) unsub.push(F.c('tour/' + id + '/p').listen(l => { PP = {}; l.forEach(p => PP[p.id] = p); render() }, () => {})) }
  render();
 }, e => { TERR = e && e.code === 'permission-denied' ? 'Kein Zugriff auf dieses Turnier.' : 'Turnier konnte nicht geladen werden. Bist du online?'; render() }));
 unsub.push(F.c('tour/' + id + '/sc').listen(l => {
  for (const x of l) { if (pend[x.id]) continue; let j = null; try { j = JSON.parse(x.j) } catch (e) {} if (j && j.sc) SC[x.id] = {sc: j.sc, upd: x.upd, by: x.by} }
  render();
 }, () => {}));
}
async function memberCheck() {
 const F = fb(), u = uid(); if (!F || !u || !T) { MEMBER = false; return }
 if (T.owner === u) { MEMBER = true; render(); return }
 if (PJ && PJ.t === T.id) return join();
 try { MEMBER = !!(await F.d('tour/' + T.id + '/p/' + u).get()) } catch (e) { MEMBER = false }
 if (MEMBER && (!MY[T.id] || MY[T.id].role !== 'mit')) mySave(T.id, {role: 'mit'});
 render();
}
async function join() {
 const F = fb(), u = uid(); if (!PJ || !T || PJ.t !== T.id) return;
 if (!u) { render(); return }
 try {
  await F.d('tour/' + T.id + '/p/' + u).set({inv: PJ.j, name: A().name(), at: Date.now()});
  MEMBER = true; mySave(T.id, {role: 'mit', inv: PJ.j}); msg = {t: 'Du bist dabei. Unter „Eintragen“ wählst du deinen Flight.'}; tab = 'ein';
 } catch (e) { msg = {t: 'Die Einladung ist nicht (mehr) gültig. Frag den Veranstalter nach einem neuen Link.', err: 1} }
 PJ = null; localStorage.removeItem('tn-join'); render();
}

/* ===== Wertung (über die Wertung der App) ===== */
function course() { return T && COURSE[T.d.crs] }
function rnd(fl) {
 const d = T.d, c = course(), tees = (d.cs && d.cs.TEES) || (c && c.TEES) || {}, dt = c ? c.tee : Object.keys(tees)[0];
 return {crs: d.crs, ...(d.cs ? {cs: d.cs} : {}), fmt: d.fmt, mode: d.mode, holes: d.holes, date: d.date, allow: d.allow ?? null, ov: {},
  players: fl.players.map(p => ({name: p.name, hi: p.hi, tee: tees[p.tee] ? p.tee : dt, team: p.team || 'A'})), sc: (SC[fl.id] && SC[fl.id].sc) || {}, st: {}};
}
const CAL = {};
function calc(fl) {
 const r = rnd(fl), key = JSON.stringify([r.players, r.sc, r.holes, r.fmt, r.mode, !!course()]);
 if (CAL[fl.id] && CAL[fl.id].key === key) return CAL[fl.id].v;
 let v = null; try { v = A().calc(r) } catch (e) { v = null }
 CAL[fl.id] = {key, v}; return v;
}
const team = () => { const f = A().F[T.d.fmt]; return !!(f && f.ts) };
function metric(t, mode, isNet) { return mode === 'stable' ? (isNet ? t.pts : t.gp) : (isNet ? t.ntp : t.tp) }
function board() {
 const rows = [], mode = T.d.mode;
 T.d.flights.forEach((fl, fi) => {
  const c = calc(fl); if (!c) return;
  c.sides.forEach(sd => {
   const tm = sd.ek.length > 1 || sd.k[0] === 't', ent = c.ents.find(e => e.k === sd.k);
   rows.push({fid: fl.id, fi, time: fl.time, sh: fl.sh, k: sd.k, name: tm ? sd.sub : sd.name, sub: tm ? '' : '', ph: ent ? ent.ph : null, t: sd.t, tb: sd.tb, N: c.N, nr: mode === 'stroke' && sd.t.gx > 0});
  });
 });
 const better = mode === 'stable' ? (a, b) => b - a : (a, b) => a - b;
 const cmp = (a, b) => {
  const sa = a.t.thru > 0 && !a.nr, sb = b.t.thru > 0 && !b.nr;
  if (sa !== sb) return sa ? -1 : 1;
  if (!sa) return (b.t.thru - a.t.thru) || String(a.time).localeCompare(String(b.time)) || a.fi - b.fi;
  const d = better(metric(a.t, mode, net), metric(b.t, mode, net)); if (d) return d;
  if (a.t.thru === a.N && b.t.thru === b.N) for (let i = 0; i < a.tb.length; i++) { const e = better(metric(a.tb[i], mode, net), metric(b.tb[i], mode, net)); if (e) return e }
  return b.t.thru - a.t.thru;
 };
 rows.sort(cmp);
 let pos = 0;
 rows.forEach((r, i) => { if (!(r.t.thru > 0) || r.nr) { r.pos = null; return } if (i === 0 || cmp(rows[i - 1], r) !== 0 || !rows[i - 1].pos) pos = i + 1; r.pos = pos });
 return rows;
}
function scoreTxt(r, mode) {
 if (!r.t.thru) return {v: '–', s: ''};
 if (r.nr) return {v: 'NR', s: 'Strich'};
 if (mode === 'stable') return {v: net ? r.t.pts : r.t.gp, s: 'Punkte'};
 const rel = net ? r.t.ntp : r.t.tp, tot = net ? r.t.net : r.t.g;
 return {v: sgn(rel), s: r.t.thru === r.N ? String(tot) : '', c: rel < 0 ? 'd' : rel > 0 ? 'u' : ''};
}
function thruTxt(r) { return r.t.thru === r.N ? 'fertig' : r.t.thru ? 'nach ' + r.t.thru : (T.d.shot ? 'Tee ' + r.sh : r.time || '') }

/* ===== Ansichten ===== */
function head(t, s, back) {
 return `<div class="tn-hd">${back ? `<button class="tn-ib" data-tg="${back}" aria-label="Zurück">${IC.back}</button>` : '<span style="width:6px"></span>'}<div class="t"><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div><button class="tn-ib" data-ta="close" aria-label="Schließen">${IC.x}</button></div>`;
}
function msgHtml() { return msg ? `<div class="tn-msg${msg.err ? ' err' : ''}" role="status">${esc(msg.t)}</div>` : '' }
function status(fin, date) { return fin ? '<span class="tn-pl fin">Endergebnis</span>' : date && date > A().today() ? '<span class="tn-pl">geplant</span>' : '<span class="tn-pl live">live</span>' }

function vHome() {
 const ready = !!fb(), u = uid();
 const list = Object.entries(MY).filter(([k, v]) => okCode(k) && v && !v.del && v.n).sort((a, b) => String(b[1].date).localeCompare(String(a[1].date)));
 const ROLE = {own: 'Veranstalter', mit: 'Mitspieler', zu: 'Zuschauer'};
 let h = head('Turniere', 'Live-Scorekarten und Leaderboard', null) + `<div class="tn-bd"><div class="tn-in">${msgHtml()}`;
 if (!window.FB_CONFIG) h += `<div class="tn-msg">Turniere brauchen die Online-Anmeldung, die hier noch nicht eingerichtet ist.</div>`;
 else if (!ready) h += `<p class="mut">Verbindung wird aufgebaut …</p>`;
 else if (!u) h += `<div class="tn-msg">Zum Anlegen eines Turniers bitte zuerst anmelden. Zuschauen geht auch ohne Konto über den Link.</div><button class="btn p" style="width:100%" data-ta="login">Anmelden</button>`;
 else h += `<button class="btn p big" style="width:100%" data-ta="new">Neues Turnier anlegen</button>`;
 h += `<h2>Meine Turniere</h2>` + (list.length ? list.map(([k, v]) => `<button class="tn-it" data-ta="open" data-v="${k}"><span class="tx"><b>${esc(v.n)}</b><span>${esc(dDE(v.date))}${v.cn ? ' · ' + esc(v.cn) : ''} · ${ROLE[v.role] || 'Zuschauer'}</span></span>${status(v.fin, v.date)}</button>`).join('')
  : '<p class="mut">Noch keine Turniere. Leg eines an oder öffne einen Link, den du bekommen hast.</p>');
 h += `<h2>Link oder Code öffnen</h2><div class="row" style="flex-wrap:nowrap"><input data-tf="code" placeholder="Turnier-Link einfügen" autocomplete="off" aria-label="Turnier-Link oder Code"><button class="btn" data-ta="code">Öffnen</button></div>
 <p class="fine" style="margin-top:18px">So geht's: Du legst das Turnier mit Flights an und schickst zwei Links. Mit dem Mitspieler-Link tragen die Flights ihre Schläge selbst ein, mit dem Zuschauer-Link sehen alle das Leaderboard live, auch ohne Konto.</p><p class="fine">${VERSION}</p></div></div>`;
 return h;
}

/* ----- Turnier anlegen / bearbeiten ----- */
function fmts() { return Object.entries(A().F).filter(([k, f]) => TOURN_MODES.some(m => f.modes[m])) }
function newDraft() {
 const c = A().crsNow();
 return {n: '', date: A().today(), crs: c.id, cn: c.n, fmt: 'stable', mode: 'stable', hsel: '18', t0: '09:00', iv: 10, shot: false,
  flights: [{id: 'f1', time: '09:00', sh: 1, players: [{name: A().name(), hi: A().hi(), tee: '', team: 'A'}]}]};
}
function editDraft() {
 const d = JSON.parse(JSON.stringify(T.d)); const N = course() ? course().N : 18;
 d.hsel = d.holes.length === N ? '18' : d.holes[0] === 1 ? 'f' : 'b'; d.edit = T.id; return d;
}
function dTeam(f, i) { return f.ts === 4 ? 'A' : i < 2 ? 'A' : 'B' }
function relayout(d) {
 const c = COURSE[d.crs], N = c ? (d.hsel === '18' ? c.N : 9) : 18, off = d.hsel === 'b' ? 9 : 0;
 d.flights.forEach((fl, i) => { fl.time = d.shot ? d.t0 : addMin(d.t0, i * (+d.iv || 10)); fl.sh = d.shot ? (i % N) + 1 + off : (d.hsel === 'b' ? 10 : 1) });
}
function teeOpts(c, v) { if (!c) return ''; return Object.entries(c.TEES).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(t.c)}${t.name && !/standard/i.test(t.name) ? ' ' + esc(t.name.replace(/ (Championship|Standard)$/, '')) : ''}</option>`).join('') }
function vEdit() {
 const d = draft, c = COURSE[d.crs], f = A().F[d.fmt], tm = !!(f && f.ts && f.ts === 2);
 if (c) d.flights.forEach(fl => fl.players.forEach(p => { if (!c.TEES[p.tee]) p.tee = c.tee }));
 const modes = Object.keys(f.modes).filter(m => TOURN_MODES.includes(m));
 const used = new Set(d.flights.flatMap(fl => fl.players.map(p => String(p.name).trim().toLowerCase())));
 const quick = [{name: A().name(), hi: A().hi()}, ...A().friends(), ...A().mates()].filter((p, i, a) => p.name && !used.has(p.name.toLowerCase()) && a.findIndex(x => x.name.toLowerCase() === p.name.toLowerCase()) === i).slice(0, 14);
 let h = head(d.edit ? 'Turnier bearbeiten' : 'Neues Turnier', d.edit ? d.n : '', d.edit ? 'tour' : 'home') + `<div class="tn-bd"><div class="tn-in">${msgHtml()}
 <label class="f" for="tn-n">Name</label><input id="tn-n" data-td="n" value="${esc(d.n)}" placeholder="z. B. Freitagsturnier" maxlength="60">
 <div class="row" style="flex-wrap:nowrap"><div class="sp"><label class="f" for="tn-d">Datum</label><input id="tn-d" type="date" data-td="date" value="${esc(d.date)}"></div>
 <div class="sp"><label class="f" for="tn-t">Erster Start</label><input id="tn-t" type="time" data-td="t0" data-re="1" value="${esc(d.t0)}"></div></div>
 <label class="f">Platz</label><div class="row" style="flex-wrap:nowrap"><div class="sp"><b>${esc(d.cn)}</b>${c ? `<div class="fine">Par ${c.par}${c.N < 18 ? ' · 9 Loch' : ''}${c.noCR ? ' · ohne Course Rating' : ''}</div>` : '<div class="fine">lädt …</div>'}</div>${d.edit ? '' : '<button class="btn" data-ta="crs">Ändern</button>'}</div>
 ${found ? `<input data-tf="cq" placeholder="Platz oder Ort suchen" autocomplete="off" aria-label="Platz suchen" style="margin-top:8px"><div id="tn-cr">${foundHtml()}</div>` : ''}
 ${c && c.N === 18 && !d.edit ? `<label class="f">Löcher</label><div class="tn-chips">${[['18', '18 Loch'], ['f', 'Loch 1–9'], ['b', 'Loch 10–18']].map(([k, l]) => `<button class="chip" data-ta="hsel" data-v="${k}" aria-pressed="${d.hsel === k}">${l}</button>`).join('')}</div>` : ''}
 <label class="f" for="tn-f">Spielform</label><select id="tn-f" data-td="fmt">${fmts().map(([k, x]) => `<option value="${k}"${k === d.fmt ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select>
 ${modes.length > 1 ? `<label class="f">Wertung</label><div class="tn-chips">${modes.map(m => `<button class="chip" data-ta="mode" data-v="${m}" aria-pressed="${d.mode === m}">${A().MODE[m]}</button>`).join('')}</div>` : ''}
 <p class="fine">${esc(f.d)}. Vorgabe wird automatisch aus Handicap, Abschlag und Platz berechnet, Brutto und Netto werden beide gewertet.</p>
 <h2>Flights</h2>
 <div class="row"><label class="row" style="gap:8px;min-height:44px"><input type="checkbox" data-td="shot" data-re="1" style="width:22px;min-height:22px"${d.shot ? ' checked' : ''}>Kanonenstart</label><span class="sp"></span>${d.shot ? '' : `<label class="fine" for="tn-iv">Abstand</label><select id="tn-iv" data-td="iv" data-re="1" style="width:96px">${[7, 8, 9, 10, 12, 15].map(m => `<option value="${m}"${+d.iv === m ? ' selected' : ''}>${m} Min.</option>`).join('')}</select>`}</div>
 ${quick.length ? `<div class="fine" style="margin-top:8px">Schnell hinzufügen (in den nächsten freien Flight):</div><div class="tn-chips">${quick.map((p, i) => `<button class="chip" data-ta="qadd" data-v="${i}">+ ${esc(p.name)}</button>`).join('')}</div>` : ''}`;
 d._quick = quick;
 h += d.flights.map((fl, fi) => `<div class="tn-fl"><div class="hd"><b>Flight ${fi + 1}</b><input type="time" data-tfl="${fi}" data-k="time" value="${esc(fl.time)}" style="width:108px" aria-label="Startzeit Flight ${fi + 1}">
  <select data-tfl="${fi}" data-k="sh" style="width:92px" aria-label="Starttee">${(T && d.edit ? T.d.holes : holesOf(d)).map(n => `<option value="${n}"${+fl.sh === n ? ' selected' : ''}>Tee ${n}</option>`).join('')}</select>
  ${d.flights.length > 1 ? `<button class="tn-x" data-ta="fdel" data-v="${fi}" aria-label="Flight ${fi + 1} löschen">✕</button>` : ''}</div>
  ${fl.players.map((p, pi) => `<div class="tn-p${tm ? ' tm' : ''}"><input data-tp="${fi}.${pi}" data-k="name" value="${esc(p.name)}" placeholder="Name" maxlength="40" aria-label="Name"><input data-tp="${fi}.${pi}" data-k="hi" value="${esc(p.hi)}" placeholder="HCP" inputmode="decimal" aria-label="Handicap"><select data-tp="${fi}.${pi}" data-k="tee" aria-label="Abschlag">${teeOpts(c, p.tee)}</select>${tm ? `<select data-tp="${fi}.${pi}" data-k="team" aria-label="Team"><option${p.team !== 'B' ? ' selected' : ''}>A</option><option${p.team === 'B' ? ' selected' : ''}>B</option></select>` : ''}<button class="tn-x" data-ta="pdel" data-v="${fi}.${pi}" aria-label="Spieler entfernen">✕</button></div>`).join('')}
  ${fl.players.length < f.max ? `<button class="btn" data-ta="padd" data-v="${fi}" style="margin-top:4px">+ Spieler</button>` : ''}</div>`).join('');
 h += `<button class="btn" style="width:100%" data-ta="fadd">+ Flight</button>
 <p id="tn-err" class="fine" style="color:var(--r)" aria-live="polite"></p>
 <button class="btn p big" style="width:100%" data-ta="save">${d.edit ? 'Änderungen speichern' : 'Turnier anlegen'}</button>
 ${d.edit ? '<p class="fine">Hinweis: Spieler mit eingetragenen Schlägen bitte nicht zwischen Flights verschieben, sonst passen die Scores nicht mehr.</p>' : ''}</div></div>`;
 return h;
}
function holesOf(d) { const c = COURSE[d.crs], N = c ? c.N : 18; return d.hsel === '18' || N < 18 ? Array.from({length: N}, (_, i) => i + 1) : d.hsel === 'f' ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [10, 11, 12, 13, 14, 15, 16, 17, 18] }
function foundHtml() {
 if (!found || !found.list) return '<p class="fine">Suche …</p>';
 return found.list.length ? found.list.map(c => `<button class="tn-it" data-ta="crsset" data-v="${esc(c.id)}" data-n="${esc(c.n)}"><span class="tx"><b>${esc(c.n)}</b><span>${esc(c.city)}</span></span></button>`).join('') : '<p class="fine">Kein Platz gefunden.</p>';
}
function check(d) {
 const f = A().F[d.fmt];
 if (!String(d.n).trim()) return 'Bitte einen Namen für das Turnier eingeben.';
 if (!COURSE[d.crs]) return 'Platzdaten werden noch geladen, bitte kurz warten.';
 for (let i = 0; i < d.flights.length; i++) {
  const fl = d.flights[i];
  if (fl.players.length < f.min) return `Flight ${i + 1}: ${f.n} braucht mindestens ${f.min} Spieler.`;
  if (fl.players.some(p => !String(p.name).trim())) return `Flight ${i + 1}: bitte alle Namen eintragen.`;
  if (fl.players.some(p => String(p.hi).trim() !== '' && A().pHI(p.hi) == null)) return `Flight ${i + 1}: Handicap als Zahl eintragen, z. B. 18,4 (leer = 54).`;
  if (f.ts === 2) { const a = fl.players.filter(p => p.team !== 'B').length, b = fl.players.length - a; if (a > 2 || b > 2 || (f.ball === 'team' && (a === 1 || b === 1) && fl.players.length > 2)) return `Flight ${i + 1}: in jedem Team bitte 2 Spieler.` }
 }
 return '';
}
async function saveDraft() {
 const d = draft, m = check(d), e = ov.querySelector('#tn-err');
 if (m) { if (e) e.textContent = m; return }
 const F = fb(), u = uid(); if (!F || !u) { if (e) e.textContent = 'Bitte zuerst anmelden.'; return }
 const c = COURSE[d.crs], holes = d.edit ? T.d.holes : holesOf(d);
 const o = {v: 1, n: String(d.n).trim().slice(0, 60), date: d.date, crs: d.crs, cn: d.cn, ...(c.cs ? {cs: c.cs} : {}), fmt: d.fmt, mode: d.mode, holes, allow: d.allow ?? null, t0: d.t0, iv: +d.iv || 10, shot: !!d.shot,
  flights: d.flights.map(fl => ({id: fl.id, time: fl.time, sh: +fl.sh || holes[0], players: fl.players.map(p => ({name: String(p.name).trim().slice(0, 40), hi: String(p.hi ?? '').trim(), tee: p.tee, ...(A().F[d.fmt].ts ? {team: A().F[d.fmt].ts === 4 ? 'A' : (p.team === 'B' ? 'B' : 'A')} : {})}))}))};
 if (d.edit && T.d.cs) o.cs = T.d.cs;
 const btn = ov.querySelector('[data-ta=save]'); if (btn) { btn.disabled = true; btn.textContent = 'Wird gespeichert …' }
 try {
  if (d.edit) {
   await F.d('tour/' + T.id).set({owner: T.owner, j: JSON.stringify(o), upd: Date.now(), fin: T.fin});
   draft = null; view = 'tour'; tab = 'fl'; msg = {t: 'Gespeichert.'};
  } else {
   const id = rcode(), inv = rcode();
   await F.d('tour/' + id).set({owner: u, j: JSON.stringify(o), upd: Date.now(), fin: false});
   await F.d('tourkey/' + id).set({owner: u, inv});
   mySave(id, {n: o.n, date: o.date, cn: o.cn, role: 'own', inv, fin: false});
   draft = null; view = 'tour'; tab = 'teilen'; msg = {t: 'Turnier angelegt. Schick jetzt die Links an die Spieler.'}; go(id); return;
  }
 } catch (err) { if (btn) { btn.disabled = false; btn.textContent = 'Nochmal versuchen' } if (e) e.textContent = 'Speichern hat nicht geklappt (' + (err && err.code || err) + '). Bist du online?'; return }
 render();
}

/* ----- Turnier-Ansicht ----- */
function vTour() {
 if (TERR) return head('Turnier', '', 'home') + `<div class="tn-bd"><div class="tn-in"><div class="tn-msg err">${esc(TERR)}</div>${MY[TID] ? '<button class="btn" data-ta="forget">Aus meiner Liste entfernen</button>' : ''}</div></div>`;
 if (!T) return head('Turnier', 'lädt …', 'home') + `<div class="tn-bd"><div class="tn-in"><p class="mut">${fb() ? 'Wird geladen …' : 'Verbindung wird aufgebaut …'}</p></div></div>`;
 const d = T.d, f = A().F[d.fmt], own = T.owner === uid(), can = (own || MEMBER) && !T.fin;
 const tabs = [['lb', 'Leaderboard'], ...(can ? [['ein', 'Eintragen']] : []), ['fl', 'Flights'], ['teilen', own ? 'Teilen' : 'Info']];
 if (!tabs.some(x => x[0] === tab)) tab = 'lb';
 let h = head(d.n, `${dDE(d.date)} · ${d.cn} · ${f ? f.n : ''}${f && Object.keys(f.modes).length > 1 ? ' · ' + A().MODE[d.mode] : ''}`, 'home') + `<div class="tn-bd"><div class="tn-in">`;
 h += `<div class="tn-seg" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-ta="tab" data-v="${k}" aria-current="${tab === k}">${l}</button>`).join('')}</div>` + msgHtml();
 if (PJ && PJ.t === T.id && !uid()) h += `<div class="tn-msg">Du wurdest zum Mitspielen eingeladen. Melde dich an, dann kannst du für deinen Flight eintragen.</div><button class="btn p" style="width:100%" data-ta="login">Anmelden</button>`;
 if (!course()) return h + '<p class="mut">Platzdaten werden geladen …</p></div></div>';
 if (tab === 'lb') h += vBoard(); else if (tab === 'ein') h += vEnter(); else if (tab === 'fl') h += vFlights(own); else h += vShare(own);
 return h + '</div></div>';
}
function vBoard() {
 const rows = board(), mode = T.d.mode, started = rows.some(r => r.t.thru);
 let h = `<div class="row" style="margin-bottom:8px">${T.fin ? '<span class="tn-pl fin">Endergebnis</span>' : started ? '<span class="tn-pl live">live</span>' : '<span class="tn-pl">noch nicht gestartet</span>'}<span class="sp"></span><div class="tn-chips" style="margin:0"><button class="chip" data-ta="net" data-v="1" aria-pressed="${net}">Netto</button><button class="chip" data-ta="net" data-v="0" aria-pressed="${!net}">Brutto</button></div></div>`;
 if (T.fin) { const top = rows.filter(r => r.pos && r.pos <= 3).slice(0, 3); if (top.length) { const ord = [top[1], top[0], top[2]]; h += `<div class="tn-pod">${ord.map(r => r ? `<div class="g${r.pos}"><i>${r.pos}.</i><b>${esc(r.name)}</b><span>${scoreTxt(r, mode).v}${mode === 'stable' ? ' P.' : ''}</span></div>` : '<div style="visibility:hidden"></div>').join('')}</div>` } }
 h += `<div class="tn-lb">${rows.map(r => { const s = scoreTxt(r, mode); return `<button class="tn-r${r.pos && r.pos <= 3 && started ? ' p' + r.pos : ''}" data-ta="side" data-v="${r.fid}" data-k="${r.k}"><span class="tps">${r.pos ? r.pos : ''}</span><span class="tnm"><b>${esc(r.name)}</b><span>Flight ${r.fi + 1}${net && r.ph != null ? ' · Vorgabe ' + r.ph : ''}</span></span><span class="tth">${esc(thruTxt(r))}</span><span class="tsc ${s.c || ''}">${esc(s.v)}${s.s ? `<small>${esc(s.s)}</small>` : ''}</span></button>` }).join('')}</div>`;
 h += `<p class="fine">${mode === 'stable' ? 'Stableford-Punkte' : 'Schläge über/unter Par'}${net ? ' netto (mit Vorgabe)' : ' brutto'}. Bei Gleichstand nach 18 Loch entscheiden die letzten 9, 6, 3 und 1 Loch.${mode === 'stroke' ? ' NR = Loch mit Strich, im Zählspiel ohne Ergebnis.' : ''}</p>`;
 return h;
}
function vSide() {
 if (!T || !course()) return vTour();
 const fl = T.d.flights.find(x => x.id === sel2.fid), c = fl && calc(fl); if (!c) { view = 'tour'; return vTour() }
 const sd = c.sides.find(s => s.k === sel2.k) || c.sides[0], tm = sd.ek.length > 1 || sd.k[0] === 't', mode = T.d.mode;
 const ents = sd.ek.map(k => c.ents.find(e => e.k === k)).filter(Boolean), ent = c.ents.find(e => e.k === sd.k), sc = (SC[fl.id] && SC[fl.id].sc) || {};
 const bd = (g, par) => g == null ? '' : g - par <= -2 ? 'ea' : g - par === -1 ? 'bi' : g - par >= 2 ? 'bo' : '';
 let h = head(tm ? sd.sub : sd.name, `Flight ${T.d.flights.indexOf(fl) + 1} · ${fl.time}${ent ? ' · Vorgabe ' + ent.ph : ''}`, 'tour') + `<div class="tn-bd"><div class="tn-in">`;
 const sub = sd.ek.length > 1 && sd.k[0] === 't' && !c.ents.find(e => e.k === sd.k);
 h += `<table class="tn-tb"><thead><tr><th>Loch</th><th>Par</th>${sub ? ents.map(e => `<th>${esc(e.name)}</th>`).join('') : ''}<th>${sub ? 'Bester' : 'Schläge'}</th><th>${mode === 'stable' ? 'Punkte' : 'Netto'}</th></tr></thead><tbody>`;
 let row = (lab, rr, sum) => `<tr class="${sum ? 'sum' : ''}">${rr}</tr>`;
 c.hs.forEach((n, i) => { const hh = sd.hole[i], par = c.pars[i];
  h += row('', `<td>${n}</td><td>${par}</td>${sub ? ents.map(e => { const g = (sc[e.k] || [])[i]; return `<td>${g == null ? '' : g === 0 ? '✕' : `<span class="bd ${bd(g, par)}">${g}</span>`}</td>` }).join('') : ''}<td>${!hh.done ? '' : hh.x ? '✕' : `<span class="bd ${bd(hh.g, par)}">${hh.g}</span>`}</td><td>${!hh.done ? '' : mode === 'stable' ? (net ? hh.pts : hh.gp) : hh.x ? '–' : hh.net}</td>`) });
 const t = sd.t; h += row('', `<td>Σ</td><td>${c.par}</td>${sub ? ents.map(() => '<td></td>').join('') : ''}<td>${t.thru ? t.g : ''}</td><td>${t.thru ? (mode === 'stable' ? (net ? t.pts : t.gp) : t.net) : ''}</td>`, 1);
 h += `</tbody></table>`;
 if (uid() && T.fin !== undefined) h += `<button class="btn" style="width:100%;margin-top:12px" data-ta="imp" data-v="${fl.id}">${lsGet('tn-imp-' + T.id + fl.id) ? 'Schon in deinen Runden gespeichert' : 'Diesen Flight in meine Runden übernehmen'}</button><p class="fine">Damit zählt die Runde auch in deiner Statistik und im Verlauf.</p>`;
 return h + '</div></div>';
}
let sel2 = {};
function myFlight() { return T.d.flights.find(x => x.id === sel) || null }
function vEnter() {
 const fl = myFlight();
 if (!fl) return `<p>Für welchen Flight trägst du ein?</p>${T.d.flights.map((x, i) => `<button class="tn-it" data-ta="pick" data-v="${x.id}"><span class="tx"><b>Flight ${i + 1} · ${esc(T.d.shot ? 'Tee ' + x.sh : x.time)}</b><span>${x.players.map(p => esc(p.name)).join(', ')}</span></span></button>`).join('')}<p class="fine">Pro Flight sollte nur eine Person eintragen (der Zähler). Alle anderen sehen die Schläge sofort im Leaderboard.</p>`;
 const c = calc(fl); if (!c) return '<p class="mut">Wertung nicht möglich.</p>';
 const N = c.N, sc = (SC[fl.id] && SC[fl.id].sc) || {}, ord = rot(c.hs, fl.sh);
 if (fl.at == null) { const first = ord.findIndex(i => c.ents.some(e => (sc[e.k] || [])[i] == null)); fl.at = first < 0 ? 0 : first }
 const pos = Math.max(0, Math.min(ord.length - 1, fl.at)), i = ord[pos], n = c.hs[i], par = c.pars[i], si = (course().H[n - 1] || {}).si;
 const done = j => c.ents.every(e => (sc[e.k] || [])[j] != null);
 let h = `<div class="row" style="margin-bottom:6px"><b class="sp">Flight ${T.d.flights.indexOf(fl) + 1}</b><button class="btn" data-ta="pick" data-v="">Flight wechseln</button></div>`;
 h += `<div class="tn-strip" id="tn-strip">${ord.map((j, p) => `<button data-ta="at" data-v="${p}" class="${done(j) ? 'ok' : ''}" aria-current="${p === pos}" aria-label="Loch ${c.hs[j]}">${c.hs[j]}</button>`).join('')}</div>`;
 h += `<div class="tn-hole"><button class="btn" data-ta="at" data-v="${pos - 1}" ${pos === 0 ? 'disabled' : ''} aria-label="Vorheriges Loch">${IC.back}</button><div class="n"><b>Loch ${n}</b><span>Par ${par}${si ? ' · HCP ' + si : ''}</span></div><button class="btn" data-ta="at" data-v="${pos + 1}" ${pos === N - 1 ? 'disabled' : ''} aria-label="Nächstes Loch" style="transform:scaleX(-1)">${IC.back}</button></div>`;
 h += c.ents.map(e => { const g = (sc[e.k] || [])[i], s = e.s[i]; const dots = s > 0 ? '•'.repeat(Math.min(s, 4)) : s < 0 ? '−' + (-s) : '';
  return `<div class="tn-e"><div class="tnm"><b>${esc(e.name)}</b><span>${esc(e.sub || '')}${dots ? ' · Vorgabe ' + dots : ''}</span><div style="margin-top:6px"><button class="tn-xb" data-ta="x" data-k="${e.k}" aria-pressed="${g === 0}">Strich</button></div></div>
  <div class="tn-st"><button data-ta="sc" data-k="${e.k}" data-v="-1" aria-label="Ein Schlag weniger">−</button><output class="${g == null ? 'e' : ''}">${g == null ? par : g === 0 ? '✕' : g}</output><button data-ta="sc" data-k="${e.k}" data-v="1" aria-label="Ein Schlag mehr">+</button></div></div>` }).join('');
 const allE = c.ents.every(e => (sc[e.k] || [])[i] != null);
 h += pos < N - 1 ? `<button class="btn p big" style="width:100%;margin-top:6px" data-ta="at" data-fill="1" data-v="${pos + 1}">${allE ? 'Weiter zu Loch ' + c.hs[ord[pos + 1]] : 'Par für alle leeren, weiter'}</button>` : `<button class="btn p big" style="width:100%;margin-top:6px" data-ta="tab" data-v="lb">Zum Leaderboard</button>`;
 h += `<p class="fine">Grau = noch nicht eingetragen (es steht Par). Tippen auf + oder − trägt ein. Strich = Loch nicht beendet.${pend[fl.id] ? ' · wird gespeichert …' : ''}</p>`;
 return h;
}
function rot(hs, sh) { const ix = hs.map((_, i) => i), k = Math.max(0, hs.indexOf(+sh)); return [...ix.slice(k), ...ix.slice(0, k)] }
function setSc(fl, k, i, v) {
 const cur = SC[fl.id] || (SC[fl.id] = {sc: {}}); const sc = cur.sc;
 const a = (sc[k] = Array.isArray(sc[k]) ? sc[k].slice() : []); while (a.length <= i) a.push(null); a[i] = v; cur.sc = sc;
 pend[fl.id] = true; clearTimeout(wt[fl.id]);
 wt[fl.id] = setTimeout(() => { const F = fb(); if (!F || !T) return; F.d('tour/' + T.id + '/sc/' + fl.id).set({j: JSON.stringify({sc: SC[fl.id].sc}), upd: Date.now(), by: uid()}).then(() => { pend[fl.id] = false; render() }, e => { pend[fl.id] = false; msg = {t: 'Speichern nicht erlaubt (' + (e && e.code || e) + '). Ist das Turnier schon abgeschlossen?', err: 1}; render() }) }, 500);
}
function vFlights(own) {
 const d = T.d;
 let h = d.flights.map((fl, i) => `<div class="tn-fl"><div class="hd"><b>Flight ${i + 1}</b><span class="tn-pl">${esc(d.shot ? 'Tee ' + fl.sh + ' · ' + fl.time : fl.time + (fl.sh !== d.holes[0] ? ' · Tee ' + fl.sh : ''))}</span></div>${fl.players.map(p => `<div class="row" style="min-height:36px"><span class="sp">${esc(p.name)}${p.team && team() && A().F[d.fmt].ts === 2 ? ' <span class="fine">Team ' + esc(p.team) + '</span>' : ''}</span><span class="fine">HCP ${esc(p.hi || '54')} · ${esc((course().TEES[p.tee] || {}).c || '')}</span></div>`).join('')}</div>`).join('');
 if (own) {
  const ps = Object.values(PP);
  h += `<h2>Angemeldete Mitspieler (${ps.length})</h2>${ps.length ? '<p>' + ps.map(p => esc(p.name)).join(', ') + '</p>' : '<p class="fine">Noch niemand über den Mitspieler-Link beigetreten.</p>'}`;
  h += `<h2>Veranstalter</h2>${T.fin ? '' : '<button class="btn" style="width:100%;margin:4px 0" data-ta="edit">Turnier bearbeiten</button>'}
  <button class="btn ${T.fin ? '' : 'p'}" style="width:100%;margin:4px 0" data-ta="fin">${T.fin ? 'Turnier wieder öffnen' : 'Turnier abschließen (Endergebnis)'}</button>
  <button class="btn" style="width:100%;margin:4px 0;color:var(--r)" data-ta="del">Turnier löschen</button>`;
 } else if (MY[T.id]) h += `<button class="btn" style="width:100%;margin-top:14px" data-ta="forget">Aus meiner Liste entfernen</button>`;
 return h;
}
function link(inv) { return location.origin + location.pathname + '?t=' + T.id + (inv ? '&j=' + inv : '') }
function vShare(own) {
 const inv = MY[T.id] && MY[T.id].inv, f = A().F[T.d.fmt];
 let h = '';
 if (own || inv) h += `<h2>Mitspieler-Link</h2><p class="fine">Wer diesen Link öffnet und angemeldet ist, darf Schläge eintragen. Am besten an die Zähler der Flights schicken.</p><div class="row" style="flex-wrap:nowrap"><input readonly value="${esc(link(inv))}" aria-label="Mitspieler-Link"><button class="btn p" data-ta="share" data-v="j">Teilen</button></div>`;
 h += `<h2>Zuschauer-Link</h2><p class="fine">Nur ansehen, live, auch ohne Konto. Für alle anderen, z. B. die Club-Gruppe.</p><div class="row" style="flex-wrap:nowrap"><input readonly value="${esc(link())}" aria-label="Zuschauer-Link"><button class="btn${own || inv ? '' : ' p'}" data-ta="share" data-v="z">Teilen</button></div>`;
 h += `<h2>Turnier</h2><div class="tn-fl"><div class="row"><span class="sp">Platz</span><b>${esc(T.d.cn)}</b></div><div class="row"><span class="sp">Löcher</span><b>${T.d.holes.length === course().N ? T.d.holes.length + ' Loch' : 'Loch ' + T.d.holes[0] + '–' + T.d.holes[T.d.holes.length - 1]}</b></div><div class="row"><span class="sp">Spielform</span><b>${esc(f ? f.n : '')}</b></div><div class="row"><span class="sp">Wertung</span><b>${A().MODE[T.d.mode]}, brutto und netto</b></div><div class="row"><span class="sp">Start</span><b>${T.d.shot ? 'Kanonenstart ' + esc(T.d.t0) : esc(T.d.flights[0].time) + ', alle ' + T.d.iv + ' Min.'}</b></div><div class="row"><span class="sp">Flights</span><b>${T.d.flights.length} · ${T.d.flights.reduce((a, x) => a + x.players.length, 0)} Spieler</b></div></div>`;
 return h;
}

/* ===== Rahmen ===== */
function render(keep) {
 if (!ov) return;
 const bd0 = ov.querySelector('.tn-bd'), y = bd0 ? bd0.scrollTop : 0, same = render.last === view + tab;
 const act = document.activeElement; if (act && ov.contains(act) && act.matches('input:not([readonly]):not([type=checkbox]),select') && !keep) { render.dirty = true; return }
 ov.innerHTML = (view === 'edit' && draft ? vEdit() : view === 'tour' ? vTour() : view === 'side' ? vSide() : vHome()) + (modal ? `<div class="tn-mod"><div class="box" role="dialog" aria-modal="true"><p>${esc(modal.t)}</p><div class="row"><span class="sp"></span><button class="btn" data-ta="m0">Abbrechen</button><button class="btn p" data-ta="m1">${esc(modal.yes)}</button></div></div></div>` : '');
 const bd = ov.querySelector('.tn-bd'); if (bd && same) bd.scrollTop = y;
 render.last = view + tab;
 const st = ov.querySelector('#tn-strip'), c = st && st.querySelector('[aria-current=true]'); if (c) st.scrollLeft = c.offsetLeft - st.clientWidth / 2 + c.offsetWidth / 2;
}
function ask(t, yes, fn) { modal = {t, yes, fn}; render(true) }
function go(id) { TID = id; view = 'tour'; watch(id); setUrl(id); render(true) }
function setUrl(id) { try { const u = new URL(location.href); if (id) u.searchParams.set('t', id); else u.searchParams.delete('t'); u.searchParams.delete('j'); history.replaceState(history.state, '', u.pathname + u.search + u.hash) } catch (e) {} }

function open(id) {
 if (!ov) {
  if (!document.getElementById('tn-css')) { const s = document.createElement('style'); s.id = 'tn-css'; s.textContent = css; document.head.appendChild(s) }
  ov = document.createElement('div'); ov.className = 'tn-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Turniere');
  document.body.appendChild(ov); requestAnimationFrame(() => ov && ov.classList.add('on'));
  ov.addEventListener('click', onClick); ov.addEventListener('input', onInput); ov.addEventListener('change', onChange);
  ov.addEventListener('focusout', () => setTimeout(() => { if (render.dirty && ov && !ov.contains(document.activeElement)) { render.dirty = false; render() } }, 0));
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') { if (modal) { modal = null; render(true) } else close() } });
  document.documentElement.style.overflow = 'hidden';
 }
 msg = null; if (id && okCode(id)) go(id); else { view = 'home'; render(true) }
}
function close() { stop(); if (!ov) return; const o = ov; ov = null; o.classList.remove('on'); setTimeout(() => o.remove(), 160); document.documentElement.style.overflow = ''; setUrl(null); view = 'home'; T = null; TID = null; draft = null }

async function onClick(e) {
 const b = e.target.closest('[data-ta],[data-tg]'); if (!b || b.disabled) return;
 if (b.dataset.tg) { const g = b.dataset.tg; msg = null; if (g === 'home') { stop(); setUrl(null); T = null; TID = null; view = 'home'; draft = null; found = null } else view = g; if (g === 'tour' && draft) draft = null; return render(true) }
 const a = b.dataset.ta, v = b.dataset.v;
 if (a === 'close') return close();
 if (a === 'm0' || a === 'm1') { const m = modal; modal = null; render(true); if (a === 'm1' && m) m.fn(); return }
 if (a === 'login') { close(); A().login(); return }
 if (a === 'new') { draft = newDraft(); found = null; view = 'edit'; msg = null; ensureCourse(draft.crs); relayout(draft); return render(true) }
 if (a === 'open') { tab = 'lb'; return go(v) }
 if (a === 'code') { const inp = ov.querySelector('[data-tf=code]'), s = String(inp && inp.value || '').trim(); let t = s, j = null; try { const u = new URL(s); t = u.searchParams.get('t'); j = u.searchParams.get('j') } catch (er) {} t = String(t || '').toLowerCase();
  if (!okCode(t)) { msg = {t: 'Das sieht nicht wie ein Turnier-Link aus.', err: 1}; return render(true) } if (okCode(j)) { PJ = {t, j}; lsSet('tn-join', PJ) } msg = null; return go(t) }
 if (a === 'tab') { tab = v; msg = null; return render(true) }
 if (a === 'net') { net = v === '1'; return render(true) }
 if (a === 'side') { sel2 = {fid: v, k: b.dataset.k}; view = 'side'; return render(true) }
 if (a === 'pick') { sel = v || null; lsSet('tn-fl-' + TID, sel); return render(true) }
 if (a === 'at') { const fl = myFlight(); if (!fl) return; const c = calc(fl), ord = rot(c.hs, fl.sh), p = +v;
  if (b.dataset.fill && !T.fin) { const i = ord[fl.at]; c.ents.forEach((en, ix) => { if (((SC[fl.id] && SC[fl.id].sc[en.k]) || [])[i] == null) setSc(fl, en.k, i, c.pars[i]) }) }
  fl.at = Math.max(0, Math.min(ord.length - 1, p)); return render(true) }
 if (a === 'sc' || a === 'x') { const fl = myFlight(); if (!fl || T.fin) return; const c = calc(fl), i = rot(c.hs, fl.sh)[fl.at || 0], k = b.dataset.k, g = ((SC[fl.id] && SC[fl.id].sc[k]) || [])[i];
  let nv; if (a === 'x') nv = g === 0 ? null : 0; else { const par = c.pars[i]; nv = g == null || g === 0 ? par + (+v > 0 ? 0 : -1) : g + +v; if (g == null && +v > 0) nv = par; if (nv < 1) nv = 1; if (nv > 15) nv = 15 }
  setSc(fl, k, i, nv); return render(true) }
 if (a === 'imp') { const fl = T.d.flights.find(x => x.id === v); if (!fl) return; if (lsGet('tn-imp-' + T.id + fl.id)) return;
  const r = rnd(fl), me = A().name().toLowerCase(), mi = r.players.findIndex(p => String(p.name).toLowerCase() === me), f = A().F[r.fmt];
  if (mi > 0) { const order = [mi, ...r.players.map((_, i) => i).filter(i => i !== mi)]; r.players = order.map(i => r.players[i]); if (f.ball === 'ind') { const sc = {}; order.forEach((o, ni) => { if (r.sc['p' + o]) sc['p' + ni] = r.sc['p' + o] }); r.sc = sc } }
  r.sc = JSON.parse(JSON.stringify(r.sc)); r.note = 'Turnier: ' + T.d.n; const id = A().addRound(r);
  if (id) { lsSet('tn-imp-' + T.id + fl.id, id); msg = {t: 'In deinen Runden gespeichert.'} } return render(true) }
 if (a === 'share') { const url = link(v === 'j' ? MY[T.id] && MY[T.id].inv : null), text = (v === 'j' ? 'Trag dich für ' : 'Live-Leaderboard: ') + T.d.n + (v === 'j' ? ' ein (Birdie Book):' : '');
  try { if (navigator.share) { await navigator.share({title: T.d.n, text, url}); return } } catch (er) { if (er && er.name === 'AbortError') return }
  try { await navigator.clipboard.writeText(url); msg = {t: 'Link kopiert.'} } catch (er) { msg = {t: 'Bitte den Link oben markieren und kopieren.'} } return render(true) }
 if (a === 'edit') { draft = editDraft(); found = null; view = 'edit'; msg = null; return render(true) }
 if (a === 'fin') return ask(T.fin ? 'Turnier wieder öffnen? Dann kann wieder eingetragen werden.' : 'Turnier abschließen? Danach kann niemand mehr eintragen, das Leaderboard wird zum Endergebnis.', T.fin ? 'Öffnen' : 'Abschließen', async () => {
  try { await fb().d('tour/' + T.id).set({owner: T.owner, j: JSON.stringify(T.d), upd: Date.now(), fin: !T.fin}); tab = 'lb' } catch (er) { msg = {t: 'Hat nicht geklappt (' + (er && er.code || er) + ').', err: 1} } render(true) });
 if (a === 'del') return ask('Turnier „' + T.d.n + '“ mit allen Scores endgültig löschen?', 'Löschen', async () => {
  const F = fb(), id = T.id, fls = T.d.flights.map(x => x.id), ps = Object.keys(PP); stop();
  try { await Promise.all([...fls.map(f => F.d('tour/' + id + '/sc/' + f).del()), ...ps.map(p => F.d('tour/' + id + '/p/' + p).del())]); await F.d('tourkey/' + id).del(); await F.d('tour/' + id).del() } catch (er) {}
  myDel(id); T = null; TID = null; view = 'home'; setUrl(null); msg = {t: 'Turnier gelöscht.'}; render(true) });
 if (a === 'forget') { myDel(TID); stop(); T = null; TID = null; view = 'home'; setUrl(null); return render(true) }
 /* Editor */
 const d = draft; if (!d) return;
 if (a === 'crs') { found = found ? null : {list: null}; if (found) A().crsFind('').then(l => { if (found) { found.list = l; render(true) } }); return render(true) }
 if (a === 'crsset') { d.crs = v; d.cn = b.dataset.n; found = null; ensureCourse(v); return render(true) }
 if (a === 'hsel') { d.hsel = v; relayout(d); return render(true) }
 if (a === 'mode') { d.mode = v; return render(true) }
 if (a === 'fadd') { const f = A().F[d.fmt], n = d.flights.length; d.flights.push({id: 'f' + (Math.max(0, ...d.flights.map(x => +x.id.slice(1) || 0)) + 1), time: '', sh: 1, players: []}); relayout(d); return render(true) }
 if (a === 'fdel') { const fi = +v, fl = d.flights[fi]; const go2 = () => { d.flights.splice(fi, 1); relayout(d); render(true) };
  if (d.edit && SC[fl.id]) return ask('Flight ' + (fi + 1) + ' hat schon Scores. Trotzdem löschen?', 'Löschen', go2); return go2() }
 if (a === 'padd') { const fl = d.flights[+v], f = A().F[d.fmt]; fl.players.push({name: '', hi: '', tee: (COURSE[d.crs] || {}).tee || '', team: dTeam(f, fl.players.length)}); return render(true) }
 if (a === 'pdel') { const [fi, pi] = v.split('.').map(Number); d.flights[fi].players.splice(pi, 1); return render(true) }
 if (a === 'qadd') { const p = d._quick[+v], f = A().F[d.fmt]; if (!p) return; let fl = d.flights.find(x => x.players.length < f.max);
  if (!fl) { d.flights.push(fl = {id: 'f' + (Math.max(0, ...d.flights.map(x => +x.id.slice(1) || 0)) + 1), time: '', sh: 1, players: []}); relayout(d) }
  fl.players.push({name: p.name, hi: p.hi || '', tee: (COURSE[d.crs] || {}).tee || '', team: dTeam(f, fl.players.length)}); return render(true) }
 if (a === 'save') return saveDraft();
}
function onInput(e) {
 const t = e.target, ds = t.dataset, d = draft;
 if (ds.tf === 'cq') { const q = t.value; clearTimeout(onInput.t); onInput.t = setTimeout(() => A().crsFind(q).then(l => { if (found) { found.list = l; const box = ov.querySelector('#tn-cr'); if (box) box.innerHTML = foundHtml() } }), 200); return }
 if (!d) return;
 if (ds.td && t.type !== 'checkbox') { d[ds.td] = t.value; if (ds.re) relayout(d) }
 if (ds.tp) { const [fi, pi] = ds.tp.split('.').map(Number); d.flights[fi].players[pi][ds.k] = t.value }
 if (ds.tfl) d.flights[+ds.tfl][ds.k] = ds.k === 'sh' ? +t.value : t.value;
}
function onChange(e) {
 const t = e.target, ds = t.dataset, d = draft; if (!d) return;
 if (ds.td === 'shot') { d.shot = t.checked; relayout(d); return render(true) }
 if (ds.td === 'fmt') { d.fmt = t.value; const f = A().F[d.fmt]; const ms = Object.keys(f.modes).filter(m => TOURN_MODES.includes(m)); if (!ms.includes(d.mode)) d.mode = ms[0];
  d.flights.forEach(fl => { if (fl.players.length > f.max) fl.players.length = f.max; fl.players.forEach((p, i) => p.team = dTeam(f, i)) }); return render(true) }
 if (ds.td === 'iv' || ds.td === 't0') { d[ds.td] = t.value; relayout(d); if (ds.td === 'iv') render(true) }
}
function ensureCourse(id) { if (COURSE[id]) return; A().course(id).then(c => { COURSE[id] = c; if (draft && draft.crs === id) { if (c.N < 18) draft.hsel = '18'; draft.flights.forEach(fl => fl.players.forEach(p => { if (!c.TEES[p.tee]) p.tee = c.tee })); relayout(draft) } render(true) }) }

/* ===== Start ===== */
document.addEventListener('click', e => { const b = e.target.closest('[data-turnier]'); if (b) { e.preventDefault(); open(b.dataset.turnier || null) } });
window.addEventListener('birdie-fb', () => { if (ov && TID && !T) watch(TID); render() });
window.addEventListener('birdie-auth', () => { mySync(); if (T) memberCheck(); else render() });
(() => { try { const q = new URLSearchParams(location.search), t = q.get('t'), j = q.get('j');
 if (okCode(t)) { if (okCode(j)) { PJ = {t, j}; lsSet('tn-join', PJ) } const st = () => { open(t); if (fb() && !unsub.length) watch(t) }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', st); else st() } } catch (e) {} })();
window.Turnier = {open, close, VERSION};
})();
