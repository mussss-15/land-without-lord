// เสียงและเพลง: window.Sound
// Sound.unlock() ต้องเรียกจากการกดของผู้เล่นครั้งแรก แล้วใช้ Sound.sfx('stamp') Sound.music('city') Sound.ambient('rain')
{const base=new URL('../audio/',document.currentScript?.src||location.href).href,LOOP={"battle":36.3636,"boss":36.6667,"city":45.7143,"court":40,"feast":38.0952,"glory":56.8421,"map":48,"sorrow":35.5556,"title":69.0909,"winter":32};
let ctx,gM,gS,cur=null,want=null,amb=null;const buf={},last={},vol={music:.6,sfx:.9,mute:false};
try{Object.assign(vol,JSON.parse(localStorage.getItem('sound')||'{}'))}catch{}
const put=()=>{if(ctx){gM.gain.setTargetAtTime(vol.mute?0:vol.music*vol.music,ctx.currentTime,.05);gS.gain.setTargetAtTime(vol.mute?0:vol.sfx,ctx.currentTime,.02)}try{localStorage.setItem('sound',JSON.stringify(vol))}catch{}};
const load=f=>buf[f]||=fetch(base+f).then(r=>{if(!r.ok)throw Error('โหลดเสียงไม่ได้ '+f);return r.arrayBuffer()}).then(b=>ctx.decodeAudioData(b)).catch(e=>{delete buf[f];throw e});
const play=(b,out,t=0,v=1)=>{const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=v;s.connect(g).connect(out);s.start(t);return{s,g}};
const fade=(c,sec)=>{if(!c)return;clearTimeout(c.tm);c.off=true;for(const n of c.n){n.g.gain.setTargetAtTime(0,ctx.currentTime,sec/3);n.s.stop(ctx.currentTime+sec*1.6)}};
const Sound={LOOP,vol,
 unlock(){if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return false;ctx=new A();gM=ctx.createGain();gS=ctx.createGain();gM.connect(ctx.destination);gS.connect(ctx.destination);gM.gain.value=0;put()}if(ctx.state!=='running')ctx.resume().catch(()=>{});if(want&&!cur)Sound.music(want);return true},
 async sfx(id,{volume=1}={}){if(!ctx||vol.mute)return;const n=performance.now();if(n-(last[id]||0)<45)return;last[id]=n;try{play(await load(`sfx/${id}.mp3`),gS,0,volume)}catch(e){console.warn(e.message)}},
 // เพลงวนไม่มีรอยต่อ: เริ่มรอบใหม่ที่ความยาวจริง ปล่อยหางเสียงรอบเก่าซ้อนไป
 async music(id,{fadeSec=1.2}={}){want=id;if(!ctx)return;if(cur&&cur.id===id)return;fade(cur,fadeSec);cur=null;if(!id)return;const me=cur={id,n:[],off:false};let b;try{b=await load(`music/${id}.mp3`)}catch(e){console.warn(e.message);if(cur===me)cur=null;return}if(me.off)return;const D=LOOP[id]||b.duration;let t=ctx.currentTime+.08;const step=()=>{if(me.off)return;if(t<ctx.currentTime)t=ctx.currentTime+.05;while(t<ctx.currentTime+6){me.n.push(play(b,gM,t));if(me.n.length>3)me.n.shift();t+=D}me.tm=setTimeout(step,2000)};step()},
 async ambient(id,{volume=.5}={}){if(!ctx)return;fade(amb,.6);amb=null;if(!id)return;const me=amb={id,n:[],off:false};try{const b=await load(`sfx/${id}.mp3`);if(me.off)return;const x=play(b,gS,0,volume);x.s.loop=true;x.s.loopStart=.06;x.s.loopEnd=b.duration-.12;me.n.push(x)}catch(e){console.warn(e.message)}},
 set(k,v){vol[k]=v;put()},get playing(){return cur?.id||null},stop(){want=null;fade(cur,.4);cur=null;fade(amb,.4);amb=null}};
document.addEventListener('visibilitychange',()=>{if(!ctx)return;document.hidden?ctx.suspend():ctx.resume().catch(()=>{})});
window.Sound=Sound}
