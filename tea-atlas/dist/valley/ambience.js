import * as THREE from 'three';

export function playTerraceQin() {
  const music=document.createElement('audio');
  music.src=new URL('./yangguan-sandie.mp3',import.meta.url).href;
  music.loop=true;
  music.volume=.48;
  document.body.append(music);
  const events=new AbortController();
  const options={signal:events.signal};
  function play(){
    if(!document.hidden&&music.paused)void music.play().catch(()=>{});
  }
  // A fresh browser visit may need a trusted gesture before audible playback.
  window.addEventListener('pointerup',play,options);
  window.addEventListener('keydown',play,options);
  window.addEventListener('pageshow',play,options);
  window.addEventListener('pagehide',()=>music.pause(),options);
  document.addEventListener('visibilitychange',()=>document.hidden?music.pause():play(),options);
  play();
  return ()=>{
    events.abort();music.pause();music.removeAttribute('src');music.load();music.remove();
  };
}

// Locally synthesized soundscape. Water and canopy are anchored to the valley.
export function valleyAmbience(valley) {
  let ctx,master,brook,spring,leaves,enabled=false,timer,nextBird=0,nextDrop=0;
  const right=new THREE.Vector3(), offset=new THREE.Vector3(), local=new THREE.Vector3();
  function channel(x,y,z) {
    const gain=ctx.createGain(), pan=ctx.createStereoPanner();
    gain.connect(pan).connect(master);
    return {gain,pan,position:new THREE.Vector3(x,y,z)};
  }
  function wash(layer,type,frequency,q) {
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    const buffer=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
    const samples=buffer.getChannelData(0);
    let last=0;
    for(let i=0;i<samples.length;i++){
      const white=Math.random()*2-1;
      last=.965*last+.035*white;
      samples[i]=.65*white+2.2*last;
    }
    source.buffer=buffer;source.loop=true;
    filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;
    source.connect(filter).connect(layer.gain);source.start();
  }
  function note(destination,start,length,from,to,level,type='sine') {
    const osc=ctx.createOscillator(),env=ctx.createGain();
    osc.type=type;osc.frequency.setValueAtTime(from,start);
    osc.frequency.exponentialRampToValueAtTime(to,start+length);
    env.gain.setValueAtTime(.00001,start);
    env.gain.exponentialRampToValueAtTime(level,start+length*.18);
    env.gain.exponentialRampToValueAtTime(.00001,start+length);
    osc.connect(env).connect(destination);osc.start(start);osc.stop(start+length+.01);
    osc.onended=()=>{osc.disconnect();env.disconnect();};
  }
  function mix(layer,level,radius,t) {
    offset.copy(layer.position).sub(valley.camera.position);
    const distance=offset.length();
    const attenuation=1/(1+(distance/radius)**2);
    layer.pan.pan.setTargetAtTime(offset.normalize().dot(right)*.81,t,.21);
    layer.gain.gain.setTargetAtTime(level*attenuation,t,.38);
  }
  function tick(){
    if(!ctx || !enabled || document.hidden)return;
    const t=ctx.currentTime,h=valley.hour??7,weather=valley.weather;
    right.set(1,0,0).applyQuaternion(valley.camera.quaternion);
    valley.workshop.shell.worldToLocal(local.copy(valley.camera.position));
    const inside=Math.abs(local.x)<4.12 && Math.abs(local.z)<3.44;
    master.gain.setTargetAtTime(inside?.205:.45,t,.45);
    mix(brook,.46,16,t);
    mix(spring,.31,10,t);
    const wind=weather==='rain'?.48:weather==='cloudy'?.34:.22;
    mix(leaves,wind*(.72+.19*Math.sin(.44*t)+.13*Math.sin(1.07*t)),23,t);
    if(t>nextDrop){
      const hz=650+Math.random()*880;
      note(spring.gain,t,.045+Math.random()*.07,hz,hz*1.4,.022+Math.random()*.027);
      nextDrop=t+.12+Math.random()*.69;
    }
    if(t>nextBird && h>5 && h<19.2){
      const wet=weather==='rain'||weather==='snow';
      const voice=ctx.createStereoPanner();voice.pan.value=Math.random()*1.5-.75;
      voice.connect(master);
      const base=1750+Math.random()*1200;
      const count=2+Math.floor(Math.random()*3);
      for(let i=0;i<count;i++){
        const when=t+i*.21,peak=base*(1.12+Math.random()*.32),gain=wet?.011:.024;
        note(voice,when,.092,base,peak,gain);
        note(voice,when+.084,.095,peak,base*.86,gain*.8);
      }
      setTimeout(()=>voice.disconnect(),1500);
      const dawn=h<9||h>16;
      nextBird=t+(wet?13:dawn?3:6)+Math.random()*(wet?14:7);
    }
  }
  function visibility(){
    if(!ctx)return;
    if(enabled&&!document.hidden){
      void ctx.resume().then(tick).catch(()=>{});
    }else{
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.value=0;
      void ctx.suspend().catch(()=>{});
    }
  }
  document.addEventListener('visibilitychange',visibility);
  return async function toggle(){
    if(!ctx){
      ctx=new (window.AudioContext??window.webkitAudioContext)();
      master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
      brook=channel(-4,-6,6);spring=channel(-9,-5,2.7);leaves=channel(12,-3,11);
      wash(brook,'lowpass',1250,.55);wash(spring,'bandpass',2350,.86);
      wash(leaves,'bandpass',3400,.69);
    }
    if(!enabled){
      await ctx.resume();enabled=true;nextBird=ctx.currentTime+.8;
      tick();timer=setInterval(tick,180);
    }else{
      enabled=false;clearInterval(timer);visibility();
    }
    return enabled;
  };
}

