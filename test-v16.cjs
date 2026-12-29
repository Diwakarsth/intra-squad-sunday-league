const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),nodes=new Map(),listeners=new Map(),docs=new Map();
function node(id){if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',innerHTML:'',className:'',style:{},dataset:{},options:[],hidden:false,disabled:false,classList:{toggle(){},add(){},remove(){},contains(){return false;}},setAttribute(){},addEventListener(t,f){listeners.set(id+':'+t,f)},querySelector(){return null},querySelectorAll(){return []},replaceChildren(){},append(){},appendChild(){},scrollIntoView(){},focus(){},reset(){}});return nodes.get(id);}
function snapshot(p){return {exists:docs.has(p),metadata:{fromCache:false,hasPendingWrites:false},data:()=>structuredClone(docs.get(p)),ref:ref(p)};}
function collection(p){return {doc:id=>ref(p+'/'+id),orderBy(){return this;},where(){return this;},get:async()=>({docs:[]}),onSnapshot(){return ()=>{};}};}
function ref(p){return {path:p,collection:n=>collection(p+'/'+n),get:async()=>snapshot(p),set:async(v,o)=>docs.set(p,o?.merge?{...docs.get(p),...structuredClone(v)}:structuredClone(v)),update:async v=>docs.set(p,{...docs.get(p),...structuredClone(v)}),onSnapshot(){return ()=>{};}};}
const firestore=()=>({collection,doc:ref,runTransaction:async fn=>{const writes=[];await fn({get:r=>r.get(),set:(r,v,o)=>writes.push(()=>r.set(v,o)),update:(r,v)=>writes.push(()=>r.update(v))});for(const write of writes)await write();}});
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
 console.log('PASS: actual app startup render (stub DOM); extra time; shootout early win/sudden death; score isolation; stale-write rejection; forfeit standings; backup validation');
}
main().catch(e=>{console.error(e);process.exit(1)});
