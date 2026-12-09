// Quelle für marshal/ki.js (KI-Fragen des Marshal über Firebase AI Logic + Gemini Developer API).
// Neu bauen:  npm i firebase esbuild && npx esbuild tools/ki-src.js --bundle --minify --format=iife --outfile=marshal/ki.js
// Wird vom Marshal erst geladen, wenn jemand online eine KI-Frage stellt. Stellt window.MARSHAL_KI_SDK.ask(frage, kontext) bereit.
// Einstellungen optional in window.MARSHAL_KI_CFG = {modelle:[...], recaptcha:'<Fraud-Defense-Schlüssel (Web, punktebasiert) für App Check>', v3:false}.
import {initializeApp} from 'firebase/app';
import {getAI, getGenerativeModel, GoogleAIBackend} from 'firebase/ai';
import {initializeAppCheck, getToken, ReCaptchaV3Provider, ReCaptchaEnterpriseProvider} from 'firebase/app-check';

const cfg = window.MARSHAL_KI_CFG || {};
const MODELLE = cfg.modelle || ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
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
async function ask(frage, k, schritt) {
  const step = t => { try { schritt && schritt(t) } catch (e) {} };
  if (ac) {
    step('Sicherheitsprüfung (App Check) …');
    try { await frist(getToken(ac, false), 20000, 'Schritt 1: Die Sicherheitsprüfung (App Check / Fraud Defense) antwortet nicht.') }
    catch (e) { console.error('Marshal App Check', e); throw new Error((/Schritt 1/.test(e.message) ? '' : 'Schritt 1 App Check: ') + (e.code ? e.code + ' ' : '') + e.message) }
  }
  step('Der Marshal schlägt nach …');
  const text = (k && k.platz ? `Platz: ${k.platz}\n` : '') + `Frage: ${frage}`;
  let last;
  for (const m of MODELLE) {
    try {
      const model = getGenerativeModel(ai, {model: m, systemInstruction: system(), generationConfig: {temperature: 0.2, maxOutputTokens: 700}});
      const r = await frist(model.generateContent(text), 45000, 'Schritt 2: Die KI (' + m + ') antwortet nicht.');
      const t = r.response.text();
      if (t && t.trim()) return t.trim();
    } catch (e) { console.error('Marshal KI', m, e); last = e; if (!/not found|404|model/i.test(String(e && e.message))) throw e }
  }
  throw last || new Error('Keine Antwort');
}
window.MARSHAL_KI_SDK = {ask};
