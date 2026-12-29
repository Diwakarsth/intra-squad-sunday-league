const APP_VERSION = "1.6";
const firebaseConfig = {
  apiKey: "AIzaSyAh6B75N8AK1TmIXUz1thxzoKxToeztf08",
  authDomain: "intra-squad-sunday-league.firebaseapp.com",
  projectId: "intra-squad-sunday-league",
  storageBucket: "intra-squad-sunday-league.firebasestorage.app",
  messagingSenderId: "390341357300",
  appId: "1:390341357300:web:22443b7f9fba6c7af838a1"
};

firebase.initializeApp(window.ISSL_FIREBASE_OVERRIDE || firebaseConfig);
// Direct photo upload configuration (Cloudinary free plan).
// Set these two values once after creating an unsigned image-only upload preset.
const CLOUDINARY_CLOUD_NAME = "w4yvxtsl";
const CLOUDINARY_UPLOAD_PRESET = "intra_squad_gallery";

const auth = firebase.auth();
const db = firebase.firestore();
let leagueRef = db.collection("league").doc("current");
const leagueConfigRef = db.collection("league").doc("config");
const mediaRef = db.collection("matchMedia");
const ADMIN_EMAIL = "admin@intrasquadleague.com";

const DEFAULT_COMPETITIONS = [
  {id:"S2_LEAGUE",group:"Season 2 (2026/27)",parentSeason:"Season 2",name:"League",fullName:"Intra Squad Sunday League — Season 2 • League",icon:"⚽",type:"league",status:"upcoming",startDate:"Sep 27, 2026",endDate:"Nov 22, 2026",format:"League",description:"Season 2 league competition with competition-specific squads and statistics."},
  {id:"S2_SUPER",group:"Season 2 (2026/27)",parentSeason:"Season 2",name:"Super Cup",fullName:"Intra Squad Sunday League — Season 2 • Super Cup",icon:"🏆",type:"super_cup",status:"upcoming",startDate:"TBD",endDate:"TBD",format:"Super Cup",description:"Season 2 Super Cup."},
  {id:"S1_LEAGUE",group:"Season 1 (2026)",parentSeason:"Season 1",name:"League",fullName:"Intra Squad Sunday League — Season 1 • League",icon:"⚽",type:"league_final",status:"completed",startDate:"Aug 9, 2026",endDate:"Aug 30, 2026",format:"League + Final",description:"Original Season 1 league data. This competition uses the preserved legacy Firebase document."},
  {id:"S1_SUPER",group:"Season 1 (2026)",parentSeason:"Season 1",name:"Super Cup",fullName:"Intra Squad Sunday League — Season 1 • Super Cup",icon:"🏆",type:"super_cup",status:"completed",startDate:"Aug 30, 2026",endDate:"Sep 6, 2026",format:"Super Cup",description:"Season 1 Super Cup."},
  {id:"DASHAIN_2026",group:"Other Tournaments",parentSeason:"",name:"Dashain Cup 2026",fullName:"Dashain Cup 2026",icon:"🐐",type:"league_final",status:"upcoming",startDate:"Oct 11, 2026",endDate:"TBD",format:"League + Final",description:"League stage followed by a Final between the top two teams."},
  {id:"NEWYEAR_2026",group:"Other Tournaments",parentSeason:"",name:"New Year Cup 2026",fullName:"New Year Cup 2026",icon:"🎉",type:"special",status:"upcoming",startDate:"Jan 3",endDate:"Jan 3",format:"11 v 11",description:"Special New Year Cup competition."}
];
let competitions = structuredClone(DEFAULT_COMPETITIONS);
let currentCompetitionId = "S1_LEAGUE";
let selectedCompetitionId = currentCompetitionId;
// Competition browsing is session-only. A fresh open/reload always starts on the Admin-selected Current competition.
try{ localStorage.removeItem("issl-selected-competition"); }catch{}
let unsubscribeCompetitionConfig = null;
let competitionConfigLoaded = false;

function competitionById(id){ return competitions.find(c=>c.id===id); }
function competitionDocRef(id){ return id==="S1_LEAGUE" ? db.collection("league").doc("current") : db.collection("league").doc(`competition_${id}`); }
function competitionLabel(id=selectedCompetitionId){ const c=competitionById(id); return c?.fullName || c?.name || "Competition"; }
function competitionShortLabel(id=selectedCompetitionId){ const c=competitionById(id); return c?.parentSeason ? `${c.parentSeason} • ${escapeHtml(c.name)}` : (c?.name||"Competition"); }
function competitionStatus(c){ return String(c?.status||"upcoming").toLowerCase(); }

let isAdmin = false;
let adminArea="dashboard",adminMatchPane="live";
let cloudReady = false;
let unsubscribeLeague = null;
let unsubscribeMedia = null;
let allMatchMedia = [];
let matchMedia = [];
let expandedFixtureId = "";

const TEAM_MEDIA = {
  T1: {logo: "No Stamina Hustlers Logo.png", jersey: "No Stamina Hustlers Jersey.png"},
  T2: {logo: "Momo Strikers Logo.png", jersey: "Momo Strikers Jersey.png"},
  T3: {logo: "Jhyap Warriors Logo.png", jersey: "Jhyap Warriors Jersey.png"}
};

const TEAM_DETAILS = {
  T1: {owner:"Gyalpo Yonjan",sponsors:["Sunil Thapa","Kshitij Sampang Rai","Sijan Gautam","Abhi Siwakoti"]},
  T2: {owner:"Udhab KC",sponsors:["Santosh Karki","Sandesh Thapa","Bhupen Shahi","Pratik Shahi"]},
  T3: {owner:"Rajesh Thapa",sponsors:["Anil Thapa","Aman KC","Mahadev Thapa"]}
};

const REMAINING_FIXTURE_UPDATES = {
  M3:{home:"T3",away:"T2",date:"08/16/2026",time:"8:30 AM"},
  M4:{home:"T3",away:"T1",date:"08/16/2026",time:"9:30 AM"},
  M5:{home:"T1",away:"T3",date:"08/23/2026",time:"8:30 AM"},
  M6:{home:"T1",away:"T2",date:"08/23/2026",time:"9:30 AM"}
};

const DEFAULT_FUTURE_EVENTS = [
  {date:"August 30",icon:"🏆",title:"League Final",details:[]},
  {date:"September 6",icon:"🏆",title:"Super Cup Final",details:[]},
  {date:"September 13–20",icon:"⏸️",title:"Break / Player Auction",details:[]},
  {date:"September 27",icon:"⚽️",title:"New League Season Starts",details:["10-week league format","League-only format"]},
  {date:"October 11",icon:"🐐",title:"Dashain Cup 2026",details:["League + Final","Top 2 teams qualify for the Final"]},
  {date:"October 18",icon:"⏸️",title:"Dashain Break",details:[]},
  {date:"October 25",icon:"⚽️",title:"League Resumes",details:[]},
  {date:"December 20",icon:"🏆",title:"League Cup Final",details:[]},
  {date:"December 27",icon:"🏆",title:"Super Cup Final",details:[]},
  {date:"January 3",icon:"🎉",title:"New Year Cup",details:["11 vs. 11","Married 🆚 Unmarried"]}
];

// Global announcements are stored separately from competition fixtures in league/config.
let futureEvents = defaultFutureEvents();
let futureConfigReady=false, futureEventDraft=null, futureEventSaving=false;
function defaultFutureEvents(){return DEFAULT_FUTURE_EVENTS.map((e,i)=>({...structuredClone(e),id:"announcement-"+(i+1)}));}
function futureEventsFromConfig(cfg){
  return Array.isArray(cfg?.futureEvents)?structuredClone(cfg.futureEvents):defaultFutureEvents();
}
function futureEventsKey(events){return JSON.stringify(canonical(events));}

const seed = {
  teams: [
    {id:"T1", name:"No Stamina Hustlers", color:"#d4a514"},
    {id:"T2", name:"MoMo Strikers", color:"#c92c2c"},
    {id:"T3", name:"Jhyap Warriors", color:"#6b3bbd"}
  ],
  players: [
  {
    "id": "P1",
    "name": "Sandesh Shrestha",
    "teamId": "T2",
    "captain": true,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P2",
    "name": "Subodh Khadka",
    "teamId": "T2",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P3",
    "name": "Bimal Magar",
    "teamId": "T2",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P4",
    "name": "Bijay Badal",
    "teamId": "T2",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P5",
    "name": "Bijay Devkota",
    "teamId": "T2",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P6",
    "name": "Sudip Giri",
    "teamId": "T2",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P7",
    "name": "Diwakar Shrestha",
    "teamId": "T2",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P8",
    "name": "Roshan Acharya",
    "teamId": "T2",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P9",
    "name": "Prabhakar Shrestha",
    "teamId": "T1",
    "captain": true,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P10",
    "name": "Subash KC",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P11",
    "name": "Riman Bastola",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P12",
    "name": "Delli Raj Poudel",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P13",
    "name": "Sonam Sherpa",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P14",
    "name": "Pradip Rokka",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P15",
    "name": "Bhuwan Chaudhary",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P16",
    "name": "Ashmit Tamang",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P17",
    "name": "Bishal Dong",
    "teamId": "T1",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P18",
    "name": "Nirmal Ghising",
    "teamId": "T3",
    "captain": true,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P19",
    "name": "Bigyan Shrestha",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P20",
    "name": "Sabin Shrestha",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P21",
    "name": "Shahil",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P22",
    "name": "Gobind Thapa",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P23",
    "name": "Rohit Thapa",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P24",
    "name": "Samir",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P25",
    "name": "Ashish Bartaula",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P26",
    "name": "Suliz Basnet",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  },
  {
    "id": "P27",
    "name": "Subash Thokar",
    "teamId": "T3",
    "captain": false,
    "number": "",
    "position": "",
    "photo": ""
  }
],
  fixtures: [
  {
    "id": "M1",
    "week": 1,
    "home": "T2",
    "away": "T1",
    "date": "08/09/2026",
    "time": "8:30 AM",
    "venue": "De Anza High School",
    "homeScore": null,
    "awayScore": null
  },
  {
    "id": "M2",
    "week": 1,
    "home": "T2",
    "away": "T3",
    "date": "08/09/2026",
    "time": "9:30 AM",
    "venue": "De Anza High School",
    "homeScore": null,
    "awayScore": null
  },
  {
    "id": "M3",
    "week": 2,
    "home": "T3",
    "away": "T2",
    "date": "08/16/2026",
    "time": "8:30 AM",
    "venue": "De Anza High School",
    "homeScore": null,
    "awayScore": null
  },
  {
    "id": "M4",
    "week": 2,
    "home": "T3",
    "away": "T1",
    "date": "08/16/2026",
    "time": "9:30 AM",
    "venue": "De Anza High School",
    "homeScore": null,
    "awayScore": null
  },
  {
    "id": "M5",
    "week": 3,
    "home": "T1",
    "away": "T3",
    "date": "08/23/2026",
    "time": "8:30 AM",
    "venue": "De Anza High School",
    "homeScore": null,
    "awayScore": null
  },
  {
    "id": "M6",
    "week": 3,
    "home": "T1",
    "away": "T2",
    "date": "08/23/2026",
    "time": "9:30 AM",
    "venue": "De Anza High School",
    "homeScore": null,
    "awayScore": null
  },
  {
    "id": "F1",
    "week": 4,
    "home": "FINAL1",
    "away": "FINAL2",
    "date": "08/30/2026",
    "time": "9:00 AM",
    "venue": "De Anza High School",
    "homeScore": null,
    "awayScore": null
  }
],
  events: [],
  settings: { liveStandings: true }
};

let data = structuredClone(seed);

function emptyCompetitionData(){
  return {teams:structuredClone(seed.teams),players:[],fixtures:[],events:[],settings:{liveStandings:true}};
}
function normalizeCompetitionData(remote){
  const base = selectedCompetitionId==="S1_LEAGUE" ? structuredClone(seed) : emptyCompetitionData();
  const fixtures=(Array.isArray(remote?.fixtures)?remote.fixtures:base.fixtures).map(f=>{
    const update=selectedCompetitionId==="S1_LEAGUE" ? REMAINING_FIXTURE_UPDATES[f.id] : null;
    return update && normalizedStatus(f)!=="finished" ? {...f,...update} : f;
  });
  return {
    teams:Array.isArray(remote?.teams)?remote.teams:base.teams,
    players:Array.isArray(remote?.players)?remote.players:base.players,
    fixtures,
    events:(Array.isArray(remote?.events)?remote.events:[]).map((event,index)=>({...event,id:event.id||`LEGACY-${event.matchId||"MATCH"}-${event.createdAtMs||event.minute||0}-${index}`})),
    settings:{...(remote?.settings||{}),liveStandings:remote?.settings?.liveStandings!==false}
  };
}

function filterMediaForSelectedCompetition(){
  matchMedia=allMatchMedia.filter(m=>{
    const cid=String(m.competitionId||"");
    return cid ? cid===selectedCompetitionId : selectedCompetitionId==="S1_LEAGUE";
  });
}

function switchCompetition(id,{openHome=false}={}){
  if(!competitionById(id))return;
  if(selectedCompetitionId!==id){data=emptyCompetitionData();cloudReady=false;}
  selectedCompetitionId=id;
  upcomingFixtureSlideIndex=0;
  leagueRef=competitionDocRef(id);
  expandedFixtureId="";
  filterMediaForSelectedCompetition();
  render();
  startLiveData();
  renderGallery();
  renderAdminGallery();
  if(openHome)activateTab("home");
}

