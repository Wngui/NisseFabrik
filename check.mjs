// node check.mjs - runs the page's own engine, decodes the VP3 with pyembroidery (via uv), compares.
import{readFileSync,writeFileSync,mkdtempSync}from'node:fs';import{execFileSync}from'node:child_process';import{tmpdir}from'node:os';import{join}from'node:path';import assert from'node:assert';
const src=readFileSync(new URL('index.html',import.meta.url),'utf8').match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const{engine,writeVP3}=new Function(src+';return{engine,writeVP3}')();
// 100 x 100 mm white picture: red 60 x 40 mm box, blue 20 mm square inside it
const w=500,h=500,px=.2,rgba=new Uint8ClampedArray(w*h*4).fill(255);
const box=(x0,y0,x1,y1,c)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)rgba.set(c,(y*w+x)*4)};
box(100,150,400,350,[210,20,30]);box(200,200,300,300,[20,40,200]);
const{blocks}=engine({rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:20,min:1,under:true,edge:true});
assert.equal(blocks.length,2,'two colours, background dropped');
const f=join(mkdtempSync(join(tmpdir(),'vp3-')),'t.vp3');writeFileSync(f,writeVP3(blocks));
const r=JSON.parse(execFileSync('uv',['run','-q','--no-project','--with','pyembroidery','python','-c',`
import sys,json,pyembroidery as e
p=e.read(sys.argv[1]);s=[x for x in p.stitches if x[2]&255==e.STITCH]
print(json.dumps(dict(b=p.bounds(),n=len(s),c=[t.color&0xffffff for t in p.threadlist],m=max((max(abs(a[0]-b[0]),abs(a[1]-b[1])) for a,b in zip(p.stitches,p.stitches[1:]) if b[2]&255==e.STITCH)))))`,f],{encoding:'utf8'}));
console.log(r);
// each colour block in the file starts exactly at that colour's first stitch
{const b=readFileSync(f),X=[],Y=[];for(const{s}of blocks)for(let i=0;i<s.length;i+=3){X.push(s[i]);Y.push(s[i+1])}const mid=v=>Math.round((Math.min(...v)+Math.max(...v))/2);
  let p=0;for(const{s}of blocks){p=b.indexOf(Buffer.from([0,5,0]),p)+7;assert.equal(b.readInt32BE(p),(s[0]-mid(X))*100);assert.equal(b.readInt32BE(p+4),-(s[1]-mid(Y))*100);p+=b.readUInt32BE(p-4)}}
const[x0,y0,x1,y1]=r.b;assert(Math.abs(x1-x0-600)<15&&Math.abs(y1-y0-400)<15,'size is 60 x 40 mm');
assert.deepEqual(r.c.map(c=>c>>16>c%256?'red':'blue').sort(),['blue','red']);
assert(r.m<=127,'no stitch over 12.7 mm');
// red box with a blurred black frame, brown box elsewhere: the dark red blur must not become brown
rgba.fill(255);box(300,300,400,400,[188,107,48]);box(50,50,250,250,[10,5,5]);
[[190,2,2],[130,2,2],[70,3,3]].reverse().forEach((c,i)=>box(60+i,60+i,240-i,240-i,c));box(63,63,237,237,[249,4,3]);
// and a thin blurred line across the red, never fully black, must still be sewn in black
[190,120,190].forEach((r,i)=>box(80,140+i*2,220,142+i*2,[r,3,3]));
const e2=engine({rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:20,min:1,under:true,edge:true}).blocks;
const brown=e2.find(b=>b.rgb[1]>80);assert.equal(e2.length,3);
for(let i=0;i<brown.s.length;i+=3)assert(brown.s[i]>50,'brown stitch at the red edge');
const black=e2.find(b=>b.rgb[0]<50);let line=0;for(let i=0;i<black.s.length;i+=3)if(Math.abs(black.s[i]+200)<120&&Math.abs(black.s[i+1]+212)<15)line++;
assert(line>5,'thin line lost');
// strokes are satin: most stitches in the black frame go across it (about 2 mm), not along it
const long=b=>{const d=[];for(let i=3;i<b.s.length;i+=3)if(!b.s[i+2])d.push(Math.hypot(b.s[i]-b.s[i-3],b.s[i+1]-b.s[i-2])/10);return d};
const across=long(black);assert(across.filter(v=>v>1&&v<3.4).length>across.length*.7,'outline is not satin');
// hardly any tiny stitches, and none too long
for(const b of [...blocks,...e2]){const d=long(b);assert(d.filter(v=>v<.5).length<d.length*.04,'too many tiny stitches');assert(d.every(v=>v<=12),'stitch too long')}
// neighbouring colours overlap: red (left) and blue (right) meet at x = 0.2 mm, between two rows along the seam
rgba.fill(255);box(100,150,251,350,[210,20,30]);box(251,150,400,350,[20,40,200]);
const two=engine({rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:90,min:1,under:false,edge:false}).blocks,ends=two.map(b=>{const X=[];for(let i=0;i<b.s.length;i+=3)X.push(b.s[i]);return b.rgb[0]>b.rgb[2]?Math.max(...X):-Math.min(...X)});
assert(ends[0]+ends[1]>=0,'gap between colours');
// a thin ring stays round and even: needle holes only on its two edges and its middle
for(const[R,W]of[[24,1.4],[6,.8]]){rgba.fill(255);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.abs(Math.hypot(x+.5-250,y+.5-250)*px-R)<W/2)rgba.set([0,0,0],(y*w+x)*4);
  const s=engine({rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:20,min:1,under:true,edge:true}).blocks.find(b=>b.rgb[0]<50).s,r=[];for(let i=0;i<s.length;i+=3)r.push(Math.abs(Math.hypot(s[i],s[i+1])/10-R));
  assert(Math.max(...r)<Math.max(1,W)/2+.4,`ring ${R} is not round: ${Math.max(...r)}`)}
