/* 업무시스템 UI/UX 가이드 v2.1 — 공통 스크립트
   포함: 숫자 카운트업(data-count), 차트 툴팁(data-tip), 세그먼트 슬라이딩 필(NAV-03-C),
         좌측 메뉴 펼침(NAV-02), 탭 키보드 이동(NAV-03), 더보기 메뉴(NAV-05)
   사용: </body> 바로 앞에 <script src="/ui-guide/ui-guide.js"></script> 한 줄 */
(function () {
  function ready(f) { if (document.readyState !== 'loading') f(); else document.addEventListener('DOMContentLoaded', f); }
  ready(function () {
    /* 카운트업·툴팁·슬라이딩 필 */
    (function(){var rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
document.querySelectorAll('[data-count]').forEach(function(el){var t=parseFloat(el.getAttribute('data-count')),d=+(el.getAttribute('data-dec')||0),s=performance.now();function f(n){var p=Math.min(1,(n-s)/600),e=1-Math.pow(1-p,3);el.textContent=(t*(rm?1:e)).toLocaleString('ko-KR',{minimumFractionDigits:d,maximumFractionDigits:d});if(p<1&&!rm)requestAnimationFrame(f);}requestAnimationFrame(f);});
var tip=document.createElement('div');tip.className='ui-tip';tip.style.position='fixed';document.body.appendChild(tip);
document.addEventListener('mousemove',function(e){var el=e.target.closest&&e.target.closest('[data-tip]');if(!el){tip.style.opacity=0;return;}tip.innerHTML=el.getAttribute('data-tip');tip.style.left=e.clientX+'px';tip.style.top=(e.clientY-10)+'px';tip.style.opacity=1;});
document.querySelectorAll('.ui-tabs--seg').forEach(function(g){var ind=document.createElement('span');ind.className='ui-seg-ind';g.insertBefore(ind,g.firstChild);function m(){var a=g.querySelector('[aria-selected=true]');if(!a)return;ind.style.width=a.offsetWidth+'px';ind.style.transform='translateX('+(a.offsetLeft-3)+'px)';}g.querySelectorAll('[role=tab]').forEach(function(b){b.addEventListener('click',function(){g.querySelectorAll('[role=tab]').forEach(function(x){x.setAttribute('aria-selected',x===b?'true':'false');});m();});});setTimeout(m,60);m();});})();
    /* NAV-02 좌측 메뉴 펼침/접힘 */
    document.querySelectorAll('.ui-sidenav__btn').forEach(function(b){b.addEventListener('click',function(){var o=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',String(!o));document.getElementById(b.getAttribute('aria-controls')).hidden=o;});});
    /* NAV-03 탭 키보드 이동 */
    document.querySelectorAll('[role=tablist]').forEach(function(l){var t=[].slice.call(l.querySelectorAll('[role=tab]'));var p=document.querySelector('[data-p="'+l.dataset.g+'"]');function s(x){t.forEach(function(y){y.setAttribute('aria-selected',y===x);y.tabIndex=y===x?0:-1;});x.focus();if(p)p.textContent='‘'+x.textContent+'’ 탭 내용이 여기에 표시됩니다.';}t.forEach(function(x,i){x.onclick=function(){s(x)};x.onkeydown=function(e){if(e.key==='ArrowRight')s(t[(i+1)%t.length]);if(e.key==='ArrowLeft')s(t[(i-1+t.length)%t.length]);};});});
    /* NAV-05 더보기 메뉴 */
    document.querySelectorAll('.ui-dd > .ui-btn').forEach(function(b){var m=document.getElementById(b.getAttribute('aria-controls'));b.addEventListener('click',function(e){e.stopPropagation();var o=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',String(!o));m.hidden=o;});});document.addEventListener('keydown',function(e){if(e.key==='Escape')document.querySelectorAll('.ui-dd > .ui-btn').forEach(function(b){b.setAttribute('aria-expanded','false');document.getElementById(b.getAttribute('aria-controls')).hidden=true;});});
  });
})();