function startCompetitionConfig(){
  if(unsubscribeCompetitionConfig)unsubscribeCompetitionConfig();
  unsubscribeCompetitionConfig=leagueConfigRef.onSnapshot({includeMetadataChanges:true},async snap=>{
    futureConfigReady=Boolean(snap.exists&&!snap.metadata?.fromCache&&!snap.metadata?.hasPendingWrites);
    futureEvents=futureEventsFromConfig(snap.exists?snap.data():null);
    const firstConfigLoad=!competitionConfigLoaded;
    competitionConfigLoaded=true;
    let selectionChanged=false;
    if(snap.exists){
      const cfg=snap.data()||{};
      if(Array.isArray(cfg.competitions)&&cfg.competitions.length)competitions=cfg.competitions;
      currentCompetitionId=cfg.currentCompetitionId && competitionById(cfg.currentCompetitionId)?cfg.currentCompetitionId:currentCompetitionId;
      // On every fresh page/app load, use the competition Admin marked Current.
      // After that, visitors may browse another competition without changing the default for their next visit.
      if(firstConfigLoad){
        selectedCompetitionId=competitionById(routeCompetition())?routeCompetition():currentCompetitionId;
        selectionChanged=true;
      }else if(!competitionById(selectedCompetitionId)){
        selectedCompetitionId=currentCompetitionId;
        selectionChanged=true;
      }
    }else if(isAdmin){
      await leagueConfigRef.set({competitions:structuredClone(DEFAULT_COMPETITIONS),currentCompetitionId,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
    }
    if(firstConfigLoad || selectionChanged){
      leagueRef=competitionDocRef(selectedCompetitionId);
      filterMediaForSelectedCompetition();
      startLiveData();
      renderGallery();
      renderAdminGallery();
    }
    renderCompetitionUI();
    renderFutureEvents();
    if(firstConfigLoad && competitionById(routeCompetition()))activateTab("home");
  },err=>{
    console.warn("Competition config unavailable",err);
    futureConfigReady=false;renderFutureEvents();
    // Offline/config failure fallback: open the built-in current competition instead of leaving Home empty.
    if(!competitionConfigLoaded){
      competitionConfigLoaded=true;
      selectedCompetitionId=currentCompetitionId;
      leagueRef=competitionDocRef(selectedCompetitionId);
      startLiveData();
    }
    renderCompetitionUI();
  });
}

function renderCompetitionUI(){
  const current=competitionById(selectedCompetitionId)||DEFAULT_COMPETITIONS[0];
  const context=document.querySelector("#competitionContextName"); if(context)context.textContent=competitionShortLabel();
  const homeTitle=document.querySelector("#homeCompetitionTitle"); if(homeTitle)homeTitle.textContent=competitionShortLabel();
  const homeMeta=document.querySelector("#homeCompetitionMeta"); if(homeMeta)homeMeta.textContent=`${current?.format||"Competition"}${current?.startDate?` • ${current.startDate}${current.endDate&&current.endDate!==current.startDate?` – ${current.endDate}`:""}`:""}`;
  [["fixturesCompetitionName","Fixtures"],["standingsCompetitionName","Standings"],["teamsCompetitionName","Teams"],["statsCompetitionName","Stats"]].forEach(([id])=>{const el=document.querySelector("#"+id);if(el)el.textContent=competitionShortLabel();});
  const shortcuts=document.querySelector("#homeCompetitionShortcuts");
  if(shortcuts)shortcuts.innerHTML=competitions.map(c=>`<button type="button" data-competition-id="${escapeHtml(c.id)}">${escapeHtml(c.icon||"🏆")} ${escapeHtml(competitionShortLabel(c.id))}</button>`).join("");
  const groups=[...new Set(competitions.map(c=>c.group||"Other Competitions"))];
  const catalog=document.querySelector("#competitionsCatalog");
  if(catalog)catalog.innerHTML=groups.map(group=>`<div class="competition-group"><div class="competition-group-title">${escapeHtml(group)}</div>${competitions.filter(c=>(c.group||"Other Competitions")===group).map(c=>`<div class="competition-item ${c.id===selectedCompetitionId?"active":""}" role="link" tabindex="0" data-competition-id="${escapeHtml(c.id)}"><div class="competition-icon">${escapeHtml(c.icon||"🏆")}</div><div><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(c.startDate||"TBD")}${c.endDate&&c.endDate!==c.startDate?` – ${escapeHtml(c.endDate)}`:""} • ${escapeHtml(c.format||"Competition")}</small></div><span class="status-chip ${competitionStatus(c)}">${c.id===currentCompetitionId?"Current":competitionStatus(c)}</span></div>`).join("")}</div>`).join("");
  const overview=document.querySelector("#competitionOverviewCard");
  if(overview && current)overview.innerHTML=`<div class="competition-overview-hero"><div><div class="muted">Selected Competition</div><h2>${escapeHtml(current.icon||"🏆")} ${escapeHtml(current.fullName||current.name)}</h2><div class="muted">${escapeHtml(current.description||"")}</div></div><span class="status-chip ${competitionStatus(current)}">${current.id===currentCompetitionId?"Current":competitionStatus(current)}</span></div><div class="competition-format"><strong>Format: ${escapeHtml(current.format||"Competition")}</strong>${current.type==="league_final"?`<div class="qualification-flow"><span>League Stage</span><b>→</b><span>Top 2</span><b>→</b><span>Final</span></div><div class="muted" style="margin-top:8px">Positions 1 and 2 qualify for the Final. Final team names resolve automatically when the league stage is complete.</div>`:""}</div><button class="btn" type="button" data-view-selected-competition style="margin-top:12px">View ${escapeHtml(current.name)}</button>`;
  const detail=document.querySelector("#competitionDetailContent");
  if(detail&&current){
    const rows=standings();
    const all=sortedFixtures();
    const played=all.filter(f=>normalizedStatus(f)==="finished");
    const future=all.filter(f=>normalizedStatus(f)!=="finished");
    detail.innerHTML=`<div class="competition-detail-top"><h3>${escapeHtml(current.fullName||current.name)} — Competition Overview</h3><p>${escapeHtml(current.description||"Explore the competition's teams, table and matches.")}</p><div class="competition-detail-stats"><span><strong>${data.teams.length}</strong> Teams</span><span><strong>${all.length}</strong> Fixtures</span><span><strong>${played.length}</strong> Completed</span><span><strong>${future.length}</strong> Remaining</span></div></div><div class="competition-detail-grid"><div class="competition-detail-panel"><h4>Standings</h4>${rows.length?`<div class="competition-mini-table">${rows.map((r,i)=>`<div><span>${i+1}. ${escapeHtml(r.team.name)}</span><strong>${r.pts} pts</strong></div>`).join("")}</div>`:'<p>No standings yet.</p>'}<button class="btn" data-open-tab="standings" type="button">Full Standings</button></div><div class="competition-detail-panel"><h4>Fixtures & Results</h4>${all.length?all.slice(0,8).map(f=>`<div class="competition-fixture-mini"><small>${matchLabel(f)} · Week ${displayWeek(f)} · ${escapeHtml(f.date||"TBA")}</small><div>${escapeHtml(teamName(f.home))} <strong>${hasScore(f)?`${f.homeScore}–${f.awayScore}`:"vs"}</strong> ${escapeHtml(teamName(f.away))}</div></div>`).join(""):'<p>No fixtures scheduled.</p>'}<button class="btn" data-open-tab="fixtures" type="button">All Fixtures</button></div><div class="competition-detail-panel"><h4>Participating Teams</h4>${data.teams.map(t=>`<button type="button" class="competition-team-link" data-open-team="${escapeHtml(t.id)}">${logoHtml(t.id)} ${escapeHtml(t.name)} →</button>`).join("")||'<p>No teams registered.</p>'}<button class="btn" data-open-tab="teams" type="button">Teams & Players</button></div></div>`;
  }
  const list=document.querySelector("#competitionSwitcherList");
  if(list)list.innerHTML=competitions.map(c=>`<button class="competition-switch-option ${c.id===selectedCompetitionId?"selected":""}" type="button" data-switch-competition="${c.id}"><span>${escapeHtml(c.icon||"🏆")}</span><span><strong>${escapeHtml(c.parentSeason?`${c.parentSeason} — `:"")}${escapeHtml(c.name)}</strong><small>${escapeHtml(c.format||"")}</small></span><span class="status-chip ${competitionStatus(c)}">${c.id===currentCompetitionId?"Current":competitionStatus(c)}</span></button>`).join("");
  const adminSelect=document.querySelector("#adminCompetitionSelect");
  if(adminSelect){const old=adminSelect.value;adminSelect.innerHTML=competitions.map(c=>`<option value="${c.id}">${escapeHtml(c.parentSeason?`${c.parentSeason} — `:"")}${escapeHtml(c.name)}</option>`).join("");adminSelect.value=competitions.some(c=>c.id===old)?old:selectedCompetitionId;}
  const statusSel=document.querySelector("#adminCompetitionStatus");if(statusSel){statusSel.value=competitionStatus(competitionById(adminSelect?.value||selectedCompetitionId));}
  renderAdminDashboardContext();
}

async function save(){
  if(!isAdmin) throw new Error("Admin login required.");
  return saveV16();
}

function setStatus(message){
  document.querySelector("#adminStatus").textContent = message;
  renderAdminConnection();
}

function startLiveData(){
  if(unsubscribeLeague) unsubscribeLeague();
  const listeningCompetitionId=selectedCompetitionId;
  const ref=competitionDocRef(listeningCompetitionId);
  leagueRef=ref;
  startBroadcasts(listeningCompetitionId);
  unsubscribeLeague = ref.onSnapshot({includeMetadataChanges:true},async snapshot => {
    if(listeningCompetitionId!==selectedCompetitionId)return;
    cloudReady = !snapshot.metadata?.fromCache;
    rememberServerSnapshot(listeningCompetitionId,snapshot);
    if(snapshot.exists){
      data = normalizeCompetitionData(snapshot.data());
      setStatus(isAdmin ? `Admin connected • ${competitionShortLabel()} synced` : `${competitionShortLabel()} • Live data connected`);
      render();
      if(isAdmin&&cloudReady&&!snapshot.metadata?.hasPendingWrites)syncSuperWinner(listeningCompetitionId);
    } else {
      data = listeningCompetitionId==="S1_LEAGUE" ? structuredClone(seed) : emptyCompetitionData();
      setStatus(isAdmin ? `Admin connected • ${competitionShortLabel()} not initialized` : `${competitionShortLabel()} • No data yet`);
      render();
    }
  }, error => {
    console.error("Firestore listener error", error);
    cloudReady = false;
    setStatus("Unable to connect to competition data");
  });
}

function startMediaData(){
  if(unsubscribeMedia) unsubscribeMedia();
  unsubscribeMedia = mediaRef.orderBy("createdAtMs","desc").onSnapshot(snapshot=>{
    allMatchMedia = snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
    filterMediaForSelectedCompetition();
    renderGallery();
    renderAdminGallery();
    renderLiveMatch();
    if(expandedFixtureId) render();
  }, error=>{
    console.warn("Gallery listener error", error);
    allMatchMedia = [];
    matchMedia = [];
    renderGallery();
    renderAdminGallery();
  });
}


function backupFileName(){
  const now=new Date();
  const pad=n=>String(n).padStart(2,"0");
  return `issl-backup-${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}
function setBackupStatus(message){
  const el=document.querySelector("#backupStatus");
  if(el)el.textContent=message;
}
async function downloadLeagueBackup(){
  if(!isAdmin)return openLogin();
  try{
    setBackupStatus("Preparing backup…");
    const mediaSnapshot=await mediaRef.get();
    const gallery=mediaSnapshot.docs.map(doc=>({id:doc.id,...doc.data()})).filter(m=>m.competitionId?m.competitionId===selectedCompetitionId:selectedCompetitionId==="S1_LEAGUE");
    const backup={
      format:"ISSL_BACKUP",
      backupVersion:1,
      appVersion:APP_VERSION,
      competitionId:selectedCompetitionId,
      competition:structuredClone(competitionById(selectedCompetitionId)||{}),
      exportedAt:new Date().toISOString(),
      leagueData:structuredClone(data),
      matchMedia:gallery
    };
    const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;
    a.download=backupFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    setBackupStatus(`Backup downloaded • ${gallery.length} Gallery item${gallery.length===1?"":"s"} included.`);
  }catch(err){
    console.error("Backup failed",err);
    setBackupStatus("Backup failed.");
    alert(err.message||"Unable to create backup.");
  }
}
function validateLeagueBackup(backup){
  if(!backup || backup.format!=="ISSL_BACKUP")throw new Error("This is not an Intra Squad Sunday League backup file.");
  const d=backup.leagueData;
  if(!d || !Array.isArray(d.teams) || !Array.isArray(d.players) || !Array.isArray(d.fixtures) || !Array.isArray(d.events)){
    throw new Error("Backup is missing required league data.");
  }
  if(backup.matchMedia!=null && !Array.isArray(backup.matchMedia))throw new Error("Backup Gallery data is invalid.");
  return true;
}
async function restoreLeagueBackup(){
  if(!isAdmin)return openLogin();
  const input=document.querySelector("#restoreLeagueBackupFile");
  const file=input?.files?.[0];
  if(!file)return alert("Choose a backup JSON file first.");
  try{
    setBackupStatus("Reading backup…");
    const backup=JSON.parse(await file.text());
    validateLeagueBackup(backup);
    const gallery=Array.isArray(backup.matchMedia)?backup.matchMedia:[];
    const exported=backup.exportedAt?new Date(backup.exportedAt).toLocaleString():"unknown date";
    const ok=confirm(
      `Restore this backup?\n\nBackup date: ${exported}\nTeams: ${backup.leagueData.teams.length}\nPlayers: ${backup.leagueData.players.length}\nFixtures: ${backup.leagueData.fixtures.length}\nEvents: ${backup.leagueData.events.length}\nGallery items: ${gallery.length}\n\nThis will replace the CURRENT league data and Gallery records.`
    );
    if(!ok){setBackupStatus("Restore cancelled.");return;}
    const second=confirm("Final confirmation: replace the current live Firebase league data with this backup?");
    if(!second){setBackupStatus("Restore cancelled.");return;}
    setBackupStatus("Restoring league data…");
    await leagueRef.set({
      ...backup.leagueData,
      restoredAt:firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    setBackupStatus("Restoring Gallery records…");
    const current=await mediaRef.get();
    for(const doc of current.docs){
      const m=doc.data()||{};
      const belongs=m.competitionId?m.competitionId===selectedCompetitionId:selectedCompetitionId==="S1_LEAGUE";
      if(belongs)await doc.ref.delete();
    }
    for(const item of gallery){
      const {id,...payload}=item||{};
      if(!payload || typeof payload!=="object")continue;
      if(selectedCompetitionId!=="S1_LEAGUE")payload.competitionId=selectedCompetitionId;
      if(id)await mediaRef.doc(String(id)).set(payload);
      else await mediaRef.add(payload);
    }
    input.value="";
    setBackupStatus(`Restore completed successfully • ${gallery.length} Gallery item${gallery.length===1?"":"s"} restored.`);
    alert("Backup restored successfully. Live data will refresh automatically.");
  }catch(err){
    console.error("Restore failed",err);
    setBackupStatus("Restore failed. Current data may be partially changed; check the live site before making more edits.");
    alert(err.message||"Unable to restore backup.");
  }
}

const team = id => data.teams.find(t=>t.id===id);

function isFinalFixture(f){
  return Boolean(f && (f.isFinal===true || f.id==="F1" || f.home==="FINAL1" || f.away==="FINAL2"));
}
function leagueStageFixtures(){
  return data.fixtures.filter(f=>!isFinalFixture(f));
}
function leagueStageComplete(){
  const fixtures=leagueStageFixtures();
  return fixtures.length>0 && fixtures.every(f=>normalizedStatus(f)==="finished" && hasScore(f));
}
function resolvedFinalists(){
  if(!leagueStageComplete())return null;
  const table=standings();
  if(table.length<2)return null;
  return {home:table[0].team.id,away:table[1].team.id};
}
function actualFixtureTeamId(f,sideOrId){
  const raw=sideOrId==="home"?f?.home:sideOrId==="away"?f?.away:sideOrId;
  if(raw==="SUPER_PLAYOFF_WINNER")return superWinner(data)||"";
  if(raw==="FINAL1"){const r=resolvedFinalists();return r?.home||"";}
  if(raw==="FINAL2"){const r=resolvedFinalists();return r?.away||"";}
  return raw||"";
}
function teamName(id){
  if(id==="SUPER_PLAYOFF_WINNER")return team(superWinner(data))?.name||"Playoff winner";
  if(id==="FINAL1"){
    const r=resolvedFinalists();
    return r?team(r.home)?.name||"1st Place":"1st Place";
  }
  if(id==="FINAL2"){
    const r=resolvedFinalists();
    return r?team(r.away)?.name||"2nd Place":"2nd Place";
  }
  return team(id)?.name || "TBD";
}
function teamLogo(id){
  if(id==="SUPER_PLAYOFF_WINNER")return TEAM_MEDIA[superWinner(data)]?.logo||"";
  if(id==="FINAL1"){
    const r=resolvedFinalists();
    return r?TEAM_MEDIA[r.home]?.logo||"":"";
  }
  if(id==="FINAL2"){
    const r=resolvedFinalists();
    return r?TEAM_MEDIA[r.away]?.logo||"":"";
  }
  return TEAM_MEDIA[id]?.logo || "";
}
const logoHtml = (id, alt="") => teamLogo(id) ? `<img class="mini-team-logo" src="${encodeURI(teamLogo(id))}" alt="${alt || teamName(id)} logo">` : "";

function updateAuthUI(){
  const adminTab=document.querySelector("#adminTab");
  const authBtn=document.querySelector("#authBtn");
  const status=document.querySelector("#adminStatus");
  adminTab.classList.toggle("admin-hidden",!isAdmin);
  authBtn.textContent=isAdmin?"Admin Logout":"Admin Login";
  if(cloudReady) status.textContent=isAdmin?"Admin connected • Live data synced":"Live public data connected";
  if(!isAdmin && document.querySelector("#admin").classList.contains("active")) activateTab("home");
  document.querySelectorAll(".admin-return-strip").forEach(el=>el.hidden=!isAdmin);
  if(!isAdmin){showAdminArea("dashboard",false);clearAdminQuickGoal();}
}
function routeCompetition(){return new URLSearchParams(location.search).get("competition")||"";}
function openCompetitionPage(id){if(!competitionById(id))return;const url=new URL(location.href);url.searchParams.set("competition",id);history.pushState({},"",url);switchCompetition(id);activateTab("home");}
window.addEventListener("popstate",()=>{const id=routeCompetition();if(competitionById(id)){switchCompetition(id);activateTab("home");}else{switchCompetition(currentCompetitionId);activateTab("home");}});
document.querySelector("#homeCompetitionTitle")?.addEventListener("click",()=>openCompetitionPage(selectedCompetitionId));
document.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){const el=e.target.closest('[role="link"]');if(el){e.preventDefault();el.click();}}});
document.querySelector("#backCompetitionCatalog")?.addEventListener("click",()=>{const url=new URL(location.href);url.searchParams.delete("competition");history.pushState({},"",url);activateTab("competitions");});
function activateTab(tabId){
  if(tabId==="admin"&&!isAdmin){openLogin();return;}
  if(tabId==="admin")showAdminArea("dashboard",false);
  const detailMode=false;
  document.querySelector("#competitionsCatalog").hidden=detailMode;
  document.querySelector("#backCompetitionCatalog").hidden=!detailMode;
  if(tabId==="home"&&!routeCompetition()&&selectedCompetitionId!==currentCompetitionId){switchCompetition(currentCompetitionId);}
  if(tabId==="competitions"){const url=new URL(location.href);url.searchParams.delete("competition");if(url.href!==location.href)history.replaceState({},"",url);}

  const secondary=["standings","top-scorers","awards","gallery","future-events","admin"];
  const primary=secondary.includes(tabId)?"more":tabId;
  document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("active",b.dataset.tab===primary));
  document.querySelectorAll("main section").forEach(sec=>sec.classList.toggle("active",sec.id===tabId));
  window.scrollTo({top:0,behavior:"smooth"});
}


// Admin navigation is presentation-only; existing selectors and write handlers remain unchanged.
const adminAreaLabels={dashboard:"All admin tools",match:"Match Control",competitions:"Competitions",fixtures:"Fixtures",teams:"Teams & Players",broadcast:"Live TV",backup:"Backup & History"};
function renderAdminConnection(){
 const el=document.getElementById("adminDashboardConnection");if(!el)return;
 el.textContent=cloudReady?"Connected":"Connecting / offline";el.classList.toggle("online",cloudReady);
}
function renderAdminDashboardContext(){
 const el=document.getElementById("adminDashboardCompetition");if(el){
  const key=JSON.stringify(competitions.map(c=>[c.id,c.parentSeason,c.name]));
  if(el.dataset.optionsKey!==key){el.innerHTML=competitions.map(c=>'<option value="'+escapeHtml(c.id)+'">'+escapeHtml(c.parentSeason?c.parentSeason+" · "+c.name:c.name)+'</option>').join("");el.dataset.optionsKey=key;}
  el.value=selectedCompetitionId;
 }
 renderAdminConnection();
}
function clearAdminQuickGoal(){
 pendingGoalTeamId="";
 const cancel=document.getElementById("adminCancelQuickGoal");if(cancel)cancel.hidden=true;
 const help=document.getElementById("ownGoalHelp");if(help&&document.getElementById("eventType")?.value!=="Own Goal")help.style.display="none";
}
function syncAdminEventMatch(){
 const f=selectedControlMatch();if(!f)return;
 const event=document.getElementById("eventMatch"),manage=document.getElementById("manageEventMatch");
 if(event){event.value=f.id;refreshEventPlayerOptions();}
 if(manage){manage.value=f.id;renderEventManager();}
}
function showAdminMatchPane(name,scroll=true,sync=true){
 if(!["live","lineups","events","more"].includes(name))return;
 if(name!=="events")clearAdminQuickGoal();
 adminMatchPane=name;
 document.querySelectorAll("#admin [data-match-panel]").forEach(el=>el.hidden=el.dataset.matchPanel!==name);
 document.querySelectorAll(".admin-match-tabs [data-match-view]").forEach(btn=>{const active=btn.dataset.matchView===name;btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active));});
 if(name==="events"&&sync)syncAdminEventMatch();
 if(scroll)document.querySelector(".admin-match-tabs")?.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function renderAdminBroadcastPicker(f){
 const el=document.getElementById("adminBroadcastFixture");if(!el)return;
 const rows=sortedFixtures(),key=JSON.stringify(rows.map(x=>[x.id,fixtureAdminLabel(x)]));
 if(el.dataset.optionsKey!==key){el.innerHTML=rows.length?rows.map(x=>'<option value="'+escapeHtml(x.id)+'">'+escapeHtml(fixtureAdminLabel(x))+'</option>').join(""):'<option value="">No fixtures</option>';el.dataset.optionsKey=key;}
 el.disabled=!rows.length;
 el.value=f?.id||"";
}
function showAdminArea(name,scroll=true){
 if(["awards","future-events","gallery"].includes(name)){
  if(!isAdmin)return openLogin();
  activateTab(name);
  const target=document.getElementById(name==="awards"?"v16Awards":name==="gallery"?"galleryAdminPanel":"futureEventAdminTools");
  if(scroll&&target)setTimeout(()=>target.scrollIntoView({behavior:"smooth",block:"start"}),100);
  return;
 }
 if(!Object.prototype.hasOwnProperty.call(adminAreaLabels,name))return;
 if(name!=="dashboard"&&!isAdmin)return openLogin();
 if(name!=="match")clearAdminQuickGoal();
 adminArea=name;
 document.querySelectorAll("#admin [data-admin-panel]").forEach(el=>el.hidden=el.dataset.adminPanel!==name);
 const nav=document.getElementById("adminPanelNav");if(nav)nav.hidden=name==="dashboard";
 const title=document.getElementById("adminPanelTitle");if(title)title.textContent=adminAreaLabels[name];
 if(name==="match"){showAdminMatchPane("live",false);renderControlCenter();}
 if(name==="competitions"){const sel=document.getElementById("adminCompetitionSelect"),status=document.getElementById("adminCompetitionStatus");if(sel)sel.value=selectedCompetitionId;if(status)status.value=competitionStatus(competitionById(selectedCompetitionId));}
 if(name==="teams")loadRegisteredPlayers().catch(()=>{});
 if(name==="broadcast"){renderAdminBroadcastPicker(selectedControlMatch());renderBroadcastAdmin();}
 if(scroll)document.getElementById("admin")?.scrollIntoView({behavior:"smooth",block:"start"});
}
function adminMatchActionVisibility(f){
 const status=normalizedStatus(f),phase=f?.status,active=Boolean(f&&activeV16(f));
 const deciding=["penalties","decision_pending"].includes(phase),extraBreak=["extra_break","extra_paused"].includes(phase);
 return {
  startMatchBtn:Boolean(f&&status==="scheduled"),
  homeGoalBtn:Boolean(f&&status==="live"&&!deciding),
  awayGoalBtn:Boolean(f&&status==="live"&&!deciding),
  halfTimeBtn:Boolean(f&&status==="live"&&(phase!=="extra_time"||f.phase==="extraFirst")),
  pauseMatchBtn:Boolean(f&&status==="live"&&!deciding),
  resumeMatchBtn:Boolean(f&&["paused","halftime"].includes(status)&&!deciding),
  endMatchBtn:Boolean(f&&active&&!deciding&&!extraBreak&&(phase!=="extra_time"||f.phase==="extraSecond"))
 };
}
function renderAdminMatchAvailability(f){
 for(const [id,visible] of Object.entries(adminMatchActionVisibility(f))){const btn=document.getElementById(id);if(btn)btn.hidden=!visible;}
 const status=normalizedStatus(f),hasEvents=Boolean(f&&data.events.some(e=>e.matchId===f.id&&!e.goalEventId));
 const undo=document.getElementById("adminQuickUndo");if(undo){undo.hidden=!hasEvents||!!f?.forfeit||!!f?.shootout;undo.disabled=!isAdmin||!cloudReady||savingV16;}
 const tie=document.getElementById("adminTieBreakShortcut");if(tie)tie.hidden=!f||!["extra_time","extra_break","extra_paused","penalties","decision_pending"].includes(f.status);
 const hint=document.getElementById("adminMatchHint");if(hint)hint.textContent=!f?"Select a match from the current competition.":!cloudReady?"Waiting for verified server connection.":status==="scheduled"?"Save both team sheets in Lineups before starting.":status==="finished"?"Full time. Open Events or More for corrections.":f.status==="penalties"?"Use More to record penalty kicks.":f.status==="decision_pending"?"Open More to decide the tied match.":"";
}
document.getElementById("admin")?.addEventListener("click",e=>{
 const area=e.target.closest("[data-admin-view]");if(area){showAdminArea(area.dataset.adminView);return;}
 const pane=e.target.closest("[data-match-view]");if(pane){showAdminMatchPane(pane.dataset.matchView);return;}
});
document.querySelectorAll("[data-admin-return]").forEach(b=>b.addEventListener("click",()=>activateTab("admin")));
document.getElementById("adminDashboardCompetition")?.addEventListener("change",e=>{
 if(!isAdmin)return;
 const id=e.target.value;if(!competitionById(id))return;
 clearAdminQuickGoal();const sel=document.getElementById("adminCompetitionSelect");if(sel)sel.value=id;
 switchCompetition(id);
});
document.getElementById("adminBroadcastFixture")?.addEventListener("change",e=>{
 if(!isAdmin)return;const match=document.getElementById("controlMatch");if(match&&data.fixtures.some(f=>f.id===e.target.value)){match.value=e.target.value;clearAdminQuickGoal();renderControlCenter();}
});
document.getElementById("adminCancelQuickGoal")?.addEventListener("click",()=>showAdminMatchPane("live"));
document.getElementById("adminQuickUndo")?.addEventListener("click",async()=>{
 if(!isAdmin||!cloudReady||savingV16)return;
 const f=selectedControlMatch();if(!f)return;try{await undoEventV16(f.id);flash();}catch(err){alert(err.message);}
});

function standings(){
  if(!usesStandings())return [];
  const s = Object.fromEntries(data.teams.map(t=>[t.id,{team:t,p:0,w:0,d:0,l:0,gf:0,ga:0,gd:0,pts:0}]));
  data.fixtures.filter(f=>{
    if(isFinalFixture(f) || !hasScore(f) || !s[f.home] || !s[f.away]) return false;
    const status=normalizedStatus(f);
    return status==="finished" || (data.settings?.liveStandings!==false && ["live","paused","halftime"].includes(status));
  }).forEach(f=>{
    const homeScore=Number(f.homeScore), awayScore=Number(f.awayScore);
    const h=s[f.home], a=s[f.away];
    h.p++;a.p++; h.gf+=homeScore;h.ga+=awayScore; a.gf+=awayScore;a.ga+=homeScore;
    if(homeScore>awayScore || (homeScore===awayScore && f.status==="finished" && f.shootout?.winner==="home")){h.w++;a.l++;h.pts+=3}
    else if(homeScore<awayScore || (homeScore===awayScore && f.status==="finished" && f.shootout?.winner==="away")){a.w++;h.l++;a.pts+=3}
    else{h.d++;a.d++;h.pts++;a.pts++}
  });
  return Object.values(s).map(x=>({...x,gd:x.gf-x.ga})).sort((a,b)=>b.pts-a.pts||b.gd-a.gd||b.gf-a.gf||a.team.name.localeCompare(b.team.name));
}
function statsFor(playerId){
  const e=data.events.filter(x=>x.playerId===playerId);
  return {
    goals:e.filter(x=>x.type==="Goal").length,
    assists:e.filter(x=>x.type==="Assist").length,
    yellow:e.filter(x=>x.type==="Yellow Card").length,
    red:e.filter(x=>x.type==="Red Card").length,
    potm:e.filter(x=>x.type==="Player of the Match").length
  }
}
function renderLiveTableNotice(){
  const tableNotice=document.querySelector("#liveTableNotice");
  if(!tableNotice)return;
  const liveForTable=activeMatch();
  if(liveForTable && data.settings?.liveStandings!==false){
    tableNotice.style.display="block";
    tableNotice.innerHTML=`<strong>🔴 LIVE TABLE</strong><div>Based on ${teamName(liveForTable.home)} ${liveForTable.homeScore??0}–${liveForTable.awayScore??0} ${teamName(liveForTable.away)} • ${formatClock(elapsedSeconds(liveForTable))}</div>`;
  }else{
    tableNotice.style.display="none";
    tableNotice.innerHTML="";
  }
}

function fixtureLineups(f){
  return {
    home: Array.isArray(f?.lineups?.home) ? f.lineups.home : [],
    away: Array.isArray(f?.lineups?.away) ? f.lineups.away : []
  };
}
function playerName(id){return data.players.find(p=>p.id===id)?.name || "Unknown player";}
function playerLink(id){const p=data.players.find(x=>String(x.id)===String(id));return p?`<button type="button" class="player-name-link" data-player-profile="${escapeHtml(String(p.id))}" aria-label="Open ${escapeHtml(p.name)} profile">${escapeHtml(p.name)}</button>`:`<span>${escapeHtml(playerName(id))}</span>`;}
function playerCaptainForFixture(playerId,teamId){
  const p=data.players.find(x=>x.id===playerId);
  return p?.captain && p?.teamId===teamId;
}
function substitutionEvents(matchId,teamId=""){
  return matchEvents(matchId).filter(e=>e.type==="Substitution" && (!teamId || e.teamId===teamId));
}
function lineupHtml(f,side){
  const ids=fixtureLineups(f)[side];
  const teamId=actualFixtureTeamId(f,side);
  if(!ids.length)return `<div class="muted">Lineup not submitted.</div>`;
  return `<ul class="lineup-list">${ids.map(id=>`<li>${playerLink(id)}${playerCaptainForFixture(id,teamId)?" (C)":""}</li>`).join("")}</ul>`;
}
function substitutionsHtml(f,teamId){
  const subs=substitutionEvents(f.id,teamId);
  if(!subs.length)return `<div class="muted">No substitutions.</div>`;
  return `<div class="sub-list">${subs.map(e=>`<div class="sub-line"><strong>${Number(e.minute||0)}'</strong> <span class="sub-out">⬇ ${playerLink(e.playerOutId)}</span> &nbsp; <span class="sub-in">⬆ ${playerLink(e.playerInId)}</span></div>`).join("")}</div>`;
}
function fixtureDetailsHtml(f){
  const finished=normalizedStatus(f)==="finished" && hasScore(f);
  const resultSummary=finished?`<div class="completed-match-summary">
    <div class="result-with-scorers">
      <div class="result-team result-home"><strong>${teamName(f.home)}</strong>${completedTeamMatchDetailsHtml(f,f.home,"left")}</div>
      <div class="result-center"><div class="result-score">${resultTextV16(f)}</div><span class="badge">${matchStatusV16(f)}</span>${compactPotm(f)}<div class="muted">${matchLabel(f)} • Week ${displayWeek(f)}${f.date?` • ${f.date}`:""}</div></div>
      <div class="result-team result-away"><strong>${teamName(f.away)}</strong>${completedTeamMatchDetailsHtml(f,f.away,"right")}</div>
    </div>
  </div>`:"";
  const finalBanner=isFinalFixture(f)
    ? `<div class="final-resolution-banner">${leagueStageComplete()
        ? `🏆 Finalists automatically set: ${teamName("FINAL1")} vs ${teamName("FINAL2")}`
        : "🏆 Finalists will be filled automatically when all league-stage matches are completed."}</div>`
    : "";
  return `<div class="fixture-details">${finalBanner}
    ${resultSummary}
    <div class="fixture-detail-grid">
      <div class="fixture-detail-team"><div class="live-lineup-team-head">${logoHtml(f.home)}<h4>${teamName(f.home)}</h4></div>${lineupHtml(f,"home")}${substitutionsHtml(f,actualFixtureTeamId(f,"home"))}</div>
      <div class="fixture-detail-team away"><div class="live-lineup-team-head">${logoHtml(f.away)}<h4>${teamName(f.away)}</h4></div>${lineupHtml(f,"away")}${substitutionsHtml(f,actualFixtureTeamId(f,"away"))}</div>
    </div>
    ${fixtureMediaSummaryHtml(f)}${fixtureExtrasV16(f)}
  </div>`;
}

function mediaForMatch(matchId){
  return matchMedia.filter(m=>String(m.matchId)===String(matchId)).sort((a,b)=>Number(b.createdAtMs||0)-Number(a.createdAtMs||0));
}
function mediaForGeneral(){
  return matchMedia.filter(m=>String(m.matchId||"")==="GENERAL").sort((a,b)=>Number(b.createdAtMs||0)-Number(a.createdAtMs||0));
}
function youtubeEmbedUrl(url=""){
  try{
    const u=new URL(url);
    if(u.hostname.includes("youtu.be")) return `https://www.youtube.com/embed/${u.pathname.replace("/","")}`;
    if(u.hostname.includes("youtube.com")){
      const id=u.searchParams.get("v");
      if(id)return `https://www.youtube.com/embed/${id}`;
      const parts=u.pathname.split("/").filter(Boolean);
      const shorts=parts.indexOf("shorts");
      if(shorts>=0 && parts[shorts+1])return `https://www.youtube.com/embed/${parts[shorts+1]}`;
    }
  }catch{}
  return "";
}
function mediaItemHtml(item,{compact=false,admin=false}={}){
  const caption=(item.caption||"").replace(/[<>&"]/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;"}[c]));
  const url=item.url||"";
  const isImage=item.mediaType==="image" || (!item.mediaType && /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(url));
  const isVideo=item.mediaType==="video" || (!item.mediaType && /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url));
  const yt=youtubeEmbedUrl(url);
  let body="";
  if(isImage) body=`<img class="gallery-media" src="${url}" alt="${caption||"Match photo"}" loading="lazy">`;
  else if(yt) body=`<div class="gallery-video-wrap"><iframe src="${yt}" title="${caption||"Match video"}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
  else if(isVideo) body=`<video class="gallery-media" controls preload="metadata" playsinline src="${url}"></video>`;
  else body=`<a class="gallery-external" href="${url}" target="_blank" rel="noopener">Open media ↗</a>`;
  return `<article class="gallery-item ${compact?"compact":""}">
    ${body}
    <div class="gallery-meta">
      ${caption?`<div class="gallery-caption">${caption}</div>`:""}
      <div class="muted">${item.mediaType==="video"?"Video":"Photo"}${item.createdBy?" • Added by Admin":""}</div>
      ${admin?`<button class="delete-media-btn" type="button" data-delete-media="${item.id}">${item.mediaType==="image"?"Remove Photo":"Remove Video"}</button>`:""}
    </div>
  </article>`;
}
function matchGalleryHtml(f,{compact=false}={}){
  const items=mediaForMatch(f.id);
  if(!items.length)return `<div class="muted">No photos or videos have been added for this match.</div>`;
  return `<div class="gallery-grid ${compact?"compact-grid":""}">${items.map(item=>mediaItemHtml(item,{compact})).join("")}</div>`;
}
function fixtureMediaSummaryHtml(f){
  const items=mediaForMatch(f.id);
  return `<div class="fixture-gallery"><h4>Gallery${items.length?` <span class="badge">${items.length}</span>`:""}</h4>${matchGalleryHtml(f,{compact:true})}</div>`;
}
function renderGallery(){
  const filter=document.querySelector("#galleryMatchFilter");
  const content=document.querySelector("#galleryContent");
  if(!filter||!content)return;
  const previous=filter.value;
  filter.innerHTML=`<option value="">All Photos & Videos</option><option value="GENERAL">General Competition Gallery</option>${data.fixtures.map(f=>`<option value="${f.id}">Week ${displayWeek(f)} • ${teamName(f.home)} vs ${teamName(f.away)}</option>`).join("")}`;
  if(previous==="GENERAL" || data.fixtures.some(f=>f.id===previous))filter.value=previous;
  const selected=filter.value;
  const sections=[];
  if(!selected || selected==="GENERAL"){
    const general=mediaForGeneral();
    if(general.length)sections.push(`<div class="gallery-match-group">
      <div class="gallery-match-head"><div><strong>📸 General Competition Gallery</strong><div class="muted">Competition photos not tied to a specific match</div></div><span class="badge">${general.length} item${general.length===1?"":"s"}</span></div>
      <div class="gallery-grid">${general.map(item=>mediaItemHtml(item,{admin:isAdmin})).join("")}</div>
    </div>`);
  }
  if(selected!=="GENERAL"){
    const fixtures=selected?data.fixtures.filter(f=>f.id===selected):data.fixtures.filter(f=>mediaForMatch(f.id).length);
    fixtures.forEach(f=>{
      const items=mediaForMatch(f.id);
      if(!items.length)return;
      sections.push(`<div class="gallery-match-group">
        <div class="gallery-match-head">
          <div><strong>${teamName(f.home)} vs ${teamName(f.away)}</strong><div class="muted">Week ${displayWeek(f)}${f.date?` • ${f.date}`:""} • ${normalizedStatus(f)==="finished"?"Full Time":normalizedStatus(f)==="live"?"LIVE":normalizedStatus(f)==="halftime"?"Half Time":"Match Gallery"}</div></div>
          <span class="badge">${items.length} item${items.length===1?"":"s"}</span>
        </div>
        <div class="gallery-grid">${items.map(item=>mediaItemHtml(item,{admin:isAdmin})).join("")}</div>
      </div>`);
    });
  }
  content.innerHTML=sections.length?sections.join(""):`<div class="gallery-empty"><strong>No media yet</strong><div class="muted">Photos and videos added by the admin will appear here.</div></div>`;
}
function renderAdminGallery(){
  const panel=document.querySelector("#galleryAdminPanel");
  const matchSel=document.querySelector("#galleryUploadMatch");
  const list=document.querySelector("#galleryAdminList");
  if(panel)panel.classList.toggle("admin-hidden",!isAdmin);
  if(!matchSel||!list)return;
  const previous=matchSel.value;
  matchSel.innerHTML=`<option value="GENERAL">📸 General Competition Gallery (all photos)</option>${data.fixtures.map(f=>`<option value="${f.id}">Week ${displayWeek(f)} • ${teamName(f.home)} vs ${teamName(f.away)}</option>`).join("")}`;
  if(previous==="GENERAL" || data.fixtures.some(f=>f.id===previous))matchSel.value=previous;
  const matchId=matchSel.value || "GENERAL";
  const items=matchId==="GENERAL"?mediaForGeneral():mediaForMatch(matchId);
  list.innerHTML=items.length?items.map(item=>mediaItemHtml(item,{compact:true,admin:true})).join(""):`<div class="muted">No media uploaded for this match.</div>`;
}
function safeFileName(name="file"){
  return name.normalize("NFKD").replace(/[^\w.-]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").slice(-100) || "media";
}

function cloudinaryConfigured(){
  return CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET &&
    !CLOUDINARY_CLOUD_NAME.startsWith("YOUR_") &&
    !CLOUDINARY_UPLOAD_PRESET.startsWith("YOUR_");
}
async function uploadGalleryPhotos(){
  if(!isAdmin)return openLogin();
  if(!cloudinaryConfigured()){
    alert("Direct photo upload needs one-time Cloudinary setup. Open PHOTO_UPLOAD_SETUP.md and enter your Cloud Name and unsigned upload preset in app.js.");
    return;
  }
  const matchId=document.querySelector("#galleryUploadMatch")?.value;
  const files=[...(document.querySelector("#galleryPhotoFiles")?.files||[])];
  const caption=document.querySelector("#galleryPhotoCaption")?.value.trim()||"";
  const progress=document.querySelector("#galleryUploadProgress");
  if(!matchId)return alert("Choose a match first.");
  if(!files.length)return alert("Choose at least one photo.");
  for(const file of files){
    if(!file.type.startsWith("image/"))return alert("Photo upload accepts image files only.");
    if(file.size>10*1024*1024)return alert(`${file.name} is larger than 10 MB.`);
  }
  let done=0;
  try{
    for(const file of files){
      const form=new FormData();
      form.append("file",file);
      form.append("upload_preset",CLOUDINARY_UPLOAD_PRESET);
      const response=await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/image/upload`,{method:"POST",body:form});
      const result=await response.json();
      if(!response.ok)throw new Error(result?.error?.message||"Photo upload failed.");
      await mediaRef.add({
        matchId,competitionId:selectedCompetitionId,mediaType:"image",url:result.secure_url,caption,
        cloudinaryPublicId:result.public_id||"",
        originalName:file.name,createdAtMs:Date.now(),
        createdBy:auth.currentUser?.email||ADMIN_EMAIL
      });
      done++;
      if(progress)progress.textContent=`Uploaded ${done} of ${files.length} photo${files.length===1?"":"s"}.`;
    }
    document.querySelector("#galleryPhotoFiles").value="";
    document.querySelector("#galleryPhotoCaption").value="";
    if(progress)progress.textContent=`${done} photo${done===1?"":"s"} added to the match gallery.`;
  }catch(err){
    console.error(err);
    if(progress)progress.textContent="Upload failed.";
    alert(err.message||"Photo upload failed.");
  }
}

async function addGalleryLink(){
  if(!isAdmin)return openLogin();
  const matchId=document.querySelector("#galleryUploadMatch")?.value;
  const url=document.querySelector("#galleryLinkUrl")?.value.trim();
  const type=document.querySelector("#galleryLinkType")?.value||"video";
  const caption=document.querySelector("#galleryLinkCaption")?.value.trim()||"";
  if(!matchId||!url)return alert("Choose a match and enter a media URL.");
  try{
    new URL(url);
    await mediaRef.add({matchId,competitionId:selectedCompetitionId,mediaType:type,url,caption,storagePath:"",createdAtMs:Date.now(),createdBy:auth.currentUser?.email||ADMIN_EMAIL});
    document.querySelector("#galleryLinkUrl").value="";
    document.querySelector("#galleryLinkCaption").value="";
    document.querySelector("#galleryUploadProgress").textContent="Media link added.";
  }catch(err){alert(err.message||"Unable to add media link.");}
}
async function deleteGalleryMedia(id){
  if(!isAdmin)return openLogin();
  const item=matchMedia.find(m=>m.id===id);
  if(!item){
    alert("This Gallery item could not be found. Refresh the page and try again.");
    return;
  }
  if(!confirm(`Remove this ${item.mediaType==="video"?"video":"photo"} from the match gallery?\n\nThis removes it from the league website. It does not delete the original Cloudinary asset.`))return;
  try{
    document.querySelectorAll(`[data-delete-media="${CSS.escape(String(id))}"]`).forEach(btn=>{btn.disabled=true;btn.textContent="Removing…";});
    await mediaRef.doc(id).delete();
    const progress=document.querySelector("#galleryUploadProgress");
    if(progress)progress.textContent=`${item.mediaType==="video"?"Video":"Photo"} removed from the match gallery.`;
  }catch(err){
    document.querySelectorAll(`[data-delete-media="${CSS.escape(String(id))}"]`).forEach(btn=>{btn.disabled=false;btn.textContent=item.mediaType==="video"?"🗑 Remove Video":"🗑 Remove Photo";});
    alert(err.message||"Unable to remove media.");
  }
}

