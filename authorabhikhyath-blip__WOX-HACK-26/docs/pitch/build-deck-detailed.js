const pptxgen = require('pptxgenjs');
const { applyTheme } = require(process.env.SKILL + '/scripts/apply_theme.js');
const SS = '/home/user/WOX-HACK-26/docs/screenshots/'; const V3 = SS + 'v3/';
const THEME = { name:'Severance', headFontFace:'Cambria', bodyFontFace:'Calibri',
 colors:{dk1:'0B0B0C',lt1:'F2F2F2',dk2:'1B1B1D',lt2:'9A9A9A',accent1:'B3202A',accent2:'6E6E73',accent3:'D8D8D8',accent4:'3A3A3E',accent5:'FFFFFF',accent6:'8A1A22',hlink:'D8D8D8',folHlink:'9A9A9A'}};
const pres = new pptxgen(); pres.layout='LAYOUT_WIDE'; pres.theme={headFontFace:'Cambria',bodyFontFace:'Calibri'};
pres.title='The Severance: Beyond Scripted NPCs';
const C = pres.SchemeColor;
const W=13.33, H=7.5, M=0.7;
pres.defineSlideMaster({title:'DARK', background:{color:'0B0B0C'},
 slideNumber:{x:W-1.1,y:H-0.5,w:0.6,h:0.3,fontSize:10,color:'6E6E73',align:'right'},
 objects:[{placeholder:{options:{name:'title',type:'title',x:M,y:0.5,w:W-2*M,h:0.9,fontFace:'Cambria',fontSize:36,bold:true,color:'F2F2F2',margin:0,valign:'top',align:'left'},text:''}}]});
const T = (s,txt)=>s.addText(txt,{placeholder:'title'});
const tx=(s,t,o)=>s.addText(t,Object.assign({isTextBox:true,margin:0,fontFace:'Calibri',color:'F2F2F2',fontSize:16,valign:'top'},o));
const img=(s,f,x,y,w,name)=>{ s.addImage({path:(f.startsWith('v3/')?SS:SS)+f,x,y,w,h:w*9/16,altText:name||f}); };
const ALL=[];
const card=(s,x,y,w,h)=>s.addShape(pres.ShapeType.rect,{x,y,w,h,fill:{color:'1B1B1D'},line:{color:'2A2A2E',width:0.75}});
let n=0; const seen=new Set(['Open']); const sl=(sec)=>{ if(!seen.has(sec)){seen.add(sec);pres.addSection({title:sec});} n++; const sl2=pres.addSlide({masterName:'DARK',sectionTitle:sec}); ALL.push(sl2); return sl2; };

// 1 title
pres.addSection({title:'Open'});
let s=sl('Open'); s.addImage({path:SS+'01_title.jpg',x:6.6,y:1.9,w:6.0,h:3.375,altText:'Title screen of The Severance'});
tx(s,'PS 9.11 · BEYOND SCRIPTED NPCS',{x:M,y:1.3,w:5.5,h:0.4,fontSize:13,color:'9A9A9A',charSpacing:4,bold:true});
tx(s,'The Severance',{x:M,y:2.0,w:6,h:1.2,fontSize:60,bold:true,fontFace:'Cambria'});
tx(s,'A black and white platformer where every character is a mind, not a script.',{x:M,y:3.5,w:5.4,h:1.2,fontSize:20,color:'D8D8D8'});
tx(s,'Plays in the browser. No install.',{x:M,y:5.2,w:5.4,h:0.4,fontSize:14,color:'B3202A',bold:true});
tx(s,'Team WoxHack · Woxsen University',{x:M,y:6.6,w:5,h:0.3,fontSize:12,color:'6E6E73'});

// 2 problem
s=sl('Problem'); T(s,'Game NPCs still read from a script');
const prob=[['Repeat','The same three lines, however you ask.'],['Forget','Nothing you said yesterday changes today.'],['Ignore the world','They do not know you are dying, or lying.']];
prob.forEach((p,i)=>{const x=M+i*4.0; card(s,x,2.3,3.75,2.6); tx(s,'0'+(i+1),{x:x+0.3,y:2.55,w:1,h:0.5,fontSize:24,color:'B3202A',bold:true,fontFace:'Cambria'}); tx(s,p[0],{x:x+0.3,y:3.2,w:3.2,h:0.5,fontSize:24,bold:true,fontFace:'Cambria'}); tx(s,p[1],{x:x+0.3,y:3.8,w:3.2,h:1,fontSize:16,color:'D8D8D8'});});
tx(s,'The brief: NPCs that understand questions, respond dynamically and hold a conversation.',{x:M,y:5.6,w:W-2*M,h:0.8,fontSize:20,color:'F2F2F2',italic:true});

