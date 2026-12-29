const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),nodes=new Map(),listeners=new Map(),docs=new Map();
function node(id){if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',innerHTML:'',className:'',style:{},dataset:{},options:[],hidden:false,disabled:false,classList:{toggle(){},add(){},remove(){},contains(){return false;}},setAttribute(){},addEventListener(t,f){listeners.set(id+':'+t,f)},querySelector(){return null},querySelectorAll(){return []},replaceChildren(){},append(){},appendChild(){},scrollIntoView(){},focus(){},reset(){}});return nodes.get(id);}
function snapshot(p){return {exists:docs.has(p),metadata:{fromCache:false,hasPendingWrites:false},data:()=>structuredClone(docs.get(p)),ref:ref(p)};}
function collection(p){return {doc:id=>ref(p+'/'+id),orderBy(){return this;},where(){return this;},get:async()=>({docs:[]}),onSnapshot(){return ()=>{};}};}
function ref(p){return {path:p,collection:n=>collection(p+'/'+n),get:async()=>snapshot(p),set:async(v,o)=>docs.set(p,o?.merge?{...docs.get(p),...structuredClone(v)}:structuredClone(v)),update:async v=>docs.set(p,{...docs.get(p),...structuredClone(v)}),onSnapshot(){return ()=>{};}};}
const firestore=()=>({collection,doc:ref,runTransaction:async fn=>{const writes=[];const result=await fn({get:r=>r.get(),set:(r,v,o)=>writes.push(()=>r.set(v,o)),update:(r,v)=>writes.push(()=>r.update(v))});for(const write of writes)await write();return result;}});
firestore.FieldValue={serverTimestamp:()=>0};firestore.Timestamp={fromMillis:x=>x};
const c=vm.createContext({console,structuredClone,URLSearchParams,URL,localStorage:{removeItem(){}},firebase:{initializeApp(){},auth:()=>({currentUser:{email:'admin@intrasquadleague.com'},onAuthStateChanged(){}}),firestore},document:{querySelector:node,getElementById:id=>node('#'+id),querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},navigator:{},location:{search:'',href:'https://test.invalid/'},setTimeout(){},clearTimeout(){},setInterval(){},alert(x){throw Error(x);},confirm:()=>true});
function run(s){return vm.runInContext(s,c);}
const script=fs.readFileSync(path.join(root,'app.js'),'utf8').replace(/initBroadcastUI\(\);\s*render\(\);\s*updateAuthUI\(\);\s*startMediaData\(\);\s*startCompetitionConfig\(\);\s*$/,'');
run(fs.readFileSync(path.join(root,'broadcast.js'),'utf8'));run(script);
async function main(){
 run('isAdmin=true;cloudReady=true;selectedCompetitionId="S2_LEAGUE";leagueRef=competitionDocRef(selectedCompetitionId);data=structuredClone(seed);data.events=[];data.fixtures=[{id:"TEST",home:"T1",away:"T2",date:"01/03/2027",status:"live",phase:"secondHalf",homeScore:1,awayScore:1,elapsedSeconds:2400,startedAtMs:Date.now(),tieBreak:"extra_penalties",lineups:{home:[],away:[]}}];');
 const p='league/competition_S2_LEAGUE';docs.set(p,run('structuredClone(data)'));c.testSnap=snapshot(p);run('rememberServerSnapshot(selectedCompetitionId,testSnap)');
 node('#controlMatch').value='TEST';
 // Verify startup render with the actual compiled scripts and stub DOM.
 run('render()');
 run('startExtraV16(data.fixtures[0])');assert.equal(run('normalizedStatus(data.fixtures[0])'),'live');assert.equal(run('data.fixtures[0].status'),'extra_time');
 run('endExtraHalfV16(data.fixtures[0])');assert.equal(run('data.fixtures[0].status'),'extra_break');
 run('data.fixtures[0].status="extra_time";data.fixtures[0].phase="extraSecond";startShootoutV16(data.fixtures[0])');
 assert.equal(run('data.fixtures[0].status'),'penalties');
 assert.equal(run('shootoutSummary([{side:"home",scored:true},{side:"away",scored:false},{side:"home",scored:true},{side:"away",scored:false},{side:"home",scored:true},{side:"away",scored:false}],5).winner'),'home');
 assert.equal(run('shootoutSummary([{side:"home",scored:true},{side:"away",scored:true},{side:"home",scored:true}],1).winner'),null);
 assert.equal(run('shootoutSummary([{side:"home",scored:true},{side:"away",scored:true},{side:"home",scored:true},{side:"away",scored:false}],1).winner'),'home');
 run('data.fixtures[0].shootout.kicks=[{side:"home",scored:true},{side:"away",scored:false},{side:"home",scored:true},{side:"away",scored:false},{side:"home",scored:true},{side:"away",scored:false}];data.fixtures[0].shootout.winner="home";finishV16(data.fixtures[0])');
 await run('save()');const saved=docs.get(p);assert.equal(saved.fixtures[0].homeScore,1);assert.equal(saved.fixtures[0].id,'TEST');assert.equal(saved.events.length,0);assert.equal(saved.fixtures[0].status,'finished');assert.equal(run('standings().find(x=>x.team.id==="T1").pts'),3);
 // Simulate a watch write after website snapshot; conflicting website save must fail.
 docs.get(p).fixtures[0].awayScore=2;run('data.fixtures[0].homeScore=2');await assert.rejects(run('save()'),/another device/);
 assert.equal(docs.get(p).fixtures[0].awayScore,2);
 run('data.fixtures=[{id:"F",home:"T1",away:"T2",status:"finished",homeScore:3,awayScore:0,forfeit:{side:"away"}}];data.events=[]');
 assert.equal(run('standings().find(x=>x.team.id==="T1").pts'),3);
 assert.equal(run('statsFor(data.players[0].id).goals'),0);
 assert.equal(run('appearancesV16(data,data.players[0].id).appearances'),0);
 assert.equal(run('normalizedStatus({status:"abandoned",homeScore:1,awayScore:1})'),'abandoned');
 assert.equal(run('normalizedStatus({status:"postponed"})'),'postponed');
 assert.equal(run('validateFullBackupV16({format:"ISSL_FULL_BACKUP",backupVersion:2,documents:[{path:"league/config",data:{competitions:[{id:"S2_LEAGUE"}],currentCompetitionId:"S2_LEAGUE"}}]})'),true);
 assert.throws(()=>run('validateFullBackupV16({format:"ISSL_FULL_BACKUP",backupVersion:2,documents:[{path:"invalid/path",data:{}}]})'));
 // Regression tests for v1.6.1 team form and broadcast presentation.
 const t=run(`(()=>{const raw={teams:[{id:"T1",name:"No Stamina Hustlers"},{id:"T2",name:"MoMo Strikers"}],fixtures:[
 {id:"a",home:"T1",away:"T2",date:"12/13/2026",time:"8:30 AM",status:"finished",homeScore:2,awayScore:0},
 {id:"b",home:"T2",away:"T1",date:"12/20/2026",time:"8:30 AM",status:"finished",homeScore:2,awayScore:2,shootout:{winner:"home",initial:5,kicks:[]}},
 {id:"c",home:"T1",away:"T2",date:"12/27/2026",status:"scheduled",homeScore:null,awayScore:null}]};
 const sets=[{raw,cid:"S2_LEAGUE",label:"Season 2"}],s=buildTeamStatsV161(sets);return {form:s.form("no stamina hustlers"),pair:s.comparisons[0],markup:teamStatsMarkupV161(sets,"all")};})()`);
 assert.equal(JSON.stringify(t.form),'["L","W"]');
 assert.equal(t.pair.l,1);assert.equal(t.pair.r,1);assert.equal(t.pair.meetings.length,2);
 assert.match(t.markup,/View results/);assert.match(t.markup,/ts-form win/);assert.match(t.markup,/All competitions/);assert.match(t.markup,/Momo Strikers Logo.png|Momo%20Strikers%20Logo.png/);
 const now='2026-12-28T18:00:00Z';
 const statuses=run(`(()=>{const now=new Date("${now}");return [
 broadcastPresentationStatus({date:"12/20/2026",time:"8:30 AM",status:"finished",homeScore:2,awayScore:1},"scheduled",now),
 broadcastPresentationStatus({date:"12/20/2026",time:"8:30 AM",status:"scheduled"},"scheduled",now),
 broadcastPresentationStatus({date:"01/02/2027",time:"8:30 AM",status:"scheduled"},"scheduled",now),
 broadcastPresentationStatus({date:"12/28/2026",time:"9:30 AM",status:"live",homeScore:1,awayScore:1},"live",now),
 broadcastPresentationStatus({date:"12/28/2026",status:"postponed"},"live",now)]})()`);
 assert.equal(JSON.stringify(statuses),'["replay","past","scheduled","live","past"]');
 // Super Cup qualification and automatic advancement, including watch-like writes.
 run('isAdmin=true;cloudReady=true;selectedCompetitionId="S2_SUPER";competitions.find(x=>x.id==="S2_SUPER").type="super_cup_playoff";');
 const source='league/competition_S2_LEAGUE',cup='league/competition_S2_SUPER';
 const raw=run('({teams:structuredClone(seed.teams),players:[],events:[],settings:{},fixtures:[{id:"L1",home:"T1",away:"T2",status:"finished",homeScore:3,awayScore:0},{id:"L2",home:"T2",away:"T3",status:"finished",homeScore:2,awayScore:0},{id:"L3",home:"T1",away:"T3",status:"finished",homeScore:1,awayScore:0}]})');
 docs.set(source,raw);docs.set('league/config',{competitions:run('structuredClone(competitions)')});
 docs.set(cup,run('emptyCompetitionData()'));c.testSnap=snapshot(cup);run('rememberServerSnapshot(selectedCompetitionId,testSnap);data=normalizeCompetitionData(testSnap.data())');
 await run('generateSuperCup("S2_LEAGUE")');
 const generated=docs.get(cup);assert.equal(generated.fixtures.length,2);
 assert.equal(generated.fixtures[0].home,"T2");assert.equal(generated.fixtures[0].away,"T3");assert.equal(generated.fixtures[1].home,"T1");assert.equal(generated.fixtures[1].away,"SUPER_PLAYOFF_WINNER");
 assert.equal(generated.fixtures[0].id,"S2_SUPER-PLAYOFF");assert.equal(generated.fixtures[1].id,"S2_SUPER-FINAL");
 await assert.rejects(run('generateSuperCup("S2_LEAGUE")'),/already has fixtures/);
 c.testSnap=snapshot(cup);run('rememberServerSnapshot(selectedCompetitionId,testSnap);data=normalizeCompetitionData(testSnap.data())');
 assert.equal(run('superFinalReady(data.fixtures[1],data)'),false);
 run('Object.assign(data.fixtures[0],{status:"finished",homeScore:1,awayScore:1,shootout:{winner:"away"}})');
 await run('save()');assert.equal(docs.get(cup).fixtures[1].away,"T3");assert.equal(run('superFinalReady(data.fixtures[1],data)'),true);
 assert.equal(run('championshipV16()'),"Pending");
 // Simulate a watch result correction, with no final activity.
 docs.get(cup).fixtures[0].shootout=null;docs.get(cup).fixtures[0].homeScore=3;docs.get(cup).fixtures[0].awayScore=0;
 c.testSnap=snapshot(cup);run('rememberServerSnapshot(selectedCompetitionId,testSnap);data=normalizeCompetitionData(testSnap.data())');
 await run('syncSuperWinner(selectedCompetitionId)');assert.equal(docs.get(cup).fixtures[1].away,"T2");
 // Never overwrite final lineups/participants after a conflicting correction.
 c.testSnap=snapshot(cup);run('data=normalizeCompetitionData(testSnap.data());data.fixtures[1].lineups={home:["P1"],away:["P2"]};data.fixtures[0].homeScore=0;data.fixtures[0].awayScore=3');
 assert.throws(()=>run('advanceSuperCup(data)'),/Final already has lineups/);
 run('data.fixtures[1].lineups={home:[],away:[]};advanceSuperCup(data);Object.assign(data.fixtures[1],{status:"finished",homeScore:3,awayScore:0,forfeit:{side:"away"}})');
 assert.equal(run('championshipV16()'),raw.teams.find(t=>t.id==="T1").name);
 assert.throws(()=>run('superRank({teams:seed.teams,fixtures:[{status:"scheduled"}]})'),/Finish all league/);
 console.log("PASS: Super Cup qualification, stable two-match bracket, penalty advancement, watch-result sync, no overwrite of lineups, champion, incomplete league rejection.");
 // Future Events: preserve existing config, update only the announcement list,
 // support create/edit/remove, deny unauthorized writes, escape public markup.
 const cfgPath='league/config',beforeCfg=structuredClone(docs.get(cfgPath));
 const beforeCup=structuredClone(docs.get(cup));
 run('futureEvents=defaultFutureEvents();futureConfigReady=true;isAdmin=true');
 const original=run('futureEvents[9].id'),oldCount=run('futureEvents.length');
 c.eventId=original;
 await run('saveFutureEvent({id:eventId,expected:futureEventsKey(futureEvents)},{title:"New Year Cup 2027",date:"Jan 2, 2027",icon:"🏆",details:"7 vs 7"})');
 assert.equal(docs.get(cfgPath).futureEvents[9].id,original);
 assert.equal(docs.get(cfgPath).futureEvents[9].title,"New Year Cup 2027");
 assert.equal(docs.get(cfgPath).futureEvents[9].date,"Jan 2, 2027");
 assert.deepEqual(docs.get(cfgPath).competitions,beforeCfg.competitions);
 assert.deepEqual(docs.get(cup),beforeCup);
 run('renderFutureEvents()');assert.match(node('#futureEventsList').innerHTML,/New Year Cup 2027/);
 await run('saveFutureEvent({id:"",expected:futureEventsKey(futureEvents)},{title:"<img src=x>",date:"Feb 2",details:"Line A\\nLine B"})');
 assert.equal(docs.get(cfgPath).futureEvents.length,oldCount+1);
 assert.match(node('#futureEventsList').innerHTML,/&lt;img src=x&gt;/);
 assert.doesNotMatch(node('#futureEventsList').innerHTML,/<img src=x>/);
 await run('saveFutureEvent({id:futureEvents.at(-1).id,expected:futureEventsKey(futureEvents)},null,true)');
 assert.equal(docs.get(cfgPath).futureEvents.length,oldCount);
 c.oldFutureKey=run('futureEventsKey(futureEvents)');
 docs.get(cfgPath).futureEvents[0].title="Edited by another admin";
 await assert.rejects(run('saveFutureEvent({id:eventId,expected:oldFutureKey},{title:"Stale",date:"Jan 3"})'),/changed on another device/);
 run('isAdmin=false;renderFutureEvents()');
 assert.doesNotMatch(node('#futureEventsList').innerHTML,/data-edit-future-event/);
 assert.equal(node('#futureEventAdminTools').hidden,true);
 await assert.rejects(run('saveFutureEvent({id:eventId,expected:oldFutureKey},{title:"Unauthorized",date:"Jan 3"})'),/admin/);
 assert.throws(()=>run('validateFutureEvent({title:"",date:"Jan 3"})'),/Enter a name/);
 assert.equal(run('futureEventsFromConfig({futureEvents:[]}).length'),0);
 console.log("PASS: editable Future Events, default announcements, create/edit/delete, independent config writes, stale and unauthorized edit protection, public HTML escaping.");
 // Dashboard routing and match action visibility (actual app functions, stub DOM).
 run('isAdmin=true;cloudReady=true;selectedCompetitionId="S2_LEAGUE";data=structuredClone(seed);data.events=[];data.fixtures=[{id:"UI1",home:"T1",away:"T2",status:"scheduled",homeScore:null,awayScore:null,lineups:{home:[],away:[]}}];');
 node('#controlMatch').value='UI1';
 const areas=['dashboard','match','competitions','fixtures','teams','broadcast','backup'].map(n=>{const e=node('#area-'+n);e.dataset.adminPanel=n;return e;});
 const panes=['live','lineups','events','more'].map(n=>{const e=node('#pane-'+n);e.dataset.matchPanel=n;return e;});
 const tabs=['live','lineups','events','more'].map(n=>{const e=node('#tab-'+n);e.dataset.matchView=n;return e;});
 c.document.querySelectorAll=sel=>sel==="#admin [data-admin-panel]"?areas:sel==="#admin [data-match-panel]"?panes:sel===".admin-match-tabs [data-match-view]"?tabs:[];
 run('showAdminArea("dashboard",false)');assert.equal(areas[0].hidden,false);assert.ok(areas.slice(1).every(x=>x.hidden));
 run('showAdminArea("match",false)');assert.equal(areas[1].hidden,false);assert.ok(areas.filter((_,i)=>i!==1).every(x=>x.hidden));assert.equal(panes[0].hidden,false);
 assert.equal(node('#startMatchBtn').hidden,false);assert.equal(node('#homeGoalBtn').hidden,true);
 run('showAdminMatchPane("lineups",false)');assert.equal(panes[1].hidden,false);assert.ok(panes.filter((_,i)=>i!==1).every(x=>x.hidden));
 run('data.fixtures[0].status="live";data.fixtures[0].homeScore=0;data.fixtures[0].awayScore=0;renderControlCenter();prepareGoalEvent("T1")');
 assert.equal(run('adminMatchPane'),"events");assert.equal(panes[2].hidden,false);assert.equal(run('pendingGoalTeamId'),"T1");assert.equal(node('#adminCancelQuickGoal').hidden,false);assert.equal(node('#eventMatch').value,"UI1");
 run('showAdminMatchPane("live",false)');assert.equal(run('pendingGoalTeamId'),"");assert.equal(node('#adminCancelQuickGoal').hidden,true);
 // Quick goal submits through the original eventForm handler, saves once, and returns to Live.
 docs.set(p,run('structuredClone(data)'));c.testSnap=snapshot(p);run('rememberServerSnapshot(selectedCompetitionId,testSnap);prepareGoalEvent("T1")');
 node('#eventPlayer').value=run('data.players.find(p=>p.teamId==="T1").id');node('#eventMinute').value="1";
 await listeners.get('#eventForm:submit')({preventDefault(){},target:node('#eventForm')});
 assert.equal(docs.get(p).fixtures[0].homeScore,1);assert.equal(docs.get(p).events.length,1);assert.equal(run('adminMatchPane'),"live");assert.equal(run('pendingGoalTeamId'),"");

 const visibility=run('adminMatchActionVisibility({status:"penalties",homeScore:1,awayScore:1})');assert.ok(Object.values(visibility).every(v=>!v));
 run('data.fixtures[0].status="decision_pending";renderControlCenter();');assert.equal(node('#adminTieBreakShortcut').hidden,false);assert.match(node('#v16MatchTools').innerHTML,/data-match-fold="rules"/);
 run('showAdminArea("broadcast",false)');assert.equal(areas[5].hidden,false);assert.equal(node('#adminBroadcastFixture').value,"UI1");
 run('showAdminArea("competitions",false)');assert.equal(node('#adminCompetitionSelect').value,"S2_LEAGUE");
 run('showAdminArea("dashboard",false)');assert.equal(areas[0].hidden,false);assert.ok(areas.slice(1).every(x=>x.hidden));
 console.log("PASS: dashboard routing, match tabs, status-relevant controls, quick goal routing/cancellation, tie-break shortcut, broadcast fixture selection.");
 console.log("PASS: chronological team form, penalty winner, head-to-head history, logos, completed/past/future/live/postponed broadcast classification.");
 console.log('PASS: actual app startup render (stub DOM); extra time; shootout early win/sudden death; score isolation; stale-write rejection; forfeit standings; backup validation');
}
main().catch(e=>{console.error(e);process.exit(1)});
