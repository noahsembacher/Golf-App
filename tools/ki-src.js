// Quelle für marshal/ki.js (KI-Fragen des Marshal über Firebase AI Logic + Gemini Developer API).
// Neu bauen:  npm i firebase esbuild && npx esbuild tools/ki-src.js --bundle --minify --format=iife --outfile=marshal/ki.js
// Wird vom Marshal erst geladen, wenn jemand online eine KI-Frage stellt. Stellt window.MARSHAL_KI_SDK.ask(frage, kontext) bereit.
// Einstellungen optional in window.MARSHAL_KI_CFG = {modelle:[...], recaptcha:'<Fraud-Defense-Schlüssel (Web, punktebasiert) für App Check>', v3:false}.
import {initializeApp} from 'firebase/app';
import {getAI, getGenerativeModel, GoogleAIBackend} from 'firebase/ai';
import {initializeAppCheck, getToken, ReCaptchaV3Provider, ReCaptchaEnterpriseProvider} from 'firebase/app-check';

const cfg = window.MARSHAL_KI_CFG || {};
// Reihenfolge: schnelles Flash mit wenig Nachdenken, dann Flash-Lite, dann Hydrogen (alle laut Firebase ohne Bezahlkonto).
const MODELLE = cfg.modelle || [{m: 'gemini-3.8-flash', think: 'MINIMAL'}, {m: 'gemini-3.8-flash', think: 'LOW'}, {m: 'gemini-3.5-flash-lite'}, {m: 'gemini-4-hydrogen', think: 'LOW'}];
let gut = null; // zuletzt funktionierende Einstellung zuerst versuchen
const app = initializeApp(window.FB_CONFIG, 'marshal');
// Fraud Defense (früher reCAPTCHA Enterprise) ist Standard; v3 nur, wenn cfg.v3 gesetzt ist. Token nur bei Bedarf (spart Gratis-Kontingent).
const ac = !cfg.recaptcha ? null : initializeAppCheck(app, {provider: cfg.v3 ? new ReCaptchaV3Provider(cfg.recaptcha) : new ReCaptchaEnterpriseProvider(cfg.recaptcha), isTokenAutoRefreshEnabled: false});
const ai = getAI(app, {backend: new GoogleAIBackend()});

function system() {
  const M = window.MARSHAL_REGELN || {R: {}};
  const wissen = Object.values(M.R).map(r => `### Regel ${r.r}: ${r.t}\n${r.s}\n${(r.d || []).map(x => '- ' + x).join('\n')}\nStrafe: ${r.p}${(r.n || []).length ? '\n' + r.n.map(x => '- ' + x).join('\n') : ''}`).join('\n\n');
  return `Du bist der „Marshal“, der Regel-Assistent einer österreichischen Golf-App. Golfer lesen deine Antwort auf dem Platz am Handy.

SPRACHE UND TON
- Deutsch, korrekte Grammatik, du-Form. Keine Begrüßung, keine Verabschiedung, keine Floskeln wie „Schönes Spiel“.
- Kurz: höchstens etwa 90 Wörter.
- Verwende die Begriffe der offiziellen deutschen Regelfassung: „Penalty Area“, „Aus“, „Bunker“, „Grün“, „Gelände“, „ungewöhnliche Platzverhältnisse“, „Boden in Ausbesserung“, „zeitweiliges Wasser“, „Schlag und Distanzverlust“, „Erleichterungsbereich“, „Schlägerlänge“, „nicht näher zum Loch“. Die Linie für „Zurück auf der Linie“ verläuft vom Loch durch die Stelle des Balls bzw. den Bezugspunkt (nicht „Fahnenlinie“).

FORMAT (genau so, einfache Markdown-Liste erlaubt, keine Überschriften mit #)
Erste Zeile: die Antwort in einem Satz.
Dann bei mehreren Möglichkeiten: „Optionen:“ und je Option eine Zeile mit „- “.
Dann eine Zeile „Strafe: …“ (z. B. straflos, 1 Strafschlag, Grundstrafe = 2 Strafschläge im Zählspiel / Lochverlust im Lochspiel).
Letzte Zeile: „Regel X.Yz“ (die passende Regelnummer, bei mehreren durch Komma getrennt).

INHALT
- Grundlage sind ausschließlich die offiziellen Golfregeln von R&A und USGA, Ausgabe 2023 (gültig bis Ende 2027). Erfinde keine Regeln.
- Das geprüfte Regelwissen unten ist verbindlich: Widersprich ihm nicht und nutze es zuerst.
- Fehlt eine wichtige Angabe (z. B. Farbe der Pfähle, wo genau der Ball liegt, Zählspiel oder Lochspiel), nenne kurz beide Fälle oder frag in einem Satz nach.
- Platzregeln erwähnst du nur, wenn sie für die Frage typisch eine Rolle spielen, in höchstens einem Satz.
- Zitiere den Regeltext nicht wörtlich.
- Fragen, die nichts mit Golfregeln, Etikette oder Handicap zu tun haben, lehnst du in einem Satz ab.

GEPRÜFTES REGELWISSEN
${wissen}`;
}