// a picture of real embroidery: thread texture everywhere, and the pale petal lies between leaf green and white. It must stay pale
{rgba.fill(255);const weave=(x0,y0,x1,y1,c)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)rgba.set(c.map(v=>v+(x+y&1?14:-14)),(y*w+x)*4)};weave(60,60,240,440,[131,179,80]);weave(260,60,440,440,[205,224,185]);
const t=engine({rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:20,min:1,under:true,edge:true}).blocks;assert(t.some(b=>b.rgb[0]>180&&b.rgb[0]<230),'pale petal lost: '+t.map(b=>b.rgb))}
// two red boxes: the thread runs on under a dark band sewn later, but is cut over bare fabric, or if the band is not to be sewn
{const opt={rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:20,min:1,under:true,edge:true},red=o=>engine({...opt,...o}).blocks.find(b=>b.rgb[0]>150),frame=(x0,y0,x1,y1,c)=>{box(x0,y0,x1,y0+8,c);box(x0,y1-8,x1,y1,c);box(x0,y0,x0+8,y1,c);box(x1-8,y0,x1,y1,c)};
rgba.fill(255);box(100,200,220,300,[210,20,30]);box(240,200,360,300,[210,20,30]);assert.equal(red().trims,1,'thread over bare fabric');
box(220,200,240,300,[10,10,10]);frame(92,192,368,308,[10,10,10]);const all=engine(opt).blocks,k=all.find(b=>b.rgb[0]<50);assert(all[0].rgb[0]>150,'red is sewn first');assert.equal(red().trims,0,'cut although the band hides the thread');
assert.equal(red({skip:[k.c]}).trims,1,'thread runs under a colour that is not sewn');
// background closed in by a frame: sewn or left out as asked
rgba.fill(255);frame(100,100,400,400,[10,10,10]);const y=engine(opt),n=engine({...opt,holes:false});assert(y.holes&&y.blocks.length===2);assert.equal(n.blocks.length,1,'closed-in background sewn')}
// no bare fabric inside a shape: a red hat brim, black edge and a black line 2 mm inside it, sewn with 0.4 mm thread
{rgba.fill(255);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const d=Math.hypot((x-250)/1.6,y-250)*px;if(d<16)rgba.set(d>15||d>12&&d<12.8&&y<250?[10,10,10]:[210,20,30],(y*w+x)*4)}
const T=new Uint8Array(w*h);for(const{s}of engine({rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:20,min:1,under:true,edge:true}).blocks)for(let i=3;i<s.length;i+=3){if(s[i+2])continue;const n=Math.ceil(Math.hypot(s[i]-s[i-3],s[i+1]-s[i-2]))+1;
  for(let t=0;t<=n;t++){const X=(s[i-3]+(s[i]-s[i-3])*t/n)/10/px+w/2,Y=(s[i-2]+(s[i+1]-s[i-2])*t/n)/10/px+h/2;for(let v=Math.floor(Y-1);v<=Y+1;v++)for(let u=Math.floor(X-1);u<=X+1;u++)if((u+.5-X)**2+(v+.5-Y)**2<=1)T[v*w+u]=1}}
let bare=0,all=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.hypot((x-250)/1.6,y-250)*px<15.5){all++;bare+=!T[y*w+x]}console.log('bare fabric',(100*bare/all).toFixed(2)+' %');assert(bare/all<.0005,'fabric shows inside the shape')}
// one shape, one direction: a plate that is broad at one end and 2 mm at the rim is all fill, no satin across the rim
{rgba.fill(255);box(100,200,150,250,[167,212,246]);box(150,240,400,250,[167,212,246]);
const s=engine({rgba,w,h,px,travel:60,k:9,bg:true,gap:.3,len:3.5,ang:0,min:1,under:false,edge:false}).blocks[0].s;let up=0,n=0;for(let i=3;i<s.length;i+=3)if(!s[i+2]&&s[i]>-150){n++;up+=Math.abs(s[i+1]-s[i-2])>12}assert(n>20&&up<n*.1,'rim sewn in another direction: '+up+' of '+n)}
console.log('ok');
