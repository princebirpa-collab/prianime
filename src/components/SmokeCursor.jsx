import { useEffect, useState } from 'react';

const POINTER_ICON = (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M13.97 15.76a3 3 0 0 1 1.8-1.8l5.71-2.08a1 1 0 0 0-.1-1.8l-17-7a1 1 0 0 0-1.3 1.3l7 17a1 1 0 0 0 1.86-.04z"/>
  </svg>
);

export default function SmokeCursor() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed', inset: '0', width: '100vw', height: '100vh',
      pointerEvents: 'none', zIndex: '9998'
    });
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) { canvas.remove(); return; }

    const dot = document.createElement('div');
    const ring = document.createElement('div');
    dot.className = 'pri-smoke-cursor-dot';
    ring.className = 'pri-smoke-cursor-ring';
    const cursorStyle = document.createElement('style');
    cursorStyle.textContent = `.pri-smoke-cursor-dot{position:fixed;left:0;top:0;width:9px;height:9px;border-radius:50%;pointer-events:none;z-index:9999;background:radial-gradient(circle,#fff 0%,#ffe0c2 35%,#d0a839 70%,transparent 100%);box-shadow:0 0 12px #d0a839,0 0 24px rgba(229,67,94,.45)}.pri-smoke-cursor-ring{position:fixed;left:0;top:0;width:34px;height:34px;border-radius:50%;pointer-events:none;z-index:9999;border:1px solid rgba(255,224,194,.58);background:rgba(208,168,57,.055);box-shadow:inset 0 0 12px rgba(208,168,57,.12),0 0 18px rgba(229,67,94,.16);backdrop-filter:blur(3px);transition:width .18s,height .18s,border-color .18s}.pri-smoke-cursor-ring.hovering{width:48px;height:48px;border-color:rgba(229,67,94,.8);box-shadow:inset 0 0 16px rgba(229,67,94,.18),0 0 22px rgba(229,67,94,.3)}@media(prefers-reduced-motion:reduce){.pri-smoke-cursor-dot,.pri-smoke-cursor-ring{display:none!important}}`;
    document.head.appendChild(cursorStyle);
    document.body.append(dot, ring);

    const colors = [[255,45,111],[123,92,255],[34,211,238],[255,255,255]];
    const sprites = colors.map(([r,green,b]) => {
      const s = document.createElement('canvas'); s.width = s.height = 128;
      const c = s.getContext('2d');
      const gradient = c.createRadialGradient(64,64,0,64,64,64);
      gradient.addColorStop(0, `rgba(${r},${green},${b},.85)`);
      gradient.addColorStop(.3, `rgba(${r},${green},${b},.4)`);
      gradient.addColorStop(.7, `rgba(${r},${green},${b},.08)`);
      gradient.addColorStop(1, `rgba(${r},${green},${b},0)`);
      c.fillStyle = gradient; c.fillRect(0,0,128,128); return s;
    });
    let w=0,h=0,dpr=1,raf=0,last=performance.now();
    const particles=[];
    const pointer={x:-100,y:-100,px:-100,py:-100};
    const dotPos={x:-100,y:-100},ringPos={x:-100,y:-100};
    const resize=()=>{dpr=Math.min(devicePixelRatio||1,2);w=innerWidth;h=innerHeight;canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);};
    resize(); window.addEventListener('resize',resize);
    const spawn=(x,y,vx,vy,color,size,life)=>{if(particles.length>125)particles.shift();particles.push({x,y,vx,vy,life:0,maxLife:life,color,size,rot:Math.random()*6.28,vr:(Math.random()-.5)*.02});};
    const move=e=>{pointer.px=pointer.x;pointer.py=pointer.y;pointer.x=e.clientX;pointer.y=e.clientY;const dx=pointer.x-pointer.px,dy=pointer.y-pointer.py,speed=Math.min(Math.hypot(dx,dy),60);if(speed<.5)return;for(let i=0;i<Math.min(3,1+Math.floor(speed/14));i++){const t=i/3;spawn(pointer.x-dx*t+(Math.random()-.5)*8,pointer.y-dy*t+(Math.random()-.5)*8,-dx*.035,-dy*.035,Math.random()<.2?3:Math.floor(Math.random()*3),18+Math.random()*24+speed*.2,800+Math.random()*500);}};
    const down=e=>{for(let i=0;i<12;i++){const a=i/12*6.28,sp=1+Math.random()*2;spawn(e.clientX,e.clientY,Math.cos(a)*sp,Math.sin(a)*sp,i%3,16+Math.random()*20,600+Math.random()*400);}};
    const hoverIn=e=>{if(e.target.closest('a,button,input,.anime-card,.genre'))ring.classList.add('hovering');};const hoverOut=e=>{if(e.target.closest('a,button,input,.anime-card,.genre'))ring.classList.remove('hovering');};window.addEventListener('pointermove',move,{passive:true});window.addEventListener('pointerdown',down,{passive:true});document.addEventListener('pointerover',hoverIn);document.addEventListener('pointerout',hoverOut);
    const frame=now=>{const dt=Math.min(now-last,40);last=now;ctx.globalCompositeOperation='source-over';ctx.fillStyle='rgba(0,0,0,.15)';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='lighter';for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life+=dt;if(p.life>=p.maxLife){particles.splice(i,1);continue;}p.x+=p.vx*dt*.06;p.y+=p.vy*dt*.06;p.vx*=.985;p.vy=p.vy*.985-.001*dt;p.rot+=p.vr*dt*.06;const t=p.life/p.maxLife,size=p.size*(1+t*1.8);ctx.save();ctx.globalAlpha=Math.pow(1-t,1.5)*.8;ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.drawImage(sprites[p.color],-size/2,-size/2,size,size);ctx.restore();}dotPos.x+=(pointer.x-dotPos.x)*.55;dotPos.y+=(pointer.y-dotPos.y)*.55;ringPos.x+=(pointer.x-ringPos.x)*.16;ringPos.y+=(pointer.y-ringPos.y)*.16;dot.style.transform=`translate3d(${dotPos.x}px,${dotPos.y}px,0) translate(-50%,-50%)`;ring.style.transform=`translate3d(${ringPos.x}px,${ringPos.y}px,0) translate(-50%,-50%)`;raf=requestAnimationFrame(frame);};
    raf=requestAnimationFrame(frame);
    return ()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',resize);window.removeEventListener('pointermove',move);window.removeEventListener('pointerdown',down);document.removeEventListener('pointerover',hoverIn);document.removeEventListener('pointerout',hoverOut);canvas.remove();dot.remove();ring.remove();cursorStyle.remove();};
  }, [active]);

  return <button type="button" onClick={() => setActive(v => !v)} aria-label={active ? 'Turn smoke cursor off' : 'Turn smoke cursor on'} title={active ? 'Smoke cursor: ON — tap to turn off' : 'Smoke cursor: OFF — tap to turn on'} style={{position:'fixed',right:16,bottom:'calc(24px + env(safe-area-inset-bottom))',zIndex:10000,width:48,height:48,borderRadius:12,border:'1px solid rgba(255,224,194,.36)',background:'linear-gradient(135deg,rgba(20,18,24,.76),rgba(8,8,12,.55))',color:active?'#FFE0C2':'#D0A839',display:'grid',placeItems:'center',boxShadow:active?'0 0 22px rgba(229,67,94,.24),inset 0 0 12px rgba(208,168,57,.12)':'0 4px 18px rgba(0,0,0,.35),inset 0 0 10px rgba(255,255,255,.035)',cursor:'pointer',backdropFilter:'blur(14px)',WebkitBackdropFilter:'blur(14px)'}}>
    {POINTER_ICON}
  </button>;
}
