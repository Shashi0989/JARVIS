/* Jarvis routing rules v0.2. Runs locally in the browser; no AI API calls. */
window.JarvisRouter = (() => {
  const specialists = [
    {id:'chatgpt',name:'ChatGPT',role:'Reasoning & coordination',tag:'GENERAL INTELLIGENCE',url:'https://chatgpt.com/',symbol:'✳',description:'General reasoning, planning, synthesis, analysis and task breakdown.'},
    {id:'claude',name:'Claude',role:'Coding & technical writing',tag:'TECHNICAL SPECIALIST',url:'https://claude.ai/',symbol:'C',description:'Code development, debugging, long-form writing and technical review.'},
    {id:'gemini',name:'Gemini',role:'Android & Google ecosystem',tag:'DEVICE & GOOGLE',url:'https://gemini.google.com/',symbol:'✧',description:'Google Workspace workflows, Android assistance and multimodal tasks.'},
    {id:'notebooklm',name:'NotebookLM',role:'Source-grounded research',tag:'KNOWLEDGE BASE',url:'https://notebooklm.google.com/',symbol:'▤',description:'Questions and synthesis grounded in notebooks and supplied sources.'},
    {id:'perplexity',name:'Perplexity',role:'Web & literature discovery',tag:'WEB RESEARCH',url:'https://www.perplexity.ai/',symbol:'⌕',description:'Current web discovery, paper finding and source exploration.'},
    {id:'meta',name:'Meta AI',role:'Social & visual assistance',tag:'SOCIAL & CREATIVE',url:'https://www.meta.ai/',symbol:'∞',description:'Social content, visual brainstorming and everyday assistance.'},
    {id:'deepseek',name:'DeepSeek',role:'Independent technical reasoning',tag:'MATH & CODE REVIEW',url:'https://chat.deepseek.com/',symbol:'◈',description:'Alternative mathematical approaches, coding ideas and independent checks.'}
  ];
  const rules = [
    {id:'notebooklm',words:['uploaded papers','these papers','my sources','source collection','literature review','compare these papers','according to the documents','in the pdf','in this pdf','from my documents','my research folder'],reason:'This task depends on analysing a defined collection of documents or sources.'},
    {id:'perplexity',words:['latest','recent papers','find papers','search the web','current','today','news','phd openings','vacancies','research groups','citations','literature search','arxiv','new publications','latest research'],reason:'This task requires discovering current web information or publications.'},
    {id:'claude',words:['debug','refactor','codebase','large code','python code','mathematica code','latex project','write code','implement','programming','technical writing','manuscript edit','proofread manuscript','review my code'],reason:'This task is primarily software development, code review or technical writing.'},
    {id:'deepseek',words:['derive','derivation','prove','mathematical','equation','symbolic','algorithm','numerical method','independent solution','cross-check calculation','solve this integral'],reason:'An independent mathematical or technical approach may be useful.'},
    {id:'gemini',words:['gmail','google drive','google docs','google sheets','android','phone settings','samsung','google workspace','calendar','google photos'],reason:'This task involves Android or Google ecosystem workflows.'},
    {id:'meta',words:['instagram','whatsapp status','reel','caption','social media','meme','visual idea','facebook','messenger'],reason:'This task is social, conversational or visual-content oriented.'}
  ];
  function classify(task){
    const t=task.toLowerCase();
    const matches=rules.filter(r=>r.words.some(w=>t.includes(w)));
    let primary='chatgpt',reason='This is a general reasoning, planning or synthesis task.';
    if(matches.length){primary=matches[0].id;reason=matches[0].reason;}
    // Technical science tasks benefit from a second, independent technical review.
    const technical=/qcd|physics|form factor|spectral density|cross.?section|decay width|branching ratio|feynman|integral|hamiltonian|dglap|lattice|mathematical|equation|derive|derivation/.test(t);
    const code=/code|python|mathematica|program|debug|script|algorithm/.test(t);
    const research=/paper|papers|literature|publication|arxiv|research|citation/.test(t);
    let secondary=null;
    if(primary==='perplexity' && research) secondary='notebooklm';
    else if(primary==='notebooklm') secondary='chatgpt';
    else if(technical && primary!=='deepseek') secondary='deepseek';
    else if(code && primary!=='claude') secondary='claude';
    else if(primary==='claude' && technical) secondary='deepseek';
    const p=specialists.find(x=>x.id===primary),s=secondary?specialists.find(x=>x.id===secondary):null;
    return {primary:p,secondary:s,reason,technical};
  }
  function makePrompt(task,route){
    return `You are acting as the ${route.primary.role} specialist in my personal multi-AI workflow.\n\nTASK\n${task}\n\nINSTRUCTIONS\n- Address the task directly and state important assumptions.\n- Distinguish verified facts from estimates or uncertainty.\n- For research claims, identify primary sources and do not invent citations.\n- For calculations or code, show enough working to make the result checkable.\n- If the task requires an action in another app or an external account, explain the steps; do not claim to have performed it.\n- Finish with a concise result and any checks still needed.`;
  }
  return {specialists,classify,makePrompt};
})();
