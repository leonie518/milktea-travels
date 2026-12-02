// The photographs share a 520 × 390 composition. Paint at the original PNG resolution.
const seedDuration=1780;
let seedArt, seedRun=0, seedRequest=0, seedPlaying=false;
function easeLight(value){
  const n=Math.min(1,Math.max(0,value));
  return n*n*(3-2*n);
}
function seedPatch(image,x,y,rx,ry,delay){
  const tile=document.createElement('canvas');
  tile.width=Math.ceil(rx*2*1448/520);tile.height=Math.ceil(ry*2*1086/390);
  const c=tile.getContext('2d');
  c.scale(tile.width/2,tile.height/2);
  c.drawImage(image,(x-rx)*1448/520,(y-ry)*1086/390,2*rx*1448/520,2*ry*1086/390,0,0,2,2);
  c.globalCompositeOperation='destination-in';
  const feather=c.createRadialGradient(1,1,.65,1,1,1);
  feather.addColorStop(0,'white');feather.addColorStop(1,'transparent');
  c.fillStyle=feather;c.fillRect(0,0,2,2);
  return {tile,x:x-rx,y:y-ry,w:2*rx,h:2*ry,delay};
}
function prepareSeedArt(){
  if(!seedArt)seedArt=Promise.all(['seed-start','seed-end'].map(captureAsset)).then(([start,end])=>({
    start,end,patches:[
      seedPatch(end,259,326,40,23,-155),seedPatch(end,250,295,23,14,80),
      seedPatch(end,433,83,32,35,290),seedPatch(end,367,115,23,26,530),
      seedPatch(end,335,148,18,20,750),seedPatch(end,308,177,17,18,1050)
    ]
  })).catch(error=>{seedArt=null;throw error;});
  return seedArt;
}
function paintSeedFrame(art,time){
  const canvas=el('seedFrame'), c=canvas.getContext('2d');
  c.save();c.scale(canvas.width/520,canvas.height/390);
  if(time<1370){
    c.drawImage(art.start,0,0,520,390);
    for(const p of art.patches){
      c.globalAlpha=easeLight((time-p.delay)/260);
      c.drawImage(p.tile,p.x,p.y,p.w,p.h);
    }
  }else{
    // Switch the whole pose together. Hold only the glass inside its frame.
    c.drawImage(art.end,0,0,520,390);
    c.globalAlpha=1-easeLight((time-1470)/310);
    c.beginPath();c.moveTo(355,278);c.lineTo(415,162);c.lineTo(500,151);c.lineTo(432,294);
    c.closePath();c.clip();c.drawImage(art.start,0,0,520,390);
  }
  c.restore();canvas.hidden=false;
}
function resetSeedPhoto(){
  seedRun++;cancelAnimationFrame(seedRequest);seedPlaying=false;
  el('seedFrame').hidden=true;el('card').classList.remove('seed-triggered');
}
document.getElementById('seedHit').onclick=async()=>{
  if(seedPlaying)return;
  seedPlaying=true;
  el('card').classList.add('seed-triggered');
  const run=seedRun;
  try{
    const art=await prepareSeedArt();
    if(run!==seedRun)return;
    if(!el('album').open || !el('note').hidden){resetSeedPhoto();return;}
    const begin=performance.now();
    function frame(now){
      if(run!==seedRun)return;
      const elapsed=reduceSwing.matches?seedDuration:now-begin;
      paintSeedFrame(art,elapsed);
      if(elapsed<seedDuration)seedRequest=requestAnimationFrame(frame);
    }
    frame(begin);
    // Let the first illuminated frame reach the screen before marking discovery.
    requestAnimationFrame(()=>{
      if(run===seedRun && el('album').open && el('note').hidden)touched('seedTouched');
    });
  }catch{if(run===seedRun){resetSeedPhoto();showHint('照片还在冲印，请再碰一次灯种。');}}
};
document.getElementById('album').addEventListener('close',resetSeedPhoto);

