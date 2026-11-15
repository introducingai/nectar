/* Run before styles paint. Storage denial must never prevent the page loading. */
(function(){
  var root=document.documentElement;
  var system=window.matchMedia('(prefers-color-scheme: dark)');
  var choice='system';
  try{var saved=localStorage.getItem('nectar-theme');if(['light','dark','system'].includes(saved))choice=saved;}catch(e){}
  function apply(){root.dataset.theme=choice==='system'?(system.matches?'dark':'light'):choice;}
  apply();
  system.addEventListener('change',function(){if(choice==='system')apply();});
  document.addEventListener('DOMContentLoaded',function(){
    var control=document.getElementById('theme-choice');control.value=choice;
    control.addEventListener('change',function(){choice=control.value;apply();try{localStorage.setItem('nectar-theme',choice);}catch(e){}});
  });
})();
