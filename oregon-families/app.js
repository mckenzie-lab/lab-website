'use strict';
const $ = id => document.getElementById(id);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link = (url,label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
const species = new Map(Object.values(plants).flat().map(p => [p.id,p]));
const storeKey = 'oregon-families-v1';
let state = {mode:'family',scope:'all',typed:false,clues:true,names:false,common:true,
             family:{},term:{},lastExamples:{},streak:0,best:0};
try { Object.assign(state,JSON.parse(localStorage.getItem(storeKey))); } catch {}
function save() {
  try { localStorage.setItem(storeKey,JSON.stringify(state)); }
  catch { $('save').textContent = 'Progress available for this session only'; }
}
const stats = () => state[state.mode];
const termMode = () => state.mode === 'term';
const label = f => termMode() ? notes[f][1] : f;
const key = i => 'ABCD'[i];
const words = value => value.trim().toLowerCase().replace(/\s+/g,' ');
const missed = () => Quiz.deck('missed',stats());
let page = 'practice', round, results, card, visibleNote, visibleNames;
// Latin and common names often give the family away. Keyword questions already state the family.
const namesShown = () => termMode() || visibleNames || card?.answer!==undefined;

function showPage(name) {
  page = name;
  for (const button of ['practice','guide','progress']) $(button).setAttribute('aria-pressed',name===button);
  $('quiz').hidden = name !== 'practice' || !card;
  $('summary').hidden = name !== 'practice' || !!card;
  $('reference').hidden = name !== 'guide';
  $('report').hidden = name !== 'progress';
  if (name === 'guide') guide();
  if (name === 'progress') report();
  window.scrollTo(0,0);
}
for (const name of ['practice','guide','progress']) $(name).onclick = () => showPage(name);

function modal(title, html, kind='') {
  $('title').textContent = title;
  $('content').innerHTML = html;
  $('dialog').className = kind;
  if (!$('dialog').open) $('dialog').showModal();
  $('dialog').scrollTop = 0;
}
$('close').onclick = () => $('dialog').close();
$('dialog').onclick = e => {
  if (e.target!==$('dialog')) return;
  const rect = e.target.getBoundingClientRect();
  if (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) e.target.close();
};

const imageURL = (photo,large=false) => 'https://inaturalist-open-data.s3.amazonaws.com/photos/'+
  (large ? photo[0].replace('/medium.','/large.') : photo[0]);
function credit([path,author,license]) {
  const rights = license==='cc0' ? 'publicdomain/zero/1.0/' : 'licenses/'+license.slice(3)+'/4.0/';
  return link('https://www.inaturalist.org/photos/'+path.split('/')[0],author)+' · '+
         link('https://creativecommons.org/'+rights,license.toUpperCase().replaceAll('-',' '));
}
function image(p,i=0,large=false,alt=p.name) {
  return `<img data-species="${p.id}" data-index="${i}" src="${esc(imageURL(p.photos[i],large))}" alt="${esc(alt)}">`;
}
function pictures(group,common=true) {
  return group.map(p => `<button class="plant" data-photo="${p.id}" aria-label="View photos of ${esc(p.name)}">
    <span class="frame">${image(p)}</span>
    <span class="caption"><i>${esc(p.name)}</i>${common&&p.common?`<span>${esc(p.common)}</span>`:''}</span>
  </button>`).join('');
}

// Update the question's photos in place so that they do not reload.
function labelPhotos() {
  const named = namesShown();
  $('examples').className = named ? 'photos' : 'photos unnamed';
  document.querySelectorAll('#examples .plant').forEach((button,i) => {
    const name = named ? card.examples[i].name : `plant ${i+1}`;
    button.setAttribute('aria-label',`View photos of ${name}`);
    const img = button.querySelector('img');
    if (img) img.alt = name;
  });
}

document.addEventListener('error',e => {
  const img = e.target;
  if (!img.dataset?.species || !img.isConnected) return;
  const p = img.closest('.full') ? viewer.p : species.get(+img.dataset.species);
  const i = +img.dataset.index;
  if (img.src.includes('/large.')) {
    img.src = imageURL(p.photos[i]);
  } else if (img.closest('.plant') && i+1<p.photos.length) {
    img.dataset.index = i+1;
    img.src = imageURL(p.photos[i+1]);
  } else {
    img.outerHTML = `<span class="missing">Photo unavailable</span>`;
  }
},true);

let viewer;
function zoom(p,i=0,back=null) {
  viewer = {p,i,back};
  const observation = p.photos[i][3];
  const position = page==='practice' && card && !back ? card.examples.findIndex(x=>x.id===p.id) : -1;
  const named = position<0 || namesShown();
  const title = named ? p.name : `Plant ${position+1}`;
  const arrows = p.photos.length>1 ? `<div class="row pager">
    <button id="previous" aria-label="Previous photo">Previous</button>
    ${i+1} / ${p.photos.length}
    <button id="following" aria-label="Next photo">Next</button></div>` : '';
  modal(title,`<div class="full">${image(p,i,true,title)}</div>
    <div class="row"><strong>${named?esc(p.common):''}</strong>${arrows}</div>
    <p class="source">${credit(p.photos[i])}</p>
    <div class="row photoSource"><span>${observation ? link('https://www.inaturalist.org/observations/'+observation,'Oregon observation') : 'Taxon gallery'}</span>
      <button id="region" class="secondary">${observation?'Taxon gallery':'Oregon photos'}</button></div>
    <div id="loadStatus" role="status"></div>
    <p>${link('https://www.inaturalist.org/taxa/'+p.id,'iNaturalist taxon')} ·
    ${link('https://www.inaturalist.org/observations?place_id=10&taxon_id='+p.id+'&quality_grade=research&captive=false',p.count.toLocaleString()+' Oregon observations')}</p>
    ${back?`<button class="secondary" data-family="${back}">Back to ${back}</button>`:''}`,'viewer');
  $('region').onclick = async () => {
    const original = species.get(p.id);
    if (observation) return zoom(original,0,back);
    const current = viewer;
    $('region').disabled = true;
    $('loadStatus').textContent = 'Loading Oregon observations…';
    try {
      const local = await Oregon.load(original);
      if ($('dialog').open && viewer===current && $('region')) zoom(local,0,back);
    } catch (error) {
      if (viewer!==current || !$('region')) return;
      $('loadStatus').textContent = error.message;
      $('region').disabled = false;
    }
  };
  if (arrows) {
    $('previous').onclick = () => turnPhoto(-1);
    $('following').onclick = () => turnPhoto(1);
  }
}
function turnPhoto(step) {
  const {p,i,back} = viewer;
  zoom(p,(i+step+p.photos.length)%p.photos.length,back);
  $(step>0?'following':'previous')?.focus({preventScroll:true});
}

function start(retry) {
  if (state.scope==='missed' && !missed().length) {state.scope='all';save();}
  round = retry || Quiz.round(state.scope,stats());
  results = [];
  advance();
}
function advance() {
  if (results.length === round.length) return summary();
  const family = round[results.length];
  card = Quiz.question(family,state.scope,state.lastExamples[family]);
  state.lastExamples[family] = card.examples.map(p=>p.id);
  save();
  visibleNote = state.clues;
  visibleNames = state.names;
  $('examples').innerHTML = pictures(card.examples,state.common);
  $('prompt').textContent = termMode() ? 'Which term fits this field note?' : 'Which family do these plants share?';
  $('guess').value = '';
  showPage('practice');
  render();
  if (state.typed && window.matchMedia('(pointer:fine)').matches) $('guess').focus({preventScroll:true});
}
function fieldNote(f,hideWord=false) {
  const [family,word,definition] = notes[f];
  const heading = hideWord ? `${f} (${family} family)` : word;
  return `<p class="field"><b>${heading}</b> &mdash; ${definition}</p>`;
}
function taxonomyNote(f) {
  const other = Quiz.broader[f];
  return other ? `<p class="taxonomy">OregonFlora recognizes ${f} separately. iNaturalist groups these plants under ${other}.</p>` : '';
}
function render() {
  const {family:f,choices,answer} = card;
  const graded = answer!==undefined;
  const index = results.length - Number(graded);
  $('number').textContent = `Question ${index+1} of ${round.length}`;
  $('track').innerHTML = round.map((_,i) => {
    if (results[i]) return results[i].ok ? '<span class="hit">✓</span>' : '<span class="miss">×</span>';
    return `<span class="${i===index?'current':''}">${i+1}</span>`;
  }).join('');
  $('score').textContent = results.filter(r=>r.ok).length+' correct';
  $('streak').textContent = state.streak+' in a row';
  labelPhotos();
  const noted = visibleNote || graded || termMode();
  const reveals = (namesShown() ? '' : '<button id="showNames">Show names</button>') +
    (noted ? '' : '<button id="hint">Show field note</button>');
  $('note').innerHTML = (reveals ? `<div class="reveals">${reveals}</div>` : '') +
    (noted ? fieldNote(f,termMode()&&!graded) : '');
  if ($('showNames')) $('showNames').onclick = () => {visibleNames=true;render()};
  if ($('hint')) $('hint').onclick = () => {visibleNote=true;render()};
  $('answers').hidden = state.typed;
  $('typed').hidden = !state.typed || graded;
  $('guess').placeholder = termMode()?'Botanical term':'Family name';
  $('answers').innerHTML = state.typed ? '' : choices.map((choice,i) => {
    const style = !graded?'':choice===f?'right':label(choice)===answer?'wrong':'dim';
    return `<button class="option ${style}" data-answer="${i}" ${graded?'disabled':''}>
      <kbd>${style==='right'?'✓':style==='wrong'?'×':key(i)+'.'}</kbd>${label(choice)}</button>`;
  }).join('');
  $('action').hidden = graded;
  $('feedback').innerHTML = '';
  if (graded) {
    const ok = results[index].ok;
    const lead = ok ? 'Correct' : answer ? 'Not quite' : 'Answer';
    $('feedback').innerHTML = `<div class="result">
      <div><strong class="${ok?'good':'bad'}">${lead}</strong> · <b>${label(f)}</b> · ${notes[f][0]} family
      ${!ok && state.typed && answer ? `<div>You entered “${esc(answer)}”</div>`:''}
      <p>${hints[f][0]}</p>${taxonomyNote(f)}</div>
      <button class="primary" id="next">${index===round.length-1?'See results':'Next question'}</button>
    </div>`;
    $('next').onclick = () => advance();
    $('next').focus({preventScroll:true});
    $('feedback').scrollIntoView({block:'nearest'});
  }
}
function grade(answer) {
  if (!card || card.answer!==undefined) return;
  const f = card.family;
  const ok = words(answer)===words(label(f));
  card.answer = answer;
  results.push({f,ok});
  Quiz.record(stats(),f,ok);
  state.streak = ok ? state.streak+1 : 0;
  state.best = Math.max(state.best,state.streak);
  save();
  render();
}
$('reveal').onclick = () => grade('');
$('typed').onsubmit = e => { e.preventDefault(); if ($('guess').value.trim()) grade($('guess').value.trim()); };
$('answers').onclick = e => {
  const button = e.target.closest('[data-answer]');
  if (button) grade(label(card.choices[+button.dataset.answer]));
};
function familyRow(f,detail) {
  return `<button data-family="${f}" class="entry"><b>${f}</b><small>${notes[f][0]} family</small>
    <span>${detail}</span></button>`;
}
function summary() {
  card = null;
  const wrong = results.filter(r=>!r.ok).map(r=>r.f);
  $('summary').innerHTML = `<p class="complete">Round complete</p>
    <h1>${results.length-wrong.length} of ${results.length} correct</h1>
    <div class="buttons">${wrong.length?'<button class="secondary" id="retry">Retry misses</button>':''}
    <button class="primary" id="again">New round</button></div>
    <div class="list">${results.map(({f,ok})=>familyRow(f,
      `<span class="${ok?'good':'bad'}">${ok?'✓':'×'} ${notes[f][1]}</span>`)).join('')}</div>`;
  $('again').onclick = () => start();
  if ($('retry')) $('retry').onclick = () => start(wrong);
  showPage('practice');
}

function guide() {
  const q = words($('search').value);
  const matches = Quiz.families.filter(f => [f,...notes[f],...hints[f]].some(t=>words(t).includes(q)) ||
      plants[f].some(p=>words(p.name+' '+p.common).includes(q))).sort();
  $('matches').textContent = matches.length===1?'1 family':matches.length+' families';
  $('families').innerHTML = matches.map(f=>familyRow(f,notes[f][1])).join('');
}
$('search').oninput = guide;
function profile(f) {
  const group = plants[f];
  modal(f,`<p>${notes[f][0]} family · Includes ${hints[f][1]}.</p>
    <div class="photos" data-parent="${f}">${pictures(group.slice(0,3))}</div>
    ${fieldNote(f)}<p>${hints[f][0]}</p>${taxonomyNote(f)}
    <details><summary>All ${group.length} species by Oregon observation count</summary>
      ${group.map(p=>`<button class="entry" data-photo="${p.id}" data-parent="${f}">
        <i>${esc(p.name)}</i><small>${esc(p.common)}</small><span>${p.count.toLocaleString()}</span></button>`).join('')}
    </details>`,'profile');
}
document.addEventListener('click', e=>{
  const family = e.target.closest('[data-family]');
  if (family) profile(family.dataset.family);
  const btn = e.target.closest('[data-photo]');
  if (btn) zoom(species.get(+btn.dataset.photo),Number(btn.querySelector('img')?.dataset.index||0),btn.closest('[data-parent]')?.dataset.parent);
});
function report() {
  const entries = Object.entries(stats());
  const count = field => entries.reduce((sum,[,v])=>sum+v[field],0);
  const attempts = count('tries');
  $('report').innerHTML = `<h1>Progress</h1>
    <p>${termMode()?'Keywords':'Families'} practiced · ${entries.length} of ${Quiz.families.length}</p>
    <div class="totals">${[[attempts,'Answers'],[attempts?Math.round(count('hits')/attempts*100)+'%':'—','Accuracy'],
      [entries.filter(([,v])=>v.level>=2).length,'Learned'],[state.best,'Best streak']].map(([n,t])=>`<div><b>${n}</b>${t}</div>`).join('')}</div>
    <p>Two right in a row = learned. Miss = back for review.</p>
    ${missed().length?`<button class="primary" id="review">Practice missed ${termMode()?'keywords':'families'} (${missed().length})</button>`:''}
    <div class="list">${entries.sort((a,b)=>a[1].level-b[1].level).map(([f,v])=>familyRow(f,
      `${v.hits}/${v.tries} · ${v.level===0?'Missed':v.due<=Date.now()?'Due':v.level>=2?'Learned':'Learning'}`)).join('')}</div>`;
  if ($('review')) $('review').onclick = () => {state.scope='missed';save();start()};
}

$('settings').onclick = () => {
  modal('Study settings',`<form id="preferences">
    <label>Identify<select id="mode"><option value="family">Plant families</option><option value="term">Botanical keywords</option></select></label>
    <label>Study deck<select id="scope"><option value="all">All ${Quiz.families.length} families</option>
    <option value="common">20 most observed families</option>
    <option value="missed">Missed items</option></select></label>
    <label>Answer style<select id="style"><option value="choose">Multiple choice</option><option value="type">Type answer</option></select></label>
    <label><input id="clues" type="checkbox"> Show field notes before answering</label>
    <label><input id="names" type="checkbox"> Always show plant names</label>
    <label><input id="common" type="checkbox"> Include common names</label>
    <p>Changing decks or quiz type starts a new round.</p>
    <button class="primary">Apply settings</button>
  </form>`);
  $('mode').value = state.mode;
  $('scope').value = state.scope;
  $('style').value = state.typed ? 'type' : 'choose';
  $('clues').checked = state.clues;
  $('names').checked = state.names;
  $('common').checked = state.common;
  $('mode').onchange = () => {
    $('clues').disabled = $('names').disabled = $('mode').value==='term';
    const empty = !Quiz.deck('missed',state[$('mode').value]).length;
    $('scope').options[2].disabled = empty;
    if (empty && $('scope').value==='missed') $('scope').value='all';
  };
  $('mode').onchange();
  $('preferences').onsubmit = e => {
    e.preventDefault();
    const reset = state.mode!==$('mode').value || state.scope!==$('scope').value;
    Object.assign(state,{mode:$('mode').value,scope:$('scope').value,typed:$('style').value==='type',
                         names:$('names').checked,common:$('common').checked,clues:$('clues').checked});
    save();
    $('dialog').close();
    if (reset) return start();
    if (card) {
      visibleNote = state.clues;
      visibleNames = state.names;
      $('examples').innerHTML = pictures(card.examples,state.common);
      render();
    }
    if (page==='progress') report();
  };
};
$('about').onclick = () => {
  const current = page==='practice' && card ? card.examples.map((p,i)=>
    `<p>${namesShown() ? `<i>${esc(p.name)}</i>` : `Plant ${i+1}`}<br>${p.photos.map(credit).join('<br>')}</p>`).join(''):'';
  modal('About & photo credits',`
    <h3>Which plants?</h3>
    <p>${species.size.toLocaleString()} vascular plant species in ${Quiz.families.length} families.
    Minimum 3 species per family, 10 wild, research-grade
    ${link('https://www.inaturalist.org/observations?place_id=10&taxon_id=211194&quality_grade=research&captive=false','Oregon iNaturalist records')} per species.</p>
    <h3>How often do they come up?</h3>
    <p>More records = better odds (including observer bias). No repeats from last time if there are 6+ species.</p>
    <p>Miss = due now. Correct = due in 1, 3, 7, 14, then 30 days.</p>
    <h3>Names and terminology</h3>
    <p>${link('https://oregonflora.org/pages/taxonomic-checklist.php','OregonFlora')} v2.4 for families, iNaturalist for unmatched genera.
    Traits vary within families. ${link('https://gobotany.nativeplanttrust.org/glossary/','Go Botany glossary')}</p>
    <h3>Keyboard shortcuts</h3>
    <p>A–D or 1–4 to answer. Enter to continue. ← → for photos.</p>
    <h3>Photo credits</h3>
    <p>iNaturalist photos worldwide. Click a picture for credits or <i>Oregon photos</i>.</p>
    ${current ? `<details><summary>Credits for this question</summary>${current}</details>` : ''}`, 'about');
};
document.addEventListener('keydown', e=>{
  if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
  if ($('dialog').open) {
    if ($('dialog').className==='viewer' && viewer.p.photos.length>1 && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      turnPhoto(e.key==='ArrowLeft'?-1:1);
    }
    return;
  }
  if (page!=='practice' || !card || e.target.tagName==='INPUT') return;
  if (card.answer!==undefined && e.key==='Enter' && (e.target===$('next') || e.target===document.body)) {
    e.preventDefault();
    advance();
  } else if (!state.typed && card.answer===undefined && /^[1-4a-d]$/i.test(e.key)) {
    e.preventDefault();
    grade(label(card.choices['1234ABCD'.indexOf(e.key.toUpperCase())%4]));
  }
});
start();