// 3 answer
s=sl('Answer'); T(s,'Our answer: every NPC returns a decision, not a line');
tx(s,'You type or speak. The NPC sees your health, how close the Unmaking is, your deaths, and what everyone remembers. It replies with one JSON object the game obeys.',{x:M,y:1.8,w:5.6,h:2,fontSize:17,color:'D8D8D8'});
const code='{\n  "dialogue": "Three masks. One lies...",\n  "emotion": "hostile",\n  "trust_delta": -12,\n  "world_action": "OPEN_GATE",\n  "memory_entry": "Player called Vane a liar"\n}';
s.addShape(pres.ShapeType.rect,{x:7.0,y:1.8,w:5.6,h:3.1,fill:{color:'141416'},line:{color:'3A3A3E',width:0.75}});
tx(s,code,{x:7.3,y:2.0,w:5.1,h:2.8,fontFace:'Courier New',fontSize:15,color:'F2F2F2'});
[['Understand','free-text and voice input'],['Decide','emotion, trust, world action'],['Remember','shared memory between NPCs']].forEach((a,i)=>{const x=M+i*4.0; tx(s,a[0],{x,y:5.4,w:3.6,h:0.5,fontSize:22,bold:true,fontFace:'Cambria'}); tx(s,a[1],{x,y:5.95,w:3.6,h:0.5,fontSize:15,color:'9A9A9A'});});

// 4 see it
s=sl('Proof'); T(s,'Talk your way through, or fail');
const trio=[['12_vane_opening_unscripted_conversation.jpg','Vane opens: no fixed menu'],['13_vane_caught_in_his_lie.jpg','Catch his lie, he breaks'],['14_npc_brain_inspector_live.jpg','Brain Inspector shows the reasoning']];
trio.forEach((t,i)=>{const x=M+i*4.0, w=3.75; img(s,t[0],x,2.0,w,t[1]); tx(s,t[1],{x,y:2.0+w*9/16+0.2,w,h:0.6,fontSize:15,color:'D8D8D8'});});
tx(s,'Ask Vane which mask is true, then lie about the Festival. Truth opens the Mirror Gate.',{x:M,y:5.8,w:W-2*M,h:0.6,fontSize:17,italic:true,color:'9A9A9A'});

// 5 world acts
s=sl('Proof'); T(s,'What an NPC says changes the world');
img(s,'20_hold_the_lever_together.jpg',M,1.8,6.2,'Marrow holds the lever'); img(s,'21_bridge_extends.jpg',M+6.4,1.8,5.5,'Bridge extends');
tx(s,'Marrow holds the lever only if he trusts you (60 or more). Insult him and the rope is cut. The bridge falls and you take a harder route.',{x:M,y:5.6,w:W-2*M,h:1,fontSize:17,color:'D8D8D8'});

// 6 how it works flow
s=sl('How'); T(s,'How a sentence becomes a world action');
const steps=[['Player says','"I am not lying"'],['Context','HP, wall distance, deaths, memory'],['Free LLM','JSON only'],['Rules guard','blocks weak or unsafe output'],['World','gate, bridge, boss help']];
const bw=2.1, gap=0.4; steps.forEach((st,i)=>{const x=M+i*(bw+gap); card(s,x,2.4,bw,1.9); tx(s,st[0],{x:x+0.15,y:2.6,w:bw-0.3,h:0.5,fontSize:17,bold:true,fontFace:'Cambria'}); tx(s,st[1],{x:x+0.15,y:3.2,w:bw-0.3,h:1,fontSize:13,color:'9A9A9A'}); if(i<4) s.addShape(pres.ShapeType.rightArrow,{x:x+bw+0.06,y:3.2,w:0.28,h:0.3,fill:{color:'B3202A'},line:{color:'B3202A',width:0}});});
tx(s,'Trust gates every action: gate 50, bridge 60, boss help 50. The model suggests, the game decides.',{x:M,y:5.0,w:W-2*M,h:0.7,fontSize:18,color:'D8D8D8'});

