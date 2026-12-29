/* Per-fixture public broadcast settings, isolated from match records. No stream keys. */
const B = id => document.getElementById(id);
const broadcastStates = {scheduled:'Watch Upcoming Stream',live:'Watch Live',replay:'Watch Replay'};
let broadcastRecords = new Map(), broadcastUnsubscribe, broadcastCompetition='', broadcastReady=false;
let broadcastPlaying='', broadcastEditKey='', broadcastDirty=false, broadcastSaving=false;
function youtubeVideoId(input){
  const v=String(input||'').trim();
  if(/^[\w-]{11}$/.test(v))return v;
  try{
    const u=new URL(v);
    if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
    let id='';
    if(u.hostname==='youtu.be')id=u.pathname.split('/')[1];
    else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)){
      const parts=u.pathname.split('/');
      id=u.pathname==='/watch'?u.searchParams.get('v'):['live','embed','shorts'].includes(parts[1])?parts[2]:'';
    }
    return /^[\w-]{11}$/.test(id||'')?id:'';
  }catch{return ''}
}
function broadcastRecord(f){
  if(broadcastCompetition!==selectedCompetitionId)return null;
  const r=broadcastRecords.get(String(f?.id));
  return r && /^[\w-]{11}$/.test(r.videoId||'') && Object.hasOwn(broadcastStates,r.status)?r:null;
}
// Presentation status is derived without changing the saved YouTube record.
function broadcastPresentationStatus(f, saved, now=new Date()){
  const status=normalizedStatus(f);
  if(status==="finished"||saved==="replay")return "replay";
  if(["cancelled","postponed","abandoned"].includes(status))return "past";
  const date=toDateInputValue(f?.date||""),time=toTimeInputValue(f?.time||"");
  // Fixtures are scheduled in league local time, not the viewer's time zone.
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now).map(x=>[x.type,x.value]));
  const today=parts.year+"-"+parts.month+"-"+parts.day;
  const localNow=today+"T"+parts.hour+":"+parts.minute;
  const future=Boolean(date&&(date>today||(date===today&&time&&date+"T"+time>=localNow)));
  if(saved==="live"&&(["live","paused","halftime"].includes(status)||status==="scheduled"&&date===today))return "live";
  if(saved==="scheduled"&&status==="scheduled"&&future)return "scheduled";
  return "past";
}
const broadcastPublicLabels={...broadcastStates,past:"View linked broadcast"};
function publicBroadcastRecord(f){const r=broadcastRecord(f);return r?{...r,status:broadcastPresentationStatus(f,r.status)}:null;}
function overlayUrl(cid, fid){
  const u=new URL('scoreboard.html',location.href);
  u.searchParams.set('competition',cid);u.searchParams.set('fixture',fid);return u.href;
}
function broadcastCollection(cid){return competitionDocRef(cid).collection('broadcasts')}
function startBroadcasts(cid){
  if(broadcastCompetition===cid && broadcastUnsubscribe)return;
  broadcastUnsubscribe?.();
  broadcastCompetition=cid;broadcastReady=false;broadcastRecords=new Map();broadcastPlaying='';
  broadcastEditKey='';broadcastDirty=false;
  B('tvPlayer')?.replaceChildren();
  broadcastUnsubscribe=broadcastCollection(cid).onSnapshot(snap=>{
    if(cid!==broadcastCompetition)return;
    broadcastReady=true;
    broadcastRecords=new Map(snap.docs.map(d=>[d.data().fixtureId,d.data()]));
    render();
  },()=>{
    if(cid!==broadcastCompetition)return;
    broadcastReady=false;broadcastRecords.clear();render();
  });
}
function broadcastButton(f){
  const r=publicBroadcastRecord(f);return r?'<button type="button" class="btn broadcast-watch" data-watch-fixture="'+escapeHtml(f.id)+'">'+broadcastPublicLabels[r.status]+'</button>':'';
}
function renderBroadcastAdmin(){
  const f=selectedControlMatch(), key=f?selectedCompetitionId+'|'+f.id:'';
  const panel=B('broadcastAdmin');if(!panel)return;
  panel.hidden=!isAdmin;
  if(!f||!broadcastReady||!cloudReady||!isAdmin){
    B('broadcastSave').disabled=true;B('broadcastRemove').disabled=true;B('broadcastCopyOverlay').disabled=true;
    if(!f){broadcastEditKey='';broadcastDirty=false;B('broadcastUrl').value='';B('broadcastOverlay').value='';}
    B('broadcastMessage').textContent=!f?'Select a fixture.':!broadcastReady?'Broadcast settings unavailable or loading.':'Waiting for match data.';
    return;
  }
  const r=broadcastRecord(f);
  if(key!==broadcastEditKey||!broadcastDirty){
    broadcastEditKey=key;broadcastDirty=false;
    B('broadcastUrl').value=r?'https://www.youtube.com/watch?v='+r.videoId:'';
    B('broadcastStatus').value=r?.status||'scheduled';
    B('broadcastMessage').textContent=r?'Saved for this fixture.':'No video linked yet.';
  }
  B('broadcastOverlay').value=overlayUrl(selectedCompetitionId,String(f.id));
  B('broadcastSave').disabled=broadcastSaving;B('broadcastRemove').disabled=broadcastSaving||!r;B('broadcastCopyOverlay').disabled=false;
}
async function saveBroadcast(remove=false){
  if(!isAdmin||window.ISSL_READ_ONLY||!cloudReady||!broadcastReady||broadcastSaving)return;
  const f=selectedControlMatch();if(!f)return;
  const cid=selectedCompetitionId,id=String(f.id),key=cid+'|'+id;
  if(key!==broadcastEditKey)return;
  const videoId=youtubeVideoId(B('broadcastUrl').value),status=B('broadcastStatus').value;
  if(!remove&&(!videoId||!Object.hasOwn(broadcastStates,status))){
    B('broadcastMessage').textContent='Enter a valid YouTube viewing link, not a stream key or RTMP URL.';return;
  }
  if(remove&&!confirm('Remove only the linked video from this fixture? The YouTube recording will not be deleted.'))return;
  broadcastSaving=true;B('broadcastSave').disabled=true;B('broadcastRemove').disabled=true;
  try{
    const ref=broadcastCollection(cid).doc(encodeURIComponent(id));
    if(remove)await ref.delete();
    else await ref.set({fixtureId:id,videoId,status,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
    if(key===broadcastEditKey){broadcastDirty=false;B('broadcastMessage').textContent=remove?'Video link removed.':'Broadcast settings saved.';}
  }catch(e){if(key===broadcastEditKey)B('broadcastMessage').textContent='Unable to save: '+e.message}
  finally{broadcastSaving=false;renderBroadcastAdmin();}
}
// Display-only: status is the admin's saved broadcast status, not the match clock.
function renderHomeBroadcast(f){
  const panel=B('homeBroadcast'), button=B('homeBroadcastButton');
  const record=f&&publicBroadcastRecord(f);
  panel.hidden=!record;
  if(!record){
    delete button.dataset.watchFixture;
    delete button.dataset.broadcastStatus;
    B('homeBroadcastTitle').textContent='';
    B('homeBroadcastTeams').textContent='';
    B('homeBroadcastDetails').textContent='';
    return;
  }
  button.dataset.watchFixture=String(f.id);
  button.dataset.broadcastStatus=record.status;
  B('homeBroadcastTitle').textContent={
    live:'● WATCH LIVE',
    scheduled:'▶ Upcoming Live Stream',
    replay:'▶ Watch Match Replays'
  }[record.status];
  B('homeBroadcastTeams').textContent=teamName(f.home)+' vs '+teamName(f.away);
  B('homeBroadcastDetails').textContent=[
    f.date,f.time,record.status==='replay'?'Latest linked replay':''
  ].filter(Boolean).join(' • ');
}
function renderBroadcastTV(){
  const list=B('tvList');if(!list)return;
  const linked=sortedFixtures().filter(f=>broadcastRecord(f));
  const rank={live:0,scheduled:1,replay:2,past:3};
  linked.sort((a,b)=>rank[publicBroadcastRecord(a).status]-rank[publicBroadcastRecord(b).status]||(["replay","past"].includes(publicBroadcastRecord(a).status)?fixtureChronologicalTime(b)-fixtureChronologicalTime(a):fixtureChronologicalTime(a)-fixtureChronologicalTime(b)));
  B('tvCompetition').textContent=competitionShortLabel();
  list.innerHTML=linked.map(f=>{
    const r=publicBroadcastRecord(f);
    return '<article class="tv-item"><div><strong>'+escapeHtml(teamName(f.home))+' vs '+escapeHtml(teamName(f.away))+'</strong><div class="muted">'+escapeHtml([f.date,f.time].filter(Boolean).join(' · '))+'</div></div>'+broadcastButton(f)+'</article>';
  }).join('')||'<p class="muted">'+(broadcastReady?'No broadcasts linked in this competition.':'Loading broadcasts…')+'</p>';
  renderHomeBroadcast(linked.find(f=>["live","scheduled"].includes(publicBroadcastRecord(f).status)));
  const current=linked.find(f=>String(f.id)===broadcastPlaying);
  if(!current){broadcastPlaying='';B('tvPlayer').replaceChildren();return;}
  const r=broadcastRecord(current), player=B('tvPlayer');
  if(player.dataset.video!==r.videoId||!player.querySelector('iframe')){
    player.replaceChildren();
    const title=document.createElement('h3');title.id='tvPlayerTitle';player.append(title);
    const frame=document.createElement('iframe');frame.src='https://www.youtube-nocookie.com/embed/'+r.videoId;frame.title='YouTube match broadcast';frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';player.append(frame);
    const link=document.createElement('a');link.href='https://www.youtube.com/watch?v='+r.videoId;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open on YouTube';player.append(link);player.dataset.video=r.videoId;
  }
  B('tvPlayerTitle').textContent=teamName(current.home)+' vs '+teamName(current.away);
}
function initBroadcastUI(){
  for(const id of ['broadcastUrl','broadcastStatus'])B(id).addEventListener('input',()=>{broadcastDirty=true});
  B('broadcastSave').addEventListener('click',()=>saveBroadcast());
  B('broadcastRemove').addEventListener('click',()=>saveBroadcast(true));
  B('broadcastCopyOverlay').addEventListener('click',async()=>{
    const input=B('broadcastOverlay');try{await navigator.clipboard.writeText(input.value);B('broadcastMessage').textContent='Scoreboard URL copied.'}catch{input.select();B('broadcastMessage').textContent='Copy the selected URL manually.'}
  });
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-watch-fixture]');if(!btn)return;
    const f=data.fixtures.find(x=>String(x.id)===btn.dataset.watchFixture);if(!broadcastRecord(f))return;
    broadcastPlaying=String(f.id);activateTab('live-tv');renderBroadcastTV();B('tvPlayer').scrollIntoView({block:'start',behavior:'smooth'});
  });
}
