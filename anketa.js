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
  fs.mkdirSync(dataDir, { recursive: true });

  // Klausimus galėsite keisti čia, kai pateiksite galutinį anketos tekstą.
  const SECTIONS = [
    { title: 'I. Informacija apie kandidatą', intro: 'Pateikite pagrindinę informaciją apie save.', questions: [
      { id: 'age', label: 'Kiek jums metų?', type: 'text', required: true },
      { id: 'rp_name', label: 'Koks jūsų veikėjo vardas ir pavardė?', type: 'text', required: true },
      { id: 'experience', label: 'Papasakokite apie savo patirtį GTA V RP ir administracijoje.', type: 'long', required: true }
    ]},
    { title: 'II. Teorinės žinios', intro: 'Atsakykite savais žodžiais, išsamiai.', questions: [
      { id: 'rule_knowledge', label: 'Kaip suprantate kokybišką RolePlay ir taisyklių laikymąsi?', type: 'long', required: true },
      { id: 'admin_role', label: 'Kokia, jūsų nuomone, yra pagrindinė administratoriaus atsakomybė?', type: 'long', required: true }
    ]},
    { title: 'III. Situacijų analizė', intro: 'Įvertinkite situacijas ir paaiškinkite savo sprendimą.', questions: [
      { id: 'situation_1', label: 'Du žaidėjai pateikia prieštaringus skundus. Kaip elgtumėtės?', type: 'long', required: true },
      { id: 'situation_2', label: 'Pastebite, kad jūsų draugas pažeidė serverio taisykles. Ką darote?', type: 'long', required: true }
    ]},
    { title: 'IV. Motyvacija ir praktinės užduotys', intro: 'Parodykite, kaip pritaikytumėte žinias praktikoje.', questions: [
      { id: 'motivation', label: 'Kodėl norite prisijungti prie EuphoriaRP administracijos?', type: 'long', required: true },
      { id: 'availability', label: 'Kiek laiko per savaitę galėtumėte skirti administratoriaus pareigoms?', type: 'text', required: true },
      { id: 'extra', label: 'Ką norėtumėte pagerinti EuphoriaRP komandoje?', type: 'long', required: true }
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
      :root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#0d0913;color:#f5efff;font:15px Arial,sans-serif;background-image:radial-gradient(ellipse at 15% 0%,#32164c 0,transparent 42%)}a{color:#d99aff}header{display:flex;justify-content:space-between;align-items:center;padding:22px max(5vw,20px);border-bottom:1px solid #392449}header b{font-size:20px;color:#dfb0ff}.wrap{max-width:980px;margin:42px auto;padding:0 18px}.panel{background:#17111f;border:1px solid #49305b;border-radius:16px;padding:26px;margin:18px 0;box-shadow:0 12px 40px #0005}h1{font-size:30px;margin:0 0 10px}h2{font-size:21px;color:#e0b6ff;margin:0 0 12px}p{color:#c9bdd3;line-height:1.6}.muted{color:#a99bb5}.btn{display:inline-block;background:#a94cdb;color:white;border:0;border-radius:9px;padding:12px 18px;text-decoration:none;font-weight:bold;cursor:pointer}.btn.secondary{background:#34233f}.btn.danger{background:#8c345b}label{display:block;font-weight:bold;margin:20px 0 8px}input,textarea,select{width:100%;background:#0e0a14;color:white;border:1px solid #594269;border-radius:8px;padding:12px;font:inherit}textarea{min-height:120px;resize:vertical}.question{padding:16px 0;border-top:1px solid #392b45}.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}.tag{padding:5px 9px;border-radius:20px;background:#392349;color:#e4c3ff;font-size:12px}.appitem{border:1px solid #49305b;border-radius:12px;padding:18px;margin:12px 0;background:#120d19}.appitem h3{margin:0 0 8px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}.answer{white-space:pre-wrap;background:#0f0b15;border-radius:8px;padding:12px;color:#eee;margin-top:8px}.small{font-size:13px}.topnav{display:flex;gap:14px;align-items:center}
      </style></head><body><header><b>💜 EuphoriaRP</b><div class="topnav">${user ? `<span class="muted">${escapeHtml(user.username)}</span><a href="/anketa/logout">Atsijungti</a>` : ''}</div></header><main class="wrap">${body}</main></body></html>`;
  }
  function loginPage(req, res, next) {
    const user = getUser(req);
    if (user) return next(user);
    const state = crypto.randomBytes(24).toString('hex');
    states.set(state, Date.now() + 10 * 60000);
    const url = new URL('https://discord.com/oauth2/authorize');
    url.search = new URLSearchParams({ client_id: DISCORD_CLIENT_ID, redirect_uri: callbackUrl, response_type: 'code', scope: 'identify', state }).toString();
    res.send(page('Administracijos anketa', `<section class="panel"><h1>Administracijos anketa</h1><p>Prisijunkite per Discord paskyrą, kad galėtumėte užpildyti EuphoriaRP administracijos atrankos anketą.</p><a class="btn" href="${url}">Prisijungti per Discord</a></section>`));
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
    const sections = SECTIONS.map((section,i) => `<section class="panel"><h2>${escapeHtml(section.title)}</h2><p>${escapeHtml(section.intro)}</p>${section.questions.map(q=>`<div class="question"><label for="${q.id}">${escapeHtml(q.label)}${q.required?' *':''}</label>${q.type==='long'?`<textarea id="${q.id}" name="${q.id}" ${q.required?'required':''} maxlength="5000"></textarea>`:`<input id="${q.id}" name="${q.id}" ${q.required?'required':''} maxlength="300">`}</div>`).join('')}</section>`).join('');
    res.send(page('Administracijos anketa', `<section class="panel"><h1>EuphoriaRP administracijos atranka</h1><p>Užpildykite visus privalomus laukus. Atsakymus pateikite savarankiškai ir išsamiai.</p><span class="tag">Prisijungta: ${escapeHtml(user.username)}</span></section><form method="post" action="/anketa/pateikti">${sections}<section class="panel"><button class="btn" type="submit">Pateikti anketą</button></section></form>`, user));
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
    const answers={}; for(const section of SECTIONS) for(const q of section.questions){const value=String(req.body[q.id]||'').trim();if(q.required&&!value)return res.status(400).send(page('Trūksta atsakymo',`<section class="panel"><h1>Užpildykite visus privalomus laukus</h1><a class="btn" href="/anketa">Grįžti į anketą</a></section>`,user));answers[q.id]=value;}
    if(store.applications.some(a=>a.userId===user.id&&['pending','second_stage'].includes(a.status)))return res.status(409).send(page('Anketa jau pateikta','<section class="panel"><h1>Anketa jau pateikta</h1></section>',user));
    const item={id:store.nextId++,userId:user.id,username:user.username,answers,status:'pending',statusLabel:'Laukia peržiūros',reviewerNotes:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),history:[{by:user.id,action:'Pateikė anketą',at:new Date().toISOString()}]};
    store.applications.unshift(item); await save();
    try {
      const guild = await client.guilds.fetch(GUILD_ID);
      const members = await guild.members.fetch();
      const ownerMember = members.find(m => m.roles.cache.has(OWNER_ROLE_ID));
      if (ownerMember) await ownerMember.send(`💜 Gauta nauja EuphoriaRP administracijos anketa #${item.id} nuo ${user.username}. Peržiūra: ${baseUrl}/anketa/admin`);
      else console.warn('[ANKETA] Nerastas narys su savininko role – pranešimas neišsiųstas.');
    } catch(e){console.error('[ANKETA] Nepavyko išsiųsti pranešimo savininkui:',e.message);}
    res.send(page('Anketa pateikta',`<section class="panel"><h1>💜 Anketa sėkmingai pateikta!</h1><p>Jūsų anketa <b>#${item.id}</b> perduota EuphoriaRP administracijai. Apie sprendimą informuosime Discord žinute.</p></section>`,user));
  });
  app.get('/anketa/admin', async (req,res) => {
    const user=getUser(req); if(!user)return res.redirect('/anketa');
    try { const staff=await getStaff(user); if(!staff.reviewer)return res.status(403).send(page('Prieiga negalima','<section class="panel"><h1>Prieiga negalima</h1><p>Šis puslapis skirtas EuphoriaRP administracijos vertintojams.</p></section>',user));
      const cards=store.applications.map(a=>`<article class="appitem"><div class="row"><h3>Anketa #${a.id} • ${escapeHtml(a.username)}</h3><span class="tag">${escapeHtml(a.statusLabel)}</span></div><p class="small muted">Discord ID: ${a.userId} • Pateikta: ${new Date(a.createdAt).toLocaleString('lt-LT')}</p><a class="btn secondary" href="/anketa/admin/${a.id}">Peržiūrėti anketą</a></article>`).join('')||'<p>Kol kas anketų nėra.</p>';
      res.send(page('Administravimo skydelis',`<section class="panel"><h1>Administravimo skydelis</h1><p>Gautos administracijos kandidatų anketos.</p><div class="grid"><div><h2>${store.applications.length}</h2><p class="muted">Iš viso anketų</p></div><div><h2>${store.applications.filter(a=>a.status==='pending').length}</h2><p class="muted">Laukia peržiūros</p></div></div></section><section class="panel">${cards}</section>`,user));
    }catch(e){console.error('[ANKETA] Admin access:',e);res.status(500).send('Nepavyko patikrinti administratoriaus teisių.');}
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
  console.log('[ANKETA] Anketų sistema užregistruota: /anketa ir /anketa/admin');
};