const frist = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);
async function ask(frage, k, schritt, teil) {
  const step = t => { try { schritt && schritt(t) } catch (e) {} };
  if (ac) {
    step('Sicherheitsprüfung (App Check) …');
    try { await frist(getToken(ac, false), 20000, 'Schritt 1: Die Sicherheitsprüfung (App Check / Fraud Defense) antwortet nicht.') }
    catch (e) { console.error('Marshal App Check', e); throw new Error((/Schritt 1/.test(e.message) ? '' : 'Schritt 1 App Check: ') + (e.code ? e.code + ' ' : '') + e.message) }
  }
  const text = (k && k.platz ? `Platz: ${k.platz}\n` : '') + `Frage: ${frage}`;
  const fehler = [];
  for (const c of gut ? [gut, ...MODELLE.filter(x => x !== gut)] : MODELLE) {
    const m = typeof c === 'string' ? c : c.m;
    step('Der Marshal schlägt nach …');
    try {
      const gc = {temperature: 0.1, maxOutputTokens: 2048};
      if (c.think) gc.thinkingConfig = {thinkingLevel: c.think};
      const model = getGenerativeModel(ai, {model: m, systemInstruction: system(), generationConfig: gc}, {timeout: 40000});
      const r = await frist(model.generateContentStream(text), 30000, 'keine Antwort nach 30 s');
      let out = '';
      const it = r.stream[Symbol.asyncIterator]();
      for (;;) {
        const n = await frist(it.next(), out ? 30000 : 30000, out ? 'Antwort abgebrochen' : 'keine Antwort nach 30 s');
        if (n.done) break;
        try { out += n.value.text() } catch (e) {}
        if (out) { try { teil && teil(out) } catch (e) {} }
      }
      if (out.trim()) { gut = c; return out.trim() }
      fehler.push(m + ': leere Antwort');
    } catch (e) {
      console.error('Marshal KI', m, e);
      const msg = (e && (e.code ? e.code + ' ' : '') + (e.message || e)) || String(e);
      fehler.push(m + ': ' + msg.slice(0, 140));
      if (/App Check|app-check|PERMISSION_DENIED|403|401/i.test(msg)) break;
    }
  }
  throw new Error('Schritt 2: Die KI hat nicht geantwortet. ' + fehler.join(' | '));
}
// Vorwärmen: Sicherheits-Token schon holen, während getippt wird (spart Wartezeit beim Fragen)
let warm = null;
function vorwaermen() { if (ac && !warm) warm = getToken(ac, false).catch(() => { warm = null }); return warm }
window.MARSHAL_KI_SDK = {ask, vorwaermen};
