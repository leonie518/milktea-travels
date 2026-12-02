(() => {
  const dialog = el('intro');
  const comic = dialog.querySelector('.comic');
  const narration = [
    '昨晚，奶茶回家时，把爪子搭在你手心里。\n几粒蓝色的沙落了下来。',
    '你和奶茶住了这么久，门外一直是条石板路。',
    '可今天早上，你蹲下来替它扣好旅行包，听见门缝里传来了海浪声。'
  ];
  const descriptions = [
    '左上格，手心接住了奶茶爪边的蓝沙。',
    '上方两格已揭开，门外石板路旁开着绣球花。',
    '三格全部揭开，奶茶戴好旅行包，门缝透进一线暖光。'
  ];
  let panel = 0;
  let replay = false;
  let generation = 0;
  let surfTimer;
  let finalReadyAt = 0;
  const voices = new Set();

  function stopVoices() {
    generation++;
    clearTimeout(surfTimer);
    for (const source of voices) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    voices.clear();
  }
  async function soundDoor() {
    const showSurf = () => {
      comic.querySelector('.surf-word').hidden = false;
    };
    surfTimer = setTimeout(showSurf, 380);
    if (!soundEnabled) return;
    const token = generation;
    try {
      ctx ||= new AudioContext();
      await ctx.resume();
      if (generation !== token || !dialog.open || !soundEnabled) return;
      const start = ctx.currentTime;
      // A short metal click followed by filtered surf, timed on the audio clock.
      const click = ctx.createOscillator();
      click.frequency.setValueAtTime(1760,start);
      click.frequency.exponentialRampToValueAtTime(740,start+.05);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(.065,start);
      clickGain.gain.exponentialRampToValueAtTime(.0001,start+.075);
      click.connect(clickGain).connect(ctx.destination);
      const surf = ctx.createBufferSource();
      const length = 1.15;
      const buffer = ctx.createBuffer(1,Math.ceil(ctx.sampleRate*length),ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
      surf.buffer=buffer;
      const low=ctx.createBiquadFilter();
      low.type='lowpass'; low.frequency.value=1400;
      const swell=ctx.createGain(), tide=start+.38;
      swell.gain.setValueAtTime(.0001,tide);
      swell.gain.linearRampToValueAtTime(.15,tide+.35);
      swell.gain.exponentialRampToValueAtTime(.0001,tide+length);
      surf.connect(low).connect(swell).connect(ctx.destination);
      for(const source of [click,surf]){
        voices.add(source);
        source.onended=()=>{voices.delete(source);source.disconnect();};
      }
      click.start(start); click.stop(start+.08); surf.start(tide);
      clearTimeout(surfTimer);
      surfTimer = setTimeout(showSurf, Math.max(0, (tide - ctx.currentTime) * 1000));
    } catch { stopVoices(); }
  }
  function paint() {
    comic.parentElement.classList.toggle('last', panel === 2);
    comic.dataset.panel=panel+1;
    comic.querySelector('img').alt=descriptions[panel];
    comic.querySelector('.surf-word').hidden=true;
    el('narration').textContent=narration[panel];
    el('folio').textContent=(panel+1)+'/3';
    el('introNext').textContent=panel<2?'继续':replay?'回到小屋':'送奶茶出门';
  }
  function open(isReplay) {
    panel=0; replay=isReplay; paint();
    dialog.showModal();
    el('introNext').focus();
  }
  let finishing=false;
  async function finish(send) {
    if(!dialog.open || finishing || dialog.classList.contains('leaving')) return;
    finishing=true;
    stopVoices();
    if(replay)await transact();
    else await transact(s=>{s.introDone=true;return true;});
    finishing=false;
    dialog.close();
    if(send && !replay)openTravelDrawer(true);
    render();
  }
  el('introNext').onclick=()=>{
    if(!dialog.open) return;
    if(panel===2){if(performance.now() >= finalReadyAt) finish(!replay);return;}
    panel++;paint();
    if(panel===2) {
      finalReadyAt = performance.now() + 350;
      soundDoor();
    }
  };
  el('introSkip').onclick=()=>finish(false);
  dialog.querySelector('.intro-strip').onclick = event => {
    if (panel < 2 && !event.target.closest('button')) el('introNext').click();
  };
  dialog.oncancel=e=>{e.preventDefault();finish(false);};
  window.addEventListener('pagehide',stopVoices);
  el('replayIntro').onclick=()=>{el('settings').close();open(true);};
  window.addEventListener('house-intro-complete',()=>{
    if(dialog.open && !replay && !finishing){stopVoices();dialog.close();}
  });
  gameReady.then(()=>{if(!progress.introDone) open(false);});
})();
