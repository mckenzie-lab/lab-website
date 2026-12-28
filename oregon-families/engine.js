const Quiz = (() => {
  const families = Object.keys(plants);
  // OregonFlora treats some groups as separate families that iNaturalist combines.
  // Keep the broader alternative out of the distractors for either family.
  const broader = {Hydrophyllaceae:'Boraginaceae', Viscaceae:'Santalaceae',
                   Valerianaceae:'Caprifoliaceae', Parnassiaceae:'Celastraceae'};
  const total = f => plants[f].reduce((n,p) => n+p.count, 0);
  const weights = Object.fromEntries(families.map(f => [f,Math.sqrt(total(f))]));

  // Sequential weighted draws without replacement.
  function sample(pool, size, weight = () => 1) {
    const remaining = pool.slice(), result = [];
    while (remaining.length && result.length < size) {
      let target = Math.random() * remaining.reduce((n,item) => n+weight(item),0);
      const index = remaining.findIndex(item => (target -= weight(item)) < 0);
      result.push(...remaining.splice(index,1));
    }
    return result;
  }

  function deck(scope, stats) {
    if (scope === 'common') return families.slice(0,20);
    if (scope === 'missed') return families.filter(f => stats[f]?.level === 0);
    return families;
  }

  function round(scope, stats, now = Date.now()) {
    const pool = deck(scope,stats);
    const due = pool.filter(f => stats[f]?.due <= now);
    const review = sample(due, 4, f => stats[f].level ? 1 : 3);
    const fresh = sample(pool.filter(f => !stats[f]), 10-review.length, f => weights[f]);
    const chosen = [...review,...fresh];
    const fill = pool.filter(f => stats[f] && !chosen.includes(f)).sort((a,b) => stats[a].due - stats[b].due);
    return sample([...chosen,...fill].slice(0,10),10);
  }

  function question(family, scope, previousIds=[]) {
    const group = plants[family];
    const examples = [], genera = new Set();
    // Use all available alternatives before repeating a species from last time.
    const fresh = group.filter(p => !previousIds.includes(p.id));
    while (examples.length < 3) {
      const pool = examples.length < fresh.length ? fresh : group;
      const [plant] = sample(pool.filter(p => !examples.includes(p)),1,
        p => p.count * (genera.has(p.name.split(' ')[0]) ? 0.25 : 1));
      examples.push(plant);
      genera.add(plant.name.split(' ')[0]);
    }
    const others = deck(scope==='missed'?'all':scope,{}).filter(f => f!==family && broader[f]!==family && broader[family]!==f);
    const choices = sample([...sample(others,3,f=>weights[f]),family],4);
    return {family, examples, choices};
  }

  function record(stats, f, correct, now=Date.now()) {
    const old = stats[f] || {tries:0, hits:0, level:0};
    const level = correct ? Math.min(5,old.level+1) : 0;
    stats[f] = {tries:old.tries+1, hits:old.hits+Number(correct), level,
                due:now+[0,1,3,7,14,30][level]*86400000};
  }
  return {families, broader, deck, round, question, record};
})();
