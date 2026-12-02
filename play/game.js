const el = id => document.getElementById(id);
const world = 'doublemoon';
const fish = 'porcelain-fish';
const rain = 'rain-alley';
const bell = 'petal-bell';
const greenhouse='greenhouse', glass='seed-dome';
const greenhouseFiles={
  'seed-start':'灯种将亮时-v2.png',
  'seed-end':'奶茶认出自己-v1.png',
  'seed-paper':'④ 灯种温室旅行照背面-奶茶的手记.png',
  'seed-home':'⑥-A 奶茶小屋-灯种温室旅行归来后-相纸白边修订.png',
  'seed-glass':'灯种玻璃罩-安静-定稿.png',
  'seed-lit':'灯种玻璃罩-点亮-定稿.png',
};
function assetPath(name){
  return greenhouseFiles[name]?'../Game/灯种温室/'+greenhouseFiles[name]:'assets/'+name+'.png';
}
const energyCap=6, tripCost=2, recoveryMs=5*60*1000;
const stops = {
  [world]: {name:'双月湾', item:fish, front:'background', print:'photo', paper:'paper', slot:'firstPhoto'},
  [rain]: {name:'雨铃花巷', item:bell, front:'rain', print:'rain', paper:'rain-paper', slot:'secondPhoto'},
  [greenhouse]:{name:'灯种温室',item:glass,front:'seed-start',print:'seed-start',paper:'seed-paper',slot:'thirdPhoto'}
};
const gifts={
  [fish]:{name:'双月湾的蓝瓷鱼',image:'fish',place:'摆到窗台',shelf:'firstGift',art:'awayFish',spot:'fishSpot',touchKey:'fishTouched',interact:ringFish,field:'exhibit',value:fish,empty:null,
    memory:'尾尖缺了一小块。轻轻一碰，又听见港口的那两声。',location:'蓝瓷鱼在窗台上。'},
  [bell]:{name:'雨铃花巷的花瓣陶风铃',image:'bell',place:'挂到窗边',shelf:'secondGift',art:'windowBell',spot:'bellSpot',touchKey:'windowBellTouched',interact:ringWindowBell,field:'bellHung',value:true,empty:false,
    memory:'花巷的雨停了，檐下的铃还响着，一声近，一声远。',location:'花瓣陶风铃挂在窗边。'},
  [glass]:{name:'灯种温室的灯种玻璃罩',image:'seed-glass',place:'摆到书架',shelf:'thirdGift',art:'domeArt',spot:'domeSpot',touchKey:'domeTouched',interact:lightDome,field:'domePlaced',value:true,empty:false,
    memory:'在灯种温室，奶茶碰了碰这颗种子，远处的灯也一盏盏亮了。',location:'灯种玻璃罩在左下方的矮书架上。'}
};
let reading=world, inspecting=fish, giftSource='shelf';
function onDisplay(state,gift){return state[gift.field]===gift.value;}
function migrateParcels(state){
  return Object.keys(stops).filter(id=>!state.items.includes(stops[id].item) &&
    (state.parcel===stops[id].item || state.photos.includes(id)));
}
const moonNote=el('note').innerHTML;
function loadProgress(s = {}) {
  const owned = s.owned || s.stage === 'collected';
  const known = owned || s.discovered || s.stage === 'return';
  return {
    stage: s.stage === 'away' && Number.isFinite(s.due) ? 'away' : known || s.photos?.includes(world) ? 'return' : 'home',
    due: s.due ?? null, destination: Object.hasOwn(stops,s.destination)?s.destination:world,
    photos: s.photos ?? (known ? [world] : []),
    unreadPhotos: s.unreadPhotos ?? (s.photos?.includes(world) && !s.shellCueSeen && !owned && !s.items?.includes(fish) ? [world] : []),
    parcel: 'parcel' in s ? s.parcel : (known && !owned ? fish : null),
    items: s.items ?? (owned ? [fish] : []),
    exhibit: s.exhibit === fish ? fish : null,
    bellHung: s.bellHung === true && Boolean(s.items?.includes(bell)),
    domePlaced:s.domePlaced===true && Boolean(s.items?.includes(glass)),
    parcels:s.parcels, hints:s.hints ?? {},
    shellCueSeen: s.shellCueSeen ?? Boolean(owned || s.items?.includes(fish)),
    energy: s.energy ?? energyCap,
    recoverAt: s.recoverAt ?? null
  };
}
const freshTrial = new URLSearchParams(location.search).get('fresh') === '1';
const savedPage = freshTrial && !history.state?.freshTrial ? null : history.state;
const legacy = savedPage?.progress;
let progress = { ...loadProgress(legacy), introDone: Boolean(savedPage?.introDone ?? legacy) };
let db;
let channel;
if (!freshTrial) {
  try { channel = new BroadcastChannel('milktea.house'); } catch {}
}
function validSave(s) {
  return [1,2,3].includes(s?.version) && ['home','away','return'].includes(s.stage) &&
    (s.destination===undefined || Object.hasOwn(stops,s.destination)) &&
    (s.stage !== 'away' || Number.isFinite(s.due)) &&
    ['photos','unreadPhotos','items'].every(k=>Array.isArray(s[k]) && s[k].every(v=>typeof v==='string')) &&
    typeof s.introDone === 'boolean' && typeof s.shellCueSeen === 'boolean' &&
    (s.version===3 ? Array.isArray(s.parcels) : [null,fish,bell].includes(s.parcel)) && [undefined,null,fish].includes(s.exhibit);
}
function openDatabase() {
  return new Promise(resolve=>{
    let request;
    try { request=indexedDB.open('milktea-house',1); } catch { resolve(null); return; }
    request.onupgradeneeded=()=>request.result.createObjectStore('saves');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>resolve(null);
  });
}
// Each tab reads, settles expired travel and applies its action in one transaction.
function applyAction(state, action) {
  const now=Date.now();
  const previousEnergy=state.energy;
  const previousRecovery=state.recoverAt;
  if(!Number.isInteger(state.energy) || state.energy<0 || state.energy>energyCap){
    state.energy=energyCap;
  }
  if(state.energy===energyCap)state.recoverAt=null;
  else {
    if(!Number.isFinite(state.recoverAt))state.recoverAt=now+recoveryMs;
    if(now>=state.recoverAt){
      const points=1+Math.floor((now-state.recoverAt)/recoveryMs);
      state.energy=Math.min(energyCap,state.energy+points);
      state.recoverAt=state.energy===energyCap?null:state.recoverAt+points*recoveryMs;
    }
  }
  const migrating=state.version!==3;
  state.parcels ??= migrateParcels(state);
  state.hints ??= {};
  delete state.parcel;
  state.version=3;
  state.destination ??= world;
  state.exhibit ??= null;
  state.bellHung ??= false;
  state.domePlaced ??= false;
  const station=state.destination;
  let arrival;
  if (state.stage==='away' && Date.now()>=state.due) {
    arrival=state.photos.includes(station)?'revisit':'first';
    if(arrival==='first'){
      state.photos.push(station); state.unreadPhotos.push(station);
      state.parcels.push(station);
    }
    state.stage='return'; state.due=null;
  }
  const recovered=migrating || previousEnergy!==state.energy || previousRecovery!==state.recoverAt;
  return {arrival, changed: Boolean(action?.(state)), recovered};
}
async function transact(action) {
  let state, result, written=false;
  if(db){
    try {
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('saves','readwrite'), store=tx.objectStore('saves');
        const get=store.get('house');
        get.onsuccess=()=>{
          const valid=validSave(get.result);
          state=valid?get.result:structuredClone(progress);
          result=applyAction(state,action);
          written=result.changed || result.recovered || !!result.arrival || (!valid && (state.introDone || !!legacy));
          if(written)store.put(state,'house');
        };
        tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
      });
    } catch { db=null; }
  }
  if(!db){
    state=structuredClone(progress); result=applyAction(state,action); written=false;
  }
  const introChanged=!progress.introDone && state.introDone;
  progress=state;
  try { history.replaceState({...history.state,freshTrial,progress,introDone:progress.introDone},''); } catch {}
  if(written)channel?.postMessage('saved');
  if(result.arrival){
    if(result.arrival==='first' && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      if(el('book').open)el(stops[progress.destination].slot).classList.add('landing');
      else if(!document.querySelector('dialog[open]'))el('library').classList.add('glowing');
    }
    showHint('奶茶从'+stops[progress.destination].name+'回来了。'+(result.arrival==='first'?'相册里多了一张照片。':''));
  }
  render();
  if(introChanged)window.dispatchEvent(new Event('house-intro-complete'));
  return result.changed;
}
const roomHint = el('roomHint');
let hintTimer;
function dismissHint() {
  clearTimeout(hintTimer);
  roomHint.classList.add('leaving');
  hintTimer = setTimeout(() => { roomHint.hidden = true; }, 200);
}
function showHint(text) {
  clearTimeout(hintTimer);
  roomHint.textContent = text;
  roomHint.classList.remove('leaving');
  roomHint.hidden = false;
  hintTimer = setTimeout(dismissHint, 4000);
}
roomHint.onclick = dismissHint;
function nextDestination(state) {
  if(!state.photos.length)return world;
  const stations=Object.keys(stops);
  const undiscovered=stations.filter(station=>!state.photos.includes(station));
  const pool=undiscovered.length?undiscovered:stations;
  return pool[Math.floor(Math.random()*pool.length)];
}
async function depart() {
  await gameReady;
  let insufficient=false;
  const started=await transact(s=>{
    if(s.stage==='away')return false;
    if(s.energy<tripCost){insufficient=true;return false;}
    if(s.energy===energyCap)s.recoverAt=Date.now()+recoveryMs;
    s.energy-=tripCost;
    s.destination=nextDestination(s);
    s.introDone=true; s.stage='away'; s.due=Date.now()+20000;
    return true;
  });
  if(started)showHint(progress.photos.length?'奶茶出门啦。等它的时候，可以翻翻相册。':'奶茶出门啦。它会带回怎样的照片呢？');
  else if(insufficient)openTravelDrawer(false);
}
function arrangeShelf(){
  // photos is appended only on first arrival. An unopened parcel reserves its cell.
  const shelf=el('shelf').querySelector('.object-art');
  const cells=shelf.getElementsByClassName('shelved');
  const arrivals=progress.photos.filter(id=>Object.hasOwn(stops,id));
  arrivals.forEach((station,index)=>{
    const button=el(gifts[stops[station].item].shelf);
    if(cells[index]!==button)shelf.insertBefore(button,cells[index]);
  });
}
function render() {
  arrangeShelf();
  const away = progress.stage === 'away', returned = progress.stage === 'return';
  const seconds = Math.max(0, Math.ceil((progress.due-Date.now())/1000));
  const rooms={[world]:'return-empty',[rain]:'rain-home-clean',[greenhouse]:'seed-home'};
  const roomName=returned?rooms[progress.destination]:progress.stage;
  const src=assetPath(roomName);
  el('room').dataset.asset=roomName;
  if (el('room').getAttribute('src') !== src) el('room').src=src;
  for(const [item,gift] of Object.entries(gifts)){
    el(gift.shelf).hidden=!progress.items.includes(item);
    const visible=onDisplay(progress,gift), spot=el(gift.spot);
    el(gift.art).hidden=spot.hidden=!visible;
    spot.querySelector('span').hidden=!visible || Boolean(progress.hints[gift.touchKey]);
  }
  for(const [station,stop] of Object.entries(stops))el(stop.slot).hidden=!progress.photos.includes(station);
  if(!progress.domePlaced)resetDome();
  else paintDome();
  el('card').classList.toggle('seed-discovered',Boolean(progress.hints.seedTouched));
  el('energyCount').textContent=progress.energy+'/'+energyCap;
  el('energy').title='体力 '+el('energyCount').textContent;
  el('energy').setAttribute('aria-label',el('energy').title);
  if(el('drawer').open)renderTravelDrawer();
  el('action').dataset.stage=away?'away':'home';
  el('action').title=away?'等待奶茶归来':'送奶茶出发';
  el('bag').title=el('action').title;
  el('bag').setAttribute('aria-label',el('action').title);
  el('action').setAttribute('aria-label',away?'归来倒计时 '+seconds+' 秒':el('action').title);
  el('action').disabled=away;
  el('countdown').hidden=!away; el('countdown').textContent=seconds+'秒';
  el('bag').hidden=away; el('spot').hidden=!returned;
  el('emptyAlbumNote').hidden=progress.photos.length>0;
  const unreadPhoto = progress.unreadPhotos.length>0;
  el('library').classList.toggle('unread',unreadPhoto);
  el('library').setAttribute('aria-label',unreadPhoto?'旅行相册，有新照片':'旅行相册');
  const gift=gifts[inspecting], placed=onDisplay(progress,gift);
  el('giftCopy').textContent=gift.memory;
  el('keep').textContent=placed?'收回柜中':giftSource==='parcel'?'先收好':'返回纪念品柜';
  el('place').textContent=placed?'去小屋看看':gift.place;
  el('giftButton').hidden=el('note').hidden || !progress.parcels.includes(reading);
  el('card').classList.toggle('drop-discovered',Boolean(progress.hints.dropTouched));
}
let ctx;
const soundKey = 'milktea.sound';
let soundEnabled = true;
try { soundEnabled = localStorage.getItem(soundKey) !== 'off'; } catch {}
el('sound').checked = soundEnabled;
el('sound').onchange = () => {
  soundEnabled = el('sound').checked;
  try { localStorage.setItem(soundKey,soundEnabled?'on':'off'); } catch {}
  if (!soundEnabled && ctx) ctx.suspend().catch(()=>{});
};
const bgm=el('bgm'), musicSwitch=el('music');
const musicKey='milktea.music';
bgm.volume=.32;
musicSwitch.checked=true;
try { musicSwitch.checked=localStorage.getItem(musicKey)!=='off'; } catch {}
let musicActivated=false;
function syncMusic(){
  if(!musicSwitch.checked || document.hidden){
    bgm.pause();
  }else if(musicActivated && bgm.paused){
    bgm.play().catch(()=>{}); // A later user gesture can unlock playback.
  }
}
function activateMusic(event){
  if(!event.isTrusted || event.target.closest?.('label')?.contains(musicSwitch))return;
  musicActivated=true;
  syncMusic();
}
document.addEventListener('click',activateMusic);
document.addEventListener('keydown',activateMusic);
musicSwitch.onchange=()=>{
  musicActivated=true;
  try { localStorage.setItem(musicKey,musicSwitch.checked?'on':'off'); } catch {}
  syncMusic();
};
document.addEventListener('visibilitychange',syncMusic);
window.addEventListener('pagehide',()=>bgm.pause());
window.addEventListener('pageshow',syncMusic);
function settingsPage(credits) {
  el('prefs').hidden=credits;
  el('credits').hidden=!credits;
  el('settingsTitle').textContent=credits?'故事与制作':'设置';
}
el('settingsOpen').onclick=()=>{settingsPage(false);el('settings').showModal();};
el('settingsClose').onclick=()=>el('settings').close();
el('creditsOpen').onclick=()=>{settingsPage(true);el('prefsBack').focus();};
el('prefsBack').onclick=()=>{settingsPage(false);el('creditsOpen').focus();};
function chime(ceramic=false) {
  if (!soundEnabled) return;
  try {
    ctx ||= new AudioContext();
    ctx.resume().then(() => {
      for (const [delay,hz] of (ceramic?[[0,1047],[.28,1397]]:[[0,1290],[.32,1580]])) {
        const osc = ctx.createOscillator(), gain = ctx.createGain(), start = ctx.currentTime+delay;
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(.0001,start);
        gain.gain.exponentialRampToValueAtTime(ceramic && delay ? .045 : .11,start+.012);
        gain.gain.exponentialRampToValueAtTime(.0001,start+.65);
        osc.connect(gain).connect(ctx.destination); osc.start(start); osc.stop(start+.7);
      }
    }).catch(()=>{});
  } catch {}
}
let photoSource;
let echoTimer;
const shells = [...el('card').querySelectorAll('.hanging')];
const reduceSwing = matchMedia('(prefers-reduced-motion: reduce)');
let shellView = 0;
let nextShellTouch = 0;
let bellMotion;
let bellReadyAt=0;
let windowMotion;
function ringWindowBell(placing=false){
  if(!progress.bellHung)return;
  windowMotion?.cancel();
  chime(true);
  showHint(placing?'风铃挂好了。':'叮……叮。是花巷檐下的铃声。');
  const frames=reduceSwing.matches?[{filter:'brightness(1)'},{filter:'brightness(1.15)'},{filter:'brightness(1)'}]:
    [0,4,-2.5,1.2,-.5,0].map(a=>({transform:'rotate('+a+'deg)'}));
  windowMotion=el('windowBell').animate(frames,{duration:950,easing:'ease-in-out'});
  windowMotion.onfinish=()=>{windowMotion=null;};
}
function ringPhotoBell(demo=false) {
  if(!demo && performance.now()<bellReadyAt)return;
  if(!demo)bellReadyAt=performance.now()+1100;
  bellMotion?.cancel();
  if(!demo)chime(true);
  const target=el('swingBell'), feedbackOnly=reduceSwing.matches;
  el('card').classList.add('ringing');
  const frames=feedbackOnly?[{filter:'brightness(1)'},{filter:'brightness(1.16)'},{filter:'brightness(1)'}]:
    [0,3.4,-2.2,1.4,-.7,0].map(a=>({transform:'rotate('+a+'deg)'}));
  bellMotion=target.animate(frames,{duration:feedbackOnly?380:1050,easing:'ease-in-out'});
  bellMotion.onfinish=()=>el('card').classList.remove('ringing');
}
for(const gift of Object.values(gifts)){
  el(gift.spot).onclick=()=>{
    if(!onDisplay(progress,gift))return;
    touched(gift.touchKey);
    gift.interact();
  };
}
function touched(key){
  if(!progress.hints[key])transact(s=>{if(s.hints[key])return false;s.hints[key]=true;return true;});
}
el('rainBellHit').onclick=e=>{e.stopPropagation();ringPhotoBell();touched('bellTouched');};
el('rainPaw').onclick=()=>{
  if(reading===rain && el('note').hidden){el('card').classList.add('drop-playing');touched('dropTouched');}
};
el('noseGlint').onanimationend=()=>el('card').classList.remove('drop-playing');
function cancelShellMotion() {
  el('card').classList.remove('drop-playing');
  bellMotion?.cancel();
  el('card').classList.remove('ringing');
  shellView++;
  shells.forEach(shell => shell.getAnimations().forEach(animation => animation.cancel()));
}
reduceSwing.addEventListener('change', cancelShellMotion);
function swing(shell, degrees, duration, delay = 0) {
  if (reduceSwing.matches) return;
  const pose = getComputedStyle(shell).transform;
  shell.getAnimations().forEach(animation => animation.cancel());
  shell.animate([
    { transform: pose === 'none' ? 'rotate(0deg)' : pose },
    { transform: `rotate(${degrees}deg)`, offset: .32 },
    { transform: `rotate(${-degrees / 2}deg)`, offset: .69 },
    { transform: 'rotate(0deg)' }
  ], { duration, delay, easing: 'ease-in-out' });
}
async function firstShellSwing(view) {
  const photos = [el('card').querySelector('.print-image'), ...shells];
  try { await Promise.all(photos.map(image => image.decode())); } catch { return; }
  await new Promise(requestAnimationFrame);
  await new Promise(resolve => setTimeout(resolve, 200));
  if (view !== shellView || !el('album').open || !el('note').hidden) return;
  swing(shells[0], -3, 1110);
  swing(shells[1], -2, 1110, 90);
}
function showSide(back) {
  el('card').classList.remove('bell-cue');
  el('card').classList.remove('corner-cue');
  cancelShellMotion();
  clearTimeout(echoTimer);
  el('card').classList.toggle('back',back);
  el('note').hidden=!back;
  el('shell').hidden=back;
  el('echo').textContent='';
  el('turn').setAttribute('aria-label',back?'翻回旅行照':'翻看奶茶的手记');
  el('giftButton').hidden=!back || !progress.parcels.includes(reading);
}
async function openPhoto(source, station=world) {
  let cue=false;
  await transact(s=>{
    if(!s.photos.includes(station))return false;
    const unread=s.unreadPhotos.includes(station);
    cue=station===world?!s.shellCueSeen:station===rain && !s.hints.bellDemo && !s.hints.bellTouched;
    if(station===rain && cue)s.hints.bellDemo=true;
    s.unreadPhotos=s.unreadPhotos.filter(id=>id!==station);
    if(station===world)s.shellCueSeen=true;
    return cue || unread;
  });
  if(!progress.photos.includes(station) || el('album').open)return;
  reading=station;photoSource=source;
  const stop=stops[reading], image=el('card').querySelector('.print-image');
  resetSeedPhoto();
  if(station===greenhouse)prepareSeedArt().catch(()=>{});
  image.src=assetPath(stop.front); image.alt=stop.name+'旅行照';
  el('album').setAttribute('aria-label',image.alt);
  el('card').classList.toggle('rain',reading===rain);
  el('card').classList.toggle('greenhouse',reading===greenhouse);
  el('note').innerHTML=reading===greenhouse?'<p>我只碰了脚边那颗，最里面那颗也亮了。</p><p>玻璃上有个粉鼻头。</p><p>我凑过去，它也凑过来。</p>':reading===world?moonNote:'<p>我在花底下等了好久，爪子都举酸了。</p><p>最后一滴雨往上掉，碰了一下我的鼻子。</p><p>早知道，该把爪子放在花上面。</p>';
  if (el('book').open) el('book').close();
  showSide(false);
  el('album').showModal();
  el('card').classList.add('corner-cue');
  el('turn').focus({preventScroll:true});
  if (cue && reading===world) {
    firstShellSwing(shellView);
  } else if(cue) ringPhotoBell(true);
}
function closePhoto() {
  el('card').classList.remove('corner-cue');
  cancelShellMotion();
  clearTimeout(echoTimer);
  el('echo').textContent='';
  el('album').close();
  if (photoSource==='book') {
    el('book').showModal();
    el(stops[reading].slot).focus();
  } else el('spot').focus();
}
function openGift(item,source='shelf'){
  inspecting=item;giftSource=source;
  const detail=el('giftDialog'), gift=gifts[item];
  detail.querySelector('img').src=assetPath(gift.image);
  detail.querySelector('img').alt=gift.name;
  detail.querySelector('h2').textContent=gift.name;detail.setAttribute('aria-label',gift.name);
  render();detail.showModal();
}
el('action').onclick=el('bag').onclick=async()=>{await gameReady;if(progress.stage!=='away')openTravelDrawer(true);};
el('spot').title='看奶茶的新照片';
el('spot').setAttribute('aria-label',el('spot').title);
el('spot').onclick=()=>openPhoto('room',progress.destination);
for(const [station,stop] of Object.entries(stops))el(stop.slot).onclick=()=>openPhoto('book',station);
el('library').onclick=()=>el('book').showModal();
el('cabinet').onclick=()=>el('shelf').showModal();
for (const {slot} of Object.values(stops)) {
  const stopLanding=()=>el(slot).classList.remove('landing');
  el(slot).onanimationend=stopLanding;
  el('book').addEventListener('close',stopLanding);
}
el('library').onanimationend = () => el('library').classList.remove('glowing');
el('shutBook').onclick=()=>el('book').close();
el('shutShelf').onclick=()=>el('shelf').close();
el('closeAlbum').onclick=closePhoto;
el('album').oncancel=event=>{event.preventDefault();closePhoto();};
function touchShell(index) {
  if (performance.now() < nextShellTouch) return;
  nextShellTouch = performance.now() + 1000;
  shellView++;
  swing(shells[index], index === 0 ? -3 : 3, 720);
  chime(); el('echo').textContent='叮，叮';
  clearTimeout(echoTimer);
  echoTimer=setTimeout(()=>{el('echo').textContent='';},1400);
}
el('shell').onclick=()=>touchShell(0);
el('rightShell').onclick=()=>touchShell(1);
el('turn').onclick=()=>showSide(el('note').hidden);
el('giftButton').onclick=async()=>{
  const station=reading,item=stops[station].item;
  if(!await transact(s=>{
    if(!s.parcels.includes(station))return false;
    if(!s.items.includes(item))s.items.push(item);
    s.parcels=s.parcels.filter(id=>id!==station);return true;
  }))return;
  el('album').close();el('shelf').showModal();openGift(item,'parcel');
};
el('firstGift').onclick=()=>openGift(fish);
el('thirdGift').onclick=()=>openGift(glass);
el('secondGift').onclick=()=>openGift(bell);
el('giftClose').onclick=()=>el('giftDialog').close();
el('keep').onclick=async()=>{
  const gift=gifts[inspecting];
  if(onDisplay(progress,gift))await transact(s=>{s[gift.field]=gift.empty;return true;});
  el('giftDialog').close();
};
el('place').onclick=async()=>{
  const item=inspecting,gift=gifts[item];
  const placed=await transact(s=>{
    if(!s.items.includes(item) || onDisplay(s,gift))return false;
    s[gift.field]=gift.value;return true;
  });
  el('giftDialog').close();el('shelf').close();
  if(placed && item===bell)ringWindowBell(true);
  else showHint(placed && item===fish?'蓝瓷鱼在窗边安顿好了。':gift.location);
};
function ringFish(){
  chime(); showHint('叮，叮。是港口的那两声。');
}
function timeUntil(target){
  const seconds=Math.max(0,Math.ceil((target-Date.now())/1000));
  return Math.floor(seconds/60)+'分'+String(seconds%60).padStart(2,'0')+'秒';
}
function renderTravelDrawer(){
  const choosing=el('drawer').dataset.mode==='travel';
  const ready=progress.energy>=tripCost;
  const canChoose=choosing && ready && progress.stage!=='away';
  el('drawerTitle').textContent=choosing?'送奶茶出门？':ready?'旅行体力':'体力不足';
  const recovery=progress.energy===energyCap?'体力已满':'下一点体力将在 '+timeUntil(progress.recoverAt)+' 后恢复';
  const lines=['当前体力 '+progress.energy+'/'+energyCap+'，本次出游消耗 '+tripCost+' 点'];
  if(!choosing)lines.push(recovery);
  if(!ready){
    const availableAt=progress.recoverAt+(tripCost-progress.energy-1)*recoveryMs;
    lines.push('还需 '+timeUntil(availableAt)+' 才能出发。');
  }
  el('drawerText').textContent=lines.join('\n');
  el('confirmTrip').hidden=!canChoose;
  el('drawerClose').textContent=choosing?'留在小屋':'回小屋';
}
function openTravelDrawer(choosing){
  el('drawer').dataset.mode=choosing?'travel':'info';
  renderTravelDrawer();
  if(!el('drawer').open)el('drawer').showModal();
}
el('energy').onclick=()=>openTravelDrawer(false);
el('confirmTrip').onclick=()=>{if(!el('drawer').open)return;el('drawer').close();depart();};
el('drawerClose').onclick=()=>el('drawer').close();
const gameReady=(freshTrial ? Promise.resolve(null) : openDatabase()).then(database=>{db=database;return transact();});

const syncHouse=()=>gameReady.then(()=>transact());
if(channel)channel.onmessage=syncHouse;
window.addEventListener('pageshow',syncHouse);
window.addEventListener('focus',syncHouse);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncHouse();});
setInterval(()=>{
  const now=Date.now();
  if((progress.stage==='away' && now>=progress.due) || (progress.recoverAt && now>=progress.recoverAt))syncHouse();
  else if(progress.stage==='away')render();
  else if(el('drawer').open)renderTravelDrawer();
},500);







