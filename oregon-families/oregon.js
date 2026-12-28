// Additional Oregon photographs are requested only when the viewer asks for them.
const Oregon = (() => {
  const cache = new Map();
  let ready = 0;
  function extract(p,data) {
    const photos = [];
    for (const ob of data.results) {
      const name = ob.taxon?.name;
      if (name!==p.name && !name?.startsWith(p.name+' ')) continue;
      for (const ph of ob.photos || []) {
        if (ph.hidden || !ph.attribution || !/^cc0$|^cc-by(-nc)?(-sa)?$/.test(ph.license_code)) continue;
        const match = /^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/(\d+)\/square\.(\w+)$/.exec(ph.url);
        if (!match || Number(match[1])!==ph.id || !Number.isInteger(ob.id)) continue;
        photos.push([match[1]+'/medium.'+match[2], ph.attribution, ph.license_code, ob.id]);
        break;
      }
    }
    return photos;
  }
  async function request(p) {
    if (Date.now()<ready) throw Error('Please wait a moment before requesting more photos.');
    ready = Date.now()+1200;
    const params = new URLSearchParams({taxon_id:p.id,place_id:10,quality_grade:'research',captive:false,
      photos:true,photo_license:'cc0,cc-by,cc-by-sa,cc-by-nc,cc-by-nc-sa',order_by:'votes',per_page:8});
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),12000);
    let data;
    try {
      const r = await fetch('https://api.inaturalist.org/v1/observations?'+params,
        {credentials:'omit',signal:controller.signal,referrerPolicy:'no-referrer'});
      if (r.status===429) ready=Date.now()+60000;
      if (!r.ok) throw Error();
      data = await r.json();
    } catch {
      throw Error('Could not load Oregon observations. Try again later.');
    } finally { clearTimeout(timer); }
    const photos = extract(p,data);
    if (!photos.length) throw Error('No matching Oregon photos with reusable licenses found.');
    return {...p,photos};
  }
  function load(p) {
    if (!cache.has(p.id)) cache.set(p.id,request(p).catch(error => {cache.delete(p.id); throw error}));
    return cache.get(p.id);
  }
  return {load,extract};
})();
