const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

module.exports = function registerAnketa(app, client, config) {
  const { DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, CALLBACK_URL, GUILD_ID, OWNER_ROLE_ID, REVIEWER_ROLE_IDS = [] } = config;
  const baseUrl = new URL(CALLBACK_URL).origin;
  const callbackUrl = `${baseUrl}/anketa/auth/callback`;
  const dataDir = process.env.ANKETA_DATA_DIR || process.env.TICKET_DATA_DIR || path.join(__dirname, 'data');
  const dataFile = path.join(dataDir, 'applications.json');
  app.get('/los-santos-bg.png', (req, res) => {
    res.sendFile(path.join(__dirname, 'los-santos-bg.png'));
});
  fs.mkdirSync(dataDir, { recursive: true });

  // EuphoriaRP atrankos klausimai – patvirtinta 30 klausimų versija.
  const SECTIONS = [
    { title: 'I. BENDRI KLAUSIMAI', intro: 'Papasakokite apie save ir savo patirtį.', questions: [
      { id: 'q1', label: 'Kiek laiko žaidžiate FiveM RolePlay serveriuose?', type: 'long', required: true },
      { id: 'q2', label: 'Kokia jūsų RolePlay patirtis? Kokiuose serveriuose esate žaidę ir kokias pareigas esate užėmę?', type: 'long', required: true },
      { id: 'q3', label: 'Kodėl norite prisijungti būtent prie EuphoriaRP administracijos komandos?', type: 'long', required: true },
      { id: 'q4', label: 'Kaip suprantate administratoriaus pareigas ir atsakomybę?', type: 'long', required: true },
      { id: 'q5', label: 'Kuo skiriasi administratorius nuo paprasto žaidėjo?', type: 'long', required: true },
      { id: 'q6', label: 'Kaip manote, kokios yra trys svarbiausios administratoriaus savybės?', type: 'long', required: true },
      { id: 'q7', label: 'Ar sugebėtumėte administruoti serverį, kuriame žaidžia jūsų draugai?', type: 'long', required: true },
      { id: 'q8', label: 'Ką darytumėte, jeigu administracijos narys pažeistų serverio taisykles?', type: 'long', required: true },
      { id: 'q9', label: 'Kaip reaguotumėte į žaidėją, kuris nuolat skundžiasi administracijos darbu?', type: 'long', required: true },
      { id: 'q10', label: 'Kiek laiko per dieną galėtumėte skirti administracijai?', type: 'long', required: true }
    ]},
    { title: 'II. RP SITUACIJOS', intro: 'Perskaitykite kiekvieną situaciją ir paaiškinkite, kokią taisyklę galimai pažeidė žaidėjas bei kaip ją spręstumėte.', questions: [
      { id: 'q11', label: 'Žaidėjas miesto centre nušauna kitą žaidėją be jokios RP situacijos, konflikto ar priežasties. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q12', label: 'Žaidėjas automobiliu tyčia važiuoja per žmones, kurie stovi miesto centre. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q13', label: 'Žaidėjas Discord kanale sužino, kur yra jo draugas, ir atvyksta į tą vietą žaidime, nors jo veikėjas neturi jokios IC informacijos. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q14', label: 'Žaidėjas yra apsuptas trijų ginkluotų asmenų. Jie reikalauja išlipti iš automobilio ir pakelti rankas, tačiau žaidėjas išsitraukia ginklą ir pradeda šaudyti. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q15', label: 'Žaidėjas, pradėjus jį gaudyti policijai, išjungia žaidimą. Po kelių minučių jis vėl prisijungia. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q16', label: 'Žaidėjas po avarijos, kurioje jo automobilis apsivertė kelis kartus, iš karto atsistoja ir pradeda bėgti, nors situacija turėtų būti rimta. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q17', label: 'Žaidėjas buvo nužudytas gaujos nario. Po prisikėlimo jis grįžta į tą pačią vietą ir nušauna savo žudiką. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q18', label: 'Policijos pareigūnas sustabdo žaidėją, tačiau be jokios RP priežasties pradeda jį mušti ir įkalina. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q19', label: 'Dvi gaujos susitaria dėl konflikto, tačiau viena gauja pradeda šaudyti dar prieš sutartą laiką. Kokią taisyklę pažeidė žaidėjas ir kaip spręstumėte šią situaciją?', type: 'long', required: true },
      { id: 'q20', label: 'Žaidėjas nuolat provokuoja kitus, tyčia trukdo jų RP ir bando išprovokuoti konfliktą, tačiau pats nepažeidžia jokios aiškiai apibrėžtos taisyklės. Kaip spręstumėte šią situaciją?', type: 'long', required: true }
    ]},
    { title: 'III. SUDĖTINGOS SITUACIJOS', intro: 'Įvertinkite sudėtingesnius atvejus ir pagrįskite savo sprendimus.', questions: [
      { id: 'q21', label: 'Žaidėjas nužudo kitą asmenį, tačiau teigia, kad tai buvo jo veikėjo charakterio dalis. Ar tai pateisina veiksmą?', type: 'long', required: true },
      { id: 'q22', label: 'Policijos pareigūnas naudoja informaciją, kurią sužinojo administraciniame pokalbyje, savo IC veiksmams. Kaip spręstumėte?', type: 'long', required: true },
      { id: 'q23', label: 'Žaidėjas pateikia skundą dėl administratoriaus, kuris yra jūsų aukštesnio rango kolega. Kaip elgtumėtės?', type: 'long', required: true },
      { id: 'q24', label: 'Du administratoriai skirtingai interpretuoja tą pačią taisyklę. Kaip išspręstumėte konfliktą?', type: 'long', required: true },
      { id: 'q25', label: 'Žaidėjas pažeidžia taisyklę pirmą kartą, tačiau jo veiksmai sugadina svarbią RP situaciją keliems žaidėjams. Kaip nustatytumėte bausmę?', type: 'long', required: true },
      { id: 'q26', label: 'Žaidėjas nuolat gauna bausmes, tačiau po kiekvienos jų grįžta ir vėl pažeidžia taisykles. Kokių veiksmų imtumėtės?', type: 'long', required: true },
      { id: 'q27', label: 'Administratorius pastebi, kad žaidėjas naudoja klaidą (bug), kuri leidžia gauti pinigų. Kaip spręstumėte situaciją?', type: 'long', required: true },
      { id: 'q28', label: 'Žaidėjas sukuria naują veikėją ir bando apeiti ankstesnę savo veikėjo bausmę. Ką darytumėte?', type: 'long', required: true },
      { id: 'q29', label: 'Kaip elgtumėtės, jeigu žaidėjas pateiktų melagingą skundą prieš kitą žaidėją?', type: 'long', required: true },
      { id: 'q30', label: 'Ką darytumėte, jeigu dėl jūsų sprendimo žaidėjas paliktų serverį? Atminkite – turite išsaugoti žaidėją.', type: 'long', required: true }
    ]}
  ];
    let store = { nextId: 1, applications: [] };
  try { if (fs.existsSync(dataFile)) { const x = JSON.parse(fs.readFileSync(dataFile, 'utf8')); store = { nextId: Number(x.nextId) || 1, applications: Array.isArray(x.applications) ? x.applications : [] }; } }
  catch (e) { console.error('[ANKETA] Nepavyko perskaityti duomenų:', e); }
  let saveQueue = Promise.resolve();
  function save() {
    saveQueue = saveQueue.then(() => {
      const tmp = `${dataFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmp, dataFile);
    }).catch(e => console.error('[ANKETA] Išsaugojimo klaida:', e));
    return saveQueue;
  }

  const sessions = new Map();
  const states = new Map();
  const cookieName = 'euphoria_anketa_session';
  const secret = crypto.createHash('sha256').update(DISCORD_CLIENT_SECRET + ':euphoriarp-anketa').digest();
  const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sign = value => crypto.createHmac('sha256', secret).update(value).digest('hex');
  function setSession(res, user) {
    const raw = crypto.randomBytes(32).toString('hex');
    sessions.set(raw, { user, expires: Date.now() + 7 * 86400000 });
    const value = `${raw}.${sign(raw)}`;
    res.setHeader('Set-Cookie', `${cookieName}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`);
  }
  function getUser(req) {
    const cookie = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(cookieName + '='));
    if (!cookie) return null;
    const value = decodeURIComponent(cookie.slice(cookieName.length + 1));
    const [raw, sig] = value.split('.');
    if (!raw || !sig) return null;
    const supplied = Buffer.from(sig);
    const expected = Buffer.from(sign(raw));
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null;
    const session = sessions.get(raw);
    if (!session || session.expires < Date.now()) { sessions.delete(raw); return null; }
    return session.user;
  }
  function page(title, body, user = null) {
    return `<!doctype html><html lang="lt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)} • EuphoriaRP</title><style>
      :root{color-scheme:dark;--bg:#090711;--panel:rgba(24,15,34,.92);--panel2:rgba(38,22,52,.88);--line:#57336d;--purple:#8e27dc;--pink:#d65cff;--text:#fbf7ff;--muted:#c0b2ca}
      *{box-sizing:border-box}html{min-height:100%;background:var(--bg)}body{margin:0;min-height:100vh;color:var(--text);font:15px Inter,Segoe UI,Arial,sans-serif;background:radial-gradient(ellipse at 50% -15%,#54206c 0,transparent 48%),radial-gradient(ellipse at 90% 30%,#251039 0,transparent 42%),linear-gradient(145deg,#090711,#130b1d 55%,#080711);background-attachment:fixed}
      body:before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.22;background:linear-gradient(180deg,transparent 65%,#05040a 100%),repeating-linear-gradient(90deg,transparent 0 7%,#6d348022 7.1% 7.3%,transparent 7.4% 14%);mask-image:linear-gradient(to bottom,black,transparent 90%)}
      a{color:#e4b7ff;text-decoration:none}a:hover{color:#fff}header{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:center;padding:17px max(4vw,20px);background:#100a19dd;border-bottom:1px solid #55316b;box-shadow:0 8px 30px #0005;backdrop-filter:blur(14px)}header b{font-size:23px;font-weight:800;font-style:italic;letter-spacing:-.7px;color:#e5aaff;text-shadow:0 0 20px #b33cff88}.wrap{position:relative;z-index:1;max-width:1180px;margin:36px auto;padding:0 20px 60px}
            .panel{background:linear-gradient(145deg,rgba(36,23,49,.96),rgba(17,12,25,.96));border:1px solid #55376b;border-radius:15px;padding:26px;margin:18px 0;box-shadow:0 16px 45px #0007,inset 0 1px #ffffff08;backdrop-filter:blur(10px)}h1{font-size:clamp(26px,4vw,36px);letter-spacing:-.8px;margin:0 0 10px;color:#fff}h2{font-size:21px;color:#f0d7ff;margin:0 0 12px}h3{font-size:17px;color:#fff}p{color:#d0c3d8;line-height:1.65}.muted{color:#ad9bb9}.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:linear-gradient(110deg,#8b20d7,#b33de9);color:white;border:1px solid #d27cff66;border-radius:9px;padding:12px 19px;text-decoration:none;font-weight:700;cursor:pointer;box-shadow:0 5px 18px #8f20d744;transition:.18s}.btn:hover{transform:translateY(-1px);filter:brightness(1.12);color:#fff}.btn.secondary{background:#30213c;border:1px solid #75528a;box-shadow:none}.btn.danger{background:#8c345b}label{display:block;font-weight:650;margin:18px 0 8px;color:#f6edff}input,textarea,select{width:100%;background:#100b18;color:#fff;border:1px solid #65477a;border-radius:8px;padding:13px 14px;font:inherit;outline:none;transition:.18s}input:focus,textarea:focus,select:focus{border-color:#c45cff;box-shadow:0 0 0 3px #a63be833}textarea{min-height:125px;resize:vertical;line-height:1.55}.question{padding:17px 0;border-top:1px solid #493252}.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between}.tag{display:inline-flex;align-items:center;padding:6px 11px;border-radius:20px;background:#392349;color:#eacbff;font-size:12px;border:1px solid #6b4382}.appitem{border:1px solid #4b315e;border-radius:12px;padding:18px;margin:12px 0;background:linear-gradient(120deg,#21142e,#130e1b)}.appitem h3{margin:0 0 8px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}.grid>div{background:linear-gradient(145deg,#2b1b3b,#171020);border:1px solid #56376d;border-radius:12px;padding:18px}.grid h2{font-size:27px;color:#e3a8ff;margin:0}.answer{white-space:pre-wrap;background:#100b18;border:1px solid #3e2a4d;border-radius:8px;padding:14px;color:#eee;margin-top:8px;line-height:1.6}.small{font-size:13px}.topnav{display:flex;gap:18px;align-items:center}.topnav a{font-size:14px}.hero{min-height:420px;display:flex;align-items:center;justify-content:center;text-align:center;padding:45px 24px;background:radial-gradient(ellipse at 50% 20%,#8232a755,transparent 55%),linear-gradient(135deg,#21102fdd,#100a18ee);border:1px solid #633b7b;border-radius:18px;box-shadow:0 20px 60px #0008;overflow:hidden}.hero-inner{max-width:720px}.hero-logo{font-size:clamp(38px,7vw,68px);font-weight:900;font-style:italic;letter-spacing:-3px;color:#f1caff;text-shadow:0 0 14px #c34aff,0 0 38px #8c2bdc}.hero h1{font-size:clamp(32px,5vw,52px);line-height:1.08;margin:22px 0 14px}.hero p{font-size:17px;max-width:640px;margin:0 auto 25px}.hero-actions{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}.feature-row{display:flex;gap:30px;justify-content:center;flex-wrap:wrap;margin-top:35px;color:#e9d8f4;font-size:13px}.feature-row span{display:flex;gap:8px;align-items:center}.section-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:16px}.section-head .step{color:#d9a1ff;font-size:13px;font-weight:700}.terms{background:linear-gradient(135deg,#241632,#17101f)}.terms li{margin:10px 0;color:#d9cddd;line-height:1.5}.terms label{display:flex;align-items:center;gap:10px}.terms input[type=checkbox]{width:18px;height:18px;accent-color:#a43be3}.form-footer{display:flex;justify-content:flex-end;margin-top:20px}.admin-title{margin-bottom:20px}.status{font-size:12px;border-radius:20px;padding:5px 10px;background:#34213f;border:1px solid #8051a0;color:#e9caff}.status.pending{color:#f7d27b;border-color:#96733d}.status.accepted{color:#8df0b1;border-color:#317b50}.status.rejected{color:#ff9eae;border-color:#884354}
      @media(max-width:650px){header{padding:15px 18px}.wrap{margin:20px auto;padding:0 12px 40px}.panel{padding:19px}.topnav{gap:9px}.hero{min-height:360px}.feature-row{gap:14px}.row{align-items:flex-start}}
      body {
  background:
    linear-gradient(rgba(7, 5, 12, 0.40), rgba(7, 5, 12, 0.55)),
    url('/los-santos-bg.png') center center / cover fixed no-repeat !important;
}</style></head><body><header><b>EuphoriaRP</b><div class="topnav">${user ? `<span class="muted">${escapeHtml(user.username)}</span><a href="/anketa/logout">Atsijungti</a>` : '<a href="/anketa">Atranka</a>'}</div></header><main class="wrap">${body}</main></body></html>`;
  }
  function loginPage(req, res, next) {
    const user = getUser(req);
    if (user) return next(user);
    const state = crypto.randomBytes(24).toString('hex');
    states.set(state, Date.now() + 10 * 60000);
    const url = new URL('https://discord.com/oauth2/authorize');
    url.search = new URLSearchParams({ client_id: DISCORD_CLIENT_ID, redirect_uri: callbackUrl, response_type: 'code', scope: 'identify', state }).toString();
    res.send(page('EuphoriaRP • Administracijos atranka', `<section class="hero"><div class="hero-inner"><div class="hero-logo">EuphoriaRP</div><h1>Prisijunk prie EuphoriaRP komandos</h1><p>Tapk administracijos komandos dalimi ir prisidėk prie serverio vystymo, žaidėjų bendruomenės bei kokybiško RolePlay.</p><div class="hero-actions"><a class="btn" href="${url}">Pildyti administracijos anketą →</a><a class="btn secondary" href="#apie">Daugiau informacijos</a></div><div class="feature-row"><span>✦ Stabili bendruomenė</span><span>⬡ ProfesionalI komanda</span><span>⌘ Unikalus RP pasaulis</span></div></div></section><section class="panel" id="apie"><h2>Administracijos atranka</h2><p>Prisijunkite per Discord paskyrą, kad galėtumėte pradėti pildyti anketą. Atsakykite savarankiškai ir kuo išsamiau – kiekviena anketa vertinama individualiai.</p></section>`));
  }
  async function fetchDiscordUser(code) {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({client_id:DISCORD_CLIENT_ID,client_secret:DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code,redirect_uri:callbackUrl}) });
    const token = await tokenRes.json();
    if (!tokenRes.ok) throw new Error('Discord OAuth token klaida');
    const userRes = await fetch('https://discord.com/api/users/@me', { headers:{Authorization:`Bearer ${token.access_token}`} });
    const user = await userRes.json();
    if (!userRes.ok || !user.id) throw new Error('Nepavyko gauti Discord naudotojo');
    return { id:user.id, username:user.global_name || user.username, avatar:user.avatar };
  }
  async function getStaff(user) {
    const guild = await client.guilds.fetch(GUILD_ID);
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!member) return { member:null, owner:false, reviewer:false };
    const owner = member.roles.cache.has(OWNER_ROLE_ID);
    const reviewer = REVIEWER_ROLE_IDS.some(id => member.roles.cache.has(id));
    return { member, owner, reviewer: owner || reviewer };
  }
    app.get('/anketa', (req,res) => loginPage(req,res, user => {
    const existing = store.applications.find(a => a.userId === user.id && a.status !== 'rejected' && a.status !== 'accepted');
    if (existing) return res.send(page('Anketa pateikta', `<section class="panel"><h1>Anketa jau pateikta</h1><p>Jūsų anketa #${existing.id} šiuo metu turi būseną: <b>${escapeHtml(existing.statusLabel)}</b>.</p></section>`, user));
    const sections = SECTIONS.map((section,i) => `<section class="panel"><div class="section-head"><h2>${escapeHtml(section.title)}</h2><span class="step">${i+1} / 3 SKYRIUS</span></div><p>${escapeHtml(section.intro)}</p>${section.questions.map(q=>`<div class="question"><label for="${q.id}">${escapeHtml(q.label)}${q.required?' *':''}</label>${q.type==='long'?`<textarea id="${q.id}" name="${q.id}" ${q.required?'required':''} maxlength="5000"></textarea>`:`<input id="${q.id}" name="${q.id}" ${q.required?'required':''} maxlength="300">`}</div>`).join('')}</section>`).join('');
    res.send(page('Administracijos anketa', `<section class="panel"><h1>EuphoriaRP administracijos atranka</h1><p>Prieš pradėdami susipažinkite su atrankos sąlygomis.</p><span class="tag">Prisijungta: ${escapeHtml(user.username)}</span></section><form method="post" action="/anketa/pateikti"><section class="panel terms"><h2>Prieš pradedant</h2><p>Pažymėdami sutikimą patvirtinate, kad:</p><ul><li>Visa anketoje pateikta informacija bus teisinga ir sąžininga.</li><li>Atsakymus pateiksite savarankiškai, išsamiai ir apgalvotai.</li><li>Laikysitės EuphoriaRP serverio bei administracijos vidaus taisyklių.</li><li>Suprantate, kad anketos pateikimas negarantuoja priėmimo į administraciją.</li><li>Sutinkate, kad administracija įvertins atsakymus ir priims galutinį sprendimą.</li></ul><label><input type="checkbox" name="terms" value="yes" required style="width:auto;margin-right:8px">Susipažinau su sąlygomis ir sutinku.</label></section>${sections}<section class="panel"><div class="form-footer"><button class="btn" type="submit">Pateikti anketą →</button></div></section></form>`, user));
  }));
  app.get('/anketa/auth/callback', async (req,res) => {
    try {
      const {code,state} = req.query;
      const expiry = states.get(state); states.delete(state);
      if (!code || !expiry || expiry < Date.now()) return res.status(400).send('Prisijungimo sesija negalioja. Grįžkite į anketos puslapį.');
      const user = await fetchDiscordUser(code); setSession(res,user); res.redirect('/anketa');
    } catch(e) { console.error('[ANKETA] OAuth:',e); res.status(500).send('Nepavyko prisijungti per Discord.'); }
  });
  app.get('/anketa/logout',(req,res)=>{res.setHeader('Set-Cookie',`${cookieName}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`);res.redirect('/anketa');});
  app.post('/anketa/pateikti', express.urlencoded({extended:false,limit:'100kb'}), async (req,res) => {
    const user=getUser(req); if(!user) return res.redirect('/anketa');
    if(req.body.terms!=='yes')return res.status(400).send('Pirmiausia patvirtinkite, kad sutinkate su atrankos sąlygomis.');
    const answers={}; for(const section of SECTIONS) for(const q of section.questions){const value=String(req.body[q.id]||'').trim();if(q.required&&!value)return res.status(400).send(page('Trūksta atsakymo',`<section class="panel"><h1>Užpildykite visus privalomus laukus</h1><a class="btn" href="/anketa">Grįžti į anketą</a></section>`,user));answers[q.id]=value;}
    if(store.applications.some(a=>a.userId===user.id&&['pending','second_stage'].includes(a.status)))return res.status(409).send(page('Anketa jau pateikta','<section class="panel"><h1>Anketa jau pateikta</h1></section>',user));
    const item={id:store.nextId++,userId:user.id,username:user.username,answers,status:'pending',statusLabel:'Laukia peržiūros',reviewerNotes:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),history:[{by:user.id,action:'Pateikė anketą',at:new Date().toISOString()}]};
    store.applications.unshift(item); await save();

    try {
      const guild = await client.guilds.fetch(GUILD_ID);
      const channel = await guild.channels.fetch('1583303434004725810');

      if (!channel || !channel.isTextBased()) {
        throw new Error('Anketų pranešimų kanalas nerastas arba nėra tekstinis.');
      }

      await channel.send(
        `💌 **Gauta nauja EuphoriaRP administracijos anketa #${item.id}**\n` +
        `Kandidatas: **${escapeHtml(user.username)}** (Discord ID: ${user.id})\n` +
        `Peržiūra: ${baseUrl}/anketa/admin`
      );

      console.log('[ANKETA] Pranešimas į atrankų kanalą sėkmingai išsiųstas.');
    } catch (error) {
      console.error('[ANKETA] Nepavyko išsiųsti pranešimo savininkui:', error);
    }

    res.send(page('Anketa pateikta',`<section class="panel"><h1>💜 Sėkmės kandidatavime!</h1><p>Jūsų anketa <b>#${item.id}</b> perduota EuphoriaRP administracijai. Apie sprendimą informuosime Discord žinute.</p></section>`,user));
  });

  app.get('/anketa/admin', async (req, res) => {
    const user = getUser(req);
    if (!user) return res.redirect('/anketa');

    try {
      const staff = await getStaff(user);

      if (!staff.reviewer) {
        return res.status(403).send(
          page('Prieiga negalima',
            '<section class="panel"><h1>Prieiga negalima</h1><p>Šis puslapis skirtas EuphoriaRP administracijos vertintojams.</p></section>',
            user
          )
        );
      }

      const apps = [...store.applications].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );

      const total = apps.length;
      const pending = apps.filter(a => a.status === 'pending').length;
      const secondStage = apps.filter(a => a.status === 'second_stage').length;
      const accepted = apps.filter(a => a.status === 'accepted').length;
      const rejected = apps.filter(a => a.status === 'rejected').length;

      const cards = apps.map(a => `
        <article class="appitem">
          <div class="row">
            <h3>Anketa #${a.id} • ${escapeHtml(a.username)}</h3>
            <span class="tag">${escapeHtml(a.statusLabel)}</span>
          </div>

          <p class="small muted">
            Discord ID: ${a.userId}
            • Pateikta: ${new Date(a.createdAt).toLocaleString('lt-LT')}
          </p>

          <a class="btn secondary" href="/anketa/admin/${a.id}">
            Peržiūrėti anketą
          </a>
        </article>
      `).join('') || '<p>Kol kas anketų nėra.</p>';

      const dashboard = `
        <section class="panel">
          <h1>Administravimo skydelis</h1>
          <p>Gautos EuphoriaRP administracijos kandidatų anketos.</p>

          <div class="grid">
            <div>
              <h2>${total}</h2>
              <p class="muted">Iš viso anketų</p>
            </div>

            <div>
              <h2>${pending}</h2>
              <p class="muted">Laukia peržiūros</p>
            </div>

            <div>
              <h2>${secondStage}</h2>
              <p class="muted">Antras etapas</p>
            </div>

            <div>
              <h2>${accepted}</h2>
              <p class="muted">Priimta</p>
            </div>

            <div>
              <h2>${rejected}</h2>
              <p class="muted">Atmesta</p>
            </div>
          </div>
        </section>

        <section class="panel">
          <h2>Kandidatų anketos</h2>
          ${cards}
        </section>
      `;

      res.send(page('Administravimo skydelis', dashboard, user));

    } catch (e) {
      console.error('[ANKETA] Admin access:', e);
      res.status(500).send(
        'Nepavyko patikrinti administratoriaus teisių.'
      );
    }
  });

  app.get('/anketa/admin/:id', async(req,res)=>{
    const user=getUser(req);if(!user)return res.redirect('/anketa');
    try{const staff=await getStaff(user);if(!staff.reviewer)return res.sendStatus(403);const a=store.applications.find(x=>x.id===Number(req.params.id));if(!a)return res.sendStatus(404);
      const answers=SECTIONS.map(s=>`<section class="panel"><h2>${escapeHtml(s.title)}</h2>${s.questions.map(q=>`<div class="question"><b>${escapeHtml(q.label)}</b><div class="answer">${escapeHtml(a.answers[q.id]||'—')}</div></div>`).join('')}</section>`).join('');
              const actions=`<form method="post" action="/anketa/admin/${a.id}/sprendimas"><label for="notes">Vertintojo komentaras kandidatui</label><textarea id="notes" name="notes" maxlength="3000">${escapeHtml(a.reviewerNotes)}</textarea><label for="status">Sprendimas</label><select id="status" name="status"><option value="pending">Laukia peržiūros</option><option value="second_stage">Kviesti į antrą etapą</option>${staff.owner?'<option value="accepted">Priimti</option><option value="rejected">Atmesti</option>':''}</select><p><button class="btn" type="submit">Išsaugoti sprendimą</button> <a class="btn secondary" href="/anketa/admin">Grįžti</a></p></form>`;
      res.send(page(`Anketa #${a.id}`,`<section class="panel"><h1>Anketa #${a.id}</h1><p>${escapeHtml(a.username)} • <span class="tag">${escapeHtml(a.statusLabel)}</span></p><p class="muted">Pateikta ${new Date(a.createdAt).toLocaleString('lt-LT')}</p></section>${answers}<section class="panel"><h2>Vertinimas</h2>${staff.owner||staff.reviewer?actions:''}</section>`,user));
    }catch(e){console.error('[ANKETA] Peržiūra:',e);res.status(500).send('Nepavyko atidaryti anketos.');}
  });
  app.post('/anketa/admin/:id/sprendimas', express.urlencoded({extended:false,limit:'10kb'}), async(req,res)=>{
    const user=getUser(req);if(!user)return res.redirect('/anketa');
    try{const staff=await getStaff(user);if(!staff.reviewer)return res.sendStatus(403);const a=store.applications.find(x=>x.id===Number(req.params.id));if(!a)return res.sendStatus(404);
      const status=req.body.status;const allowed=staff.owner?['pending','second_stage','accepted','rejected']:['pending','second_stage'];if(!allowed.includes(status))return res.sendStatus(403);
      const labels={pending:'Laukia peržiūros',second_stage:'Kviesti į antrą etapą',accepted:'Priimta',rejected:'Atmesta'};a.status=status;a.statusLabel=labels[status];a.reviewerNotes=String(req.body.notes||'').trim().slice(0,3000);a.updatedAt=new Date().toISOString();a.history.push({by:user.id,action:labels[status],at:a.updatedAt,notes:a.reviewerNotes});await save();
      const dm=`💜 EuphoriaRP • Administracijos atranka\n\nJūsų anketa #${a.id}: **${labels[status]}**.${a.reviewerNotes?`\n\nKomentaras: ${a.reviewerNotes}`:''}`;
      try{const candidate=await client.users.fetch(a.userId);await candidate.send(dm);}catch(e){console.error('[ANKETA] Nepavyko išsiųsti kandidato DM:',e.message);}
      res.redirect(`/anketa/admin/${a.id}`);
    }catch(e){console.error('[ANKETA] Sprendimas:',e);res.status(500).send('Nepavyko išsaugoti sprendimo.');}
  });
  app.post('/anketa/admin/:id/istrinti', express.urlencoded({ extended: false }), async (req, res) => {
    const user = getUser(req);
    if (!user) return res.redirect('/anketa');

    try {
        const staff = await getStaff(user);

        if (!staff.owner) {
            return res.status(403).send('Neturite teisės ištrinti anketos.');
        }

        const index = store.applications.findIndex(
            a => a.id === Number(req.params.id)
        );

        if (index === -1) {
            return res.status(404).send('Anketa nerasta.');
        }

        store.applications.splice(index, 1);
        await save();

        res.redirect('/anketa/admin');
    } catch (error) {
        console.error('[ANKETA] Nepavyko ištrinti anketos:', error);
        res.status(500).send('Nepavyko ištrinti anketos.');
    }
  });
};
