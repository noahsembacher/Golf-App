// Quelle für marshal/ki.js (KI-Fragen des Marshal über Firebase AI Logic + Gemini Developer API).
// Neu bauen:  npm i firebase esbuild && npx esbuild tools/ki-src.js --bundle --minify --format=iife --outfile=marshal/ki.js
// Wird vom Marshal erst geladen, wenn jemand online eine KI-Frage stellt. Stellt window.MARSHAL_KI_SDK.ask(frage, kontext) bereit.
// Einstellungen optional in window.MARSHAL_KI_CFG = {modelle:[...], recaptcha:'<Fraud-Defense-Schlüssel (Web, punktebasiert) für App Check>', v3:false}.
import {initializeApp} from 'firebase/app';
import {getAI, getGenerativeModel, GoogleAIBackend} from 'firebase/ai';
import {initializeAppCheck, getToken, ReCaptchaV3Provider, ReCaptchaEnterpriseProvider} from 'firebase/app-check';

const cfg = window.MARSHAL_KI_CFG || {};
// Reihenfolge: schnelles Flash mit wenig Nachdenken, dann Flash-Lite, dann Hydrogen (alle laut Firebase ohne Bezahlkonto).
const MODELLE = cfg.modelle || [{m: 'gemini-3.8-flash', think: 'LOW'}, {m: 'gemini-3.5-flash-lite'}, {m: 'gemini-4-hydrogen', think: 'LOW'}];
const app = initializeApp(window.FB_CONFIG, 'marshal');
// Fraud Defense (früher reCAPTCHA Enterprise) ist Standard; v3 nur, wenn cfg.v3 gesetzt ist. Token nur bei Bedarf (spart Gratis-Kontingent).
const ac = !cfg.recaptcha ? null : initializeAppCheck(app, {provider: cfg.v3 ? new ReCaptchaV3Provider(cfg.recaptcha) : new ReCaptchaEnterpriseProvider(cfg.recaptcha), isTokenAutoRefreshEnabled: false});
const ai = getAI(app, {backend: new GoogleAIBackend()});

function system() {
  const M = window.MARSHAL_REGELN || {R: {}};
  const liste = Object.values(M.R).map(r => `Regel ${r.r}: ${r.t}`).join('\n');
  return `Du bist der "Marshal", ein freundlicher Regel-Assistent auf dem Golfplatz in einer österreichischen Golf-App.
Antworte auf Deutsch, kurz und klar (höchstens etwa 120 Wörter), so dass man es auf dem Platz am Handy schnell lesen kann.
Stütze dich ausschließlich auf die offiziellen Golfregeln von R&A und USGA (Ausgabe 2023, gültig bis Ende 2027) und die Definitionen dazu.
Nenne immer die passende Regelnummer im Format "Regel 17.1d" und die Strafe (z. B. "1 Strafschlag", "Grundstrafe: 2 Strafschläge im Zählspiel, Lochverlust im Lochspiel" oder "straflos").
Wenn es mehrere Möglichkeiten gibt, zähle sie als kurze Liste auf.
Erwähne, wenn Platzregeln des Clubs etwas ändern könnten. Wenn du unsicher bist oder die Frage nicht genug Angaben hat, sag das und frag nach dem fehlenden Detail (z. B. Farbe der Pfähle, wo der Ball liegt).
Zitiere keine langen Regeltexte wörtlich, sondern erkläre in eigenen Worten.
Beantworte nur Fragen zu Golfregeln, Etikette und Handicap. Alles andere lehnst du freundlich ab.
Themen, die die App schon offline erklärt (zur Orientierung):
${liste}`;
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
  for (const c of MODELLE) {
    const m = typeof c === 'string' ? c : c.m;
    step('Der Marshal schlägt nach …');
    try {
      const gc = {temperature: 0.2, maxOutputTokens: 2048};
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
      if (out.trim()) return out.trim();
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
window.MARSHAL_KI_SDK = {ask};