// Scene coordinates follow the 941 × 1671 return illustration.
const domeBounds={x:190,y:1087,w:215,h:170};
let domeRequest=0,domeLevel=0,paperLevel=0;
function lightMapFold(c,paper){
  // The fold passes behind the left side of the glass, above the wooden base.
  c.save();c.globalAlpha=paper;
  c.beginPath();c.moveTo(22,37);c.quadraticCurveTo(37,35,51,38);
  c.quadraticCurveTo(69,41,87,36);c.lineTo(131,70);c.lineTo(133,121);
  c.lineTo(75,128);c.lineTo(65,128);c.quadraticCurveTo(69,114,64,103);
  c.quadraticCurveTo(74,99,68,91);c.quadraticCurveTo(61,82,52,90);
  c.quadraticCurveTo(43,85,29,85);c.closePath();c.clip();
  // Follow the exposed diagonal above the compass hinge, back towards the shell.
  c.translate(88,97);c.rotate(.79);c.scale(1,.46);
  const gold=c.createRadialGradient(0,0,0,0,0,58);
  gold.addColorStop(0,'rgba(255,222,151,.64)');
  gold.addColorStop(.48,'rgba(255,219,145,.62)');
  gold.addColorStop(.80,'rgba(255,229,172,.26)');
  gold.addColorStop(1,'rgba(255,235,190,0)');
  c.fillStyle=gold;c.fillRect(-58,-58,116,116);c.restore();
}
function drawDome(c,quiet,lit,level,paper){
  if(paper>0)lightMapFold(c,paper);
  c.save();c.translate(45,0);
  c.save();
  c.scale(1,.24);
  const shadow=c.createRadialGradient(84,608,0,84,608,62);
  shadow.addColorStop(0,'rgba(109,71,42,.37)');shadow.addColorStop(1,'rgba(109,71,42,0)');
  c.fillStyle=shadow;c.fillRect(20,546,128,124);c.restore();
  // Keep the glass transparent. Only the seed and its glow change on the lit drawing.
  c.drawImage(quiet,22,21,126,135);
  if(level>0){
    c.save();c.globalAlpha=level;c.beginPath();c.ellipse(85,108,52,31,0,0,Math.PI*2);c.clip();
    c.drawImage(lit,22,21,126,135);c.restore();
    c.save();c.globalAlpha=level;
    const seam=c.createRadialGradient(85,106,1,85,106,15);
    seam.addColorStop(0,'rgba(255,249,190,.94)');seam.addColorStop(.48,'rgba(255,225,128,.64)');
    seam.addColorStop(1,'rgba(255,218,111,0)');
    c.fillStyle=seam;c.fillRect(70,91,30,30);c.restore();
    c.save();c.globalAlpha=easeLight((level-.4)/.6);
    const rim=c.createLinearGradient(61,0,98,0);
    rim.addColorStop(0,'transparent');rim.addColorStop(.56,'rgba(255,229,159,.55)');rim.addColorStop(1,'transparent');
    c.strokeStyle=rim;c.lineWidth=1.5;c.beginPath();c.moveTo(61,130);
    c.quadraticCurveTo(80,132,98,130);c.stroke();c.restore();
  }
  c.restore();
}
function paintDome(){
  const quiet=el('domeQuiet'),lit=el('domeLit');
  if(!quiet.naturalWidth)return;
  const c=el('domeFrame').getContext('2d');
  c.clearRect(0,0,domeBounds.w,domeBounds.h);
  drawDome(c,quiet,lit,lit.naturalWidth?domeLevel:0,paperLevel);
}
document.getElementById('domeQuiet').onload=paintDome;
document.getElementById('domeLit').onload=paintDome;
function resetDome(){
  cancelAnimationFrame(domeRequest);domeRequest=0;domeLevel=paperLevel=0;
}
function lightDome(){
  const locationHint='亮了。像温室里爪边的那一颗。';
  if(domeRequest){
    if(paperLevel>=.35)showHint(locationHint);
    return;
  }
  const begin=performance.now();
  let locationShown=false;
  function frame(now){
    const t=now-begin, fade=1-easeLight((t-1650)/1000);
    domeLevel=easeLight(t/320)*fade;paperLevel=easeLight((t-250)/450)*fade;
    paintDome();
    if(!locationShown && paperLevel>=.35){
      showHint(locationHint);locationShown=true;
    }
    domeRequest=t<2650?requestAnimationFrame(frame):0;
  }
  frame(begin);
}