// 7 reliability
s=sl('How'); T(s,'It never breaks on stage');
[['2+','different free models race, hedged across providers'],['0','API keys in the browser, the proxy holds it'],['31','automated checks: NPC, combat, a full bot playthrough'],['100%','playable with no internet: rules brain']].forEach((a,i)=>{const x=M+i*3.05; tx(s,a[0],{x,y:2.2,w:2.8,h:1.2,fontSize:54,bold:true,fontFace:'Cambria',color:i==3?'B3202A':'F2F2F2'}); tx(s,a[1],{x,y:3.5,w:2.7,h:1.2,fontSize:15,color:'D8D8D8'});});
tx(s,'Truncated or invalid JSON is rejected and the next model takes over. If every model fails, the offline brain answers in character.',{x:M,y:5.3,w:W-2*M,h:1,fontSize:17,color:'9A9A9A'});

// 8 combat
s=sl('Game'); T(s,'Combat with weight, and numbers you can read');
[['v3/c3_heavy_attack.jpg','Heavy swing, damage number, enemy bar'],['v3/c5_sprint_stamina.jpg','Sprint drains the shared stamina bar'],['v3/c7_hitboxes.jpg','F4 shows the exact hit boxes']].forEach((t2,i)=>{const x=M+i*4.0,w=3.75; img(s,t2[0],x,2.0,w,t2[1]); tx(s,t2[1],{x,y:2.0+w*9/16+0.2,w,h:0.5,fontSize:15,color:'D8D8D8'});});
tx(s,'Hit-stop, screen shake and squash on every hit. Hit boxes exist only during the active frames of a swing.',{x:M,y:5.7,w:W-2*M,h:0.8,fontSize:17,color:'9A9A9A'});

// 8b attacks and stamina
s=sl('Game'); T(s,'Four attacks, one stamina pool');
[['Light','tap',1,14,'fast, turns a lunge aside'],['Heavy','slow wind-up',2,28,'longer reach, knockback'],['Sprint lunge','attack while sprinting',1,18,'closes distance'],['Plunge','in the air, down + attack',2,22,'slam on landing']].forEach((a,i)=>{const x=M+i*3.05; card(s,x,1.9,2.85,3.4); tx(s,a[0],{x:x+0.2,y:2.05,w:2.5,h:0.5,fontSize:22,bold:true,fontFace:'Cambria'}); tx(s,a[1],{x:x+0.2,y:2.6,w:2.5,h:0.4,fontSize:13,color:'9A9A9A'}); tx(s,a[2]+' dmg',{x:x+0.2,y:3.15,w:2.5,h:0.7,fontSize:34,bold:true,fontFace:'Cambria'}); s.addShape(pres.ShapeType.rect,{x:x+0.2,y:4.05,w:2.45,h:0.1,fill:{color:'3A3A3E'},line:{color:'3A3A3E',width:0}}); s.addShape(pres.ShapeType.rect,{x:x+0.2,y:4.05,w:2.45*a[3]/30,h:0.1,fill:{color:'B3202A'},line:{color:'B3202A',width:0}}); tx(s,'cost '+a[3]+' of 100',{x:x+0.2,y:4.25,w:2.5,h:0.35,fontSize:13,color:'D8D8D8'}); tx(s,a[4],{x:x+0.2,y:4.65,w:2.5,h:0.5,fontSize:13,color:'9A9A9A'});});
tx(s,'Sprint, dash and attacks draw from the same bar. Run it dry and you are winded, so every swing is a decision.',{x:M,y:5.7,w:W-2*M,h:0.8,fontSize:18,color:'D8D8D8'});

