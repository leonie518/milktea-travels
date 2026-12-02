// Classic scripts carry the original PNG bytes on file://, where canvases drawn
// directly from file URLs can be blocked from exporting by the browser.
const captureSources = new Map();
function registerCaptureImage(name, uri) { captureSources.set(name, uri); }
async function captureAsset(name) {
  let source = assetPath(name);
  if (location.protocol === 'file:') {
    if (!captureSources.has(name)) {
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='assets/capture/'+name+'.js';
        script.onload=()=>{script.remove();resolve();};
        script.onerror=()=>{script.remove();reject(Error(name));};
        document.head.append(script);
      });
    }
    source=captureSources.get(name);
  }
  const image=new Image();
  image.src=source;
  await image.decode();
  return image;
}

// Record layer visibility, geometry and text while the shutter handler is on
// the stack. Only decoding those recorded layers is allowed to be asynchronous.
function freezeShot(view) {
  const art=view==='book'||view==='shelf';
  const room=view==='room';
  const back=view==='album'&&!el('note').hidden;
  const base=room?el('room'):art?el(view).querySelector('.base'):el('card').querySelector('img');
  const name=back?stops[reading].paper:view==='album'?stops[reading].print:base.dataset.asset || base.getAttribute('src').split('/').pop().split('.')[0];
  const frame=base.getBoundingClientRect();
  const width=base.naturalWidth || (room?941:1448);
  const height=base.naturalHeight || (room?1671:1086);
  const sx=width/frame.width, sy=height/frame.height;
  const layers=[{name,x:0,y:0,w:width,h:height}];
  const lines=[];
  let seedFrame=null, dome=null;
  function layer(element,image,extras={}) {
    const r=element.getBoundingClientRect();
    layers.push({name:image,x:(r.x-frame.x)*sx,y:(r.y-frame.y)*sy,w:r.width*sx,h:r.height*sy,...extras});
  }
  function recordText(parent) {
    const walker=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) {
      const node=walker.currentNode;
      const style=getComputedStyle(node.parentElement);
      const range=document.createRange();
      for(let i=0;i<node.length;i++) {
        range.setStart(node,i);range.setEnd(node,i+1);
        const rect=range.getBoundingClientRect();
        lines.push({letter:node.data[i],x:(rect.left-frame.left)*sx,y:(rect.top+rect.height/2-frame.top)*sy,
          font:style.fontWeight+' '+parseFloat(style.fontSize)*sy+'px '+style.fontFamily,color:style.color});
      }
    }
  }
  if(room){
    if(!el('domeArt').hidden)dome={level:domeLevel,paper:paperLevel};
    if(!el('awayFish').hidden)layers.push({name:'fish',x:561,y:247,w:146,h:146*852/1024});
    if(!el('windowBell').hidden)layers.push({name:'bell-window-hanging',x:665,y:155,w:80,h:137});
  } else if(art){
    for(const slot of el(view).querySelectorAll('.object-art button:not([hidden])')){
      const img=slot.querySelector('img');
      layer(img,img.dataset.asset || img.getAttribute('src').split('/').pop().split('.')[0],
        view==='book'?{mask:'corners'}:{shadow:slot.id==='firstGift'});
      recordText(slot);
    }
  } else if(back) recordText(el('note'));
  else if(view==='album' && reading===greenhouse && !el('seedFrame').hidden){
    seedFrame=document.createElement('canvas');seedFrame.width=width;seedFrame.height=height;
    seedFrame.getContext('2d').drawImage(el('seedFrame'),0,0,width,height);
  }
  return {width,height,layers,lines,name,seedFrame,dome};
}

async function printShot({width,height,layers,lines,seedFrame,dome}){
  const images=await Promise.all(layers.map(l=>captureAsset(l.name)));
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d');
  layers.forEach(({x,y,w,h,mask,shadow},i)=>{
    c.save();c.translate(x,y);c.scale(w,h);
    if(mask){
      c.beginPath();
      if(mask==='window') c.rect(.58,.12,.18,.12);
      else {
        const outline=[[.124,0],[.874,0],[1,.168],[1,.828],[.87,1],[.13,1],[0,.828],[0,.168]];
        outline.forEach(([u,v],j)=>j?c.lineTo(u,v):c.moveTo(u,v));
        c.closePath();
      }
      c.clip();
    }
    if(shadow){c.fillStyle='#8a503e55';c.beginPath();c.ellipse(.52,.96,.35,.035,0,0,Math.PI*2);c.fill();}
    c.drawImage(images[i],0,0,1,1);c.restore();
  });
  if(seedFrame)c.drawImage(seedFrame,0,0);
  if(dome){
    const [quiet,lit]=await Promise.all(['seed-glass','seed-lit'].map(captureAsset));
    c.save();c.translate(domeBounds.x,domeBounds.y);drawDome(c,quiet,lit,dome.level,dome.paper);c.restore();
  }
  c.textBaseline='middle';
  for(const t of lines){c.font=t.font;c.fillStyle=t.color;c.fillText(t.letter,t.x,t.y);}
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'));
}

let shotVersion=0,shotUrl='';
function discardShot(){
  ++shotVersion;
  if(shotUrl) URL.revokeObjectURL(shotUrl);
  shotUrl='';el('download').removeAttribute('href');el('snapshot').removeAttribute('src');
}
async function takeShot(event){
  if(el('capture').open)return;
  const view=event.currentTarget.closest('dialog')?.id || 'room';
  const shot=freezeShot(view);
  const version=++shotVersion;
  el('snapshot').hidden=true;el('download').hidden=true;
  el('captureInfo').textContent='正在冲印…';
  el('capture').showModal();
  try{
    const blob=await printShot(shot);
    if(version!==shotVersion||!el('capture').open)return;
    shotUrl=URL.createObjectURL(blob);
    el('snapshot').src=shotUrl;el('snapshot').hidden=false;
    const labels={'seed-home':'温室归来','seed-start':'灯种温室','seed-paper':'灯种温室手记',home:'旅行前',away:'旅行中',return:'旅行归来',paper:'奶茶手记',photo:'双月湾',rain:'雨铃花巷','rain-paper':'雨铃花巷手记','return-empty':'旅行归来','rain-home-clean':'雨铃花巷归来','open-book':'旅行相册','wood-shelf':'纪念品柜'};
    el('download').download='奶茶-'+labels[shot.name]+'-'+Date.now()+'.png';
    el('download').href=shotUrl;el('download').hidden=false;
    el('captureInfo').textContent=matchMedia('(pointer:coarse)').matches?'也可以长按照片保存。':'';
  }catch{
    if(version===shotVersion)el('captureInfo').textContent='照片冲印失败，请返回后重试。';
  }
}
document.querySelectorAll('.camera').forEach(button=>button.onclick=takeShot);
function leavePreview(){
  discardShot();
  el('capture').close();
}
el('captureBack').onclick=leavePreview;
el('capture').oncancel=event=>{event.preventDefault();leavePreview();};


