import type { Look } from './types';
import { SCORM_WRAPPER } from '@/lib/scorm/runtime';

/** The SCORM 1.2 / 2004 API finder and reporter, shared with every other package the app builds. */
export const SCORM_JS = SCORM_WRAPPER;

const safeFont = (f: string) => f.replace(/[;{}<>"]/g, '');
export function css(l: Look): string {
  return `:root{--primary:${l.primary};--accent:${l.accent};--bg:${l.bg};--surface:${l.surface};--alt:${l.surfaceAlt};--text:${l.text};--muted:${l.muted};--line:${l.border};--ok:${l.success};--bad:${l.danger}}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--surface);color:var(--text);font:16px/1.6 ${safeFont(l.font)}}
h1,h2,h3{line-height:1.2;margin:0 0 12px;letter-spacing:-.01em}h1{font-size:clamp(1.9rem,5vw,2.8rem);font-weight:700}h2{font-size:1.55rem;font-weight:650}h3{font-size:1.1rem;font-weight:650}p{margin:0 0 14px}
button{font:inherit;color:inherit;cursor:pointer}:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.top{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.top-in{max-width:860px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px}.top b{font-weight:650}.top span{color:var(--muted)}
.prog{height:3px;background:var(--alt)}.prog i{display:block;height:100%;width:0;background:var(--primary);transition:width .2s linear}
main{max-width:860px;margin:0 auto;padding:0 20px 96px}section.lesson{padding:56px 0 8px;border-top:1px solid var(--line)}section.lesson:first-of-type{border-top:0;padding-top:28px}
.lno{font-size:13px;font-weight:600;color:var(--primary);margin-bottom:6px}
.block{margin:26px 0}.hero{border-radius:16px;overflow:hidden;background:var(--bg);border:1px solid var(--line)}.hero .art{aspect-ratio:16/6;width:100%;display:block}.hero .art svg,.hero .art img{width:100%;height:100%;object-fit:cover;display:block}.hero .copy{padding:26px 28px 30px}
.eyebrow{font-size:13px;font-weight:600;color:var(--primary);margin-bottom:8px}.lead{font-size:1.1rem;color:var(--muted);max-width:60ch}
ul.pts{list-style:none;padding:0;margin:0;display:grid;gap:10px}ul.pts li{display:flex;gap:12px;align-items:flex-start;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
ul.pts li:before{content:'';flex:none;width:20px;height:20px;margin-top:2px;border-radius:50%;background:var(--primary) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5.5 10.5l3 3 6-6.5' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/100% no-repeat}
.callout{border-radius:14px;padding:20px 22px;background:linear-gradient(135deg,var(--primary),var(--accent));color:#fff}.callout b{display:block;font-size:13px;opacity:.9;margin-bottom:4px}.callout p{margin:0;font-size:1.05rem}
.hint{font-size:13px;color:var(--muted);margin-bottom:10px}
.flips{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;perspective:900px}
.flip{position:relative;min-height:150px;border:0;padding:0;background:none;text-align:left}.flip .in{position:relative;width:100%;min-height:150px;transform-style:preserve-3d;transition:transform .6s}.flip[aria-pressed=true] .in{transform:rotateY(180deg)}
.flip .f,.flip .b{position:absolute;inset:0;padding:18px;border-radius:14px;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:flex;align-items:center;font-weight:600}
.flip .f{background:var(--bg);border:1px solid var(--line)}.flip .b{background:var(--primary);color:#fff;transform:rotateY(180deg);font-weight:500}
details.acc{background:var(--bg);border:1px solid var(--line);border-radius:12px;margin:10px 0;overflow:hidden}details.acc summary{cursor:pointer;padding:14px 18px;font-weight:600;list-style:none;display:flex;justify-content:space-between;gap:10px}
details.acc summary::-webkit-details-marker{display:none}details.acc summary:after{content:'+';font-size:1.3rem;line-height:1;color:var(--primary)}details.acc[open] summary:after{content:'\\2212'}details.acc .ab{padding:0 18px 16px;color:var(--muted)}details[open] .ab{animation:rise .35s both}
ol.steps{list-style:none;margin:0;padding:0;counter-reset:s}ol.steps li{position:relative;padding:0 0 22px 54px;counter-increment:s}ol.steps li:before{content:counter(s);position:absolute;left:0;top:0;width:36px;height:36px;border-radius:50%;background:var(--primary);color:#fff;display:grid;place-items:center;font-weight:650}
ol.steps li:after{content:'';position:absolute;left:17px;top:40px;bottom:4px;width:2px;background:var(--line)}ol.steps li:last-child:after{display:none}ol.steps p{margin:0;color:var(--muted)}
.opt{display:flex;align-items:flex-start;gap:12px;width:100%;text-align:left;margin:8px 0;padding:14px 16px;background:var(--surface);border:1px solid var(--line);border-radius:12px;transition:border-color .15s,background .15s}.opt:hover:not(:disabled){border-color:var(--primary)}
.opt.sel{border-color:var(--primary);background:var(--bg)}.opt.ok{border-color:var(--ok);background:#ecf8f1}.opt.bad{border-color:var(--bad);background:#fdf0f0;animation:shake .35s}.opt .k{flex:none;width:22px;height:22px;border-radius:6px;border:2px solid var(--line);margin-top:1px}.opt.sel .k{background:var(--primary);border-color:var(--primary)}.opt.ok .k{background:var(--ok);border-color:var(--ok)}.opt.bad .k{background:var(--bad);border-color:var(--bad)}
.box{background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:22px}.box h3{margin-bottom:10px}
.fb{margin-top:12px;padding:12px 14px;border-radius:10px;font-size:.95rem;animation:rise .3s both}.fb.ok{background:#ecf8f1;color:#115c3a}.fb.bad{background:#fdf0f0;color:#8a1f1f}
.btn{display:inline-flex;align-items:center;gap:8px;padding:11px 20px;border-radius:10px;border:1px solid var(--primary);background:var(--primary);color:#fff;font-weight:600}.btn:disabled{opacity:.45;cursor:not-allowed}.btn.o{background:var(--surface);color:var(--text);border-color:var(--line)}
.quiz{margin:56px 0 0;padding:34px 0 0;border-top:1px solid var(--line)}.qmeta{display:flex;justify-content:space-between;color:var(--muted);font-size:14px;margin-bottom:8px}.qbar{height:6px;background:var(--alt);border-radius:9px;overflow:hidden;margin-bottom:18px}.qbar i{display:block;height:100%;background:var(--primary);transition:width .4s}
.res{text-align:center;padding:10px 0}.ring{width:150px;height:150px;border-radius:50%;margin:0 auto 14px;display:grid;place-items:center;font-size:2.4rem;font-weight:700;background:conic-gradient(var(--c) calc(var(--p)*1%),var(--alt) 0)}.ring span{width:122px;height:122px;border-radius:50%;background:var(--surface);display:grid;place-items:center}
.foot{margin-top:40px;font-size:13px;color:var(--muted)}
.js .rv{opacity:0;transform:translateY(16px);transition:opacity .6s ease,transform .6s ease}.js .rv.in{opacity:1;transform:none}.js .rv.d1{transition-delay:.08s}.js .rv.d2{transition-delay:.16s}
@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@keyframes shake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*:before,*:after{animation:none!important;transition:none!important}.js .rv{opacity:1;transform:none}.flip[aria-pressed=true] .in{transform:none}.flip[aria-pressed=true] .f{display:none}.flip .b{transform:none}.flip:not([aria-pressed=true]) .b{display:none}}
@media (max-width:560px){main{padding:0 16px 80px}.hero .copy{padding:20px}.hero .art{aspect-ratio:16/8}}`;
}

/** ES5, no dependencies. Builds everything with createElement/textContent, so course text can never inject markup. */
export const MAIN_JS = String.raw`(function(){
var C=window.COURSE,root=document.getElementById('app');document.documentElement.className+=' js';
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function h(tag,attrs,kids){var e=document.createElement(tag),k;if(attrs)for(k in attrs){if(k==='text')e.textContent=attrs[k];else if(k==='html')e.innerHTML=attrs[k];else e.setAttribute(k,attrs[k]);}
 if(kids)for(var i=0;i<kids.length;i++)if(kids[i])e.appendChild(kids[i]);return e;}
var connected=Scorm.init();
var io=('IntersectionObserver' in window)?new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){x.target.className+=' in';io.unobserve(x.target);}});},{threshold:.12}):null;
function rv(e,d){e.className+=' rv'+(d?' d'+d:'');if(io)io.observe(e);else e.className+=' in';return e;}
function letters(a){return a.map(function(i){return String.fromCharCode(97+i);}).join(',');}
var B={
 hero:function(b){var art=h('div',{'class':'art','aria-hidden':'true',html:b.svg||''});var d=h('div',{'class':'hero'},[art,h('div',{'class':'copy'},[b.eyebrow&&h('div',{'class':'eyebrow',text:b.eyebrow}),h('h1',{text:b.title}),h('p',{'class':'lead',text:b.text})])]);return d;},
 text:function(b){return h('div',null,[b.heading&&h('h2',{text:b.heading})].concat(b.body.map(function(t){return h('p',{text:t});})));},
 list:function(b){return h('div',null,[b.heading&&h('h2',{text:b.heading}),h('ul',{'class':'pts'},b.items.map(function(t,i){return rv(h('li',{text:t}),i%3);}))]);},
 callout:function(b){return h('div',{'class':'callout',role:'note'},[b.label&&h('b',{text:b.label}),h('p',{text:b.text})]);},
 flip:function(b){return h('div',null,[h('h2',{text:b.heading}),h('p',{'class':'hint',text:b.hint||''}),h('div',{'class':'flips'},b.cards.map(function(c){
  var btn=h('button',{'class':'flip',type:'button','aria-pressed':'false'},[h('span',{'class':'in'},[h('span',{'class':'f',text:c.front}),h('span',{'class':'b',text:c.back})])]);
  btn.onclick=function(){btn.setAttribute('aria-pressed',btn.getAttribute('aria-pressed')==='true'?'false':'true');};return btn;}))]);},
 accordion:function(b){return h('div',null,[h('h2',{text:b.heading})].concat(b.items.map(function(it){return h('details',{'class':'acc'},[h('summary',{text:it.q}),h('div',{'class':'ab',text:it.a})]);})));},
 steps:function(b){return h('div',null,[h('h2',{text:b.heading}),h('ol',{'class':'steps'},b.items.map(function(s,i){return rv(h('li',null,[h('h3',{text:s.title}),h('p',{text:s.body})]),i%3);}))]);},
 scenario:function(b){var fb=h('div',{'aria-live':'polite'});var box=h('div',{'class':'box'},[h('h3',{text:b.heading}),h('p',{text:b.story})]);
  var opts=b.options.map(function(o){var btn=h('button',{'class':'opt',type:'button'},[h('span',{'class':'k','aria-hidden':'true'}),h('span',{text:o.text})]);
   btn.onclick=function(){opts.forEach(function(x){x.className='opt';});btn.className='opt '+(o.correct?'ok':'bad');fb.innerHTML='';fb.appendChild(h('div',{'class':'fb '+(o.correct?'ok':'bad'),text:o.feedback}));};return btn;});
  opts.forEach(function(o){box.appendChild(o);});box.appendChild(fb);return box;},
 check:function(b){var fb=h('div',{'aria-live':'polite'});var box=h('div',{'class':'box'},[b.heading&&h('div',{'class':'eyebrow',text:b.heading}),h('h3',{text:b.question})]);
  var opts=b.options.map(function(o){var btn=h('button',{'class':'opt',type:'button'},[h('span',{'class':'k','aria-hidden':'true'}),h('span',{text:o.text})]);
   btn.onclick=function(){opts.forEach(function(x){x.className='opt';});btn.className='opt '+(o.correct?'ok':'bad');fb.innerHTML='';fb.appendChild(h('div',{'class':'fb '+(o.correct?'ok':'bad'),text:(o.correct?'Correct. ':'Not quite. ')+b.explain}));};return btn;});
  opts.forEach(function(o){box.appendChild(o);});box.appendChild(fb);return box;}
};
var main=h('main'),sections=[];
C.lessons.forEach(function(l,li){var sec=h('section',{'class':'lesson',id:'l-'+l.id,'aria-labelledby':'t-'+l.id});
 if(li>0){sec.appendChild(h('div',{'class':'lno',text:'Lesson '+li+' of '+(C.lessons.length-1)}));sec.appendChild(h('h2',{id:'t-'+l.id,text:l.title}));}
 else sec.setAttribute('aria-label',l.title);
 l.blocks.forEach(function(b){var el=B[b.t](b);var w=h('div',{'class':'block'},[el]);if(b.t!=='hero')rv(w);sec.appendChild(w);});
 main.appendChild(sec);sections.push(sec);});
var top=h('header',{'class':'top'},[h('div',{'class':'top-in'},[h('b',{text:C.title}),h('span',{id:'lbl',text:'Welcome'})]),h('div',{'class':'prog',role:'progressbar','aria-label':'Course progress','aria-valuemin':'0','aria-valuemax':'100','aria-valuenow':'0'},[h('i')])]);
/* ---------- final quiz ---------- */
var quiz=h('section',{'class':'quiz',id:'quiz','aria-labelledby':'t-quiz'});quiz.appendChild(h('h2',{id:'t-quiz',text:'Final quiz'}));
var qa=h('div');quiz.appendChild(qa);main.appendChild(quiz);rv(quiz);
var qi=0,right=0,picked=[],done=false;
function startQuiz(){qi=0;right=0;picked=[];showQ();}
function showQ(){qa.innerHTML='';var q=C.quiz[qi];picked=[];
 var box=h('div',{'class':'box'});box.appendChild(h('div',{'class':'qmeta'},[h('span',{text:'Question '+(qi+1)+' of '+C.quiz.length}),h('span',{text:q.kind==='multi'?'Select all that apply':'Select one'})]));
 box.appendChild(h('div',{'class':'qbar'},[h('i',{style:'width:'+(qi/C.quiz.length*100)+'%'})]));box.appendChild(h('h3',{text:q.prompt}));
 var fb=h('div',{'aria-live':'polite'}),check=h('button',{'class':'btn',type:'button',disabled:'disabled',text:'Check answer'}),locked=false;
 var opts=q.options.map(function(t,i){var b=h('button',{'class':'opt',type:'button','aria-pressed':'false'},[h('span',{'class':'k','aria-hidden':'true'}),h('span',{text:t})]);
  b.onclick=function(){if(locked)return;if(q.kind==='single'){picked=[i];opts.forEach(function(x){x.className='opt';x.setAttribute('aria-pressed','false');});}
   else{var at=picked.indexOf(i);if(at>-1)picked.splice(at,1);else picked.push(i);}
   opts.forEach(function(x,k){var on=picked.indexOf(k)>-1;x.className='opt'+(on?' sel':'');x.setAttribute('aria-pressed',on?'true':'false');});check.disabled=!picked.length;};return b;});
 opts.forEach(function(o){box.appendChild(o);});box.appendChild(fb);var row=h('div',{style:'margin-top:16px'});row.appendChild(check);box.appendChild(row);qa.appendChild(box);
 check.onclick=function(){locked=true;var a=picked.slice().sort(),c=q.correct.slice().sort(),ok=a.join()===c.join();if(ok)right++;
  opts.forEach(function(o,k){var isC=q.correct.indexOf(k)>-1,isP=picked.indexOf(k)>-1;o.disabled=true;o.className='opt'+(isC?' ok':(isP?' bad':''));});
  fb.appendChild(h('div',{'class':'fb '+(ok?'ok':'bad'),text:(ok?'Correct. ':'Not quite. ')+q.explain}));Scorm.interaction(qi,q.id,'choice',letters(a),ok);
  check.textContent=qi+1<C.quiz.length?'Next question':'See my result';check.disabled=false;check.onclick=function(){qi++;if(qi<C.quiz.length)showQ();else showResult();};};}
function showResult(){qa.innerHTML='';var r=Scorm.score(right,C.quiz.length,C.passMark);var pct=Math.round(right/C.quiz.length*100),pass=pct>=C.passMark;done=pass;
 var ring=h('div',{'class':'ring',style:'--p:'+pct+';--c:'+(pass?'var(--ok)':'var(--bad)')},[h('span',{text:pct+'%'})]);
 var again=h('button',{'class':'btn o',type:'button',text:'Try the quiz again'});again.onclick=startQuiz;
 var box=h('div',{'class':'box res'},[ring,h('h3',{text:pass?'You passed':'Not passed yet'}),h('p',{text:'You answered '+right+' of '+C.quiz.length+' correctly. The pass mark is '+C.passMark+'%.'}),pass?h('p',{text:'Your result has been recorded. You can close this window.'}):again]);qa.appendChild(box);
 if(pass)Scorm.location('done');}
startQuiz();
root.appendChild(top);root.appendChild(main);
if(!connected){main.appendChild(h('p',{'class':'foot',text:'Preview mode: this page is not connected to an LMS, so progress and results are not saved.'}));}
/* ---------- progress, bookmark, resume ---------- */
var bar=top.querySelector('.prog'),fill=bar.firstChild,lbl=document.getElementById('lbl'),lastLoc='',tick=0;
function names(){return sections.map(function(s,i){return i===0?'Welcome':C.lessons[i].title;}).concat(['Final quiz']);}
var N=names(),secs=sections.concat([quiz]);
function update(){tick=0;var de=document.documentElement,max=de.scrollHeight-innerHeight,p=max>0?Math.min(100,Math.max(0,scrollY/max*100)):100;fill.style.width=p+'%';bar.setAttribute('aria-valuenow',String(Math.round(p)));
 var cur=0;for(var i=0;i<secs.length;i++){if(secs[i].getBoundingClientRect().top<innerHeight*.4)cur=i;}lbl.textContent=N[cur];
 if(String(cur)!==lastLoc&&!done){lastLoc=String(cur);Scorm.location(lastLoc);}}
addEventListener('scroll',function(){if(!tick)tick=requestAnimationFrame(update);},{passive:true});addEventListener('resize',update);
var saved=connected?Scorm.location():'';if(saved&&/^\d+$/.test(saved)&&secs[+saved]&&+saved>0){var at=secs[+saved];setTimeout(function(){window.scrollTo(0,at.getBoundingClientRect().top+scrollY-60);update();},60);}
update();
var closed=false;function bye(){if(closed)return;closed=true;Scorm.finish();}addEventListener('beforeunload',bye);addEventListener('pagehide',bye);
})();`;
