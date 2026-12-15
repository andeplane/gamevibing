// Original illustration. Repaint on a mood change or resize only.
export function sea(canvas, color) {
  const g=canvas.getContext('2d');
  const w=canvas.clientWidth, h=canvas.clientHeight, d=Math.min(2,window.devicePixelRatio||1);
  canvas.width=w*d;canvas.height=h*d;
  g.scale(d,d);
  let s=834;
  const rng=()=>((s=Math.imul(s,16807)>>>0)/4294967296);
  const sky=g.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#07192c');sky.addColorStop(.46,color+'8a');sky.addColorStop(.68,color);sky.addColorStop(1,'#142d45');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  const horizon=h*.655, x=w*.766, y=h*.38, r=Math.min(w*.071,h*.142);
  for(let i=0;i<w*.33;i++){
    g.fillStyle='rgba(230,251,255,'+(.15+rng()*.75)+')';
    const size=.35+1.55*rng();
    g.fillRect(rng()*w,rng()*h*.53,size,size);
  }
  const sun=g.createRadialGradient(x,y,r*.5,x,y,r*3.8);
  sun.addColorStop(0,'#fff7d9ad');sun.addColorStop(.4,color+'53');sun.addColorStop(1,color+'00');
  g.fillStyle=sun;g.fillRect(0,0,w,horizon);
  g.fillStyle='#fff9df';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  function ridge(center,gap,height,paint) {
    g.fillStyle=paint;
    g.beginPath();g.moveTo(0,horizon+2);
    for(let t=0;t<=160;t++){
      const u=t/160, q=Math.max(0,Math.abs(u-center)-gap);
      const z=.63+.18*Math.cos(t*.24)+.12*Math.sin(t*.83)+rng()*.085;
      g.lineTo(w*u,horizon+2-h*Math.min(1,4*q)*height*z);
    }
    g.lineTo(w,horizon+2);g.closePath();g.fill();
  }
  ridge(.76,.005,.47,'#3c536988');
  ridge(.76,.064,.34,'#1d364bcc');
  ridge(.75,.112,.25,'#0b2334');
  const lake=g.createLinearGradient(0,horizon,0,h);
  lake.addColorStop(0,'#27475a');lake.addColorStop(1,'#071827');
  g.fillStyle=lake;g.fillRect(0,horizon,w,h-horizon);
  for(let i=0;i<1250;i++){
    const level=rng(), waveX=rng()*w;
    g.fillStyle= color+(rng()<.2?'43':'1b');
    g.fillRect(waveX,horizon+(h-horizon)*level,rng()*34+.2,level*1.35+.24);
  }
  for(let i=0;i<190;i++){
    const level=rng(), breadth=(r*.78+level*r*.94);
    const len=rng()*breadth*.8;
    g.fillStyle='rgba(255,246,207,'+((1-level)*rng()*.93)+')';
    g.fillRect(x+(rng()+rng()-1)*breadth-len*.5,horizon+(h-horizon)*level,len,level*1.8+.6);
  }
  // A listening station on the far headland.
  const px=w*.906, py=horizon-h*.024;
  g.fillStyle='#071c2b';g.beginPath();g.moveTo(px-w*.071,horizon+6);
  g.lineTo(px-7,py);g.lineTo(px+5,py);g.lineTo(px+21,py-3);g.lineTo(w,horizon-13);g.lineTo(w,horizon+6);g.fill();
  g.beginPath();g.moveTo(px-5,py+2);g.lineTo(px-2,py-21);g.lineTo(px+2,py-21);g.lineTo(px+5,py+2);g.fill();
  g.fillRect(px-4,py-20,8,2);g.fillRect(px-3,py-24,6,2);
  g.fillStyle='#ffd68d';g.shadowColor='#ffce67';g.shadowBlur=9;
  g.fillRect(px-2,py-22,4,3);
}
