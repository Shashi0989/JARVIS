(() => {
  const $ = id => document.getElementById(id);
  const input=$('taskInput'), routeButton=$('routeButton'), resultSection=$('resultSection'), routeResult=$('routeResult');
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const specialists=window.JarvisRouter.specialists;
  $('specialistGrid').innerHTML=specialists.map(a=>`<article class="specialist"><div class="specialist-top"><span class="ai-symbol">${esc(a.symbol)}</span><span class="tag">${esc(a.tag)}</span></div><h3>${esc(a.name)}</h3><p>${esc(a.description)}</p></article>`).join('');
  let currentRoute=null;
  function routeTask(){
    const task=input.value.trim();
    if(!task){input.focus();input.placeholder='Type a task first, then choose Find my AI…';return;}
    currentRoute=window.JarvisRouter.classify(task);
    const prompt=window.JarvisRouter.makePrompt(task,currentRoute);
    const secondary=currentRoute.secondary?`<div class="route-secondary"><strong>Optional second opinion:</strong> ${esc(currentRoute.secondary.name)} — ${esc(currentRoute.secondary.role)}.</div>`:'';
    routeResult.innerHTML=`<article class="result-card"><div class="route-label">PRIMARY SPECIALIST</div><div class="route-primary"><span class="ai-symbol">${esc(currentRoute.primary.symbol)}</span><h3>${esc(currentRoute.primary.name)}</h3></div><p class="route-description">${esc(currentRoute.reason)} ${esc(currentRoute.primary.description)}</p>${secondary}<div class="route-actions"><button class="secondary-button accent" id="copyPrompt">Copy prepared prompt</button><button class="secondary-button" id="openPrimary">Open ${esc(currentRoute.primary.name)} ↗</button>${currentRoute.secondary?`<button class="secondary-button" id="openSecondary">Open ${esc(currentRoute.secondary.name)} ↗</button>`:''}</div></article><p class="muted tiny">Jarvis has prepared a handoff. Nothing has been sent yet. Review the prompt before sharing it with an AI provider.</p>`;
    $('copyPrompt').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(prompt);$('copyPrompt').textContent='Copied ✓';}catch(e){fallbackCopy(prompt);$('copyPrompt').textContent='Select and copy prompt';}});
    $('openPrimary').addEventListener('click',()=>openHandoff(currentRoute.primary,prompt));
    if(currentRoute.secondary)$('openSecondary').addEventListener('click',()=>openHandoff(currentRoute.secondary,prompt));
    resultSection.classList.remove('hidden');resultSection.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function fallbackCopy(text){const t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove();}
  function openHandoff(ai,prompt){
    // Copy first where supported; opening the provider is always an explicit user action.
    if(navigator.clipboard?.writeText)navigator.clipboard.writeText(prompt).catch(()=>{});
    window.open(ai.url,'_blank','noopener,noreferrer');
  }
  routeButton.addEventListener('click',routeTask);
  input.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')routeTask();});
  $('resetButton').addEventListener('click',()=>{input.value='';resultSection.classList.add('hidden');input.focus();});
  const dialog=$('helpDialog');$('helpButton').addEventListener('click',()=>dialog.showModal());$('closeHelp').addEventListener('click',()=>dialog.close());
  const voiceButton=$('voiceButton'),voiceLabel=$('voiceLabel'),voiceStatus=$('voiceStatus');
  const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SpeechRecognition){voiceButton.disabled=true;voiceButton.title='Speech recognition is not supported in this browser. Please use text input.';voiceStatus.textContent='Voice recognition unavailable here; text input works normally.';}
  else{
    const recognition=new SpeechRecognition();recognition.lang=navigator.language||'en-IN';recognition.interimResults=true;recognition.continuous=false;
    let listening=false;
    recognition.onstart=()=>{listening=true;voiceButton.classList.add('listening');voiceLabel.textContent='Listening…';voiceStatus.textContent='Speak your task. Tap again to stop.';};
    recognition.onresult=e=>{let finalText='';for(let i=e.resultIndex;i<e.results.length;i++)finalText+=e.results[i][0].transcript;input.value=finalText;};
    recognition.onerror=e=>{voiceStatus.textContent=e.error==='not-allowed'?'Microphone permission was denied. You can continue by typing.':'Voice input stopped: '+e.error;};
    recognition.onend=()=>{listening=false;voiceButton.classList.remove('listening');voiceLabel.textContent='Speak';if(!voiceStatus.textContent.startsWith('Microphone'))voiceStatus.textContent=input.value?'Voice captured. Review the text before routing.':'Voice input stopped.';};
    voiceButton.addEventListener('click',()=>{if(listening)recognition.stop();else{voiceStatus.textContent='';try{recognition.start();}catch(e){voiceStatus.textContent='Could not start voice input. Try again or type instead.';}}});
  }
  if('serviceWorker' in navigator && location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
})();
