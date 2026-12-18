const pptxgen = require('pptxgenjs');
const React = require('react'); const RDS = require('react-dom/server'); const sharp = require('sharp');
const fa = require('react-icons/fa');
const { applyTheme } = require(process.env.SKILL + '/scripts/apply_theme.js');
const SS = '/home/user/WOX-HACK-26/docs/screenshots/'; const V3 = SS + 'v3/';
const THEME = { name:'Severance', headFontFace:'Cambria', bodyFontFace:'Calibri',
 colors:{dk1:'0B0B0C',lt1:'F2F2F2',dk2:'1B1B1D',lt2:'9A9A9A',accent1:'B3202A',accent2:'6E6E73',accent3:'D8D8D8',accent4:'3A3A3E',accent5:'FFFFFF',accent6:'8A1A22',hlink:'D8D8D8',folHlink:'9A9A9A'}};
const pres = new pptxgen(); pres.layout='LAYOUT_WIDE'; pres.theme={headFontFace:'Cambria',bodyFontFace:'Calibri'}; pres.title='The Severance';
const W=13.33, H=7.5, M=0.9, RED='B3202A', INK='F2F2F2', DIM='8E8E93';
pres.defineSlideMaster({title:'DARK', background:{color:'0B0B0C'}});
const ALL=[]; const seen=new Set();
const sl=(sec)=>{ if(!seen.has(sec)){seen.add(sec);pres.addSection({title:sec});} const s=pres.addSlide({masterName:'DARK',sectionTitle:sec}); ALL.push(s); return s; };
const tx=(s,t,o)=>s.addText(t,Object.assign({isTextBox:true,margin:0,fontFace:'Calibri',color:INK,fontSize:16,valign:'top'},o));
const big=(s,t,o)=>tx(s,t,Object.assign({fontFace:'Cambria',bold:true,fontSize:54,valign:'top'},o));
const label=(s,t)=>tx(s,t.toUpperCase(),{x:M,y:0.7,w:8,h:0.3,fontSize:11,color:DIM,charSpacing:6,bold:true});
const frame=(s,f,x,y,w,h,alt)=>{ s.addShape(pres.ShapeType.rect,{x:x-0.04,y:y-0.04,w:w+0.08,h:h+0.08,fill:{color:'0B0B0C'},line:{color:'2A2A2E',width:0.75},shadow:{type:'outer',color:'000000',opacity:0.6,blur:18,offset:6,angle:90}}); s.addImage({path:f,x,y,w,h,sizing:{type:'cover',w,h},altText:alt||'Game screenshot'}); };
const icon=async(n)=>{ const svg=RDS.renderToStaticMarkup(React.createElement(fa[n],{color:'#FFFFFF',size:256})); return 'image/png;base64,'+(await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64'); };
const circ=(s,x,y,d,fill='1B1B1D')=>s.addShape(pres.ShapeType.ellipse,{x,y,w:d,h:d,fill:{color:fill},line:{color:'2A2A2E',width:0.75}});
const row=async(s,I,items,y)=>{ const n=items.length, cw=(W-2*M)/n; items.forEach((a,i)=>{ const x=M+i*cw; circ(s,x,y,0.78); s.addImage({data:I[a[0]],x:x+0.2,y:y+0.2,w:0.38,h:0.38,altText:a[1]}); tx(s,a[1],{x:x+1.0,y:y+0.06,w:cw-1.2,h:0.4,fontSize:22,bold:true,fontFace:'Cambria'}); if(a[2]) tx(s,a[2],{x:x+1.0,y:y+0.46,w:cw-1.2,h:0.4,fontSize:14,color:DIM}); }); };

(async()=>{
const I={}; for(const n of ['FaCheck','FaCommentDots','FaBrain','FaBolt','FaGlobe','FaShieldAlt','FaGamepad','FaSlidersH','FaHeart','FaFeatherAlt','FaPuzzlePiece','FaRunning','FaLink']) I[n]=await icon(n);

// 1 title
let s=sl('Open'); frame(s,SS+'34_free_shaders_godrays_and_glitching_unmaking.jpg',7.0,0.9,5.43,5.7,'World');
label(s,'Beyond scripted NPCs'); big(s,'What if the\nNPC remembered\nyou?',{x:M,y:2.0,w:6,h:3,fontSize:50});
tx(s,'The Severance',{x:M,y:5.6,w:5,h:0.5,fontSize:24,fontFace:'Cambria',italic:true}); tx(s,'Plays in your browser',{x:M,y:6.15,w:5,h:0.4,fontSize:15,color:DIM});

// 2 pain
s=sl('Open'); big(s,'Every NPC says\nthe same lines.',{x:M,y:2.3,w:W-2*M,h:2.6,fontSize:72,align:'center'});
tx(s,'Ask differently. Lie. Come back tomorrow. Nothing changes.',{x:M,y:5.2,w:W-2*M,h:0.5,fontSize:20,color:DIM,align:'center',italic:true});

// 3 answer
s=sl('Idea'); label(s,'Our answer'); frame(s,V3+'dialog_check.jpg',M,1.25,W-2*M,5.0*0.9,'Conversation with Vane'); 
await row(s,I,[['FaCommentDots','Understands'],['FaBolt','Decides'],['FaBrain','Remembers']],6.15);

// 4 brief
s=sl('Idea'); label(s,'The brief'); big(s,'Three promises. Kept.',{x:M,y:1.3,w:W-2*M,h:1,fontSize:48});
[['FaCommentDots','Understands questions','Type it or say it'],['FaBolt','Responds dynamically','Mood, trust, action'],['FaBrain','Keeps the conversation','Shared memory']].forEach((a,i)=>{ const cw=(W-2*M)/3, x=M+i*cw; circ(s,x,3.3,1.1); s.addImage({data:I[a[0]],x:x+0.33,y:3.63,w:0.44,h:0.44,altText:a[1]}); circ(s,x+0.85,3.2,0.46,RED); s.addImage({data:I.FaCheck,x:x+0.96,y:3.31,w:0.24,h:0.24,altText:'kept'}); tx(s,a[1],{x,y:4.8,w:cw-0.4,h:0.9,fontSize:26,bold:true,fontFace:'Cambria'}); tx(s,a[2],{x,y:5.75,w:cw-0.4,h:0.5,fontSize:16,color:DIM}); });

// 5 bridge
s=sl('Proof'); label(s,'Words move the world'); const iw=(W-2*M-0.5)/2, ih=iw*9/16;
frame(s,SS+'20_hold_the_lever_together.jpg',M,1.5,iw,ih,'Marrow holds the lever'); frame(s,SS+'21_bridge_extends.jpg',M+iw+0.5,1.5,iw,ih,'The bridge extends');
tx(s,'Earn trust',{x:M,y:1.5+ih+0.35,w:iw,h:0.6,fontSize:30,bold:true,fontFace:'Cambria'}); tx(s,'The bridge opens',{x:M,y:1.5+ih+0.95,w:iw,h:0.4,fontSize:16,color:DIM});
tx(s,'Break it',{x:M+iw+0.5,y:1.5+ih+0.35,w:iw,h:0.6,fontSize:30,bold:true,fontFace:'Cambria',color:RED}); tx(s,'The rope is cut',{x:M+iw+0.5,y:1.5+ih+0.95,w:iw,h:0.4,fontSize:16,color:DIM});

// 6 game
s=sl('Product'); label(s,'And a real game'); frame(s,V3+'c3_heavy_attack.jpg',M,1.4,7.4,4.16,'Combat');
[['FaRunning','Combat','Light, heavy, lunge, slam'],['FaPuzzlePiece','Puzzles','Talk, trust, timing'],['FaBolt','Stamina','Every move has a cost']].forEach((a,i)=>{ const y=1.55+i*1.35; circ(s,9.0,y,0.78); s.addImage({data:I[a[0]],x:9.2,y:y+0.2,w:0.38,h:0.38,altText:a[1]}); tx(s,a[1],{x:10.0,y:y+0.02,w:3,h:0.5,fontSize:26,bold:true,fontFace:'Cambria'}); tx(s,a[2],{x:10.0,y:y+0.5,w:3,h:0.4,fontSize:15,color:DIM}); });

// 7 onboarding
s=sl('Product'); label(s,'Made to be easy'); big(s,'Start in a minute.\nPlay your way.',{x:M,y:1.3,w:6,h:2.6,fontSize:46});
frame(s,V3+'ob4_comfort.jpg',6.9,1.3,5.53,3.1,'Comfort settings'); frame(s,V3+'ob2_controls_try.jpg',6.9,4.65,5.53,1.55,'Try the controls');
await row(s,I,[['FaGamepad','Keys or pad']],4.5); tx(s,'Comfort presets\nInfinite retries',{x:M,y:5.7,w:5,h:0.9,fontSize:18,color:DIM});

// 8a architecture
s=sl('Browser'); label(s,'How it is built'); big(s,'Simple on purpose.',{x:M,y:1.2,w:W-2*M,h:1,fontSize:46});
const box=(x,y,w,h,name,sub,fill='1B1B1D',col=INK)=>{ s.addShape(pres.ShapeType.rect,{x,y,w,h,fill:{color:fill},line:{color:'2A2A2E',width:0.75}}); tx(s,name,{x:x+0.2,y:y+0.18,w:w-0.4,h:0.5,fontSize:20,bold:true,fontFace:'Cambria',color:col}); if(sub) tx(s,sub,{x:x+0.2,y:y+0.7,w:w-0.4,h:0.5,fontSize:13,color:DIM}); };
const arr=(x,y,w=0.55)=>s.addShape(pres.ShapeType.rightArrow,{x,y,w,h:0.3,fill:{color:RED},line:{color:RED,width:0}});
box(M,3.1,2.1,1.3,'Player','keys, pad, voice');
arr(M+2.2,3.6);
s.addShape(pres.ShapeType.rect,{x:3.75,y:2.55,w:5.3,h:2.4,fill:{color:'111113'},line:{color:'3A3A3E',width:1}}); tx(s,'THE GAME, IN YOUR BROWSER',{x:3.95,y:2.65,w:5,h:0.3,fontSize:10,color:DIM,charSpacing:4,bold:true});
box(3.95,3.1,1.5,1.3,'Sim','physics, rules'); box(5.6,3.1,1.5,1.3,'Render','shaders, art'); box(7.25,3.1,1.6,1.3,'UI','menus, talk');
arr(9.15,3.6); box(9.85,3.1,2.6,1.3,'AI proxy','holds the key',  '1B1B1D',RED);
s.addShape(pres.ShapeType.downArrow,{x:10.95,y:4.5,w:0.3,h:0.5,fill:{color:RED},line:{color:RED,width:0}});
[['Free models',9.85],['Offline',11.2]].forEach((a)=>{ s.addShape(pres.ShapeType.rect,{x:a[1],y:5.05,w:1.25,h:0.7,fill:{color:'1B1B1D'},line:{color:'2A2A2E',width:0.75}}); tx(s,a[0],{x:a[1]+0.1,y:5.05,w:1.05,h:0.7,fontSize:14,bold:true,fontFace:'Cambria',align:'center',valign:'middle'}); }); 
[['Testable','the simulation runs with no screen'],['Swappable','art and story are just files'],['Safe','the AI can fail, the game cannot']].forEach((a,i)=>{ const cw=(W-2*M)/3, x=M+i*cw*0.78; tx(s,a[0],{x,y:5.35,w:cw-0.3,h:0.5,fontSize:24,bold:true,fontFace:'Cambria'}); tx(s,a[1],{x,y:5.9,w:cw-2.2>2.3?cw-2.2:2.3,h:0.5,fontSize:15,color:DIM}); });

// 8 reliability
s=sl('Browser'); label(s,'Never breaks on stage'); big(s,'Always an answer.',{x:M,y:1.3,w:W-2*M,h:1,fontSize:48});
[['FaGlobe','Cloud AI','Free models race'],['FaShieldAlt','Rules guard','Fixes weak answers'],['FaFeatherAlt','Offline brain','No internet needed']].forEach((a,i)=>{ const cw=(W-2*M)/3, x=M+i*cw+0.3; circ(s,x,3.3,1.5); s.addImage({data:I[a[0]],x:x+0.5,y:3.8,w:0.5,h:0.5,altText:a[1]}); tx(s,a[1],{x:x+1.8,y:3.55,w:2.2,h:0.5,fontSize:24,bold:true,fontFace:'Cambria'}); tx(s,a[2],{x:x+1.8,y:4.1,w:2.2,h:0.5,fontSize:15,color:DIM}); });

// 9 browser: footprint vs the real web
s=sl('Browser'); label(s,'Light enough for a laptop on battery'); big(s,'A quarter of the\nsize of a normal web page.',{x:M,y:1.2,w:6.2,h:2.3,fontSize:40});
s.addChart(pres.charts.BAR,[{name:'Total download (KB)',labels:['The Severance\n(code, fonts, art)','Median page,\nmobile','Median page,\ndesktop','Heavy page,\ndesktop (top 10%)'],values:[658,2164,2412,9179]}],{x:6.9,y:1.0,w:5.9,h:4.6,barDir:'bar',chartColors:['B3202A','5A5A5F','5A5A5F','5A5A5F'],valAxisHidden:true,valGridLine:{style:'none'},catGridLine:{style:'none'},catAxisLabelColor:'D8D8D8',catAxisLabelFontFace:'Calibri',catAxisLabelFontSize:13,catAxisOrientation:'maxMin',showValue:true,dataLabelColor:'F2F2F2',dataLabelFontSize:14,dataLabelFontFace:'Calibri',dataLabelFormatCode:'#,##0" KB"',showLegend:false,barGapWidthPct:60,valAxisMaxVal:10500});
[['Smaller code','297 KB of JavaScript vs 613 KB for the median page'],['Light on the CPU','game logic uses 0.3% of each frame; about 12 MB of memory'],['Battery saver','30 fps, lighter effects, same gameplay']].forEach((a,i)=>{ const y=3.75+i*0.95; tx(s,a[0],{x:M,y,w:5.6,h:0.4,fontSize:20,bold:true,fontFace:'Cambria'}); tx(s,a[1],{x:M,y:y+0.4,w:5.6,h:0.4,fontSize:14,color:DIM}); });
tx(s,'Transfer sizes. Web figures: HTTP Archive Web Almanac 2025 (page weight) and 2024 (JavaScript). Ours measured on the production build.',{x:M,y:6.85,w:W-2*M,h:0.3,fontSize:10,color:'6E6E73'});

// 10 close
s=sl('Close'); big(s,'NPCs that listen.',{x:M,y:2.4,w:W-2*M,h:1.2,fontSize:64,align:'center'}); big(s,'A world that answers.',{x:M,y:3.7,w:W-2*M,h:1.2,fontSize:64,align:'center',color:RED});
tx(s,'Play it now',{x:M,y:5.7,w:W-2*M,h:0.5,fontSize:22,align:'center'}); tx(s,'github.com/authorabhikhyath-blip/WOX-HACK-26',{x:M,y:6.25,w:W-2*M,h:0.4,fontSize:13,color:DIM,align:'center'});

const notes=['Ask the room: what if the NPC remembered you?','The pain everyone knows.','Show the conversation: understands, decides, remembers.','The brief asked for three things. Tick them.','Demo: trust opens or breaks the bridge.','A real game around the talking.','Comfort and a fast start.','Architecture: three layers, one proxy. Why it matters: testable, swappable, safe.','The player never sees an error.','Footprint: about 660 KB total, a quarter of the median page. Battery saver caps at 30 fps.','Close and invite them to play.'];
ALL.forEach((sd,i)=>sd.addNotes(notes[i]||''));
await pres.writeFile({fileName:'The_Severance_Pitch_v5.pptx'}); await applyTheme('The_Severance_Pitch_v5.pptx',THEME); console.log('ok');
})();
