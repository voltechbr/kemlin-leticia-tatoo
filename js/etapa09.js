/* Etapa 09 — hero com rolagem suavizada e entradas diferentes por seção */
(function(){
  var reduce=matchMedia('(prefers-reduced-motion:reduce)').matches,wide=matchMedia('(min-width:901px) and (orientation:landscape)');
  var $$=function(s){return[].slice.call(document.querySelectorAll(s))};

  /* HERO: progresso da rolagem com inércia (lerp) → variável CSS --hp */
  var hero=document.getElementById('hero');
  if(hero&&!reduce){
    var cur=0,run=false,last=0;
    var target=function(){var h=hero.offsetHeight*.92;return Math.min(1,Math.max(0,scrollY/h))};
    var ease=function(p){return p*p*(3-2*p)};
    function step(t){
      var dt=Math.min(.05,(t-last)/1000||.016);last=t;
      var tg=wide.matches?target():0;cur+=(tg-cur)*(1-Math.exp(-dt*7));
      if(Math.abs(tg-cur)<.0008)cur=tg;
      hero.style.setProperty('--hp',ease(cur).toFixed(4));
      if(cur!==tg)requestAnimationFrame(step);else run=false;
    }
    var kick=function(){if(!run){run=true;last=performance.now();requestAnimationFrame(step)}};
    addEventListener('scroll',kick,{passive:true});addEventListener('resize',kick);kick();
  }

  /* ENTRADAS: cada bloco usa um movimento próprio (ver css/etapa09.css) */
  if(reduce||!('IntersectionObserver' in window))return;
  var map=[['.sobre__photo','curtain'],['.sobre__text h2','slide'],['.sobre__text .lead','rise'],['.sobre__text .textlink','rise'],
    ['.estilos__head > *','ghost'],['.styles > .style','row'],['.quote','focus'],['.depo .sec-head > *','ghost'],
    ['.agendar__intro > *','rise'],['.form','tilt'],['.sim-head > *','rise'],['.stg','focus'],['.sim-foot','rise']];
  var kids=new WeakMap();
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){(kids.get(e.target)||[]).forEach(function(k){k.classList.add('is-in')});io.unobserve(e.target)}})},{threshold:.16,rootMargin:'0px 0px -6% 0px'});
  map.forEach(function(m){$$(m[0]).forEach(function(el,i){
    el.setAttribute('data-enter',m[1]);el.style.setProperty('--ed',(i*110)+'ms');
    var ob=m[1]==='curtain'?el.parentElement:el; /* clip-path esconde o próprio elemento: observa o pai */
    kids.set(ob,(kids.get(ob)||[]).concat(el));io.observe(ob)})});
})();
