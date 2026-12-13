'use strict';

const islandAudio = (() => {
  const controls=document.querySelector('#audio-controls');
  const buttons=[...controls.querySelectorAll('button')];
  const preferences={music:true,effects:true};
  for(const key of Object.keys(preferences)) {
    try { preferences[key]=localStorage.getItem('island-audio-'+key)!=='off'; } catch {}
  }
  let context, music, effects, noise, nextBar, bar=0, musicTimer, lastRipple=-Infinity;
  let atmosphere=0;
  let nextWildlife=0;
  const beat=.82;
  const harmony=[
    {bass:48,chord:[60,64,67,71],tune:[76,79,83]},
    {bass:45,chord:[57,60,64,67],tune:[81,79]},
    {bass:41,chord:[57,60,64,67],tune:[76,74,72]},
    {bass:43,chord:[55,62,67,69],tune:[74,79]},
    {bass:52,chord:[55,59,64,67],tune:[83,81,79]},
    {bass:45,chord:[57,60,64,71],tune:[76,79]},
    {bass:41,chord:[57,60,65,67],tune:[81,79,76]},
    {bass:43,chord:[55,60,62,67],tune:[74,72]}
  ];

  function gainTo(node,value) {
    node.gain.setTargetAtTime(value,context.currentTime,.045);
  }

  function note(bus,midi,start,length,volume,tone='sine',attack=.035) {
    const oscillator=context.createOscillator();
    const envelope=context.createGain();
    oscillator.type=tone;
    oscillator.frequency.value=440*2**((midi-69)/12);
    envelope.gain.setValueAtTime(.0001,start);
    envelope.gain.exponentialRampToValueAtTime(volume,start+attack);
    envelope.gain.exponentialRampToValueAtTime(volume*.44,start+attack+(length-attack)*.40);
    envelope.gain.exponentialRampToValueAtTime(.0001,start+length);
    oscillator.connect(envelope).connect(bus);
    oscillator.start(start);
    oscillator.stop(start+length+.025);
  }

  function scheduleMusic() {
    if(context.state!=='running') return;
    nextBar=Math.max(nextBar,context.currentTime+.04);
    while(nextBar<context.currentTime+.3) {
      const {bass,chord,tune}=harmony[bar];
      note(music,bass,nextBar,beat*4.1,.085,'sine',.15);
      note(music,bass+12,nextBar+.06,beat*3.5,.041,'sine',.23);
      const pattern=[0,1,2,3,2,1];
      pattern.forEach((index,i)=>{
        const at=nextBar+(i*.63+.11)*beat;
        note(music,chord[index],at,beat*2.15,.093,'triangle');
        note(music,chord[index]+12,at,beat*.80,.012,'sine');
      });
      tune.forEach((midi,i)=>{
        const at=nextBar+(i*1.14+.54)*beat;
        note(music,midi,at,beat*1.82,.112,'triangle',.055);
        note(music,midi+12,at,beat*.85,.010,'sine',.06);
      });
      bar=(bar+1)%harmony.length;
      nextBar+=beat*4;
    }
  }

  function addSea() {
    const duration=4;
    noise=context.createBuffer(1,context.sampleRate*duration,context.sampleRate);
    const signal=noise.getChannelData(0);
    let previous=0;
    for(let i=0;i<signal.length;i++) {
      previous=(previous+.048*(Math.random()*2-1))/1.048;
      signal[i]=previous*3.85;
    }
    const surf=context.createBufferSource();
    surf.buffer=noise;
    surf.loop=true;
    const lowCut=context.createBiquadFilter();
    lowCut.type='highpass';
    lowCut.frequency.value=680;
    lowCut.Q.value=.65;
    const foam=context.createBiquadFilter();
    foam.type='lowpass';
    foam.frequency.value=3750;
    foam.Q.value=.45;
    const wave=context.createGain();
    wave.gain.value=.16;
    const tide=context.createOscillator();
    tide.setPeriodicWave(context.createPeriodicWave(
      new Float32Array([0,.0,-.29,.14]),new Float32Array([0,.80,.22,-.07])));
    tide.frequency.value=.195;
    const range=context.createGain();
    range.gain.value=.13;
    tide.connect(range).connect(wave.gain);
    surf.connect(lowCut).connect(foam).connect(wave).connect(effects);
    surf.start();
    tide.start();
  }

  function chirp(start,length,from,to,volume,insect) {
    const voice=context.createOscillator();
    const envelope=context.createGain();
    voice.type=insect?'triangle':'sine';
    voice.frequency.setValueAtTime(from,start);
    voice.frequency.exponentialRampToValueAtTime(to,start+length*.37);
    voice.frequency.exponentialRampToValueAtTime(from*.86,start+length);
    envelope.gain.setValueAtTime(.0001,start);
    envelope.gain.exponentialRampToValueAtTime(volume,start+length*.19);
    envelope.gain.exponentialRampToValueAtTime(.0001,start+length);
    voice.connect(envelope).connect(effects);
    voice.start(start);
    voice.stop(start+length+.015);
  }

  function scheduleSound() {
    scheduleMusic();
    if(context.state!=='running' || !preferences.effects || context.currentTime<nextWildlife) return;
    const at=context.currentTime+.035;
    if(atmosphere===2) {
      const carrier=3950+Math.random()*320;
      for(let i=0;i<5;i++) chirp(at+i*.066,.043,carrier,carrier*1.04,.013,true);
      nextWildlife=at+1.6+Math.random()*2.2;
    } else {
      const pitch=1430+Math.random()*420;
      chirp(at,.14,pitch,pitch*1.33,.030,false);
      chirp(at+.19,.12,pitch*1.09,pitch*1.44,.026,false);
      if(Math.random()>.40) chirp(at+.39,.20,pitch*.93,pitch*1.24,.022,false);
      nextWildlife=at+(atmosphere===1?6:3.5)+Math.random()*4.1;
    }
  }

  function setAtmosphere(value) {
    atmosphere=value;
    if(context) nextWildlife=context.currentTime+.18;
  }

  function start() {
    if(!context) {
      const AudioAPI=window.AudioContext||window.webkitAudioContext;
      if(!AudioAPI) return;
      context=new AudioAPI();
      music=context.createGain();
      effects=context.createGain();
      music.gain.value=0;
      effects.gain.value=0;
      const master=context.createDynamicsCompressor();
      music.connect(master);
      effects.connect(master);
      master.connect(context.destination);
      addSea();
      nextBar=context.currentTime+.09;
      nextWildlife=context.currentTime+1.3;
      musicTimer=setInterval(scheduleSound,110);
      context.addEventListener('statechange',()=>{
        if(context.state==='running') scheduleSound();
        if(context.state==='closed') clearInterval(musicTimer);
      });
    }
    context.resume().then(scheduleSound).catch(()=>{});
    update();
  }

  function update() {
    for(const button of buttons) {
      const enabled=preferences[button.dataset.audio];
      button.setAttribute('aria-pressed',String(enabled));
      button.querySelector('span').textContent=enabled?'开':'关';
    }
    if(context) {
      gainTo(music,preferences.music ? .72 : 0);
      gainTo(effects,preferences.effects ? .42 : 0);
    }
  }

  function effect(kind) {
    if(!context || !preferences.effects || context.state!=='running') return;
    const now=context.currentTime;
    if(kind==='docked') {
      [72,76,79].forEach((midi,i)=>note(effects,midi,now+i*.095,.75,.095));
      return;
    }
    if(kind==='caught') {
      note(effects,55,now,.43,.075);
      note(effects,52,now+.13,.54,.058);
      return;
    }
    if(now-lastRipple<.23) return;
    lastRipple=now;
    const splash=context.createBufferSource();
    splash.buffer=noise;
    const filter=context.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.setValueAtTime(1150,now);
    filter.frequency.exponentialRampToValueAtTime(790,now+.18);
    const gain=context.createGain();
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(.15,now+.024);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.22);
    splash.connect(filter).connect(gain).connect(effects);
    splash.start(now,Math.random()*2);
    splash.stop(now+.24);
  }

  for(const button of buttons) {
    button.addEventListener('click',()=>{
      const key=button.dataset.audio;
      preferences[key]=!preferences[key];
      try { localStorage.setItem('island-audio-'+key,preferences[key]?'on':'off'); } catch {}
      if(preferences[key]) start();
      update();
    });
  }
  update();
  return {start,effect,setAtmosphere};
})();
