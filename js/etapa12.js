/* Etapa 12 — galeria editorial (revelação, paralaxe, lupa, lightbox) e seção da artista */
(function(){
  var $=function(s,r){return(r||document).querySelector(s)},$$=function(s,r){return[].slice.call((r||document).querySelectorAll(s))};
  var reduce=matchMedia('(prefers-reduced-motion:reduce)').matches,fine=matchMedia('(hover:hover) and (pointer:fine)').matches;
  var gal=$('#gal'),art=$('#artista');

  /* ---------- revelação ---------- */
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.14,rootMargin:'0px 0px -6% 0px'});
    if(gal){gal.classList.add('is-ready');$$('.gx,.gal__quote,.gal__fine',gal).forEach(function(el){io.observe(el)})}
    if(art){art.classList.add('is-ready');io.observe(art)}
  }

  /* ---------- paralaxe leve (um rAF, só o que está na tela) ---------- */
  var frames=$$('.gx',gal||document.body),word=$('.gal__word',gal||document.body),tick=false;
  function onScroll(){
    tick=false;var vh=innerHeight;
    frames.forEach(function(f){var r=f.getBoundingClientRect();if(r.bottom<-80||r.top>vh+80)return;
      f.style.setProperty('--p',Math.max(-1,Math.min(1,((r.top+r.height/2)/vh-.5)*2)).toFixed(3))});
    if(word&&gal){var g=gal.getBoundingClientRect();if(g.bottom>0&&g.top<vh)word.style.setProperty('--gy',((g.top/vh)*-1).toFixed(3))}
    if(art){var a=$('.art__fig',art).getBoundingClientRect();if(a.bottom>0&&a.top<vh)art.style.setProperty('--p',Math.max(-1,Math.min(1,((a.top+a.height/2)/vh-.5)*2)).toFixed(3))}
  }
  if(!reduce){addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(onScroll)}},{passive:true});addEventListener('resize',onScroll);onScroll()}

  /* ---------- lupa ---------- */
  var Z=2.3;
  if(fine&&gal){
    $$('.gx__frame',gal).forEach(function(fr){
      var img=$('img',fr),lp=$('.gx__loupe',fr),L=0;
      function move(e){
        if(!img.naturalWidth)return;
        var r=img.getBoundingClientRect(),fb=fr.getBoundingClientRect();
        L=lp.offsetWidth;
        var s=Math.max(r.width/img.naturalWidth,r.height/img.naturalHeight);
        var ox=(r.width-img.naturalWidth*s)/2,oy=(r.height-img.naturalHeight*s)/2;
        var px=(e.clientX-r.left-ox)/s,py=(e.clientY-r.top-oy)/s;
        lp.style.left=(e.clientX-fb.left-L/2)+'px';lp.style.top=(e.clientY-fb.top-L/2-L*.15)+'px';
        lp.style.backgroundSize=(img.naturalWidth*s*Z)+'px '+(img.naturalHeight*s*Z)+'px';
        lp.style.backgroundPosition=(-(px*s*Z-L/2))+'px '+(-(py*s*Z-L/2))+'px';
      }
      fr.addEventListener('pointerenter',function(){lp.style.backgroundImage='url("'+(img.currentSrc||img.src)+'")'});
      fr.addEventListener('pointermove',function(e){fr.classList.add('is-lupa');move(e)});
      fr.addEventListener('pointerleave',function(){fr.classList.remove('is-lupa')});
    });
  }

  /* ---------- lightbox ---------- */
  if(!gal)return;
  var figs=$$('.gx',gal),idx=0,box=null,imgEl,noEl,tEl,mEl,cEl,startX=null;
  function build(){
    box=document.createElement('div');box.className='gxl';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Galeria ampliada');
    box.innerHTML='<span class="gxl__count"></span><button type="button" class="gxl__x" aria-label="Fechar">×</button>'
      +'<button type="button" class="gxl__btn gxl__prev" aria-label="Anterior"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>'
      +'<div class="gxl__img"><img alt=""></div>'
      +'<div class="gxl__cap"><span class="gx__no"></span><span class="gx__t"></span><span class="gx__m"></span></div>'
      +'<button type="button" class="gxl__btn gxl__next" aria-label="Próxima"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>';
    document.body.appendChild(box);
    imgEl=$('.gxl__img img',box);noEl=$('.gx__no',box);tEl=$('.gx__t',box);mEl=$('.gx__m',box);cEl=$('.gxl__count',box);
    box.addEventListener('click',function(e){
      if(e.target.closest('.gxl__prev'))go(-1);else if(e.target.closest('.gxl__next'))go(1);
      else if(e.target.closest('.gxl__x')||e.target===box||e.target.classList.contains('gxl__img'))close();
    });
    box.addEventListener('touchstart',function(e){startX=e.touches[0].clientX},{passive:true});
    box.addEventListener('touchend',function(e){if(startX==null)return;var d=e.changedTouches[0].clientX-startX;startX=null;if(Math.abs(d)>50)go(d<0?1:-1)});
  }
  function show(i,dir){
    idx=(i+figs.length)%figs.length;var f=figs[idx],im=$('img',f);
    function apply(){
      imgEl.src=im.currentSrc||im.src;imgEl.alt=im.alt;
      noEl.textContent=f.dataset.n;tEl.textContent=$('.gx__t',f).textContent;mEl.textContent=$('.gx__m',f).textContent;
      cEl.textContent=f.dataset.n+' / '+String(figs.length).padStart(2,'0');
      imgEl.style.setProperty('--dx',(dir>0?'-':'')+'0px');imgEl.classList.remove('is-out');
    }
    if(dir&&!reduce){imgEl.style.setProperty('--dx',dir>0?'-28px':'28px');imgEl.classList.add('is-out');setTimeout(apply,220)}else apply();
  }
  function go(d){show(idx+d,d)}
  function open(i){if(!box)build();show(i,0);box.hidden=false;document.body.style.overflow='hidden';$('.gxl__x',box).focus()}
  function close(){box.hidden=true;imgEl.removeAttribute('src');document.body.style.overflow='';var f=$('.gx__frame',figs[idx]);f&&f.focus({preventScroll:true})}
  figs.forEach(function(f,i){
    var fr=$('.gx__frame',f);
    fr.addEventListener('click',function(){open(i)});
    fr.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();open(i)}});
  });
  addEventListener('keydown',function(e){
    if(!box||box.hidden)return;
    if(e.key==='Escape')close();else if(e.key==='ArrowRight')go(1);else if(e.key==='ArrowLeft')go(-1);
  });
})();
