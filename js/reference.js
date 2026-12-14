/* Etapa 07 — nome do hero se afasta ao rolar; galeria horizontal guiada pelo scroll; eco nos títulos */
(function(){
  var reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  var wide=matchMedia('(min-width:901px) and (orientation:landscape)');
  var hero=document.getElementById('hero'),g=document.getElementById('hgal');

  /* títulos com eco */
  if(!reduce&&'IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('echo');io.unobserve(e.target)}})},{threshold:.4});
    document.querySelectorAll('.display').forEach(function(el){io.observe(el)});
  }
  if(reduce)return;

  var tick=false,last=scrollY,vel=0,works=[],folio,total=0;
  function measure(){
    if(!g)return;
    folio=g.querySelector('.folio');
    if(!wide.matches){g.classList.remove('hgal--on');g.style.removeProperty('--hgal-h');return}
    g.classList.add('hgal--on');
    works=[].slice.call(folio.querySelectorAll('.work'));
    total=Math.max(0,folio.scrollWidth-innerWidth);
    g.style.setProperty('--hgal-h',(innerHeight+total)+'px');
  }
  function frame(){
    tick=false;
    var y=scrollY;vel=vel*.8+Math.abs(y-last)*.2;last=y;
    if(g&&g.classList.contains('hgal--on')){
      var p=Math.min(1,Math.max(0,-g.getBoundingClientRect().top/total));
      folio.style.setProperty('--tx',(-p*total).toFixed(1)+'px');
      folio.style.setProperty('--mb',Math.min(vel*.12,5).toFixed(1)+'px');
      var vw=innerWidth;
      works.forEach(function(w){var r=w.getBoundingClientRect(),d=Math.abs(r.left+r.width/2-vw/2)/(vw*.55);w.style.setProperty('--f',Math.max(0,1-d).toFixed(2))});
      if(vel>.3)requestAnimationFrame(frame)
    }
  }
  function req(){if(!tick){tick=true;requestAnimationFrame(frame)}}
  addEventListener('scroll',req,{passive:true});
  addEventListener('resize',function(){measure();req()});
  addEventListener('load',function(){measure();req()});
  measure();req();
})();
