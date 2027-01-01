/* Jamm only. Basic consent mode: no Google tag or queue until express consent. */
(function () {
  'use strict';
  const root = document.getElementById('jamm-ga4-prefs');
  if (!root || window.__jammGa4Started) return;
  window.__jammGa4Started = true;
  const id = root.dataset.measurementId || '';
  const key = 'jamm.ga4.choice.v1';
  const ttl = 180 * 86400000;
  const controls = ['open','panel','description','deny','allow','status'].map(k => document.getElementById('jamm-ga4-' + k));
  if (controls.some(x => !x) || !/^G-[A-Z0-9]{6,20}$/.test(id)) return;
  const [open,panel,description,deny,allow,status] = controls;
  const words = {
    fr:['Autoriser Google Analytics pour mesurer les visites et contacts, sans champs personnels ? Refuser ne bloque aucun service.','Refuser','Accepter','Choix enregistré.','Le navigateur interdit la sauvegarde du choix.'],
    en:['Allow Google Analytics to measure visits and contact actions without form details? Declining does not block any service.','Decline','Accept','Choice saved.','Your browser blocks saving this choice.'],
    es:['¿Permitir Google Analytics para medir visitas y contactos sin datos de formularios? Rechazar no bloquea servicios.','Rechazar','Aceptar','Preferencia guardada.','El navegador impide guardarla.'],
    it:['Consentire Google Analytics per misurare visite e contatti senza dati dei moduli? Il rifiuto non blocca i servizi.','Rifiuta','Accetta','Scelta salvata.','Il browser impedisce il salvataggio.'],
    ar:['هل تسمح بقياس الزيارات والتواصل عبر Google Analytics دون بيانات النماذج؟ الرفض لا يمنع الخدمات.','رفض','قبول','تم حفظ الاختيار.','المتصفح يمنع حفظ الاختيار.'],
    wo:['Ndax nga nangul Google Analytics ngir xam limu ñëw ak jokkoo, te du jël mbir yi nga bind ci formulaire? Su nga bañee, sa liggéey du taxaw.','Bañ','Nangu','Denc nañu sa tànneef.','Navigateur bi tere na denc.']
  };
  const lang = (document.documentElement.lang || 'fr').split('-')[0];
  const w = words[lang] || words.en;
  description.textContent=w[0]; deny.textContent=w[1]; allow.textContent=w[2];
  const blocked = () => navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes' || navigator.globalPrivacyControl === true;
  const isHost = location.protocol === 'https:' && ['jammimmo.com','www.jammimmo.com'].includes(location.hostname);
  // Arbitrary queries, fragments and unknown paths never initialise a Google tag.
  function pageContext() {
    if (!isHost || location.hash) return null;
    const u = new URL(location.href);
    const source = ['google','facebook','linkedin','instagram','direct','whatsapp','tiktok','newsletter'];
    const medium = ['organic','organic_social','referral','email','social','none'];
    const campaign = ['jamm_acquisition_janvier'];
    const safe = {utm_source:source,utm_medium:medium,utm_campaign:campaign};
    for (const [k,v] of u.searchParams) {
      if (!Object.hasOwn(safe,k) || !safe[k].includes(v) || u.searchParams.getAll(k).length !== 1) return null;
    }
    let path = u.pathname.replace(/\/$/,'') || '/';
    path = path.replace(/^\/(en|es|it|ar|wo)(?=\/|$)/,'') || '/';
    // ListingsView changes the URL to untrusted free-text queries. Never load Google there.
    const fixed = ['/','/contact','/trouver-mon-bien','/proprietaires','/estimation','/budget','/frais-acquisition','/rentabilite','/securite-fonciere','/favoris','/comparer','/cookies','/confidentialite','/a-propos','/services'];
    const property = /^\/biens\/[a-zA-Z0-9_-]{1,64}$/.test(path);
    if (!property && !fixed.includes(path)) return null;
    let referrer = '';
    try {
      const ref = new URL(document.referrer);
      if (['www.google.com','google.com','www.google.sn','www.facebook.com','facebook.com','m.facebook.com','l.facebook.com','www.linkedin.com','www.instagram.com','l.instagram.com'].includes(ref.hostname) && ref.protocol === 'https:') referrer = ref.origin;
    } catch {}
    const params = {page_location:'https://jammimmo.com'+(property?'/biens/detail':path),page_title:property?'Bien immobilier':('Jamm Immo '+path),page_referrer:referrer,language:lang,send_to:id};
    if (u.searchParams.has('utm_source')) params.campaign_source = u.searchParams.get('utm_source');
    if (u.searchParams.has('utm_medium')) params.campaign_medium = u.searchParams.get('utm_medium');
    if (u.searchParams.has('utm_campaign')) params.campaign_name = u.searchParams.get('utm_campaign');
    return {params, property, path};
  }
  function readChoice() {
    try { const v=JSON.parse(localStorage.getItem(key)||'null'); return v && (v.choice==='yes'||v.choice==='no') && Number.isFinite(v.at) && Date.now()-v.at>=0 && Date.now()-v.at<=ttl ? v.choice : null; } catch { return null; }
  }
  let consent = readChoice(), loaded=false;
  const disableKey = 'ga-disable-'+id;
  function event(name,extra={}) {
    const page=pageContext();
    if (!loaded || readChoice()!=='yes' || blocked() || !page || window[disableKey]) return false;
    window.gtag('event',name,{...page.params,...extra});
    return true;
  }
  function activate() {
    const page=pageContext();
    if (loaded || consent!=='yes' || readChoice()!=='yes' || blocked() || !page) return;
    // Fail closed if an unrelated Google tag already exists.
    if (window.gtag || window.dataLayer) return;
    loaded=true; window[disableKey]=false;
    window.dataLayer=[];
    window.gtag=function(){window.dataLayer.push(arguments);};
    window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    window.gtag('set',{ads_data_redaction:true,url_passthrough:false,page_location:page.params.page_location,page_referrer:page.params.page_referrer,page_title:page.params.page_title});
    window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    window.gtag('js',new Date());
    window.gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,cookie_expires:15552000,cookie_update:false,page_location:page.params.page_location,page_referrer:page.params.page_referrer,page_title:page.params.page_title});
    const script=document.createElement('script');
    script.async=true; script.referrerPolicy='no-referrer'; script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);
    script.id='jamm-google-tag'; document.head.appendChild(script);
    event('page_view');
    if (page.property) event('property_view');
  }
  function deleteAnalyticsCookies() {
    try {
      for (const cookie of document.cookie.split(';')) {
        const name=cookie.split('=')[0].trim();
        if (!/^_ga(?:_[A-Za-z0-9]+)?$/.test(name)) continue;
        for (const domain of ['', '; domain=jammimmo.com', '; domain=www.jammimmo.com']) document.cookie=name+'=; Max-Age=0; path=/; Secure; SameSite=Lax'+domain;
      }
    } catch {}
  }
  function stop() {
    window[disableKey]=true;
    if (isHost) deleteAnalyticsCookies();
    if (loaded) {
      // Disable collection before reload, then clear provider cookies.
      window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
      location.reload();
    }
  }
  function choose(choice) {
    try { localStorage.setItem(key,JSON.stringify({choice,at:Date.now()})); }
    catch { status.textContent=w[4]; stop(); return; }
    consent=choice; status.textContent=w[3]; panel.hidden=true;
    if (choice==='yes' && !blocked()) activate(); else stop();
  }
  open.addEventListener('click',()=>{panel.hidden=!panel.hidden;});
  deny.addEventListener('click',()=>choose('no'));
  allow.addEventListener('click',()=>choose('yes'));
  window.addEventListener('storage',e=>{if(e.key===key && readChoice()!=='yes'){consent=readChoice();stop();}});
  document.addEventListener('click',e=>{
    const el=e.target?.closest?.('[data-track]');
    if (!el || el.closest('[data-chat-private]')) return;
    const action=el.dataset.track;
    if(action==='phone.tapped'||action==='whatsapp.tapped') {
      const page=pageContext();
      const contact_surface=page?.property?'listing':['/budget','/estimation','/trouver-mon-bien','/frais-acquisition','/rentabilite','/securite-fonciere'].includes(page?.path)?'tool':'other';
      event('contact_click',{contact_method:action==='phone.tapped'?'phone':'whatsapp',contact_surface});
    }
  }, {passive:true});
  const startedForms=new WeakSet();
  function formStart(e) {
    const form=e.target?.closest?.('form[data-jamm-ga4-form]');
    if (!form || form.closest('[data-chat-private]') || startedForms.has(form)) return;
    if (event('form_start')) startedForms.add(form);
  }
  document.addEventListener('input',formStart,{passive:true});
  document.addEventListener('change',formStart,{passive:true});
  window.addEventListener('jamm:ga4:lead-confirmed',()=>event('generate_lead'));
  let searched=false;
  window.addEventListener('jamm:ga4:search-performed',()=>{
    if (!searched && pageContext()?.path==='/' && event('search_performed')) searched=true;
  });
  const allowedTools={'/budget':'budget','/estimation':'estimation','/trouver-mon-bien':'match','/frais-acquisition':'acquisition_cost','/rentabilite':'yield'};
  const completed=new Set();
  window.addEventListener('jamm:ga4:tool-completed',()=>{
    const tool=allowedTools[pageContext()?.path];
    if (tool && !completed.has(tool) && event('tool_completed',{tool})) completed.add(tool);
  });
  if (blocked()) {root.hidden=true;stop();return;}
  if (consent===null) panel.hidden=false;
  if (consent==='yes') activate();
})();