// 8c puzzles
s=sl('Game'); T(s,'Four puzzles, each solved differently');
img(s,'v3/h2_hourglass_b.jpg',M,1.8,6.4,'Inverted Hourglass');
[['Mirror Gate','catch a liar in conversation'],['Weight of Trust','earn trust or lose the bridge'],['Inverted Hourglass','read the flicker, switch lanes'],['Lock of the Clean Slate','your last answer decides the ending']].forEach((a,i)=>{const y=1.9+i*0.95; tx(s,a[0],{x:7.4,y,w:5.2,h:0.4,fontSize:20,bold:true,fontFace:'Cambria'}); tx(s,a[1],{x:7.4,y:y+0.4,w:5.2,h:0.4,fontSize:15,color:'9A9A9A'});});
tx(s,'The hourglass overhead drains as the spikes are about to swap. Spikes hurt, they do not kill, so it teaches.',{x:M,y:5.7,w:W-2*M,h:0.8,fontSize:17,color:'D8D8D8'});

// 9 psychology
s=sl('Design'); T(s,'Built to be comfortable to play');
[['Competence','Adaptive help after repeated deaths. The static slows, hints appear.'],['Autonomy','Many valid answers. Your words choose the ending.'],['Relatedness','NPCs quote your earlier choices back to you.'],['Safety','Deaths show a supportive whisper, never a scolding.']].forEach((a,i)=>{const x=M+(i%2)*6.1,y=1.9+Math.floor(i/2)*2.2; card(s,x,y,5.8,1.9); tx(s,a[0],{x:x+0.3,y:y+0.25,w:5.2,h:0.5,fontSize:22,bold:true,fontFace:'Cambria'}); tx(s,a[1],{x:x+0.3,y:y+0.85,w:5.2,h:0.9,fontSize:15,color:'D8D8D8'});});
tx(s,'Self-determination theory, flow and goal-gradient. Sources in docs/PSYCHOLOGY.md.',{x:M,y:6.4,w:W-2*M,h:0.4,fontSize:12,color:'6E6E73'});

// 10 onboarding
s=sl('Design'); T(s,'A 60-second first run that teaches by doing');
img(s,'v3/ob2_controls_try.jpg',M,1.8,5.9,'Onboarding: try the controls'); img(s,'v3/ob4_comfort.jpg',M+6.1,1.8,5.9,'Onboarding: comfort settings');
tx(s,'Four steps, skippable. Keys light up as you press them, on keyboard or controller. Comfort presets, volume, shake and effects are set before the first death. Hints then appear only at the moment of need.',{x:M,y:5.55,w:W-2*M,h:1,fontSize:17,color:'D8D8D8'});

// 11 browser
s=sl('Browser'); T(s,'Why the browser, and how light it is');
[['60 Hz','fixed physics step, rendering decoupled'],['630 KB','main engine chunk, loads fast'],['0','installs, one link to play'],['75%','render scale option for weak laptops']].forEach((a,i)=>{const x=M+i*3.05; tx(s,a[0],{x,y:2.0,w:2.8,h:1.1,fontSize:48,bold:true,fontFace:'Cambria'}); tx(s,a[1],{x,y:3.2,w:2.7,h:1,fontSize:15,color:'D8D8D8'});});
['PixiJS (GPU render) and planck.js (Box2D physics)','Settings: resolution, audio in and out, post effects','Speech in and out with the Web Speech API','Same code runs headless for our automated playthrough test'].forEach((t,i)=>tx(s,t,{x:M,y:4.6+i*0.5,w:W-2*M,h:0.4,fontSize:16,color:'9A9A9A'}));

// 12 architecture
s=sl('Browser'); T(s,'Architecture: simulation never touches the screen');
const lay=[['Sim','physics, rules, level','testable headless'],['AI','mind, memory, guard','offline fallback'],['View','Pixi layers, shaders, skins','drop-in art'],['UI','menus, dialogue, hints','DOM overlay'],['Proxy','Vite middleware','holds the key']];
lay.forEach((a,i)=>{const x=M+i*2.45; card(s,x,2.2,2.25,2.6); tx(s,a[0],{x:x+0.2,y:2.4,w:1.9,h:0.5,fontSize:24,bold:true,fontFace:'Cambria',color:i==4?'B3202A':'F2F2F2'}); tx(s,a[1],{x:x+0.2,y:3.1,w:1.9,h:0.9,fontSize:14,color:'D8D8D8'}); tx(s,a[2],{x:x+0.2,y:4.1,w:1.9,h:0.6,fontSize:12,color:'9A9A9A'});});
tx(s,'Two dev lanes: art and story arrive as content files and skins, merged by one command. No code changes needed.',{x:M,y:5.3,w:W-2*M,h:0.8,fontSize:17,color:'D8D8D8'});

