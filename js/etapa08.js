/* Etapa 08 — interações: parede do estúdio, residentes, protocolo e lightbox */
(function(){
  var $=function(s,r){return(r||document).querySelector(s)},$$=function(s,r){return[].slice.call((r||document).querySelectorAll(s))};
  var reduce=matchMedia('(prefers-reduced-motion:reduce)').matches,fine=matchMedia('(hover:hover) and (pointer:fine)').matches;
  var wall=$('#wall'),resid=$('.resid'),orbit=$('#orbit');

  /* entrada: cada bloco recebe .in ao aparecer */
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.2});
  [wall,resid,orbit].forEach(function(el){el&&io.observe(el)});

  /* parede: inclinação pelo mouse (desktop) e profundidade pelo scroll */
  if(wall&&!reduce){
    if(fine)wall.addEventListener('pointermove',function(e){var r=wall.getBoundingClientRect();
      wall.style.setProperty('--mx',((e.clientX-r.left)/r.width-.5).toFixed(3));wall.style.setProperty('--my',((e.clientY-r.top)/r.height-.5).toFixed(3))});
    if(fine)wall.addEventListener('pointerleave',function(){wall.style.setProperty('--mx',0);wall.style.setProperty('--my',0)});
  }
  var tick=false;
  function onScroll(){
    tick=false;var vh=innerHeight;
    if(wall){var r=wall.getBoundingClientRect();if(r.bottom>0&&r.top<vh)wall.style.setProperty('--py',(((r.top+r.height/2)/vh-.5)*-.9).toFixed(3))}
    if(resid){var q=resid.getBoundingClientRect();if(q.bottom>0&&q.top<vh)resid.style.setProperty('--p',(((q.top+q.height/2)/vh-.5)*1.6).toFixed(3))}
  }
  if(!reduce){addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(onScroll)}},{passive:true});onScroll()}

  /* protocolo: um passo ativo por vez, troca sozinho até o visitante interagir */
  if(orbit){
    var nodes=$$('.node',orbit),lines=$$('.line',orbit),cur=1,auto=true,timer=null;
    function set(n,user){
      if(user)auto=false;cur=n;orbit.dataset.active=n;
      nodes.forEach(function(el){el.classList.toggle('is-on',+el.dataset.n===n)});
      lines.forEach(function(el){el.classList.toggle('is-on',+el.dataset.n===n)});
      orbit.classList.remove('kick');void orbit.offsetWidth;orbit.classList.add('kick');
    }
    nodes.forEach(function(el){var n=+el.dataset.n;
      el.addEventListener('click',function(){set(n,true)});
      el.addEventListener('pointerenter',function(){if(fine)set(n,true)});
      el.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();set(n,true)}})});
    set(1);
    if(!reduce)timer=setInterval(function(){if(auto&&orbit.classList.contains('in'))set(cur%3+1)},3400);
  }

  /* lightbox */
  var lb=$('#lb'),lbi=lb&&$('img',lb);
  function open(src,alt){lbi.src=src;lbi.alt=alt||'';lb.hidden=false;document.body.style.overflow='hidden'}
  function close(){lb.hidden=true;lbi.removeAttribute('src');document.body.style.overflow=''}
  if(lb){
    document.addEventListener('click',function(e){
      var img=e.target.closest&&e.target.closest('.wp img:not(.slot__logo), .hgal .work img');
      if(img)open(img.currentSrc||img.src,img.alt);
      else if(e.target===lb||e.target.classList.contains('lb__x'))close();
    });
    addEventListener('keydown',function(e){if(e.key==='Escape'&&!lb.hidden)close()});
  }
})();