function currentPlayersOnField(f,teamId){
  const side=teamId===actualFixtureTeamId(f,"home")?"home":teamId===actualFixtureTeamId(f,"away")?"away":"";
  if(!side)return [];
  let ids=[...fixtureLineups(f)[side]];
  substitutionEvents(f.id,teamId).forEach(e=>{
    ids=ids.filter(id=>id!==e.playerOutId);
    if(e.playerInId && !ids.includes(e.playerInId))ids.push(e.playerInId);
  });
  return ids;
}
function renderLineupManager(){
  const f=selectedControlMatch();
  const homeBox=document.querySelector("#homeLineupChoices"), awayBox=document.querySelector("#awayLineupChoices");
  if(!f||!homeBox||!awayBox)return;
  document.querySelector("#homeLineupTitle").textContent=teamName(f.home);
  document.querySelector("#awayLineupTitle").textContent=teamName(f.away);
  const lineups=fixtureLineups(f);
  const make=(teamId,selected)=>{
    const players=data.players.filter(p=>p.active!==false && p.teamId===teamId).sort((a,b)=>a.name.localeCompare(b.name));
    return players.length?players.map(p=>`<label class="lineup-player"><input type="checkbox" data-lineup-player="${p.id}" data-team-id="${teamId}" ${selected.includes(p.id)?"checked":""}> <span>${p.name}${p.captain?" (C)":""}</span></label>`).join(""):`<div class="muted">No active players.</div>`;
  };
  homeBox.innerHTML=make(actualFixtureTeamId(f,"home"),lineups.home);
  awayBox.innerHTML=make(actualFixtureTeamId(f,"away"),lineups.away);
  renderSubstitutionOptions();
}
function renderSubstitutionOptions(){
  const f=selectedControlMatch(); if(!f)return;
  const teamSel=document.querySelector("#subTeam"), outSel=document.querySelector("#subPlayerOut"), inSel=document.querySelector("#subPlayerIn");
  if(!teamSel||!outSel||!inSel)return;
  const currentTeam=teamSel.value;
  const homeId=actualFixtureTeamId(f,"home"), awayId=actualFixtureTeamId(f,"away");
  teamSel.innerHTML=`<option value="${homeId}">${teamName(f.home)}</option><option value="${awayId}">${teamName(f.away)}</option>`;
  if([homeId,awayId].includes(currentTeam))teamSel.value=currentTeam;
  const teamId=teamSel.value;
  const onField=currentPlayersOnField(f,teamId);
  const roster=data.players.filter(p=>p.active!==false && p.teamId===teamId).sort((a,b)=>a.name.localeCompare(b.name));
  outSel.innerHTML=onField.length?`<option value="">Select player going off</option>${onField.map(id=>`<option value="${id}">${playerName(id)}</option>`).join("")}`:`<option value="">Save a lineup first</option>`;
  const bench=roster.filter(p=>!onField.includes(p.id));
  inSel.innerHTML=bench.length?`<option value="">Select player coming on</option>${bench.map(p=>`<option value="${p.id}">${p.name}</option>`).join("")}`:`<option value="">No available substitute</option>`;
  const status=normalizedStatus(f);
  document.querySelector("#recordSubBtn").disabled=!(["live","paused","halftime"].includes(status) && onField.length && bench.length);
}


