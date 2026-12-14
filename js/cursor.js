/* Cursor: máquina de tatuagem pequena, ponta exatamente no ponteiro (sem atraso, sem rastro) */
(function(){
  if(!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
  var el=document.createElement('div');el.className='cx';el.setAttribute('aria-hidden','true');
  el.innerHTML='<i class="cx__dot"></i><div class="cx__m"><svg viewBox="0 0 56 104" xmlns="http://www.w3.org/2000/svg"><g transform="translate(0 8)" stroke-linejoin="round" stroke-linecap="round">'
   +'<path d="M24 94V68" stroke="#ece3d9" stroke-width="1.4" fill="none"/><path d="M24 90 21 72H27Z" fill="#ece3d9" stroke="#050304" stroke-width=".6"/>'
   +'<path d="M19.4 72H28.6L29.6 47H18.4Z" fill="#4a0c1f" stroke="#ece3d9" stroke-width="1.2"/><path d="M14.5 47H33.5L35 39V21H13V39Z" fill="#1a060d" stroke="#ece3d9" stroke-width="1.2"/>'
   +'<rect x="15.5" y="9" width="7" height="22" rx="1.8" fill="#a3162f" stroke="#ece3d9" stroke-width="1"/><rect x="25.5" y="9" width="7" height="22" rx="1.8" fill="#a3162f" stroke="#ece3d9" stroke-width="1"/>'
   +'<rect x="12.5" y="5" width="23" height="3.4" rx="1" fill="#ece3d9"/><rect x="38.6" y="3" width="2.6" height="12" rx="1" fill="#d6246e"/></g></svg></div>';
  document.body.appendChild(el);document.documentElement.classList.add('cx-on');
  var TXT='input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea,select',LINK='a[href],button,label,summary,[role=button],.style,.work,.wp,.dz,.gx__frame,.gxl__btn,.gxl__x';
  var shown=false;
  addEventListener('pointermove',function(e){
    el.style.transform='translate3d('+e.clientX+'px,'+e.clientY+'px,0)';
    if(!shown){shown=true;el.classList.add('on')}
    var t=e.target,hide=t.closest&&(t.closest(TXT)||t.id==='simCanvas');
    el.classList.toggle('is-hidden',!!hide);
    el.classList.toggle('is-link',!hide&&!!(t.closest&&t.closest(LINK)));
  },{passive:true});
  document.addEventListener('pointerleave',function(){el.classList.remove('on');shown=false});
  document.addEventListener('pointerdown',function(e){
    el.classList.add('is-down');
    var r=document.createElement('i');r.className='cx__rip';el.appendChild(r);r.addEventListener('animationend',function(){r.remove()});
  });
  addEventListener('pointerup',function(){el.classList.remove('is-down')});
})();
