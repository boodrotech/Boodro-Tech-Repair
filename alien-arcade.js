/* Boodro Alien Arcade: local-only game, no network calls or repair-form access. */
(() => {
  'use strict';
  if (document.getElementById('ba-arcade')) return;
  const logo = document.querySelector('#app aside > img.logo, .site-nav .brand img');
  if (!logo) return;
  const secret = document.createElement('button');
  secret.type = 'button'; secret.className = 'ba-secret';
  secret.setAttribute('aria-label', 'Open secret alien arcade');
  secret.setAttribute('aria-haspopup', 'dialog');
  document.body.append(secret);
  const modal = document.createElement('dialog'); modal.id = 'ba-arcade';
  modal.setAttribute('aria-labelledby', 'ba-title');
  modal.innerHTML = `<div class="ba-top"><div><p class="ba-kicker">SECRET TRANSMISSION / BOODRO</p><h2 id="ba-title">Earth Tech Rescue</h2></div><button type="button" class="ba-close" aria-label="Close alien arcade">×</button></div>
    <div class="ba-hud"><span>SCORE<strong id="ba-score">0</strong></span><span>HULL<strong id="ba-lives">3 / 3</strong></span><span>TIME<strong id="ba-time">60s</strong></span><span>BEST<strong id="ba-best">0</strong></span></div>
    <canvas width="540" height="500" tabindex="0" aria-label="Alien rescue game. Use left and right arrow keys or A and D to move. Catch gadgets and avoid red space junk."></canvas>
    <div class="ba-bottom"><p class="ba-status" role="status" aria-live="polite">You found the secret hangar. Ready to fix some Earth tech?</p><div class="ba-actions"><button type="button" class="ba-start">Launch mission</button><button type="button" class="ba-pause" disabled>Pause</button></div><p class="ba-help">← → or A / D to fly · Drag on the playfield on phones · P pauses · Esc closes<br>Catch green gadgets. Dodge red junk. Gold batteries restore one hull. Survive 60 seconds.</p></div>`;
  document.body.append(modal);
  const $ = s => modal.querySelector(s), canvas = $('canvas'), ctx = canvas.getContext('2d');
  if (!ctx || typeof modal.showModal !== 'function') { secret.remove(); modal.remove(); return; }
  const W=540,H=500,Y=440, keys=new Set();
  let mode='ready', score=0,lives=3,elapsed=0,spawn=0,player=W/2,aim=null,items=[],sparks=[],frame=0,last=0,invincible=0,combo=0,best=0,returnFocus=null;
  let drag=null;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  try { best=Math.max(0,parseInt(localStorage.getItem('boodro-alien-best-v1'),10)||0); } catch (_) {}
  $('#ba-best').textContent=best;
  const stars=Array.from({length:65},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.6+.4}));
  function positionSecret(){
    const r=logo.getBoundingClientRect();
    secret.hidden=!r.width || !r.height || r.bottom<=0 || r.top>=innerHeight || !!logo.closest('[hidden]');
    if(secret.hidden)return;
    let w=r.width,h=r.height;
    if(getComputedStyle(logo).objectFit==='contain' && logo.naturalWidth){
      const scale=Math.min(w/logo.naturalWidth,h/logo.naturalHeight); w=logo.naturalWidth*scale;h=logo.naturalHeight*scale;
    }
    // Alien head bounds in the existing full Boodro logo artwork.
    secret.style.left=(r.left+(r.width-w)/2+w*.40)+'px';
    secret.style.top=(r.top+(r.height-h)/2+h*.30)+'px';
    secret.style.width=(w*.14)+'px';secret.style.height=(h*.23)+'px';
  }
  new ResizeObserver(positionSecret).observe(logo);
  logo.addEventListener('load',positionSecret);
  window.addEventListener('resize',positionSecret);
  window.addEventListener('scroll',positionSecret,{passive:true});
  const app=document.querySelector('#app');
  if(app)new MutationObserver(()=>{positionSecret();if(app.hidden&&modal.open)modal.close();}).observe(app,{attributes:true,attributeFilter:['hidden']});
  positionSecret();
  function hud(){
    $('#ba-score').textContent=score;$('#ba-lives').textContent=lives+' / 3';
    $('#ba-time').textContent=Math.max(0,Math.ceil(60-elapsed))+'s';$('#ba-best').textContent=best;
  }
  function alien(x,y,s){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.fillStyle='#a7ff52';
    ctx.beginPath();ctx.moveTo(0,19);ctx.bezierCurveTo(-35,0,-24,-29,0,-28);ctx.bezierCurveTo(24,-29,35,0,0,19);ctx.fill();
    ctx.fillStyle='#06241b';for(const flip of [-1,1]){ctx.save();ctx.translate(flip*10,-6);ctx.rotate(flip*-.55);ctx.beginPath();ctx.ellipse(0,0,5,11,0,0,Math.PI*2);ctx.fill();ctx.restore();}ctx.restore();
  }
  function draw(){
    const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#050c19');bg.addColorStop(1,'#10302b');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    for(const s of stars){ctx.fillStyle='#96bbc6';ctx.globalAlpha=.35+s.r*.2;ctx.fillRect(s.x,(s.y+(reduced?0:elapsed*13))%H,s.r,s.r);}ctx.globalAlpha=1;
    ctx.strokeStyle='#64ffc015';ctx.lineWidth=1;for(let x=-400;x<950;x+=80){ctx.beginPath();ctx.moveTo(W/2,320);ctx.lineTo(x,H);ctx.stroke();}for(let y=350;y<H;y+=28){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    for(const item of items){
      ctx.save();ctx.translate(item.x,item.y);ctx.rotate(item.angle);
      ctx.lineWidth=2.5;
      if(item.kind==='junk'){
        ctx.fillStyle='#552c43';ctx.strokeStyle='#ff7c93';ctx.beginPath();for(let n=0;n<7;n++){const a=n*Math.PI*2/7,r=n%2?16:22;const x=Math.cos(a)*r,y=Math.sin(a)*r;n?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(5,5);ctx.moveTo(5,-5);ctx.lineTo(-5,5);ctx.stroke();
      }else if(item.kind==='battery'){
        ctx.fillStyle='#503d13';ctx.strokeStyle='#ffe48b';ctx.fillRect(-12,-18,24,36);ctx.strokeRect(-12,-18,24,36);ctx.fillStyle='#ffe48b';ctx.fillRect(-5,-22,10,4);ctx.font='bold 24px system-ui';ctx.textAlign='center';ctx.fillText('+',0,8);
      }else{
        ctx.strokeStyle='#9eff73';ctx.fillStyle='#133b35';
        if(item.device===0){ctx.fillRect(-12,-21,24,42);ctx.strokeRect(-12,-21,24,42);ctx.fillStyle='#70dfbf';ctx.fillRect(-8,-15,16,24);ctx.fillStyle='#9eff73';ctx.fillRect(-3,14,6,2);}
        else if(item.device===1){ctx.beginPath();ctx.roundRect(-24,-14,48,28,9);ctx.fill();ctx.stroke();ctx.fillStyle='#9eff73';ctx.fillRect(-17,-2,12,4);ctx.fillRect(-13,-6,4,12);ctx.fillRect(10,-5,4,4);ctx.fillRect(16,2,4,4);}
        else{ctx.fillRect(-22,-17,44,29);ctx.strokeRect(-22,-17,44,29);ctx.fillStyle='#70dfbf';ctx.fillRect(-17,-12,34,19);ctx.fillStyle='#9eff73';ctx.fillRect(-27,15,54,4);}
      }ctx.restore();
    }
    for(const p of sparks){ctx.globalAlpha=p.life/.55;ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,3,3);}ctx.globalAlpha=1;
    ctx.save();ctx.translate(player,Y);
    ctx.fillStyle='#7dff6310';ctx.beginPath();ctx.moveTo(-15,10);ctx.lineTo(-36,60);ctx.lineTo(36,60);ctx.lineTo(15,10);ctx.fill();
    ctx.fillStyle=invincible>0?'#ffe48b':'#6de8c3';ctx.beginPath();ctx.ellipse(0,4,38,10,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#2c7668';ctx.beginPath();ctx.ellipse(0,-2,24,18,0,Math.PI,Math.PI*2);ctx.fill();alien(0,-4,.46);
    ctx.fillStyle='#d8ffd0';for(const x of [-24,0,24]){ctx.beginPath();ctx.arc(x,5,3,0,Math.PI*2);ctx.fill();}ctx.restore();
    if(mode!=='playing'){
      ctx.fillStyle='#030c16b8';ctx.fillRect(0,0,W,H);alien(W/2,160,1.8);
      ctx.textAlign='center';ctx.fillStyle='#e8fff1';ctx.font='800 30px system-ui';
      ctx.fillText(mode==='ready'?'WE FIX EARTH TECH':mode==='paused'?'MISSION PAUSED':lives>0?'MISSION COMPLETE':'BACK TO THE HANGAR',W/2,252);
      ctx.fillStyle='#a4cab5';ctx.font='16px system-ui';
      ctx.fillText(mode==='ready'?'60 seconds. One UFO. A whole lot of broken tech.':mode==='paused'?'Take your time. Earth can wait.':'Final score: '+score+'  •  Best: '+best,W/2,286);
      ctx.fillStyle='#9dff78';ctx.font='bold 12px system-ui';ctx.fillText('BOODRO TECH REPAIR / SECRET ARCADE',W/2,335);
    }
  }
  function burst(x,y,color){if(!reduced)for(let i=0;i<10;i++)sparks.push({x,y,vx:(Math.random()-.5)*150,vy:(Math.random()-.5)*150,life:.55,color});}
  function finish(){mode='over';keys.clear();aim=null;drag=null;if(score>best){best=score;try{localStorage.setItem('boodro-alien-best-v1',String(best));}catch(_){}}
    $('.ba-start').disabled=false;$('.ba-start').textContent='Fly again';$('.ba-pause').disabled=true;
    $('.ba-status').textContent=lives>0?'Mission complete! Earth tech rescued. Your best is saved on this browser.':'Hull depleted. Your customers still need a hero—try another flight.';hud();}
  function step(dt){
    elapsed+=dt;invincible=Math.max(0,invincible-dt);
    let direction=(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0);
    if(direction){player+=direction*360*dt;aim=null;}else if(aim!==null)player+=(aim-player)*Math.min(1,dt*18);
    player=clamp(player,40,W-40);spawn-=dt;
    if(spawn<=0){const roll=Math.random();items.push({x:28+Math.random()*(W-56),y:-25,kind:roll<.30?'junk':roll<.35?'battery':'gadget',device:Math.floor(Math.random()*3),angle:(Math.random()-.5)*.35,speed:100+elapsed*2.3+Math.random()*45});spawn=Math.max(.32,.72-elapsed*.005);}
    for(const item of items){item.y+=item.speed*dt;
      if(Math.abs(item.x-player)<40 && Math.abs(item.y-Y)<25){
        item.remove=true;
        if(item.kind==='junk'){if(invincible<=0){lives--;combo=0;invincible=1;burst(player,Y,'#ff7c93');$('.ba-status').textContent='Hull hit! '+lives+' remaining.';}}
        else if(item.kind==='battery'){lives=Math.min(3,lives+1);score+=25;burst(item.x,item.y,'#ffe48b');$('.ba-status').textContent='Power restored. Back to work!';}
        else{combo++;score+=100+(combo>=5?50:0);burst(item.x,item.y,'#9eff73');if(combo===5)$('.ba-status').textContent='Repair streak! Gadgets are now worth 150 points until you miss one.';}
      }else if(item.y>H+30){item.remove=true;if(item.kind==='gadget')combo=0;}
    }
    items=items.filter(i=>!i.remove);
    for(const p of sparks){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;}sparks=sparks.filter(p=>p.life>0);
    if(lives<=0||elapsed>=60)finish();hud();
  }
  function tick(now){if(!modal.open||mode!=='playing'){frame=0;return;}const dt=Math.min(.04,(now-last)/1000||0);last=now;step(dt);draw();frame=mode==='playing'?requestAnimationFrame(tick):0;}
  function loop(){cancelAnimationFrame(frame);last=performance.now();frame=requestAnimationFrame(tick);}
  function pause(){if(mode!=='playing')return;mode='paused';keys.clear();aim=null;drag=null;cancelAnimationFrame(frame);frame=0;$('.ba-pause').textContent='Resume';$('.ba-status').textContent='Paused. Press Resume or P when you’re ready.';draw();}
  function togglePause(){if(mode==='playing')pause();else if(mode==='paused'){mode='playing';$('.ba-pause').textContent='Pause';$('.ba-status').textContent='Catch gadgets. Dodge red space junk.';loop();}}
  secret.addEventListener('click',()=>{returnFocus=document.activeElement;modal.showModal();draw();$('.ba-start').focus();});
  $('.ba-close').addEventListener('click',()=>modal.close());
  modal.addEventListener('close',()=>{cancelAnimationFrame(frame);frame=0;keys.clear();aim=null;drag=null;mode='ready';items=[];sparks=[];$('.ba-start').disabled=false;$('.ba-start').textContent='Launch mission';$('.ba-pause').disabled=true;$('.ba-pause').textContent='Pause';score=0;lives=3;elapsed=0;hud();$('.ba-status').textContent='You found the secret hangar. Ready to fix some Earth tech?';returnFocus?.focus();});
  $('.ba-start').addEventListener('click',()=>{mode='playing';score=0;lives=3;elapsed=0;spawn=.5;player=W/2;items=[];sparks=[];invincible=0;combo=0;keys.clear();aim=null;$('.ba-start').disabled=true;$('.ba-pause').disabled=false;$('.ba-pause').textContent='Pause';$('.ba-status').textContent='Catch gadgets. Dodge red space junk.';canvas.focus();hud();loop();});
  $('.ba-pause').addEventListener('click',togglePause);
  modal.addEventListener('keydown',e=>{const key=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowLeft','ArrowRight','a','d'].includes(key)){e.preventDefault();keys.add(key);}if(key==='p'&&!e.repeat){e.preventDefault();togglePause();}});
  modal.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
  window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  function point(e){const r=canvas.getBoundingClientRect();aim=clamp((e.clientX-r.left)/r.width*W,40,W-40);}
  canvas.addEventListener('pointerdown',e=>{if(mode!=='playing')return;drag=e.pointerId;canvas.setPointerCapture(e.pointerId);point(e);});
  canvas.addEventListener('pointermove',e=>{if(mode==='playing'&&e.pointerId===drag)point(e);});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null;});
})();