// 13 art
s=sl('Art'); T(s,'Black and white, never pixelated');
img(s,'34_free_shaders_godrays_and_glitching_unmaking.jpg',M,1.8,6.4,'Godrays and glitching Unmaking'); img(s,'02_prologue_rain_and_lanterns.jpg',M+6.6,1.8,5.3,'Rain and lanterns');
tx(s,'Limbo-inspired layers: fog, godrays, rain, a glitching wall. Cormorant Garamond for story, Jost for interface. Hero art is swappable per skin.',{x:M,y:5.7,w:W-2*M,h:0.9,fontSize:17,color:'D8D8D8'});

// 14 hero
s=sl('Art'); T(s,'Our hero and his animation sheets');
s.addImage({path:'hero_sheet.png',x:M,y:1.7,w:6.0,h:6.0*765/1360,altText:'Hero sprite sheet'}); s.addImage({path:'npc_sheet.png',x:M+6.2,y:1.7,w:5.7,h:5.7*765/1360,altText:'NPC sprite sheet'});
tx(s,'The artist sheet is the default hero now: walk, sprint, light, heavy, plunge and crouch frames play from the same skin system.',{x:M,y:5.6,w:W-2*M,h:0.6,fontSize:17,color:'D8D8D8'});

// 15 roadmap
s=sl('Future'); T(s,'What comes next');
[['Now','4 puzzles, 3 endings, combat with stamina, onboarding, voice, live AI with offline fallback'],['Next','More NPCs and side quests, the artist\'s NPC and environment art, ally help in combat'],['Then','Player-written NPCs, saved relationships across sessions, a second level'],['Later','Shared world memory between players, mobile touch controls, a level editor for story writers']].forEach((a,i)=>{const y=1.9+i*1.15; card(s,M,y,W-2*M,0.95); tx(s,a[0],{x:M+0.3,y:y+0.25,w:1.6,h:0.5,fontSize:22,bold:true,fontFace:'Cambria',color:i==0?'B3202A':'F2F2F2'}); tx(s,a[1],{x:M+2.2,y:y+0.28,w:W-2*M-2.5,h:0.5,fontSize:17,color:'D8D8D8'});});

// 16 close
s=sl('Close'); s.addImage({path:SS+'25_the_arbiter_asks_why_do_you_refuse_to_be_erased.jpg',x:6.6,y:1.9,w:6.0,h:3.375,altText:'The Arbiter'});
tx(s,'NPCs that listen.',{x:M,y:2.3,w:5.8,h:1.1,fontSize:44,bold:true,fontFace:'Cambria'}); tx(s,'A world that answers.',{x:M,y:3.3,w:5.8,h:1.1,fontSize:44,bold:true,fontFace:'Cambria',color:'B3202A'});
tx(s,'Play it now, in your browser.',{x:M,y:5.0,w:5.5,h:0.5,fontSize:18,color:'D8D8D8'});
tx(s,'github.com/authorabhikhyath-blip/WOX-HACK-26',{x:M,y:5.6,w:5.8,h:0.4,fontSize:13,color:'6E6E73'});

const notes=['Open on the title. One line: NPCs that think.','Name the three failures of scripted NPCs.','Show the JSON: this is the whole contract.','Play the Vane scene live if possible.','Trust changes the world: bridge up or down.','Walk the five boxes left to right.','Failover: we never show an error to the player.','Combat: show F4 hit boxes if asked about fairness.','Four attacks, one stamina pool. Cost is the strategy.','Hourglass is new: read the flicker, switch lanes.','Comfort: whispers, adaptive help, presets.','Onboarding: learn by pressing keys.','Browser is the feature: one link.','Sim, AI, view, UI, proxy.','Art direction and fonts.','The hero sheets from our artist.','Be honest about what is next.','Close and invite them to play.'];
ALL.forEach((sd,i)=>{ if(notes[i]) sd.addNotes(notes[i]); });
pres.writeFile({fileName:'The_Severance_Pitch.pptx'}).then(()=>applyTheme('The_Severance_Pitch.pptx',THEME)).then(()=>console.log('ok'));