function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
// Presentation-only fixture order and numbers: never rewrite Firestore IDs or recorded events.
function fixtureChronologicalTime(f){
  const day=fixtureDateObject(f.date)?.getTime();
  if(!Number.isFinite(day))return Number.MAX_SAFE_INTEGER;
  const input=toTimeInputValue(f.time||"");
  const m=/^(\d{2}):(\d{2})$/.exec(input);
  return day+(m?(Number(m[1])*60+Number(m[2]))*60000:0);
}
function sortedFixtures(){return [...(data.fixtures||[])].sort((a,b)=>
  fixtureChronologicalTime(a)-fixtureChronologicalTime(b) || (a.superRound&&b.superRound?Number(a.superRound==="final")-Number(b.superRound==="final"):0) || String(a.id).localeCompare(String(b.id))
);}
// A week is a distinct calendar date in chronological order. Display only: do not rewrite historical data.
function displayWeek(f){
  const days=[...new Set(sortedFixtures().filter(x=>!isFinalFixture(x)).map(x=>toDateInputValue(x.date)).filter(Boolean))];
  const key=toDateInputValue(f?.date);
  return key&&days.includes(key)?days.indexOf(key)+1:Number(f?.week||1);
}
function matchLabel(f){const index=sortedFixtures().findIndex(x=>String(x.id)===String(f?.id));return f?.superRound==="playoff"?"Super Cup Playoff":f?.superRound==="final"?"Super Cup Final":`Match ${index+1}`;}
function fixtureAdminLabel(f){return `${matchLabel(f)} • ${isFinalFixture(f)?"Final":`Week ${displayWeek(f)}`} • ${f.date||"Date TBA"}${f.time?` ${f.time}`:""} • ${teamName(f.home)} vs ${teamName(f.away)}`;}
function potmForFixture(f){return (data.events||[]).find(e=>e.matchId===f.id&&e.type==="Player of the Match");}
function compactPotm(f){const e=potmForFixture(f);if(!e)return "";const p=data.players.find(p=>String(p.id)===String(e.playerId));return `<span class="compact-potm">🏆 POTM: ${p?playerLink(p.id):"Awarded player"}</span>`;}
let upcomingFixtureSlideIndex=0;
let upcomingFixtureTimer=null;
function renderUpcomingFixtureSlide(){
  const el=document.querySelector("#nextFixture");
  if(!el)return;
  const upcoming=window.ISSL_UPCOMING_FIXTURES||[];
  if(!upcoming.length){clearTimeout(upcomingFixtureTimer);el.innerHTML=`<div class="muted">All scheduled fixtures completed.</div>`;return;}
  if(upcomingFixtureSlideIndex>=upcoming.length)upcomingFixtureSlideIndex=0;
  const f=upcoming[upcomingFixtureSlideIndex];
  el.innerHTML=`<div class="upcoming-slide">
    <div class="upcoming-count">${upcomingFixtureSlideIndex+1} / ${upcoming.length}</div>
    <div class="upcoming-teams">
      <div>${logoHtml(f.home)}<strong>${teamName(f.home)}</strong></div>
      <div class="upcoming-vs">VS</div>
      <div><strong>${teamName(f.away)}</strong>${logoHtml(f.away)}</div>
    </div>
    <div class="upcoming-meta">${matchLabel(f)} • Week ${displayWeek(f)} • ${f.date||""}${f.time?` • ${f.time}`:""}${f.venue?`<br>${f.venue}`:""}</div>
    <div class="upcoming-controls">
      <button type="button" data-upcoming-prev aria-label="Previous fixture">‹</button>
      <div class="upcoming-dots">${upcoming.map((_,i)=>`<span class="${i===upcomingFixtureSlideIndex?"active":""}"></span>`).join("")}</div>
      <button type="button" data-upcoming-next aria-label="Next fixture">›</button>
    </div>
  </div>`;
  if(upcomingFixtureTimer)clearTimeout(upcomingFixtureTimer);
  if(upcoming.length>1)upcomingFixtureTimer=setTimeout(()=>{upcomingFixtureSlideIndex=(upcomingFixtureSlideIndex+1)%upcoming.length;renderUpcomingFixtureSlide();},4500);
}
function moveUpcomingFixture(delta){
  const upcoming=window.ISSL_UPCOMING_FIXTURES||[];
  if(!upcoming.length)return;
  upcomingFixtureSlideIndex=(upcomingFixtureSlideIndex+delta+upcoming.length)%upcoming.length;
  renderUpcomingFixtureSlide();
}
function validateFutureEvent(input){
  const title=String(input.title||"").trim(),date=String(input.date||"").trim(),icon=String(input.icon||"📅").trim()||"📅";
  const details=(Array.isArray(input.details)?input.details:String(input.details||"").split(/\r?\n/)).map(x=>String(x).trim()).filter(Boolean);
  if(!title||title.length>120||!date||date.length>80||icon.length>12||details.length>10||details.some(x=>x.length>180))throw Error("Enter a name (up to 120 characters), date (up to 80), and up to 10 short detail lines.");
  return {title,date,icon,details};
}
async function saveFutureEvent(draft,input,remove=false){
  if(!isAdmin||window.ISSL_READ_ONLY||!futureConfigReady)throw Error("Connect to Firebase as admin before editing announcements.");
  if(!draft||futureEventSaving)throw Error("Select an announcement first.");
  const fields=remove?null:validateFutureEvent(input);
  const newId=draft.id||("announcement-"+Date.now()+"-"+Math.random().toString(36).slice(2,10));
  futureEventSaving=true;
  try{
    const next=await db.runTransaction(async tx=>{
      const snap=await tx.get(leagueConfigRef);if(!snap.exists)throw Error("League configuration not available.");
      const list=futureEventsFromConfig(snap.data());
      if(futureEventsKey(list)!==draft.expected)throw Error("Future Events changed on another device. Close the editor and reopen the latest announcement.");
      const i=list.findIndex(e=>e.id===draft.id);
      if(draft.id&&i<0)throw Error("This announcement no longer exists.");
      if(remove){if(i<0)throw Error("Select an existing announcement to remove.");list.splice(i,1);}
      else if(i>=0)list[i]={...list[i],...fields};
      else{if(list.length>=100)throw Error("The announcement list is full. Remove old announcements first.");list.push({id:newId,...fields});}
      tx.update(leagueConfigRef,{futureEvents:list,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
      return list;
    });
    futureEvents=next;
    closeFutureEventEditor();
    renderFutureEvents();
    return next;
  }finally{futureEventSaving=false;renderFutureEvents();}
}
function closeFutureEventEditor(){
  futureEventDraft=null;
  const form=document.getElementById("futureEventEditor");if(form)form.hidden=true;
}
function openFutureEventEditor(id=""){
  if(!isAdmin||window.ISSL_READ_ONLY||!futureConfigReady)return alert("Connect to Firebase as admin first.");
  const item=id?futureEvents.find(e=>e.id===id):null;
  if(id&&!item)return alert("Announcement no longer exists.");
  const form=document.getElementById("futureEventEditor");if(!form)return;
  futureEventDraft={id:item?.id||"",expected:futureEventsKey(futureEvents)};
  form.hidden=false;
  document.getElementById("futureEventEditorTitle").textContent=item?"Edit announcement":"Add announcement";
  document.getElementById("futureEventName").value=item?.title||"";
  document.getElementById("futureEventDate").value=item?.date||"";
  document.getElementById("futureEventIcon").value=item?.icon||"📅";
  document.getElementById("futureEventDetails").value=(item?.details||[]).join("\n");
  document.getElementById("futureEventRemove").hidden=!item;
  document.getElementById("futureEventMessage").textContent="";
  form.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function renderFutureEvents(){
  const el=document.querySelector("#futureEventsList");if(!el)return;
  const canEdit=isAdmin&&!window.ISSL_READ_ONLY;
  const ready=canEdit&&futureConfigReady&&!futureEventSaving;
  const tools=document.getElementById("futureEventAdminTools");if(tools)tools.hidden=!canEdit;
  const add=document.getElementById("futureEventAdd");if(add)add.disabled=!ready;
  const saveBtn=document.getElementById("futureEventSave");if(saveBtn)saveBtn.disabled=!ready;
  const removeBtn=document.getElementById("futureEventRemove");if(removeBtn)removeBtn.disabled=!ready;
  const status=document.getElementById("futureEventConnection");if(status)status.textContent=futureConfigReady?"Changes are shared with all visitors.":"Waiting for a verified server connection.";
  if(!canEdit)closeFutureEventEditor();
  const key=JSON.stringify([futureEvents,canEdit,ready]);
  if(el.dataset.renderKey===key)return;el.dataset.renderKey=key;
  el.innerHTML=futureEvents.length?futureEvents.map(event=>`<article class="future-event-card">
    <div class="future-event-date">${escapeHtml(event.date)}</div>
    <div class="future-event-main"><span class="future-event-icon">${escapeHtml(event.icon)}</span><div class="future-event-copy"><strong>${escapeHtml(event.title)}</strong>${event.details?.length?`<ul>${event.details.map(d=>`<li>${escapeHtml(d)}</li>`).join("")}</ul>`:""}${canEdit?`<button class="btn secondary future-event-edit" type="button" data-edit-future-event="${escapeHtml(event.id)}" ${ready?"":"disabled"}>Edit</button>`:""}</div></div>
  </article>`).join(""):'<p class="muted">No announcements scheduled.</p>';
}
document.getElementById("futureEventsList")?.addEventListener("click",e=>{
  const button=e.target.closest("[data-edit-future-event]");if(button)openFutureEventEditor(button.dataset.editFutureEvent);
});
document.getElementById("futureEventAdd")?.addEventListener("click",()=>openFutureEventEditor());
document.getElementById("futureEventCancel")?.addEventListener("click",closeFutureEventEditor);
async function submitFutureEvent(remove=false){
  const msg=document.getElementById("futureEventMessage");
  if(remove&&!confirm("Remove this announcement? Competition fixtures and results will not change."))return;
  try{
    await saveFutureEvent(futureEventDraft,{title:document.getElementById("futureEventName").value,date:document.getElementById("futureEventDate").value,icon:document.getElementById("futureEventIcon").value,details:document.getElementById("futureEventDetails").value},remove);
    document.getElementById("futureEventConnection").textContent=remove?"Announcement removed.":"Announcement saved.";
    flash();
  }catch(err){if(msg)msg.textContent=err.message;}
}
document.getElementById("futureEventEditor")?.addEventListener("submit",e=>{e.preventDefault();submitFutureEvent();});
document.getElementById("futureEventRemove")?.addEventListener("click",()=>submitFutureEvent(true));

function render(){
  renderCompetitionUI();
  const st=standings();
  const played=data.fixtures.filter(f=>hasScore(f)&&normalizedStatus(f)==="finished");
  document.querySelector("#kpiMatches").textContent=played.length;
  document.querySelector("#kpiGoals").textContent=played.reduce((n,f)=>n+f.homeScore+f.awayScore,0);
  document.querySelector("#kpiLeader").textContent=st[0]?.team.name||"—";

  const completedResults=[...played].sort((a,b)=>{
    const dateKey=f=>{const t=fixtureChronologicalTime(f);return t===Number.MAX_SAFE_INTEGER?0:t;};
    return dateKey(b)-dateKey(a) || Number(b.finishedAtMs||0)-Number(a.finishedAtMs||0) || String(b.id).localeCompare(String(a.id));
  });
  document.querySelector("#latestResult").innerHTML=completedResults.length?
    `<div class="latest-results-list">${completedResults.map(f=>`
      <div class="latest-result-item">
        <div class="latest-result-meta">${matchLabel(f)} • Week ${displayWeek(f)}${f.date?` • ${f.date}`:""}${f.time?` • ${f.time}`:""}</div>
        <div class="result-with-scorers">
          <div class="result-team result-home"><strong>${teamName(f.home)}</strong>${teamScorersHtml(f,f.home,"left")}</div>
          <div class="result-center"><div class="result-score">${resultTextV16(f)}</div><span class="badge">${matchStatusV16(f)}</span></div>
          <div class="result-team result-away"><strong>${teamName(f.away)}</strong>${teamScorersHtml(f,f.away,"right")}</div>
        </div>
      </div>`).join("")}</div>`:
    `No completed matches yet.`;

  const upcoming=sortedFixtures().filter(f=>normalizedStatus(f)==="scheduled");
  window.ISSL_UPCOMING_FIXTURES=upcoming;
  renderUpcomingFixtureSlide();

  const scorers=data.players.map(p=>({...p,...statsFor(p.id)})).sort((a,b)=>b.goals-a.goals||b.assists-a.assists);
  const playersWithGoals=scorers.filter(p=>p.goals>0);
  document.querySelector("#topScorers").innerHTML=playersWithGoals.length?playersWithGoals.slice(0,5).map((p,i)=>
    `<div class="player-row profile-clickable" data-player-profile="${p.id}"><span>${i+1}. <strong>${p.name}</strong><div class="muted">${teamName(p.teamId)}</div></span><span><strong>${p.goals}</strong> goal${p.goals===1?"":"s"}</span></div>`).join(""):`<div class="muted">No goals recorded yet.</div>`;

  document.querySelector("#topScorersFull").innerHTML=playersWithGoals.length?playersWithGoals.map((p,i)=>{
    const rankClass=i===0?"gold":i===1?"silver":i===2?"bronze":"";
    return `<div class="scorer-row profile-clickable" data-player-profile="${p.id}"><div class="scorer-rank ${rankClass}">${i+1}</div><div><strong>${p.name}</strong><div class="muted">${logoHtml(p.teamId,p.name)}${teamName(p.teamId)} • ${p.assists} assist${p.assists===1?"":"s"}</div></div><div class="goal-total"><strong class="goal-number">${p.goals}</strong><small>GOALS</small></div></div>`;
  }).join(""):`<div class="muted">No goals have been recorded. Admin can add goals from the Admin tab.</div>`;

  const assists=[...scorers].filter(p=>p.assists>0).sort((a,b)=>b.assists-a.assists||b.goals-a.goals);
  const assistsEl=document.querySelector("#assistsLeaders");if(assistsEl)assistsEl.innerHTML=assists.length?assists.map((p,i)=>`<div class="leader-row profile-clickable" data-player-profile="${p.id}"><strong>${i+1}</strong><span><strong>${p.name}</strong><small class="muted">${teamName(p.teamId)}</small></span><strong>${p.assists}</strong></div>`).join(""):`<div class="muted">No assists recorded yet.</div>`;
  const cards=[...scorers].filter(p=>p.yellow||p.red).sort((a,b)=>(b.red*3+b.yellow)-(a.red*3+a.yellow));
  const cardsEl=document.querySelector("#cardsLeaders");if(cardsEl)cardsEl.innerHTML=cards.length?cards.map((p,i)=>`<div class="leader-row profile-clickable" data-player-profile="${p.id}"><strong>${i+1}</strong><span><strong>${p.name}</strong><small class="muted">${teamName(p.teamId)}</small></span><strong>YC ${p.yellow} • RC ${p.red}</strong></div>`).join(""):`<div class="muted">No cards recorded yet.</div>`;
  const potm=[...scorers].filter(p=>p.potm>0).sort((a,b)=>b.potm-a.potm||b.goals-a.goals);
  const potmEl=document.querySelector("#potmLeaders");if(potmEl)potmEl.innerHTML=potm.length?potm.map((p,i)=>`<div class="leader-row profile-clickable" data-player-profile="${p.id}"><strong>${i+1}</strong><span><strong>${p.name}</strong><small class="muted">${teamName(p.teamId)}</small></span><strong>${p.potm}</strong></div>`).join(""):`<div class="muted">No Player of the Match awards recorded yet.</div>`;

  document.querySelector("#fixtureList").innerHTML=sortedFixtures().map(f=>{
    const status=normalizedStatus(f);
    const matchHasScore=hasScore(f);
    const label=matchStatusV16(f);
    const canOpen=true;
    const finalAutoNote=isFinalFixture(f)
      ? `<div class="final-auto-note">${leagueStageComplete()
          ? `🏆 Final: ${teamName("FINAL1")} vs ${teamName("FINAL2")}`
          : "🏆 Final: 1st Place vs 2nd Place • teams fill automatically after league completion"}</div>`
      : "";
    return `<div class="match ${canOpen?"fixture-clickable":""}" ${canOpen?`data-fixture-id="${f.id}"`:""}><div class="fixture-match-label muted">${matchLabel(f)} • Week ${displayWeek(f)}</div>
      <div class="fixture-team">${logoHtml(f.home)}<strong>${teamName(f.home)}</strong></div>
      <div class="score">${matchHasScore?resultTextV16(f):"VS"}<div class="badge">${label}</div></div>
      <div class="fixture-team">${logoHtml(f.away)}<strong>${teamName(f.away)}</strong></div>
      <div class="fixture-meta muted">${f.date||""}${f.time?` • ${f.time}`:""}${f.venue?`<br>${f.venue}`:""}${finalAutoNote}</div>
      ${broadcastButton(f)}
      ${canOpen?`<div class="fixture-details-hint">${expandedFixtureId===f.id?"Hide":"View"} match details</div>`:""}
      ${expandedFixtureId===f.id?fixtureDetailsHtml(f):""}</div>`;
  }).join("");

  renderLiveTableNotice();
  renderGallery();
  renderAdminGallery();

  const selectedComp=competitionById(selectedCompetitionId);
  document.querySelector("#standingsBody").innerHTML=st.map((x,i)=>`<tr class="${i===0?"rank1 ":i===1?"rank2 ":i===2?"rank3 ":""}${false?"qualification-row":""}">
    <td>${i+1}</td><td>${logoHtml(x.team.id)}<strong class="team-name-link" data-open-team="${x.team.id}" role="link" tabindex="0">${x.team.name}</strong></td><td>${x.p}</td><td>${x.w}</td><td>${x.d}</td><td>${x.l}</td><td>${x.gf}</td><td>${x.ga}</td><td>${x.gd>0?"+":""}${x.gd}</td><td><strong>${x.pts}</strong></td></tr>`).join("");

  const homeStandingsBody=document.querySelector("#homeStandingsBody");
  if(homeStandingsBody){
    const comp=competitionById(selectedCompetitionId);
    homeStandingsBody.innerHTML=st.map((x,i)=>`<tr class="${false?"qualification-row":""}"><td>${i+1}</td><td>${logoHtml(x.team.id)}<strong class="team-name-link" data-open-team="${x.team.id}" role="link" tabindex="0">${x.team.name}</strong></td><td>${x.p}</td><td>${x.w}</td><td>${x.d}</td><td>${x.l}</td><td>${x.gd>0?"+":""}${x.gd}</td><td><strong>${x.pts}</strong></td></tr>`).join("");
  }
  const homeNoLive=document.querySelector("#homeNoLive");
  if(homeNoLive) homeNoLive.style.display=activeMatch()?"none":"block";

  document.querySelector("#teamCards").innerHTML=data.teams.map(t=>{
    const ps=data.players.filter(p=>p.teamId===t.id && p.active!==false);
    const media=TEAM_MEDIA[t.id] || {};
    const captain=ps.find(p=>p.captain);
    return `<article class="card team-card" data-team-card="${t.id}" style="--team-color:${t.color}">
      <div class="team-banner"></div>
      <div class="team-head">
        ${media.logo?`<img class="team-logo-img" src="${encodeURI(media.logo)}" alt="${t.name} logo">`:`<div class="logo" style="background:${t.color}">${"⚽"}</div>`}
        <div><h2>${t.name}</h2><div class="muted">${ps.length} registered players${captain?` • Captain: ${captain.name}`:""}</div></div>
      </div>
      <div class="team-media">
        <div class="jersey-wrap">${media.jersey?`<img class="team-jersey-img" src="${encodeURI(media.jersey)}" alt="${t.name} jersey">`:`<div class="muted">Jersey image unavailable</div>`}</div>
        <div class="squad">
          ${(()=>{const d=TEAM_DETAILS[t.id]||{};return `<div class="team-management-info">
            <div><span>Team Owner</span><strong>${d.owner||"—"}</strong></div>
            <div><span>Sponsors</span><strong>${(d.sponsors||[]).join(", ")||"—"}</strong></div>
          </div>`})()}
          <h4>Players & Statistics</h4>
          <ul class="team-player-list">${ps.map(p=>{
            const s=statsFor(p.id);
            return `<li class="team-player-row profile-clickable" data-player-profile="${p.id}">
              <div>
                <div class="team-player-name"><strong>${p.name}</strong>${p.captain?`<span class="captain-tag">Captain</span>`:""}</div>
                <div class="team-player-extra">${p.number?`#${p.number}`:""}${p.number&&p.position?" • ":""}${p.position||""}</div>
              </div>
              <div class="team-player-stats"><strong>G ${s.goals}</strong> • A ${s.assists} • YC ${s.yellow} • RC ${s.red} • POTM ${s.potm}</div>
            </li>`;
          }).join("")}</ul>
          <div class="muted" style="margin-top:8px">Tap a player to view full player details.</div>
        </div>
      </div>
    </article>`;
  }).join("");

  renderAwards(scorers,st);
  fillSelects();
  renderLiveMatch();
  renderControlCenter();
  renderEventManager();
  renderTeamManager();
  renderFixtureManager();
  renderFutureEvents();
  renderBroadcastTV();
  renderV16();
  const liveStandingsToggle=document.querySelector("#liveStandingsToggle");
  if(liveStandingsToggle) liveStandingsToggle.checked=data.settings?.liveStandings!==false;
}

function renderAwards(scorers,st){
  const grid=document.querySelector("#awardGrid"); if(!grid)return;
  const active=scorers.filter(p=>p.active!==false);
  const golden=[...active].sort((a,b)=>b.goals-a.goals||b.assists-a.assists)[0];
  const playmaker=[...active].sort((a,b)=>b.assists-a.assists||b.goals-a.goals)[0];
  const mvp=[...active].sort((a,b)=>(b.goals*3+b.assists*2+b.potm*4)-(a.goals*3+a.assists*2+a.potm*4))[0];
  const fair=data.teams.map(t=>{
    const ids=new Set(data.players.filter(p=>p.teamId===t.id).map(p=>p.id));
    const ev=data.events.filter(e=>ids.has(e.playerId));
    const yc=ev.filter(e=>e.type==="Yellow Card").length, rc=ev.filter(e=>e.type==="Red Card").length;
    return {team:t,yc,rc,score:yc+rc*3};
  }).sort((a,b)=>a.score-b.score||a.rc-b.rc||a.yc-b.yc)[0];
  const finished=data.fixtures.filter(f=>normalizedStatus(f)==="finished").length;
  const seasonDone=finished===data.fixtures.length && data.fixtures.length>0;
  const leader=st[0];
  const card=(icon,title,name,meta)=>`<div class="award-card"><div class="award-icon">${icon}</div><div class="award-title">${title}</div><div class="award-name">${name||"—"}</div><div class="award-meta">${meta||"No data yet"}</div></div>`;
  grid.innerHTML=[
    card("🥇","Golden Boot",golden?.goals?golden.name:"—",golden?.goals?`${golden.goals} goal${golden.goals===1?"":"s"}`:"No goals recorded"),
    card("🎯","Playmaker",playmaker?.assists?playmaker.name:"—",playmaker?.assists?`${playmaker.assists} assist${playmaker.assists===1?"":"s"}`:"No assists recorded"),
    card("⭐","MVP Leader",mvp && (mvp.goals||mvp.assists||mvp.potm)?mvp.name:"—",mvp?`G ${mvp.goals} • A ${mvp.assists} • POTM ${mvp.potm}`:"No stats recorded"),
    card("🤝","Fair Play",fair?.team?.name||"—",fair?`${fair.yc} yellow • ${fair.rc} red`:"No cards recorded"),
    card("🏆",seasonDone?"Champion":"Current Leader",leader?.team?.name||"—",leader?`${leader.pts} pts • GD ${leader.gd>0?"+":""}${leader.gd}`:"Season not started"),
    card("🔥","League Activity",`${finished} / ${data.fixtures.length}`,"matches completed")
  ].join("");
}

function profileStatsCards(s){
  return `<div class="player-profile-stats">
    <div class="profile-stat"><strong>${s.goals||0}</strong><span>Goals</span></div>
    <div class="profile-stat"><strong>${s.assists||0}</strong><span>Assists</span></div>
    <div class="profile-stat"><strong>${s.yellow||0}</strong><span>Yellow</span></div>
    <div class="profile-stat"><strong>${s.red||0}</strong><span>Red</span></div>
    <div class="profile-stat"><strong>${s.potm||0}</strong><span>POTM</span></div>
  </div>`;
}
function statsForPlayerInRaw(raw,name){
  const players=Array.isArray(raw?.players)?raw.players:[];
  const normalized=String(name||"").trim().toLowerCase();
  const matches=players.filter(p=>String(p.name||"").trim().toLowerCase()===normalized);
  const ids=new Set(matches.map(p=>p.id));
  const ev=(Array.isArray(raw?.events)?raw.events:[]).filter(e=>ids.has(e.playerId));
  return {goals:ev.filter(x=>x.type==="Goal").length,assists:ev.filter(x=>x.type==="Assist").length,yellow:ev.filter(x=>x.type==="Yellow Card").length,red:ev.filter(x=>x.type==="Red Card").length,potm:ev.filter(x=>x.type==="Player of the Match").length,players:matches};
}
async function playerAggregateFor(name,ids){
  const total={goals:0,assists:0,yellow:0,red:0,potm:0};const history=[];
  for(const id of ids){
    let raw=null;
    if(id===selectedCompetitionId)raw=data;
    else{try{const snap=await competitionDocRef(id).get();if(snap.exists)raw=snap.data();}catch{}}
    if(!raw)continue;
    const st=statsForPlayerInRaw(raw,name);if(!st.players.length)continue;
    for(const k of ["goals","assists","yellow","red","potm"])total[k]+=st[k];
    const teams=(Array.isArray(raw.teams)?raw.teams:[]);const teamNames=[...new Set(st.players.map(p=>teams.find(t=>t.id===p.teamId)?.name).filter(Boolean))];
    history.push({competition:competitionShortLabel(id),teams:teamNames.join(", ")||"—",...st});
  }
  return {total,history};
}
async function loadPlayerProfileScope(name,scope){
  const target=document.querySelector("#playerProfileScopeContent");if(!target)return;
  target.innerHTML=`<div class="muted">Loading ${scope} statistics…</div>`;
  const selected=competitionById(selectedCompetitionId);
  const ids=scope==="season"&&selected?.parentSeason?competitions.filter(c=>c.parentSeason===selected.parentSeason).map(c=>c.id):competitions.map(c=>c.id);
  const result=await playerAggregateFor(name,ids);
  if(!document.querySelector("#playerProfileScopeContent"))return;
  target.innerHTML=`${profileStatsCards(result.total)}<h4 style="margin:14px 0 8px">Competition History</h4>${result.history.length?result.history.map(h=>`<div class="player-row"><span><strong>${h.competition}</strong><div class="muted">${h.teams}</div></span><span class="muted">G ${h.goals} • A ${h.assists} • YC ${h.yellow} • RC ${h.red} • POTM ${h.potm}</span></div>`).join(""):`<div class="muted">No recorded ${scope} history yet.</div>`}`;
}
function openPlayerProfile(playerId){
  const p=data.players.find(x=>x.id===playerId); if(!p)return;
  const s=statsFor(p.id), media=TEAM_MEDIA[p.teamId]||{};
  document.querySelector("#playerProfileTitle").textContent=p.name;
  document.querySelector("#playerProfileContent").innerHTML=`
    <div class="player-profile-head">${media.logo?`<img class="player-profile-logo" src="${encodeURI(media.logo)}" alt="${teamName(p.teamId)} logo">`:""}<div><strong style="font-size:20px">${p.name}</strong><div class="muted">${teamName(p.teamId)}${p.captain?" • Captain":""}${p.number?` • #${p.number}`:""}${p.active===false?" • Former player":""}</div></div></div>
    <div class="stats-tabs profile-scope-tabs"><button class="stats-tab active" type="button" data-profile-scope="competition">This Competition</button><button class="stats-tab" type="button" data-profile-scope="season">This Season</button><button class="stats-tab" type="button" data-profile-scope="career">Career</button></div>
    <div id="playerProfileScopeContent">${profileStatsCards(s)}<div class="muted" style="margin-top:10px">${competitionShortLabel()}${p.position?` • ${p.position}`:""}</div></div>`;
  document.querySelector("#playerProfileModal").dataset.playerName=p.name;
  document.querySelector("#playerProfileModal").classList.add("open");
}
function closePlayerProfile(){document.querySelector("#playerProfileModal")?.classList.remove("open");}

function isRecordedScore(value){
  return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
}
function hasScore(f){
  return Boolean(f) && isRecordedScore(f.homeScore) && isRecordedScore(f.awayScore);
}
function normalizedStatus(f){
  const status=String(f?.status||"").toLowerCase();
  if(status==="extra_time")return "live";
  if(["extra_break","extra_paused","penalties","decision_pending"].includes(status))return "paused";
  if(["postponed","cancelled","abandoned"].includes(status))return status;
  if(["live","paused","halftime"].includes(status)) return status;
  if(status==="finished") return hasScore(f)?"finished":"scheduled";
  return hasScore(f)?"finished":"scheduled";
}
function elapsedSeconds(f){
  let total=Number(f.elapsedSeconds||0);
  if(normalizedStatus(f)==="live" && f.startedAtMs) total += Math.max(0,Math.floor((Date.now()-Number(f.startedAtMs))/1000));
  return total;
}
function formatClock(seconds){
  const s=Math.max(0,Math.floor(seconds));
  return `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;
}
function activeMatch(){return data.fixtures.find(f=>["live","paused","halftime"].includes(normalizedStatus(f)));}
function matchEvents(matchId){return data.events.filter(e=>e.matchId===matchId).sort((a,b)=>(a.minute||0)-(b.minute||0)||(a.createdAtMs||0)-(b.createdAtMs||0));}
function eventIcon(type){return {"Goal":"⚽","Own Goal":"⚽","Assist":"🎯","Yellow Card":"🟨","Red Card":"🟥","Player of the Match":"⭐","Substitution":"🔁"}[type]||"•";}

let pendingGoalTeamId="";
function eventPlayersForMatch(matchId, teamFilterId=""){
  const match=data.fixtures.find(f=>f.id===matchId);
  if(!match)return [];
  const homeId=actualFixtureTeamId(match,"home"), awayId=actualFixtureTeamId(match,"away");
  return data.players
    .filter(p=>p.active!==false && [homeId,awayId].includes(p.teamId) && (!teamFilterId || p.teamId===teamFilterId))
    .sort((a,b)=>a.name.localeCompare(b.name));
}
function refreshEventPlayerOptions(teamFilterId=pendingGoalTeamId){
  const select=document.querySelector("#eventPlayer");
  if(!select)return;
  const current=select.value;
  const matchId=document.querySelector("#eventMatch")?.value || "";
  const players=eventPlayersForMatch(matchId,teamFilterId);
  select.innerHTML=players.length
    ? `<option value="">Select a player</option>${players.map(p=>`<option value="${p.id}">${p.name} — ${teamName(p.teamId)}</option>`).join("")}`
    : `<option value="">No eligible players for this match</option>`;
  if(players.some(p=>p.id===current))select.value=current;
}
function prepareGoalEvent(teamId){
  if(!isAdmin)return openLogin();
  const match=selectedControlMatch();
  if(!match || normalizedStatus(match)!=="live")return alert("Start or resume the match before recording a goal.");
  showAdminMatchPane("events",false,false);
  pendingGoalTeamId=teamId;
  const cancel=document.getElementById("adminCancelQuickGoal");if(cancel)cancel.hidden=false;
  const matchSelect=document.querySelector("#eventMatch");
  const typeSelect=document.querySelector("#eventType");
  if(matchSelect)matchSelect.value=match.id;
  if(typeSelect)typeSelect.value="Goal";
  refreshEventPlayerOptions(teamId);
  const help=document.querySelector("#ownGoalHelp");
  if(help){help.style.display="block";help.innerHTML=`Select the scorer for <strong>${teamName(teamId)}</strong>, then click <strong>Add event</strong>. The live score will increase automatically.`;}
  document.querySelector("#eventForm")?.scrollIntoView({behavior:"smooth",block:"center"});
  setTimeout(()=>document.querySelector("#eventPlayer")?.focus(),350);
}

function eventScoringTeamId(event, match){
  const player=data.players.find(x=>x.id===event.playerId);
  const playerTeamId=event.teamId || player?.teamId || "";
  if(event.type==="Own Goal"){
    if(playerTeamId===match?.home)return match.away;
    if(playerTeamId===match?.away)return match.home;
  }
  return playerTeamId;
}
function goalEventsForTeam(matchId, teamId){
  const match=data.fixtures.find(f=>f.id===matchId);
  return matchEvents(matchId).filter(e=>["Goal","Own Goal"].includes(e.type) && eventScoringTeamId(e,match)===teamId);
}
function teamScorersHtml(f, teamId, align="left"){
  const targetTeamId=actualFixtureTeamId(f,teamId);
  const goals=goalEventsForTeam(f.id,targetTeamId);
  if(!goals.length)return `<div class="team-scorers-empty">No goals</div>`;
  return `<div class="team-scorers ${align}">${goals.map(e=>{
    const p=data.players.find(x=>x.id===e.playerId);
    return `<div class="team-scorer-line"><span>${playerLink(e.playerId)}${e.type==="Own Goal"?` <span class="og-tag">OG</span>`:""} <strong>${Number(e.minute||0)}'</strong></span></div>`;
  }).join("")}</div>`;
}

function teamCardsHtml(f,teamId){
  const targetTeamId=actualFixtureTeamId(f,teamId);
  const cards=matchEvents(f.id).filter(e=>{
    if(!["Yellow Card","Red Card"].includes(e.type))return false;
    const p=data.players.find(x=>x.id===e.playerId);
    return (e.teamId || p?.teamId || "")===targetTeamId;
  });
  if(!cards.length)return `<div class="team-cards-empty">No cards</div>`;
  return `<div class="team-card-events">${cards.map(e=>{
    const p=data.players.find(x=>x.id===e.playerId);
    const cls=e.type==="Red Card"?"red-card-detail":"yellow-card-detail";
    return `<div class="team-card-line"><span class="${cls}"></span><span>${playerLink(e.playerId)} <strong>${Number(e.minute||0)}'</strong></span></div>`;
  }).join("")}</div>`;
}
function completedTeamMatchDetailsHtml(f,teamId,align="left"){
  return `<div class="completed-team-events">
    <div class="completed-event-label">Goals</div>${teamScorersHtml(f,teamId,align)}
    <div class="completed-event-label">Cards</div>${teamCardsHtml(f,teamId)}
  </div>`;
}

function renderLiveMatch(){
  const panel=document.querySelector("#liveMatchPanel"); if(!panel)return;
  const f=activeMatch(); panel.classList.toggle("visible",Boolean(f)); if(!f)return;
  const status=normalizedStatus(f);
  panel.classList.toggle("paused",status==="paused" || status==="halftime");
  document.querySelector("#liveStatusLabel").textContent=matchStatusV16(f).toUpperCase();
  document.querySelector("#liveHomeName").textContent=teamName(f.home);
  document.querySelector("#liveAwayName").textContent=teamName(f.away);
  document.querySelector("#liveScore").textContent=resultTextV16(f);
  document.querySelector("#liveMatchWeek").textContent=`Week ${displayWeek(f)} • ${f.venue||""}`;
  document.querySelector("#liveClock").textContent=displayClockV16(f);
  const timeline=matchEvents(f.id);
  const goals=timeline.filter(e=>["Goal","Own Goal"].includes(e.type));
  document.querySelector("#liveGoalScorers").innerHTML=goals.length?`
    <div class="live-team-scorers">
      <div class="live-team-scorer-column"><h4>${teamName(f.home)}</h4>${teamScorersHtml(f,f.home,"left")}</div>
      <div class="live-team-scorer-column away"><h4>${teamName(f.away)}</h4>${teamScorersHtml(f,f.away,"right")}</div>
    </div>`:`<div class="muted">No goals yet.</div>`;
  document.querySelector("#liveTimeline").innerHTML=timeline.length?timeline.map(e=>{
    const p=data.players.find(x=>x.id===e.playerId);
    if(e.type==="Substitution")return `<div class="timeline-item"><strong>${e.minute||0}'</strong><span>🔁 Substitution — <span class="sub-out">⬇ ${playerLink(e.playerOutId)}</span> / <span class="sub-in">⬆ ${playerLink(e.playerInId)}</span></span></div>`;
    return `<div class="timeline-item"><strong>${e.minute||0}'</strong><span>${eventIcon(e.type)} ${e.type}${p?` — ${p.name}${e.type==="Own Goal"?` <span class="og-tag">OG</span>`:""}`:""}</span></div>`;
  }).join(""):`<div class="muted">Live match events will appear here.</div>`;
  const liveLineups=document.querySelector("#liveLineupsContent");
  if(liveLineups){
    liveLineups.innerHTML=`<div class="live-lineup-grid">
      <div class="live-lineup-team"><div class="live-lineup-team-head">${teamLogo(f.home)?`<img class="live-lineup-logo" src="${encodeURI(teamLogo(f.home))}" alt="${teamName(f.home)} logo">`:""}<h4>${teamName(f.home)}</h4></div>${lineupHtml(f,"home")}<h4 style="margin-top:12px">Substitutions</h4>${substitutionsHtml(f,actualFixtureTeamId(f,"home"))}</div>
      <div class="live-lineup-team away"><div class="live-lineup-team-head">${teamLogo(f.away)?`<img class="live-lineup-logo" src="${encodeURI(teamLogo(f.away))}" alt="${teamName(f.away)} logo">`:""}<h4>${teamName(f.away)}</h4></div>${lineupHtml(f,"away")}<h4 style="margin-top:12px">Substitutions</h4>${substitutionsHtml(f,actualFixtureTeamId(f,"away"))}</div>
    </div>`;
    const liveGallery=document.querySelector("#liveGalleryContent");
    if(liveGallery) liveGallery.innerHTML=matchGalleryHtml(f);
    const liveStats=document.querySelector("#liveStatisticsContent");
    if(liveStats){
      const ev=matchEvents(f.id);
      const count=(teamId,type)=>ev.filter(e=>e.teamId===teamId&&e.type===type).length;
      const homeGoals=Number(f.homeScore||0), awayGoals=Number(f.awayScore||0);
      liveStats.innerHTML=`<div class="match-stat-grid">
        <div class="match-stat-team">${teamName(f.home)}</div><div class="match-stat-label">Statistic</div><div class="match-stat-team">${teamName(f.away)}</div>
        <div class="match-stat-value">${homeGoals}</div><div class="match-stat-label">Goals</div><div class="match-stat-value">${awayGoals}</div>
        <div class="match-stat-value">${count(actualFixtureTeamId(f,"home"),"Yellow Card")}</div><div class="match-stat-label">Yellow Cards</div><div class="match-stat-value">${count(actualFixtureTeamId(f,"away"),"Yellow Card")}</div>
        <div class="match-stat-value">${count(actualFixtureTeamId(f,"home"),"Red Card")}</div><div class="match-stat-label">Red Cards</div><div class="match-stat-value">${count(actualFixtureTeamId(f,"away"),"Red Card")}</div>
        <div class="match-stat-value">${count(actualFixtureTeamId(f,"home"),"Substitution")}</div><div class="match-stat-label">Substitutions</div><div class="match-stat-value">${count(actualFixtureTeamId(f,"away"),"Substitution")}</div>
      </div>`;
    }
  }
}
function selectedControlMatch(){const id=document.querySelector("#controlMatch")?.value;return data.fixtures.find(f=>f.id===id)||data.fixtures[0];}
function potmCandidatesForMatch(f){
  if(!f)return [];
  const homeId=actualFixtureTeamId(f,"home"), awayId=actualFixtureTeamId(f,"away");
  const matchPlayerIds=new Set([
    ...(fixtureLineups(f).home||[]),
    ...(fixtureLineups(f).away||[]),
    ...data.events.filter(e=>e.matchId===f.id).flatMap(e=>[e.playerId,e.playerOutId,e.playerInId].filter(Boolean))
  ]);
  if(!matchPlayerIds.size){
    data.players.filter(p=>[homeId,awayId].includes(p.teamId)).forEach(p=>matchPlayerIds.add(p.id));
  }
  const ev=data.events.filter(e=>e.matchId===f.id && e.type!=="Player of the Match");
  const homeWon=winningSideV16(f)==="home", awayWon=winningSideV16(f)==="away";
  const winnerId=homeWon?homeId:awayWon?awayId:"";
  const scores=new Map();
  matchPlayerIds.forEach(id=>scores.set(id,{score:0,goals:0,assists:0,yellow:0,red:0,ownGoals:0}));
  ev.forEach(e=>{
    const r=scores.get(e.playerId); if(!r)return;
    if(e.type==="Goal"){r.goals++;r.score+=4;}
    else if(e.type==="Assist"){r.assists++;r.score+=2;}
    else if(e.type==="Yellow Card"){r.yellow++;r.score-=1;}
    else if(e.type==="Red Card"){r.red++;r.score-=3;}
    else if(e.type==="Own Goal"){r.ownGoals++;r.score-=2;}
  });
  const existingPotm=data.events.find(e=>e.matchId===f.id&&e.type==="Player of the Match");
  return [...scores.entries()].map(([playerId,r])=>{
    const p=data.players.find(x=>x.id===playerId);
    if(!p)return null;
    if(winnerId && p.teamId===winnerId && (r.goals||r.assists))r.score+=0.5;
    return {...r,playerId,name:p.name,teamId:p.teamId,isCurrentPotm:existingPotm?.playerId===playerId};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||b.goals-a.goals||b.assists-a.assists||a.yellow-b.yellow||a.name.localeCompare(b.name)).slice(0,3);
}
function potmPerformanceText(c){
  const bits=[];
  if(c.goals)bits.push(`${c.goals} Goal${c.goals===1?"":"s"}`);
  if(c.assists)bits.push(`${c.assists} Assist${c.assists===1?"":"s"}`);
  if(c.yellow)bits.push(`${c.yellow} YC`);
  if(c.red)bits.push(`${c.red} RC`);
  if(c.ownGoals)bits.push(`${c.ownGoals} OG`);
  return bits.length?bits.join(" • "):"No scoring events recorded";
}
function renderPotmRecommendation(f){
  const card=document.querySelector("#potmRecommendationCard"), list=document.querySelector("#potmRecommendationList");
  if(!card||!list)return;
  if(!f||normalizedStatus(f)!=="finished"){card.style.display="none";list.innerHTML="";return;}
  card.style.display="block";
  const existing=data.events.find(e=>e.matchId===f.id&&e.type==="Player of the Match");
  const candidates=potmCandidatesForMatch(f);
  if(!candidates.length){list.innerHTML='<div class="muted">No eligible players found for this match.</div>';return;}
  list.innerHTML=candidates.map((c,i)=>`<div class="potm-recommendation-row">
    <div class="potm-recommendation-main"><strong>${i===0?"Recommended: ":""}${escapeHtml(c.name)}${c.isCurrentPotm?' <span class="badge">Selected POTM</span>':""}</strong><small class="muted">${teamName(c.teamId)} • ${potmPerformanceText(c)}${i===0?" • Highest performance score":""}</small></div>
    <div class="potm-recommendation-actions"><button class="btn ${c.isCurrentPotm?"secondary":"success"}" type="button" data-select-potm="${c.playerId}" ${c.isCurrentPotm?"disabled":""}>${c.isCurrentPotm?"Selected":"Select as POTM"}</button></div>
  </div>`).join("") + (existing?'<div class="muted" style="margin-top:8px">Selecting another player replaces the current POTM for this match.</div>':'');
}
async function selectRecommendedPotm(playerId){
  if(!isAdmin)return openLogin();
  const f=selectedControlMatch(); if(!f||normalizedStatus(f)!=="finished")return alert("POTM can be selected after the match is completed.");
  const player=data.players.find(p=>p.id===playerId); if(!player)return alert("Player not found.");
  const homeId=actualFixtureTeamId(f,"home"),awayId=actualFixtureTeamId(f,"away");
  if(![homeId,awayId].includes(player.teamId))return alert("This player is not eligible for this match.");
  data.events=data.events.filter(e=>!(e.matchId===f.id&&e.type==="Player of the Match"));
  data.events.push({id:"E"+Date.now(),matchId:f.id,playerId:player.id,teamId:player.teamId,type:"Player of the Match",minute:Math.floor(Number(f.elapsedSeconds||0)/60),createdAtMs:Date.now()});
  try{await save();flash();render();}catch(err){alert(err.message);}
}
function renderControlCenter(){
  renderBroadcastAdmin();
  const f=selectedControlMatch();
  renderAdminDashboardContext();
  renderAdminBroadcastPicker(f);
  const score=document.querySelector("#controlScore");
  if(!f){
    document.querySelector("#controlMatchName").textContent="No match selected";
    const st=document.querySelector("#controlStatusText");
    st.textContent="No fixtures"; st.className="muted";
    document.querySelector("#controlHomeName").textContent="Home";
    document.querySelector("#controlAwayName").textContent="Away";
    score.textContent="—";
    score.setAttribute("aria-label","No match selected");
    document.querySelector("#controlClock").textContent="00:00";
    ["startMatchBtn","halfTimeBtn","pauseMatchBtn","resumeMatchBtn","endMatchBtn","resetCompletedMatchBtn","homeGoalBtn","awayGoalBtn"].forEach(id=>document.getElementById(id).disabled=true);
    renderPotmRecommendation(null);
    renderLineupManager();
    renderV16Control(null);
    renderAdminMatchAvailability(null);
    return;
  }
  const status=normalizedStatus(f);
  document.querySelector("#controlMatchName").textContent=`${teamName(f.home)} vs ${teamName(f.away)}`;
  const text=status==="live"?"🔴 LIVE":status==="halftime"?"Half Time":status==="paused"?"Paused":status==="finished"?"Full Time":"Scheduled";
  const st=document.querySelector("#controlStatusText"); st.textContent=text; st.className=`${status==="live"?"status-live":status==="halftime"?"status-halftime":status==="paused"?"status-paused":status==="finished"?"status-finished":"muted"}`;
  document.querySelector("#controlHomeName").textContent=teamName(f.home);
  document.querySelector("#controlAwayName").textContent=teamName(f.away);
  const scoreText=`${Number(f.homeScore||0)}–${Number(f.awayScore||0)}`;
  if(score.textContent!==scoreText)score.textContent=scoreText;
  score.setAttribute("aria-label",`${teamName(f.home)} ${Number(f.homeScore||0)}, ${teamName(f.away)} ${Number(f.awayScore||0)}`);
  document.querySelector("#controlClock").textContent=displayClockV16(f);
  document.querySelector("#startMatchBtn").disabled=status!=="scheduled";
  document.querySelector("#halfTimeBtn").disabled=status!=="live";
  document.querySelector("#pauseMatchBtn").disabled=status!=="live";
  document.querySelector("#resumeMatchBtn").disabled=!["paused","halftime"].includes(status);
  document.querySelector("#resumeMatchBtn").textContent=status==="halftime"?"Start Second Half":"Resume";
  document.querySelector("#endMatchBtn").disabled=!["live","paused","halftime"].includes(status);
  document.querySelector("#resetCompletedMatchBtn").disabled=status!=="finished";
  document.querySelector("#homeGoalBtn").disabled=status!=="live";
  document.querySelector("#awayGoalBtn").disabled=status!=="live";
  renderPotmRecommendation(f);
  renderLineupManager();
  renderV16Control(f);
  renderAdminMatchAvailability(f);
}
async function updateControlledMatch(mutator){
  if(!isAdmin)return openLogin();
  const f=selectedControlMatch(); if(!f)return;
  if(!cloudReady||savingV16)return alert("Wait for server connection.");
  try{mutator(f);await save();render();flash();}catch(err){alert(err.message);}
}

function managedEventMatchId(){
  const el=document.querySelector("#manageEventMatch");
  return el?.value || data.fixtures?.[0]?.id || "";
}
function eventDisplayText(e){
  if(e.type==="Substitution")return `${Number(e.minute||0)}' • 🔁 Substitution • ${playerLink(e.playerOutId)} → ${playerLink(e.playerInId)}`;
  const p=data.players.find(x=>x.id===e.playerId);
  return `${Number(e.minute||0)}' • ${eventIcon(e.type)} ${e.type} • ${p?.name||"Unknown player"}`;
}
function selectedManagedEvent(){
  const id=document.querySelector("#manageEventEntry")?.value;
  return data.events.find(e=>String(e.id)===String(id));
}
function playerTeamForMatch(player, match, existingEvent=null){
  if(!player||!match)return "";
  const ids=[actualFixtureTeamId(match,"home"),actualFixtureTeamId(match,"away")];
  if(ids.includes(player.teamId))return player.teamId;
  if(ids.includes(player.previousTeamId))return player.previousTeamId;
  if(existingEvent && String(existingEvent.playerId)===String(player.id) && ids.includes(existingEvent.teamId))return existingEvent.teamId;
  return "";
}
function adjustScoreForEvent(event, direction){
  if(!event || !["Goal","Own Goal"].includes(event.type))return;
  const match=data.fixtures.find(f=>f.id===event.matchId);
  if(!match)return;
  const scoringTeamId=eventScoringTeamId(event,match);
  const delta=direction>=0?1:-1;
  if(scoringTeamId===actualFixtureTeamId(match,"home"))match.homeScore=Math.max(0,Number(match.homeScore||0)+delta);
  else if(scoringTeamId===actualFixtureTeamId(match,"away"))match.awayScore=Math.max(0,Number(match.awayScore||0)+delta);
}
function renderEventManager(){
  const matchSelect=document.querySelector("#manageEventMatch");
  const eventSelect=document.querySelector("#manageEventEntry");
  const details=document.querySelector("#manageEventDetails");
  const list=document.querySelector("#manageEventList");
  const removeBtn=document.querySelector("#removeSelectedEventBtn");
  const editPanel=document.querySelector("#editEventPanel");
  const editPlayer=document.querySelector("#editEventPlayer");
  const editType=document.querySelector("#editEventType");
  const editMinute=document.querySelector("#editEventMinute");
  const saveEditBtn=document.querySelector("#saveEventChangesBtn");
  if(!matchSelect||!eventSelect||!details||!list||!removeBtn||!editPanel||!editPlayer||!editType||!editMinute||!saveEditBtn)return;

  const matchId=managedEventMatchId();
  const match=data.fixtures.find(f=>f.id===matchId);
  const events=matchEvents(matchId);
  const previous=eventSelect.value;
  eventSelect.innerHTML=events.length
    ? `<option value="">Select an event</option>${events.map(e=>`<option value="${e.id}">${eventDisplayText(e)}</option>`).join("")}`
    : `<option value="">No recorded events for this match</option>`;
  if(events.some(e=>String(e.id)===String(previous)))eventSelect.value=previous;

  const chosen=selectedManagedEvent();
  if(chosen && match){
    const p=data.players.find(x=>x.id===chosen.playerId);
    if(chosen.type==="Substitution") {
      details.innerHTML=`<strong>🔁 Substitution</strong><br>${teamName(chosen.teamId)} • ${Number(chosen.minute||0)}'<br><span class="sub-out">⬇ ${playerName(chosen.playerOutId)}</span> &nbsp; <span class="sub-in">⬆ ${playerName(chosen.playerInId)}</span>`;
      editPanel.style.display="none";
      removeBtn.disabled=false;
      saveEditBtn.disabled=true;
    } else {
      const eligiblePlayers=data.players.filter(player=>{
        if(String(player.id)===String(chosen.playerId))return true;
        return Boolean(playerTeamForMatch(player,match));
      }).sort((a,b)=>a.name.localeCompare(b.name));
      editPlayer.innerHTML=eligiblePlayers.map(player=>{
        const matchTeam=playerTeamForMatch(player,match,chosen);
        return `<option value="${player.id}">${player.name} — ${teamName(matchTeam||player.teamId)}</option>`;
      }).join("");
      editPlayer.value=chosen.playerId;
      editType.value=chosen.type;
      editMinute.value=Number(chosen.minute||0);
      details.innerHTML=`<strong>${eventIcon(chosen.type)} ${chosen.type}</strong><br>${p?.name||"Unknown player"} • ${teamName(chosen.teamId||p?.teamId)} • ${Number(chosen.minute||0)}'`;
      editPanel.style.display="block";
      removeBtn.disabled=false;
      saveEditBtn.disabled=false;
    }
  }else{
    details.textContent=events.length?"Select an event from the dropdown above.":"No events have been recorded for this match.";
    editPanel.style.display="none";
    removeBtn.disabled=true;
    saveEditBtn.disabled=true;
  }

  list.innerHTML=events.length?events.map(e=>{
    const p=data.players.find(x=>x.id===e.playerId);
    const desc=e.type==="Substitution"
      ? `<span class="sub-out">⬇ ${playerLink(e.playerOutId)}</span> / <span class="sub-in">⬆ ${playerLink(e.playerInId)}</span> • ${teamName(e.teamId)}`
      : `${playerLink(e.playerId)}${e.type==="Own Goal"?` <span class="og-tag">OG</span>`:""} • ${teamName(e.teamId||p?.teamId)}`;
    return `<div class="managed-event">
      <div class="managed-event-minute">${Number(e.minute||0)}'</div>
      <div><div class="managed-event-type">${eventIcon(e.type)} ${e.type}</div><div class="muted">${desc}</div></div>
      <button class="delete-event-btn" type="button" data-event-id="${e.id}">Remove</button>
    </div>`;
  }).join(""):`<div class="muted" style="padding:10px 0">No events recorded for this match.</div>`;
}
async function saveEventChanges(){
  if(!isAdmin)return openLogin();
  const event=selectedManagedEvent();
  if(!event)return alert("Select an event to edit.");
  const match=data.fixtures.find(f=>f.id===event.matchId);
  if(match?.forfeit||match?.shootout)return alert("This result is locked.");
  const player=data.players.find(p=>String(p.id)===String(document.querySelector("#editEventPlayer")?.value));
  const type=document.querySelector("#editEventType")?.value;
  const minute=Number(document.querySelector("#editEventMinute")?.value||0);
  if(!match||!player)return alert("Select a valid player and match.");
  const eventTeamId=playerTeamForMatch(player,match,event);
  if(!eventTeamId)return alert("The selected player is not associated with either team in this match.");

  if(data.events.some(e=>e.goalEventId===event.id||e.id===event.id+"-A")&&(type!==event.type||player.id!==event.playerId))return alert("Undo the linked goal and assist, then record the corrected goal.");
  const oldSnapshot={...event};
  adjustScoreForEvent(oldSnapshot,-1);
  event.playerId=player.id;
  event.teamId=eventTeamId;
  event.type=type;
  event.minute=minute;
  event.updatedAtMs=Date.now();
  adjustScoreForEvent(event,1);

  try{
    await save();
    flash();
    render();
    const selector=document.querySelector("#manageEventEntry");
    if(selector)selector.value=event.id;
    renderEventManager();
  }catch(err){
    adjustScoreForEvent(event,-1);
    Object.assign(event,oldSnapshot);
    adjustScoreForEvent(event,1);
    alert(err.message);
  }
}

async function removeEvent(eventId){
  if(!isAdmin)return openLogin();
  const event=data.events.find(e=>String(e.id)===String(eventId));
  if(!event)return alert("The selected event could not be found. Refresh the page and try again.");
  const locked=data.fixtures.find(f=>f.id===event.matchId);if(locked?.forfeit||locked?.shootout)return alert("This result is locked.");
  const p=data.players.find(x=>x.id===event.playerId);
  const description=event.type==="Substitution"
    ? `Substitution (${playerName(event.playerOutId)} → ${playerName(event.playerInId)}) at ${Number(event.minute||0)}'`
    : `${event.type}${p?` for ${p.name}`:""} at ${Number(event.minute||0)}'`;
  if(!confirm(`Remove ${description}?`))return;
  adjustScoreForEvent(event,-1);
  data.events=data.events.filter(e=>String(e.id)!==String(eventId)&&e.goalEventId!==eventId&&e.id!==eventId+"-A");
  try{await save();flash();renderEventManager();}catch(err){alert(err.message);}
}

function selectedManagedTeamId(){
  return document.querySelector("#managePlayerTeam")?.value || data.teams?.[0]?.id || "";
}
function activePlayersForTeam(teamId){
  return data.players.filter(p=>p.teamId===teamId && p.active!==false).sort((a,b)=>a.name.localeCompare(b.name));
}
function selectedManagedPlayer(){
  const id=document.querySelector("#managePlayerSelect")?.value;
  return data.players.find(p=>String(p.id)===String(id));
}
let registeredPlayers=[];
async function loadRegisteredPlayers(){
  if(!isAdmin)return;
  const entries=[];
  for(const c of competitions){
    try{
      const snap=await competitionDocRef(c.id).get();
      const roster=snap.data()?.players||[];
      for(const player of roster){if(player?.name)entries.push({...player,sourceCompetition:c.name,sourceId:c.id});}
    }catch(err){console.warn("Could not read registered players for",c.id,err);}
  }
  const names=new Set();registeredPlayers=entries.filter(p=>{const k=p.name.trim().toLocaleLowerCase();if(names.has(k))return false;names.add(k);return true;}).sort((a,b)=>a.name.localeCompare(b.name));
  renderRegisteredPlayerOptions();
}
function renderRegisteredPlayerOptions(){
  const sel=document.querySelector("#registeredPlayerSelect");if(!sel)return;
  const previous=sel.value;
  const present=new Set((data.players||[]).filter(p=>p.active!==false).map(p=>p.name.trim().toLocaleLowerCase()));
  const available=registeredPlayers.filter(p=>!present.has(p.name.trim().toLocaleLowerCase()));
  sel.innerHTML=`<option value="">Choose registered player (optional)</option>`+available.map(p=>`<option value="${encodeURIComponent(p.name)}">${escapeHtml(p.name)} — ${escapeHtml(p.sourceCompetition)}</option>`).join("");
  if([...sel.options].some(o=>o.value===previous))sel.value=previous;
}
function selectRegisteredPlayer(){
  const value=document.querySelector("#registeredPlayerSelect")?.value;
  const p=registeredPlayers.find(p=>encodeURIComponent(p.name)===value);
  if(!p)return;
  document.querySelector("#manageNewPlayerName").value=p.name;
  document.querySelector("#manageNewPlayerNumber").value=p.number||"";
  document.querySelector("#manageNewPlayerPosition").value=p.position||"";
}
function renderTeamManager(){
  const teamSelect=document.querySelector("#managePlayerTeam");
  const playerSelect=document.querySelector("#managePlayerSelect");
  const actionSelect=document.querySelector("#managePlayerAction");
  const destinationSelect=document.querySelector("#transferPlayerTeam");
  const destinationLabel=document.querySelector("#transferTeamLabel");
  const existingFields=document.querySelector("#existingPlayerFields");
  const addFields=document.querySelector("#addPlayerFields");
  const editFields=document.querySelector("#editPlayerFields");
  const applyBtn=document.querySelector("#applyPlayerManagementBtn");
  const summary=document.querySelector("#managePlayerSummary");
  if(!teamSelect||!playerSelect||!actionSelect||!destinationSelect||!destinationLabel||!existingFields||!addFields||!editFields||!applyBtn||!summary)return;
  const teamId=selectedManagedTeamId();
  const players=activePlayersForTeam(teamId);
  const previousPlayer=playerSelect.value;
  playerSelect.innerHTML=players.length
    ? `<option value="">Select a player</option>${players.map(p=>`<option value="${p.id}">${p.name}${p.captain?" (Captain)":""}</option>`).join("")}`
    : `<option value="">No active players on this team</option>`;
  if(players.some(p=>String(p.id)===String(previousPlayer)))playerSelect.value=previousPlayer;
  renderRegisteredPlayerOptions();
  const action=actionSelect.value || "add";
  const adding=action==="add";
  const editing=action==="edit";
  existingFields.style.display=adding?"none":"grid";
  addFields.style.display=adding?"block":"none";
  editFields.style.display=editing?"block":"none";
  const isTransfer=action==="transfer";
  destinationLabel.style.display=isTransfer?"block":"none";
  const previousDestination=destinationSelect.value;
  const destinations=data.teams.filter(t=>t.id!==teamId);
  destinationSelect.innerHTML=destinations.map(t=>`<option value="${t.id}">${t.name}</option>`).join("");
  if(destinations.some(t=>t.id===previousDestination))destinationSelect.value=previousDestination;
  const labels={add:"Add player",edit:"Save player changes",remove:"Remove selected player",transfer:"Transfer selected player",captain:"Make selected player captain"};
  applyBtn.textContent=labels[action]||"Apply change";
  const player=selectedManagedPlayer();
  applyBtn.disabled=!adding && !player;
  if(adding){summary.textContent=`Add a new player to ${teamName(teamId)} for ${competitionShortLabel()}.`;return;}
  if(editing && player){
    document.querySelector("#manageEditPlayerName").value=player.name||"";
    document.querySelector("#manageEditPlayerNumber").value=player.number||"";
    document.querySelector("#manageEditPlayerPosition").value=player.position||"";
    summary.textContent=`Edit ${player.name}'s competition roster details.`;return;
  }
  if(action==="captain"){
    const captain=players.find(p=>p.captain);
    summary.textContent=captain?`Current captain: ${captain.name}. Select another player to replace them.`:"No captain is currently selected.";
    return;
  }
  summary.textContent=players.length?"Choose a player and apply the selected action. Transfers are saved permanently in Firebase.":"No active players are registered on this team.";
}
function preservePlayerEventTeam(playerId, oldTeamId){
  data.events=data.events.map(e=>String(e.playerId)===String(playerId) && !e.teamId ? {...e,teamId:oldTeamId} : e);
}
async function applyPlayerManagement(){
  if(!isAdmin)return openLogin();
  const teamId=selectedManagedTeamId();
  const action=document.querySelector("#managePlayerAction").value;
  if(action==="add"){
    const name=document.querySelector("#manageNewPlayerName").value.trim();
    if(!name)return alert("Enter the player's name.");
    if(data.players.some(p=>p.active!==false&&p.name.trim().toLowerCase()===name.toLowerCase()))return alert("This player is already registered in this competition.");
    data.players.push({id:`P${Date.now()}`,name,teamId,active:true,captain:false,number:document.querySelector("#manageNewPlayerNumber").value,position:document.querySelector("#manageNewPlayerPosition").value.trim(),photo:"",createdAtMs:Date.now()});
    document.querySelector("#manageNewPlayerName").value="";
    document.querySelector("#manageNewPlayerNumber").value="";
    document.querySelector("#manageNewPlayerPosition").value="";
  }else{
    const player=selectedManagedPlayer();
    if(!player)return alert("Select a player first.");
    if(action==="edit"){
      const name=document.querySelector("#manageEditPlayerName")?.value.trim();if(!name)return alert("Enter the player's name.");
      player.name=name;player.number=document.querySelector("#manageEditPlayerNumber")?.value||"";player.position=document.querySelector("#manageEditPlayerPosition")?.value.trim()||"";player.updatedAtMs=Date.now();
      try{render();await save();flash();}catch(err){alert(err.message);}return;
    }

    if(!player)return alert("Select a player first.");
    const oldTeamId=player.teamId;
    preservePlayerEventTeam(player.id,oldTeamId);
    if(action==="transfer"){
      const newTeamId=document.querySelector("#transferPlayerTeam").value;
      if(!newTeamId || newTeamId===oldTeamId)return alert("Choose a different destination team.");
      if(!confirm(`Transfer ${player.name} from ${teamName(oldTeamId)} to ${teamName(newTeamId)}? This change is permanent.`))return;
      player.previousTeamId=oldTeamId; player.teamId=newTeamId; player.active=true; player.captain=false; player.transferredAtMs=Date.now();
    }else if(action==="captain"){
      if(!confirm(`Make ${player.name} captain of ${teamName(teamId)}?`))return;
      data.players.filter(p=>p.teamId===teamId).forEach(p=>p.captain=false);
      player.captain=true; player.captainSinceMs=Date.now();
    }else{
      const stats=statsFor(player.id);
      if(!confirm(`Remove ${player.name} from ${teamName(oldTeamId)}? Historical statistics will remain (${stats.goals} goals, ${stats.assists} assists, ${stats.yellow} yellow cards, ${stats.red} red cards, ${stats.potm} POTM awards).`))return;
      player.active=false; player.captain=false; player.removedAtMs=Date.now();
    }
  }
  try{render();await save();flash();}catch(err){alert(err.message);}
}


function openCompetitionSwitcher(){document.querySelector("#competitionSwitcherModal")?.classList.add("open");renderCompetitionUI();}
function closeCompetitionSwitcher(){document.querySelector("#competitionSwitcherModal")?.classList.remove("open");}
async function persistCompetitionConfig(){
  if(!isAdmin)throw new Error("Admin login required.");
  await leagueConfigRef.set({competitions:structuredClone(competitions),currentCompetitionId,updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
}
async function initializeSelectedCompetition(){
  if(!isAdmin)return openLogin();
  const id=document.querySelector("#adminCompetitionSelect")?.value||selectedCompetitionId;
  const c=competitionById(id);if(!c)return;
  const ref=competitionDocRef(id);const snap=await ref.get();
  if(snap.exists){alert(`${escapeHtml(c.name)} already has a data document. Nothing was overwritten.`);return;}
  if(!confirm(`Initialize ${c.fullName||c.name}?\n\nThis creates an empty competition with the three team identities. Rosters, fixtures, events and stats start empty.`))return;
  await ref.set({...emptyCompetitionData(),competitionId:id,createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
  document.querySelector("#competitionAdminStatus").textContent=`${escapeHtml(c.name)} initialized. You can now build its roster and fixtures.`;
  if(id===selectedCompetitionId)startLiveData();
}
async function saveSelectedCompetitionStatus(){
  if(!isAdmin)return openLogin();
  const id=document.querySelector("#adminCompetitionSelect")?.value||selectedCompetitionId;
  const status=document.querySelector("#adminCompetitionStatus")?.value||"upcoming";
  const c=competitions.find(x=>x.id===id);if(!c)return;
  if(id===currentCompetitionId && status!=="current")return alert("Set another competition as Current before changing this competition to another status.");
  c.status=status;
  if(status==="current"){
    currentCompetitionId=id;
    competitions.forEach(x=>{if(x.id!==id&&x.status==="current")x.status="upcoming";});
  }else if(currentCompetitionId===id){
    currentCompetitionId=competitions.find(x=>x.id!==id&&x.status==="current")?.id||currentCompetitionId;
  }
  await persistCompetitionConfig();renderCompetitionUI();
  document.querySelector("#competitionAdminStatus").textContent=`${escapeHtml(c.name)} status saved as ${status}.`;
}
async function setSelectedCompetitionCurrent(){
  if(!isAdmin)return openLogin();
  const id=document.querySelector("#adminCompetitionSelect")?.value||selectedCompetitionId;
  currentCompetitionId=id;
  competitions.forEach(c=>{if(c.id===id)c.status="current";else if(c.status==="current")c.status="upcoming";});
  await persistCompetitionConfig();renderCompetitionUI();
  document.querySelector("#competitionAdminStatus").textContent=`${competitionById(id)?.name||id} is now the default current competition.`;
}


function fixtureDateObject(value=""){
  const m=String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m){const d=new Date(Number(m[3]),Number(m[1])-1,Number(m[2]));return Number.isNaN(d.getTime())?null:d;}
  const iso=String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(iso){const d=new Date(Number(iso[1]),Number(iso[2])-1,Number(iso[3]));return Number.isNaN(d.getTime())?null:d;}
  return null;
}
function friendlyCompetitionDate(d){
  return new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric"}).format(d);
}
async function syncCompetitionDatesFromFixtures(){
  const c=competitions.find(x=>x.id===selectedCompetitionId);if(!c||selectedCompetitionId==="S1_LEAGUE")return;
  const dates=(data.fixtures||[]).map(f=>fixtureDateObject(f.date)).filter(Boolean).sort((a,b)=>a-b);
  const start=dates.length?friendlyCompetitionDate(dates[0]):"TBD";
  const end=dates.length?friendlyCompetitionDate(dates[dates.length-1]):"TBD";
  if(c.startDate===start && c.endDate===end)return;
  c.startDate=start;c.endDate=end;
  await persistCompetitionConfig();
  renderCompetitionUI();
}
function competitionFormatForType(type){
  return ({league:"League",league_final:"League + Final",super_cup:"Super Cup (legacy single match)",super_cup_playoff:"Super Cup – 3-Team Playoff",special:"Special / Other",single:"Single match",knockout:"Knockout",group_knockout:"Group + Knockout"})[type]||"Competition";
}
function competitionSlug(name){
  const base=String(name||"COMPETITION").toUpperCase().replace(/[^A-Z0-9]+/g,"_").replace(/^_+|_+$/g,"").slice(0,30)||"COMPETITION";
  let id=base;let n=2;while(competitionById(id)){id=`${base}_${n++}`;}return id;
}
async function createCompetitionFromAdmin(){
  if(!isAdmin)return openLogin();
  const name=document.querySelector("#newCompetitionName")?.value.trim();if(!name)return alert("Enter a competition name.");
  const group=document.querySelector("#newCompetitionGroup")?.value.trim()||"Other Tournaments";
  const type=document.querySelector("#newCompetitionType")?.value||"special";
  const icon=document.querySelector("#newCompetitionIcon")?.value.trim()||"🏆";
  const id=competitionSlug(name);
  const c={id,group,parentSeason:group.toLowerCase().startsWith("season ")?group.replace(/\s*\(.*/,""):"",name,fullName:name,icon,type,status:"upcoming",startDate:"TBD",endDate:"TBD",format:competitionFormatForType(type),description:type==="league_final"?"League stage followed by a Final between the top two teams.":`${competitionFormatForType(type)} competition.`};
  if(!confirm(`Create ${name}?\n\nAn empty competition will be created with the three team identities. You can then add players and fixtures from Admin.`))return;
  competitions.push(c);
  await persistCompetitionConfig();
  await competitionDocRef(id).set({...emptyCompetitionData(),competitionId:id,createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
  document.querySelector("#newCompetitionName").value="";
  selectedCompetitionId=id;leagueRef=competitionDocRef(id);
  renderCompetitionUI();startLiveData();renderGallery();renderAdminGallery();
  document.querySelector("#competitionAdminStatus").textContent=`${name} created. Add its players and fixtures below.`;
}
async function deleteCompetitionFromAdmin(){
  if(!isAdmin)return openLogin();
  const id=document.querySelector("#adminCompetitionSelect")?.value||selectedCompetitionId;
  const c=competitionById(id);if(!c)return;
  if(id==="S1_LEAGUE")return alert("Season 1 League is protected and cannot be deleted.");
  if(id===currentCompetitionId)return alert("This is the current competition. Set another competition as Current before deleting it.");
  let raw=null;try{const snap=await competitionDocRef(id).get();if(snap.exists)raw=snap.data();}catch{}
  const fixtures=Array.isArray(raw?.fixtures)?raw.fixtures:[];
  const events=Array.isArray(raw?.events)?raw.events:[];
  const hasPlayed=fixtures.some(f=>["finished","completed","live","paused","halftime"].includes(String(f.status||"").toLowerCase()))||events.length>0;
  if(hasPlayed)return alert("This competition already contains played-match data or recorded events. Mark it Completed or Cancelled instead of deleting its history.");
  const typed=prompt(`Permanent delete: type the competition name exactly to confirm.\n\n${escapeHtml(c.name)}`);
  if(typed!==c.name)return alert("Competition was not deleted.");
  try{
    const mediaSnap=await mediaRef.where("competitionId","==",id).get();
    const batch=db.batch();mediaSnap.docs.forEach(doc=>batch.delete(doc.ref));batch.delete(competitionDocRef(id));await batch.commit();
    competitions=competitions.filter(x=>x.id!==id);
    await persistCompetitionConfig();
    if(selectedCompetitionId===id){selectedCompetitionId=currentCompetitionId;leagueRef=competitionDocRef(selectedCompetitionId);startLiveData();}
    renderCompetitionUI();filterMediaForSelectedCompetition();renderGallery();renderAdminGallery();
    document.querySelector("#competitionAdminStatus").textContent=`${escapeHtml(c.name)} deleted. Cloudinary originals, if any, are not deleted from Cloudinary.`;
  }catch(err){alert(`Unable to delete competition: ${err.message}`);}
}

function toDateInputValue(value=""){
  const m=String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m)return `${m[3]}-${String(m[1]).padStart(2,"0")}-${String(m[2]).padStart(2,"0")}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value))?String(value):"";
}
function fromDateInputValue(value=""){
  const m=String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m?`${m[2]}/${m[3]}/${m[1]}`:value;
}
function toTimeInputValue(value=""){
  const m=String(value).match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if(!m)return /^\d{2}:\d{2}$/.test(String(value))?String(value):"";
  let h=Number(m[1]);const ampm=m[3].toUpperCase();if(ampm==="PM"&&h<12)h+=12;if(ampm==="AM"&&h===12)h=0;return `${String(h).padStart(2,"0")}:${m[2]}`;
}
function fromTimeInputValue(value=""){
  const m=String(value).match(/^(\d{2}):(\d{2})$/);if(!m)return value;let h=Number(m[1]);const ap=h>=12?"PM":"AM";h=h%12||12;return `${h}:${m[2]} ${ap}`;
}
function renderFixtureManager(){
  const sel=document.querySelector("#fixtureManageSelect"),home=document.querySelector("#fixtureManageHome"),away=document.querySelector("#fixtureManageAway");
  if(!sel||!home||!away)return;
  const previous=sel.value||"NEW";
  sel.innerHTML=`<option value="NEW">+ New fixture</option>${sortedFixtures().map(f=>`<option value="${f.id}">${escapeHtml(fixtureAdminLabel(f))}</option>`).join("")}`;
  sel.value=data.fixtures.some(f=>f.id===previous)?previous:"NEW";
  const comp=competitionById(selectedCompetitionId);
  const teamOptions=data.teams.map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join("");
  const finalHome=comp?.type==="league_final"?`<option value="FINAL1">1st Place (Final)</option>`:"";
  const finalAway=comp?.type==="league_final"?`<option value="FINAL2">2nd Place (Final)</option>`:"";
  home.innerHTML=teamOptions+finalHome;away.innerHTML=teamOptions+finalAway+(comp?.type==="super_cup_playoff"?'<option value="SUPER_PLAYOFF_WINNER">Playoff winner</option>':"");
  loadFixtureManagerFields();
}
function loadFixtureManagerFields(){
  const id=document.querySelector("#fixtureManageSelect")?.value;const f=data.fixtures.find(x=>x.id===id);
  document.querySelector("#v16Referee").value=f?.referee||"";document.querySelector("#v16Decider").checked=Boolean(f?.isDecider);
  const home=document.querySelector("#fixtureManageHome"),away=document.querySelector("#fixtureManageAway");
  if(!home||!away)return;
  home.disabled=away.disabled=Boolean(f?.superRound);V("v16Decider").disabled=Boolean(f?.superRound);
  if(f){
    document.querySelector("#fixtureManageWeek").value=f.week||1;home.value=f.home;away.value=f.away;
    document.querySelector("#fixtureManageDate").value=toDateInputValue(f.date||"");document.querySelector("#fixtureManageTime").value=toTimeInputValue(f.time||"");document.querySelector("#fixtureManageVenue").value=f.venue||"";
  }else{
    document.querySelector("#fixtureManageWeek").value=Math.max(1,...data.fixtures.map(x=>Number(x.week||0)))+1;document.querySelector("#fixtureManageDate").value="";document.querySelector("#fixtureManageTime").value="";document.querySelector("#fixtureManageVenue").value="De Anza High School";
    if(home.options.length)home.selectedIndex=0;if(away.options.length)away.selectedIndex=Math.min(1,away.options.length-1);
  }
}
async function saveManagedFixture(){
  if(!isAdmin)return openLogin();
  const select=document.querySelector("#fixtureManageSelect"),existingId=select?.value;
  const managed=data.fixtures.find(f=>f.id===existingId);if(competitionById(selectedCompetitionId)?.type==="super_cup_playoff"&&!managed?.superRound)return alert("Use Generate Super Cup fixtures to create the two matches.");
  const home=document.querySelector("#fixtureManageHome")?.value,away=document.querySelector("#fixtureManageAway")?.value;
  if(!home||!away||home===away)return alert("Choose two different teams.");
  const isFinal=home==="FINAL1"||away==="FINAL2";
  if(isFinal && !(home==="FINAL1"&&away==="FINAL2"))return alert("For the Final, select 1st Place as home and 2nd Place as away.");
  if(competitionById(selectedCompetitionId)?.type==="single" && data.fixtures.length && (!existingId||existingId==="NEW"))return alert("A single-match tournament already has a fixture.");
  const old=data.fixtures.find(f=>f.id===existingId);if(old && !["scheduled","postponed"].includes(normalizedStatus(old)))return alert("Match history is locked. Only scheduled or postponed fixtures can be edited here.");
  const payload={week:Number(document.querySelector("#fixtureManageWeek")?.value||1),home,away,date:fromDateInputValue(document.querySelector("#fixtureManageDate")?.value||""),time:fromTimeInputValue(document.querySelector("#fixtureManageTime")?.value||""),venue:document.querySelector("#fixtureManageVenue")?.value.trim()||"",homeScore:null,awayScore:null,status:"scheduled",isFinal};
  payload.referee=document.querySelector("#v16Referee").value.trim();payload.isDecider=managed?.superRound?managed.isDecider:document.querySelector("#v16Decider").checked;
  if(managed?.superRound){
    payload.home=managed.home;payload.away=managed.away;payload.isFinal=false;
    const other=data.fixtures.find(f=>f.superRound&&f.id!==managed.id);
    if(other&&payload.date&&other.date){const first=managed.superRound==="playoff"?payload:other,last=managed.superRound==="final"?payload:other;
      if(fixtureChronologicalTime(first)>fixtureChronologicalTime(last)||(first.date===last.date&&first.time&&last.time&&fixtureChronologicalTime(first)===fixtureChronologicalTime(last)))return alert("The final must be scheduled after the playoff.");}
  }
  if(existingId&&existingId!=="NEW"){const i=data.fixtures.findIndex(f=>f.id===existingId);if(i>=0){const {homeScore,awayScore,status,...schedule}=payload;data.fixtures[i]={...data.fixtures[i],...schedule};}}
  else{payload.id=`${isFinal?"FINAL":"M"}-${Date.now()}`;data.fixtures.push(payload);}
  await save();await syncCompetitionDatesFromFixtures();render();flash();
}
async function deleteManagedFixture(){
  if(!isAdmin)return openLogin();const id=document.querySelector("#fixtureManageSelect")?.value;if(!id||id==="NEW")return alert("Choose a fixture to delete.");
  const f=data.fixtures.find(x=>x.id===id);if(!f)return;
  if(f.superRound)return alert("Generated Super Cup fixtures are protected. Edit the schedule instead.");
  const status=normalizedStatus(f),hasEvents=data.events.some(e=>e.matchId===id);
  if(status!=="scheduled"||hasEvents)return alert("This fixture already has match activity. Reset/clear the match data first instead of deleting recorded history.");
  if(!confirm(`Delete ${teamName(f.home)} vs ${teamName(f.away)} from ${competitionShortLabel()}?`))return;
  data.fixtures=data.fixtures.filter(x=>x.id!==id);await save();await syncCompetitionDatesFromFixtures();render();flash();
}

function fillSelects(){
  const openMatches=Array.isArray(data.fixtures)?sortedFixtures():[];
  ["resultMatch","eventMatch","controlMatch","manageEventMatch"].forEach(id=>{
    const el=document.querySelector("#"+id);
    if(!el)return;
    const current=el.value;
    el.innerHTML=openMatches.length?openMatches.map(f=>`<option value="${f.id}">${escapeHtml(fixtureAdminLabel(f))}</option>`).join(""):`<option value="">No matches available</option>`;
    if([...el.options].some(o=>o.value===current))el.value=current;
  });
  const teamOptions=data.teams.map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join("");
  const manageTeam=document.querySelector("#managePlayerTeam");
  if(manageTeam){
    const current=manageTeam.value;
    manageTeam.innerHTML=teamOptions;
    manageTeam.value=data.teams.some(t=>t.id===current)?current:(data.teams[0]?.id||"");
  }
  refreshEventPlayerOptions();
}
document.querySelector("#tabs").addEventListener("click",e=>{
  const btn=e.target.closest("[data-tab]");
  if(!btn)return;
  if(btn.dataset.tab==="admin"&&!isAdmin){openLogin();return;}
  if(btn.dataset.tab==="home" && routeCompetition()){const url=new URL(location.href);url.searchParams.delete("competition");history.pushState({},"",url);switchCompetition(currentCompetitionId);}
  activateTab(btn.dataset.tab);
});
document.addEventListener("click",e=>{
  const open=e.target.closest("[data-open-tab]");
  if(open){const tab=open.dataset.openTab;if(tab==="admin"&&!isAdmin)return openLogin();activateTab(tab);return;}
  const comp=e.target.closest("[data-competition-id]");
  if(comp){openCompetitionPage(comp.dataset.competitionId);return;}
  const sw=e.target.closest("[data-switch-competition]");
  if(sw){openCompetitionPage(sw.dataset.switchCompetition);closeCompetitionSwitcher();return;}
  if(e.target.closest("[data-view-selected-competition]")){document.querySelector("#competitionDetailContent")?.scrollIntoView({behavior:"smooth",block:"start"});return;}
});
document.querySelector("#competitionSwitcherBtn")?.addEventListener("click",openCompetitionSwitcher);
document.querySelector("#closeCompetitionSwitcher")?.addEventListener("click",closeCompetitionSwitcher);
document.querySelector("#competitionSwitcherModal")?.addEventListener("click",e=>{if(e.target.id==="competitionSwitcherModal")closeCompetitionSwitcher();});
document.querySelector("#moreAdminBtn")?.addEventListener("click",()=>{if(!isAdmin)openLogin();else activateTab("admin");});
document.querySelectorAll(".stats-tab[data-stats-panel]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll(".stats-tab[data-stats-panel]").forEach(b=>b.classList.toggle("active",b===btn));document.querySelectorAll(".stats-panel").forEach(p=>p.classList.toggle("active",p.dataset.statsContent===btn.dataset.statsPanel));}));
document.querySelector("#adminCompetitionSelect")?.addEventListener("change",e=>{const c=competitionById(e.target.value);const st=document.querySelector("#adminCompetitionStatus");if(st)st.value=competitionStatus(c);});
document.querySelector("#switchAdminCompetitionBtn")?.addEventListener("click",()=>{const id=document.querySelector("#adminCompetitionSelect")?.value;if(id)switchCompetition(id);});
document.querySelector("#initializeCompetitionBtn")?.addEventListener("click",()=>initializeSelectedCompetition().catch(err=>alert(err.message)));
document.querySelector("#deleteCompetitionBtn")?.addEventListener("click",()=>deleteCompetitionFromAdmin().catch(err=>alert(err.message)));
document.querySelector("#createCompetitionForm")?.addEventListener("submit",e=>{e.preventDefault();createCompetitionFromAdmin().catch(err=>alert(err.message));});
document.querySelector("#saveCompetitionStatusBtn")?.addEventListener("click",()=>saveSelectedCompetitionStatus().catch(err=>alert(err.message)));
document.querySelector("#setCurrentCompetitionBtn")?.addEventListener("click",()=>setSelectedCompetitionCurrent().catch(err=>alert(err.message)));
document.querySelector("#fixtureManageSelect")?.addEventListener("change",loadFixtureManagerFields);
document.querySelector("#fixtureManagementForm")?.addEventListener("submit",e=>{e.preventDefault();saveManagedFixture().catch(err=>alert(err.message));});
document.querySelector("#deleteManagedFixtureBtn")?.addEventListener("click",()=>deleteManagedFixture().catch(err=>alert(err.message)));
document.querySelector("#resultForm").addEventListener("submit",async e=>{
  e.preventDefault(); if(!isAdmin)return openLogin(); const f=data.fixtures.find(x=>x.id===document.querySelector("#resultMatch").value);
  if(!f||f.forfeit||f.shootout||!usesStandings()||f.tieBreak&&f.tieBreak!=="draw")return alert("Use match control to finalize this match.");
  f.homeScore=Number(document.querySelector("#homeScore").value); f.awayScore=Number(document.querySelector("#awayScore").value); f.status="finished"; f.startedAtMs=null; f.finishedAtMs=Date.now();
  try{await save();flash();e.target.reset();}catch(err){alert(err.message);}
});
document.querySelector("#eventMatch").addEventListener("change",()=>{
  clearAdminQuickGoal();
  refreshEventPlayerOptions("");
});
document.querySelector("#eventType").addEventListener("change",e=>{
  if(e.target.value!=="Goal")clearAdminQuickGoal();
  refreshEventPlayerOptions();
  const help=document.querySelector("#ownGoalHelp");
  if(!help)return;
  if(e.target.value==="Own Goal"){
    help.style.display="block";
    help.textContent="For an own goal, choose the player who scored against their own team. The opposing team's live score will increase automatically.";
  }else if(e.target.value==="Goal"){
    help.style.display=pendingGoalTeamId?"block":"none";
    if(pendingGoalTeamId)help.innerHTML=`Select the scorer for <strong>${teamName(pendingGoalTeamId)}</strong>, then click <strong>Add event</strong>. The live score will increase automatically.`;
  }else help.style.display="none";
});
document.querySelector("#eventForm").addEventListener("submit",async e=>{
  e.preventDefault(); if(!isAdmin)return openLogin();
  if(!document.querySelector("#eventPlayer").value)return alert("Add a player first.");
  const matchId=document.querySelector("#eventMatch").value;
  const eventMatch=data.fixtures.find(f=>f.id===matchId);
  const minuteInput=document.querySelector("#eventMinute").value;
  const selectedPlayer=data.players.find(p=>p.id===document.querySelector("#eventPlayer").value);
  const autoMinute=eventMatch && ["live","paused","halftime"].includes(normalizedStatus(eventMatch)) ? Math.floor(elapsedSeconds(eventMatch)/60) : 0;
  const eventType=document.querySelector("#eventType").value;
  if(eventMatch && (eventMatch.forfeit || eventMatch.shootout?.winner || ["penalties","cancelled","abandoned"].includes(eventMatch.status)))return alert("Match events are locked for this result.");
  if(!eventMatch)return alert("Select a valid match.");
  const playerTeamId=selectedPlayer?.teamId||"";
  const eventHomeId=actualFixtureTeamId(eventMatch,"home"), eventAwayId=actualFixtureTeamId(eventMatch,"away");
  if(![eventHomeId,eventAwayId].includes(playerTeamId))return alert("The selected player is not on either team in this match.");
  if(eventType==="Goal" && pendingGoalTeamId && playerTeamId!==pendingGoalTeamId)return alert(`Select a scorer from ${teamName(pendingGoalTeamId)}.`);
  const newEvent={id:"E"+Date.now(),matchId,playerId:document.querySelector("#eventPlayer").value,teamId:playerTeamId,
    type:eventType,minute:minuteInput===""?autoMinute:Number(minuteInput),createdAtMs:Date.now()};
  data.events.push(newEvent);
  if(eventType==="Goal"){
    if(playerTeamId===eventHomeId)eventMatch.homeScore=Number(eventMatch.homeScore||0)+1;
    else if(playerTeamId===eventAwayId)eventMatch.awayScore=Number(eventMatch.awayScore||0)+1;
  }else if(eventType==="Own Goal"){
    if(playerTeamId===eventHomeId)eventMatch.awayScore=Number(eventMatch.awayScore||0)+1;
    else if(playerTeamId===eventAwayId)eventMatch.homeScore=Number(eventMatch.homeScore||0)+1;
  }
  try{
    const quickGoal=Boolean(pendingGoalTeamId);
    await save();flash();e.target.reset();clearAdminQuickGoal();fillSelects();
    if(quickGoal){showAdminMatchPane("live",false);renderControlCenter();}
    const help=document.querySelector("#ownGoalHelp");if(help)help.style.display="none";
  }catch(err){alert(err.message);}
});

document.querySelector("#manageEventMatch").addEventListener("change",renderEventManager);
document.querySelector("#manageEventEntry").addEventListener("change",renderEventManager);
document.querySelector("#saveEventChangesBtn").addEventListener("click",saveEventChanges);
document.querySelector("#removeSelectedEventBtn").addEventListener("click",()=>{
  const event=selectedManagedEvent();
  if(event)removeEvent(event.id);
});
document.querySelector("#manageEventList").addEventListener("click",e=>{
  const btn=e.target.closest("[data-event-id]");
  if(btn)removeEvent(btn.dataset.eventId);
});

document.querySelector("#potmRecommendationList")?.addEventListener("click",e=>{
  const btn=e.target.closest("[data-select-potm]");
  if(btn)selectRecommendedPotm(btn.dataset.selectPotm);
});


document.querySelector("#managePlayerTeam").addEventListener("change",renderTeamManager);
document.querySelector("#managePlayerSelect").addEventListener("change",renderTeamManager);
document.querySelector("#managePlayerAction").addEventListener("change",renderTeamManager);
document.querySelector("#transferPlayerTeam").addEventListener("change",renderTeamManager);
document.querySelector("#teamManagementForm").addEventListener("submit",async e=>{
  e.preventDefault();
  await applyPlayerManagement();
});


document.querySelector("#liveMatchPanel")?.addEventListener("click",e=>{
  const btn=e.target.closest("[data-live-match-tab]");
  if(!btn)return;
  const tab=btn.dataset.liveMatchTab;
  document.querySelectorAll(".live-match-tab").forEach(b=>b.classList.toggle("active",b===btn));
  document.querySelector("#liveMatchOverview")?.classList.toggle("active",tab==="overview");
  document.querySelector("#liveMatchLineups")?.classList.toggle("active",tab==="lineups");
  document.querySelector("#liveMatchStatistics")?.classList.toggle("active",tab==="statistics");
  document.querySelector("#liveMatchGallery")?.classList.toggle("active",tab==="gallery");
});

document.addEventListener("click",e=>{
 const team=e.target.closest("[data-open-team]");if(team){e.stopPropagation();activateTab("teams");const target=document.querySelector(`[data-team-card="${team.dataset.openTeam}"]`);target?.scrollIntoView({behavior:"smooth",block:"center"});}
});
document.querySelector("#fixtureList").addEventListener("click",e=>{
  if(e.target.closest("[data-player-profile],[data-watch-fixture],#fixtureList button,#fixtureList input,#fixtureList select,#fixtureList label,#fixtureList a"))return;
  const row=e.target.closest("[data-fixture-id]");
  if(!row)return;
  expandedFixtureId=expandedFixtureId===row.dataset.fixtureId?"":row.dataset.fixtureId;
  render();
});
document.querySelector("#selectAllHomeLineup").addEventListener("click",()=>{
  document.querySelectorAll('#homeLineupChoices input[type="checkbox"]').forEach(x=>x.checked=true);
});
document.querySelector("#selectAllAwayLineup").addEventListener("click",()=>{
  document.querySelectorAll('#awayLineupChoices input[type="checkbox"]').forEach(x=>x.checked=true);
});
document.querySelector("#saveLineupsBtn").addEventListener("click",async ()=>{
  if(!superFinalReady(selectedControlMatch(),data))return alert("Wait for the confirmed playoff winner.");
  if(!isAdmin)return openLogin();
  const f=selectedControlMatch(); if(!f)return;
  const home=[...document.querySelectorAll(`#homeLineupChoices input:checked`)].map(x=>x.dataset.lineupPlayer);
  const away=[...document.querySelectorAll(`#awayLineupChoices input:checked`)].map(x=>x.dataset.lineupPlayer);
  if(!home.length||!away.length)return alert("Select at least one player for each team.");
  f.lineups={home,away};
  try{await save();flash();render();}catch(err){alert(err.message);}
});
document.querySelector("#subTeam").addEventListener("change",renderSubstitutionOptions);
document.querySelector("#recordSubBtn").addEventListener("click",async ()=>{
  if(!isAdmin)return openLogin();
  const f=selectedControlMatch(); if(!f)return;
  const status=normalizedStatus(f);
  if(!["live","paused","halftime"].includes(status))return alert("Substitutions can only be recorded for an active match.");
  const teamId=document.querySelector("#subTeam").value;
  const playerOutId=document.querySelector("#subPlayerOut").value;
  const playerInId=document.querySelector("#subPlayerIn").value;
  if(!playerOutId||!playerInId)return alert("Select both the player going off and the player coming on.");
  if(playerOutId===playerInId)return alert("Player In and Player Out must be different.");
  const minuteValue=document.querySelector("#subMinute").value;
  const minute=minuteValue===""?Math.floor(elapsedSeconds(f)/60):Number(minuteValue);
  data.events.push({id:"E"+Date.now(),matchId:f.id,teamId,type:"Substitution",playerId:playerInId,playerOutId,playerInId,minute,createdAtMs:Date.now()});
  try{await save();flash();document.querySelector("#subMinute").value="";render();}catch(err){alert(err.message);}
});


document.querySelector("#downloadLeagueBackupBtn")?.addEventListener("click",downloadFullBackupV16);
document.querySelector("#restoreLeagueBackupBtn")?.addEventListener("click",restoreBackupV16);
document.querySelector("#restoreLeagueBackupFile")?.addEventListener("change",e=>{
  const file=e.target.files?.[0];
  setBackupStatus(file?`Selected backup: ${file.name}`:"No backup selected.");
});

document.addEventListener("click",e=>{
  if(e.target.closest("[data-upcoming-prev]"))moveUpcomingFixture(-1);
  if(e.target.closest("[data-upcoming-next]"))moveUpcomingFixture(1);
});
document.querySelector("#registeredPlayerSelect")?.addEventListener("change",selectRegisteredPlayer);
document.querySelector("#refreshRegisteredPlayers")?.addEventListener("click",()=>loadRegisteredPlayers().catch(err=>alert(err.message)));
let upcomingTouchX=null;
document.querySelector("#nextFixture")?.addEventListener("touchstart",e=>{upcomingTouchX=e.changedTouches[0]?.screenX??null;},{passive:true});
document.querySelector("#nextFixture")?.addEventListener("touchend",e=>{if(upcomingTouchX===null)return;const dx=(e.changedTouches[0]?.screenX??upcomingTouchX)-upcomingTouchX;upcomingTouchX=null;if(Math.abs(dx)>45)moveUpcomingFixture(dx<0?1:-1);},{passive:true});
document.querySelector("#galleryMatchFilter")?.addEventListener("change",renderGallery);
document.querySelector("#galleryUploadMatch")?.addEventListener("change",renderAdminGallery);
document.querySelector("#galleryPhotoUploadBtn")?.addEventListener("click",uploadGalleryPhotos);
document.querySelector("#galleryAddLinkBtn")?.addEventListener("click",addGalleryLink);
// Gallery media cards are rendered dynamically in several places.
// Use one delegated listener so Remove Photo/Video works from the main Gallery,
// the Admin gallery manager, match details, and any future gallery view.
document.addEventListener("click",e=>{
  const btn=e.target.closest("[data-delete-media]");
  if(!btn)return;
  e.preventDefault();
  e.stopPropagation();
  deleteGalleryMedia(btn.dataset.deleteMedia);
});

document.querySelector("#liveStandingsToggle").addEventListener("change",async e=>{
  if(!isAdmin){e.target.checked=data.settings?.liveStandings!==false;return openLogin();}
  data.settings={...(data.settings||{}),liveStandings:e.target.checked};
  try{await save();flash();}catch(err){e.target.checked=!e.target.checked;alert(err.message);}
});

document.querySelector("#controlMatch").addEventListener("change",()=>{clearAdminQuickGoal();if(adminMatchPane==="events")syncAdminEventMatch();renderControlCenter();});
document.querySelector("#startMatchBtn").addEventListener("click",()=>{
  const f=selectedControlMatch();
  if(!f || normalizedStatus(f)!=="scheduled" || activeMatch())return alert("Another match is active or this fixture is not scheduled.");
  if(!superFinalReady(f,data))return alert("The playoff needs a confirmed winner before the final can start.");
  if(fixtureLineups(f).home.concat(fixtureLineups(f).away).some(id=>suspensionsV16().get(id)>0))return alert("A suspended player is on the team sheet.");
  const ls=fixtureLineups(f);
  if(!ls.home.length || !ls.away.length)return alert("Save a lineup for both teams before starting the match.");
  updateControlledMatch(f=>{
  f.status="live";
  f.phase="firstHalf";
  f.homeScore=hasScore(f)?Number(f.homeScore):0;
  f.awayScore=hasScore(f)?Number(f.awayScore):0;
  f.elapsedSeconds=0;
  f.startedAtMs=Date.now();
  f.finishedAtMs=null;
  f.halfTimeAtMs=null;
  f.secondHalfStartedAtMs=null;
  });
});
document.querySelector("#halfTimeBtn").addEventListener("click",()=>updateControlledMatch(f=>{
  if(normalizedStatus(f)!=="live")return;
  if(f.status==="extra_time"){endExtraHalfV16(f);return;}
  f.elapsedSeconds=elapsedSeconds(f);
  f.startedAtMs=null;
  f.status="halftime";
  f.phase="halfTime";
  f.halfTimeAtMs=Date.now();
}));
document.querySelector("#pauseMatchBtn").addEventListener("click",()=>updateControlledMatch(f=>{
  f.elapsedSeconds=elapsedSeconds(f); f.startedAtMs=null; f.status=f.status==="extra_time"?"extra_paused":"paused";
}));
document.querySelector("#resumeMatchBtn").addEventListener("click",()=>updateControlledMatch(f=>{
  if(f.status==="extra_paused"||f.status==="extra_break"){f.status="extra_time";f.startedAtMs=Date.now();if(f.phase==="extraBreak"){f.phase="extraSecond";f.extraHalfStart=f.elapsedSeconds;}return;}
  const wasHalfTime=normalizedStatus(f)==="halftime";
  f.startedAtMs=Date.now();
  f.status="live";
  if(wasHalfTime){
    f.phase="secondHalf";
    f.secondHalfStartedAtMs=Date.now();
    f.halfTimeAtMs=f.halfTimeAtMs||Date.now();
  }
}));
document.querySelector("#endMatchBtn").addEventListener("click",()=>{
  return fullTimeV16();
});
document.querySelector("#resetCompletedMatchBtn").addEventListener("click",async ()=>{
  if(!isAdmin)return openLogin();
  const f=selectedControlMatch();
  if(!f || normalizedStatus(f)!=="finished")return alert("Select a completed match first.");
  const relatedEvents=data.events.filter(e=>e.matchId===f.id);
  const warning=relatedEvents.length
    ? `Reset ${teamName(f.home)} vs ${teamName(f.away)}? This will clear this match's score, timer, and ${relatedEvents.length} recorded event(s), but it will not affect other matches.`
    : `Reset ${teamName(f.home)} vs ${teamName(f.away)}? This will clear this match's score and timer, but it will not affect other matches.`;
  if(!confirm(warning))return;
  data.events=data.events.filter(e=>e.matchId!==f.id);
  Object.assign(f,{
    homeScore:null,awayScore:null,status:"scheduled",phase:"scheduled",
    startedAtMs:null,finishedAtMs:null,halfTimeAtMs:null,secondHalfStartedAtMs:null,elapsedSeconds:0,shootout:null,forfeit:null,extraHalfStart:null,decidedAt:null
  });
  try{await save();flash();render();}catch(err){alert(err.message);}
});
document.querySelector("main")?.addEventListener("click",e=>{
  const row=e.target.closest("[data-player-profile]");
  if(row)openPlayerProfile(row.dataset.playerProfile);
});
document.querySelector("#closePlayerProfile")?.addEventListener("click",closePlayerProfile);
document.querySelector("#playerProfileModal")?.addEventListener("click",e=>{if(e.target.id==="playerProfileModal")closePlayerProfile();});

document.querySelector("#homeGoalBtn").addEventListener("click",()=>{const f=selectedControlMatch();if(f)prepareGoalEvent(actualFixtureTeamId(f,"home"));});
document.querySelector("#awayGoalBtn").addEventListener("click",()=>{const f=selectedControlMatch();if(f)prepareGoalEvent(actualFixtureTeamId(f,"away"));});
setInterval(()=>{
  const f=activeMatch();
  if(f){
    const lc=document.querySelector("#liveClock"); if(lc)lc.textContent=displayClockV16(f);
  }
  const cf=selectedControlMatch(); const cc=document.querySelector("#controlClock"); if(cf&&cc)cc.textContent=displayClockV16(cf);
  renderLiveTableNotice();
},1000);

function flash(){const n=document.querySelector("#notice");n.style.display="block";setTimeout(()=>n.style.display="none",1800)}
function openLogin(){if(window.ISSL_READ_ONLY)return alert("This test deployment is read-only until configured with a separate Firebase project.");document.querySelector("#loginError").style.display="none";document.querySelector("#loginModal").classList.add("open");setTimeout(()=>document.querySelector("#adminUsername").focus(),50)}
function closeLogin(){document.querySelector("#loginModal").classList.remove("open");document.querySelector("#loginForm").reset()}
document.querySelector("#authBtn").addEventListener("click",async ()=>{
  if(isAdmin){
    try{await auth.signOut();activateTab("home");}catch(err){alert(err.message);}
  } else openLogin();
});
document.querySelector("#closeLogin").addEventListener("click",closeLogin);
document.querySelector("#loginModal").addEventListener("click",e=>{if(e.target.id==="loginModal")closeLogin()});
document.querySelector("#loginForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(window.ISSL_READ_ONLY)return;
  const email=document.querySelector("#adminUsername").value.trim().toLowerCase();
  const password=document.querySelector("#adminPassword").value;
  const errorBox=document.querySelector("#loginError");
  errorBox.style.display="none";
  try{
    const credential=await auth.signInWithEmailAndPassword(email,password);
    if(credential.user.email?.toLowerCase()!==ADMIN_EMAIL){
      await auth.signOut();
      throw new Error("This account is not authorized as league admin.");
    }
    isAdmin=true;updateAuthUI();
    closeLogin();
    activateTab("admin");
  }catch(err){
    console.error("Login error",err);
    const messages={
      "auth/invalid-credential":"Incorrect email or password.",
      "auth/user-not-found":"Admin account not found.",
      "auth/wrong-password":"Incorrect email or password.",
      "auth/too-many-requests":"Too many attempts. Please wait and try again.",
      "auth/network-request-failed":"Network error. Check your internet connection."
    };
    errorBox.textContent=messages[err.code]||err.message||"Unable to sign in.";
    errorBox.style.display="block";
  }
});

let deferredInstallPrompt=null;
window.addEventListener("beforeinstallprompt",e=>{
  e.preventDefault();
  deferredInstallPrompt=e;
});
document.querySelector("#installAppBtn")?.addEventListener("click",async()=>{
  const isStandalone=window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone===true;
  if(isStandalone){
    alert("Intra Squad Sunday League is already installed on this device.");
    return;
  }
  if(deferredInstallPrompt){
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt=null;
    return;
  }
  const ua=navigator.userAgent||"";
  const isiOS=/iPad|iPhone|iPod/.test(ua) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
  if(isiOS){
    alert("To install on iPhone/iPad:\n\n1. Tap the Share button in Safari.\n2. Choose Add to Home Screen.\n3. Tap Add.");
  }else{
    alert("To install the app, open this site in Chrome or Edge and use the browser's Install app / Add to Home screen option.");
  }
});
window.addEventListener("appinstalled",()=>{ deferredInstallPrompt=null; });

auth.onAuthStateChanged(user=>{
  isAdmin=Boolean(!window.ISSL_READ_ONLY && user && user.email?.toLowerCase()===ADMIN_EMAIL);
  updateAuthUI();
  renderBroadcastAdmin();
  render();
  if(isAdmin && !cloudReady) setStatus("Admin connected • Connecting to live data…");
  if(isAdmin){
    leagueConfigRef.get().then(snap=>{if(!snap.exists)return leagueConfigRef.set({competitions:structuredClone(DEFAULT_COMPETITIONS),currentCompetitionId,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});}).catch(()=>{});
  }
});
document.querySelector("#playerProfileModal")?.addEventListener("click",e=>{
  const btn=e.target.closest("[data-profile-scope]");if(!btn)return;
  document.querySelectorAll("#playerProfileModal [data-profile-scope]").forEach(b=>b.classList.toggle("active",b===btn));
  const scope=btn.dataset.profileScope,name=document.querySelector("#playerProfileModal")?.dataset.playerName||"";
  if(scope==="competition"){
    const p=data.players.find(x=>String(x.name||"").trim().toLowerCase()===name.trim().toLowerCase());
    const target=document.querySelector("#playerProfileScopeContent");if(target&&p)target.innerHTML=`${profileStatsCards(statsFor(p.id))}<div class="muted" style="margin-top:10px">${competitionShortLabel()}${p.position?` • ${p.position}`:""}</div>`;
  }else loadPlayerProfileScope(name,scope).catch(()=>{const t=document.querySelector("#playerProfileScopeContent");if(t)t.innerHTML='<div class="muted">Unable to load aggregate statistics.</div>';});
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeLogin();closePlayerProfile();}});
if("serviceWorker" in navigator){
  navigator.serviceWorker.register("sw.js?v=1.6-admin-dashboard").then(reg=>{
    reg.update().catch(()=>{});
    reg.addEventListener("updatefound",()=>{
      const worker=reg.installing;
      if(!worker)return;
      worker.addEventListener("statechange",()=>{
        if(worker.state==="installed" && navigator.serviceWorker.controller){
          // A newer release is ready. Reload once it takes control.
          worker.postMessage?.({type:"SKIP_WAITING"});
        }
      });
    });
  }).catch(err=>console.warn("Service worker registration failed",err));
  let reloading=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    if(reloading)return; reloading=true; location.reload();
  });
}
/* v1.6 extension */
// v1.6: website-only extensions. Existing fixture IDs and event schema remain intact.
const V=id=>document.getElementById(id);
const esc=escapeHtml;
const activeV16=f=>["live","paused","halftime","extra_time","extra_paused","extra_break","penalties","decision_pending"].includes(f?.status);
const usesStandings=()=>!["single","knockout","super_cup","super_cup_playoff"].includes(competitionById(selectedCompetitionId)?.type);
const rawSnapshots=new Map();
let savingV16=false;
function rememberServerSnapshot(cid,snap){if(!snap.metadata?.fromCache&&!snap.metadata?.hasPendingWrites)rawSnapshots.set(cid,{exists:snap.exists,raw:snap.exists?snap.data():null});}
const coreKeys=["teams","players","fixtures","events","settings"];
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function fingerprint(raw){return JSON.stringify(canonical(coreKeys.map(k=>raw?.[k]??null)));}
async function saveV16(){
 if(!isAdmin||window.ISSL_READ_ONLY||!cloudReady||savingV16)throw Error("Wait for an online admin connection and any pending save.");
 const cid=selectedCompetitionId,ref=competitionDocRef(cid),base=rawSnapshots.get(cid),next=structuredClone(data);
 if(!base)throw Error("Wait for the current server data.");
 savingV16=true;
 try{
  await db.runTransaction(async tx=>{
   const snap=await tx.get(ref),old=snap.exists?snap.data():null;
   if(snap.exists!==base.exists||fingerprint(old)!==fingerprint(base.raw))throw Error("Match data changed on another device. Recheck the current score and try again.");
   if(next.settings?.superQualification)advanceSuperCup(next,old);
   const history=[...(old?.settings?.adminHistory||[])];
   for(const k of ["fixtures","events","teams","players"]){
    const before=new Map((old?.[k]||[]).map(x=>[x.id,x])),after=new Map((next[k]||[]).map(x=>[x.id,x]));
    for(const id of new Set([...before.keys(),...after.keys()])){
     if(JSON.stringify(canonical(before.get(id)))!==JSON.stringify(canonical(after.get(id))))history.push({at:Date.now(),collection:k,id,action:!before.has(id)?"Added":!after.has(id)?"Removed":"Edited",actor:auth.currentUser?.email||"Admin"});
    }
   }
   const oldSettings={...(old?.settings||{})},newSettings={...(next.settings||{})};delete oldSettings.adminHistory;delete newSettings.adminHistory;if(JSON.stringify(canonical(oldSettings))!==JSON.stringify(canonical(newSettings)))history.push({at:Date.now(),collection:"settings",id:"competition",action:"Edited",actor:auth.currentUser?.email||"Admin"});next.settings={...next.settings,adminHistory:history.slice(-150)};
   const payload={...next,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
   tx.set(ref,payload,{merge:true});
  });
  rawSnapshots.set(cid,{exists:true,raw:next});
  if(cid===selectedCompetitionId&&next.settings?.superQualification){const final=next.fixtures.find(f=>f.superRound==="final");const local=data.fixtures.find(f=>f.id===final?.id);if(local&&final)local.away=final.away;}
 }catch(e){
  if(cid===selectedCompetitionId){try{const snap=await ref.get({source:"server"});rememberServerSnapshot(cid,snap);if(snap.exists)data=normalizeCompetitionData(snap.data());render();}catch{}}
  throw e;
 }finally{savingV16=false;}
}
function displayClockV16(f){const et=["extra_time","extra_break","extra_paused"].includes(f?.status);return et?"ET "+formatClock(Math.max(0,elapsedSeconds(f)-Number(f.extraHalfStart||0))):formatClock(elapsedSeconds(f));}
function matchStatusV16(f){
 return ({extra_time:"Extra Time",extra_paused:"Extra Time · Paused",extra_break:"Extra Time · Half Time",penalties:"Penalty Shootout",decision_pending:"Awaiting Decision",postponed:"Postponed",cancelled:"Cancelled",abandoned:"Abandoned",live:"LIVE",paused:"Paused",halftime:"Half Time",scheduled:"Scheduled",finished:f?.forfeit?"Forfeit":f?.shootout?.winner?"FT · Penalties":f?.extraPlayed?"FT · AET":"Full Time"})[f?.status]|| (normalizedStatus(f)==="finished"?"Full Time":"Scheduled");
}
function shootoutSummary(kicks,n=5){
 const h=kicks.filter(k=>k.side==="home"),a=kicks.filter(k=>k.side==="away");
 const hg=h.filter(k=>k.scored).length,ag=a.filter(k=>k.scored).length;
 let winner=null;
 if(h.length<=n&&a.length<=n){
  if(hg>ag+Math.max(0,n-a.length))winner="home";
  if(ag>hg+Math.max(0,n-h.length))winner="away";
 }
 if(h.length===a.length&&h.length>=n&&hg!==ag)winner=hg>ag?"home":"away";
 return {home:hg,away:ag,winner,next:h.length===a.length?"home":"away",round:Math.min(h.length,a.length)+1};
}
function resultTextV16(f){const base=hasScore(f)?f.homeScore+"–"+f.awayScore:"—";const p=f?.shootout;if(p){const r=shootoutSummary(p.kicks||[],p.initial);return base+" ("+r.home+"–"+r.away+" pens)";}return base;}
function winningSideV16(f){if(normalizedStatus(f)!=="finished"||!hasScore(f))return "";return f.shootout?.winner||(f.homeScore>f.awayScore?"home":f.awayScore>f.homeScore?"away":"");}
function championshipV16(){const c=competitionById(selectedCompetitionId);const fixtures=sortedFixtures().filter(f=>f.status!=="cancelled");if(c?.type==="super_cup_playoff"){const f=fixtures.find(f=>f.superRound==="final");return f&&winningSideV16(f)?teamName(f[winningSideV16(f)]):"Pending";}if(c?.type==="single"||c?.type==="super_cup"||c?.type==="knockout"){const f=c.type==="knockout"?fixtures.find(f=>f.isDecider):fixtures.length===1?fixtures[0]:null;return f&&winningSideV16(f)?teamName(f[winningSideV16(f)]):"Pending";}if(c?.type==="league_final"||c?.type==="group_knockout"){const f=fixtures.find(f=>isFinalFixture(f)||f.isDecider);return f&&winningSideV16(f)?teamName(f[winningSideV16(f)]):"Pending";}return fixtures.length&&fixtures.every(f=>normalizedStatus(f)==="finished")?standings()[0]?.team.name||"Pending":"Pending";}
function matchRules(f){return {tieBreak:f?.tieBreak||competitionById(selectedCompetitionId)?.tieBreak||(isFinalFixture(f)||!usesStandings()||f?.isDecider?"extra_penalties":"draw"),extraMinutes:f?.extraMinutes||5,initialPenalties:f?.initialPenalties||5};}
function finishV16(f){f.elapsedSeconds=elapsedSeconds(f);f.startedAtMs=null;f.status="finished";f.phase="fullTime";f.finishedAtMs=Date.now();}
function endExtraHalfV16(f){if(f.phase!=="extraFirst")throw Error("Use End Match to finish the second extra-time half.");f.elapsedSeconds=elapsedSeconds(f);f.startedAtMs=null;f.status="extra_break";f.phase="extraBreak";}
async function changeMatchV16(fn){if(!isAdmin||!cloudReady||savingV16)return;const f=selectedControlMatch();if(!f)return;try{fn(f);await save();render();flash();}catch(e){alert(e.message);}}
function startExtraV16(f){if(!hasScore(f)||Number(f.homeScore)!==Number(f.awayScore)||!activeV16(f)||f.extraPlayed||f.shootout)throw Error("Extra time requires an active tied match.");f.elapsedSeconds=elapsedSeconds(f);f.extraHalfStart=f.elapsedSeconds;f.startedAtMs=Date.now();f.status="extra_time";f.phase="extraFirst";f.extraPlayed=true;}
function startShootoutV16(f){if(!hasScore(f)||Number(f.homeScore)!==Number(f.awayScore)||!activeV16(f)||f.shootout)throw Error("Shootout requires a tied active match.");f.elapsedSeconds=elapsedSeconds(f);f.startedAtMs=null;f.status="penalties";f.phase="penalties";f.shootout={initial:matchRules(f).initialPenalties,kicks:[],winner:null};}
function fullTimeV16(){return changeMatchV16(f=>{
 if(!activeV16(f)||f.status==="penalties")throw Error("Finish the shootout using its own controls.");
 if(f.extraPlayed&&f.phase!=="extraSecond"&&f.status!=="decision_pending")throw Error("Finish both extra-time halves.");
 if(!confirm("End this period and confirm the next match phase?"))return;
 if(f.homeScore===f.awayScore){const rule=matchRules(f).tieBreak;
  if(!f.extraPlayed&&["extra","extra_penalties"].includes(rule)){startExtraV16(f);return;}
  if(rule==="penalties"||rule==="extra_penalties"){startShootoutV16(f);return;}
  if(!usesStandings()||isFinalFixture(f)||f.isDecider){f.elapsedSeconds=elapsedSeconds(f);f.startedAtMs=null;f.status="decision_pending";return;}
 }
 finishV16(f);
 });}
const opts=(arr,val)=>arr.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===val?'selected':'')+'>'+esc(l)+'</option>').join("");
const rulesOptions=[["draw","Allow draw"],["extra","Extra time"],["penalties","Direct penalties"],["extra_penalties","Extra time + penalties"]];
const formatOptions=[["league","League"],["league_final","League + Final"],["single","Single match"],["knockout","Knockout"],["group_knockout","Group + Knockout"],["super_cup_playoff","Super Cup – 3-Team Playoff"],["super_cup","Super Cup (legacy single match)"],["special","Special / Custom"]];
const $btn=(id,label,cls="secondary")=>'<button type="button" id="'+id+'" class="btn '+cls+'">'+label+'</button>';
function wire(id,fn){const e=V(id);if(e)e.onclick=()=>Promise.resolve().then(fn).catch(x=>alert(x.message));}
let controlRenderKey="";
function renderV16Control(f){
 const el=V("v16MatchTools");if(!el)return;
 if(!f||!isAdmin){el.innerHTML="";controlRenderKey="";return;}
 const key=JSON.stringify([selectedCompetitionId,f,cloudReady,data.events.length]);if(key!==controlRenderKey){
 controlRenderKey=key;
 const r=matchRules(f),active=activeV16(f),tied=hasScore(f)&&Number(f.homeScore)===Number(f.awayScore);
 const p=f.shootout,summary=p&&shootoutSummary(p.kicks,p.initial);
 const opened=new Set([...el.querySelectorAll("details[open]")].map(x=>x.dataset.matchFold));
 const fold=(id,label,open=false)=>'<details class="admin-fold" data-match-fold="'+id+'" '+(opened.has(id)||open?"open":"")+'><summary>'+label+'</summary>';
 el.innerHTML='<div class="v16-tools"><div class="v16-info">'+(cloudReady?"Server connected · close the watch match control before editing here.":"No verified server connection · do not edit.")+'</div>'+
 fold("rules","Match rules & extra time",f.status==="decision_pending"||f.status==="extra_time")+'<label>If tied<select id="v16Tie">'+opts(rulesOptions,r.tieBreak)+'</select></label><div class="row"><label>Extra-time minutes per half<input type="number" id="v16ET" min="1" max="30" value="'+r.extraMinutes+'"></label><label>Initial kicks per team<input type="number" id="v16Initial" min="1" max="20" value="'+r.initialPenalties+'"></label></div>'+$btn("v16SaveRules","Save match rules")+
 (active&&tied&&!p?'<div class="v16-inline">'+(!f.extraPlayed?$btn("v16StartET","Start extra time"):"")+$btn("v16StartPens","Start penalties")+'</div>':"")+
 (f.extraPlayed&&active?'<div class="v16-info">Extra-time phase: '+esc(f.phase)+' · planned '+r.extraMinutes+' min per half. End each half manually.</div>':"")+
 '</details>'+(p?fold("penalties","Penalty shootout",f.status==="penalties")+'<div class="v16-info">'+esc(teamName(f.home))+' '+summary.home+'–'+summary.away+' '+esc(teamName(f.away))+' · '+(summary.winner?'Winner: '+esc(teamName(f[summary.winner])):'Round '+summary.round+' · '+esc(teamName(f[summary.next]))+' to kick')+'</div>'+
 (f.status==="penalties"&&!summary.winner?'<label>Kicker (optional)<select id="v16Kicker"><option value="">Not recorded</option>'+opts(data.players.filter(x=>currentPlayersOnField(f,actualFixtureTeamId(f,summary.next)).includes(x.id)).map(x=>[x.id,x.name]),"")+'</select></label><div class="v16-inline">'+$btn("v16Scored","Scored","success")+$btn("v16Missed","Missed")+$btn("v16Saved","Saved")+'</div>':"")+
 (f.status==="penalties"?$btn("v16UndoKick","Undo last kick")+(summary.winner?$btn("v16ConfirmPens","Confirm shootout winner","success"):""):"")+'</details>':"")+
 fold("status","Fixture status & forfeit")+'<label>Official<input id="v16Official" maxlength="80" value="'+esc(f.referee||"")+'"></label>'+$btn("v16SaveOfficial","Save official")+
 '<label>Reason / note<input id="v16Reason" maxlength="240" value="'+esc(f.statusReason||"")+'"></label><div class="v16-inline">'+$btn("v16Postpone","Postpone")+$btn("v16Cancel","Cancel")+$btn("v16Abandon","Abandon")+$btn("v16Reschedule","Return to scheduled")+'</div>'+
 '<label>Forfeiting team<select id="v16Forfeit">'+opts([["home",teamName(f.home)],["away",teamName(f.away)]],"home")+'</select></label>'+$btn("v16ForfeitBtn","Award 3–0 forfeit","danger")+
 (f.status==="finished"&&tied&&!f.shootout&&!f.forfeit?$btn("v16Reopen","Reopen tied result for tie-break"):"")+'</details>'+fold("recovery","Reports & recovery")+$btn("v16UndoEvent","Undo last match event")+$btn("v16Report","Print / save PDF report")+
 $btn("v16Recover","Reload verified server state")+'</details></div>';
 wire("v16SaveRules",()=>changeMatchV16(f=>{if(f.shootout||f.extraPlayed||normalizedStatus(f)==="finished")throw Error("Rules locked after tie-break starts or match finishes.");const a=Number(V("v16ET").value),b=Number(V("v16Initial").value);if(!Number.isInteger(a)||a<1||a>30||!Number.isInteger(b)||b<1||b>20)throw Error("Enter valid durations and kick count.");f.tieBreak=V("v16Tie").value;f.extraMinutes=a;f.initialPenalties=b;}));
 wire("v16StartET",()=>changeMatchV16(startExtraV16));wire("v16StartPens",()=>changeMatchV16(startShootoutV16));
 for(const [id,scored,outcome] of [["v16Scored",true,"scored"],["v16Missed",false,"missed"],["v16Saved",false,"saved"]])wire(id,()=>changeMatchV16(f=>{const p=f.shootout,r=shootoutSummary(p.kicks,p.initial);if(f.status!=="penalties"||r.winner)throw Error("Shootout already decided.");p.kicks.push({side:r.next,scored,outcome,playerId:V("v16Kicker")?.value||"",at:Date.now()});}));
 wire("v16UndoKick",()=>changeMatchV16(f=>{if(f.status==="penalties")f.shootout.kicks.pop();}));
 wire("v16ConfirmPens",()=>changeMatchV16(f=>{const r=shootoutSummary(f.shootout.kicks,f.shootout.initial);if(!r.winner)throw Error("Shootout not decided.");f.shootout.winner=r.winner;finishV16(f);}));
 wire("v16SaveOfficial",()=>changeMatchV16(f=>{f.referee=V("v16Official").value.trim();}));
 for(const [id,status] of [["v16Postpone","postponed"],["v16Cancel","cancelled"],["v16Abandon","abandoned"],["v16Reschedule","scheduled"]])wire(id,()=>changeMatchV16(f=>{
  if(normalizedStatus(f)==="finished")throw Error("Completed match history is protected.");
  if(status==="abandoned"&&!activeV16(f))throw Error("Only active matches may be abandoned.");
  if(status!=="abandoned"&&(activeV16(f)||hasScore(f)||data.events.some(e=>e.matchId===f.id)))throw Error("Match has activity; use Abandon to preserve history.");
  if(!confirm("Set status to "+status+"?"))return;f.elapsedSeconds=elapsedSeconds(f);f.startedAtMs=null;f.status=status;f.statusReason=V("v16Reason").value;
 }));
 wire("v16ForfeitBtn",()=>changeMatchV16(f=>{if(!superFinalReady(f,data))throw Error("The playoff needs a confirmed winner first.");if(normalizedStatus(f)==="finished"||data.events.some(e=>e.matchId===f.id)||activeV16(f))throw Error("Forfeit must be recorded before match activity to preserve match history.");if(!confirm("Award a 3–0 forfeit? No individual goals will be added."))return;const side=V("v16Forfeit").value;f.forfeit={side,reason:V("v16Reason").value,at:Date.now()};f.homeScore=side==="home"?0:3;f.awayScore=side==="away"?0:3;finishV16(f);}));
 wire("v16Reopen",()=>changeMatchV16(f=>{if(activeMatch()||f.status!=="finished"||f.homeScore!==f.awayScore||f.shootout||f.forfeit)throw Error("Cannot reopen this fixture.");if(!confirm("Reopen the tied result for extra time or penalties? Close watch control first."))return;f.status="decision_pending";f.finishedAtMs=null;}));
 wire("v16UndoEvent",()=>undoEventV16(f.id));
 wire("v16Report",()=>matchReportV16(f));
 wire("v16Recover",async()=>{if(!confirm("Reload current server data? Unsaved local form edits will be discarded."))return;const snap=await leagueRef.get({source:"server"});rememberServerSnapshot(selectedCompetitionId,snap);if(snap.exists){data=normalizeCompetitionData(snap.data());cloudReady=true;render();}});
 }
 if(!superFinalReady(f,data)){V("startMatchBtn").disabled=true;V("saveLineupsBtn").disabled=true;V("v16ForfeitBtn").disabled=true;}
 if(!cloudReady||savingV16)el.querySelectorAll("button").forEach(b=>{if(b.id!=="v16Recover"&&b.id!=="v16Report")b.disabled=true;});
 if(!cloudReady){["startMatchBtn","halfTimeBtn","pauseMatchBtn","resumeMatchBtn","endMatchBtn","resetCompletedMatchBtn","homeGoalBtn","awayGoalBtn","recordSubBtn","saveLineupsBtn"].forEach(id=>V(id).disabled=true);}
 if(f.status==="extra_time"){V("halfTimeBtn").disabled=f.phase!=="extraFirst";V("endMatchBtn").disabled=f.phase!=="extraSecond";}
 if(["extra_break","extra_paused"].includes(f.status)){V("resumeMatchBtn").textContent=f.status==="extra_break"?"Start second extra-time half":"Resume extra time";V("endMatchBtn").disabled=true;}
 if(["penalties","decision_pending"].includes(f.status)){["resumeMatchBtn","pauseMatchBtn","halfTimeBtn","endMatchBtn","homeGoalBtn","awayGoalBtn","recordSubBtn"].forEach(id=>V(id).disabled=true);}
 if(f.status==="finished")V("controlStatusText").textContent=matchStatusV16(f);
 if(f.status!=="scheduled")V("controlStatusText").textContent=matchStatusV16(f);
}
async function undoEventV16(id){const f=data.fixtures.find(x=>x.id===id);if(!f||f.forfeit||f.shootout)return alert("Result locked.");const ev=data.events.filter(e=>e.matchId===id&&!(e.goalEventId)).sort((a,b)=>(b.createdAtMs||0)-(a.createdAtMs||0))[0];if(!ev)return alert("No event to undo.");if(!confirm("Undo "+ev.type+"?"))return;adjustScoreForEvent(ev,-1);data.events=data.events.filter(e=>e.id!==ev.id&&e.goalEventId!==ev.id&&e.id!==ev.id+"-A");await save();render();}
function fixtureExtrasV16(f){return '<div class="v16-info">'+esc(matchStatusV16(f))+(f.referee?' · Official: '+esc(f.referee):"")+(f.statusReason?' · '+esc(f.statusReason):"")+(f.shootout?.winner?' · '+esc(teamName(f[f.shootout.winner]))+' wins on penalties':"")+'</div><button type="button" class="btn secondary" data-v16-report="'+esc(f.id)+'">Match report</button><div id="fan-'+esc(f.id)+'"></div>';}
function matchReportV16(f){const w=window.open("","_blank");if(!w)return alert("Allow pop-ups to print the report.");const line=side=>fixtureLineups(f)[side].map(playerName).map(esc).join(", ")||"Not recorded";w.document.write('<!doctype html><html><head><title>ISSL Match Report</title><style>body{font:16px Arial;padding:24px}li{margin:8px 0}</style></head><body><h1>Intra Squad Sunday League</h1><h2>'+esc(teamName(f.home))+' '+esc(resultTextV16(f))+' '+esc(teamName(f.away))+'</h2><p>'+esc(competitionShortLabel())+' · '+esc(f.id)+' · '+esc(f.date||"")+' · '+esc(f.venue||"")+'</p><p>'+esc(matchStatusV16(f))+' · Official: '+esc(f.referee||"Not assigned")+'</p><h3>Lineups</h3><p>'+esc(teamName(f.home))+': '+line("home")+'</p><p>'+esc(teamName(f.away))+': '+line("away")+'</p><h3>Match events</h3><ul>'+matchEvents(f.id).map(e=>'<li>'+esc(e.minute||0)+'′ '+esc(e.type)+' — '+esc(playerName(e.playerId))+(e.type==="Substitution"?' (out: '+esc(playerName(e.playerOutId))+')':"")+'</li>').join("")+'</ul>'+(f.shootout?'<h3>Shootout</h3><ol>'+f.shootout.kicks.map(k=>'<li>'+esc(teamName(f[k.side]))+' '+esc(k.outcome)+' '+(k.playerId?esc(playerName(k.playerId)):"")+'</li>').join("")+'</ol>':"")+'<button onclick="window.print()">Print / Save as PDF</button></body></html>');w.document.close();}
let editCompetitionKey="";
function renderCompetitionEditorV16(){
 const el=V("v16CompetitionEditor"),c=competitionById(selectedCompetitionId);if(!el||!c)return;
 if(!isAdmin){el.innerHTML="";editCompetitionKey="";return;}
 const key=JSON.stringify(c);if(key===editCompetitionKey)return;editCompetitionKey=key;
 el.innerHTML='<div class="v16-tools"><h3>Edit current competition</h3><p class="muted">Fixture dates and teams are edited below. IDs are preserved.</p><label>Name<input id="v16Name" maxlength="100" value="'+esc(c.name)+'"></label><label>Full title<input id="v16FullName" maxlength="150" value="'+esc(c.fullName||c.name)+'"></label><label>Group<input id="v16Group" maxlength="80" value="'+esc(c.group||"")+'"></label><label>Format<select id="v16Format">'+opts(formatOptions,c.type)+'</select></label><label>Description<input id="v16Desc" maxlength="300" value="'+esc(c.description||"")+'"></label><div class="row"><label>Match size<input id="v16Size" type="number" min="1" max="11" value="'+(Number(c.matchSize)||7)+'"></label><label>Default tie-break<select id="v16DefaultTie">'+opts(rulesOptions,c.tieBreak||"draw")+'</select></label></div><label>Start date<input id="v16StartDate" value="'+esc(c.startDate||"")+'"></label><label>End date<input id="v16EndDate" value="'+esc(c.endDate||"")+'"></label>'+$btn("v16SaveComp","Save competition details","success")+'</div>';
 wire("v16SaveComp",async()=>{
  if(!isAdmin||!cloudReady)throw Error("Wait for online admin connection.");
  const type=V("v16Format").value,name=V("v16Name").value.trim(),size=Number(V("v16Size").value);if(!name||!Number.isInteger(size)||size<1||size>11)throw Error("Enter a name and valid match size.");
  if(type!==c.type&&data.fixtures.some(f=>normalizedStatus(f)!=="scheduled"||data.events.some(e=>e.matchId===f.id)))throw Error("Cannot change format after matches have activity.");
  if(type!==c.type&&data.settings?.superQualification)throw Error("Generated Super Cup format is locked to protect its two fixtures.");
  if(type==="super_cup_playoff"&&type!==c.type&&data.fixtures.length)throw Error("Remove unused scheduled fixtures first, or create a separate Super Cup. Existing results will not be replaced.");
  if(type==="single"&&data.fixtures.length>1)throw Error("A single-match competition can have only one fixture.");
  const group=V("v16Group").value.trim()||"Other Tournaments",fullName=V("v16FullName").value.trim()||name;
  if(fullName===c.fullName&&name!==c.name){} // name may intentionally differ from full title
  const next={...c,name,fullName:fullName===c.fullName&&name!==c.name?name:fullName,group,parentSeason:group.toLowerCase().startsWith("season ")?group.replace(/\s*\(.*/,""):"",type,format:competitionFormatForType(type),description:V("v16Desc").value,matchSize:size,tieBreak:V("v16DefaultTie").value,startDate:V("v16StartDate").value,endDate:V("v16EndDate").value};
  const cid=c.id;await db.runTransaction(async tx=>{const sn=await tx.get(leagueConfigRef);if(!sn.exists)throw Error("Competition configuration not initialized.");const cfg=sn.data();const current=cfg.competitions.find(x=>x.id===cid);if(JSON.stringify(current)!==JSON.stringify(c))throw Error("Competition changed. Refresh and try again.");tx.update(leagueConfigRef,{competitions:cfg.competitions.map(x=>x.id===cid?next:x),updatedAt:firebase.firestore.FieldValue.serverTimestamp()});});flash();
 });
}
const awardKeys=["Golden Boot","Playmaker","MVP Leader","Fair Play","Champion"];
let awardKey="";
function renderAwardsEditorV16(){
 const el=V("v16Awards");if(!el)return;
 const overrides=data.settings?.awardOverrides||{};
 const cards=V("awardGrid")?.querySelectorAll(".award-card")||[];
 for(const card of cards){const t=card.querySelector(".award-title")?.textContent;const key=t==="Current Leader"?"Champion":t;
  if(key==="Champion"&&(!usesStandings()||competitionById(selectedCompetitionId)?.type==="league_final")){card.querySelector(".award-title").textContent="Champion";card.querySelector(".award-name").textContent=championshipV16();card.querySelector(".award-meta").textContent="Confirmed deciding result";}
  if(overrides[key]){card.querySelector(".award-name").textContent=overrides[key].name;card.querySelector(".award-meta").textContent=overrides[key].note||"Admin confirmed";}
 }
 if(!isAdmin){el.innerHTML="";awardKey="";return;}
 const key=JSON.stringify([selectedCompetitionId,overrides]);if(key===awardKey)return;awardKey=key;
 el.innerHTML='<div class="card v16-tools"><h3>Edit awards</h3><label>Award<select id="v16AwardType">'+opts(awardKeys.map(x=>[x,x]),awardKeys[0])+'</select></label><label>Winner<input id="v16Winner" maxlength="100" list="v16AwardCandidates"></label><datalist id="v16AwardCandidates">'+data.players.concat(data.teams).map(x=>'<option value="'+esc(x.name)+'">').join("")+'</datalist><label>Notes<input id="v16AwardNote" maxlength="150"></label><div class="v16-inline">'+$btn("v16AwardSave","Confirm award","success")+$btn("v16AwardAuto","Restore automatic")+'</div></div>';
 function load(){const a=overrides[V("v16AwardType").value];V("v16Winner").value=a?.name||"";V("v16AwardNote").value=a?.note||"";}
 V("v16AwardType").onchange=load;load();
 async function edit(clear){const type=V("v16AwardType").value,name=V("v16Winner").value.trim();if(!clear&&!name)throw Error("Select or enter the winner.");const values={...overrides};if(clear)delete values[type];else values[type]={name,note:V("v16AwardNote").value,at:Date.now()};data.settings={...data.settings,awardOverrides:values};await save();render();}
 wire("v16AwardSave",()=>edit(false));wire("v16AwardAuto",()=>edit(true));
}
function appearancesV16(raw,id){
 let starts=0,subs=0;
 for(const f of raw.fixtures||[]){if(normalizedStatus(f)!=="finished"||f.forfeit)continue;
  const starter=(f.lineups?.home||[]).concat(f.lineups?.away||[]).includes(id);
  if(starter)starts++;else if((raw.events||[]).some(e=>e.matchId===f.id&&e.type==="Substitution"&&e.playerInId===id))subs++;
 }return {starts,subAppearances:subs,appearances:starts+subs};
}
const baseStats=statsFor;statsFor=function(id){return {...baseStats(id),...appearancesV16(data,id)};};
const baseRawStats=statsForPlayerInRaw;statsForPlayerInRaw=function(raw,name){const r=baseRawStats(raw,name);const counts=r.players.map(p=>appearancesV16(raw,p.id));for(const k of ["starts","subAppearances","appearances"])r[k]=counts.reduce((a,b)=>a+b[k],0);return r;};
const baseProfileCards=profileStatsCards;profileStatsCards=function(s){return baseProfileCards(s)+'<div class="player-profile-stats"><div class="profile-stat"><strong>'+(s.appearances||0)+'</strong><span>Appearances</span></div><div class="profile-stat"><strong>'+(s.starts||0)+'</strong><span>Starts</span></div><div class="profile-stat"><strong>'+(s.subAppearances||0)+'</strong><span>Sub appearances</span></div></div>';};
const baseAggregate=playerAggregateFor;playerAggregateFor=async function(name,ids){const r=await baseAggregate(name,ids);for(const k of ["starts","subAppearances","appearances"])r.total[k]=r.history.reduce((a,h)=>a+(h[k]||0),0);return r;};
function suspensionsV16(){
 const rules=data.settings?.discipline||{};const threshold=Number(rules.yellowThreshold)||0,redBan=Number(rules.redBan)||0,yellowBan=Number(rules.yellowBan)||1;
 const bans=new Map(),yellow=new Map(),teamOf=new Map(data.players.map(p=>[p.id,p.teamId]));
 for(const f of sortedFixtures().filter(x=>normalizedStatus(x)==="finished"&&!x.forfeit)){
  const ids=[actualFixtureTeamId(f,"home"),actualFixtureTeamId(f,"away")];
  for(const [id,n] of bans)if(n>0&&ids.includes(teamOf.get(id)))bans.set(id,n-1);
  for(const e of data.events.filter(e=>e.matchId===f.id)){
   if(e.teamId)teamOf.set(e.playerId,e.teamId);
   if(e.type==="Yellow Card"&&threshold){const n=(yellow.get(e.playerId)||0)+1;yellow.set(e.playerId,n);if(n%threshold===0)bans.set(e.playerId,(bans.get(e.playerId)||0)+yellowBan);}
   if(e.type==="Red Card"&&redBan)bans.set(e.playerId,(bans.get(e.playerId)||0)+redBan);
  }
 }
 for(const [id,count] of Object.entries(rules.overrides||{}))if(Number.isInteger(count)&&count>=0)bans.set(id,count);
 return bans;
}
let disciplineKey="";
function renderDisciplineV16(){
 const el=V("v16Discipline");if(!el)return;if(!isAdmin){el.innerHTML="";disciplineKey="";return;}
 const r=data.settings?.discipline||{},bans=suspensionsV16(),key=JSON.stringify([selectedCompetitionId,r,[...bans]]);if(key===disciplineKey)return;disciplineKey=key;
 el.innerHTML='<div class="v16-tools"><h3>Suspensions</h3><p class="muted">0 disables a rule. Appearance history and teams at recorded events are used; review transfers manually.</p><label>Yellow card threshold<input id="v16Yellow" type="number" min="0" max="20" value="'+(r.yellowThreshold||0)+'"></label><label>Matches banned after threshold<input id="v16YellowBan" type="number" min="1" max="20" value="'+(r.yellowBan||1)+'"></label><label>Matches banned after red card<input id="v16Red" type="number" min="0" max="20" value="'+(r.redBan||0)+'"></label>'+$btn("v16SaveDiscipline","Save suspension rules")+'<div class="v16-info">'+([...bans].filter(([id,n])=>n>0).map(([id,n])=>esc(playerName(id))+': '+n+' game(s)').join("<br>")||"No current suspensions")+'</div><label>Override player<select id="v16BanPlayer">'+opts(data.players.map(p=>[p.id,p.name]),"")+'</select></label><label>Remaining games (0 = cleared)<input id="v16BanGames" type="number" min="0" max="20" value="0"></label>'+$btn("v16BanOverride","Save manual override")+$btn("v16BanAuto","Use automatic rule again")+'</div>';
 wire("v16SaveDiscipline",async()=>{const values=["v16Yellow","v16YellowBan","v16Red"].map(id=>Number(V(id).value));if(values.some(v=>!Number.isInteger(v)||v<0||v>20)||values[1]<1)throw Error("Invalid rule.");data.settings={...data.settings,discipline:{...r,yellowThreshold:values[0],yellowBan:values[1],redBan:values[2]}};await save();render();});
 async function override(clear){const id=V("v16BanPlayer").value,n=Number(V("v16BanGames").value);if(!id||!Number.isInteger(n)||n<0||n>20)throw Error("Select a player and valid count.");const overrides={...(r.overrides||{})};if(clear)delete overrides[id];else overrides[id]=n;data.settings={...data.settings,discipline:{...r,overrides}};await save();render();}
 wire("v16BanOverride",()=>override(false));wire("v16BanAuto",()=>override(true));
}
// Read-only, competition-scoped team statistics. History is loaded only on demand.
let teamStatsScope="current",teamStatsContext="",teamStatsGeneration=0;
const teamStatsCache=new Map(),teamStatsPending=new Map();
function teamStatsRowsV161(raw,cid,label){
 const teams=Array.isArray(raw?.teams)?raw.teams:[],fixtures=Array.isArray(raw?.fixtures)?raw.fixtures:[];
 const byId=new Map(teams.map(t=>[String(t.id),t]));
 // Legacy placeholder finals resolve only when the league stage is complete.
 const table=new Map(teams.map(t=>[String(t.id),{id:String(t.id),name:t.name,pts:0,gf:0,gd:0}]));
 const leagueStage=fixtures.filter(f=>!isFinalFixture(f));
 const canResolve=leagueStage.length>0&&leagueStage.every(f=>normalizedStatus(f)==="finished"&&hasScore(f));
 if(canResolve)for(const f of leagueStage){const h=table.get(String(f.home)),a=table.get(String(f.away));if(!h||!a)continue;const hs=Number(f.homeScore),as=Number(f.awayScore),w=winningSideV16(f);h.gf+=hs;a.gf+=as;h.gd+=hs-as;a.gd+=as-hs;h.pts+=w==="home"?3:w==="away"?0:1;a.pts+=w==="away"?3:w==="home"?0:1;}
 const ranking=canResolve?[...table.values()].sort((a,b)=>b.pts-a.pts||b.gd-a.gd||b.gf-a.gf||a.name.localeCompare(b.name)):[];
 const resolved=id=>id==="FINAL1"?ranking[0]?.id:id==="FINAL2"?ranking[1]?.id:String(id);
 return fixtures.filter(f=>normalizedStatus(f)==="finished"&&hasScore(f)).map(f=>{
  const h=byId.get(resolved(f.home)),a=byId.get(resolved(f.away));if(!h?.name||!a?.name)return null;
  return {...f,homeName:h.name,awayName:a.name,competitionId:cid,competitionLabel:label};
 }).filter(Boolean);
}
function teamStatsNameV161(name){return String(name||"").trim().toLocaleLowerCase().replace(/\s+/g," ");}
function teamStatsDateV161(f){const t=fixtureChronologicalTime(f);return t===Number.MAX_SAFE_INTEGER?0:t;}
function teamStatsLogoV161(t){
 const logo=TEAM_MEDIA[t?.id]?.logo;
 return logo?'<img class="ts-logo" loading="lazy" src="'+esc(encodeURI(logo))+'" alt="">':'<span class="ts-logo ts-initial" aria-hidden="true">'+esc(String(t?.name||"?").trim().split(/\s+/).map(x=>x[0]).slice(0,3).join("").toUpperCase())+'</span>';
}
function buildTeamStatsV161(sets){
 const teams=new Map(),rows=[];
 for(const {raw,cid,label} of sets){for(const t of raw.teams||[]){const k=teamStatsNameV161(t.name);if(k&&!teams.has(k))teams.set(k,t);}rows.push(...teamStatsRowsV161(raw,cid,label));}
 rows.sort((a,b)=>teamStatsDateV161(b)-teamStatsDateV161(a)||Number(b.finishedAtMs||0)-Number(a.finishedAtMs||0)||String(a.competitionId).localeCompare(String(b.competitionId))||String(a.id).localeCompare(String(b.id)));
 const keys=[...teams.keys()],form=key=>rows.filter(f=>[teamStatsNameV161(f.homeName),teamStatsNameV161(f.awayName)].includes(key)).slice(0,5).map(f=>{const w=winningSideV16(f);return !w?"D":teamStatsNameV161(f[w+"Name"])===key?"W":"L";});
 const comparisons=[];
 for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){const lkey=keys[i],rkey=keys[j];const meetings=rows.filter(f=>{const h=teamStatsNameV161(f.homeName),a=teamStatsNameV161(f.awayName);return h===lkey&&a===rkey||h===rkey&&a===lkey;});if(!meetings.length)continue;let l=0,d=0,r=0;for(const f of meetings){const w=winningSideV16(f);if(!w)d++;else if(teamStatsNameV161(f[w+"Name"])===lkey)l++;else r++;}comparisons.push({lkey,rkey,l,d,r,meetings});}
 return {teams,rows,form,comparisons};
}
function teamStatsMarkupV161(sets,scope,openKeys=[]){
 const {teams,form,comparisons}=buildTeamStatsV161(sets);
 const options='<option value="current" '+(scope==="current"?"selected":"")+'>Current competition</option><option value="all" '+(scope==="all"?"selected":"")+'>All competitions</option>'+competitions.filter(c=>c.id!==selectedCompetitionId).map(c=>'<option value="'+esc(c.id)+'" '+(scope===c.id?"selected":"")+'>'+esc(competitionShortLabel(c.id))+'</option>').join("");
 const badges=k=>form(k).map(r=>'<span class="ts-form '+({W:"win",D:"draw",L:"loss"}[r])+'" aria-label="'+({W:"Win",D:"Draw",L:"Loss"}[r])+'">'+r+'</span>').join("")||'<span class="muted">No results</span>';
 const summaries=comparisons.map(({lkey,rkey,l,d,r,meetings})=>{
  const left=teams.get(lkey),right=teams.get(rkey),total=meetings.length,key=JSON.stringify([lkey,rkey]);
  return '<details class="ts-pair" data-ts-key="'+esc(key)+'" '+(openKeys.includes(key)?"open":"")+'><summary><div class="ts-pair-teams"><span>'+teamStatsLogoV161(left)+esc(left.name)+'</span><span class="ts-vs">vs</span><span>'+teamStatsLogoV161(right)+esc(right.name)+'</span></div><div class="ts-score-label"><span>'+l+' '+(l===1?"win":"wins")+'</span><span>'+d+' '+(d===1?"draw":"draws")+'</span><span>'+r+' '+(r===1?"win":"wins")+'</span></div><div class="ts-bar" aria-hidden="true"><span style="width:'+l/total*100+'%"></span><span style="width:'+d/total*100+'%"></span><span style="width:'+r/total*100+'%"></span></div><div class="ts-expand">'+total+' '+(total===1?"match":"matches")+' · View results</div></summary><div class="ts-results">'+meetings.map(f=>'<div class="ts-result"><small>'+esc(f.competitionLabel)+' · '+esc(f.date||"Date not recorded")+'</small><strong>'+esc(f.homeName)+' <span>'+esc(resultTextV16(f))+'</span> '+esc(f.awayName)+'</strong><small>'+esc(matchStatusV16(f))+'</small></div>').join("")+'</div></details>';
 }).join("");
 return '<h3>Team form & head-to-head</h3><div class="ts-filter"><label>Competition<select id="v161StatsScope">'+options+'</select></label><button type="button" class="btn secondary" id="v161RefreshStats">Refresh</button></div><h4>Last 5 matches</h4><p class="muted ts-caption">Most recent first · W Win · D Draw · L Loss</p><div class="ts-form-list">'+[...teams].map(([k,t])=>'<div class="ts-form-row"><span class="ts-team">'+teamStatsLogoV161(t)+'<strong>'+esc(t.name)+'</strong></span><span class="ts-badges">'+badges(k)+'</span></div>').join("")+'</div><h4>Head-to-head</h4>'+(summaries||'<p class="muted">No completed head-to-head matches in this competition.</p>')+(scope==="all"?'<p class="muted ts-caption">Teams matched by name across competitions; renamed teams may appear separately.</p>':'');
}
async function teamStatsV16(scope=teamStatsScope,refresh=false){
 const el=V("v16TeamStats");if(!el)return;const cid=selectedCompetitionId;
 if(cid!==teamStatsContext){teamStatsContext=cid;scope="current";teamStatsScope="current";}
 if(scope!=="current"&&scope!=="all"&&!competitionById(scope))scope="current";
 if(refresh)teamStatsCache.clear();
 teamStatsScope=scope;const generation=++teamStatsGeneration;
 const ids=scope==="current"?[cid]:scope==="all"?competitions.map(c=>c.id):[scope];
 const openKeys=[...el.querySelectorAll("details[open]")].map(x=>x.dataset.tsKey);
 try{
  const sets=[];for(const id of ids){let raw;if(id===cid)raw=data;else {let entry=teamStatsCache.get(id);if(!entry||Date.now()-entry.at>120000){let request=teamStatsPending.get(id);if(!request){request=competitionDocRef(id).get().then(snap=>{const result={raw:snap.exists?snap.data():null,at:Date.now()};teamStatsCache.set(id,result);return result;}).finally(()=>teamStatsPending.delete(id));teamStatsPending.set(id,request);}entry=await request;}raw=entry.raw;}
   if(raw)sets.push({raw,cid:id,label:competitionShortLabel(id)});
  }
  if(generation!==teamStatsGeneration||cid!==selectedCompetitionId)return;
  el.innerHTML=teamStatsMarkupV161(sets,scope,openKeys);
 }catch(err){if(generation!==teamStatsGeneration)return;el.innerHTML='<h3>Team form & head-to-head</h3><p class="muted">Unable to load complete match history. Try again.</p><button type="button" class="btn secondary" id="v161RefreshStats">Retry</button>';}
 if(V("v161StatsScope"))V("v161StatsScope").onchange=e=>teamStatsV16(e.target.value);
 wire("v161RefreshStats",()=>teamStatsV16(scope,true));
}
const realTV=renderBroadcastTV;
renderBroadcastTV=function(){realTV();const filter=V("v16TVFilter")?.value||"",q=(V("v16TVSearch")?.value||"").toLowerCase();const list=V("tvList");if(!list)return;for(const item of list.querySelectorAll(".tv-item")){const f=data.fixtures.find(f=>String(f.id)===item.querySelector("[data-watch-fixture]")?.dataset.watchFixture);item.hidden=Boolean((filter&&publicBroadcastRecord(f)?.status!==filter)||(q&&!item.textContent.toLowerCase().includes(q)));}};
V("v16TVFilter")?.addEventListener("change",renderBroadcastTV);V("v16TVSearch")?.addEventListener("input",renderBroadcastTV);
// Super Cup: qualification is an explicit admin action; fixtures have stable IDs.
function superRank(raw){
 const teams=raw?.teams||[],fs=(raw?.fixtures||[]).filter(f=>!isFinalFixture(f));
 if(teams.length!==3||new Set(teams.map(t=>t.id)).size!==3)throw Error("The source league must contain exactly three distinct teams.");
 if(!fs.length||!fs.every(f=>normalizedStatus(f)==="finished"&&hasScore(f)))throw Error("Finish all league-stage fixtures first.");
 const r=new Map(teams.map(t=>[t.id,{id:t.id,name:t.name,pts:0,gf:0,gd:0,played:0}]));
 for(const f of fs){const h=r.get(f.home),a=r.get(f.away);if(!h||!a||h===a)throw Error("Check the league fixture teams.");const x=Number(f.homeScore),y=Number(f.awayScore),w=winningSideV16(f);h.played++;a.played++;h.gf+=x;a.gf+=y;h.gd+=x-y;a.gd+=y-x;h.pts+=w==="home"?3:w==="away"?0:1;a.pts+=w==="away"?3:w==="home"?0:1;}
 const ranks=[...r.values()].sort((a,b)=>b.pts-a.pts||b.gd-a.gd||b.gf-a.gf);
 if(ranks.some(x=>!x.played))throw Error("Every source team must have completed a league match.");
 if(ranks.some((x,i)=>i&&x.pts===ranks[i-1].pts&&x.gd===ranks[i-1].gd&&x.gf===ranks[i-1].gf))throw Error("League rankings are tied on points, goal difference and goals scored. Resolve the official ranking before generating fixtures.");
 return ranks;
}
function superWinner(raw){
 const p=raw?.fixtures?.find(f=>f.superRound==="playoff"),side=p&&winningSideV16(p);return side?p[side]:"";
}
function superFinalReady(f,raw){return !f||f.superRound!=="final"||Boolean(superWinner(raw)&&f.away===superWinner(raw));}
function superFinalHasActivity(f,raw){return normalizedStatus(f)!=="scheduled"&&normalizedStatus(f)!=="postponed"||hasScore(f)||Boolean(f.lineups?.home?.length||f.lineups?.away?.length||(raw.events||[]).some(e=>e.matchId===f.id));}
function advanceSuperCup(raw,old=null){
 const q=raw.settings?.superQualification;if(!q)return false;
 const p=raw.fixtures.find(f=>f.superRound==="playoff"),f=raw.fixtures.find(f=>f.superRound==="final");
 if(!p||!f||raw.fixtures.length!==2||p.home!==q.ranks[1].id||p.away!==q.ranks[2].id||f.home!==q.ranks[0].id)throw Error("Super Cup bracket is inconsistent. Restore its original participants before continuing.");
 const expected=superWinner(raw)||"SUPER_PLAYOFF_WINNER";
 if(f.away===expected)return false;
 if(superFinalHasActivity(f,raw)||old?.fixtures?.some(x=>x.id===f.id&&superFinalHasActivity(x,old)))throw Error("Final already has lineups or activity. Review and clear the final lineups (if unplayed) before changing the playoff result.");
 f.away=expected;return true;
}
function makeSuperFixtures(cid,ranks,rule){const base={date:"",time:"",venue:"De Anza High School",status:"scheduled",homeScore:null,awayScore:null,tieBreak:rule==="penalties"?"penalties":"extra_penalties",isFinal:false};return [{...base,id:cid+"-PLAYOFF",week:1,superRound:"playoff",home:ranks[1].id,away:ranks[2].id,isDecider:false},{...base,id:cid+"-FINAL",week:2,superRound:"final",home:ranks[0].id,away:"SUPER_PLAYOFF_WINNER",isDecider:true}];}
let superSyncBusy=false;
async function syncSuperWinner(cid){
 if(superSyncBusy||savingV16||!isAdmin||window.ISSL_READ_ONLY||!cloudReady||cid!==selectedCompetitionId||!data.settings?.superQualification)return;
 const f=data.fixtures.find(x=>x.superRound==="final");if(!f||f.away===(superWinner(data)||"SUPER_PLAYOFF_WINNER"))return;
 superSyncBusy=true;
 try{const ref=competitionDocRef(cid);await db.runTransaction(async tx=>{const sn=await tx.get(ref);if(!sn.exists)return;const raw=sn.data();if(advanceSuperCup(raw))tx.update(ref,{fixtures:raw.fixtures,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});});}catch(err){console.warn("Super Cup advancement requires review",err);}finally{superSyncBusy=false;}
}
async function generateSuperCup(sourceId){
 const cid=selectedCompetitionId,c=competitionById(cid);
 if(!isAdmin||!cloudReady||window.ISSL_READ_ONLY||c?.type!=="super_cup_playoff")throw Error("Select the Super Cup format and connect as admin.");
 if(!sourceId||sourceId===cid)throw Error("Select the completed source league.");
 if(!confirm("Create the two Super Cup fixtures using the final league standings? Existing match records will not be replaced."))return;
 const ref=competitionDocRef(cid),source=competitionDocRef(sourceId);
 await db.runTransaction(async tx=>{
  const cfg=await tx.get(leagueConfigRef),src=await tx.get(source),cup=await tx.get(ref);
  const cs=cfg.data()?.competitions||[],sc=cs.find(x=>x.id===sourceId),cc=cs.find(x=>x.id===cid);
  if(!sc||!["league","league_final"].includes(sc.type)||cc?.type!=="super_cup_playoff"||!src.exists)throw Error("Select a recorded league competition.");
  const raw=cup.exists?cup.data():emptyCompetitionData();
  if(raw.fixtures?.length||raw.events?.length||raw.settings?.superQualification)throw Error("This cup already has fixtures or match records. Generation cannot replace them.");
  const ranks=superRank(src.data()),sourceTeams=src.data().teams,teams=[...(raw.teams||[])];
  for(const t of sourceTeams){const existing=teams.find(x=>x.id===t.id);if(existing&&existing.name!==t.name)throw Error("Team identity conflict: "+t.name+". Review cup teams first.");if(!existing)teams.push(t);}
  if(teams.some(t=>!ranks.some(r=>r.id===t.id)))throw Error("Remove unused non-qualifying teams from the cup before generating.");
  const fixtures=makeSuperFixtures(cid,ranks,cc.tieBreak);
  const settings={...raw.settings,superQualification:{sourceId,sourceName:sc.fullName||sc.name,ranks,at:Date.now()}};
  tx.set(ref,{...raw,teams,fixtures,settings,updatedAt:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
 });flash();
}
function superBracketMarkup(){
 const q=data.settings?.superQualification,p=data.fixtures.find(f=>f.superRound==="playoff"),f=data.fixtures.find(f=>f.superRound==="final");
 if(!q||!p||!f)return '<h3>Super Cup</h3><p>League winner receives a bye. Second and third place play for the remaining final spot.</p><p class="muted">Awaiting qualification.</p>';
 const match=(x,label)=>'<div class="super-match"><small>'+label+'</small><strong>'+esc(teamName(x.home))+' '+(hasScore(x)?esc(resultTextV16(x)):'vs')+' '+esc(teamName(x.away))+'</strong><span>'+esc([x.date,x.time].filter(Boolean).join(" · ")||"Schedule TBA")+' · '+esc(matchStatusV16(x))+'</span></div>';
 return '<h3>Super Cup bracket</h3><p class="muted">Qualified from '+esc(q.sourceName)+'</p><div class="super-ranks">'+q.ranks.map((r,i)=>'<div><strong>'+["1st · Final bye","2nd · Playoff","3rd · Playoff"][i]+'</strong><span>'+esc(r.name)+'</span></div>').join("")+'</div>'+match(p,"MATCH 1 · PLAYOFF")+'<div class="super-arrow">↓ Playoff winner advances</div>'+match(f,"MATCH 2 · FINAL")+'<div class="super-champion">🏆 Champion: '+esc(championshipV16())+'</div>';
}
let superAdminKey="";
function renderSuperCup(){
 const c=competitionById(selectedCompetitionId),show=c?.type==="super_cup_playoff";
 for(const id of ["superHome","superOverview"]){const el=V(id);if(el){el.hidden=!show;el.innerHTML=show?superBracketMarkup():"";}}
 const el=V("superAdmin");if(!el)return;
 const key=JSON.stringify([selectedCompetitionId,show,isAdmin,cloudReady,data.settings?.superQualification,data.fixtures.length,competitions.map(x=>[x.id,x.name,x.type])]);
 if(key===superAdminKey)return;superAdminKey=key;el.hidden=!show||!isAdmin;if(el.hidden){el.innerHTML="";return;}
 const q=data.settings?.superQualification;
 el.innerHTML='<h3>Super Cup qualification</h3>'+(q?'<p>Qualified from '+esc(q.sourceName)+'. Edit dates, kickoff and venue in Fixture Manager. Register the cup player squads and save lineups before kickoff.</p>'+$btn("superSync","Sync confirmed playoff winner"):'<p>Select the completed league to automatically seed the two fixtures. Existing cup records cannot be overwritten.</p><label>Source league<select id="superSource"><option value="">Choose league</option>'+competitions.filter(x=>x.id!==c.id&&["league","league_final"].includes(x.type)).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.fullName||x.name)+'</option>').join("")+'</select></label>'+$btn("superGenerate","Generate Super Cup fixtures","success"));
 wire("superGenerate",()=>generateSuperCup(V("superSource").value));wire("superSync",async()=>{if(!isAdmin||!cloudReady)throw Error("Connect as admin first.");const ref=competitionDocRef(selectedCompetitionId);await db.runTransaction(async tx=>{const sn=await tx.get(ref);if(!sn.exists)throw Error("Cup unavailable.");const raw=sn.data();if(advanceSuperCup(raw))tx.update(ref,{fixtures:raw.fixtures,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});});flash();});
}
function renderV16(){
 renderCompetitionEditorV16();renderSuperCup();renderAwardsEditorV16();renderDisciplineV16();
 const h=V("v16Audit");if(h&&isAdmin)h.innerHTML='<h3>Website editing history</h3><div class="v16-history">'+(data.settings?.adminHistory||[]).slice().reverse().map(x=>'<p>'+esc(new Date(x.at).toLocaleString())+' · '+esc(x.action)+' '+esc(x.collection)+' '+esc(x.id)+'</p>').join("")+'</div><p class="muted">Recent website changes only; watch actions are recorded as match events.</p>';
 const htable=document.querySelector(".home-standings");if(htable)htable.style.display=usesStandings()?"":"none";
 if(!usesStandings()||["league_final","group_knockout"].includes(competitionById(selectedCompetitionId)?.type)){V("kpiLeader").textContent=championshipV16();const det=V("competitionDetailContent")?.querySelector(".competition-detail-panel");if(det&&!usesStandings())det.innerHTML='<h4>Champion</h4><p>'+esc(championshipV16())+'</p>';}
 teamStatsV16();renderFanV16();renderTeamEditorV16();document.querySelectorAll("#teamCards img,#gallery img").forEach(img=>{img.loading="lazy";img.decoding="async";});
}
document.addEventListener("click",e=>{if(savingV16&&e.target.closest("#admin button")){e.stopImmediatePropagation();e.preventDefault();return;}const btn=e.target.closest("[data-v16-report]");if(btn){e.stopPropagation();const f=data.fixtures.find(f=>f.id===btn.dataset.v16Report);if(f)matchReportV16(f);}},true);
// Fan submissions live in separate documents and never modify official results.
// Google sign-in and the bundled rules must be configured before enabling polls.
const fanRef=(cid,fid)=>competitionDocRef(cid).collection("fanPolls").doc(encodeURIComponent(fid));
let fanKey="",fanGeneration=0;
async function renderFanV16(){
 const f=data.fixtures.find(x=>x.id===expandedFixtureId),el=f&&V("fan-"+f.id);if(!el)return;
 if(!window.ISSL_FAN_POLLS_ENABLED){el.innerHTML='<p class="muted">Fan voting not enabled yet.</p>';return;}
 const cid=selectedCompetitionId,key=cid+"|"+f.id;
 if(el.dataset.loaded===key)return;el.dataset.loaded=key;
 const gen=++fanGeneration;el.innerHTML='<p class="muted">Loading fan polls…</p>';
 let snap;try{snap=await fanRef(cid,f.id).get();}catch{if(el.isConnected)el.textContent="Fan polls unavailable.";return;}
 if(!el.isConnected||gen!==fanGeneration)return;
 const poll=snap.exists?snap.data():null;const type=poll?.type;
 const open=poll?.open&&Number(poll.closesAt?.toMillis?.()||0)>Date.now()&&(type==="prediction"?normalizedStatus(f)==="scheduled":normalizedStatus(f)==="finished");
 el.innerHTML='<div class="v16-tools"><h4>Fan polls</h4>'+(open?'<label>'+(type==="prediction"?"Predict result":"Vote for POTM")+'<select id="fanChoice">'+opts((poll.options||[]).map(x=>[x,x]),"")+'</select></label>'+$btn("fanVote","Sign in & submit"):"<p>No open poll.</p>")+(isAdmin?'<p class="muted">Open a poll only after enabling Firebase Google sign-in and publishing the bundled rules. Polls close in 24 hours or earlier at kickoff; manually close when match begins.</p>'+$btn("fanPrediction","Open prediction poll")+$btn("fanPotm","Open POTM poll")+$btn("fanClose","Close poll")+'<div id="fanTotals"></div>':"")+'</div>';
 const ref=fanRef(cid,f.id);
 async function create(kind){
  if(!isAdmin)throw Error("Admin required.");if(kind==="prediction"&&normalizedStatus(f)!=="scheduled"||kind==="potm"&&normalizedStatus(f)!=="finished")throw Error("Poll unavailable at this match phase.");
  if(poll?.open)throw Error("Close the existing poll first.");
  const options=kind==="prediction"?["Home win","Draw","Away win"]:data.players.filter(p=>fixtureLineups(f).home.concat(fixtureLineups(f).away).includes(p.id)||matchEvents(f.id).some(e=>e.playerId===p.id&&e.type==="Substitution")).map(p=>p.name);
  if(!options.length)throw Error("No eligible players.");
  const kickoff=fixtureChronologicalTime(f),deadline=kind==="prediction"?Math.min(Date.now()+86400000,kickoff):Date.now()+86400000;if(deadline<=Date.now()||kickoff===Number.MAX_SAFE_INTEGER&&kind==="prediction")throw Error("Set a future match date and time.");
  const round=String(Date.now());await ref.set({type:kind,open:true,options:[...new Set(options)],round,closesAt:firebase.firestore.Timestamp.fromMillis(deadline)});render();
 }
 wire("fanPrediction",()=>create("prediction"));wire("fanPotm",()=>create("potm"));wire("fanClose",async()=>{if(poll)await ref.update({open:false});render();});
 wire("fanVote",async()=>{
  if(!open)throw Error("Poll closed.");
  const choice=V("fanChoice")?.value;if(!poll.options.includes(choice))throw Error("Select an option.");
  if(!auth.currentUser?.emailVerified){await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());}
  const user=auth.currentUser;if(!user?.emailVerified)throw Error("Verified Google sign-in required.");
  await ref.collection("votes").doc(poll.round+"_"+user.uid).set({choice,round:poll.round,uid:user.uid});alert("Vote recorded.");
 });
 if(isAdmin&&poll){try{const votes=await ref.collection("votes").where("round","==",poll.round).get();const counts={};votes.forEach(v=>{const ch=v.data().choice;counts[ch]=(counts[ch]||0)+1;});if(el.isConnected&&V("fanTotals"))V("fanTotals").textContent=poll.options.map(x=>x+": "+(counts[x]||0)).join(" · ");}catch{}}
}
function serialBackup(v){if(v&&typeof v.toMillis==="function")return {__isslTimestamp:v.toMillis()};if(Array.isArray(v))return v.map(serialBackup);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,serialBackup(x)]));return v;}
function fromBackup(v){if(v&&typeof v==="object"&&Object.keys(v).length===1&&Number.isFinite(v.__isslTimestamp))return firebase.firestore.Timestamp.fromMillis(v.__isslTimestamp);if(Array.isArray(v))return v.map(fromBackup);if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fromBackup(x)]));return v;}
async function collectBackupV16(){
 const config=await leagueConfigRef.get({source:"server"});if(!config.exists)throw Error("Competition config unavailable.");
 const cfg=config.data(),docs=[{path:"league/config",data:serialBackup(cfg)}];
 for(const c of cfg.competitions||[]){
  const r=competitionDocRef(c.id),sn=await r.get({source:"server"});if(sn.exists)docs.push({path:r.path,data:serialBackup(sn.data())});
  for(const sub of ["broadcasts","fanPolls"]){const ss=await r.collection(sub).get({source:"server"});for(const d of ss.docs){docs.push({path:d.ref.path,data:serialBackup(d.data())});if(sub==="fanPolls"){const vs=await d.ref.collection("votes").get({source:"server"});for(const v of vs.docs)docs.push({path:v.ref.path,data:serialBackup(v.data())});}}}
 }
 const gallery=await mediaRef.get({source:"server"});for(const d of gallery.docs)docs.push({path:d.ref.path,data:serialBackup(d.data())});
 return {format:"ISSL_FULL_BACKUP",backupVersion:2,appVersion:APP_VERSION,exportedAt:new Date().toISOString(),documents:docs};
}
function downloadJSONV16(obj,name){const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
async function downloadFullBackupV16(){if(!isAdmin)return openLogin();try{setBackupStatus("Collecting league data, broadcasts, gallery references and fan polls…");const b=await collectBackupV16();downloadJSONV16(b,"full-"+backupFileName());setBackupStatus("Backup downloaded · "+b.documents.length+" records");}catch(e){setBackupStatus("Backup failed: "+e.message);}}
function validateFullBackupV16(b){if(b?.format!=="ISSL_FULL_BACKUP"||b.backupVersion!==2||!Array.isArray(b.documents))throw Error("Invalid full backup.");const paths=new Set();for(const d of b.documents){if(!/^league\/(config|current|competition_[^/]+)(\/(broadcasts|fanPolls)\/[^/]+(\/votes\/[^/]+)?)?$|^matchMedia\/[^/]+$/.test(d.path)||paths.has(d.path)||!d.data||Array.isArray(d.data)||typeof d.data!=="object")throw Error("Invalid or duplicate record: "+d.path);paths.add(d.path);}const cfg=b.documents.find(d=>d.path==="league/config")?.data;if(!Array.isArray(cfg?.competitions)||!cfg.competitions.some(c=>c.id===cfg.currentCompetitionId))throw Error("Invalid competition config.");for(const d of b.documents.filter(x=>/^league\/(current|competition_[^/]+)$/.test(x.path)))for(const k of ["teams","players","fixtures","events"])if(!Array.isArray(d.data[k]))throw Error("Missing "+k+" in "+d.path);return true;}
async function restoreBackupV16(){
 if(!isAdmin)return openLogin();const file=V("restoreLeagueBackupFile").files?.[0];if(!file)return alert("Select a backup file.");
 try{
  if(!cloudReady||activeMatch())throw Error("Restore only while online and no match is active. Close the watch and all other admin tabs.");
  const b=JSON.parse(await file.text());const recovery=await collectBackupV16();
  if(recovery.documents.some(d=>d.data.fixtures?.some(activeV16)))throw Error("A competition has an active match.");
  let docs;if(b.format==="ISSL_BACKUP"){validateLeagueBackup(b);if(b.competitionId!==selectedCompetitionId)throw Error("Select the backup's original competition. Legacy backups do not contain broadcasts.");docs=[{path:leagueRef.path,data:b.leagueData},...(b.matchMedia||[]).filter(x=>x.id).map(({id,...data})=>({path:"matchMedia/"+id,data}))];}else{validateFullBackupV16(b);docs=b.documents;}
  if(docs.length>450)throw Error("Backup exceeds this atomic restore limit (450 documents); restore using a reviewed admin migration.");
  if(!confirm("Restore "+docs.length+" backup records into their original IDs? Existing records that are absent from the backup will be retained. Stop all other editors first."))return;
  downloadJSONV16(recovery,"recovery-"+backupFileName());if(!confirm("Recovery backup downloaded. Confirm that it is saved before restoring."))return;
  const batch=db.batch();for(const d of docs)batch.set(db.doc(d.path),fromBackup(d.data),{merge:false});await batch.commit();setBackupStatus("Restored "+docs.length+" records. Records not in the backup were retained.");
 }catch(e){setBackupStatus("Restore not completed: "+e.message);alert(e.message);}
}

let teamEditKey="";
function renderTeamEditorV16(){const el=V("v16TeamEditor");if(!el)return;if(!isAdmin){el.innerHTML="";teamEditKey="";return;}const key=JSON.stringify([selectedCompetitionId,data.teams]);if(key===teamEditKey)return;teamEditKey=key;el.innerHTML='<div class="v16-tools"><h3>Competition teams</h3><label>Team<select id="v16TeamPick"><option value="">Add new team</option>'+opts(data.teams.map(t=>[t.id,t.name]),"")+'</select></label><label>Name<input id="v16TeamName" maxlength="80"></label><div class="v16-inline">'+$btn("v16TeamSave","Save team")+$btn("v16TeamRemove","Remove unused team","danger")+'</div></div>';V("v16TeamPick").onchange=()=>{V("v16TeamName").value=team(V("v16TeamPick").value)?.name||"";};wire("v16TeamSave",async()=>{const id=V("v16TeamPick").value,name=V("v16TeamName").value.trim();if(!name||/[<>&"']/ .test(name))throw Error("Use a plain team name.");if(data.teams.some(t=>t.id!==id&&t.name.toLowerCase()===name.toLowerCase()))throw Error("Team name already exists.");if(id){if(data.fixtures.some(f=>[f.home,f.away].includes(id)&&normalizedStatus(f)!=="scheduled"))throw Error("Historical team name protected.");team(id).name=name;}else data.teams.push({id:"T-"+crypto.randomUUID(),name,color:"#1d4ed8"});await save();render();});wire("v16TeamRemove",async()=>{const id=V("v16TeamPick").value;if(!id||data.fixtures.some(f=>[f.home,f.away].includes(id))||data.players.some(p=>p.teamId===id)||data.events.some(e=>e.teamId===id))throw Error("Only unused teams can be removed.");if(!confirm("Remove unused team?"))return;data.teams=data.teams.filter(t=>t.id!==id);await save();render();});}
initBroadcastUI();
setInterval(()=>{if(broadcastReady)renderBroadcastTV();},60000);
render();
updateAuthUI();
startMediaData();
startCompetitionConfig();

