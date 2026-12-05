// app.js - BCAPrime app logic (extracted from index.html).
// Must load AFTER env.js and supabase-config.js (Supabase auth + data).
console.info('[BCAPrime] app.js v79 loaded ✔');
// Unified College Constants & Helpers (backed by lib/colleges.js & src/constants/colleges.ts)
const BCA_COLLEGES_MOD = (typeof window !== 'undefined' && window.BCA_COLLEGES_MODULE) || {
  BCA_BASE_COLLEGES: [
    ['all', 'All Colleges'],
    ['amity', 'Amity University'],
    ['adbu', 'Assam Don Bosco University'],
    ['avviare', 'Avviare Educational Hub'],
    ['banasthali', 'Banasthali Vidyapith'],
    ['bvp', 'Bharati Vidyapeeth'],
    ['bitmesra', 'BIT Mesra'],
    ['cu', 'Chandigarh University'],
    ['chitkara', 'Chitkara University'],
    ['christ', 'Christ University'],
    ['davv', 'DAVV (Devi Ahilya Vishwavidyalaya)'],
    ['gauhati', 'Gauhati University'],
    ['glocal', 'Glocal University'],
    ['goa', 'Goa University'],
    ['geu', 'Graphic Era University'],
    ['hpu', 'Himachal Pradesh University'],
    ['kiit', 'KIIT University'],
    ['kuk', 'Kurukshetra University'],
    ['manipur', 'Manipur University'],
    ['mizoram', 'Mizoram University'],
    ['nagaland', 'Nagaland University'],
    ['nirma', 'Nirma University'],
    ['pu', 'Panjab University'],
    ['patna', 'Patna University'],
    ['pondi', 'Pondicherry University'],
    ['rgu', 'Rajiv Gandhi University'],
    ['smu', 'Sikkim Manipal University'],
    ['srm', 'SRM Institute of Science and Technology'],
    ['tripura', 'Tripura University'],
    ['uok', 'University of Kashmir'],
    ['kerala', 'University of Kerala']
  ],
  mergeColleges: function(b, c) { return b; },
  getCollegeBadgeData: function(id, name) { return { monogram: 'BC', color: '#2563eb' }; },
  formatCollegeName: function(id) { return id || 'All Colleges'; }
};

const ONBOARDING_COLLEGES = BCA_COLLEGES_MOD.BCA_BASE_COLLEGES.filter(c => c[0] !== 'all');
let colleges = BCA_COLLEGES_MOD.BCA_BASE_COLLEGES.slice();

function getCollegeBadgeData(id, name) {
  if (typeof window !== 'undefined' && window.BCA_COLLEGES_MODULE && window.BCA_COLLEGES_MODULE.getCollegeBadgeData) {
    return window.BCA_COLLEGES_MODULE.getCollegeBadgeData(id, name);
  }
  return { monogram: (name && name.slice(0, 2).toUpperCase()) || 'BC', color: '#2563eb', logo: null };
}
function renderCollegeLogoBadge(id, name, opts) {
  if (typeof window !== 'undefined' && window.BCA_COLLEGES_MODULE && window.BCA_COLLEGES_MODULE.renderCollegeLogoBadge) {
    return window.BCA_COLLEGES_MODULE.renderCollegeLogoBadge(id, name, opts);
  }
  const b = getCollegeBadgeData(id, name);
  const cls = (opts && opts.className) || 'bca-college-logo-badge';
  return `<span class="${cls}" style="background:${b.color};">${b.monogram}</span>`;
}

const BLOCKED_COLLEGE_VALUES = new Set([
  'all', 'all college', 'all colleges', 'other', 'others',
  'other affiliated college', 'none', 'n/a', 'na', 'unknown',
  'test', 'testing', 'demo', 'sample', 'college', 'university', 'null', 'undefined'
]);

function isValidCollegeName(val) {
  const raw = String(val || '').trim();
  if (!raw) return false;
  const lower = raw.toLowerCase();
  const stripped = lower.replace(/^custom-/, '').replace(/-/g, ' ').trim();
  if (BLOCKED_COLLEGE_VALUES.has(lower) || BLOCKED_COLLEGE_VALUES.has(stripped)) return false;
  const alphaCount = (stripped.match(/[a-z]/g) || []).length;
  if (alphaCount < 2) return false;
  const isKnownId = colleges.some(c => c[0] !== 'all' && String(c[0]).toLowerCase() === lower);
  if (!isKnownId && alphaCount < 3) return false;
  return true;
}
window.isValidCollegeName = isValidCollegeName;

function isValidSemesterValue(val) {
  const s = String(val || '').trim();
  return ['1', '2', '3', '4', '5', '6'].includes(s);
}
window.isValidSemesterValue = isValidSemesterValue;

/* Dynamic college synchronization with Supabase custom_colleges */
let approvedCustomColleges = [];
async function loadCloudColleges() {
  if (!supabaseClient) return;
  try {
    let { data, error } = await supabaseClient.from('custom_colleges').select('id, name, status, logo_url').eq('status', 'approved');
    if (error) {
      const fallback = await supabaseClient.from('custom_colleges').select('id, name, status').eq('status', 'approved');
      data = fallback.data;
      error = fallback.error;
    }
    if (!error && Array.isArray(data)) {
      approvedCustomColleges = data;
      if (window.BCA_COLLEGES_MODULE && typeof window.BCA_COLLEGES_MODULE.registerCustomCollegeLogos === 'function') {
        window.BCA_COLLEGES_MODULE.registerCustomCollegeLogos(data);
      }
      syncGlobalCollegesList();
      renderColleges();
      renderOnboardingColleges();
      renderSubjectFilter();
      render();
    }
  } catch (e) {
    console.warn('[BCAPrime] loadCloudColleges error:', e);
  }
}

function syncGlobalCollegesList() {
  const localCustom = [];
  try {
    const raw = JSON.parse(localStorage.getItem('bca-custom-colleges') || '[]');
    raw.forEach(c => {
      if (Array.isArray(c) && c.length === 2) {
        localCustom.push({ id: c[0], name: c[1] });
      }
    });
  } catch (_e) {}

  const combinedCustom = [...approvedCustomColleges, ...localCustom];
  if (typeof window !== 'undefined' && window.BCA_COLLEGES_MODULE && window.BCA_COLLEGES_MODULE.mergeColleges) {
    colleges = window.BCA_COLLEGES_MODULE.mergeColleges(BCA_COLLEGES_MOD.BCA_BASE_COLLEGES, combinedCustom);
  }
}

/* Helper to dispatch admin activity telegram notifications (fire-and-forget) */
function sendAdminTelegramAlert(type, payload) {
  try {
    fetch('/api/telegram-admin-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: type, payload: payload || {} })
    }).catch(function(err) {
      console.warn('[BCAPrime] Admin Telegram alert network error (silently ignored):', err);
    });
  } catch (e) {
    console.warn('[BCAPrime] Admin Telegram alert dispatch error (silently ignored):', e);
  }
}
window.sendAdminTelegramAlert = sendAdminTelegramAlert;
    JSON.parse(localStorage.getItem('bca-custom-colleges')||'[]').forEach(college=>{if(Array.isArray(college)&&college.length===2&&!colleges.some(c=>c[0]===college[0]))colleges.push(college)});
    /* ---- Subject-wise finder ----
       Subjects ab sirf database se aate hain (admin-approved / public).
       Koi bhi hard-coded subject list nahi — college + semester ki
       subjects admin approval ke baad hi dikhti hai. */
    /* Cloud-approved subjects so the whole app shares them across devices.
       NOTE: student ke pending subjects screen par NAHI dikhte — sirf admin
       approve karne ke baad public ho kar sabko dikhta hai. */
    let cloudSubjects=[];
    async function loadCloudSubjects(){
      if(typeof supabaseClient==='undefined'||!supabaseClient)return;
      try{
        const {data,error}=await supabaseClient.from('subjects').select('*').eq('is_public',true);
        if(error)throw error;
        cloudSubjects=data||[];
        renderSubjectFilter();renderSubjectCards();
        try{updateUploadSubjects()}catch(e){}
      }catch(error){console.warn('Could not load cloud subjects.',error.message)}
    }
    function submitSubjectToCloud(sem,name){
      if(typeof supabaseClient==='undefined'||!supabaseClient)return false;
      const uid=accountSession&&accountSession.uid?accountSession.uid:'';
      const key=typeof state!=='undefined'&&state.college?String(state.college):'all';
      const exists=cloudSubjects.some(s=>String(s.semester)===String(sem)&&s.is_public&&normSubject(s.name)===normSubject(name));
      const cleanName=String(name||'').trim();
      if(typeof trackEvent==='function'){
        trackEvent('subject_add','attempt',{name:cleanName,semester:Number(sem),college:key});
      }
      if(exists||!cleanName){
        if(typeof trackEvent==='function'){
          trackEvent('subject_add','failed',{name:cleanName,semester:Number(sem),college:key,error_message:exists?'Subject already exists':'Subject name cannot be empty'});
        }
        return false;
      }
      const insertPromise=supabaseClient.from('subjects').insert({name:cleanName,code:'',semester:Number(sem),college:key,status:'pending',is_public:false,created_by:uid});
      if(insertPromise&&insertPromise.then){
        insertPromise.then(
          (res)=>{
            if(res&&res.error){
              if(typeof trackEvent==='function')trackEvent('subject_add','failed',{name:cleanName,semester:Number(sem),college:key,error_message:res.error.message});
            }else{
              if(typeof trackEvent==='function')trackEvent('subject_add','success',{name:cleanName,semester:Number(sem),college:key});
              loadCloudSubjects();
            }
          },
          (err)=>{
            if(typeof trackEvent==='function')trackEvent('subject_add','failed',{name:cleanName,semester:Number(sem),college:key,error_message:(err&&err.message)||String(err)});
          }
        );
      }
      return true;
    }
    function getCustomSubjects(sem){
      try{
        const fromCloud=cloudSubjects.filter(s=>(sem==null||sem===''||sem==='all'||String(s.semester)===String(sem))&&collegeMatchesFilter(s.college)).map(s=>s.name);
        let fromLocal=[];
        try{
          const list=JSON.parse(localStorage.getItem('bca-custom-subjects')||'[]');
          fromLocal=list.filter(s=>(sem==null||sem===''||sem==='all'||String(s.semester)===String(sem))&&(!s.college||collegeMatchesFilter(s.college))).map(s=>s.name);
        }catch(e){}
        return [...new Set([...fromCloud,...fromLocal])];
      }catch(error){return[]}
    }
    function addCustomSubject(sem,name){
      const clean=String(name||'').trim().replace(/\s+/g,' ');
      if(!clean)return false;
      try{
        const existing=JSON.parse(localStorage.getItem('bca-custom-subjects')||'[]');
        const norm=normSubject(clean);
        const col=state.college||'all';
        if(!existing.some(s=>String(s.semester)===String(sem)&&normSubject(s.name)===norm&&(!s.college||s.college===col))){
          existing.push({semester:Number(sem),name:clean,college:col,created_at:Date.now()});
          localStorage.setItem('bca-custom-subjects',JSON.stringify(existing));
        }
      }catch(e){}
      try{return submitSubjectToCloud(sem,clean)}catch(error){return false}
    }
    const normSubject=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
    /* ---- PrimeFinder robust matching — har user scenario cover karta hai ----
       - Multi-word query: har word title/subject/college mein AND-hotá hai (order irrelevant)
       - Subject: exact + normalized containment (partial/near subjects bhi milte hain)
       - Missing sem/college data: drop nahi karte, universal treat karte hain
       - '__add' (Add-subject UI state) ko filter nahi maante */
    function collegeMatchesFilter(c){return state.college==='all'||c==='all'||(!c&&state.college==='all')||c===state.college}
    function semMatchesFilter(v){if(state.sem==='all')return true;if(v==null||String(v)==='')return false;return Number(v)===Number(state.sem)}
    function queryTokens(q){return normSubject(q).split(' ').filter(Boolean)}
    function queryMatchesFilter(q,title,subject,collegeName,fileName,type){
      if(!q)return true;const tokens=queryTokens(q);if(!tokens.length)return true;
      const hay=normSubject(title)+' '+normSubject(subject)+' '+normSubject(collegeName)+' '+normSubject(fileName)+' '+normSubject(type);
      return tokens.every(t=>hay.includes(t));
    }
    function subjectMatchesFilter(resourceSubject,filter){
      if(!filter||filter==='all'||filter==='__add')return true;
      const r=normSubject(resourceSubject);if(!r)return true;
      const f=normSubject(filter);
      return r===f||r.includes(f)||f.includes(r);
    }
    function getProfileSemester(){
      try{
        const prof=localStorage.getItem('bca-profile-sem')||localStorage.getItem('bca-enrolled-sem')||localStorage.getItem('bca-default-sem');
        if(prof&&prof!=='all'&&Number(prof)>=1&&Number(prof)<=6)return String(prof);
      }catch(e){}
      return '';
    }
    function getDefaultSemester(){
      if(typeof state!=='undefined'&&state&&state.profileSemester)return state.profileSemester;
      return getProfileSemester();
    }
    function syncNavSemBadge(){
      const b=$('navSemBadge');
      if(b){
        b.textContent=(typeof state!=='undefined'&&state&&state.profileSemester)?`· Sem ${state.profileSemester}`:'';
      }
    }
    function syncProfileUI(){
      const sem=(typeof state!=='undefined'&&state&&state.profileSemester)?state.profileSemester:getProfileSemester();
      const pSem=$('profileSem');
      if(pSem)pSem.textContent=sem?`Semester ${sem}`:'Not selected';
      syncNavSemBadge();
      const popSem=$('popSem');
      if(popSem)popSem.textContent=sem?`Semester ${sem}`:'All semesters';
    }
    function saveProfileSemester(sem, options={}){
      const valid=(Number(sem)>=1&&Number(sem)<=6)?String(sem):'';
      if(!valid)return;
      state.profileSemester=valid;
      try{
        localStorage.setItem('bca-profile-sem',valid);
        localStorage.setItem('bca-enrolled-sem',valid);
        localStorage.setItem('bca-default-sem',valid);
      }catch(e){}
      if(accountUid()&&supabaseClient&&!options.skipCloud){
        try{
          supabaseClient.from('user_profiles').update({semester:Number(valid),updated_at:new Date().toISOString()}).eq('uid',accountUid()).then(()=>{},{});
        }catch(e){}
      }
      syncProfileUI();
      setPrimeSem(valid);
    }
    const initProfileSem=getProfileSemester();
    const initFinderSem=initProfileSem||'';
    let resources=[...JSON.parse(localStorage.getItem('bca-uploads')||'[]')].filter(resource=>(resource.type==='notes'||resource.type==='pyq')&&(!resource.status||resource.status==='approved'));
    const initNotifEnabled=(function(){try{const pref=localStorage.getItem('bca-notify-choice');if(pref==='off')return false;if(localStorage.getItem('bcaprime_notifications_enabled')==='true'||localStorage.getItem('bca-notifications-enabled')==='true')return true;if(typeof Notification!=='undefined'&&Notification.permission==='granted')return true;}catch(e){}return false;})();
    const state={theme:localStorage.getItem('bca-theme')||'dark',college:localStorage.getItem('bca-college')||'all',type:'all',query:'',profileSemester:initProfileSem,finderSemester:initFinderSem,sem:initFinderSem,subject:'all',saved:JSON.parse(localStorage.getItem('bca-saved')||'[]'),savedOnly:false,onboardingCollege:'',onboardingSem:'',hasSeniorNotification:true,notificationsEnabled:initNotifEnabled};
    window.state=state;
    const $=id=>document.getElementById(id);
    /* Quick Actions Config & State Controls */
    // ── Single-badge system: only the LATEST feature gets the "New" badge ──
    // To promote a future feature, change LATEST_FEATURE_ID to its key.
    const LATEST_FEATURE_ID = 'codelab';
    const FEATURE_BADGE_IDS = {
      codelab:   'qaCodelabNewBadge',
      mocktests: 'qaMockNewBadge'
    };
    Object.entries(FEATURE_BADGE_IDS).forEach(([id, badgeId]) => {
      const el = document.getElementById(badgeId);
      if (el) el.hidden = (id !== LATEST_FEATURE_ID);
    });
    window.QUICK_ACTIONS_CONFIG = { showMockTestNewBadge: false };
    function setSeniorNotificationDot(show){
      state.hasSeniorNotification = !!show;
      const dot = document.getElementById('qaSeniorRedDot');
      if (dot) dot.style.display = state.hasSeniorNotification ? 'block' : 'none';
    }
    window.setSeniorNotificationDot = setSeniorNotificationDot;
    function setMockTestNewBadge(show){
      window.QUICK_ACTIONS_CONFIG.showMockTestNewBadge = !!show;
      const badge = document.getElementById('qaMockNewBadge');
      if (badge) badge.hidden = !show;
    }
    window.setMockTestNewBadge = setMockTestNewBadge;
    /* ---- Route and Session Verification (Strictly Student Routes; Exclude Admin & Stats) ---- */
    function isStudentAppRoute() {
      try {
        const p = (window.location.pathname || '').toLowerCase();
        if (p.includes('/admin') || p.includes('/analytics') || p.includes('/stats')) return false;
        if (sessionStorage.getItem('bca-admin-session') || localStorage.getItem('bca-admin-token')) return false;
        return true;
      } catch (_e) {
        return false;
      }
    }

    /* ---- Realtime Student Presence on bca-live-students channel ---- */
    let liveStudentPresenceChannel = null;
    let currentStudentActivity = 'Home Library';
    let livePresenceHeartbeatTimer = null;

    function getStudentPresencePayload() {
      let uid = (accountSession && accountSession.uid) || '';
      let email = (accountSession && accountSession.email) || '';
      let name = (accountSession && accountSession.displayName) || '';
      let username = '';
      let avatar = '';
      let college = (typeof state !== 'undefined' && state.college) || 'all';
      let sem = (typeof state !== 'undefined' && state.sem) || '1';

      if (!uid) {
        try {
          if (typeof accountUid === 'function') uid = accountUid() || '';
        } catch (_e) {}
      }

      if (uid && contributorCache && contributorCache.get(uid)) {
        const cached = contributorCache.get(uid);
        if (!name && cached.name) name = cached.name;
        if (cached.username) username = cached.username;
        if (cached.avatar) avatar = cached.avatar;
      }

      const colName = (typeof BCA_COLLEGES_MOD !== 'undefined' && BCA_COLLEGES_MOD.formatCollegeName)
        ? BCA_COLLEGES_MOD.formatCollegeName(college, colleges)
        : ((colleges && colleges.find(c => c[0] === college)) || [college, 'All Colleges'])[1];

      return {
        id: uid || visitorId,
        uid: uid || null,
        visitor_id: visitorId,
        name: name || (uid ? 'Student' : 'Guest Student'),
        username: username ? ('@' + username.replace(/^@/, '')) : '',
        email: email || '',
        avatar: avatar || '',
        college: college,
        college_name: colName,
        sem: String(sem),
        activity: currentStudentActivity,
        page: location.pathname || '/',
        online_at: new Date().toISOString(),
        last_ping: new Date().toISOString()
      };
    }

    function updateStudentPresenceActivity(activity) {
      if (!isStudentAppRoute()) return;
      if (activity) currentStudentActivity = activity;
      if (liveStudentPresenceChannel && typeof liveStudentPresenceChannel.track === 'function') {
        try {
          liveStudentPresenceChannel.track(getStudentPresencePayload());
        } catch (_e) {}
      }
    }
    window.updateStudentPresenceActivity = updateStudentPresenceActivity;

    function initStudentPresence() {
      if (!isStudentAppRoute()) return;
      if (typeof supabaseClient === 'undefined' || !supabaseClient) return;

      try {
        const presenceKey = (accountSession && accountSession.uid) || visitorId;
        liveStudentPresenceChannel = supabaseClient.channel('bca-live-students', {
          config: {
            presence: { key: presenceKey }
          }
        });

        liveStudentPresenceChannel.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            try {
              await liveStudentPresenceChannel.track(getStudentPresencePayload());
            } catch (_e) {}
          }
        });

        if (livePresenceHeartbeatTimer) clearInterval(livePresenceHeartbeatTimer);
        livePresenceHeartbeatTimer = setInterval(() => {
          if (liveStudentPresenceChannel && document.visibilityState === 'visible') {
            try {
              liveStudentPresenceChannel.track(getStudentPresencePayload());
            } catch (_e) {}
          }
        }, 30000);

        window.addEventListener('beforeunload', () => {
          if (liveStudentPresenceChannel) {
            try { liveStudentPresenceChannel.untrack(); } catch (_e) {}
          }
        });
      } catch (err) {
        console.warn('[Presence] Student presence initialization error:', err);
      }
    }

    /* ---- Analytics tracking (fire-and-forget, UI kabhi block nahi karta) ---- */
    const visitorId=(()=>{try{let v=localStorage.getItem('bca-vid');if(!v){v='v-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);localStorage.setItem('bca-vid',v)}return v}catch(e){return 'anon'}})();
    const analyticsSessionId=(()=>{try{let s=sessionStorage.getItem('bca-sid');if(!s){s='s-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);sessionStorage.setItem('bca-sid',s)}return s}catch(e){return 'sess'}})();
    const sessionStartTs=Date.now();
    function detectTrafficSource() {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const utm = (urlParams.get('utm_source') || urlParams.get('source') || urlParams.get('ref') || '').toLowerCase();
        if (utm) {
          if (utm.includes('whatsapp') || utm === 'wa') return 'WhatsApp';
          if (utm.includes('google')) return 'Google';
          if (utm.includes('instagram') || utm === 'ig') return 'Instagram';
          if (utm.includes('telegram') || utm === 'tg') return 'Telegram';
          if (utm.includes('youtube') || utm === 'yt') return 'YouTube';
          if (utm.includes('linkedin')) return 'LinkedIn';
          if (utm.includes('pwa') || utm.includes('homescreen')) return 'Direct/PWA';
        }
        const ref = (document.referrer || '').toLowerCase();
        if (ref) {
          if (ref.includes('whatsapp') || ref.includes('api.whatsapp.com')) return 'WhatsApp';
          if (ref.includes('google.co') || ref.includes('google.com')) return 'Google';
          if (ref.includes('instagram.com') || ref.includes('l.instagram.com')) return 'Instagram';
          if (ref.includes('telegram.org') || ref.includes('t.me')) return 'Telegram';
          if (ref.includes('youtube.com') || ref.includes('youtu.be')) return 'YouTube';
          if (ref.includes('linkedin.com')) return 'LinkedIn';
          if (ref.includes('twitter.com') || ref.includes('t.co') || ref.includes('x.com')) return 'X (Twitter)';
          if (ref.includes('facebook.com') || ref.includes('fb.com')) return 'Facebook';
        }
        const isPwa = window.matchMedia('(display-mode: standalone)').matches || Boolean(navigator.standalone);
        if (isPwa) return 'Direct/PWA';
        return 'Direct';
      } catch (_e) {
        return 'Direct';
      }
    }

    function formatExactPhoneModel(rawModel, ua) {
      if (!rawModel && !ua) return { brand: 'Generic', model: 'Generic Device' };
      const m = String(rawModel || '').trim();
      const u = String(ua || '').toLowerCase();

      // Samsung Galaxy models
      if (/^SM-[A-Z0-9]+/i.test(m) || /samsung/i.test(m) || /samsung/i.test(u)) {
        const code = m.toUpperCase();
        let name = 'Galaxy';
        if (/SM-A047/i.test(code)) name = 'Galaxy A04s';
        else if (/SM-A146/i.test(code)) name = 'Galaxy A14 5G';
        else if (/SM-A156/i.test(code)) name = 'Galaxy A15 5G';
        else if (/SM-A346/i.test(code)) name = 'Galaxy A34 5G';
        else if (/SM-A546/i.test(code)) name = 'Galaxy A54 5G';
        else if (/SM-M146/i.test(code)) name = 'Galaxy M14 5G';
        else if (/SM-M346/i.test(code)) name = 'Galaxy M34 5G';
        else if (/SM-S911/i.test(code)) name = 'Galaxy S23';
        else if (/SM-S918/i.test(code)) name = 'Galaxy S23 Ultra';
        else if (/SM-S928/i.test(code)) name = 'Galaxy S24 Ultra';
        else if (/SM-F/i.test(code)) name = 'Galaxy Fold/Flip';
        else if (/SM-A/i.test(code)) name = 'Galaxy A-Series';
        else if (/SM-M/i.test(code)) name = 'Galaxy M-Series';
        else if (/SM-S/i.test(code)) name = 'Galaxy S-Series';
        return { brand: 'Samsung', model: code ? `Samsung ${code} (${name})` : `Samsung ${name}` };
      }

      // Xiaomi / Redmi / Poco
      if (/redmi/i.test(m) || /redmi/i.test(u) || /220111|23021|23076/i.test(m)) {
        return { brand: 'Xiaomi', model: m ? `Xiaomi ${m}` : 'Xiaomi Redmi' };
      }
      if (/poco/i.test(m) || /poco/i.test(u)) {
        return { brand: 'Poco', model: m ? `Poco ${m}` : 'Poco Phone' };
      }
      if (/xiaomi/i.test(m) || /mi\s+/i.test(m)) {
        return { brand: 'Xiaomi', model: m ? `Xiaomi ${m}` : 'Xiaomi Phone' };
      }

      // Realme
      if (/RMX\d+/i.test(m) || /realme/i.test(m) || /realme/i.test(u)) {
        return { brand: 'Realme', model: m.toUpperCase().includes('REALME') ? m : `Realme ${m}` };
      }

      // OnePlus
      if (/oneplus|cph\d+|kb200|be202/i.test(m) || /oneplus/i.test(u)) {
        return { brand: 'OnePlus', model: m ? `OnePlus ${m}` : 'OnePlus Phone' };
      }

      // Vivo / iQOO
      if (/vivo|v2\d{3}|iqoo/i.test(m) || /vivo/i.test(u)) {
        const isIqoo = /iqoo/i.test(m) || /iqoo/i.test(u);
        return { brand: isIqoo ? 'iQOO' : 'Vivo', model: m ? `${isIqoo ? 'iQOO' : 'Vivo'} ${m}` : 'Vivo Phone' };
      }

      // Oppo
      if (/oppo|cph/i.test(m) || /oppo/i.test(u)) {
        return { brand: 'Oppo', model: m ? `Oppo ${m}` : 'Oppo Phone' };
      }

      // Google Pixel
      if (/pixel/i.test(m) || /pixel/i.test(u)) {
        return { brand: 'Google', model: m ? `Google ${m}` : 'Google Pixel' };
      }

      // Motorola
      if (/moto/i.test(m) || /motorola/i.test(u)) {
        return { brand: 'Motorola', model: m ? `Motorola ${m}` : 'Motorola Moto' };
      }

      // Apple
      if (/iphone/i.test(m) || /iphone/i.test(u)) {
        return { brand: 'Apple', model: 'Apple iPhone' };
      }
      if (/ipad/i.test(m) || /ipad/i.test(u)) {
        return { brand: 'Apple', model: 'Apple iPad' };
      }
      if (/macintosh|mac os/i.test(u)) {
        return { brand: 'Apple', model: 'Apple Mac' };
      }
      if (/windows/i.test(u)) {
        return { brand: 'PC', model: 'Windows PC / Laptop' };
      }

      return { brand: m ? m.split(' ')[0] : 'Generic', model: m || 'Android Device' };
    }

    let currentDeviceMetadata = null;
    async function initDeviceMetadata() {
      if (!isStudentAppRoute()) return;
      const ua = navigator.userAgent || '';
      const isPwa = window.matchMedia('(display-mode: standalone)').matches || Boolean(navigator.standalone);
      const screenSize = `${window.screen?.width || window.innerWidth}x${window.screen?.height || window.innerHeight}`;

      let deviceType = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'Mobile' : 'Desktop';
      let os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Unknown';
      let browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : 'Other';
      let rawModel = '';

      // High-Entropy Client Hints API (Chrome / Edge / Opera on Android)
      if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === 'function') {
        try {
          const hints = await navigator.userAgentData.getHighEntropyValues(['model', 'platform', 'platformVersion']);
          if (hints.model) rawModel = hints.model;
          if (hints.platform && /android/i.test(hints.platform)) {
            const v = hints.platformVersion ? parseInt(hints.platformVersion, 10) : 0;
            if (v) os = `Android ${v}`;
          }
        } catch (_e) {}
      }

      if (!rawModel && /Android/i.test(ua)) {
        const m = ua.match(/Android[^;]+;\s*([^;)]+)\s*(?:Build|[;)])/i);
        if (m && m[1]) rawModel = m[1].trim();
      }

      const formatted = formatExactPhoneModel(rawModel, ua);
      const traffic = detectTrafficSource();

      currentDeviceMetadata = {
        deviceType,
        device: deviceType,
        os,
        browser,
        brand: formatted.brand,
        model: formatted.model,
        isPwa,
        screenSize,
        trafficSource: traffic,
        referrer: document.referrer || ''
      };
      window.__bcaDeviceMetadata = currentDeviceMetadata;

      // Sync to student profile if authenticated
      syncDeviceToStudentProfile();

      // Log/update guest session if guest
      syncGuestSession();
    }

    async function syncDeviceToStudentProfile() {
      if (!isStudentAppRoute() || !supabaseClient || !currentDeviceMetadata) return;
      const uid = (accountSession && accountSession.uid) || (typeof accountUid === 'function' ? accountUid() : '');
      if (!uid) return;
      try {
        await supabaseClient.from('user_profiles').update({
          device_brand: currentDeviceMetadata.brand,
          device_model: currentDeviceMetadata.model,
          os: currentDeviceMetadata.os,
          browser: currentDeviceMetadata.browser,
          is_pwa: currentDeviceMetadata.isPwa,
          traffic_source: currentDeviceMetadata.trafficSource,
          screen_size: currentDeviceMetadata.screenSize,
          last_active_at: new Date().toISOString()
        }).eq('uid', uid);
      } catch (_e) {}
    }

    async function syncGuestSession() {
      if (!isStudentAppRoute() || !supabaseClient || !currentDeviceMetadata) return;
      const uid = (accountSession && accountSession.uid) || (typeof accountUid === 'function' ? accountUid() : '');
      if (uid) return; // Don't log as guest if signed in
      try {
        await supabaseClient.from('guest_sessions').upsert({
          visitor_id: visitorId,
          session_id: analyticsSessionId,
          device_type: currentDeviceMetadata.deviceType,
          brand: currentDeviceMetadata.brand,
          model: currentDeviceMetadata.model,
          os: currentDeviceMetadata.os,
          browser: currentDeviceMetadata.browser,
          is_pwa: currentDeviceMetadata.isPwa,
          screen_size: currentDeviceMetadata.screenSize,
          traffic_source: currentDeviceMetadata.trafficSource,
          referrer: currentDeviceMetadata.referrer,
          last_active_at: new Date().toISOString()
        }, { onConflict: 'visitor_id' });
      } catch (_e) {}
    }

    async function markGuestConverted(uid) {
      if (!isStudentAppRoute() || !supabaseClient || !uid || !visitorId) return;
      try {
        await supabaseClient.from('guest_sessions').update({
          converted_to_user_id: uid,
          converted_at: new Date().toISOString()
        }).eq('visitor_id', visitorId);
      } catch (_e) {}
    }
    window.__bcaMarkGuestConverted = markGuestConverted;

    function parseDeviceInfo(){
      if (currentDeviceMetadata) return currentDeviceMetadata;
      const ua=navigator.userAgent;
      const os=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)?'iOS':/Windows/i.test(ua)?'Windows':/Mac OS/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'Unknown';
      const tablet=/iPad|Tablet/i.test(ua);
      const mobile=/Mobi|Android|iPhone/i.test(ua);
      const browser=/Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/SamsungBrowser/.test(ua)?'Samsung Internet':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':/Firefox\//.test(ua)?'Firefox':'Other';
      return{device:tablet?'Tablet':mobile?'Mobile':'Desktop',deviceType:tablet?'Tablet':mobile?'Mobile':'Desktop',os,browser,brand:'Generic',model:'Generic Device',isPwa:false,trafficSource:'Direct',screenSize:''};
    }

    // Initialize rich device and guest telemetry
    setTimeout(initDeviceMetadata, 150);

    function trackEvent(type,data){
      if(!isStudentAppRoute()) return;
      data=data||{};
      try{
        if(typeof supabaseClient==='undefined'||!supabaseClient)return;
        const dev=parseDeviceInfo();
        let uid=accountSession&&accountSession.uid?accountSession.uid:'';
        let email=accountSession&&accountSession.email?accountSession.email:'';
        let name=accountSession&&accountSession.displayName?accountSession.displayName:(data.uploader||'');
        if(!uid){try{if(typeof accountUid==='function'){uid=accountUid()||'';}}catch(_e){}}
        if(!uid){try{const lsKeys=Object.keys(localStorage);const tokenKey=lsKeys.find(k=>k.includes('-auth-token')&&!k.includes('bca-admin')&&!k.includes('bca-analytics'));if(tokenKey){const tokenObj=JSON.parse(localStorage.getItem(tokenKey)||'{}');const sUser=tokenObj?.user||tokenObj?.currentSession?.user;if(sUser?.id){uid=sUser.id;if(!email)email=sUser.email||'';if(!name)name=sUser.user_metadata?.full_name||sUser.user_metadata?.name||'';}}}catch(_e){}}
        supabaseClient.from('analytics_events').insert({
          event_type:type,
          visitor_id:visitorId,
          session_id:analyticsSessionId,
          user_id:uid,
          user_email:email,
          user_name:name,
          resource_title:data.title||'',
          resource_type:data.type||'',
          subject:data.subject||'',
          semester:data.sem?Number(data.sem):null,
          duration_seconds:data.seconds!=null?Math.round(data.seconds):null,
          results_count:data.results!=null&&data.results!==''?Number(data.results):null,
          device:dev.device,
          os:dev.os,
          browser:dev.browser,
          brand:dev.brand,
          model:dev.model,
          is_pwa:Boolean(dev.isPwa),
          traffic_source:dev.trafficSource,
          screen_size:dev.screenSize,
          page_path:location.pathname
        }).then(()=>{},()=>{});
      }catch(error){}
    }
    window.addEventListener('pagehide',()=>{try{trackEvent('session_end',{seconds:(Date.now()-sessionStartTs)/1000})}catch(error){}});
    window.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')try{trackEvent('session_heartbeat',{seconds:(Date.now()-sessionStartTs)/1000})}catch(error){}});
    async function loadCloudResources(){if(!supabaseClient){console.info('Supabase resources unavailable until schema is added.');return;}try{const cloud=(await fetchApprovedResourceRows()).map(mapCloudResourceRow);const keyOf=item=>`${String(item.title||'').trim().toLowerCase()}|${item.college||''}|${item.sem}`;const keys=new Set(resources.map(keyOf));resources=[...resources,...cloud.filter(item=>!keys.has(keyOf(item)))];try{const approvedKeys=new Set(cloud.filter(item=>item.status==='approved').map(keyOf));const remaining=JSON.parse(localStorage.getItem('bca-uploads')||'[]').filter(item=>!approvedKeys.has(keyOf(item)));localStorage.setItem('bca-uploads',JSON.stringify(remaining))}catch(error){}renderSubjectFilter();render();checkDirectResourceLanding();fetchRecentReadingProgress();}catch(error){console.error('Failed to load cloud resources:',error);toast('Failed to load resources. Please refresh the page.');}}
    /* ================= DYNAMIC CONTRIBUTOR PROFILES =================
       Resource card par contributor ka naam/avatar ab STATIC nahi hote.
       Har resource sirf `uploaderUid` (Supabase uid) rakhta hai; naam + DP
       hamesha user_profiles se aate hain. Profile update hote hi Realtime
       event aata hai aur us uid wale SAARE cards turant patch ho jaate hain
       — na re-upload, na manual refresh, na page reload. */
    const contributorCache=new Map(); /* uid -> {name,avatar,username} */
    let contributorChannel=null;
    const RESOURCE_FEED_COLUMNS='id,title,type,subject,college,semester,year,file_name,file_url,status,downloads,upvotes,created_at,uploader_email,uploader_name,uploader_uid,contributor_name,contributor_avatar';
    function nameFromEmail(email){return String(email||'').split('@')[0].split(/[._+\-]+/).filter(Boolean).map(p=>p.charAt(0).toUpperCase()+p.slice(1)).join(' ')}
    function cacheContributorProfile(uid,profile){
      const key=uid?String(uid):'';if(!key)return null;
      const prev=contributorCache.get(key)||{name:'',avatar:'',username:''};
      const next={name:String((profile&&(profile.name||profile.display_name))||prev.name||'').trim(),avatar:String((profile&&(profile.avatar_url||profile.avatar))||prev.avatar||''),username:String((profile&&profile.username)||prev.username||'')};
      contributorCache.set(key,next);return next;
    }
    function contributorNameFor(uid,fallback){const live=contributorCache.get(String(uid||''));return String((live&&live.name)||fallback||'')}
    function contributorAvatarFor(uid,fallback){const live=contributorCache.get(String(uid||''));return String((live&&live.avatar)||fallback||'')}
    /* Backend-populated read: `resources_feed` view (live join to user_profiles).
       View abhi deploy na hui ho to plain table + user_profiles ka client-side
       populate chal jaata hai — site kabhi break nahi hoti. */
    async function fetchApprovedResourceRows(){
      const primary=await supabaseClient.from('resources_feed').select(RESOURCE_FEED_COLUMNS).eq('status','approved').order('created_at',{ascending:false});
      if(!primary.error)return primary.data||[];
      console.warn('[BCAPrime] resources_feed view unavailable — plain table fallback. supabase-contributor-profiles.sql run karo.');
      const fallback=await supabaseClient.from('resources').select('*').eq('status','approved').order('created_at',{ascending:false});
      if(fallback.error)throw fallback.error;
      await hydrateContributorProfiles(fallback.data||[]);
      return fallback.data||[];
    }
    /* Fallback path: ek hi query me saare contributors ke live naam + DP */
    async function hydrateContributorProfiles(rows){
      const list=Array.isArray(rows)?rows:[];
      const uids=[...new Set(list.map(item=>item&&item.uploader_uid).filter(Boolean))];
      if(!uids.length)return list;
      try{
        const {data}=await supabaseClient.from('user_profiles').select('uid,name,username,avatar_url').in('uid',uids);
        (data||[]).forEach(profile=>cacheContributorProfile(profile.uid,profile));
      }catch(error){}
      return list;
    }
    function mapCloudResourceRow(item){
      const uid=item.uploader_uid?String(item.uploader_uid):'';
      const email=item.uploader_email||'';
      return {dbId:item.id||null,title:item.title,type:item.type,sem:item.semester,year:item.year,subject:item.subject,college:item.college,fileName:item.file_name,fileUrl:item.file_url,downloads:item.downloads||0,upvotes:item.upvotes||0,status:item.status,uploaderUid:uid,uploader:item.contributor_name||contributorNameFor(uid,item.uploader_name||(email?nameFromEmail(email):'')),uploaderAvatar:item.contributor_avatar||contributorAvatarFor(uid,''),uploaderEmail:email,date:item.created_at?String(item.created_at).slice(0,10):''};
    }

    /* uid -> DOM selector (Supabase uid alphanumeric hote hain; baaki safely skip) */
    function contributorSelector(uid){const value=String(uid||'');return /^[A-Za-z0-9_-]{1,80}$/.test(value)?value:''}
    /* Card DOM ko bina full re-render patch karo — scroll position safe rehti hai */
    function patchContributorInDom(uid,live,selfUid){
      const selector=contributorSelector(uid);if(!selector)return false;
      const name=(live&&live.name)||'';
      const avatar=(live&&live.avatar)||(String(uid)===selfUid?getAvatar():'')||(name?uploaderSmallAvatar(name):'');
      try{
        document.querySelectorAll('.rc-uploader-avatar[data-contributor-uid="'+selector+'"]').forEach(img=>{img.src=avatar;img.alt=name||'BCAPrime'});
        if(name)document.querySelectorAll('.rc-uploader-name[data-contributor-uid="'+selector+'"]').forEach(el=>{el.textContent=name});
        return true;
      }catch(error){return false}
    }
    /* Profile change apply karo: cache + local cards + DOM (+ apna naam/DP) */
    function applyContributorProfileLive(uid,profile){
      const key=uid?String(uid):'';if(!key)return;
      const live=cacheContributorProfile(key,profile)||{name:'',avatar:''};
      const name=live.name||nameFromEmail((profile&&profile.email)||'');
      const avatar=live.avatar||((profile&&profile.photoURL)||'');
      const selfUid=accountUid();
      if(selfUid&&selfUid===key){
        if(accountSession){
          if(name)try{accountSession.displayName=name}catch(error){}
          if(avatar)try{accountSession.photoURL=avatar}catch(error){}
        }
        if(avatar)setCachedAvatar(avatar);
        renderAvatar();
      }
      let touched=false;
      resources.forEach(item=>{if(item&&String(item.uploaderUid||'')===key){if(name)item.uploader=name;if(avatar)item.uploaderAvatar=avatar;touched=true}});
      try{
        const uploads=JSON.parse(localStorage.getItem('bca-uploads')||'[]');let changed=false;
        uploads.forEach(item=>{if(item&&String(item.uploaderUid||'')===key){if(name)item.uploader=name;if(avatar)item.uploaderAvatar=avatar;changed=true}});
        if(changed)localStorage.setItem('bca-uploads',JSON.stringify(uploads));
      }catch(error){}
      const patched=patchContributorInDom(key,live,selfUid);
      if(!patched&&touched)render();
    }
    /* Realtime: user_profiles ki koi bhi row badalti hai -> us uid ke saare
       resource cards turant update (na reload, na refresh). */
    function startContributorRealtime(){
      if(!supabaseClient||contributorChannel)return;
      try{
        contributorChannel=supabaseClient.channel('contributors-live').on('postgres_changes',{event:'*',schema:'public',table:'user_profiles'},payload=>{
          const row=payload&&((payload.new&&payload.new.uid)?payload.new:payload.old);
          if(!row||!row.uid)return;
          applyContributorProfileLive(row.uid,row);
        });
        contributorChannel.subscribe();
      }catch(error){console.warn('[BCAPrime] contributor realtime unavailable.',error)}
    }
    /* Login ke baad apne hi cards me live naam/DP turant lagao */
    async function refreshContributorSnapshot(){
      if(!supabaseClient||!accountUid())return;
      try{
        const {data}=await supabaseClient.from('user_profiles').select('uid,name,username,avatar_url').eq('uid',accountUid()).maybeSingle();
        if(data)applyContributorProfileLive(data.uid,data);
      }catch(error){}
    }

    function init(){
      /* Time-based default theme (initial load only): 6AM-5:59PM light, baaki dark.
         User ki manual choice (bca-theme-manual) hamesha override karti hai. */
      try{
        if(!localStorage.getItem('bca-theme-manual')){
          const __h=new Date().getHours();
          state.theme=(__h>=6&&__h<18)?'light':'dark';
        }
      }catch(__e){}
      applyTheme(state.theme);
      if(!state.finderSemester){
        state.finderSemester = getDefaultSemester();
        state.sem = state.finderSemester;
      }
      updateSemesterOptions();
      if($('semesterFilter'))$('semesterFilter').value=state.finderSemester;
      const collegeName = (colleges.find(c=>c[0]===state.college)||colleges[0])[1];
      if($('collegeLabel')) $('collegeLabel').textContent = collegeName;
      syncNavSemBadge();
      syncProfileUI();
      if($('savedSummary')) $('savedSummary').textContent=state.saved.length?`${state.saved.length} resource${state.saved.length===1?'':'s'} saved for later`:'Keep important notes close';
      try{setMockTestNewBadge(window.QUICK_ACTIONS_CONFIG.showMockTestNewBadge);setSeniorNotificationDot(state.hasSeniorNotification);}catch(e){}
      renderColleges();
      renderSubjectFilter();
      render();
      syncPrimeFinderUI();
      initPrimeStickyBarObserver();
      bindCardViews();if(!resources.length)showSkeleton();
      loadCloudResources();
      try{loadCloudColleges()}catch(e){}
      try{loadCloudSubjects()}catch(e){}
      setTimeout(()=>{try{loadSeniorRequests()}catch(e){}},600);
      setTimeout(()=>$('splash').classList.add('hidden'),1100);
      updateQrButtonVisibility();
      bindUploadDropzone();
    }
    function syncThemeColorMeta(theme){
      const isDark = theme === 'dark';
      const col = isDark ? '#050505' : '#ffffff';
      let mc = document.querySelector('meta[name="theme-color"]');
      if(!mc){
        mc = document.createElement('meta');
        mc.setAttribute('name', 'theme-color');
        document.head.appendChild(mc);
      }
      mc.setAttribute('content', col);
      try {
        document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
      } catch(e) {}
    }
    function applyTheme(theme){
      state.theme=theme;
      document.documentElement.dataset.theme=theme;
      localStorage.setItem('bca-theme',theme);
      if($('themeIcon')) $('themeIcon').className=theme==='dark'?'fa-solid fa-sun':'fa-solid fa-moon';
      syncThemeColorMeta(theme);
    }
    function toggleTheme(){applyTheme(state.theme==='dark'?'light':'dark');try{localStorage.setItem('bca-theme-manual','1')}catch(e){}}
    function render(){const q=String(state.query||'');const match=r=>{
        if(state.savedOnly&&!state.saved.includes(r.title.replace(/\W/g,'')))return false;
        if(state.type!=='all'&&r.type!==state.type)return false;
        if(!collegeMatchesFilter(r.college))return false;
        if(!semMatchesFilter(r.sem))return false;
        if(!queryMatchesFilter(q,r.title,r.subject,(colleges.find(c=>c[0]===r.college)||['',''])[1],r.fileName,r.type))return false;
        if(!subjectMatchesFilter(r.subject,state.subject))return false;
        return true;};
      let list=resources.filter(match);
      /* Search fallback: query active ho aur filters ke saath 0 results aayein
         to college/semester/subject/type filters relax karke dobara dhoondo —
         warna user ko search broken lagta hai jab material exist karta hai. */
      let fallback=false;
      if(!list.length&&q.trim()){
        list=resources.filter(r=>queryMatchesFilter(q,r.title,r.subject,(colleges.find(c=>c[0]===r.college)||['',''])[1],r.fileName,r.type));
        fallback=list.length>0;
      }
      if(!list.length && q.trim()){
        if(typeof trackEvent==='function' && (!window.__lastZeroQuery || window.__lastZeroQuery !== q.trim())){
          window.__lastZeroQuery = q.trim();
          trackEvent('search_zero_results','success',{query:q.trim(),college:state.college,semester:state.finderSemester||state.sem,type:state.type});
        }
      }
      const countEl=$('count');if(countEl)countEl.textContent=`${list.length} result${list.length===1?'':'s'}${fallback?' (from all semesters & colleges)':''}`;
      const pfCountEl=$('pfResultCount');if(pfCountEl)pfCountEl.textContent=`${list.length} result${list.length===1?'':'s'}`;
      syncPrimeFinderUI();
      const notice=fallback?`<div class="search-fallback-note"><i class="fa-solid fa-circle-info"></i> No match in your current filters — showing results from <b>all semesters &amp; colleges</b>. <button class="secondary" onclick="clearAllPrimeFilters()">Clear filters</button></div>`:'';
      $('resources').innerHTML=(fallback?notice:'')+(list.length?list.map(card).join(''):buildEmptyState())}
    /* ---- Empty state: upload it yourself or request from friends on WhatsApp ---- */
    function buildEmptyState(){
      const submitted=String(state.query||'').trim()!=='';const searching=submitted||state.sem!=='all'||(state.subject&&state.subject!=='all'&&state.subject!=='__add')||state.type!=='all';
      return `<div class="empty"><i class="fa-regular fa-folder-open"></i><br>
        <strong>${searching?'This material isn\'t in the library yet':'The library is quiet — be the first!'}</strong><br>
        <small>${searching?'No Notes/PYQs match your filters right now. Be the first to upload it, or clear filters:':'You could be the first to share material here.'}</small>
        <div class="empty-actions">
          <button class="primary" onclick="openUpload()"><i class="fa-solid fa-cloud-arrow-up"></i> Upload it yourself</button>
          <button class="wa-request" onclick="requestMaterialOnWhatsApp()"><i class="fa-brands fa-whatsapp"></i> Request from friends</button>
          ${canRequestSenior()?`<button class="sr-request" onclick="openSeniorRequest()"><i class="fa-solid fa-users"></i> Request from seniors</button>`:''}
        </div></div>`;
    }
    function requestMaterialOnWhatsApp(){
      const semText=state.sem==='all'?'any semester':('Semester '+state.sem);
      const subjText=(!state.subject||state.subject==='all')?'':(' for '+state.subject);
      const typeText=state.type==='all'?'Notes or PYQs':(state.type==='notes'?'Notes':'PYQs');
      const msg='📚 *BCAPrime* — Study Material Request 🙏\n\n'
        +'Hey! I need '+typeText+subjText+' for '+semText+', but it\'s not available in the library yet. 😅\n\n'
        +'If you have them, please take 2 minutes to upload here:\n'
        +'👉 https://bcaprime.vercel.app\n\n'
        +'You upload first, everyone studies next! 💪🚀';
      window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank');
    }
    function uploaderSmallAvatar(name){const n=(name||'Student').trim();const letter=n.charAt(0).toUpperCase()||'S';const hues=[142,200,280,320,40,170];let h=0;for(const ch of n)h=(h*31+ch.charCodeAt(0))%360;const hue=hues[h%hues.length];return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><rect width="28" height="28" rx="14" fill="hsl(${hue},55%,42%)"/><text x="14" y="19" font-family="Arial,sans-serif" font-size="14" font-weight="700" text-anchor="middle" fill="#fff">${letter}</text></svg>`)}`}
function card(r){const id=r.title.replace(/\W/g,'');const saved=state.saved.includes(id);const up=didUpvote(id);const sTitle=escHtml(r.title);const sSubject=escHtml(r.subject||'Community upload');const sCollege=r.college==='all'?'All colleges':escHtml((colleges.find(c=>c[0]===r.college)||['','College'])[1]);const cUid=contributorSelector(r.uploaderUid||'');const cLive=cUid?contributorCache.get(cUid):null;const cName=(cLive&&cLive.name)||r.uploader||'';const sUploader=cName?escHtml(cName):'';const dlTitle=escJsStr(r.title);const isPending=r.status==='pending';const cnt=getCounts(id);const views=((cnt&&cnt.v)||0);const downloads=((typeof r.downloads==='number')?r.downloads:0)+((cnt&&cnt.d)||0);const isAdmin=(r.role==='admin'||r.uploaderRole==='admin');const avatar=(cLive&&cLive.avatar)||r.uploaderAvatar||(isAdmin?'/assets/logo.png':uploaderSmallAvatar(cName||'S'));const saveBtn=`<button class="rc-icon ${saved?'on':''}" aria-label="Save resource" onclick="toggleSave('${id}')" title="Save"><i class="fa-${saved?'solid':'regular'} fa-bookmark"></i></button>`;const shareBtn=`<button class="rc-icon rc-share-btn" aria-label="Share resource" onclick="shareResource(${r.dbId||0},'${dlTitle}')" title="Share direct link"><i class="fa-solid fa-share-nodes"></i></button>`;const reportBtn=`<button class="rc-icon rc-report-btn" aria-label="Report issue" onclick="openReportModal(${r.dbId||0},'${dlTitle}')" title="Report an issue"><i class="fa-solid fa-flag"></i></button>`;const roleBadge=isAdmin?`<span class="rc-role rc-role-admin"><i class="fa-solid fa-circle-check"></i> Admin</span>`:`<span class="rc-role">Contributor</span>`;const fileExt=(r.fileName&&(r.fileName.match(/\.(\w+)$/)||[])[1])?escHtml(r.fileName.match(/\.(\w+)$/)[1].toUpperCase()):(r.type==='pyq'?'PYQ':'Notes');return `<article class="resource${isPending?' pending-resource':''}" data-id="${id}"><div class="rc-top"><div class="rc-top-left"><span class="badge">${r.type==='pyq'?'PYQ':'Notes'}</span><span class="rc-file">${fileExt}</span></div><div class="rc-top-actions">${saveBtn}${shareBtn}${reportBtn}</div></div>${isPending?`<span class="rc-pending"><i class="fa-solid fa-clock"></i> Under review</span>`:''}<h3 class="rc-title">${sTitle}</h3><div class="rc-subject"><span class="rc-subject-badge"><i class="fa-solid fa-book-open"></i> ${sSubject}</span><span class="rc-sem-badge"><i class="fa-solid fa-layer-group"></i> Sem ${(r.sem!=null&&r.sem!=='')?escHtml(String(r.sem)):''}</span></div><div class="rc-meta"><span><i class="fa-solid fa-building-columns"></i>${sCollege}</span>${r.date?`<span><i class="fa-regular fa-clock"></i>${escHtml(r.date)}</span>`:''}</div><div class="rc-uploader"><img class="rc-uploader-avatar"${cUid?` data-contributor-uid="${cUid}"`:''} src="${avatar}" alt="${sUploader||'BCAPrime'}" width="24" height="24">${(sUploader||cUid)?`<span class="rc-uploader-name"${cUid?` data-contributor-uid="${cUid}"`:''}>${sUploader}</span>`:''}${roleBadge}</div><div class="rc-stats"><button type="button" class="rc-stat rc-like${up?' on':''}" title="${up?'Unlike':'Like'}" onclick="toggleUpvote('${id}')"><i class="fa-${up?'solid':'regular'} fa-heart"></i><b>${upvoteDisplay(r)}</b> ${up?'Liked':'Likes'}</button><span class="rc-stat" title="Views"><i class="fa-regular fa-eye"></i><b id="rcv-${id}">${views}</b> Views</span><span class="rc-stat" title="Downloads"><i class="fa-solid fa-download"></i><b id="rcd-${id}">${downloads}</b> Downloads</span></div><div class="resource-actions"><button class="view read" onclick="readResource('${id}')"><i class="fa-solid fa-book-open"></i> Read</button>${isGuestMode()?`<button class="download guest-locked" onclick="guestSignupPrompt('${dlTitle}')" title="Sign up to download"><i class="fa-solid fa-lock"></i> Sign up to download</button>`:`<button class="download" onclick="download('${dlTitle}')"><i class="fa-solid fa-download"></i> Download</button>`}</div></article>`}


    /* ================= Resource Card counters & helpers ================= */
        const RC_KEY='bca-rc-counts';
        function rcId(title){return String(title||'').replace(/\W/g,'')}
        function loadCounts(){try{return JSON.parse(localStorage.getItem(RC_KEY)||'{}')}catch(e){return{}}}
        function saveCounts(c){try{localStorage.setItem(RC_KEY,JSON.stringify(c))}catch(e){}}
        function getCounts(id){const c=loadCounts();return c[id]||{v:0,d:0}}
        function bumpView(id){if(!id)return;const c=loadCounts();const rec=c[id]||{v:0,d:0};rec.v=(rec.v||0)+1;c[id]=rec;saveCounts(c);const resource=resources.find(x=>rcId(x.title)===id);if(resource)resource.viewCount=rec.v;const el=document.getElementById('rcv-'+id);if(el)el.textContent=rec.v}
        function bumpDownload(id){if(!id)return;const c=loadCounts();const rec=c[id]||{v:0,d:0};rec.d=(rec.d||0)+1;c[id]=rec;saveCounts(c);const resource=resources.find(x=>rcId(x.title)===id);const total=((resource&&typeof resource.downloads==='number')?resource.downloads:0)+rec.d;if(resource)resource.downloadCount=total;const el=document.getElementById('rcd-'+id);if(el)el.textContent=total}
        function bindCardViews(){/* Views are counted STRICTLY on the "Read" button click (readResource) — never on card tap, page load, mount or hover. */}
        async function shareResource(dbId, rawTitle){
          const resource=resources.find(x=>(dbId&&x.dbId===dbId)||rcId(x.title)===rcId(rawTitle)||x.title===rawTitle);
          const targetId=(resource&&resource.dbId)||dbId||rcId(rawTitle);
          const title=(resource&&resource.title)||rawTitle||'BCA Study Material';
          const typeText=(resource&&resource.type==='pyq')?'PYQ':'Notes';
          const semText=(resource&&resource.sem)?` (Sem ${resource.sem})`:'';
          const subjText=(resource&&resource.subject)?` - ${resource.subject}`:'';
          const origin=(location.origin&&location.origin!=='null'&&!location.origin.startsWith('file:'))?location.origin:'https://bcaprime.vercel.app';
          const directUrl=`${origin}/resource/${encodeURIComponent(targetId)}`;
          const shareTitle=`${title} | BCAPrime`;
          const shareText=`📚 ${title}${subjText}${semText} [${typeText}] on BCAPrime`;
          if(navigator.share){
            try{
              await navigator.share({title:shareTitle,text:shareText,url:directUrl});
              return;
            }catch(err){
              if(err&&err.name==='AbortError')return;
            }
          }
          try{
            if(navigator.clipboard&&navigator.clipboard.writeText){
              await navigator.clipboard.writeText(directUrl);
            }else{
              const ta=document.createElement('textarea');
              ta.value=directUrl;
              ta.style.position='fixed';
              ta.style.opacity='0';
              document.body.appendChild(ta);
              ta.focus();
              ta.select();
              document.execCommand('copy');
              document.body.removeChild(ta);
            }
            toast('Direct resource link copied! 📋');
          }catch(e){
            toast('Could not copy link');
          }
        }
        function checkDirectResourceLanding(){
          try{
            const params=new URLSearchParams(window.location.search);
            const target=params.get('resource');
            if(!target)return;
            const cleanTarget=String(target).trim();
            const match=resources.find(r=>(r.dbId&&String(r.dbId)===cleanTarget)||rcId(r.title)===cleanTarget||rcId(r.title)===rcId(cleanTarget));
            if(!match)return;
            const cardId=match.title.replace(/\W/g,'');
            setTimeout(()=>{
              const cardEl=document.querySelector(`.resource[data-id="${cardId}"]`);
              if(cardEl){
                cardEl.scrollIntoView({behavior:'smooth',block:'center'});
                cardEl.classList.add('resource-shared-highlight');
                setTimeout(()=>cardEl.classList.remove('resource-shared-highlight'),4500);
                toast(`Viewing: ${match.title} 📚`);
              }
            },350);
          }catch(e){}
        }
        async function readResource(id, initialPage){const resource=resources.find(x=>rcId(x.title)===id);if(!resource)return;const src=resource.fileUrl||resource.fileData;if(!src){toast('Read is not available for this item');return}/* Guest reading unlimited */if(!consumeGuestPreview(resource))return;const signed=await fetchSignedUrl(resource,'preview');if(!signed&&isRemoteFile(src)){toast('Could not open this file right now.');return}bumpView(id);try{localStorage.setItem('bca-has-opened-note','true');}catch(_le){}try{trackEvent('view',{title:resource.title,type:resource.type,subject:resource.subject,sem:resource.sem});trackEvent('note_read',{title:resource.title,type:resource.type,subject:resource.subject,sem:resource.sem});trackEvent('pdf_opened','success',{title:resource.title,type:resource.type,subject:resource.subject,semester:resource.sem,resource_id:resource.dbId||resource.id});}catch(_e){}if(typeof updateDynamicSeo==='function')updateDynamicSeo(`${resource.title} (${resource.subject||'BCA'}) | BCAPrime`);if(typeof updateStudentPresenceActivity==='function')updateStudentPresenceActivity('Reading: '+(resource.title||'Notes'));openReader(signed?{...resource,fileUrl:signed}:resource, initialPage)}
    /* ============================================================
       PrimeFinder Native Mobile UX Engine
       ============================================================ */
    function triggerHaptic(ms = 10){
      try{
        if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(ms);
      }catch(e){}
    }
    window.triggerHaptic=triggerHaptic;

    let pfUpdateTimer=null;
    function triggerLiveFilterUpdate(){
      if(typeof updateStudentPresenceActivity==='function')updateStudentPresenceActivity('PrimeFinder');
      showResourceSkeletons(6);
      clearTimeout(pfUpdateTimer);
      pfUpdateTimer=setTimeout(()=>{
        render();
      },250);
    }

    function isPrimeFinderFiltered(){
      const defSem=getDefaultSemester();
      const curSem=state.finderSemester||state.sem;
      const semChanged=Boolean(defSem && String(curSem)!==String(defSem));
      const subChanged=Boolean(state.subject&&state.subject!=='all'&&state.subject!=='__add');
      const typeChanged=Boolean(state.type&&state.type!=='all');
      return semChanged||subChanged||typeChanged;
    }

    function syncPrimeFinderUI(){
      const defSem=getDefaultSemester();
      if(!state.finderSemester&&defSem){
        state.finderSemester=defSem;
        state.sem=defSem;
      }

      // 1. Sync Segmented Control & Glider
      const btns=document.querySelectorAll('#typeChips .pf-seg-btn');
      const curType=state.type||'all';
      let activeIndex=0;
      btns.forEach((btn,idx)=>{
        const matches=(btn.dataset.type===curType);
        btn.classList.toggle('active',matches);
        btn.setAttribute('aria-selected',matches?'true':'false');
        if(matches)activeIndex=idx;
      });
      const glider=$('pfSegGlider');
      if(glider){
        glider.style.transform=`translateX(${activeIndex*100}%)`;
      }

      // 2. Sync Picker Chips
      const semChipVal=$('pfSemChipVal');
      const semChipBtn=$('pfSemPickerBtn');
      if(semChipVal){
        semChipVal.textContent=state.finderSemester?`Semester ${state.finderSemester}`:'Select Semester';
      }
      if(semChipBtn){
        semChipBtn.classList.toggle('is-filtered',Boolean(defSem && String(state.finderSemester)!==String(defSem)));
      }

      const isAllSub=(!state.subject||state.subject==='all'||state.subject==='__add');
      const subChipVal=$('pfSubChipVal');
      const subChipBtn=$('pfSubPickerBtn');
      if(subChipVal){
        subChipVal.textContent=isAllSub?'All Subjects':state.subject;
      }
      if(subChipBtn){
        subChipBtn.classList.toggle('is-filtered',!isAllSub);
      }

      // 3. Sync Header "Clear" Link — sirf tab dikhe jab current selection default se alag ho
      const isFiltered=isPrimeFinderFiltered();
      const clearBtn=$('pfClearBtn');
      if(clearBtn){
        clearBtn.hidden=!isFiltered;
      }

      // 4. Sync Active Filter Chips Row — sirf tab dikhe jab filter active ho
      const activeWrap=$('pfActiveFilters');
      if(activeWrap){
        if(!isFiltered){
          activeWrap.hidden=true;
          activeWrap.innerHTML='';
        }else{
          activeWrap.hidden=false;
          const chips=[];
          if(defSem && String(state.finderSemester)!==String(defSem)){
            chips.push(`<span class="pf-active-chip">Semester ${state.finderSemester}<button type="button" class="pf-active-chip-remove" onclick="clearPrimeSem()" aria-label="Reset semester to default">&times;</button></span>`);
          }
          if(!isAllSub){
            chips.push(`<span class="pf-active-chip">${escHtml(state.subject)}<button type="button" class="pf-active-chip-remove" onclick="clearPrimeSubject()" aria-label="Remove subject filter">&times;</button></span>`);
          }
          if(state.type!=='all'&&Boolean(state.type)){
            const tLabel=state.type==='notes'?'Notes':(state.type==='pyq'?'PYQs':state.type);
            chips.push(`<span class="pf-active-chip">${tLabel}<button type="button" class="pf-active-chip-remove" onclick="clearPrimeType()" aria-label="Remove type filter">&times;</button></span>`);
          }
          activeWrap.innerHTML=chips.join('');
        }
      }

      // 5. Sync Sticky Bar Text
      const stickySummary=$('pfStickySummary');
      if(stickySummary){
        const semTxt=state.finderSemester?`Sem ${state.finderSemester}`:'All sems';
        const subTxt=isAllSub?'All subjects':state.subject;
        const typeTxt=(state.type==='all'||!state.type)?'All':(state.type==='notes'?'Notes':'PYQs');
        stickySummary.textContent=`${semTxt} · ${subTxt} · ${typeTxt}`;
      }

      // 6. Keep legacy inputs in sync
      const semSel=$('semesterFilter');
      if(semSel&&state.finderSemester)semSel.value=state.finderSemester;
      const subSel=$('subjectFilter');
      if(subSel&&state.subject)subSel.value=state.subject;
    }

    function setPrimeType(type,button){
      triggerHaptic();
      state.type=type;
      syncPrimeFinderUI();
      renderSubjectFilter();
      triggerLiveFilterUpdate();
    }

    function setType(type,button){
      setPrimeType(type,button);
    }

    function openPrimeSheet(type){
      triggerHaptic();
      if(type==='sem'){
        renderPrimeSemSheet();
        const sheet=$('pfSemSheet');
        if(sheet){
          if(sheet.parentElement!==document.body)document.body.appendChild(sheet);
          sheet.classList.add('open');
        }
      }else if(type==='sub'){
        renderPrimeSubSheet();
        const searchInput=$('pfSubSearchInput');
        if(searchInput)searchInput.value='';
        const sheet=$('pfSubSheet');
        if(sheet){
          if(sheet.parentElement!==document.body)document.body.appendChild(sheet);
          sheet.classList.add('open');
        }
      }
    }

    function closePrimeSheet(type){
      if(!type||type==='sem'){
        const s=$('pfSemSheet');
        if(s)s.classList.remove('open');
      }
      if(!type||type==='sub'){
        const s=$('pfSubSheet');
        if(s)s.classList.remove('open');
      }
    }

    function renderPrimeSemSheet(){
      const list=$('pfSemSheetList');
      if(!list)return;
      const cur=String(state.finderSemester||getDefaultSemester());
      const items=[];
      for(let i=1;i<=6;i++)items.push({val:String(i),label:`Semester ${i}`});
      list.innerHTML=items.map(item=>{
        const isSel=(cur===item.val);
        return `<button type="button" class="pf-sheet-item${isSel?' selected':''}" onclick="setPrimeSem('${item.val}')"><span>${item.label}</span>${isSel?'<i class="fa-solid fa-check pf-check"></i>':''}</button>`;
      }).join('');
    }

    function setPrimeSem(sem){
      triggerHaptic();
      const defSem=getDefaultSemester();
      const valid=(Number(sem)>=1&&Number(sem)<=6)?String(sem):defSem;
      state.finderSemester=valid;
      state.sem=valid;
      closePrimeSheet('sem');
      const ds=$('deskSemester');
      if(ds)ds.textContent=state.finderSemester?`Semester ${state.finderSemester} resources`:'All resources';
      renderSubjectFilter();
      syncPrimeFinderUI();
      triggerLiveFilterUpdate();
    }

    function renderPrimeSubSheet(filterQuery){
      const list=$('pfSubSheetList');
      if(!list)return;
      const curSub=normSubject(state.subject||'all');
      const customs=getCustomSubjects(state.sem);
      const seen=new Map();
      [...getAvailableSubjects(),...customs].forEach(name=>{const key=normSubject(name);if(key&&!seen.has(key))seen.set(key,name)});
      let merged=[...seen.values()].sort((a,b)=>a.localeCompare(b));
      if(filterQuery){
        const q=normSubject(filterQuery);
        merged=merged.filter(s=>normSubject(s).includes(q));
      }
      const isAllSelected=(curSub==='all'||curSub===''||curSub==='__add');
      const allItem=`<button type="button" class="pf-sheet-item${isAllSelected?' selected':''}" onclick="setPrimeSubject('all')"><span>All subjects</span>${isAllSelected?'<i class="fa-solid fa-check pf-check"></i>':''}</button>`;
      const itemsHtml=merged.map(s=>{
        const isSel=(normSubject(s)===curSub);
        return `<button type="button" class="pf-sheet-item${isSel?' selected':''}" onclick="setPrimeSubject('${escJsStr(s)}')"><span>${escHtml(s)}</span>${isSel?'<i class="fa-solid fa-check pf-check"></i>':''}</button>`;
      }).join('');
      list.innerHTML=allItem+itemsHtml;
    }

    function onPrimeSubSearch(val){
      renderPrimeSubSheet(val);
    }

    function setPrimeSubject(subject){
      triggerHaptic();
      state.subject=String(subject);
      localStorage.setItem('bca-subject',state.subject);
      closePrimeSheet('sub');
      syncPrimeFinderUI();
      triggerLiveFilterUpdate();
    }

    function clearPrimeSem(){
      triggerHaptic();
      setPrimeSem(getDefaultSemester());
    }

    function clearPrimeSubject(){
      triggerHaptic();
      setPrimeSubject('all');
    }

    function clearPrimeType(){
      triggerHaptic();
      setPrimeType('all');
    }

    function clearAllPrimeFilters(){
      triggerHaptic();
      const defSem=getDefaultSemester();
      state.finderSemester=defSem;
      state.sem=defSem;
      state.subject='all';
      state.type='all';
      state.query='';
      localStorage.setItem('bca-subject','all');
      const searchInput=$('search');
      if(searchInput)searchInput.value='';
      const ds=$('deskSemester');
      if(ds)ds.textContent=defSem?`Semester ${defSem} resources`:'All resources';
      renderSubjectFilter();
      syncPrimeFinderUI();
      triggerLiveFilterUpdate();
      toast('Filters reset');
    }

    /* Profile Semester Sheet controls */
    function openProfileSemesterSheet(){
      triggerHaptic();
      renderProfileSemSheet();
      const sheet=$('profileSemSheet');
      if(sheet){
        if(sheet.parentElement!==document.body)document.body.appendChild(sheet);
        sheet.classList.add('open');
      }
    }
    function closeProfileSemSheet(){
      const sheet=$('profileSemSheet');
      if(sheet)sheet.classList.remove('open');
    }
    function renderProfileSemSheet(){
      const list=$('profileSemSheetList');
      if(!list)return;
      const cur=String(state.profileSemester||getProfileSemester()||'');
      const items=[];
      for(let i=1;i<=6;i++)items.push({val:String(i),label:`Semester ${i}`});
      list.innerHTML=items.map(item=>{
        const isSel=(cur===item.val);
        return `<button type="button" class="pf-sheet-item${isSel?' selected':''}" onclick="changeProfileSemester('${item.val}')"><span>${item.label}</span>${isSel?'<i class="fa-solid fa-check pf-check"></i>':''}</button>`;
      }).join('');
    }
    function changeProfileSemester(sem){
      triggerHaptic();
      const valid=(Number(sem)>=1&&Number(sem)<=6)?String(sem):'';
      if(!valid)return;
      saveProfileSemester(valid);
      closeProfileSemSheet();
      toast(`Semester updated to Semester ${valid} ✓`);
    }

    function expandPrimeFinder(){
      triggerHaptic();
      const finder=$('bca-prime-finder');
      if(finder){
        finder.scrollIntoView({behavior:'smooth',block:'center'});
        finder.classList.add('pf-highlight-pulse');
        setTimeout(()=>finder.classList.remove('pf-highlight-pulse'),1400);
      }
    }

    function openFinderAddSubjectFromSheet(){
      closePrimeSheet('sub');
      openFinderAddSubject();
    }

    function initPrimeStickyBarObserver(){
      const finderEl=$('bca-prime-finder');
      const stickyBar=$('pfStickyBar');
      if(!finderEl||!stickyBar)return;
      if('IntersectionObserver' in window){
        const observer=new IntersectionObserver((entries)=>{
          entries.forEach(entry=>{
            const rect=entry.boundingClientRect;
            const isPast=rect.bottom<75;
            stickyBar.hidden=!(!entry.isIntersecting&&isPast);
          });
        },{threshold:[0,0.1,1],rootMargin:'-65px 0px 0px 0px'});
        observer.observe(finderEl);
      }else{
        window.addEventListener('scroll',()=>{
          const rect=finderEl.getBoundingClientRect();
          stickyBar.hidden=!(rect.bottom<75);
        },{passive:true});
      }
    }

    function applyFilters(){updateSemesterOptions();state.finderSemester=($('semesterFilter')&&$('semesterFilter').value)||state.finderSemester||getDefaultSemester();state.sem=state.finderSemester;renderSubjectFilter();let subjectValue=$('subjectFilter')&&$('subjectFilter').value;if(subjectValue==='__add')subjectValue='all';if(subjectValue)state.subject=subjectValue;localStorage.setItem('bca-subject',state.subject);const __ds=$('deskSemester');if(__ds)__ds.textContent=state.finderSemester?`Semester ${state.finderSemester} resources`:'All resources';syncPrimeFinderUI();render()}
    /* Semester dropdown sabhi 6 semesters dikhata hai aur user ki
       onboarded/selected semester ko preserve karta hai. */
    function updateSemesterOptions(){
      const semSel=$('semesterFilter');
      if(!semSel)return;
      const def=getDefaultSemester();
      const current=semSel.value;
      const opts=[];
      for(let s=1;s<=6;s++)opts.push('<option value="'+s+'">Semester '+s+'</option>');
      semSel.disabled=false;
      semSel.innerHTML=opts.join('');
      const targetSem=state.finderSemester||def;
      const keep=(current&&current!=='all'&&Number(current)>=1&&Number(current)<=6)?current:(targetSem||'1');
      semSel.value=keep;
      state.finderSemester=semSel.value;
      state.sem=semSel.value;
      syncPrimeFinderUI();
    }
    function resetFinder(){clearAllPrimeFilters()}
    let lastSearchTrack={query:'',ts:0};
    function searchResources(value){clearTimeout(__searchTimeout);__searchTimeout=setTimeout(()=>{state.query=value;showSuggestions();render();try{const q=String(value||'').trim().toLowerCase();const now=Date.now();if(q.length>=3&&(q!==lastSearchTrack.query||now-lastSearchTrack.ts>4000)){lastSearchTrack={query:q,ts:now};const count=resources.filter(r=>`${r.title} ${r.subject}`.toLowerCase().includes(q)).length;trackEvent('search',{title:q,results:count});trackEvent('search_query',{title:q,results:count});}}catch(error){}},200)}
    /* ---- Subject filter engine ----
       Options = base subjects (per semester) + custom subjects the user added
       + subjects already present in uploads for the active college/semester.
       This is how unknown college-specific subjects discover themselves. */
    function getAvailableSubjects(){
      return [...new Set(resources.filter(r=>{
        const matchCollege=collegeMatchesFilter(r.college);
        const matchSem=semMatchesFilter(r.sem);
        const matchType=state.type==='all'||r.type===state.type;
        return matchCollege&&matchSem&&matchType;
      }).map(r=>String(r.subject||'').trim()).filter(Boolean))];
    }
    function renderSubjectFilter(){
      const sel=$('subjectFilter');if(!sel)return;
      const preferred=(typeof state.subject==='string'&&state.subject)||sel.value;
      const customs=getCustomSubjects(state.sem);
      const seen=new Map();
      [...getAvailableSubjects(),...customs].forEach(name=>{const key=normSubject(name);if(key&&!seen.has(key))seen.set(key,name)});
      const merged=[...seen.values()].sort((a,b)=>a.localeCompare(b));
      sel.innerHTML='<option value="all">All subjects</option>'+merged.map(s=>`<option value="${s.replace(/"/g,'&quot;')}">${escHtml(s)}</option>`).join('')+'<option value="__add">+ Add new subject&#8230;</option>';
      const values=[...sel.options].map(option=>option.value);
      sel.value=values.includes(preferred)?preferred:'all';
      const addRow=$('finderAddSubjectRow');if(addRow)addRow.hidden=sel.value!=='__add';
      renderSubjectCards();
    }
    /* Subject dropdown se naya subject add karne ka flow */
    function onSubjectFilterChange(sel){
      if(sel.value==='__add'){openFinderAddSubject();return}
      const addRow=$('finderAddSubjectRow');if(addRow)addRow.hidden=true;
      applyFilters();
    }
    function openFinderAddSubject(){
      if(state.sem==='all'){toast('Select a semester first');$('subjectFilter').value='all';return}
      const addRow=$('finderAddSubjectRow');
      if(addRow){addRow.hidden=false}
      const input=$('finderNewSubjectInput');if(input)input.focus();
    }
    function confirmFinderAddSubject(){
      const input=$('finderNewSubjectInput');
      const name=(input&&input.value||'').trim().replace(/\s+/g,' ');
      if(!name){toast('Type a subject name');if(input)input.focus();return}
      if(name.length<2){toast('Enter a slightly longer name');return}
      if(state.sem==='all'){toast('Select a semester first');return}
      const ok=addCustomSubject(Number(state.sem),name);
      if(input)input.value='';
      state.subject='all';
      localStorage.setItem('bca-subject','all');
      renderSubjectFilter();
      if($('subjectFilter'))$('subjectFilter').value='all';
      const addRow=$('finderAddSubjectRow');if(addRow)addRow.hidden=true;
      applyFilters();
      toast(ok?('"'+name+'" submitted ⏳ Admin approval ke baad dikhega'):('Could not submit "'+name+'". Please try again.'));
    }
    function cancelFinderAddSubject(){
      const addRow=$('finderAddSubjectRow');if(addRow)addRow.hidden=true;
      if($('subjectFilter'))$('subjectFilter').value='all';state.subject='all';localStorage.setItem('bca-subject','all');renderSubjectFilter();render();
    }
    /* ---- Upload form subject picker (semester ke hisaab se bharta hai) ---- */
    function updateUploadSubjects(){
      const sel=$('uploadSubjectSelect');if(!sel)return;
      const semSel=document.querySelector('#uploadModal select[name="semester"]');
      const sem=semSel&&semSel.value?Number(semSel.value):(Number(state.sem)||1);
      const seen=new Map();
      [...resources.filter(r=>r.sem===sem).map(r=>String(r.subject||'').trim()).filter(Boolean),
       ...getCustomSubjects(sem)
      ].forEach(name=>{const key=normSubject(name);if(key&&!seen.has(key))seen.set(key,name)});
      const sorted=[...seen.values()].sort((a,b)=>a.localeCompare(b));
      sel.innerHTML='<option value="">Select subject</option>'+sorted.map(s=>`<option value="${s.replace(/"/g,'&quot;')}">${escHtml(s)}</option>`).join('')+'<option value="__other">+ Other / new subject…</option>';
      sel.value='';
      onUploadSubjectChange(sel);
      syncUploadPickerLabels();
    }
    function onUploadSubjectChange(sel){const custom=$('customSubjectField');if(custom)custom.hidden=sel.value!=='__other'}
    function syncUploadPickerLabels(){
      const semSel=$('uploadSemester');const semLbl=$('uploadSemesterLabel');
      if(semSel&&semLbl&&semSel.selectedOptions[0])semLbl.textContent=semSel.selectedOptions[0].textContent;
      const typeSel=$('uploadType');const typeLbl=$('uploadTypeLabel');
      if(typeSel&&typeLbl){
        const opt=typeSel.selectedOptions[0];
        const isEmpty=!typeSel.value;
        typeLbl.textContent=opt?opt.textContent:'Select type';
        typeLbl.classList.toggle('is-placeholder',isEmpty);
      }
      const subSel=$('uploadSubjectSelect');const subLbl=$('uploadSubjectLabel');
      if(subSel&&subLbl){
        const opt=subSel.selectedOptions[0];
        const isEmpty=!subSel.value;
        subLbl.textContent=opt?opt.textContent:'Select subject';
        subLbl.classList.toggle('is-placeholder',isEmpty);
      }
      const vMsg=$('uploadValidationMsg');if(vMsg)vMsg.hidden=true;
    }
    window.syncUploadPickerLabels=syncUploadPickerLabels;
    function openUploadPicker(kind){
      triggerHaptic(10);
      const map={
        semester:{sel:$('uploadSemester'),title:'Select Semester'},
        type:{sel:$('uploadType'),title:'Select Resource Type'},
        subject:{sel:$('uploadSubjectSelect'),title:'Select Subject'}
      };
      const cfg=map[kind];
      if(!cfg||!cfg.sel)return;
      const sel=cfg.sel;
      const wrap=document.createElement('div');
      wrap.className='upload-picker-list';
      let sheet=null;
      Array.from(sel.options).filter(opt=>opt.value!=='').forEach(opt=>{
        const btn=document.createElement('button');
        btn.type='button';
        const isAct=opt.value===sel.value;
        btn.className='upload-picker-option bca-pressable'+(isAct?' active':'');
        btn.innerHTML=`<span>${escHtml(opt.textContent)}</span>${isAct?'<i class="fa-solid fa-check"></i>':''}`;
        btn.addEventListener('click',()=>{
          sel.value=opt.value;
          if(kind==='semester')updateUploadSubjects();
          if(kind==='subject')onUploadSubjectChange(sel);
          syncUploadPickerLabels();
          if(sheet&&typeof sheet.close==='function')sheet.close();
        });
        wrap.appendChild(btn);
      });
      if(window.BCA_UI&&window.BCA_UI.BottomSheet){
        sheet=new window.BCA_UI.BottomSheet({
          title:cfg.title,
          content:wrap,
          dismissOnBackdrop:true,
          dismissOnSwipe:true
        });
        sheet.open();
      }else{
        sel.hidden=false;
        sel.focus();
      }
    }
    window.openUploadPicker=openUploadPicker;
    /* ---- Subject cards (semester ke hisaab se, click par Notes/PYQ choice) ---- */
    function subjectIcon(name){
      const n=name.toLowerCase();
      if(/data\s*structure|algorithm/.test(n))return'fa-solid fa-sitemap';
      if(/dbms|database|sql/.test(n))return'fa-solid fa-database';
      if(/python/.test(n))return'fa-brands fa-python';
      if(/java/.test(n))return'fa-brands fa-java';
      if(/web|html|css|script/.test(n))return'fa-solid fa-code';
      if(/network|communication/.test(n))return'fa-solid fa-network-wired';
      if(/operating|^os$/.test(n))return'fa-solid fa-gears';
      if(/secur|cyber|hack/.test(n))return'fa-solid fa-shield-halved';
      if(/artificial|machine|learning|\bai\b/.test(n))return'fa-solid fa-brain';
      if(/cloud/.test(n))return'fa-solid fa-cloud';
      if(/math/.test(n))return'fa-solid fa-square-root-variable';
      if(/electron|archit|processor/.test(n))return'fa-solid fa-microchip';
      if(/software/.test(n))return'fa-solid fa-diagram-project';
      if(/graphic/.test(n))return'fa-solid fa-palette';
      if(/commerce|business/.test(n))return'fa-solid fa-cart-shopping';
      if(/mobile|app\b/.test(n))return'fa-solid fa-mobile-screen';
      if(/project/.test(n))return'fa-solid fa-rocket';
      if(/english/.test(n))return'fa-solid fa-comments';
      if(/environment/.test(n))return'fa-solid fa-leaf';
      return'fa-solid fa-book-open';
    }
    function subjectHue(name){let h=0;for(const ch of String(name))h=(h*31+ch.charCodeAt(0))%360;return h}
    function renderSubjectCards(){
      const wrap=$('subjectCards');if(!wrap)return;
      const profSem=state.profileSemester||getProfileSemester()||(state.sem!=='all'?state.sem:'');
      let subjects=[].concat(getCustomSubjects(profSem));
      const targetSem=profSem&&profSem!=='all'?Number(profSem):null;
      const enrolledResourceSubjects=[...new Set(resources.filter(r=>{
        const matchCollege=collegeMatchesFilter(r.college);
        const matchSem=targetSem?Number(r.sem)===targetSem:true;
        return matchCollege&&matchSem;
      }).map(r=>String(r.subject||'').trim()).filter(Boolean))];
      enrolledResourceSubjects.forEach(s=>{if(!subjects.some(x=>normSubject(x)===normSubject(s)))subjects.push(s)});

      const addCardHtml=`<button class="subject-card subject-card-add bca-pressable" type="button" onclick="openAddSubjectModal()" aria-label="Add Subject">
        <div class="subject-add-icon-wrap"><i class="fa-solid fa-plus"></i></div>
        <strong class="subject-add-label">Add Subject</strong>
      </button>`;

      if(!subjects.length){
        const emptyMsg=profSem
          ?'No subjects for your college in Semester '+profSem+' yet — add your own subject card!'
          :'Pick your semester in Profile — your subjects will show up here 📚';
        wrap.innerHTML='<div class="subject-empty"><i class="fa-solid fa-layer-group"></i><br>'+emptyMsg+'</div>'+addCardHtml;
        if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
          wrap.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
        }
        return;
      }
      const seen=new Map();subjects.forEach(s=>{const key=normSubject(s);if(key&&!seen.has(key))seen.set(key,s)});
      const countFor=s=>resources.filter(r=>subjectMatchesFilter(r.subject,s)&&collegeMatchesFilter(r.college)&&(targetSem?Number(r.sem)===targetSem:true)).length;
      /* Har subject ke semesters: cloud subject + uploaded resources */
      const semsOf=s=>{const n=normSubject(s);const set=new Set();cloudSubjects.forEach(c=>{if(c.semester!=null&&normSubject(c.name)===n)set.add(Number(c.semester))});resources.forEach(r=>{if(r.subject&&r.sem!=null&&subjectMatchesFilter(r.subject,s))set.add(Number(r.sem))});return [...set].sort((a,b)=>a-b)};
      const cardsHtml=[...seen.values()].map((s,i)=>{
        const hue=subjectHue(s);const count=countFor(s);const sems=semsOf(s);
        const semBadge=sems.length?`<span class="subject-badge-sem"><i class="fa-solid fa-layer-group"></i>Semester ${sems.join(' &amp; ')}</span>`:'';
        return `<button class="subject-card bca-pressable" style="--hue:${hue};animation-delay:${Math.min(i*45,450)}ms" onclick="openSubjectType('${escJsStr(s)}')">
          <span class="subject-card-icon"><i class="${subjectIcon(s)}"></i></span>
          <strong>${escHtml(s)}</strong>
          <span class="subject-card-meta">${semBadge}${count?`<small>${count} material${count>1?'s':''}</small>`:''}</span>
          <span class="subject-card-go"><i class="fa-solid fa-arrow-right"></i></span>
        </button>`}).join('');
      wrap.innerHTML=cardsHtml+addCardHtml;
      if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
        wrap.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
      }
    }
    function setSuggestedSubject(name){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const input=$('modalSubjectInput');
      if(input){
        input.value=name;
        input.focus();
      }
    }
    /* ---- Add a new custom subject -> modal / bottom sheet flow ---- */
    function openAddSubjectModal(){
      if(isGuestMode()){
        requireAccount('Sign up or log in to add custom subjects.','add_subject');
        return;
      }
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const m=$('addSubjectModal');
      if(!m)return;
      const input=$('modalSubjectInput');
      if(input)input.value='';
      const profSem=state.profileSemester||getProfileSemester()||(state.sem!=='all'?state.sem:'');
      const badge=$('addSubjectSemBadge');
      if(badge)badge.innerHTML='<i class="fa-solid fa-layer-group"></i> '+(profSem&&profSem!=='all'?('Semester '+profSem):'Semester 1');
      m.classList.add('open');
      if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
        m.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
      }
      setTimeout(()=>{if(input)input.focus();},120);
    }
    function closeAddSubjectModal(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const m=$('addSubjectModal');
      if(m)m.classList.remove('open');
      const input=$('modalSubjectInput');
      if(input)input.blur();
    }
    function submitModalSubject(){
      const input=$('modalSubjectInput');
      const name=(input&&input.value||'').trim().replace(/\s+/g,' ');
      if(!name){toast('Type a subject name');if(input)input.focus();return}
      if(name.length<2){toast('Please use a slightly longer name');return}
      let targetSem=state.profileSemester||getProfileSemester()||(state.sem!=='all'?state.sem:'1');
      if(!targetSem||targetSem==='all')targetSem='1';
      const ok=addCustomSubject(Number(targetSem),name);
      closeAddSubjectModal();
      renderSubjectFilter();
      renderSubjectCards();
      render();
      toast(ok?(`"${name}" added to Semester ${targetSem} 📚`):(`Could not add "${name}". Please try again.`));
    }
    function addSubjectCard(){
      openAddSubjectModal();
    }
    let pendingSubject='';
    let stSheetDragBound=false;
    function initStSheetGestures(){
      if(stSheetDragBound) return;
      const modal=$('subjectTypeModal');
      const dialog=modal?modal.querySelector('.subject-type-dialog'):null;
      const handle=modal?modal.querySelector('.st-sheet-handle'):null;
      if(!modal||!dialog||!handle) return;
      stSheetDragBound=true;
      let isDragging=false, startY=0, deltaY=0;
      const onDragStart=(e)=>{
        if(!modal.classList.contains('open'))return;
        isDragging=true;
        startY=e.clientY||(e.touches&&e.touches[0]?e.touches[0].clientY:0);
        deltaY=0;
        dialog.style.transition='none';
      };
      const onDragMove=(e)=>{
        if(!isDragging)return;
        const currentY=e.clientY||(e.touches&&e.touches[0]?e.touches[0].clientY:0);
        deltaY=Math.max(0,currentY-startY);
        dialog.style.transform='translateY('+deltaY+'px)';
      };
      const onDragEnd=()=>{
        if(!isDragging)return;
        isDragging=false;
        dialog.style.transition='';
        dialog.style.transform='';
        if(deltaY>75){
          closeSubjectType();
        }
        deltaY=0;
      };
      handle.addEventListener('pointerdown',onDragStart);
      window.addEventListener('pointermove',onDragMove);
      window.addEventListener('pointerup',onDragEnd);
      window.addEventListener('pointercancel',onDragEnd);
    }

    // Interactive elements haptic delegation: cards, browse buttons, close button
    document.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.subject-type-btn, .subject-type-dialog .close, .subject-card, .st-go, .profile-stat-card, .profile-action-btn, .avatar-btn, #profileNameSave, .danger-logout, .profile-dialog .close, .empty-action-btn, .avatar-edit-badge, .file-box, .drive-import-btn, .upload-submit-btn, .upload-dialog .close, .photo-btn, .qa-share-btn, .upload-success-card button, .gw-cta, .gw-signup, .gw-close-btn, .gw-item, #accessAuthSubmit, .oauth-button, #accessAuthSwitch, .access-close-btn');
      if (el) {
        try {
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(20);
          }
        } catch (err) {}
      }
    }, { passive: true });

    function openSubjectType(subject){
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(20);}catch(e){}
      pendingSubject=subject;
      const title=$('subjectTypeTitle');if(title)title.textContent=subject;
      const icon=$('subjectTypeIcon');if(icon)icon.innerHTML='<i class="'+subjectIcon(subject)+'"></i>';
      const modal=$('subjectTypeModal');
      if(modal){
        modal.classList.add('open');
        initStSheetGestures();
      }
    }
    function closeSubjectType(){
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(20);}catch(e){}
      const modal=$('subjectTypeModal');
      if(modal)modal.classList.remove('open');
    }
    function browseSubjectAs(kind){
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(20);}catch(e){}
      const subject=pendingSubject;if(!subject)return;
      if(state.profileSemester){state.finderSemester=state.profileSemester;state.sem=state.profileSemester;syncPrimeFinderUI();}
      state.subject=subject;localStorage.setItem('bca-subject',state.subject);
      state.type=kind;
      document.querySelectorAll('#typeChips .chip').forEach(chip=>chip.classList.toggle('active',chip.textContent.trim()===(kind==='pyq'?'PYQs':'Notes')));
      closeSubjectType();
      // Smooth content experience: skeleton first, then staggered results
      showResourceSkeletons(6);
      $('resources').scrollIntoView({behavior:'smooth',block:'start'});
      setTimeout(()=>{
        const grid=$('resources');
        if(grid)grid.classList.add('reveal');
        render();
        toast((kind==='pyq'?'PYQs':'Notes')+': '+subject);
        setTimeout(()=>{if(grid)grid.classList.remove('reveal')},900);
      },520);
    }
    function showResourceSkeletons(count){
      const grid=$('resources');if(!grid)return;
      let html='';
      for(let i=0;i<count;i++)html+='<article class="resource skel"><span class="sk-title"></span><span class="sk-line"></span><span class="sk-line short"></span><span class="sk-line"></span><span class="sk-line short"></span></article>';
      grid.innerHTML=html;
    }
    /* ---- Feedback / bug report ---- */
    let feedbackKind = 'bug';
    let feedbackSheetDragBound = false;

    function initFeedbackSheetGestures() {
      if (feedbackSheetDragBound) return;
      const modal = $('feedbackModal');
      const dialog = modal ? modal.querySelector('.feedback-dialog') : null;
      const handle = modal ? modal.querySelector('#fbSheetHandle') : null;
      const head = modal ? modal.querySelector('.fb-head') : null;
      if (!modal || !dialog) return;
      feedbackSheetDragBound = true;
      let isDragging = false, startY = 0, deltaY = 0;

      const onDragStart = (e) => {
        if (!modal.classList.contains('open')) return;
        if (e.target && e.target.closest('button, input, textarea, a, select, label')) return;
        isDragging = true;
        startY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = 0;
        dialog.style.transition = 'none';
      };

      const onDragMove = (e) => {
        if (!isDragging) return;
        const currentY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = Math.max(0, currentY - startY);
        dialog.style.transform = 'translateY(' + deltaY + 'px)';
      };

      const onDragEnd = () => {
        if (!isDragging) return;
        isDragging = false;
        dialog.style.transition = '';
        dialog.style.transform = '';
        if (deltaY > 80) {
          if (window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(10);
          else if (navigator.vibrate) navigator.vibrate(10);
          closeModals();
        }
        deltaY = 0;
      };

      if (handle) {
        handle.addEventListener('pointerdown', onDragStart);
      }
      if (head) {
        head.addEventListener('pointerdown', onDragStart);
      }
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd);
      window.addEventListener('pointercancel', onDragEnd);
    }

    function openFeedback(){
      if(!supabaseClient){toast('Feedback is unavailable right now');return}
      closeModals();
      const email = getUploaderEmail() || (accountSession && (accountSession.email || (accountSession.user_metadata && accountSession.user_metadata.email))) || '';
      const emailEl = $('fbAccountEmail');
      if (emailEl) emailEl.textContent = email || (accountSession ? 'Verified student account' : 'Guest visitor');

      setFeedbackKind(document.querySelector('.fb-kind.active') || document.querySelector('.fb-kind'));
      const fbModal = $('feedbackModal');
      if (fbModal) fbModal.classList.add('open');
      initFeedbackSheetGestures();

      if (window.BCA_UI && window.BCA_UI.PressableScale) {
        document.querySelectorAll('.fb-kind, .fb-close, .fb-file-box, .fb-submit-btn, .fb-thumb-remove').forEach(el => {
          if (!el.dataset.pressableInit) {
            el.dataset.pressableInit = 'true';
            window.BCA_UI.PressableScale(el, { scale: 0.97, haptic: true });
          }
        });
      }
      if (window.BCA_UI && window.BCA_UI.triggerLightHaptic) {
        window.BCA_UI.triggerLightHaptic(10);
      } else if (navigator.vibrate) {
        navigator.vibrate(10);
      }
    }

    function setFeedbackKind(btn){
      if(!btn)return;
      document.querySelectorAll('.fb-kind').forEach(k=>k.classList.remove('active'));
      btn.classList.add('active');
      feedbackKind = btn.dataset.kind || 'idea';
      if (window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(10);
      else if (navigator.vibrate) navigator.vibrate(10);
    }

    function showFeedbackFile(input){
      const file=input.files[0];
      const label=$('feedbackFileName');
      if(label)label.textContent=file?file.name:'Tap to attach screenshot';
      const wrap=$('fbThumbWrap'),thumb=$('fbThumb');
      if(file&&wrap&&thumb){
        const reader=new FileReader();
        reader.onload=e=>{thumb.src=e.target.result;wrap.hidden=false};
        reader.readAsDataURL(file);
      }else if(wrap){wrap.hidden=true}
    }

    function removeFeedbackFile(e){
      if(e)e.preventDefault();
      const input=$('feedbackFile');if(input)input.value='';
      const wrap=$('fbThumbWrap');if(wrap)wrap.hidden=true;
      if($('feedbackFileName'))$('feedbackFileName').textContent='Tap to attach screenshot';
    }

    function updateFbCount(value){
      const counter=$('fbCount');
      if(counter)counter.textContent=String(value.length)+'/1000';
    }

    async function submitFeedback(event){
      event.preventDefault();
      const form=event.target;
      const message=form.querySelector('textarea[name="message"]').value.trim();
      if(message.length<5){toast('Please add a little more detail');return}
      const btn=form.querySelector('button[type="submit"]') || $('fbSubmitBtn');
      const originalBtnHtml=btn.innerHTML;
      btn.disabled=true;
      btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> <span>Sending…</span>';
      try{
        let screenshotUrl=null;
        const file=$('feedbackFile').files[0];
        if(file){
          if(file.size>5*1024*1024)throw new Error('The screenshot must be smaller than 5 MB');
          const ext=(file.name.split('.').pop()||'png').toLowerCase().replace(/[^a-z0-9]/g,'')||'png';
          const path='fb-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
          const {error:upErr}=await supabaseClient.storage.from('feedback').upload(path,file);
          if(upErr)throw upErr;
          const {data:pub}=supabaseClient.storage.from('feedback').getPublicUrl(path);
          screenshotUrl=pub.publicUrl;
        }
        const sessionName=(accountSession&&(accountSession.displayName||(accountSession.user_metadata&&accountSession.user_metadata.name)))||(accountSession?'Student':'Guest visitor');
        const userEmail=getUploaderEmail()||(accountSession&&accountSession.email)||'guest@bcaprime.web';
        const formattedMsg = feedbackRatingTag ? `[Rating: ${feedbackRatingTag}/5 stars]\n${message}` : message;
        const row={
          kind:feedbackKind,
          message:formattedMsg.slice(0,1000),
          user_email:userEmail,
          user_name:String(sessionName||'').slice(0,120),
          screenshot_url:screenshotUrl,
          page_url:location.href.slice(0,300),
          user_agent:navigator.userAgent.slice(0,300)
        };
        const {error}=await supabaseClient.from('feedback').insert(row);
        const ratingForAlert = feedbackRatingTag;
        feedbackRatingTag = null;
        if(error)throw error;
        // Non-blocking Admin Telegram alert
        try {
          sendAdminTelegramAlert('feedback', {
            kind: row.kind,
            rating: ratingForAlert || null,
            message: message,
            user_name: row.user_name,
            user_email: row.user_email
          });
        } catch (_e) {}
        closeModals();
        form.reset();
        if($('feedbackFileName'))$('feedbackFileName').textContent='Tap to attach screenshot';
        const thumbWrap=$('fbThumbWrap');if(thumbWrap)thumbWrap.hidden=true;
        if($('fbCount'))$('fbCount').textContent='0/1000';
        if(window.BCA_UI && window.BCA_UI.Toast){
          window.BCA_UI.Toast.success('Thanks! Your feedback is in 🙏 We\'ll review it soon');
        } else {
          toast('Thanks! Your feedback is in 🙏 We\'ll review it soon');
        }
      }catch(error){
        console.error('[BCAPrime] Feedback error:',error);
        const errMsg = 'Feedback send failed: ' + (error&&error.message||error);
        if(window.BCA_UI && window.BCA_UI.Toast){
          window.BCA_UI.Toast.error(errMsg);
        } else {
          toast(errMsg);
        }
      }finally{
        btn.disabled=false;
        btn.innerHTML=originalBtnHtml;
      }
    }
    function showSuggestions(){const query=$('search').value.trim().toLowerCase();const matches=resources.filter(r=>`${r.title} ${r.subject}`.toLowerCase().includes(query)).slice(0,4);$('suggestions').innerHTML=(query?matches.map(r=>`<button class="suggestion" onclick="chooseSuggestion('${escJsStr(r.title)}')"><i class="fa-solid fa-magnifying-glass"></i> ${escHtml(r.title)}</button>`).join(''):'<small style="padding:5px 8px;color:var(--muted)">Search by subject, paper or resource type</small>');$('suggestions').classList.add('open')}
    function chooseSuggestion(title){$('search').value=title;state.query=title;closeSuggestions();render()}
    function closeSuggestions(){$('suggestions').classList.remove('open')}
    function focusFinder(){$('bca-prime-finder').scrollIntoView({behavior:'smooth'})}
    function scrollToLibrary(){const lib=$('library')||$('bca-prime-finder');if(lib)lib.scrollIntoView({behavior:'smooth',block:'start'});render()}
    function selectTab(tab,button){
      triggerHaptic(10);
      document.querySelectorAll('.bottom-tab').forEach(item=>item.classList.remove('active'));
      if(button) button.classList.add('active');
      if(tab==='profile'){state.savedOnly=false;openProfile();return}
      if(tab==='saved' && isGuestMode()){
        requireAccount('Sign up or log in to bookmark and view saved resources.','saved');
        return;
      }
      state.savedOnly=tab==='saved';
      if(tab==='semesters'){const grid=$('semesterGrid');if(grid)grid.scrollIntoView({behavior:'smooth',block:'start'});else $('library').scrollIntoView({behavior:'smooth',block:'start'});}
      else if(tab==='saved')$('resources').scrollIntoView({behavior:'smooth',block:'start'});
      else $('library').scrollIntoView({behavior:'smooth',block:'start'});
      render();
    }
    window.selectTab=selectTab;
    window.setTab=selectTab;
    function toggleSave(id){
      triggerHaptic(10);
      if(isGuestMode()){
        requireAccount('Sign up or log in to bookmark and save study material.','save',id);
        return;
      }
      const isSaving=!state.saved.includes(id);
      state.saved=isSaving?[...state.saved,id]:state.saved.filter(x=>x!==id);
      localStorage.setItem('bca-saved',JSON.stringify(state.saved));
      if(isSaving){
        try{
          window.dispatchEvent(new CustomEvent('primebuddy:react', {
            detail: { type: 'save', message: 'Saved for exams! 📚' }
          }));
        }catch(_e){}
      }
      setTimeout(render,90);
    }
    let restrictedAction=null;
    function isGuestMode(){
      return sessionStorage.getItem('bca-guest-mode')==='true' || !accountSession;
    }
    function openSignUpPage(message,action='',title=''){
      if(!isGuestMode() && accountSession)return true;
      if(action) {
        restrictedAction={action,title};
        try{sessionStorage.setItem('bca-pending-action',JSON.stringify({action,title}));}catch(e){}
      }
      closeModals();
      setGateMode('signup');
      if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
        const gate=$('authGate');
        if(gate)gate.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
      }
      if(message){
        if($('gateSubtitle')) $('gateSubtitle').textContent=message;
        if($('gateAccountMessage')) $('gateAccountMessage').textContent=message;
      }
      try{
        document.documentElement.classList.remove('auth-known');
        document.documentElement.classList.add('auth-gate-open');
      }catch(e){}
      const gate=$('authGate');
      if(gate){
        gate.hidden=false;
        gate.style.setProperty('display','flex','important');
      }
      const shell=$('appShell');
      if(shell){
        shell.hidden=true;
        shell.style.setProperty('display','none','important');
      }
      const tabs=$('appTabs');
      if(tabs){
        tabs.hidden=true;
        tabs.style.setProperty('display','none','important');
      }
      window.scrollTo({top:0,left:0,behavior:'instant'});
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(20);}catch(e){}
      return false;
    }
    function requireAccount(message,action,title=''){
      if(!isGuestMode() && accountSession)return true;
      return openSignUpPage(message,action,title);
    }
    function setAccessAuthMode(mode){return openSignUpPage('',mode);}
    function resumeRestrictedAction(){
      if(!accountSession)return;
      let action=restrictedAction;
      if(!action){
        try{
          const raw=sessionStorage.getItem('bca-pending-action');
          if(raw){sessionStorage.removeItem('bca-pending-action');action=JSON.parse(raw);}
        }catch(e){}
      }
      restrictedAction=null;
      if(!action)return;
      closeModals();
      if(action.action==='save'&&action.title)toggleSave(action.title);
      if(action.action==='saved')selectTab('saved');
      if(action.action==='upload')openUpload();
      if(action.action==='download')download(action.title);
      if(action.action==='feedback')openFeedback();
      if(action.action==='qr-login')openQrScanner();
      if(action.action==='senior-request'||action.action==='senior-req')openSeniorRequest();
      if(action.action==='juniors-request'||action.action==='juniors-req')openJuniorsRequest();
      if(action.action==='add_subject'||action.action==='add-subject')openAddSubjectModal();
      if(action.action==='mocktest'){if(typeof unlockDetailedAnalysisIfLoggedIn==='function')unlockDetailedAnalysisIfLoggedIn();if(typeof openMockTestHub==='function')openMockTestHub();}
    }
    async function submitAccessAuth(event){if(event)event.preventDefault();return openSignUpPage();}

    /* Guess a file extension from the resource so the saved file is never extension-less. */
    function guessExt(resource){const n=((resource&&(resource.fileName||resource.fileUrl))||'').split(/[?#]/)[0];const m=n.match(/\.([a-z0-9]{1,5})$/i);return m?'.'+m[1].toLowerCase():''}
    /* Comprehensive MIME type map for robust mobile (iOS/Android) downloads. */
    function getFileMimeType(fileName,fallbackType){
      const ext=((fileName||'').split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)||[])[1]||'';
      const map={
        pdf:'application/pdf',
        docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        doc:'application/msword',
        pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ppt:'application/vnd.ms-powerpoint',
        txt:'text/plain;charset=utf-8',
        png:'image/png',
        jpg:'image/jpeg',
        jpeg:'image/jpeg',
        webp:'image/webp',
        svg:'image/svg+xml',
        zip:'application/zip'
      };
      return map[ext.toLowerCase()]||fallbackType||'application/octet-stream';
    }
    /* Mobile-safe file save: uses off-screen anchor and MouseEvent dispatch so mobile WebKit/Chromium reliably trigger the download */
    function saveUrlAs(url,fileName,isBlob){
      const a=document.createElement('a');
      a.href=url;
      if(fileName){
        a.download=fileName;
        a.setAttribute('download',fileName);
      }
      a.rel='noopener noreferrer';
      /* Position offscreen instead of display:none so mobile WebKit & Android properly register programmatic clicks */
      a.style.position='fixed';
      a.style.top='-9999px';
      a.style.left='-9999px';
      a.style.opacity='0';
      a.style.pointerEvents='none';
      /* Cross-origin fallback on mobile: open in new tab so it doesn't unload the SPA */
      if(!isBlob&&isRemoteFile(url)){
        a.target='_blank';
      }
      document.body.appendChild(a);
      try{
        a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));
      }catch(e){
        a.click();
      }
      setTimeout(()=>{try{a.remove()}catch(err){}},10000);
      return true;
    }
    /* Mobile-safe Blob download: fetch -> typed Blob -> objectURL.
       Keeps Blob URL alive for 60s so Android DownloadManager and iOS Safari save dialogs have time to complete. */
    async function fetchBlobDownload(url,fileName){
      try{
        const res=await fetch(url,{mode:'cors'});
        if(!res.ok)return false;
        const rawBlob=await res.blob();
        const mime=getFileMimeType(fileName,rawBlob.type);
        const safeBlob=new Blob([rawBlob],{type:mime});
        const blobUrl=URL.createObjectURL(safeBlob);
        saveUrlAs(blobUrl,fileName,true);
        setTimeout(()=>{try{URL.revokeObjectURL(blobUrl)}catch(e){}},60000);
        return true;
      }catch(e){
        console.warn('[BCAPrime] fetchBlobDownload error:',e);
        return false;
      }
    }
    async function download(title){
      /* Strict auth guard: block the download completely and open the Login/Signup modal for guests. */
      if(isGuestMode()){
        requireAccount('Sign up or log in to download "'+title+'".','download',title);
        return;
      }
      if(!accountSession){
        try{ if(supabaseClient){ const {data}=await supabaseClient.auth.getSession(); if(data&&data.session)accountSession=normalizeSupabaseUser(data.session.user); } }catch(e){}
      }
      if(!accountSession){
        requireAccount('Sign up or log in to download "'+title+'".','download',title);
        return;
      }
      bumpDownload(rcId(title));
      const resource=resources.find(item=>item.title===title);
      trackEvent('download',{title,type:resource&&resource.type,subject:resource&&resource.subject,sem:resource&&resource.sem});
      trackEvent('download_success',{title,type:resource&&resource.type,subject:resource&&resource.subject,sem:resource&&resource.sem});
      try{
        window.dispatchEvent(new CustomEvent('primebuddy:react', {
          detail: { type: 'save', message: 'Got it in your vault! ✅' }
        }));
      }catch(_e){}
      if(resource&&(resource.fileData||resource.fileUrl)){
        if(!await ensureFileAvailable(resource,'download')){
          trackEvent('download_failed',{title,type:resource&&resource.type,subject:resource&&resource.subject,sem:resource&&resource.sem,reason:'unavailable'});
          return;
        }
        const fileName=resource.fileName||((title||'note').replace(/\W+/g,'-')+guessExt(resource));
        if(resource.fileData){
          /* data: URL — convert to Blob for mobile browsers that reject large data: URL downloads */
          const ok=await fetchBlobDownload(resource.fileData,fileName);
          if(!ok)saveUrlAs(resource.fileData,fileName,false);
          toast('Download started');
          return;
        }
        const raw=resource.fileUrl||'';
        if(isRemoteFile(raw)){
          /* Private bucket: signed URL lo (Supabase session verify hoti hai) */
          const signed=await fetchSignedUrl(resource,'download');
          if(!signed){
            /* Token hi nahi mila (QR-linked/synthetic session) -> is device par proper
               login zaroori hai; misleading generic error ki jagah login wall do. */
            trackEvent('download_failed',{title,type:resource&&resource.type,subject:resource&&resource.subject,sem:resource&&resource.sem,reason:'unsigned'});
            const token=await firebaseIdToken();
            if(!token){
              requireAccount('For secure downloads, log in with your account on this device.','download',title);
              return;
            }
            toast('Could not start download — please try again.');
            return;
          }
          const ok=await fetchBlobDownload(signed,fileName);
          if(!ok)saveUrlAs(signed,fileName,false);/* fallback with target="_blank" */
          toast('Download started');
          return;
        }
        saveUrlAs(raw,fileName,false);
        toast('Download started');
        return;
      }
      const blob=new Blob([`BCAPrime resource\n${title}\n\nUse this as a study reference.`],{type:'text/plain;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      saveUrlAs(url,(title||'note').replace(/\W+/g,'-')+'.txt',true);
      setTimeout(()=>{try{URL.revokeObjectURL(url)}catch(e){}},60000);
      toast('Demo download started');
    }
    let accountMode='signup';let accessAuthMode='signup';let accountSession=null;let authSuppress=false;let profileRealtimeChannel=null;
    /* ============ Guest Mode: welcome popup + signed URLs ============
       Bucket PRIVATE hai — seedha public URL ab kaam nahi karta. Har Read/Preview/Download
       se pehle sign-resource Edge Function se ek chhota-lived SIGNED URL lete hain.
       Guest = UNLIMITED reading/viewing. Download + Upload = sign-up wall. */
    function getGuestId(){
      try{
        let g = localStorage.getItem('bca-guest-id');
        if(!g){ g = (crypto.randomUUID ? crypto.randomUUID() : 'g-'+Date.now()+'-'+Math.random().toString(36).slice(2,10)); localStorage.setItem('bca-guest-id', g); }
        return g;
      }catch(e){ return 'g-session'; }
    }
    /* Legacy key cleanup: preview limits ab khatam, purane counters hata do. */
    try{ sessionStorage.removeItem('bca-guest-previews'); }catch(e){}
    /* Unlimited reading — koi client-side preview limit nahi rahi. */
    function consumeGuestPreview(resource){ return true; }
    /* (supabaseAccessToken ki duplicate declaration yahan se hata di gayi —
       single hardened definition aur neeche, OTP section ke paas hai.) */
    /* Signed URL lo. Guest -> preview mode (server quota). Logged-in -> preview/download. */
    async function fetchSignedUrl(resource, mode){
      const raw = resource && (resource.fileUrl || '');
      if(!raw) return '';
      if(!isRemoteFile(raw)) return raw;               /* data:/local — sign ki zaroorat nahi */
      if(!supabaseClient || typeof SUPABASE_URL === 'undefined') return raw;
      try{
        const token = await supabaseAccessToken();
        const headers = { 'Content-Type':'application/json', 'apikey': SUPABASE_PUBLISHABLE_KEY, 'Authorization':'Bearer ' + (token || SUPABASE_PUBLISHABLE_KEY) };
        const body = { fileUrl: raw, mode: mode || 'preview', resourceId: (resource && resource.id != null) ? String(resource.id) : '' };
        if(!accountSession) body.guestId = getGuestId();   /* guest = server-side preview quota */
        const res = await fetch(SUPABASE_URL + '/functions/v1/sign-resource', { method:'POST', headers, body: JSON.stringify(body) });
        if(!res.ok) return '';
        const data = await res.json();
        return (data && data.ok && data.url) ? data.url : '';
      }catch(e){ return ''; }
    }
    /* Guest welcome popup + sign-up CTA */

    /* Guest & Access Auth Sheet Gesture Handlers (Rule 3) */
    let gwSheetDragBound = false;
    function initGwSheetGestures() {
      if (gwSheetDragBound) return;
      const modal = $('guestWelcomeModal');
      const dialog = modal ? modal.querySelector('.gw-dialog') : null;
      const handle = modal ? modal.querySelector('.gw-sheet-handle') : null;
      if (!modal || !dialog || !handle) return;
      gwSheetDragBound = true;
      let isDragging = false, startY = 0, deltaY = 0;

      const onDragStart = (e) => {
        if (!modal.classList.contains('open')) return;
        isDragging = true;
        startY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = 0;
        dialog.style.transition = 'none';
      };

      const onDragMove = (e) => {
        if (!isDragging) return;
        const currentY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = Math.max(0, currentY - startY);
        dialog.style.transform = 'translateY(' + deltaY + 'px)';
      };

      const onDragEnd = () => {
        if (!isDragging) return;
        isDragging = false;
        dialog.style.transition = '';
        dialog.style.transform = '';
        if (deltaY > 75) {
          closeGuestWelcome();
        }
        deltaY = 0;
      };

      handle.addEventListener('pointerdown', onDragStart);
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd);
      window.addEventListener('pointercancel', onDragEnd);
    }

    let accessSheetDragBound = false;
    function initAccessSheetGestures() {
      if (accessSheetDragBound) return;
      const modal = $('accessAuthModal');
      const dialog = modal ? modal.querySelector('.access-dialog') : null;
      const handle = modal ? modal.querySelector('.access-sheet-handle') : null;
      if (!modal || !dialog || !handle) return;
      accessSheetDragBound = true;
      let isDragging = false, startY = 0, deltaY = 0;

      const onDragStart = (e) => {
        if (!modal.classList.contains('open')) return;
        isDragging = true;
        startY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = 0;
        dialog.style.transition = 'none';
      };

      const onDragMove = (e) => {
        if (!isDragging) return;
        const currentY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = Math.max(0, currentY - startY);
        dialog.style.transform = 'translateY(' + deltaY + 'px)';
      };

      const onDragEnd = () => {
        if (!isDragging) return;
        isDragging = false;
        dialog.style.transition = '';
        dialog.style.transform = '';
        if (deltaY > 75) {
          closeModals();
        }
        deltaY = 0;
      };

      handle.addEventListener('pointerdown', onDragStart);
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd);
      window.addEventListener('pointercancel', onDragEnd);
    }
    function showGuestWelcome(){
      if(sessionStorage.getItem('bca-guest-welcome-seen')==='true') return;
      const m=$('guestWelcomeModal');
      if(!m) return;
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(20);}catch(e){}
      m.classList.add('open');
      initGwSheetGestures();
    }
    function closeGuestWelcome(){
      sessionStorage.setItem('bca-guest-welcome-seen','true');
      const m=$('guestWelcomeModal');
      if(m) m.classList.remove('open');
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(10);}catch(e){}
    }
    function guestSignupPrompt(title){
      closeGuestWelcome();
      if(title) requireAccount('Sign up or log in to download "'+title+'".','download',title);
      else requireAccount('Create a free account to unlock full downloads and uploads.','download','');
    }
    /* ============ Strict Email Verification gate ============
       Email/password users MUST verify before entering the app.
       Google / Apple (OAuth) users are already verified -> they bypass.
       isEmailVerified status is also persisted to user_profiles. */
    let verifyPollTimer=null,verifyPollOn=false;
    function isFederatedUser(user){try{return !!(user&&user.providerData&&user.providerData.some(p=>p.providerId==='google.com'||p.providerId==='apple.com'))}catch(e){return false}}
    function isVerifiedUser(user){user=user||accountSession;if(!user)return false;if(isFederatedUser(user))return true;if(user.emailVerified===true)return true;try{return !!(user.uid&&localStorage.getItem('bca-email-verified')===user.uid)}catch(e){return false}}
    function saveVerificationStatus(verified){
      try{if(verified){if(accountUid())localStorage.setItem('bca-email-verified',accountUid())}else{localStorage.removeItem('bca-email-verified')}}catch(e){}
      if(!supabaseClient||!accountUid())return;
      try{supabaseClient.from('user_profiles').update({is_email_verified:!!verified,updated_at:new Date().toISOString()}).eq('uid',accountUid()).then(()=>{},()=>{})}catch(e){}
    }
    /* Verification source of truth = user_profiles.is_email_verified (server
       flip karta hai api/verify-otp). Isko session start + OTP poll par
       refresh karo aur normalized session object par cache karo. */
    async function refreshVerificationFlag(user){
      if(!supabaseClient||!user||!user.uid)return false;
      if(isFederatedUser(user)){user.emailVerified=true;return true}
      try{
        const {data}=await supabaseClient.from('user_profiles').select('is_email_verified').eq('uid',user.uid).maybeSingle();
        if(!data)return false;
        const ok=!!data.is_email_verified;
        user.emailVerified=ok;
        try{if(ok)localStorage.setItem('bca-email-verified',user.uid);else if(localStorage.getItem('bca-email-verified')===user.uid)localStorage.removeItem('bca-email-verified')}catch(e){}
        return ok;
      }catch(e){return false}
    }
    function stopVerifyPolling(){if(verifyPollTimer){clearInterval(verifyPollTimer);verifyPollTimer=null}verifyPollOn=false}
    function startVerifyPolling(){
      if(verifyPollOn||!supabaseClient||!accountSession)return;verifyPollOn=true;
      verifyPollTimer=setInterval(async()=>{
        try{
          if(!accountSession||!accountSession.uid){stopVerifyPolling();return}
          await refreshVerificationFlag(accountSession);
          if(accountSession&&isVerifiedUser(accountSession)){stopVerifyPolling();closeVerifyEmail();saveVerificationStatus(true);sessionStorage.removeItem('bca-guest-mode');try{await tryClaimLegacyAccount(accountSession)}catch(e){}showAuthenticatedApp();resumeRestrictedAction();if($('profileModal').classList.contains('open'))renderAccount();toast('Email verified ✓')}
        }catch(e){}
      },3000);
    }
    function showVerifyEmail(email='',msg=''){
      const addr=$('verifyEmailAddr');if(addr)addr.textContent=email;
      const m=$('verifyEmailMessage');if(m)m.textContent=msg||'';
      const modal=$('verifyEmailModal');if(modal){try{closeModals()}catch(e){}if(modal.parentNode!==document.body)document.body.appendChild(modal);else document.body.appendChild(modal);modal.style.zIndex='9999';modal.classList.add('open')}
      startVerifyPolling();
    }
    function closeVerifyEmail(){stopVerifyPolling();const modal=$('verifyEmailModal');if(modal)modal.classList.remove('open')}
    async function resendVerificationEmail(event){if(event)event.preventDefault();const msg=$('verifyEmailMessage');if(!supabaseClient){if(msg)msg.textContent='Sign-in is not available right now.';return}try{const email=(accountSession&&accountSession.email)||'';await requestOtp(email);if(msg)msg.textContent='Verification code sent again. Check your inbox / spam.'}catch(error){if(msg)msg.textContent=(error&&error.message)||'Could not send verification email.'}}
    async function confirmEmailVerified(event){if(event)event.preventDefault();const msg=$('verifyEmailMessage');try{if(!accountSession){closeVerifyEmail();return}await refreshVerificationFlag(accountSession);if(isVerifiedUser(accountSession)){stopVerifyPolling();closeVerifyEmail();saveVerificationStatus(true);sessionStorage.removeItem('bca-guest-mode');try{await tryClaimLegacyAccount(accountSession)}catch(e){}showAuthenticatedApp();resumeRestrictedAction();if($('profileModal').classList.contains('open'))renderAccount();toast('Email verified ✓');return}if(msg)msg.textContent='Not verified yet. Enter the 6-digit code we emailed to '+(accountSession.email?escHtml(accountSession.email):'your inbox')+', then try again.'}catch(error){if(msg)msg.textContent='Could not check verification status.'}}
    /* Gate helper used by every email/password login handler.
       Email verification gate removed — users get direct access on login. */
    async function ensureVerified(user){
      saveVerificationStatus(true);
      return true;
    }
    /* ===== OTP verification (dual option: link OR 6-digit code) =====
       Modern auto-popup flow: after a password signup the user stays
       signed in and an OTP modal pops up instantly. The 6-digit code is
       issued + verified server-side only (api/send-otp, api/verify-otp). */
    let pendingOtpApproval=false,otpResendTimer=null,otpCountdownEnd=0,otpSubmitting=false;
    function getAuthApiUrl(name){try{return (typeof AUTH_API!=='undefined'&&AUTH_API&&AUTH_API[name])?AUTH_API[name]:''}catch(e){return''}}
    /* Supabase access token — sign-resource server ise verify karta hai. Pehle LIVE
       Supabase session (har normal signup/login), warna accountSession (QR-linked
       synthetic session, jahan getIdToken hota hai). Dono fail ho to '' (guest). */
    async function supabaseAccessToken(){try{if(supabaseClient){const {data}=await supabaseClient.auth.getSession();if(data&&data.session&&data.session.access_token)return data.session.access_token}}catch(e){}try{if(accountSession&&typeof accountSession.getIdToken==='function'){return await accountSession.getIdToken()}}catch(e){}return''}
    /* OTP ke liye send-otp API call (modal state ALAG se handle hota hai).
       true = code bhej diya, false = token/url missing, throw = API error. */
    async function requestOtp(email){const url=getAuthApiUrl('sendOtp');if(!url||!email)return false;const token=await supabaseAccessToken();if(!token)return false;setOtpStatus('Sending your code…','');const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token,email})});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error('HTTP '+res.status+(data.error?(' - '+data.error):''));return true}
    function checkPasswordMatch(password,confirmEl,msgEl){const value=confirmEl&&typeof confirmEl.value==='string'?confirmEl.value:'';if(!value){if(msgEl)msgEl.textContent='Please confirm your password.';return false}if(password!==value){if(msgEl)msgEl.textContent='Passwords do not match. Please re-enter your confirmation.';return false}return true}
    /* ==== Google-first username signup ====
       Signup = Username + Password + Confirm -> Sign Up dabate hi Google
       account-picker khulta hai. Google select karne par user ka chosen
       password Firebase par set hota hai (server-side) aur username/email/name
       Supabase me save hota hai. Password kabhi plaintext me store nahi hota —
       sirf Firebase (hashed) me rehta hai. */
    function setLabelText(labelEl,text){if(labelEl&&labelEl.childNodes&&labelEl.childNodes[0])labelEl.childNodes[0].nodeValue=text}
    let pendingSignup=null,usernameCheckTimer=null,usernameRequestId=0;
    function isValidUsername(u){return /^[a-z0-9_]{3,20}$/.test((u||'').trim().toLowerCase())}
    async function checkUsernameAvailable(u, currentUid){if(!supabaseClient)return null;try{const clean=(u||'').trim().toLowerCase();const{data}=await supabaseClient.from('user_profiles').select('uid').eq('username',clean).maybeSingle();if(!data)return true;if(currentUid&&data.uid===currentUid)return true;return false}catch(e){return null}}
    async function liveUsernameCheck(input,hintId){
      const hint=$(hintId);
      if(!hint) return;
      // 1. Immediate synchronous timer cancel & request invalidation
      if(usernameCheckTimer){clearTimeout(usernameCheckTimer);usernameCheckTimer=null;}
      const currentReqId = ++usernameRequestId;
      const raw = input && typeof input.value === 'string' ? input.value : '';
      const u = raw.trim().toLowerCase();
      // 2. Immediate synchronous reset on empty or sub-length input
      if(!u){
        hint.textContent = '';
        hint.className = 'field-hint';
        return;
      }
      if(!isValidUsername(u)){
        hint.textContent = '3\u201320 letters, numbers or _';
        hint.className = 'field-hint bad';
        return;
      }
      hint.textContent = 'Checking\u2026';
      hint.className = 'field-hint';
      usernameCheckTimer = setTimeout(async ()=>{
        if(currentReqId !== usernameRequestId) return;
        const preVal = input && typeof input.value === 'string' ? input.value.trim().toLowerCase() : '';
        if(!preVal || preVal !== u){
          if(!preVal){ hint.textContent = ''; hint.className = 'field-hint'; }
          return;
        }
        try{
          const avail = await checkUsernameAvailable(u);
          // 3. Stale-response guard: confirm request ID and current DOM value strictly match queried username
          if(currentReqId !== usernameRequestId) return;
          const postVal = input && typeof input.value === 'string' ? input.value.trim().toLowerCase() : '';
          if(!postVal || postVal !== u){
            if(!postVal){ hint.textContent = ''; hint.className = 'field-hint'; }
            return;
          }
          if(avail === null){
            hint.textContent = '';
            hint.className = 'field-hint';
            return;
          }
          hint.textContent = avail ? '\u2713 Available' : '\u2717 Already taken';
          hint.className = 'field-hint ' + (avail ? 'good' : 'bad');
        }catch(e){
          if(currentReqId === usernameRequestId){
            hint.textContent = '';
            hint.className = 'field-hint';
          }
        }
      }, 350);
    }
    /* Login helper: "username" ya "email" dono chalein. Username diya ho to
       user_profiles se uska email nikaal kar Supabase login karo. */
    async function resolveLoginEmail(identifier,msgEl){const id=(identifier||'').trim();if(!id)return '';if(id.indexOf('@')!==-1)return id.toLowerCase();if(!supabaseClient)return id;try{const{data}=await supabaseClient.from('user_profiles').select('email,username').eq('username',id.toLowerCase()).maybeSingle();if(data&&data.email)return data.email;if(msgEl)msgEl.textContent='No account found with that username. Try your email, or use Continue with Google.';return ''}catch(e){return id}}
    /* Google select hone ke baad pending signup complete karo:
       displayName = username, chosen password Firebase par (server-side),
       username/email/name Supabase user_profiles me. */
    async function applyPendingSignup(user){const p=pendingSignup;pendingSignup=null;try{sessionStorage.removeItem('bca-pending-signup')}catch(e){}if(!p||!user)return;try{if(p.password&&supabaseClient){await supabaseClient.auth.updateUser({password:p.password})}if(p.username&&supabaseClient){await supabaseClient.auth.updateUser({data:{full_name:p.username}});await supabaseClient.from('user_profiles').upsert({uid:user.uid,email:user.email||'',name:p.username,username:p.username.toLowerCase(),college:isValidCollegeName(state.college)?state.college:null,updated_at:new Date().toISOString()},{onConflict:'uid'})}}catch(e){}try{const token=await user.getIdToken();const url=getAuthApiUrl('googleWelcome');if(token&&url){const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token,email:user.email,name:p.username,username:p.username,password:p.password})});const data=await res.json().catch(()=>({}));if(data&&(data.ok||data.alreadySent)){try{localStorage.setItem('bca-welcome-sent-'+user.uid,'1')}catch(e){}}}}catch(e){try{console.warn('[BCAPrime] signup finalize failed:',e)}catch(e2){}}try{if(p.username)localStorage.setItem('bca-username',p.username)}catch(e){}}
    async function startPasswordSignup({name,email,password,messageId}){
      try{sessionStorage.setItem('bca-is-new-signup','true')}catch(e){}
      try{localStorage.removeItem('bca-onboarded')}catch(e){}
      try{localStorage.removeItem('bca-college')}catch(e){}
      try{localStorage.removeItem('bca-sem')}catch(e){}
      state.college='all';
      state.profileSemester='';
      state.finderSemester='';
      state.onboardingCollege='';
      state.onboardingSem='';
      state.onboardingDone=false;
      pendingOtpApproval=true;stopVerifyPolling();let res;try{res=await supabaseClient.auth.signUp({email,password,options:{data:name?{full_name:name}:{}}})}catch(error){pendingOtpApproval=false;if(messageId)$(messageId).textContent=(error&&error.message)||'Could not sign up.';return}if(res&&res.error){pendingOtpApproval=false;if(messageId)$(messageId).textContent=res.error.message;return}const sess=res&&res.data&&res.data.session;if(sess){accountSession=normalizeSupabaseUser(sess.user)}await sendOtpAndOpen((accountSession&&accountSession.email)||email,messageId)}
    async function sendOtpAndOpen(email,messageId){const fallback=(reason)=>{pendingOtpApproval=false;try{console.error('[BCAPrime] send-otp failed:',reason)}catch(e){}try{if(supabaseClient&&email)supabaseClient.auth.resend({type:'email',email})}catch(e){}showVerifyEmail(email,'OTP service unavailable ('+(reason&&reason.message?reason.message:reason||'unknown')+'). We sent a verification link instead.')};try{await requestOtp(email);openOtpModal(email);startOtpCountdown(12*60)}catch(error){fallback(error)}}
    function setOtpStatus(text,cls){const s=$('otpStatus');if(s){s.textContent=text||'';s.className='otp-status'+(cls?' '+cls:'')}}
    function openOtpModal(email){stopVerifyPolling();const addr=$('otpEmailAddr');if(addr)addr.textContent=email||'your inbox';setOtpStatus('','');clearOtpBoxes();try{closeModals()}catch(e){}const modal=$('otpModal');if(modal){if(modal.parentNode!==document.body)document.body.appendChild(modal);else document.body.appendChild(modal);modal.style.zIndex='9999';modal.classList.add('open');focusOtp(0)}}
    function closeOtpModal(){pendingOtpApproval=false;stopOtpCountdown();const m=$('otpModal');if(m)m.classList.remove('open');showVerifyEmail(accountSession&&accountSession.email?accountSession.email:'')}
    function switchToOtpView(){const email=((accountSession&&accountSession.email)||($('verifyEmailAddr')&&$('verifyEmailAddr').textContent)||'');stopVerifyPolling();closeVerifyEmail();sendOtpAndOpen(email)}
    function switchToLinkView(){closeOtpModal()}
    function currentOtpCode(){let code='';document.querySelectorAll('.otp-digit').forEach(i=>{code+=i.value||''});return code}
    function clearOtpBoxes(){document.querySelectorAll('.otp-digit').forEach(i=>{i.value='';i.classList.remove('has-value')})}
    function focusOtp(index){const boxes=document.querySelectorAll('.otp-digit');const el=boxes[index];if(el)el.focus()}
    function stopOtpCountdown(){if(otpResendTimer){clearInterval(otpResendTimer);otpResendTimer=null}const c=$('otpCountdown');if(c)c.textContent='';const b=$('otpResendBtn');if(b)b.hidden=true}
    function startOtpCountdown(totalSeconds){stopOtpCountdown();otpCountdownEnd=Date.now()+totalSeconds*1000;const tick=()=>{const remain=Math.max(0,Math.round((otpCountdownEnd-Date.now())/1000));const c=$('otpCountdown');const b=$('otpResendBtn');if(remain<=0){if(c)c.textContent='';if(b){b.textContent='\u21ba Resend code';b.hidden=false}if(otpResendTimer){clearInterval(otpResendTimer);otpResendTimer=null}}else{if(c){const m=Math.floor(remain/60),s=remain%60;c.textContent='Resend code in '+m+':'+String(s).padStart(2,'0')}if(b)b.hidden=true}};tick();otpResendTimer=setInterval(tick,1000)}
    async function resendOtp(){const email=(accountSession&&accountSession.email?accountSession.email:'');const url=getAuthApiUrl('sendOtp');const btn=$('otpResendBtn');if(btn)btn.hidden=true;setOtpStatus('Sending a new code…','');try{const token=await supabaseAccessToken();if(!url||!token)throw new Error('Unavailable');const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token,email})});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||'Could not resend code.');clearOtpBoxes();setOtpStatus('A new code was sent.','is-ok');startOtpCountdown(12*60);focusOtp(0)}catch(error){setOtpStatus(error.message||'Could not resend code.','is-error');if(btn)btn.hidden=false}}
    async function submitOtp(){if(otpSubmitting)return;const code=currentOtpCode();const wrap=$('otpBoxes');if(wrap)wrap.classList.remove('is-error');if(code.length!==6){setOtpStatus('Please enter all 6 digits.','is-error');if(wrap)wrap.classList.add('is-error');document.querySelectorAll('.otp-digit').forEach(b=>{if(!b.value)b.classList.add('has-value')});return}const email=(accountSession&&accountSession.email?accountSession.email:'');const url=getAuthApiUrl('verifyOtp');if(!url){setOtpStatus('Verification is unavailable right now.','is-error');return}otpSubmitting=true;const btn=$('otpVerifyBtn');if(btn){btn.disabled=true;btn.textContent='Verifying…'}try{const token=await supabaseAccessToken();const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token,email,code})});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||'That code did not match.');completeEmailVerification()}catch(error){otpSubmitting=false;if(btn){btn.disabled=false;btn.textContent='Verify & continue'}setOtpStatus(error.message||'That code did not match.','is-error');if(wrap){wrap.classList.add('is-error');setTimeout(()=>wrap.classList.remove('is-error'),600)}}}
    function completeEmailVerification(){stopOtpCountdown();pendingOtpApproval=false;otpSubmitting=false;(async()=>{try{await refreshVerificationFlag(accountSession)}catch(e){}saveVerificationStatus(true);stopVerifyPolling();const vm=$('verifyEmailModal');if(vm)vm.classList.remove('open');const om=$('otpModal');if(om)om.classList.remove('open');sessionStorage.removeItem('bca-guest-mode');showAuthenticatedApp();resumeRestrictedAction();if(accountSession)sendWelcomeEmail(accountSession);if($('profileModal')&&$('profileModal').classList.contains('open'))renderAccount();toast('Email verified ✓')})()}
    function bindOtpInputs(){const boxes=[...document.querySelectorAll('.otp-digit')];boxes.forEach((box,i)=>{box.addEventListener('input',()=>{const val=box.value.replace(/\D/g,'');box.value=val.slice(0,1);box.classList.toggle('has-value',box.value.length>0);if(box.value.length===1&&i<boxes.length-1)boxes[i+1].focus();if(currentOtpCode().length===6&&!otpSubmitting)submitOtp()});box.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!box.value&&i>0){boxes[i-1].value='';boxes[i-1].classList.remove('has-value');boxes[i-1].focus()}else if(e.key==='ArrowLeft'&&i>0)boxes[i-1].focus();else if(e.key==='ArrowRight'&&i<boxes.length-1)boxes[i+1].focus()});box.addEventListener('paste',e=>{e.preventDefault();const text=(e.clipboardData&&e.clipboardData.getData('text')||'').replace(/\D/g,'').slice(0,6);boxes.forEach((b,j)=>{b.value=text[j]||'';b.classList.toggle('has-value',!!text[j])});if(text.length>=6)submitOtp();else boxes[Math.min(text.length,boxes.length-1)].focus()})})}
    function sendWelcomeEmail(user){if(!user||!user.uid)return;try{if(localStorage.getItem('bca-welcome-sent-'+user.uid)==='1')return}catch(e){}const url=getAuthApiUrl('googleWelcome');if(!url)return;(async()=>{try{const token=await user.getIdToken();if(!token)return;const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token,email:user.email,name:user.displayName})});const data=await res.json().catch(()=>({}));if(data&&(data.ok||data.alreadySent)){try{localStorage.setItem('bca-welcome-sent-'+user.uid,'1')}catch(e){}}}catch(e){console.warn('[BCAPrime] welcome email not sent.',e)}})()}
    function sendGoogleWelcome(user){return sendWelcomeEmail(user)}
    function getUserName(user){user=user||accountSession;if(user&&user.displayName&&user.displayName.trim())return user.displayName.trim();if(user&&user.email){const local=user.email.split('@')[0]||'';const parts=local.split(/[._+\-]+/).filter(Boolean).map(p=>p.charAt(0).toUpperCase()+p.slice(1));if(parts.length)return parts.join(' ')}return 'there'}
    function getTimeBasedGreeting(name='there'){const hour=new Date().getHours();let prefix;if(hour>=4&&hour<12)prefix='Good Morning';else if(hour>=12&&hour<17)prefix='Good Afternoon';else if(hour>=17&&hour<21)prefix='Good Evening';else prefix='Good Night';return `${prefix}, ${name}!`}let greetingTimerId=null;function scheduleGreetingUpdate(){if(greetingTimerId)return;const now=new Date();const next=new Date(now);next.setHours(next.getHours()+1,0,0,0);const delay=Math.max(0,next-now);greetingTimerId=setTimeout(()=>{greetingTimerId=null;renderGreeting()},delay)}function renderGreeting(){const greeting=$('heroGreeting');const title=$('heroDefaultTitle');if(!greeting||!title)return;const isAuthed=accountSession||sessionStorage.getItem('bca-guest-mode')==='true';greeting.hidden=!isAuthed;title.hidden=!!isAuthed;$('heroGreetName').textContent=getTimeBasedGreeting(getUserName(accountSession)||'there');if(isAuthed)scheduleGreetingUpdate()}
    function setAccountMode(mode){accountMode=mode;if(usernameCheckTimer){clearTimeout(usernameCheckTimer);usernameCheckTimer=null;}usernameRequestId++;const auHint=$('accountUsernameHint');if(auHint){auHint.textContent='';auHint.className='field-hint';}if(!$('accountTitle'))return;$('accountTitle').textContent=mode==='signup'?'Create your account':'Welcome back';$('accountDescription').textContent=mode==='signup'?'Sign in to keep your study activity connected across devices.':'Login to keep your study activity connected across devices.';$('accountSubmit').textContent=mode==='signup'?'Sign up':'Login';$('accountSwitch').textContent=mode==='signup'?'Already have an account? Login':'Need an account? Sign up';$('accountMessage').textContent='';$('accountNameLabel').hidden=mode!=='signup';$('accountConfirmLabel').hidden=mode!=='signup';$('accountEmailLabel').hidden=mode==='signup';if(mode==='signup'){$('accountName').setAttribute('required','');$('accountConfirm').setAttribute('required','');$('accountEmail').removeAttribute('required')}else{$('accountName').removeAttribute('required');$('accountConfirm').removeAttribute('required');$('accountEmail').setAttribute('required','')}}
    function renderAccount(){renderAvatar();const acctAuth=$('accountAuth');if(!acctAuth)return;const form=$('accountForm');if(accountSession){const name=escHtml(getUserName(accountSession));const identity=escHtml(accountSession.email||'Account connected');acctAuth.innerHTML=`<h3>Hi ${name}!</h3><p>Signed in as ${identity}</p><div class="account-user"><span>${identity}</span><button class="danger-logout account-logout-btn" type="button" onclick="signOutAccount()">Log out</button></div>`;return}if(!form)return;setAccountMode(accountMode)}
    let oauthRedirectTimer = null;
    function setGateSubmitLoading(loading){
      const btn = $('gateAccountSubmit');
      if(!btn) return;
      if(loading){
        btn.disabled = true;
        btn.classList.add('is-submitting');
      }else{
        btn.disabled = false;
        btn.classList.remove('is-submitting');
      }
    }
    window.setGateSubmitLoading = setGateSubmitLoading;

    function togglePasswordVisibility(inputId, btn){
      const input = document.getElementById(inputId);
      if(!input) return;
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      const icon = btn ? btn.querySelector('i') : null;
      if(icon){
        icon.className = isPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
      }
      if(btn){
        btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
      }
      if(window.BCA_UI && window.BCA_UI.triggerLightHaptic){
        window.BCA_UI.triggerLightHaptic(10);
      }
    }
    window.togglePasswordVisibility = togglePasswordVisibility;

    function resetOAuthButtons(){
      if(oauthRedirectTimer){
        clearTimeout(oauthRedirectTimer);
        oauthRedirectTimer = null;
      }
      setGateSubmitLoading(false);
      document.querySelectorAll('.oauth-button').forEach(b => {
        b.classList.remove('is-loading-oauth');
        b.style.pointerEvents = '';
      });
      document.querySelectorAll('.oauth-inline-spinner-wrap').forEach(s => s.remove());
    }
    function isPasskeySupportedOnDevice(){
      if(typeof window === 'undefined') return false;
      if(!window.PublicKeyCredential) return false;
      const ua = navigator.userAgent || '';
      // Exclude desktop devices: Windows, Mac, Linux x86_64, or desktop screen widths (>= 1024px)
      const isMobileOrTabletUA = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
      const isDesktopUA = /Windows NT|Macintosh|Mac OS X|X11|Linux x86_64/i.test(ua) && !isMobileOrTabletUA;
      const isLargeScreen = (window.innerWidth || 1024) >= 1024;
      if(isDesktopUA || isLargeScreen) return false;
      return Boolean(isMobileOrTabletUA || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && !isLargeScreen));
    }
    window.isPasskeySupportedOnDevice = isPasskeySupportedOnDevice;

    function resetAuthGateState(options = {}){
      setGateSubmitLoading(false);
      resetOAuthButtons();
      const authGateEl = $('authGate');
      if(authGateEl){
        authGateEl.classList.toggle('gate-signup', gateMode === 'signup');
        authGateEl.classList.toggle('gate-login', gateMode === 'login');
      }
      const passkeyBtn = $('gatePasskeyBtn');
      if(passkeyBtn){
        passkeyBtn.classList.remove('is-loading');
        passkeyBtn.disabled = false;
        const spinner = $('gatePasskeySpinner');
        if(spinner) spinner.style.display = 'none';
        const txt = passkeyBtn.querySelector('.passkey-gate-text');
        if(txt) txt.textContent = 'Sign in with Passkey';
        const canUsePasskey = isPasskeySupportedOnDevice();
        if(gateMode !== 'login' || !canUsePasskey){
          passkeyBtn.hidden = true;
          passkeyBtn.classList.add('is-hidden');
          passkeyBtn.style.setProperty('display', 'none', 'important');
        } else {
          passkeyBtn.hidden = false;
          passkeyBtn.classList.remove('is-hidden');
          passkeyBtn.style.removeProperty('display');
        }
      }
      const gateMsg = $('gateAccountMessage');
      if(gateMsg) gateMsg.textContent = '';
      const acctMsg = $('accountMessage');
      if(acctMsg) acctMsg.textContent = '';
      const accessMsg = $('accessAuthMessage');
      if(accessMsg) accessMsg.textContent = '';
      if(usernameCheckTimer){
        clearTimeout(usernameCheckTimer);
        usernameCheckTimer = null;
      }
      usernameRequestId++;
      const uHint = $('gateUsernameHint');
      if(uHint){ uHint.textContent = ''; uHint.className = 'field-hint'; }
      const auHint = $('accountUsernameHint');
      if(auHint){ auHint.textContent = ''; auHint.className = 'field-hint'; }

      if(options && options.clearInputs){
        const fieldIds = [
          'gateAccountName', 'gateAccountEmail', 'gateAccountPassword', 'gateAccountConfirm',
          'accountName', 'accountEmail', 'accountPassword', 'accountConfirm'
        ];
        fieldIds.forEach(id => {
          const el = $(id);
          if(el) el.value = '';
        });
        document.querySelectorAll('.auth-eye-btn i').forEach(icon => {
          icon.className = 'fa-regular fa-eye';
        });
        const p1 = $('gateAccountPassword'); if(p1) p1.type = 'password';
        const p2 = $('gateAccountConfirm'); if(p2) p2.type = 'password';
      }
    }
    window.resetAuthGateState = resetAuthGateState;
    window.addEventListener('pageshow', () => { resetAuthGateState({ clearInputs: false }); });
    document.addEventListener('visibilitychange', () => {
      if(document.visibilityState === 'visible') resetAuthGateState({ clearInputs: false });
    });
    window.addEventListener('focus', () => { resetAuthGateState({ clearInputs: false }); });

    function triggerAuthHaptic(ms = 12){
      try{
        if(typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'){
          navigator.vibrate(ms);
        }
      }catch(_){}
    }
    window.triggerAuthHaptic = triggerAuthHaptic;

    function initAuthTactileInteractions(){
      const selectors = [
        '#gateTabSignup',
        '#gateTabLogin',
        '#gateAccountSubmit',
        '#gateGoogleBtn',
        '#gateLinkedinBtn',
        '.auth-guest-pill'
      ];
      selectors.forEach(sel => {
        document.querySelectorAll(sel).forEach(btn => {
          if(btn && !btn._authTactileBound){
            btn._authTactileBound = true;
            btn.addEventListener('pointerdown', (e) => {
              if(e.pointerType === 'mouse' && e.button !== 0) return;
              triggerAuthHaptic(12);
            }, { passive: true });
          }
        });
      });
    }
    if(document.readyState === 'loading'){
      document.addEventListener('DOMContentLoaded', initAuthTactileInteractions);
    } else {
      initAuthTactileInteractions();
    }

    async function signInWithProvider(provider,messageId='accountMessage',triggerBtn=null){
      triggerAuthHaptic(12);
      resetOAuthButtons();
      if(!triggerBtn && messageId==='gateAccountMessage'){
        triggerBtn = (provider==='google' ? $('gateGoogleBtn') : $('gateLinkedinBtn'));
      }
      const actionsWrap = triggerBtn ? (triggerBtn.closest('.oauth-actions') || triggerBtn.parentElement) : null;
      if(actionsWrap){
        actionsWrap.querySelectorAll('.oauth-button').forEach(b => {
          b.classList.add('is-loading-oauth');
          b.style.pointerEvents = 'none';
        });
      }
      if(triggerBtn && !triggerBtn.querySelector('.oauth-inline-spinner-wrap')){
        const spin = document.createElement('span');
        spin.className = 'oauth-inline-spinner-wrap';
        spin.innerHTML = '<svg class="oauth-inline-spinner" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" fill="none" stroke-dasharray="32" stroke-dashoffset="12"></circle></svg>';
        triggerBtn.appendChild(spin);
      }
      oauthRedirectTimer = setTimeout(resetOAuthButtons, 8000);
      const msgEl = messageId ? $(messageId) : null;
      if(msgEl) msgEl.textContent = '';
      if(!supabaseClient){
        if(msgEl) msgEl.textContent = 'Sign-in is not available right now.';
        resetOAuthButtons();
        return;
      }
      try{
        if(pendingSignup || gateMode === 'signup' || (typeof accountMode !== 'undefined' && accountMode === 'signup')){
          try{sessionStorage.setItem('bca-is-new-signup','true')}catch(e){}
          try{localStorage.removeItem('bca-onboarded')}catch(e){}
          try{localStorage.removeItem('bca-college')}catch(e){}
          try{localStorage.removeItem('bca-sem')}catch(e){}
          state.college='all';
          state.profileSemester='';
          state.finderSemester='';
          state.onboardingCollege='';
          state.onboardingSem='';
          state.onboardingDone=false;
        }
        if(pendingSignup){
          try{sessionStorage.setItem('bca-pending-signup',JSON.stringify(pendingSignup))}catch(e){}
          pendingSignup=null;
        }
        if(restrictedAction){
          try{sessionStorage.setItem('bca-pending-action',JSON.stringify(restrictedAction))}catch(e){}
        }
        /* Supabase OAuth = full-page redirect; pending state sessionStorage me save hai — wapas aane par onAuthStateChange consume karega. */
        const{error}=await supabaseClient.auth.signInWithOAuth({provider,options:{redirectTo:location.origin+(location.pathname||'/')}});
        if(error)throw error;
      }catch(error){
        if(pendingSignup)pendingSignup=null;
        resetOAuthButtons();
        const providerLabel = provider==='linkedin_oidc' ? 'LinkedIn' : (provider.charAt(0).toUpperCase()+provider.slice(1));
        if(msgEl) msgEl.textContent=(error&&error.message)||('Could not start '+providerLabel+' sign-in.');
      }
    }
    let gateMode='signup';
    function setGateMode(mode){
      gateMode=mode;
      triggerAuthHaptic(12);
      resetAuthGateState({ clearInputs: false });
      const submitText=document.querySelector('#gateAccountSubmit .auth-submit-text') || $('gateAccountSubmit');
      if(submitText)submitText.textContent=mode==='signup'?'Sign up':'Log in';
      const segTabs = $('gateSegmentedTabs') || document.querySelector('.auth-segmented-tabs');
      if(segTabs){
        segTabs.setAttribute('data-active', mode);
        segTabs.classList.toggle('is-signup', mode==='signup');
        segTabs.classList.toggle('is-login', mode==='login');
      }
      const tabSignup=$('gateTabSignup');
      const tabLogin=$('gateTabLogin');
      if(tabSignup && tabLogin){
        tabSignup.classList.toggle('active', mode==='signup');
        tabLogin.classList.toggle('active', mode==='login');
      }
      const switchBtn=$('gateAccountSwitch');
      if(switchBtn){
        switchBtn.innerHTML=mode==='signup'
          ?'Already have an account? <span class="account-switch-highlight">Log in</span>'
          :'Need an account? <span class="account-switch-highlight">Sign up</span>';
      }
      const msgEl=$('gateAccountMessage');
      if(msgEl)msgEl.textContent='';
      const nameLabel=$('gateNameLabel');
      if(nameLabel)nameLabel.hidden=mode!=='signup';
      const confirmLabel=$('gateConfirmLabel');
      if(confirmLabel)confirmLabel.hidden=mode!=='signup';
      const emailLabel=$('gateEmailLabel');
      if(emailLabel)emailLabel.hidden=mode==='signup';
      const heading=$('gateHeading');
      if(heading)heading.textContent=mode==='signup'?'Welcome to your study desk.':'Welcome back.';
      const subtitle=$('gateSubtitle');
      if(subtitle)subtitle.textContent=mode==='signup'
        ?'Create an account to access the BCA library, saved resources and uploads.'
        :'Log in to access the BCA library, saved resources and uploads.';
      
      const nameInput = $('gateAccountName');
      const emailInput = $('gateAccountEmail');
      const passInput = $('gateAccountPassword');
      const confirmInput = $('gateAccountConfirm');

      if(mode==='signup'){
        if(nameInput) {
          nameInput.setAttribute('required','');
          nameInput.placeholder = 'Choose a username';
        }
        if(confirmInput) {
          confirmInput.setAttribute('required','');
          confirmInput.placeholder = 'Re-enter password';
          confirmInput.type = 'password';
        }
        if(passInput) {
          passInput.placeholder = 'At least 8 characters';
          passInput.type = 'password';
        }
        if(emailInput) emailInput.removeAttribute('required');
        setAuthMode('form');
      }else{
        if(nameInput) {
          nameInput.removeAttribute('required');
          nameInput.placeholder = 'Enter username / email';
        }
        if(confirmInput) confirmInput.removeAttribute('required');
        if(emailInput) {
          emailInput.setAttribute('required','');
          emailInput.placeholder = 'Enter username / email';
        }
        if(passInput) {
          passInput.placeholder = 'Enter your password';
          passInput.type = 'password';
        }
      }
      document.querySelectorAll('.auth-eye-btn i').forEach(icon => {
        icon.className = 'fa-regular fa-eye';
      });

      const qrTrig = $('desktopQrTrigger');
      if(qrTrig){
        qrTrig.hidden = (mode !== 'login');
      }

      const authGateEl = $('authGate');
      if(authGateEl){
        authGateEl.classList.toggle('gate-signup', mode === 'signup');
        authGateEl.classList.toggle('gate-login', mode === 'login');
      }

      const passkeyBtn = $('gatePasskeyBtn');
      const canUsePasskey = isPasskeySupportedOnDevice();
      if(passkeyBtn){
        // STRICT: Show strictly on login screen, never on signup, and never for desktop users
        if(mode === 'login' && canUsePasskey){
          passkeyBtn.hidden = false;
          passkeyBtn.classList.remove('is-hidden');
          passkeyBtn.style.removeProperty('display');
        } else {
          passkeyBtn.hidden = true;
          passkeyBtn.classList.add('is-hidden');
          passkeyBtn.style.setProperty('display', 'none', 'important');
        }
      }
    }
    async function submitGateAccount(event){
      event.preventDefault();
      if(!supabaseClient){
        $('gateAccountMessage').textContent='Sign-in is not available right now.';
        return;
      }
      const password=$('gateAccountPassword').value;
      const msgEl=$('gateAccountMessage');
      if(gateMode==='signup'){
        const username=$('gateAccountName').value.trim().toLowerCase();
        if(!isValidUsername(username)){
          msgEl.textContent='Username must be 3\u201320 letters, numbers or _ (no spaces).';
          setGateSubmitLoading(false);
          return;
        }
        if(!checkPasswordMatch(password,$('gateAccountConfirm'),msgEl)){
          setGateSubmitLoading(false);
          return;
        }
        setGateSubmitLoading(true);
        let gateUsernameAvail = true;
        try {
          gateUsernameAvail = await checkUsernameAvailable(username);
        } catch(e) {
          gateUsernameAvail = true;
        }
        if(gateUsernameAvail===false){
          msgEl.textContent='That username is already taken. Please choose another one.';
          setGateSubmitLoading(false);
          return;
        }
        pendingSignup={username,password};
        try{sessionStorage.setItem('bca-is-new-signup','true')}catch(e){}
        try{localStorage.removeItem('bca-onboarded')}catch(e){}
        try{localStorage.removeItem('bca-college')}catch(e){}
        try{localStorage.removeItem('bca-sem')}catch(e){}
        state.college='all';
        state.profileSemester='';
        state.finderSemester='';
        state.onboardingCollege='';
        state.onboardingSem='';
        state.onboardingDone=false;
        if(msgEl)msgEl.textContent='';
        try {
          await signInWithProvider('google','gateAccountMessage',$('gateGoogleBtn'));
        } catch(e) {
          setGateSubmitLoading(false);
        } finally {
          setGateSubmitLoading(false);
        }
        return;
      }
      setGateSubmitLoading(true);
      const loginEmail=await resolveLoginEmail($('gateAccountEmail').value,msgEl);
      if(!loginEmail){
        setGateSubmitLoading(false);
        return;
      }
      msgEl.textContent='Working...';
      try{
        const {data,error}=await supabaseClient.auth.signInWithPassword({email:loginEmail,password});
        if(error)throw error;
        accountSession=normalizeSupabaseUser(data.session.user);
        await refreshVerificationFlag(accountSession);
        if(await ensureVerified(accountSession)){
          sessionStorage.removeItem('bca-guest-mode');
          showAuthenticatedApp();
          resetAuthGateState({ clearInputs: true });
        }
      }catch(error){
        setGateSubmitLoading(false);
        $('gateAccountMessage').textContent=(error&&error.message)||'Could not log in.';
        return;
      }finally{
        setGateSubmitLoading(false);
      }
    }
    /* =============== QR Button Visibility Management =============== */
    function updateQrButtonVisibility(){
      const isGuest=isGuestMode();
      const topbarQrBtn=$('topbarQrBtn');
      if(topbarQrBtn)topbarQrBtn.style.display=isGuest?'none':'inline-flex';
      const popScanBtn=$('popScanBtn');
      if(popScanBtn)popScanBtn.hidden=isGuest;
      updateNotificationVisibility();
    }
    function updateNotificationVisibility(){
      try{if(typeof window.bcaSyncNotificationState==='function')window.bcaSyncNotificationState()}catch(e){}
    }
    async function showAuthenticatedApp(){
      resetAuthGateState({ clearInputs: true });
      try{localStorage.setItem('bca-auth-known','1')}catch(e){}
      try{
        if(typeof syncAuthState==='function')syncAuthState('signed_in');
        if(typeof trackEvent==='function'){
          const uid=accountSession&&accountSession.uid;
          trackEvent('user_signin','success',{uid:uid||'',email:(accountSession&&accountSession.email)||''});
        }
      }catch(_e){}
      try{
        document.documentElement.classList.remove('auth-gate-open');
        document.documentElement.classList.add('auth-known');
      }catch(e){}
      const gate=$('authGate');
      if(gate){
        gate.hidden=true;
        gate.style.removeProperty('display');
      }
      renderGreeting();
      cacheProfile();
      renderAvatar();
      updateQrButtonVisibility();
      await routeAuthUser();
    }

    function showDashboardApp(){
      const shell=$('appShell');
      if(shell){
        shell.hidden=false;
        shell.style.removeProperty('display');
      }
      const tabs=$('appTabs');
      if(tabs){
        tabs.hidden=false;
        tabs.style.removeProperty('display');
      }
      renderGreeting();
      cacheProfile();
      renderAvatar();
      updateQrButtonVisibility();
      syncNotifyToggleState();
      setTimeout(initRecentPeers, 500);
      setTimeout(function(){if(window.checkWhatsNew)window.checkWhatsNew()},900);
      setTimeout(function(){if(typeof checkLostFoundPendingClaims==='function')checkLostFoundPendingClaims()},1400);
      try{
        window.dispatchEvent(new CustomEvent('bca:auth-state-changed',{detail:{state:'authenticated'}}));
        if(localStorage.getItem('bca-tour-seen')==='true'||!$('tour')||$('tour').hidden){
          window.PrimeBuddy?.onDashboardEntered?.();
        }
      }catch(e){}
    }

    function hideDashboardApp(){
      const shell=$('appShell');
      if(shell){
        shell.hidden=true;
        shell.style.setProperty('display','none','important');
      }
      const tabs=$('appTabs');
      if(tabs){
        tabs.hidden=true;
        tabs.style.setProperty('display','none','important');
      }
    }

    async function routeAuthUser(){
      const uid = accountUid();
      const isNewSignup = sessionStorage.getItem('bca-is-new-signup') === 'true';

      // 1. Explicit brand new signup -> carry over valid Guest Mode college & semester if present!
      if (isNewSignup) {
        const guestCol = state.college || localStorage.getItem('bca-college') || '';
        const guestSem = state.profileSemester || state.finderSemester || localStorage.getItem('bca-sem') || localStorage.getItem('bca-profile-sem') || '';
        const hasValidGuestCol = isValidCollegeName(guestCol);
        const hasValidGuestSem = isValidSemesterValue(guestSem);

        if (hasValidGuestCol && hasValidGuestSem) {
          state.college = guestCol;
          state.onboardingCollege = guestCol;
          saveProfileSemester(String(guestSem), { skipCloud: true });
          if (uid) {
            try {
              localStorage.setItem('bca-college-' + uid, guestCol);
              localStorage.setItem('bca-sem-' + uid, String(guestSem));
              localStorage.setItem('bca-onboarded-' + uid, 'true');
              localStorage.setItem('bca-onboarded', 'true');
            } catch(e) {}
            try { await saveProfileToAccount(); } catch(e) {}
          }
          try { await afterAccountAuth(); } catch(e) {}
          showDashboardApp();
          return;
        }

        hideDashboardApp();
        localStorage.removeItem('bca-onboarded');
        if (uid) localStorage.removeItem('bca-onboarded-' + uid);
        if (!hasValidGuestCol) {
          state.college = '';
          state.onboardingCollege = '';
        } else {
          state.college = guestCol;
          state.onboardingCollege = guestCol;
        }
        if (!hasValidGuestSem) {
          state.profileSemester = '';
          state.finderSemester = '';
        }
        const targetStep = hasValidGuestCol ? 'step2' : (hasValidGuestSem ? 'step1' : 'welcome');
        openOnboardingFlow(true, targetStep);
        return;
      }

      // 2. Explicit Guest mode check (never treat unhydrated auth-known session as guest!)
      if (sessionStorage.getItem('bca-guest-mode') === 'true') {
        const guestOnboarded = localStorage.getItem('bca-guest-onboarded') === 'true' || localStorage.getItem('bca-onboarded') === 'true';
        const col = [state.college, localStorage.getItem('bca-college')].find(isValidCollegeName) || '';
        const sem = [state.profileSemester, state.finderSemester, localStorage.getItem('bca-sem'), localStorage.getItem('bca-profile-sem')].find(isValidSemesterValue) || '';
        if (guestOnboarded && col && sem) {
          state.college = col;
          saveProfileSemester(String(sem), { skipCloud: true });
          showDashboardApp();
        } else {
          localStorage.removeItem('bca-guest-onboarded');
          localStorage.removeItem('bca-onboarded');
          hideDashboardApp();
          openOnboardingFlow(true, 'welcome');
        }
        return;
      }

      // If auth-known is set but Supabase session is still hydrating, wait for auth callback
      if (!uid) {
        if (localStorage.getItem('bca-auth-known') === '1') {
          return;
        }
        hideDashboardApp();
        return;
      }

      // 3. Authenticated user: check whether college & semester are saved
      if (uid) {
        let hasSavedCollegeAndSem = false;
        try {
          if (supabaseClient) {
            await ensureDefaultProfile();
            const res = await supabaseClient.from('user_profiles').select('college,semester,avatar_url').eq('uid', uid).maybeSingle();
            const prof = res && res.data;
            if (prof && isValidCollegeName(prof.college) && isValidSemesterValue(prof.semester)) {
              state.college = prof.college;
              state.onboardingCollege = prof.college;
              saveProfileSemester(String(prof.semester), { skipCloud: true });
              try {
                localStorage.setItem('bca-college', prof.college);
                localStorage.setItem('bca-college-' + uid, prof.college);
                localStorage.setItem('bca-sem-' + uid, String(prof.semester));
                localStorage.setItem('bca-onboarded-' + uid, 'true');
                localStorage.setItem('bca-onboarded', 'true');
              } catch(e) {}
              hasSavedCollegeAndSem = true;
            }
          }
        } catch(e) {}

        // Fallback: check local user-scoped storage
        if (!hasSavedCollegeAndSem) {
          const userOnboarded = localStorage.getItem('bca-onboarded-' + uid) === 'true';
          const localCol = localStorage.getItem('bca-college-' + uid) || localStorage.getItem('bca-college');
          const localSem = localStorage.getItem('bca-sem-' + uid) || localStorage.getItem('bca-sem') || state.profileSemester;
          if (userOnboarded && isValidCollegeName(localCol) && isValidSemesterValue(localSem)) {
            state.college = localCol;
            hasSavedCollegeAndSem = true;
          }
        }

        if (hasSavedCollegeAndSem) {
          try { await afterAccountAuth(); } catch(e) {}
          showDashboardApp();
        } else {
          // User has missing or invalid college/semester -> jump straight to the missing onboarding step
          hideDashboardApp();
          localStorage.removeItem('bca-onboarded');
          localStorage.removeItem('bca-onboarded-' + uid);
          const curCol = state.college || localStorage.getItem('bca-college-' + uid) || localStorage.getItem('bca-college') || '';
          const curSem = state.profileSemester || localStorage.getItem('bca-sem-' + uid) || localStorage.getItem('bca-sem') || '';
          const hasCol = isValidCollegeName(curCol);
          const hasSem = isValidSemesterValue(curSem);
          if (!hasCol) {
            state.college = '';
            state.onboardingCollege = '';
          } else {
            state.college = curCol;
            state.onboardingCollege = curCol;
          }
          if (!hasSem) {
            state.profileSemester = '';
            state.finderSemester = '';
          }
          const targetStep = hasCol && !hasSem ? 'step2' : (!hasCol && hasSem ? 'step1' : 'welcome');
          openOnboardingFlow(true, targetStep);
        }
        return;
      }

      hideDashboardApp();
      openOnboardingFlow(true, 'welcome');
    }
    function continueAsGuest(){
      triggerAuthHaptic(12);
      sessionStorage.setItem('bca-guest-mode','true');
      if (typeof resetContinueReadingState === 'function') resetContinueReadingState();
      currentReadingUserId = '';
      resetAuthGateState({ clearInputs: true });
      showAuthenticatedApp();
      fetchRecentReadingProgress();
      setTimeout(showGuestWelcome,250);
    }
    function hideAuthenticatedApp(){
      if (typeof resetContinueReadingState === 'function') resetContinueReadingState();
      currentReadingUserId = '';
      resetAuthGateState({ clearInputs: true });
      try{localStorage.removeItem('bca-auth-known')}catch(e){}
      try{sessionStorage.removeItem('bca-guest-mode')}catch(e){}
      try{
        document.documentElement.classList.remove('auth-known');
        document.documentElement.classList.add('auth-gate-open');
      }catch(e){}
      const gate=$('authGate');
      if(gate){
        gate.hidden=false;
        gate.style.setProperty('display','flex','important');
      }
      const shell=$('appShell');
      if(shell){
        shell.hidden=true;
        shell.style.setProperty('display','none','important');
      }
      const tabs=$('appTabs');
      if(tabs){
        tabs.hidden=true;
        tabs.style.setProperty('display','none','important');
      }
      renderGreeting();
      updateQrButtonVisibility();
      try{document.body.classList.remove('bca-onboarding-open')}catch(e){}
      try{
        window.dispatchEvent(new CustomEvent('bca:auth-state-changed',{detail:{state:'unauthenticated'}}));
        window.PrimeBuddy?.onDashboardExited?.();
      }catch(e){}
    }
    /* ================== Account-bound college & semester ==================
       Ab account (Supabase uid) ki ek server-side profile hoti hai (college +
       semester). Login par is profile se sync hota hai, taaki SAME account har
       device par SAME college + semester rakhe — 'DU laptop / Glocal phone'
       wala data-conflict ab possible nahi hai. Server = source of truth. */
    function accountUid(){return(accountSession&&accountSession.uid)?accountSession.uid:''}
    window.__bcaSessionUid=accountUid;
    window.__bcaIsAuthenticated=function(){return !!(accountSession&&accountSession.uid)};
    window.__bcaIsGuest=isGuestMode;
    async function syncProfileToAccount(){
      if(!supabaseClient||!accountUid())return;
      try{
        const {data}=await supabaseClient.from('user_profiles').select('college,semester,avatar_url').eq('uid',accountUid()).maybeSingle();
        if(data){
          if(data.avatar_url){
            setCachedAvatar(data.avatar_url);
            if(accountSession)accountSession.photoURL=data.avatar_url;
            renderAvatar();
          }else if(accountSession&&accountSession.photoURL){
            setCachedAvatar(accountSession.photoURL);
          }
          let changed=false;
          if(data.college&&data.college!=='all'){state.college=data.college;try{localStorage.setItem('bca-college',data.college)}catch(e){}changed=true}
          if(data.semester!=null){
            saveProfileSemester(String(data.semester),{skipCloud:true});
            changed=true;
          }
          if(changed){
            const lbl=$('collegeLabel');if(lbl)lbl.textContent=(colleges.find(c=>c[0]===state.college)||colleges[0])[1];
            try{updateSemesterOptions();const ss=$('semesterFilter');if(ss&&state.finderSemester)ss.value=state.finderSemester;}catch(e){}
            const ds=$('deskSemester');if(ds)ds.textContent=state.finderSemester?`Semester ${state.finderSemester} resources`:'All resources';
            renderSubjectFilter();render();
          }
        }
      }catch(e){}
    }
    function avatarStorageKey(){return accountUid()?'bca-avatar-'+accountUid():'bca-avatar'}
    function setCachedAvatar(url){if(!url)return;try{localStorage.setItem(avatarStorageKey(),url)}catch(e){}}
    function clearProfileRealtime(){if(!profileRealtimeChannel||!supabaseClient)return;try{supabaseClient.removeChannel(profileRealtimeChannel)}catch(e){}profileRealtimeChannel=null}
    function startProfileRealtime(){
      clearProfileRealtime();
      if(!supabaseClient||!accountUid())return;
      try{
        profileRealtimeChannel=supabaseClient.channel('profile-live-'+accountUid()).on('postgres_changes',{event:'*',schema:'public',table:'user_profiles',filter:'uid=eq.'+accountUid()},payload=>{
          const profile=payload&&payload.new;
          if(!profile||profile.uid!==accountUid())return;
          if(profile.avatar_url){if(accountSession)accountSession.photoURL=profile.avatar_url;setCachedAvatar(profile.avatar_url)}
          /* Naam ya DP badla -> mere SAARE resource cards turant update */
          applyContributorProfileLive(profile.uid,profile);
        });
        profileRealtimeChannel.subscribe();
      }catch(e){console.warn('[BCAPrime] profile realtime unavailable.',e)}
    }
    /* ===== Default profile guarantee (new-user Supabase profile sync) =====
       Har Supabase user ki Supabase me user_profiles row honi chahiye
       (uid + email + safe defaults). Asli creation google-welcome API karti
       hai, par agar wo call fail ho jaaye to naya user bina profile row ke
       reh jaata tha (verification writes bhi silently drop hoti thin).
       Ye upsert har verified login par chalti hai —
       EXISTING row ko kabhi overwrite nahi karti (pehle select guard),
       sirf missing row banati hai ya missing verification flag repair karti
       hai. RLS "Anyone can create/update user profiles" se allowed hai.
       NOTE: downloads Edge Function (service role) se authorize hote hain,
       isliye kisi extra role/permission ki zaroorat nahi — row ka hona hi
       profile sync + notification targeting ke liye kaafi hai. */
    async function ensureDefaultProfile(){
      if(!supabaseClient||!accountSession||!accountSession.uid)return false;
      const uid=accountSession.uid;
      try{
        const{data}=await supabaseClient.from('user_profiles').select('uid,college,semester,is_email_verified,name,username').eq('uid',uid).maybeSingle();
        if(data&&data.uid){
          /* Row maujood hai — sirf verification flag sync karo agar user ab verified hai. */
          if(isVerifiedUser(accountSession)&&!data.is_email_verified){
            try{await supabaseClient.from('user_profiles').update({is_email_verified:true,updated_at:new Date().toISOString()}).eq('uid',uid)}catch(e2){}
          }
          return true;
        }
      }catch(e){/* select fail — neeche upsert se aage badho */}
      const email=(accountSession.email||'').toLowerCase();
      let storedUsername='';try{storedUsername=localStorage.getItem('bca-username')||''}catch(e){}
      const safeCollege=isValidCollegeName(state.college)?state.college:null;
      const row={uid,email,name:(accountSession.displayName||storedUsername||''),...(storedUsername?{username:storedUsername.toLowerCase()}:{}),college:safeCollege,semester:null,is_email_verified:!!isVerifiedUser(accountSession),updated_at:new Date().toISOString()};
      try{
        const{error}=await supabaseClient.from('user_profiles').upsert(row,{onConflict:'uid'});
        if(error)throw error;
        return true;
      }catch(e2){console.warn('[BCAPrime] default profile sync failed:',e2&&e2.message);return false}
    }
    async function saveProfileToAccount(){
      if(!supabaseClient||!accountUid())return;
      const uid=accountUid();
      const sem=(state.profileSemester&&state.profileSemester!=='all')?Number(state.profileSemester):null;
      const email=(accountSession&&accountSession.email)?accountSession.email:'';let storedUsername='';try{storedUsername=localStorage.getItem('bca-username')||''}catch(e){}const profileName=(accountSession&&accountSession.displayName)||storedUsername;
      let avatar='';try{avatar=localStorage.getItem(avatarStorageKey())||''}catch(e){}
      if(!avatar&&accountSession&&accountSession.photoURL)avatar=accountSession.photoURL;
      /* Default profile: har naye VERIFIED user ka user_profiles row DB me hona
         chahiye (college='all', semester, is_email_verified) — is profile par
         username login, profile sync aur push targeting depend karti hai.
         Transient network/DB failure par EK baar retry (silent drop nahi). */
      const safeProfileCollege=isValidCollegeName(state.college)?state.college:null;
      const profileRow={uid,email,name:profileName,...(storedUsername?{username:storedUsername.toLowerCase()}:{}),college:safeProfileCollege,semester:sem,...(avatar?{avatar_url:avatar}:{}),is_email_verified:!!(accountSession&&isVerifiedUser(accountSession)),updated_at:new Date().toISOString()};
      try{const{error}=await supabaseClient.from('user_profiles').upsert(profileRow,{onConflict:'uid'});if(error)throw error}catch(e){try{await supabaseClient.from('user_profiles').upsert(profileRow,{onConflict:'uid'})}catch(e2){console.warn('[BCAPrime] user_profiles sync failed:',e2&&e2.message)}}
    }
    /* ================== WhatsApp-style new-device approval ==================
       Har device ka ek stable device_id (localStorage). Pehla device auto-
       approved (lockout na ho). Naye device par login -> pending -> kisi
       already-approved device par banner aata hai (Approve/Deny) -> approve
       hone par naya device unlock ho jata hai. */
    const getDeviceId=(()=>{let d='';try{d=localStorage.getItem('bca-device-id')}catch(e){}if(!d){d='dev-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);try{localStorage.setItem('bca-device-id',d)}catch(e){}}return d})();
    function getDeviceName(){const ua=navigator.userAgent;if(/iPhone|iPad|iPod/i.test(ua))return'iPhone/iPad';if(/Android/i.test(ua))return'Android phone';if(/Windows/i.test(ua))return'Windows laptop/PC';if(/Macintosh/i.test(ua))return'Mac';return'Browser device'}
    async function afterAccountAuth(){
      if(!supabaseClient||!accountUid())return;
      /* Pehle default profile row guarantee karo (naya Supabase user = row
         banegi: uid + email + safe defaults), phir server->device sync +
         device->server sync. */
      try{await ensureDefaultProfile()}catch(e){}
      try{await syncProfileToAccount()}catch(e){}
      const uid=accountUid();
      const hasOnboarded=uid?(localStorage.getItem('bca-onboarded-'+uid)==='true'):false;
      if(hasOnboarded && state.college && state.college!=='all'){
        try{await saveProfileToAccount()}catch(e){}
      }
      startProfileRealtime();
      startContributorRealtime();
      /* Mere saare resource cards par latest naam/DP turant laago */
      try{await refreshContributorSnapshot()}catch(e){}
      try{await ensureDeviceApproved()}catch(e){}
      startDeviceRequestWatch();
    }
    async function ensureDeviceApproved(){
      if(!accountUid()||!supabaseClient)return true;
      const uid=accountUid(),devId=getDeviceId();
      try{
        const r1=await supabaseClient.from('device_sessions').select('status').eq('uid',uid).eq('device_id',devId).maybeSingle();
        const mine=r1.data;
        if(mine&&mine.status==='approved')return true;
        const r2=await supabaseClient.from('device_sessions').select('id').eq('uid',uid).eq('status','approved').limit(1);
        const anyApproved=r2.data;
        if(!anyApproved||!anyApproved.length){
          await supabaseClient.from('device_sessions').upsert({uid,device_id:devId,device_name:getDeviceName(),status:'approved',approved_at:new Date().toISOString()},{onConflict:'uid,device_id'});
          return true;
        }
        showDeviceGate(uid,devId);
        return false;
      }catch(e){return true} /* fail open: user ko kabhi lock-out mat karo */
    }
    let devicePollTimer=null;
    async function showDeviceGate(uid,devId){
      const modal=$('deviceGateModal');if(!modal)return;
      const code=('000000'+Math.floor(100000+Math.random()*900000)).slice(-6);
      modal.dataset.code=code;
      try{await supabaseClient.from('device_sessions').upsert({uid,device_id:devId,device_name:getDeviceName(),link_code:code,status:'pending'},{onConflict:'uid,device_id'})}catch(e){}
      const cEl=$('deviceCode');if(cEl)cEl.textContent=code;
      modal.classList.add('open');
      stopDevicePolling();
      devicePollTimer=setInterval(async()=>{
        try{
          const {data}=await supabaseClient.from('device_sessions').select('status').eq('uid',uid).eq('device_id',devId).maybeSingle();
          if(data&&data.status==='approved'){stopDevicePolling();modal.classList.remove('open');toast('This device has been approved ✓')}
          else if(data&&data.status==='denied'){stopDevicePolling();modal.classList.remove('open');toast('Device request denied')}
        }catch(e){}
      },3000);
    }
    function stopDevicePolling(){if(devicePollTimer){clearInterval(devicePollTimer);devicePollTimer=null}}
    function leaveDeviceGate(){stopDevicePolling();if(accountSession)signOutAccount()}
    /* Existing (approved) device: pending naye-device requests check karo + banner dikhao */
    let requestWatchTimer=null,currentRequestId=null;
    function startDeviceRequestWatch(){
      stopDeviceRequestWatch();
      if(!accountUid()||!supabaseClient)return;
      requestWatchTimer=setInterval(checkDeviceRequests,5000);
      checkDeviceRequests();
    }
    function stopDeviceRequestWatch(){if(requestWatchTimer){clearInterval(requestWatchTimer);requestWatchTimer=null}hideDeviceRequestBanner()}
    async function checkDeviceRequests(){
      if(!accountUid()||!supabaseClient)return;
      const uid=accountUid(),devId=getDeviceId();
      try{
        const {data}=await supabaseClient.from('device_sessions').select('id,device_name,link_code').eq('uid',uid).eq('status','pending').neq('device_id',devId).limit(1);
        if(data&&data.length){
          const req=data[0];
          if(currentRequestId!==String(req.id)){
            currentRequestId=String(req.id);
            const nm=$('deviceReqName');if(nm)nm.textContent=req.device_name||'a new device';
            const cd=$('deviceReqCode');if(cd)cd.textContent=req.link_code||'----';
            const bd=$('deviceReqId');if(bd)bd.value=String(req.id);
            const b=$('deviceRequestBanner');if(b)b.classList.add('show');
          }
        }else{hideDeviceRequestBanner();currentRequestId=null}
      }catch(e){}
    }
    function hideDeviceRequestBanner(){const b=$('deviceRequestBanner');if(b)b.classList.remove('show')}
    async function approveDeviceReq(){
      const id=$('deviceReqId');if(!id||!id.value)return;
      try{await supabaseClient.from('device_sessions').update({status:'approved',approved_at:new Date().toISOString()}).eq('id',id.value)}catch(e){}
      hideDeviceRequestBanner();currentRequestId=null;toast('New device approved ✅');
    }
    async function denyDeviceReq(){
      const id=$('deviceReqId');if(!id||!id.value)return;
      try{await supabaseClient.from('device_sessions').update({status:'denied'}).eq('id',id.value)}catch(e){}
      hideDeviceRequestBanner();currentRequestId=null;toast('Request denied');
    }
    /* ================== WhatsApp-style QR login (desktop) ==================
       Desktop ek qr_login_sessions row banata hai (3 min expiry) aur approval
       ko Supabase Realtime broadcast + polling (fallback) dono se sunta hai.
       Logged-in phone QR ke URL (?qr=<id>) se approve karta hai — desktop
       automatic login + device approved. Single-use + expiry enforced. */
    const QR_TTL_MS=300000;
    let qrSession=null;
    function isDesktopViewport(){return window.matchMedia('(min-width:1024px)').matches}
    function newQrId(){try{if(crypto.randomUUID)return crypto.randomUUID()}catch(e){}return 'qr-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10)}
    function setAuthMode(mode){
      const main=document.querySelector('.auth-main');if(!main)return;
      main.classList.toggle('mode-qr',mode==='qr');
      main.classList.toggle('mode-form',mode==='form');
      if(mode==='qr'&&isDesktopViewport())startQrSession();else stopQrSession();
    }
    function loadQrLib(){
      if(window.QRCode)return Promise.resolve(true);
      if(loadQrLib._p)return loadQrLib._p;
      loadQrLib._p=new Promise(res=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';s.onload=()=>res(true);s.onerror=()=>{loadQrLib._p=null;res(false)};document.head.appendChild(s)});
      return loadQrLib._p;
    }
    async function startQrSession(){
      stopQrSession();
      if(!supabaseClient){const st0=$('qrStatus');if(st0)st0.textContent='Could not connect for QR login.';return}
      try{supabaseClient.from('qr_login_sessions').delete().lt('expires_at',new Date().toISOString()).then(()=>{},()=>{})}catch(e){}
      const id=newQrId();
      try{await supabaseClient.from('qr_login_sessions').insert({session_id:id,status:'pending',expires_at:new Date(Date.now()+QR_TTL_MS).toISOString()})}catch(e){}
      const exp=Math.floor((Date.now()+QR_TTL_MS)/1000);
      const payload=location.origin+location.pathname+'?qr='+encodeURIComponent(id)+'&e='+exp;
      qrSession={id,deadline:Date.now()+QR_TTL_MS};
      const box=$('qrBox');if(box)box.innerHTML='';
      const okLib=await loadQrLib();
      if(okLib&&window.QRCode&&box){try{new window.QRCode(box,{text:payload,width:160,height:160,colorDark:'#101216',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M})}catch(e){console.error('QRCode render error:',e);if(box)box.innerHTML='<small style="display:block;max-width:190px;color:#d32f2f;font-size:11px">QR code error — phone par ye link kholo: <a href="'+payload+'" target="_blank" style="color:#0070f3">Open link</a></small>'}}
      else if(box){box.innerHTML='<small style="display:block;max-width:190px;color:#d32f2f;font-size:11px">The QR library failed to load — open this link on your phone: <a href="'+payload+'" target="_blank" style="color:#0070f3">Open link</a></small>'}
      setQrUi('waiting');
      try{
        const ch=supabaseClient.channel('qr-'+id,{config:{broadcast:{self:false}}});
        ch.on('broadcast',{event:'LOGIN_SUCCESS'},msg=>qrHandleApproved(msg&&msg.payload));
        ch.on('broadcast',{event:'LOGIN_DENIED'},()=>qrHandleDenied());
        ch.subscribe(()=>{});
        qrSession.channel=ch;
      }catch(e){}
      qrSession.poll=setInterval(async()=>{
        try{
          const {data}=await supabaseClient.from('qr_login_sessions').select('status').eq('session_id',id).maybeSingle();
          if(!data)return;
          if(data.status==='approved')qrHandleApproved();
          else if(data.status==='denied')qrHandleDenied();
        }catch(e){}
      },2000);
      qrSession.tick=setInterval(()=>{
        if(!qrSession)return;
        const left=qrSession.deadline-Date.now();
        const tEl=$('qrTimer');
        if(tEl)tEl.textContent=(left>0?('0'+Math.floor(left/60000)).slice(-2)+':'+('0'+Math.floor(left%60000/1000)).slice(-2):'00:00');
        /* Auto-regenerate (WhatsApp Web style): expire hone par naya QR ban jata
           hai, taaki phone par late approval "code expired" dead-end na de. */
        if(left<=0){
          if(document.querySelector('.auth-main.mode-qr')&&isDesktopViewport()){
            const prev=qrSession?qrSession.id:null;
            startQrSession();
            if(prev)watchLegacyQr(prev);
          }
          else qrExpire();
        }
      },1000);
    }
    function setQrUi(state){
      const p=document.querySelector('.auth-qr-panel');
      if(p){p.classList.remove('is-waiting','is-expired','is-success','is-denied');p.classList.add('is-'+state)}
      const st=$('qrStatus');
      if(st)st.textContent=state==='waiting'?'Scan with your phone — you will be signed in instantly':state==='success'?'Login approved! Opening your dashboard…':state==='expired'?'Code expired — tap Refresh':state==='denied'?'Request denied':'';
      const rf=$('qrRefresh');if(rf)rf.hidden=state!=='expired';
    }
    function qrExpire(){setQrUi('expired')}
    function stopQrSession(){
      if(!qrSession)return;
      if(qrSession.poll)clearInterval(qrSession.poll);
      if(qrSession.tick)clearInterval(qrSession.tick);
      try{if(qrSession.channel)supabaseClient.removeChannel(qrSession.channel)}catch(e){}
      qrSession=null;
    }
    /* Purane (auto-refresh hue) session id ke liye chhota watcher — taaki
       agar phone ne abhi-abhi replace hue code ko approve kiya ho to wo
       approval bhi login me convert ho jaye, ignore na ho. */
    function watchLegacyQr(id){
      if(!supabaseClient||!id)return;
      const iv=setInterval(async()=>{
        try{
          const {data}=await supabaseClient.from('qr_login_sessions').select('status,expires_at,consumed_at,uid,email,display_name').eq('session_id',id).maybeSingle();
          if(data&&data.status==='approved'){
            clearInterval(iv);
            if(qrSession){qrSession.id=id;/* current session isi id ko adopt karo */}
            qrHandleApproved(data);
          }
        }catch(e){}
      },2000);
      setTimeout(()=>clearInterval(iv),60000);
    }
    async function qrHandleApproved(preRow){
      if(!qrSession||!supabaseClient)return;
      const id=qrSession.id;
      const stEl=$('qrStatus');
      const dbg=t=>{if(stEl)stEl.textContent='[QR] '+t};
      stopQrSession();
      try{
        dbg('approval mili, verify kar rahe hain…');
        /* Broadcast payload me status/expires_at nahi hote — sirf account
           info hoti hai. Isliye pehle DB se full row lene ki koshish karo,
           aur na mile (SELECT policy block) to payload se hi approve maano. */
        let dbRow=null;
        try{dbRow=(await supabaseClient.from('qr_login_sessions').select('status,expires_at,consumed_at,uid,email,display_name').eq('session_id',id).maybeSingle()).data}catch(e){}
        let row=dbRow;
        if(!row&&preRow&&(preRow.uid||preRow.display_name)){
          console.warn('[qr-login] row select nahi hui (SELECT policy missing?) — broadcast payload se login kar rahe hain');
          row={status:'approved',uid:preRow.uid||'',email:preRow.email||'',display_name:preRow.display_name||preRow.displayName||'',expires_at:null,consumed_at:null,__fromPayload:true,profile:preRow.profile,avatar:preRow.avatar};
        }
        if(!row&&preRow&&preRow.sessionId===id){
          /* Purana-style broadcast bina account info ke — DB row hi sach hai */
          row=dbRow;
        }
        /* 30s ka grace — sirf minor clock-skew/delay tolerate karo */
        const expired=row&&row.expires_at&&(Date.now()-new Date(row.expires_at).getTime()>30000);
        if(!row||row.status!=='approved'||row.consumed_at||expired){
          console.warn('[qr-login] approval verify fail:',{found:!!row,status:row&&row.status,consumed:!!(row&&row.consumed_at),expired});
          dbg('verify fail: '+(row?('status='+(row.status||'?')+(row.consumed_at?' (already used)':'')+(expired?' (expired)':'')):'row DB me nahi mili'));
          setQrUi('expired');return
        }
        dbg('verify OK, session set kar rahe hain…');
        await supabaseClient.from('qr_login_sessions').update({consumed_at:new Date().toISOString()}).eq('session_id',id);
        try{await supabaseClient.from('device_sessions').upsert({uid:row.uid,device_id:getDeviceId(),device_name:getDeviceName(),status:'approved',approved_at:new Date().toISOString()},{onConflict:'uid,device_id'})}catch(e){}
        sessionStorage.setItem('bca-qr-linked','true');
        sessionStorage.setItem('bca-qr-account',JSON.stringify({uid:row.uid,email:row.email||'',displayName:row.display_name||'',emailVerified:true}));
        accountSession={uid:row.uid,email:row.email||'',displayName:row.display_name||'',photoURL:null,emailVerified:true};
        /* Dusre device wala pura data apply karo — college, semester, avatar.
           (Server user_profiles bhi afterAccountAuth me sync hoti hai, ye
           instant local sync hai taaki dashboard turant personalized dikhe.) */
        try{
          if(row.profile){
            if(row.profile.college&&row.profile.college!=='all'){
              state.college=row.profile.college;
              try{localStorage.setItem('bca-college',row.profile.college)}catch(e){}
              const lbl=$('collegeLabel');if(lbl)lbl.textContent=(colleges.find(c=>c[0]===row.profile.college)||['',row.profile.college])[1];
            }
            if(row.profile.semester&&row.profile.semester!=='all'&&row.profile.semester!==''){
              saveProfileSemester(String(row.profile.semester),{skipCloud:true});
            }
          }
          if(row.avatar){accountSession.photoURL=row.avatar;setCachedAvatar(row.avatar)}
        }catch(e){}
        setQrUi('success');
        setTimeout(()=>{
          try{
            sessionStorage.removeItem('bca-guest-mode');
            showAuthenticatedApp();
            /* Verify: dashboard sach me khula? */
            setTimeout(()=>{
              const shell=document.getElementById('appShell');
              if(!shell||shell.hidden){dbg('Dashboard nahi khula — appShell hidden hai. Console check karo.');console.error('[qr-login] appShell still hidden after showAuthenticatedApp')}
            },400);
          }catch(err){
            console.error('[qr-login] showAuthenticatedApp error:',err);
            dbg('Dashboard open error: '+err.message);
          }
        },900);
      }catch(e){console.error('[qr-login] handshake error:',e);setQrUi('expired');const s=$('qrStatus');if(s)s.textContent='[QR] Error: '+((e&&e.message)||'unknown')}
    }
    function qrHandleDenied(){stopQrSession();setQrUi('denied')}
    function restoreQrSession(){try{const raw=sessionStorage.getItem('bca-qr-account');if(!raw)return false;const a=JSON.parse(raw);if(a&&a.uid){accountSession={uid:a.uid,email:a.email||'',displayName:a.displayName||'',photoURL:null,emailVerified:true};return true}}catch(e){}return false}
    /* ---- Phone side: QR scan ke baad ?qr= param se approval ---- */
    function readQrParam(){
      let id=null;
      try{const p=new URLSearchParams(location.search);id=p.get('qr');if(id)history.replaceState({},'',location.pathname)}catch(e){}
      return id;
    }
    function maybePromptQrApproval(id){
      if(!supabaseClient||!id)return;
      if(accountUid()){
        sessionStorage.setItem('bca-active-qr',id);
        const m=$('qrApproveModal');if(m)m.classList.add('open');
      }else{
        sessionStorage.setItem('bca-pending-qr',id);
        const g=$('gateAccountMessage');if(g)g.textContent='Please log in on this phone first to approve the computer login.';
      }
    }
    async function confirmQrLogin(){
      const id=sessionStorage.getItem('bca-active-qr');
      if(!id||!accountUid()||!supabaseClient)return;
      const msg=$('qrApproveMsg');
      /* Pehle row verify karo — expired/consumed/denied session ko approve
         karne se desktop par fake "expired" nahi dikhega, phone ko seedha
         sahi message milega. */
      let row=null,rowErr=null;
      try{const r=await supabaseClient.from('qr_login_sessions').select('status,expires_at,consumed_at').eq('session_id',id).maybeSingle();row=r.data;rowErr=r.error}catch(e){rowErr=e}
      /* NOTE: agar live DB me SELECT policy missing hai to row null ayega —
         hum yahin rukte nahi, approve + broadcast aage karte hain (fallback). */
      if(!rowErr&&row){
        if(row.status==='denied'){if(msg)msg.textContent='This request was denied — generate a new code on the computer.';return}
        if(row.consumed_at){if(msg)msg.textContent='This code has already been used — scan the new code shown on the computer.';return}
        if(row.expires_at&&new Date(row.expires_at)<new Date()){if(msg)msg.textContent='The code has expired — a new QR code is shown on the computer, please scan it again.';return}
      }else if(rowErr){
        console.warn('[qr-login] phone-side select fail (SELECT policy?), fallback to broadcast:',rowErr);
      }
      /* Approve karte waqt expires_at thoda aage badha do taaki desktop ko
         poll/broadcast pakadne ka buffer mil jaye.
         IMPORTANT: DB update me sirf table ke asli columns — profile/avatar
         sirf broadcast payload me jaate hain (DB me unke columns nahi hain). */
      const acct={uid:accountUid(),email:(accountSession&&accountSession.email)||'',display_name:getUserName(accountSession),device_name:getDeviceName()};
      const dbUpdate=Object.assign({status:'approved'},acct,{expires_at:new Date(Date.now()+120000).toISOString()});
      try{
        acct.profile={college:localStorage.getItem('bca-college')||'all',semester:state.profileSemester||getProfileSemester()||''};
        const av=localStorage.getItem('bca-avatar')||'';
        if(av&&av.length<=150000)acct.avatar=av; /* chhota avatar hi bhejo (payload limit) */
      }catch(e){}
      const {error}=await supabaseClient.from('qr_login_sessions').update(dbUpdate).eq('session_id',id);
      if(error){console.error('[qr-login] approve update fail:',error);if(msg)msg.textContent='Could not approve — the computer may have gone offline.';return}
      sendQrBroadcast(id,'LOGIN_SUCCESS',acct);
      if(msg)msg.textContent='Approved ✅ The computer has been signed in.';
      setTimeout(()=>{const m=$('qrApproveModal');if(m)m.classList.remove('open');sessionStorage.removeItem('bca-active-qr')},1600);
    }
    async function denyQrLogin(){
      const id=sessionStorage.getItem('bca-active-qr');
      if(id&&supabaseClient){try{await supabaseClient.from('qr_login_sessions').update({status:'denied'}).eq('session_id',id)}catch(e){}sendQrBroadcast(id,'LOGIN_DENIED')}
      const m=$('qrApproveModal');if(m)m.classList.remove('open');
      sessionStorage.removeItem('bca-active-qr');
    }
    function sendQrBroadcast(id,event,payload){
      payload=payload||{};
      return new Promise(res=>{try{
        const ch=supabaseClient.channel('qr-'+id);
        const to=setTimeout(()=>{try{supabaseClient.removeChannel(ch)}catch(e){}res(false)},4000);
        ch.subscribe(status=>{if(status==='SUBSCRIBED'){ch.send({type:'broadcast',event,payload:Object.assign({sessionId:id},payload)}).then(()=>{clearTimeout(to);try{supabaseClient.removeChannel(ch)}catch(e){}res(true)}).catch(()=>{clearTimeout(to);try{supabaseClient.removeChannel(ch)}catch(e){}res(false)})}});
      }catch(e){res(false)}});
    }
    function maybeStartQrLogin(){if(isDesktopViewport()&&!accountUid()&&sessionStorage.getItem('bca-guest-mode')!=='true'&&sessionStorage.getItem('bca-qr-linked')!=='true'){if(gateMode==='login')setAuthMode('qr');else setAuthMode('form');}}
    /* ================== In-app QR Scanner (mobile) ==================
       User ko alag scanner app kholne ki zaroorat nahi — web app ke andar hi
       camera se desktop ka QR scan karke approve/deny kar sakta hai.
       BarcodeDetector API (native, fast) + jsQR fallback (CDN lazy-load). */
    let qrScanStream=null,qrScanTimer=null;
    function loadJsQr(){
      if(window.jsQR)return Promise.resolve(true);
      if(loadJsQr._p)return loadJsQr._p;
      loadJsQr._p=new Promise(res=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';s.onload=()=>res(true);s.onerror=()=>{loadJsQr._p=null;res(false)};document.head.appendChild(s)});
      return loadJsQr._p;
    }
    function handleScannedQr(text){
      let id=null;
      try{
        const url=new URL(text);
        id=url.searchParams.get('qr');
      }catch(e){/* plain text QR */}
      if(!id){
        const m=/[?&]qr=([^&]+)/.exec(text||'');
        if(m)id=decodeURIComponent(m[1]);
      }
      return id;
    }
    function stopQrScannerCamera(){
      if(qrScanTimer){clearInterval(qrScanTimer);qrScanTimer=null}
      if(qrScanStream){try{qrScanStream.getTracks().forEach(t=>t.stop())}catch(e){}qrScanStream=null}
      const v=document.getElementById('qrScanVideo');
      if(v){try{v.srcObject=null}catch(e){}}
    }
    async function openQrScanner(){
      // GUARD: Block guest users from accessing QR login
      if(isGuestMode()){
        requireAccount('Sign up or login to access cross-device login with QR codes.','qr-login');
        return;
      }
      const modal=$('qrScanModal'),msg=$('qrScanMsg');
      if(!modal)return;
      hideProfileCard();
      closeModals();
      modal.classList.add('open');
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){if(msg)msg.textContent='This browser does not support the camera — please use your phone\'s default camera app instead.';return}
      try{
        qrScanStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280},height:{ideal:720}},audio:false});
      }catch(err){
        console.warn('[qr-scan] camera error:',err);
        if(msg)msg.textContent='Could not open the camera — please grant permission, or scan using your phone\'s camera app.';
        return;
      }
      const video=document.getElementById('qrScanVideo');
      if(!video){stopQrScannerCamera();return}
      video.srcObject=qrScanStream;
      try{await video.play()}catch(e){}
      if(msg)msg.textContent='Point the camera at the QR code…';
      /* Native BarcodeDetector pehle (fast), warna jsQR canvas par */
      let detector=null;
      try{if('BarcodeDetector' in window){detector=new window.BarcodeDetector({formats:['qr_code']})}}catch(e){}
      if(!detector)await loadJsQr();
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      let done=false;
      const tick=async()=>{
        if(done||!qrScanStream||video.readyState<2)return;
        try{
          let text=null;
          if(detector){
            const codes=await detector.detect(video);
            if(codes&&codes.length&&codes[0].rawValue)text=codes[0].rawValue;
          }else if(window.jsQR){
            canvas.width=video.videoWidth;canvas.height=video.videoHeight;
            ctx.drawImage(video,0,0);
            const img=ctx.getImageData(0,0,canvas.width,canvas.height);
            const res=window.jsQR(img.data,img.width,img.height,{inversionAttempts:'dontInvert'});
            if(res&&res.data)text=res.data;
          }
          if(text){
            const id=handleScannedQr(text);
            if(id){
              done=true;
              stopQrScannerCamera();
              modal.classList.remove('open');
              toast('QR code scanned ✓');
              maybePromptQrApproval(id);
            }
          }
        }catch(e){}
      };
      qrScanTimer=setInterval(tick,250);
    }
    function closeQrScanner(){
      stopQrScannerCamera();
      const m=$('qrScanModal');if(m)m.classList.remove('open');
    }
    async function submitAccount(event){event.preventDefault();if(!supabaseClient){$('accountMessage').textContent='Sign-in is not available right now.';return}const password=$('accountPassword').value;const msgEl=$('accountMessage');if(accountMode==='signup'){const username=$('accountName').value.trim().toLowerCase();if(!isValidUsername(username)){msgEl.textContent='Username must be 3\u201320 letters, numbers or _ (no spaces).';return}if(!checkPasswordMatch(password,$('accountConfirm'),msgEl))return;const acctUsernameAvail=await checkUsernameAvailable(username);if(acctUsernameAvail===false){msgEl.textContent='That username is already taken. Please choose another one.';return}pendingSignup={username,password};msgEl.textContent='Opening Google sign-in\u2026';await signInWithProvider('google','accountMessage');return}const loginEmail=await resolveLoginEmail($('accountEmail').value,msgEl);if(!loginEmail)return;msgEl.textContent='Working...';try{const {data,error}=await supabaseClient.auth.signInWithPassword({email:loginEmail,password});if(error)throw error;accountSession=normalizeSupabaseUser(data.session.user);await refreshVerificationFlag(accountSession);if(await ensureVerified(accountSession)){sessionStorage.removeItem('bca-guest-mode');renderGreeting();renderAccount();updateQrButtonVisibility();toast('Account connected')}else{renderAccount()}}catch(error){$('accountMessage').textContent=(error&&error.message)||'Could not log in.';return}}
    function openLogoutConfirm(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const m=$('logoutConfirmModal');
      if(m){
        m.classList.add('open');
        if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
          m.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
        }
      }
    }
    function closeLogoutConfirm(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const m=$('logoutConfirmModal');
      if(m)m.classList.remove('open');
    }
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        const m=$('logoutConfirmModal');
        if(m&&m.classList.contains('open'))closeLogoutConfirm();
        const asm=$('addSubjectModal');
        if(asm&&asm.classList.contains('open'))closeAddSubjectModal();
      }
    });
    async function executeSignOut(){
      closeLogoutConfirm();
      await signOutAccount(true);
    }
    async function signOutAccount(confirmed=false){
      if(!confirmed && accountSession){
        openLogoutConfirm();
        return;
      }
      try{
        if(typeof syncAuthState==='function')syncAuthState('signed_out');
        if(typeof trackEvent==='function')trackEvent('user_signout','success',{uid:accountSession&&accountSession.uid});
      }catch(_e){}
      clearProfileRealtime();
      if (typeof resetContinueReadingState === 'function') resetContinueReadingState();
      currentReadingUserId = '';
      try{if(supabaseClient)await supabaseClient.auth.signOut()}catch(e){console.warn('[BCAPrime] signOut error:',e)}
      accountSession=null;
      resetAuthGateState({ clearInputs: true });
      try{localStorage.removeItem('bca-email-verified')}catch(e){}
      try{localStorage.removeItem('bca-auth-known')}catch(e){}
      try{localStorage.removeItem('bca-onboarded')}catch(e){}
      try{localStorage.removeItem('bca-college')}catch(e){}
      try{localStorage.removeItem('bca-sem')}catch(e){}
      try{localStorage.removeItem('bca-profile-sem')}catch(e){}
      try{sessionStorage.removeItem('bca-is-new-signup')}catch(e){}
      state.college='all';
      state.profileSemester='';
      state.finderSemester='';
      state.onboardingCollege='';
      state.onboardingSem='';
      state.onboardingDone=false;
      hideDashboardApp();
      try{sessionStorage.removeItem('bca-pending-signup');sessionStorage.removeItem('bca-pending-action')}catch(e){}
      try{stopQrSession();sessionStorage.removeItem('bca-qr-linked');sessionStorage.removeItem('bca-qr-account')}catch(e){}
      try{sessionStorage.removeItem('bca-guest-mode')}catch(e){}
      hideProfileCard();
      closeModals();
      hideAuthenticatedApp();
      const acctAuth=$('accountAuth');
      if(acctAuth){
        acctAuth.innerHTML='<h3 id="accountTitle"></h3><p id="accountDescription"></p><form class="account-form" id="accountForm"><label id="accountNameLabel" hidden>Username<input id="accountName" type="text" autocomplete="username" minlength="3" maxlength="20" oninput="liveUsernameCheck(this,\'accountUsernameHint\')"><small class="field-hint" id="accountUsernameHint"></small></label><label id="accountEmailLabel">Email or Username<input id="accountEmail" type="text" autocomplete="username" required></label><label>Password<input id="accountPassword" type="password" autocomplete="new-password" minlength="6" required></label><label id="accountConfirmLabel" hidden>Confirm Password<input id="accountConfirm" type="password" autocomplete="new-password" minlength="6"></label><button class="primary" id="accountSubmit" type="submit"></button></form><div class="oauth-actions"><button class="oauth-button" type="button" onclick="signInWithProvider(\'google\')"><i class="fa-brands fa-google"></i> Continue with Google</button><button class="oauth-button" type="button" onclick="signInWithProvider(\'linkedin_oidc\')"><i class="fa-brands fa-linkedin"></i> Continue with LinkedIn</button></div><p class="account-message" id="accountMessage" aria-live="polite"></p><button class="account-switch" id="accountSwitch" type="button"></button>';
        bindAccountForm();
        renderAccount();
      }
      toast('Logged out');
      setTimeout(maybeStartQrLogin,80);
    }
    function bindAccountForm(){if($('accountForm'))$('accountForm').addEventListener('submit',submitAccount);if($('accountSwitch'))$('accountSwitch').addEventListener('click',()=>setAccountMode(accountMode==='signup'?'login':'signup'))}
    function openCollege(){renderColleges();$('collegeModal').classList.add('open')};let profileSheetDragBound=false;
    function initProfileSheetGestures(){
      if(profileSheetDragBound) return;
      const modal=$('profileModal');
      const dialog=modal?modal.querySelector('.profile-dialog'):null;
      const handle=modal?modal.querySelector('.profile-sheet-handle'):null;
      if(!modal||!dialog||!handle) return;
      profileSheetDragBound=true;
      let isDragging=false, startY=0, deltaY=0;
      const onDragStart=(e)=>{
        if(!modal.classList.contains('open'))return;
        isDragging=true;
        startY=e.clientY||(e.touches&&e.touches[0]?e.touches[0].clientY:0);
        deltaY=0;
        dialog.style.transition='none';
      };
      const onDragMove=(e)=>{
        if(!isDragging)return;
        const currentY=e.clientY||(e.touches&&e.touches[0]?e.touches[0].clientY:0);
        deltaY=Math.max(0,currentY-startY);
        dialog.style.transform='translateY('+deltaY+'px)';
      };
      const onDragEnd=()=>{
        if(!isDragging)return;
        isDragging=false;
        dialog.style.transition='';
        dialog.style.transform='';
        if(deltaY>75){
          closeModals();
        }
        deltaY=0;
      };
      handle.addEventListener('pointerdown',onDragStart);
      window.addEventListener('pointermove',onDragMove);
      window.addEventListener('pointerup',onDragEnd);
      window.addEventListener('pointercancel',onDragEnd);
    }
    function openProfile(){
      syncProfileUI();
      const colObj = (colleges.find(c=>c[0]===state.college)||colleges[0]);
      if($('profileCollege')) $('profileCollege').textContent = colObj[1];
      const profColIcon = document.querySelector('#profileCollegeRow .profile-row-icon');
      if (profColIcon) {
        if (state.college && state.college !== 'all') {
          profColIcon.innerHTML = renderCollegeLogoBadge(state.college, colObj[1], { className: 'profile-college-logo-badge' });
          profColIcon.classList.add('has-college-logo');
        } else {
          profColIcon.innerHTML = '<i class="fa-solid fa-building-columns"></i>';
          profColIcon.classList.remove('has-college-logo');
        }
      }
      if($('profileSaved')) $('profileSaved').textContent = state.saved.length;
      if(accountSession){
        loadMyUploads().then(items => {
          const list = items || [];
          const pending = list.filter(item=>item.status==='pending').length;
          const approved = list.filter(item=>item.status==='approved').length;
          if($('profileUploads')) $('profileUploads').textContent = list.length;
          if($('profileUploadsSub')) $('profileUploadsSub').textContent = `${approved} live · ${pending} in review`;
        });
      } else {
        const localUploads = JSON.parse(localStorage.getItem('bca-uploads')||'[]');
        if($('profileUploads')) $('profileUploads').textContent = localUploads.length;
        if($('profileUploadsSub')) $('profileUploadsSub').textContent = `${localUploads.length} live · 0 in review`;
      }
      renderAvatar();
      triggerHaptic(12);
      $('profileModal').classList.add('open');
      window.bcaOverlay?.push('profileModal', () => closeModals());
      syncBottomNavTab();
      initProfileSheetGestures();
    }
    function openMyUploadsSheet(){
      if(!accountSession && !getUploaderEmail() && !JSON.parse(localStorage.getItem('bca-uploads')||'[]').length){
        requireAccount('Log in to track your uploaded study material and review status.','upload');
        return;
      }
      const modal=$('myUploadsModal');
      if(modal){
        modal.classList.add('open');
        window.bcaOverlay?.push('myUploadsModal', () => closeMyUploadsSheet());
        renderMyUploads();
        triggerHaptic(10);
      }
    }
    function closeMyUploadsSheet(){
      const modal=$('myUploadsModal');
      if(modal) modal.classList.remove('open');
      window.bcaOverlay?.remove('myUploadsModal');
    }
    let uploadSheetDragBound=false;
    function initUploadSheetGestures(){
      if(uploadSheetDragBound) return;
      const modal=$('uploadModal');
      const dialog=modal?modal.querySelector('.upload-dialog'):null;
      const handle=modal?modal.querySelector('.upload-sheet-handle'):null;
      if(!modal||!dialog||!handle) return;
      uploadSheetDragBound=true;
      let isDragging=false, startY=0, deltaY=0;
      const onDragStart=(e)=>{
        if(!modal.classList.contains('open'))return;
        isDragging=true;
        startY=e.clientY||(e.touches&&e.touches[0]?e.touches[0].clientY:0);
        deltaY=0;
        dialog.style.transition='none';
      };
      const onDragMove=(e)=>{
        if(!isDragging)return;
        const currentY=e.clientY||(e.touches&&e.touches[0]?e.touches[0].clientY:0);
        deltaY=Math.max(0,currentY-startY);
        dialog.style.transform='translateY('+deltaY+'px)';
      };
      const onDragEnd=()=>{
        if(!isDragging)return;
        isDragging=false;
        dialog.style.transition='';
        dialog.style.transform='';
        if(deltaY>75){
          closeModals();
        }
        deltaY=0;
      };
      handle.addEventListener('pointerdown',onDragStart);
      window.addEventListener('pointermove',onDragMove);
      window.addEventListener('pointerup',onDragEnd);
      window.addEventListener('pointercancel',onDragEnd);
    }
    function openUpload(){
      if(!requireAccount('Sign up or login to upload study material.','upload'))return;
      triggerHaptic(12);
      const fileBox=document.querySelector('.file-box');
      if(fileBox)fileBox.style.removeProperty('border-color');
      const semSel=document.querySelector('#uploadModal select[name="semester"]');
      if(semSel&&state.profileSemester)semSel.value=String(state.profileSemester);
      const typeSel=$('uploadType');
      if(typeSel)typeSel.value='';
      const vMsg=$('uploadValidationMsg');
      if(vMsg){vMsg.textContent='';vMsg.hidden=true;}
      $('uploadModal').classList.add('open');
      window.bcaOverlay?.push('uploadModal', () => closeModals());
      initUploadSheetGestures();
      updateUploadSubjects();
      syncUploadPickerLabels();
    };function syncBottomNavTab(){const tabs=document.querySelectorAll('.bottom-tab');if(!tabs.length)return;const profModal=$('profileModal');const profOpen=profModal&&profModal.classList.contains('open');if(profOpen){tabs.forEach(t=>t.classList.toggle('active',t.classList.contains('bottom-tab-profile')))}else if(state.savedOnly){tabs.forEach((t,i)=>t.classList.toggle('active',i===3))}else{tabs.forEach((t,i)=>t.classList.toggle('active',i===0))}}function closeModals(){try{window.bcaOverlay?.clear();}catch(e){}stopQrScannerCamera();const dg=$('deviceGateModal');document.querySelectorAll('.modal').forEach(m=>{if(m!==dg)m.classList.remove('open')});closeSeniorRequest();try{if(typeof closeCodeLab==='function')closeCodeLab(false);}catch(e){}closeSuggestions();const pb=$('previewBody');if(pb)pb.innerHTML='';const rf=$('readerFrame');if(rf)rf.src='about:blank';try{destroySecurePdf()}catch(e){}try{disableSecureGuards()}catch(e){}try{pendingHelpRequest=null}catch(e){}syncBottomNavTab();}
    function getAvatar(){let saved='';try{saved=localStorage.getItem(avatarStorageKey())||(!accountUid()?localStorage.getItem('bca-avatar')||'':'')}catch(e){}if(saved)return saved;if(accountSession&&accountSession.photoURL)return accountSession.photoURL;return initialsAvatar(accountSession?getUserName(accountSession):'Guest')}
    function initialsAvatar(name){
      const letter=((name||'S').trim().charAt(0).toUpperCase()||'S');
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><defs><linearGradient id="avGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fb923c"/><stop offset="100%" stop-color="#f97316"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#avGrad)"/><text x="60" y="79" font-family="-apple-system,BlinkMacSystemFont,'Geist','Segoe UI',sans-serif" font-size="54" font-weight="700" text-anchor="middle" fill="#ffffff">${letter}</text></svg>`;
      return 'data:image/svg+xml;utf8,'+encodeURIComponent(svg);
    }
    function getCurrentUsername(){
      const uid=accountUid();
      const cached=uid?contributorCache.get(String(uid)):null;
      if(cached&&cached.username)return cached.username;
      let stored='';try{stored=localStorage.getItem('bca-username')||''}catch(e){}
      if(stored)return stored;
      if(accountSession&&accountSession.email){
        const clean=accountSession.email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g,'');
        return clean||'student';
      }
      return '';
    }
    function renderAvatar(){
      syncProfileNameField();
      const img=$('avatarImg');if(img)img.src=getAvatar();
      const nameEl=$('profileIdName');if(nameEl)nameEl.textContent=accountSession?getUserName(accountSession):'Guest';
      const mailEl=$('profileIdMail');if(mailEl)mailEl.textContent=accountSession&&accountSession.email?accountSession.email:'Browsing as guest';
      const tb=$('topbarAvatar');if(tb)tb.src=getAvatar();
      const bta=$('bottomTabAvatar');if(bta)bta.src=getAvatar();
      
      const camBadge=$('avatarEditBadge');
      const edBtn=$('profileEditBtn');
      const avWrap=$('profileAvatarWrap');
      const footEmail=$('profileSessionEmail');
      const footLabel=$('profileSessionLabel');
      const logoutBtn=$('profileLogoutBtn');
      const loginBtn=$('profileLoginBtn');

      if(accountSession&&accountSession.email){
        if(footLabel) footLabel.textContent='Signed in';
        if(footEmail) footEmail.textContent=accountSession.email;
        if(logoutBtn){ logoutBtn.hidden=false; logoutBtn.style.display=''; }
        if(loginBtn){ loginBtn.hidden=true; loginBtn.style.display='none'; }
        if(camBadge){ camBadge.hidden=false; camBadge.style.display='flex'; }
        if(edBtn){ edBtn.hidden=false; edBtn.style.display=''; edBtn.onclick=openEditProfileModal; }
        if(avWrap){ avWrap.onclick=openEditProfileModal; avWrap.style.cursor='pointer'; }
        const passRow = $('settingsPasskeysRow');
        const passDiv = $('settingsPasskeysDivider');
        const showPasskeys = isPasskeySupportedOnDevice();
        if(passRow) {
          passRow.hidden = !showPasskeys;
          passRow.style.setProperty('display', showPasskeys ? 'flex' : 'none');
        }
        if(passDiv) {
          passDiv.hidden = !showPasskeys;
          passDiv.style.setProperty('display', showPasskeys ? 'block' : 'none');
        }
      }else{
        if(footLabel) footLabel.textContent='Browsing as';
        if(footEmail) footEmail.textContent='Guest mode';
        if(logoutBtn){ logoutBtn.hidden=true; logoutBtn.style.display='none'; }
        if(loginBtn){ loginBtn.hidden=false; loginBtn.style.display=''; }
        if(camBadge){ camBadge.hidden=true; camBadge.style.display='none'; }
        if(edBtn){ edBtn.hidden=true; edBtn.style.display='none'; }
        if(avWrap){ avWrap.onclick=()=>openSignUpPage('Sign up or log in to customize your profile.'); avWrap.style.cursor='pointer'; }
        const passRow = $('settingsPasskeysRow');
        const passDiv = $('settingsPasskeysDivider');
        if(passRow) {
          passRow.hidden = true;
          passRow.style.setProperty('display', 'none');
        }
        if(passDiv) {
          passDiv.hidden = true;
          passDiv.style.setProperty('display', 'none');
        }
      }
    }
    function openSettingsSheet(){
      closeModals();
      const m=$('settingsModal');
      if(m)m.classList.add('open');
      window.bcaOverlay?.push('settingsModal', () => closeSettingsSheet());
      const verBadge=$('settingsListVersion');
      if(verBadge&&typeof CURRENT_APP_VERSION!=='undefined') verBadge.textContent='v'+CURRENT_APP_VERSION;
      triggerHaptic(10);
      if(typeof loadUserPasskeys === 'function') loadUserPasskeys();
    }
    function closeSettingsSheet(){
      const m=$('settingsModal');
      if(m)m.classList.remove('open');
      window.bcaOverlay?.remove('settingsModal');
    }
    function openNotifySettingsSheet(){
      closeModals();
      syncNotifyToggleState();
      const m=$('notifySettingsModal');
      if(m)m.classList.add('open');
      window.bcaOverlay?.push('notifySettingsModal', () => closeNotifySettingsSheet());
      triggerHaptic(10);
    }
    function closeNotifySettingsSheet(){
      const m=$('notifySettingsModal');
      if(m)m.classList.remove('open');
      window.bcaOverlay?.remove('notifySettingsModal');
    }

    /* ============================================================
       Passkey (WebAuthn Biometric & Fingerprint) Authentication
       ============================================================ */
    function b64urlToBuf(str) {
      if (typeof str !== 'string') return new ArrayBuffer(0);
      const pad = '='.repeat((4 - (str.length % 4)) % 4);
      const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(b64);
      const buf = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
      return buf.buffer;
    }

    function bufToB64url(buf) {
      if (!buf) return '';
      const bytes = new Uint8Array(buf);
      let str = '';
      for (let i = 0; i < bytes.byteLength; i++) str += String.fromCharCode(bytes[i]);
      return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    }

    function parseCreationOptions(opts) {
      if (typeof PublicKeyCredential !== 'undefined' && typeof PublicKeyCredential.parseCreationOptionsFromJSON === 'function') {
        try {
          return PublicKeyCredential.parseCreationOptionsFromJSON(opts);
        } catch (_e) {}
      }
      const cloned = Object.assign({}, opts);
      if (cloned.challenge && typeof cloned.challenge === 'string') {
        cloned.challenge = b64urlToBuf(cloned.challenge);
      }
      if (cloned.user && cloned.user.id && typeof cloned.user.id === 'string') {
        cloned.user = Object.assign({}, cloned.user, { id: b64urlToBuf(cloned.user.id) });
      }
      if (Array.isArray(cloned.excludeCredentials)) {
        cloned.excludeCredentials = cloned.excludeCredentials.map(c => Object.assign({}, c, {
          id: typeof c.id === 'string' ? b64urlToBuf(c.id) : c.id
        }));
      }
      return cloned;
    }

    function parseRequestOptions(opts) {
      if (typeof PublicKeyCredential !== 'undefined' && typeof PublicKeyCredential.parseRequestOptionsFromJSON === 'function') {
        try {
          return PublicKeyCredential.parseRequestOptionsFromJSON(opts);
        } catch (_e) {}
      }
      const cloned = Object.assign({}, opts);
      if (cloned.challenge && typeof cloned.challenge === 'string') {
        cloned.challenge = b64urlToBuf(cloned.challenge);
      }
      if (Array.isArray(cloned.allowCredentials)) {
        cloned.allowCredentials = cloned.allowCredentials.map(c => Object.assign({}, c, {
          id: typeof c.id === 'string' ? b64urlToBuf(c.id) : c.id
        }));
      }
      return cloned;
    }

    function serializeCredential(cred) {
      if (cred && typeof cred.toJSON === 'function') {
        return cred.toJSON();
      }
      const res = cred.response;
      const isCreation = res && 'attestationObject' in res;
      return {
        id: cred.id,
        rawId: cred.id,
        type: cred.type || 'public-key',
        authenticatorAttachment: cred.authenticatorAttachment || undefined,
        clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
        response: isCreation ? {
          attestationObject: bufToB64url(res.attestationObject),
          clientDataJSON: bufToB64url(res.clientDataJSON),
          transports: res.getTransports ? res.getTransports() : []
        } : {
          authenticatorData: bufToB64url(res.authenticatorData),
          clientDataJSON: bufToB64url(res.clientDataJSON),
          signature: bufToB64url(res.signature),
          userHandle: res.userHandle ? bufToB64url(res.userHandle) : null
        }
      };
    }

    async function handlePasskeySignIn(btn){
      if(typeof triggerAuthHaptic === 'function') triggerAuthHaptic(14);
      const msgEl = $('gateAccountMessage');
      if(msgEl) msgEl.textContent = '';

      if(!supabaseClient){
        if(msgEl) msgEl.textContent = 'Sign-in is not available right now.';
        toast('Sign-in is not available right now.', 'error');
        return;
      }

      if(!isPasskeySupportedOnDevice()){
        toast('Passkeys are supported on mobile and tablet devices only.', 'info');
        return;
      }

      const spinner = $('gatePasskeySpinner');
      const btnText = btn ? btn.querySelector('.passkey-gate-text') : null;

      try {
        if(btn) {
          btn.classList.add('is-loading');
          btn.disabled = true;
        }
        if(spinner) spinner.style.display = 'inline-flex';
        if(btnText) btnText.textContent = 'Verifying Passkey…';

        // Step 1: Request authentication challenge options from Supabase
        const authOptsRes = await supabaseClient.auth.passkey.startAuthentication();
        if(authOptsRes.error || !authOptsRes.data){
          console.error('[BCAPrime] startAuthentication error:', authOptsRes.error);
          const errMsg = authOptsRes.error?.message || 'Could not start passkey authentication.';
          toast(errMsg, 'error');
          if(msgEl) msgEl.textContent = errMsg;
          return;
        }

        const rawOpts = Object.assign({}, authOptsRes.data.options);
        rawOpts.userVerification = 'preferred';

        // Harmonize Relying Party ID if testing on localhost / dev
        const currentHost = window.location.hostname;
        if(currentHost === 'localhost' || currentHost === '127.0.0.1' || currentHost === '::1'){
          rawOpts.rpId = currentHost;
        }

        // Check for local credentials on this device
        let localPasskeys = [];
        try {
          localPasskeys = JSON.parse(localStorage.getItem('bcaprime_device_passkeys') || '[]');
        } catch(_e){}

        const inputUser = ($('gateAccountEmail') && $('gateAccountEmail').value.trim().toLowerCase()) || '';
        const matchingCreds = inputUser
          ? localPasskeys.filter(c => (c.email && c.email.toLowerCase() === inputUser) || (c.username && c.username.toLowerCase() === inputUser))
          : localPasskeys;

        // If local credentials exist, set allowCredentials so Android Credential Manager matches immediately
        const targetCreds = (matchingCreds.length > 0) ? matchingCreds : localPasskeys;
        if(targetCreds && targetCreds.length > 0){
          rawOpts.allowCredentials = targetCreds.map(c => ({
            id: c.id,
            type: 'public-key',
            transports: c.transports || ['internal', 'hybrid']
          }));
        } else {
          delete rawOpts.allowCredentials;
        }

        const requestOptions = parseRequestOptions(rawOpts);
        requestOptions.userVerification = 'preferred';
        if(currentHost === 'localhost' || currentHost === '127.0.0.1' || currentHost === '::1'){
          requestOptions.rpId = currentHost;
        }

        // Step 2: Prompt user for biometric / screen lock
        let cred;
        try {
          try {
            cred = await navigator.credentials.get({ publicKey: requestOptions });
          } catch(firstErr){
            console.warn('[BCAPrime] navigator.credentials.get targeted error:', firstErr);
            // If targeted allowCredentials failed, retry once with discoverable (empty allowCredentials)
            if(rawOpts.allowCredentials && rawOpts.allowCredentials.length > 0 && (firstErr.name === 'NotAllowedError' || /not found|no credentials/i.test(firstErr.message || ''))){
              const fallbackOpts = Object.assign({}, rawOpts);
              delete fallbackOpts.allowCredentials;
              const discReqOpts = parseRequestOptions(fallbackOpts);
              discReqOpts.userVerification = 'preferred';
              if(currentHost === 'localhost' || currentHost === '127.0.0.1' || currentHost === '::1'){
                discReqOpts.rpId = currentHost;
              }
              delete discReqOpts.allowCredentials;
              cred = await navigator.credentials.get({ publicKey: discReqOpts });
            } else {
              throw firstErr;
            }
          }
        } catch(ceremonyErr){
          console.warn('[BCAPrime] navigator.credentials.get final error:', ceremonyErr);
          const isCancelled = ceremonyErr.name === 'AbortError' || /cancel|abort/i.test(ceremonyErr.message || '');
          const isNoPasskey = ceremonyErr.name === 'NotAllowedError' || /no credentials|not found|no passkey|no credential|not allowed/i.test(ceremonyErr.message || '');
          if(isCancelled){
            toast('Passkey sign-in cancelled.', 'info');
          } else if(isNoPasskey){
            toast("No passkey detected. Make sure you're not in Incognito, or delete & re-add your passkey in Settings.", 'error');
            if(msgEl) msgEl.textContent = "No passkey detected. Delete & re-add your passkey in Settings to enable 1-tap sign-in.";
          } else {
            toast(ceremonyErr.message || 'Passkey sign-in failed.', 'error');
            if(msgEl) msgEl.textContent = ceremonyErr.message || 'Passkey sign-in failed.';
          }
          return;
        }

        if(!cred){
          toast('No passkey selected.', 'error');
          return;
        }

        // Step 3: Serialize and verify authentication with Supabase
        const serialized = serializeCredential(cred);
        const verifyRes = await supabaseClient.auth.passkey.verifyAuthentication({
          challengeId: authOptsRes.data.challenge_id,
          credential: serialized
        });

        if(verifyRes.error || !verifyRes.data){
          console.error('[BCAPrime] verifyAuthentication error:', verifyRes.error);
          const errMsg = verifyRes.error?.message || 'Passkey authentication failed.';
          toast(errMsg, 'error');
          if(msgEl) msgEl.textContent = errMsg;
          return;
        }

        const session = verifyRes.data.session;
        const user = verifyRes.data.user || (session && session.user);

        if(session || user){
          accountSession = normalizeSupabaseUser(user);
          // Cache verified passkey on this device for future 1-tap fast path
          try {
            let list = JSON.parse(localStorage.getItem('bcaprime_device_passkeys') || '[]');
            if(!list.some(c => c.id === cred.id)){
              list.unshift({
                id: cred.id,
                transports: ['internal', 'hybrid'],
                email: (accountSession && accountSession.email) || '',
                username: (accountSession && (accountSession.user_metadata?.username || accountSession.user_metadata?.full_name)) || '',
                createdAt: new Date().toISOString()
              });
              localStorage.setItem('bcaprime_device_passkeys', JSON.stringify(list));
            }
          } catch(_e){}

          toast('Signed in with Passkey ✅', 'success');
          if(typeof triggerAuthHaptic === 'function') triggerAuthHaptic(20);
          showAuthenticatedApp();
        }
      } catch(err) {
        console.error('[BCAPrime] Unexpected passkey error:', err);
        const isCancelled = err.name === 'NotAllowedError' || /cancel|abort/i.test(err.message || '');
        if(isCancelled){
          toast('Passkey verification cancelled.', 'info');
        } else {
          toast(err.message || 'Failed to authenticate with passkey.', 'error');
          if(msgEl) msgEl.textContent = err.message || 'Failed to authenticate with passkey.';
        }
      } finally {
        if(btn) {
          btn.classList.remove('is-loading');
          btn.disabled = false;
        }
        if(spinner) spinner.style.display = 'none';
        if(btnText) btnText.textContent = 'Sign in with Passkey';
      }
    }

    function openPasskeysSheet(){
      closeModals();
      const m = $('passkeysModal');
      if(m) {
        m.classList.add('open');
        m.style.zIndex = '10005';
        window.bcaOverlay?.push('passkeysModal', () => closePasskeysSheet());
      }
      triggerHaptic(10);
      loadUserPasskeys();
    }

    function closePasskeysSheet(){
      const m = $('passkeysModal');
      if(m) m.classList.remove('open');
      window.bcaOverlay?.remove('passkeysModal');
    }

    function getFriendlyPasskeyName(){
      const meta = window.__bcaDeviceMetadata || currentDeviceMetadata;
      if(meta && meta.model && meta.model !== 'Unknown' && meta.model !== 'Generic Mobile'){
        return (meta.brand && !meta.model.toLowerCase().includes(meta.brand.toLowerCase()))
          ? `${meta.brand} ${meta.model}`
          : meta.model;
      }
      if(meta && meta.os && meta.os !== 'Unknown'){
        const type = meta.deviceType === 'Mobile' ? 'Phone' : (meta.deviceType === 'Tablet' ? 'Tablet' : 'PC');
        return `${meta.os} ${type}`;
      }
      const ua = navigator.userAgent || '';
      if(/iPhone/i.test(ua)) return 'iPhone';
      if(/iPad/i.test(ua)) return 'iPad';
      if(/Android/i.test(ua)) return 'Android Device';
      if(/Macintosh/i.test(ua)) return 'MacBook / Mac';
      if(/Windows/i.test(ua)) return 'Windows PC';
      return 'This Device';
    }

    async function handleAddPasskey(btn){
      if(typeof triggerAuthHaptic === 'function') triggerAuthHaptic(12);

      const isGuest = isGuestMode();
      if(isGuest || !accountSession || !accountSession.uid){
        closeModals();
        openSignUpPage('Sign in or create an account to register a biometric passkey.');
        toast('Sign in first to register a passkey.', 'info');
        return;
      }

      if(!supabaseClient){
        toast('Authentication client is not initialized.', 'error');
        return;
      }

      if(typeof window === 'undefined' || !window.PublicKeyCredential){
        if(typeof window !== 'undefined' && !window.isSecureContext){
          toast('WebAuthn requires HTTPS or localhost. Please open via a secure connection.', 'error');
        } else {
          toast('Biometric passkeys / WebAuthn is not supported on this browser.', 'error');
        }
        return;
      }

      const spinner = $('passkeyAddSpinner');
      const addText = btn ? btn.querySelector('.passkey-add-text') : null;

      try {
        if(btn) {
          btn.classList.add('is-loading');
          btn.disabled = true;
        }
        if(spinner) spinner.style.display = 'inline-flex';
        if(addText) addText.textContent = 'Registering…';

        const friendlyName = getFriendlyPasskeyName();

        // Step 1: Request registration challenge options from Supabase
        const regOptsRes = await supabaseClient.auth.passkey.startRegistration();
        if(regOptsRes.error || !regOptsRes.data){
          console.error('[BCAPrime] startRegistration error:', regOptsRes.error);
          toast(regOptsRes.error?.message || 'Could not start passkey registration.', 'error');
          return;
        }

        const rawOpts = regOptsRes.data.options;

        // CRITICAL: Force residentKey: 'required' on rawOpts directly BEFORE JSON parsing!
        rawOpts.authenticatorSelection = Object.assign({}, rawOpts.authenticatorSelection || {}, {
          authenticatorAttachment: 'platform',
          residentKey: 'required',
          requireResidentKey: true,
          userVerification: 'preferred'
        });

        // Harmonize Relying Party ID if testing on localhost / dev
        const currentHost = window.location.hostname;
        if(currentHost === 'localhost' || currentHost === '127.0.0.1' || currentHost === '::1'){
          if(rawOpts.rp) rawOpts.rp.id = currentHost;
        }

        if(rawOpts.user){
          const email = (accountSession && accountSession.email) || 'Student';
          const name = (accountSession && (accountSession.user_metadata?.full_name || accountSession.email)) || 'Student';
          rawOpts.user.name = rawOpts.user.name || email;
          rawOpts.user.displayName = rawOpts.user.displayName || name;
        }

        const creationOptions = parseCreationOptions(rawOpts);

        // Also assign directly to creationOptions
        creationOptions.authenticatorSelection = Object.assign({}, creationOptions.authenticatorSelection || {}, {
          authenticatorAttachment: 'platform',
          residentKey: 'required',
          requireResidentKey: true,
          userVerification: 'preferred'
        });
        if((currentHost === 'localhost' || currentHost === '127.0.0.1' || currentHost === '::1') && creationOptions.rp){
          creationOptions.rp.id = currentHost;
        }

        // Step 2: Trigger native browser biometric / screen lock prompt
        let cred;
        try {
          cred = await navigator.credentials.create({ publicKey: creationOptions });
        } catch(ceremonyErr){
          console.warn('[BCAPrime] navigator.credentials.create error:', ceremonyErr);
          if(ceremonyErr.name === 'NotAllowedError' || /cancel|abort/i.test(ceremonyErr.message || '')){
            toast('Passkey registration cancelled.', 'info');
          } else {
            toast(ceremonyErr.message || 'Device passkey enrollment failed.', 'error');
          }
          return;
        }

        if(!cred){
          toast('No passkey created.', 'error');
          return;
        }

        // Step 3: Serialize and verify registration with Supabase
        const serialized = serializeCredential(cred);
        const verifyRes = await supabaseClient.auth.passkey.verifyRegistration({
          challengeId: regOptsRes.data.challenge_id,
          credential: serialized
        });

        if(verifyRes.error || !verifyRes.data){
          console.error('[BCAPrime] verifyRegistration error:', verifyRes.error);
          toast(verifyRes.error?.message || 'Passkey verification failed on server.', 'error');
          return;
        }

        // Step 4: Auto-label friendly name on the verified passkey
        const passkeyId = (verifyRes.data && verifyRes.data.id);
        if(passkeyId && typeof supabaseClient.auth.passkey.update === 'function'){
          try {
            await supabaseClient.auth.passkey.update({ passkeyId, friendlyName });
          } catch(updErr){
            console.warn('[BCAPrime] passkey.update friendlyName error:', updErr);
          }
        }

        // Step 5: Cache credential metadata on this device for instant 1-tap sign-in matching
        try {
          const credId = cred.id;
          const transports = (cred.response && typeof cred.response.getTransports === 'function')
            ? cred.response.getTransports()
            : ['internal', 'hybrid'];
          let localPasskeys = [];
          try { localPasskeys = JSON.parse(localStorage.getItem('bcaprime_device_passkeys') || '[]'); } catch(e){}
          localPasskeys = localPasskeys.filter(c => c.id !== credId);
          localPasskeys.unshift({
            id: credId,
            rawId: cred.rawId ? bufToB64url(cred.rawId) : credId,
            transports: transports,
            email: (accountSession && accountSession.email) || '',
            username: (accountSession && (accountSession.user_metadata?.username || accountSession.user_metadata?.full_name)) || '',
            createdAt: new Date().toISOString()
          });
          localStorage.setItem('bcaprime_device_passkeys', JSON.stringify(localPasskeys));
        } catch(storeErr){
          console.warn('[BCAPrime] Could not cache device passkey:', storeErr);
        }

        toast('Passkey saved successfully! You can now sign in with fingerprint/screen lock.', 'success');
        if(typeof triggerAuthHaptic === 'function') triggerAuthHaptic(20);
        await loadUserPasskeys();
      } catch(err) {
        console.error('[BCAPrime] Unexpected register passkey error:', err);
        const isCancelled = err.name === 'NotAllowedError' || /cancel|abort/i.test(err.message || '');
        if(isCancelled){
          toast('Passkey registration cancelled.', 'info');
        } else {
          toast(err.message || 'Failed to add passkey.', 'error');
        }
      } finally {
        if(btn) {
          btn.classList.remove('is-loading');
          btn.disabled = false;
        }
        if(spinner) spinner.style.display = 'none';
        if(addText) addText.textContent = 'Add a Passkey';
      }
    }

    async function loadUserPasskeys(){
      const listEl = $('passkeysList');
      const countPill = $('passkeysCountPill');
      const badge = $('settingsPasskeyBadge');

      const uid = (accountSession && accountSession.uid) || (typeof accountUid === 'function' ? accountUid() : '');
      if(!uid || isGuestMode()){
        if(listEl){
          listEl.innerHTML = `
            <div class="passkey-empty-state">
              <div class="passkey-empty-icon"><i class="fa-solid fa-lock"></i></div>
              <h4>Sign in required</h4>
              <p>Sign in to your BCAPrime account to save and manage biometric passkeys.</p>
            </div>
          `;
        }
        if(countPill) countPill.textContent = '0';
        if(badge) badge.style.display = 'none';
        return;
      }

      // Render Skeleton Shimmer placeholder while loading (AGENTS.md Rule 4)
      if(listEl && (!listEl.children.length || listEl.querySelector('.passkey-empty-state'))){
        listEl.innerHTML = `
          <div class="passkey-item-card" style="opacity:0.6">
            <div class="passkey-item-icon passkey-skeleton-icon"></div>
            <div class="passkey-item-details">
              <div class="passkey-skeleton-line" style="height:14px;width:120px;border-radius:4px;margin-bottom:6px"></div>
              <div class="passkey-skeleton-line" style="height:11px;width:80px;border-radius:4px"></div>
            </div>
          </div>
        `;
      }

      let passkeys = [];
      try {
        if(supabaseClient && supabaseClient.auth.passkey && typeof supabaseClient.auth.passkey.list === 'function'){
          const res = await supabaseClient.auth.passkey.list();
          if(res && res.error){
            console.warn('[BCAPrime] passkey.list error:', res.error);
            if(!/no credentials/i.test(res.error.message || '')){
              toast(res.error.message || 'Could not load saved passkeys.', 'error');
            }
          } else if(res && Array.isArray(res.data)){
            passkeys = res.data;
          }
        }
      } catch(err){
        console.warn('[BCAPrime] Could not fetch passkeys:', err);
      }

      // Fallback check on MFA factors if passkey.list is empty
      if(passkeys.length === 0 && supabaseClient && supabaseClient.auth.mfa && typeof supabaseClient.auth.mfa.listFactors === 'function'){
        try {
          const mfaRes = await supabaseClient.auth.mfa.listFactors();
          if(mfaRes && mfaRes.data && Array.isArray(mfaRes.data.all)){
            const webauthnFactors = mfaRes.data.all.filter(f => f.factor_type === 'webauthn');
            if(webauthnFactors.length > 0){
              passkeys = webauthnFactors.map(f => ({
                id: f.id,
                friendly_name: f.friendly_name || 'Biometric Passkey',
                created_at: f.created_at,
                status: f.status
              }));
            }
          }
        } catch(_e){}
      }

      // Cache locally for fast offline render
      const cacheKey = `bcaprime_passkeys_${uid}`;
      if(passkeys.length > 0){
        try{ localStorage.setItem(cacheKey, JSON.stringify(passkeys)); }catch(e){}
      } else {
        try{
          const cached = localStorage.getItem(cacheKey);
          if(cached && passkeys.length === 0){
            if(!navigator.onLine){
              passkeys = JSON.parse(cached) || [];
            }
          }
        }catch(e){}
      }

      if(countPill) countPill.textContent = String(passkeys.length);
      if(badge){
        if(passkeys.length > 0){
          badge.textContent = `${passkeys.length} active`;
          badge.style.display = 'inline-block';
        } else {
          badge.style.display = 'none';
        }
      }

      if(!listEl) return;

      if(passkeys.length === 0){
        listEl.innerHTML = `
          <div class="passkey-empty-state">
            <div class="passkey-empty-icon"><i class="fa-solid fa-fingerprint"></i></div>
            <h4>No passkeys registered yet</h4>
            <p>Add this device to sign in faster with biometric authentication.</p>
          </div>
        `;
        return;
      }

      function getDeviceIcon(name){
        const n = String(name || '').toLowerCase();
        if(n.includes('phone') || n.includes('samsung') || n.includes('pixel') || n.includes('redmi') || n.includes('iphone') || n.includes('android')){
          return 'fa-mobile-screen-button';
        }
        if(n.includes('pad') || n.includes('tablet')){
          return 'fa-tablet-screen-button';
        }
        if(n.includes('mac') || n.includes('windows') || n.includes('laptop') || n.includes('pc')){
          return 'fa-laptop';
        }
        return 'fa-key';
      }

      function formatCreatedDate(iso){
        if(!iso) return 'Recently added';
        try {
          const d = new Date(iso);
          return 'Added ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        } catch(_e){
          return 'Added recently';
        }
      }

      listEl.innerHTML = passkeys.map(p => {
        const rawName = p.friendly_name || p.name || '';
        const name = escHtml(rawName || 'This Device');
        const icon = getDeviceIcon(rawName);
        const date = formatCreatedDate(p.created_at);
        const isVerified = (p.status !== 'unverified');
        const statusBadge = isVerified
          ? `<span class="passkey-status-badge verified"><i class="fa-solid fa-circle-check"></i> Verified</span>`
          : `<span class="passkey-status-badge unverified"><i class="fa-solid fa-triangle-exclamation"></i> Unverified</span>`;

        return `
          <div class="passkey-item-card" data-id="${p.id}">
            <div class="passkey-item-icon">
              <i class="fa-solid ${icon}"></i>
            </div>
            <div class="passkey-item-details">
              <div class="passkey-item-title-row">
                <strong class="passkey-item-title">${name}</strong>
                ${statusBadge}
              </div>
              <span class="passkey-item-date">${date} &bull; Biometric / Screen lock</span>
            </div>
            <button type="button" class="passkey-remove-btn bca-pressable" aria-label="Remove ${name}" title="Remove passkey" onclick="handleDeletePasskey('${p.id}', '${name.replace(/'/g, "\\'")}')">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        `;
      }).join('');

      if(window.BCA_UI && typeof window.BCA_UI.initPressable === 'function'){
        listEl.querySelectorAll('.bca-pressable').forEach(el => window.BCA_UI.initPressable(el));
      }
    }

    async function handleDeletePasskey(passkeyId, name){
      if(typeof triggerAuthHaptic === 'function') triggerAuthHaptic(14);
      if(!confirm(`Remove "${name}" passkey from your BCAPrime account?`)) return;

      try {
        let deleted = false;
        if(supabaseClient && supabaseClient.auth.passkey && typeof supabaseClient.auth.passkey.delete === 'function'){
          const { error } = await supabaseClient.auth.passkey.delete({ passkeyId });
          if(error){
            console.warn('[BCAPrime] passkey.delete failed, trying mfa unenroll:', error);
          } else {
            deleted = true;
          }
        }
        if(!deleted && supabaseClient && supabaseClient.auth.mfa && typeof supabaseClient.auth.mfa.unenroll === 'function'){
          const { error: mfaErr } = await supabaseClient.auth.mfa.unenroll({ factorId: passkeyId });
          if(!mfaErr) deleted = true;
        }
        toast('Passkey removed. You can now re-add it with discoverable 1-tap sign-in.', 'info');
        const uid = (accountSession && accountSession.uid) || (typeof accountUid === 'function' ? accountUid() : '');
        if(uid){
          try{ localStorage.removeItem(`bcaprime_passkeys_${uid}`); }catch(e){}
        }
        try{ localStorage.removeItem('bcaprime_device_passkeys'); }catch(e){}
        await loadUserPasskeys();
      } catch(err){
        console.error('[BCAPrime] Delete passkey error:', err);
        toast(err.message || 'Could not remove passkey.', 'error');
      }
    }

    window.handlePasskeySignIn = handlePasskeySignIn;
    window.openPasskeysSheet = openPasskeysSheet;
    window.closePasskeysSheet = closePasskeysSheet;
    window.handleAddPasskey = handleAddPasskey;
    window.handleDeletePasskey = handleDeletePasskey;
    window.loadUserPasskeys = loadUserPasskeys;
    function syncNotifyToggleState(){
      const toggle=$('notifySettingsToggle');
      const hint=$('notifyStatusHint');
      const perm=(typeof Notification !== 'undefined') ? Notification.permission : null;
      const pref=localStorage.getItem('bca-notify-choice');
      const bcaEnabled=localStorage.getItem('bcaprime_notifications_enabled')==='true'||localStorage.getItem('bca-notifications-enabled')==='true';
      const isEnabled=(perm==='granted'||bcaEnabled)&&pref!=='off';
      if(state) state.notificationsEnabled=isEnabled;
      if(toggle){
        toggle.disabled=false;
        toggle.checked=isEnabled;
      }
      if(hint){
        if(perm==='denied'){
          hint.textContent='Notifications blocked in browser settings. Please allow notifications in site permissions.';
          hint.classList.add('is-blocked');
        }else if(isEnabled){
          hint.textContent='Notifications are active on this device.';
          hint.classList.remove('is-blocked');
        }else{
          hint.textContent='Turn on to get instant alerts for notes, PYQs & college updates.';
          hint.classList.remove('is-blocked');
        }
      }
    }
    async function toggleNotificationPref(checkbox){
      const willEnable=checkbox?checkbox.checked:true;
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(10);}catch(e){}
      if(!('Notification' in window)){
        toast('Notifications not supported on this browser');
        if(checkbox) checkbox.checked=false;
        return;
      }
      if(willEnable){
        if(Notification.permission==='denied'){
          toast('Notifications are blocked in browser settings.');
          if(checkbox) checkbox.checked=false;
          syncNotifyToggleState();
          return;
        }
        const perm=await Notification.requestPermission();
        if(perm==='granted'){
          localStorage.setItem('bcaprime_notifications_enabled','true');
          localStorage.setItem('bca-notifications-enabled','true');
          localStorage.setItem('bca-notify-choice','on');
          if(state) state.notificationsEnabled=true;
          const uid=accountUid();
          if(uid) localStorage.setItem('bca-notify-choice-'+uid,'on');
          if(typeof window.toggleNotifications==='function'){
            try{await window.toggleNotifications();}catch(e){}
          }
          toast('Notifications enabled 🔔');
        }else{
          localStorage.setItem('bcaprime_notifications_enabled','false');
          localStorage.setItem('bca-notifications-enabled','false');
          localStorage.setItem('bca-notify-choice','off');
          if(state) state.notificationsEnabled=false;
          const uid=accountUid();
          if(uid) localStorage.setItem('bca-notify-choice-'+uid,'off');
          toast('Notifications permission not granted');
          if(checkbox) checkbox.checked=false;
        }
      }else{
        localStorage.setItem('bcaprime_notifications_enabled','false');
        localStorage.setItem('bca-notifications-enabled','false');
        localStorage.setItem('bca-notify-choice','off');
        if(state) state.notificationsEnabled=false;
        const uid=accountUid();
        if(uid) localStorage.setItem('bca-notify-choice-'+uid,'off');
        try{
          if('serviceWorker' in navigator){
            const reg=await navigator.serviceWorker.getRegistration();
            if(reg){
              const sub=await reg.pushManager.getSubscription();
              if(sub) await sub.unsubscribe();
            }
          }
        }catch(e){}
        toast('Notifications turned off');
      }
      syncNotifyToggleState();
      if(typeof window.bcaSyncNotificationState==='function')window.bcaSyncNotificationState();
    }
    function openAboutModal(){
      closeModals();
      const m=$('aboutModal');
      if(m) {
        m.classList.add('open');
        window.bcaOverlay?.push('aboutModal', () => closeAboutModal());
      }
      const vEl=$('aboutHeroVer');
      if(vEl&&typeof CURRENT_APP_VERSION!=='undefined') vEl.textContent='Version '+CURRENT_APP_VERSION;
      triggerHaptic(10);
    }
    function closeAboutModal(){
      const m=$('aboutModal');
      if(m)m.classList.remove('open');
      window.bcaOverlay?.remove('aboutModal');
    }
    let currentRatingStar = 0;

    let ratingOpenedFromAbout = false;
    let feedbackRatingTag = null;

    function openRatingModal(fromAbout = false){
      ratingOpenedFromAbout = Boolean(fromAbout);
      closeModals();
      resetRatingModal();
      const m=$('ratingModal');
      if(m) {
        m.classList.add('open');
        window.bcaOverlay?.push('ratingModal', () => closeRatingModal());
      }
      const backBtn = $('ratingBackBtn');
      if(backBtn) backBtn.style.visibility = ratingOpenedFromAbout ? 'visible' : 'hidden';
      triggerHaptic(10);
    }
    function handleRatingBack(){
      closeRatingModal();
      if(ratingOpenedFromAbout) openAboutModal();
    }
    function closeRatingModal(){
      const m=$('ratingModal');
      if(m)m.classList.remove('open');
      window.bcaOverlay?.remove('ratingModal');
    }
    function resetRatingModal(){
      currentRatingStar = 0;
      feedbackRatingTag = null;
      document.querySelectorAll('.rating-star-btn').forEach(btn=>{
        btn.classList.remove('active');
      });
      const outcome=$('ratingOutcomeBox');
      if(outcome){
        outcome.hidden=true;
      }
      const sub=$('ratingModalSub');
      if(sub) sub.textContent="Tap a star to rate your study experience";
    }
    function selectRatingStar(star){
      currentRatingStar = star;
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(15);}catch(e){}
      
      document.querySelectorAll('.rating-star-btn').forEach(btn=>{
        const val = parseInt(btn.dataset.star,10);
        btn.classList.toggle('active', val <= star);
      });

      const outcome=$('ratingOutcomeBox');
      const msgEl=$('ratingOutcomeMessage');
      const ctaBtn=$('ratingOutcomeCta');
      const sub=$('ratingModalSub');

      if(star >= 4){
        if(sub) sub.textContent = star === 5 ? "⭐⭐⭐⭐⭐ Outstanding!" : "⭐⭐⭐⭐ Great!";
        if(msgEl) msgEl.innerHTML = '<strong>Glad you\'re loving BCAPrime!</strong><span>Mind sharing a quick review on Trustpilot to support fellow students?</span>';
        if(ctaBtn){
          ctaBtn.innerHTML = '<i class="fa-solid fa-star"></i> <span>Continue to Trustpilot</span>';
          ctaBtn.className = 'primary rating-cta-btn bca-pressable cta-trustpilot';
          ctaBtn.onclick = continueToTrustpilot;
        }
      } else {
        if(sub) sub.textContent = star === 3 ? "⭐⭐⭐ We can do better" : (star === 2 ? "⭐⭐ Let us improve" : "⭐ Needs work");
        if(msgEl) msgEl.innerHTML = '<strong>Sorry to hear that!</strong><span>Tell us what we can improve — your feedback goes directly to our team.</span>';
        if(ctaBtn){
          ctaBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> <span>Send Feedback</span>';
          ctaBtn.className = 'primary rating-cta-btn bca-pressable cta-feedback';
          ctaBtn.onclick = submitRatingToFeedback;
        }
      }

      if(outcome){
        outcome.hidden = false;
      }
    }
    function continueToTrustpilot(){
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(10);}catch(e){}
      const starParam = (currentRatingStar === 4 || currentRatingStar === 5) ? `?stars=${currentRatingStar}` : '';
      window.open(`https://www.trustpilot.com/evaluate/bcaprime.vercel.app${starParam}`,'_blank','noopener,noreferrer');
      closeRatingModal();
      if(window.BCA_UI&&window.BCA_UI.Toast){
        window.BCA_UI.Toast.success('Thank you for supporting BCAPrime on Trustpilot! 🙏');
      }else{
        toast('Thank you for supporting BCAPrime on Trustpilot! 🙏');
      }
    }
    function submitRatingToFeedback(){
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(10);}catch(e){}
      const ratedStar = currentRatingStar;
      feedbackRatingTag = ratedStar;
      closeRatingModal();
      openFeedback();
      const kindBtn=document.querySelector('.fb-kind[data-kind="idea"]') || document.querySelector('.fb-kind[data-kind="bug"]');
      if(kindBtn)setFeedbackKind(kindBtn);
      const msgInput=$('fbMessage');
      if(msgInput&&!msgInput.value.trim()){
        msgInput.placeholder = `Tell us what went wrong (${ratedStar} star review) or what we should improve/add...`;
      }
    }
    function rateApp(){
      openRatingModal(true);
    }
    async function shareApp(){
      try{if(typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(15);}catch(e){}
      const shareData={
        title:'BCAPrime — Free BCA Study Library',
        text:'Access free BCA notes, past question papers, and syllabus resources all in one place!',
        url:'https://bcaprime.vercel.app'
      };
      if(navigator.share){
        try{
          await navigator.share(shareData);
          return;
        }catch(err){
          if(err.name==='AbortError')return;
        }
      }
      try{
        await navigator.clipboard.writeText('https://bcaprime.vercel.app');
        toast('Link copied to clipboard! 📋');
      }catch(e){
        toast('Share: https://bcaprime.vercel.app');
      }
    }
    function openLegalModal(type = 'terms', event = null) {
      if (event && event.preventDefault) event.preventDefault();
      triggerAuthHaptic(12);
      const modal = $('legalModal');
      const title = $('legalModalTitle');
      const body = $('legalModalBody');
      const extLink = $('legalModalExtLink');
      if (!modal || !title || !body) {
        if (type === 'privacy') {
          window.open('privacy.html', '_blank', 'noopener,noreferrer');
        } else {
          window.open('terms.html', '_blank', 'noopener,noreferrer');
        }
        return;
      }

      if (type === 'privacy') {
        title.innerHTML = '<i class="fa-solid fa-shield-halved" style="color:#3b82f6;margin-right:8px"></i>Privacy Policy';
        if (extLink) extLink.href = 'privacy.html';
        body.innerHTML = `
          <p class="legal-doc-updated">Last updated: 9 September 2026</p>
          <p class="legal-doc-intro">BCAPrime (&quot;we&quot;, &quot;our&quot;, &quot;the app&quot;) is a free study library for BCA students &mdash; notes and previous year question papers (PYQs), organised by college and semester. This policy explains what data we collect, why, and the choices you have. By using BCAPrime you agree to this policy.</p>
          <h3 class="legal-doc-h3">1. What we collect</h3>
          <ul class="legal-doc-ul">
            <li><strong>Account details</strong> &mdash; your email address, display name and profile photo (when you sign in with email/OTP or Google).</li>
            <li><strong>Uploaded content</strong> &mdash; notes/PYQ files you submit, plus the title, subject, semester, college and uploader name you attach to them.</li>
            <li><strong>Google Drive data</strong> &mdash; if you use &quot;Import from Google Drive&quot;, we request read-only access only to the file(s) you pick. We never read, list or store any other Drive files.</li>
            <li><strong>Analytics</strong> &mdash; anonymous usage events (searches, views/downloads counts, device type) to improve the app.</li>
            <li><strong>Local data</strong> &mdash; preferences (theme, college, semester, saved items) stored in your browser only.</li>
          </ul>
          <h3 class="legal-doc-h3">2. How we use your data</h3>
          <ul class="legal-doc-ul">
            <li>To operate the library: show approved resources, counts, and your &quot;My uploads&quot; status.</li>
            <li>To verify accounts and send notification emails.</li>
            <li>To moderate uploads: submissions go to admins for review before becoming public.</li>
            <li>To keep the platform safe and prevent abuse.</li>
          </ul>
          <p class="legal-doc-highlight">We <strong>never sell</strong> your personal data.</p>
          <h3 class="legal-doc-h3">3. Third-party services</h3>
          <ul class="legal-doc-ul">
            <li><strong>Supabase</strong> &mdash; database and file storage.</li>
            <li><strong>Firebase / Google</strong> &mdash; authentication and Drive file picker.</li>
            <li><strong>Vercel & Resend</strong> &mdash; hosting and transactional emails.</li>
          </ul>
          <h3 class="legal-doc-h3">4. Content you upload</h3>
          <p>Uploads are held privately for admin review. After approval they become publicly viewable and downloadable by all BCAPrime users, credited with your uploader name.</p>
          <h3 class="legal-doc-h3">5. Contact & Data Deletion</h3>
          <p>You can request deletion of your account or uploaded files anytime by emailing <strong>openmailon@gmail.com</strong>.</p>
        `;
      } else {
        title.innerHTML = '<i class="fa-solid fa-file-contract" style="color:#22c55e;margin-right:8px"></i>Terms of Service';
        if (extLink) extLink.href = 'terms.html';
        body.innerHTML = `
          <p class="legal-doc-updated">Last updated: 9 September 2026</p>
          <p class="legal-doc-intro">Welcome to BCAPrime &mdash; a free, community-driven study library for BCA students. By accessing or using the app you agree to these Terms. If you do not agree, please do not use the app.</p>
          <h3 class="legal-doc-h3">1. What BCAPrime is</h3>
          <p>BCAPrime lets students discover, read and download study material (notes and previous year question papers) shared by the community, and share their own material with others. We provide the platform; content comes from users like you.</p>
          <h3 class="legal-doc-h3">2. Your account</h3>
          <ul class="legal-doc-ul">
            <li>You are responsible for the activity on your account and for keeping your credentials safe.</li>
            <li>Do not impersonate others or provide false information.</li>
            <li>We may suspend accounts that violate these Terms or abuse the platform.</li>
          </ul>
          <h3 class="legal-doc-h3">3. Uploading content</h3>
          <ul class="legal-doc-ul">
            <li>Only upload material <strong>you have the right to share</strong> &mdash; your own notes, documents you are permitted to distribute, or non-copyrighted material.</li>
            <li>All uploads go through admin review and are only published after approval.</li>
            <li>You keep ownership of what you upload, but grant BCAPrime a licence to host, display and distribute it on the platform.</li>
          </ul>
          <h3 class="legal-doc-h3">4. Acceptable use</h3>
          <ul class="legal-doc-ul">
            <li>Do not upload illegal, harmful, abusive, misleading or explicit content.</li>
            <li>Do not upload malware or attempt to break, overload or reverse-engineer the app.</li>
            <li>Do not scrape, spam or misuse the service or other users.</li>
          </ul>
          <h3 class="legal-doc-h3">5. Copyright (DMCA)</h3>
          <p>If you believe content on BCAPrime infringes your copyright, contact <strong>openmailon@gmail.com</strong> with the details. Verified complaints are removed promptly.</p>
          <h3 class="legal-doc-h3">6. Availability & Changes</h3>
          <p>The service is provided &quot;as is&quot; &mdash; we do not guarantee uninterrupted availability. We may update features or these Terms from time to time.</p>
        `;
      }

      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      window.bcaOverlay?.push('legalModal', () => closeLegalModal());
      body.scrollTop = 0;
    }

    function closeLegalModal() {
      triggerAuthHaptic(8);
      const modal = $('legalModal');
      if (modal) {
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');
      }
      window.bcaOverlay?.remove('legalModal');
    }

    function openPrivacyPolicy(e){
      openLegalModal('privacy', e);
    }
    function openTermsOfService(e){
      openLegalModal('terms', e);
    }
    function openOpenSource(){
      window.open('https://github.com/Duwebs/BCAprime','_blank','noopener,noreferrer');
    }

    window.openLegalModal = openLegalModal;
    window.closeLegalModal = closeLegalModal;

    window.openSettingsSheet=openSettingsSheet;
    window.closeSettingsSheet=closeSettingsSheet;
    window.openNotifySettingsSheet=openNotifySettingsSheet;
    window.closeNotifySettingsSheet=closeNotifySettingsSheet;
    window.toggleNotificationPref=toggleNotificationPref;
    window.openAboutModal=openAboutModal;
    window.closeAboutModal=closeAboutModal;
    window.openRatingModal=openRatingModal;
    window.closeRatingModal=closeRatingModal;
    window.handleRatingBack=handleRatingBack;
    window.selectRatingStar=selectRatingStar;
    window.continueToTrustpilot=continueToTrustpilot;
    window.submitRatingToFeedback=submitRatingToFeedback;
    window.rateApp=rateApp;
    window.shareApp=shareApp;
    window.openPrivacyPolicy=openPrivacyPolicy;
    window.openTermsOfService=openTermsOfService;
    window.openOpenSource=openOpenSource;
    window.openFeedback=openFeedback;
    function changeAvatar(input){const f=input.files&&input.files[0];if(!f)return;if(!/^image\//.test(f.type)){toast('Please choose an image file');input.value='';return}if(f.size>2*1024*1024){toast('Pick an image under 2 MB');input.value='';return}const reader=new FileReader();reader.onload=async()=>{const avatar=reader.result;setCachedAvatar(avatar);if(accountSession)accountSession.photoURL=avatar;renderAvatar();applyContributorProfileLive(accountUid(),{uid:accountUid(),name:contributorNameFor(accountUid(),getUserName(accountSession)),username:getCurrentUsername(),avatar_url:avatar});if(accountUid()&&supabaseClient){const {error}=await supabaseClient.from('user_profiles').upsert({uid:accountUid(),avatar_url:avatar,updated_at:new Date().toISOString()},{onConflict:'uid'});if(error)toast('Photo updated here, but could not sync yet');else toast('Profile photo updated on all your uploads ✓')}else toast('Profile photo updated')};reader.readAsDataURL(f);input.value=''}

    function openEditProfileModal(){
      if(!accountSession){toast('Login to edit your profile');return}
      const modal=$('editProfileModal');if(!modal)return;
      const avImg=$('editProfileAvatarImg');if(avImg)avImg.src=getAvatar();
      const nameInput=$('editDisplayNameInput');
      if(nameInput){
        const currName=getUserName(accountSession)||'';
        nameInput.value=(currName==='there')?'':currName;
      }
      modal.classList.add('open');
      window.bcaOverlay?.push('editProfileModal', () => closeEditProfileModal());
    }
    function closeEditProfileModal(){
      const m=$('editProfileModal');if(m)m.classList.remove('open');
      window.bcaOverlay?.remove('editProfileModal');
    }
    function changeAvatarFromModal(input){
      const f=input&&input.files&&input.files[0];if(!f)return;
      if(!/^image\//.test(f.type)){toast('Please choose an image file');input.value='';return}
      if(f.size>2*1024*1024){toast('Pick an image under 2 MB');input.value='';return}
      const reader=new FileReader();
      reader.onload=async()=>{
        const avatar=reader.result;
        const preview=$('editProfileAvatarImg');if(preview)preview.src=avatar;
        setCachedAvatar(avatar);
        if(accountSession)accountSession.photoURL=avatar;
        renderAvatar();
        applyContributorProfileLive(accountUid(),{uid:accountUid(),name:contributorNameFor(accountUid(),getUserName(accountSession)),username:getCurrentUsername(),avatar_url:avatar});
        if(accountUid()&&supabaseClient){
          try{await supabaseClient.from('user_profiles').upsert({uid:accountUid(),avatar_url:avatar,updated_at:new Date().toISOString()},{onConflict:'uid'})}catch(e){}
        }
        toast('Profile photo updated ✓');
      };
      reader.readAsDataURL(f);input.value='';
    }
    async function submitEditProfile(event){
      event.preventDefault();
      if(!accountSession){toast('Please log in');return}
      const nameInput=$('editDisplayNameInput');
      const saveBtn=$('editProfileSaveBtn');
      if(!nameInput)return;
      const name=nameInput.value.trim().replace(/\s+/g,' ');
      if(name.length<2||name.length>40){toast('Name must be 2–40 characters');nameInput.focus();return}
      if(saveBtn){saveBtn.disabled=true;saveBtn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Saving…'}
      try{
        if(typeof accountSession.updateProfile==='function'){
          await accountSession.updateProfile({displayName:name});
        }
        if(supabaseClient&&accountUid()){
          const payload={uid:accountUid(),name:name,updated_at:new Date().toISOString()};
          await supabaseClient.from('user_profiles').upsert(payload,{onConflict:'uid'});
        }
        applyContributorProfileLive(accountUid(),{uid:accountUid(),name:name,username:getCurrentUsername(),avatar_url:contributorAvatarFor(accountUid(),getAvatar())});
        renderAvatar();renderGreeting();render();
        closeEditProfileModal();
        toast('Profile updated successfully ✓');
      }catch(error){
        console.error('Update profile error:',error);
        toast('Could not update profile right now');
      }finally{
        if(saveBtn){saveBtn.disabled=false;saveBtn.innerHTML='<i class="fa-solid fa-check"></i> Save Changes'}
      }
    }
    window.openEditProfileModal=openEditProfileModal;
    window.closeEditProfileModal=closeEditProfileModal;
    window.changeAvatarFromModal=changeAvatarFromModal;
    window.submitEditProfile=submitEditProfile;

    function syncProfileNameField(){
      const row=$('profileNameRow');if(row)row.hidden=true;
    }
    async function saveDisplayName(){
      openEditProfileModal();
    }

    function toggleProfileCard(event){if(event)event.stopPropagation();const pop=$('profilePop');if(!pop)return;const willShow=pop.hidden;if(willShow){const av=$('popAvatar');if(av)av.src=getAvatar();const n=$('popName');if(n)n.textContent=accountSession?getUserName(accountSession):'Guest';const m=$('popMail');if(m)m.textContent=accountSession&&accountSession.email?accountSession.email:'Browsing as guest';const c=$('popCollege');if(c)c.textContent=(colleges.find(cc=>cc[0]===state.college)||colleges[0])[1];const profSem=state.profileSemester||getProfileSemester();const s=$('popSem');if(s)s.textContent=profSem?('Semester '+profSem):'All semesters';}const lo=$('popLogoutBtn');if(lo)lo.hidden=!accountSession;const lb=$('popLoginBtn');if(lb)lb.hidden=!!accountSession;const sc=$('popScanBtn');if(sc)sc.hidden=isGuestMode();pop.hidden=!willShow}
    function hideProfileCard(){const pop=$('profilePop');if(pop&&!pop.hidden)pop.hidden=true}
    async function logoutFromPop(){hideProfileCard();openLogoutConfirm()}
    function renderColleges(query=''){const q=query.toLowerCase();const ranked=[...colleges].filter(c=>c[0]!=='all').sort((a,b)=>{if(a[0]==='avviare')return -1;if(b[0]==='avviare')return 1;return a[1].localeCompare(b[1])});$('collegeList').innerHTML=ranked.filter(c=>c[1].toLowerCase().includes(q)).map(c=>`<button class="college-option bca-pressable ${state.college===c[0]?'selected':''}" onclick="selectCollege('${c[0]}')">${renderCollegeLogoBadge(c[0],c[1],{className:'college-option-badge'})}<span style="flex:1;min-width:0;text-align:left"><b>${escHtml(c[1])}</b><small>BCA resources</small></span><i class="fa-solid ${state.college===c[0]?'fa-circle-check':'fa-chevron-right'}"></i></button>`).join('');if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){$('collegeList').querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));}}
    function selectCollege(id){state.college=id;localStorage.setItem('bca-college',id);if($('collegeLabel'))$('collegeLabel').textContent=(colleges.find(c=>c[0]===id)||['',id])[1];closeModals();renderSubjectFilter();render();saveProfileToAccount()}
    async function submitCustomCollegeWorkflow(name) {
      const cleanName = String(name || '').trim();
      if (!isValidCollegeName(cleanName)) return null;
      const slugId = 'custom-' + ((typeof window !== 'undefined' && window.BCA_COLLEGES_MODULE) ? window.BCA_COLLEGES_MODULE.slugifyCollege(cleanName) : cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
      const college = [slugId, cleanName];

      // 1. Immediately cache in local storage & memory so user is never blocked
      try {
        const existing = JSON.parse(localStorage.getItem('bca-custom-colleges') || '[]');
        if (!existing.some(c => Array.isArray(c) && c[1].toLowerCase() === cleanName.toLowerCase())) {
          existing.push(college);
          localStorage.setItem('bca-custom-colleges', JSON.stringify(existing));
        }
      } catch (_e) {}

      syncGlobalCollegesList();

      // 2. Insert into Supabase custom_colleges table as 'pending'
      const uploaderUid = accountUid() || '';
      const uploaderName = (accountSession && (accountSession.displayName || accountSession.username)) || localStorage.getItem('bca-username') || 'A student';
      const isValidUuid = (uid) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(uid || ''));
      const submittedBy = isValidUuid(uploaderUid) ? uploaderUid : null;

      if (supabaseClient) {
        try {
          const insertPayload = {
            name: cleanName,
            submitted_by: submittedBy,
            submitted_by_name: uploaderName,
            status: 'pending'
          };
          const { error } = await supabaseClient.from('custom_colleges').insert(insertPayload);
          if (error) {
            console.warn('[BCAPrime] custom_colleges client insert note:', error.message || error);
          }
        } catch (_e) {
          console.warn('[BCAPrime] custom_colleges insert exception:', _e);
        }
      }

      // 3. Trigger instant Telegram notification to BCAPrime Admin Bot
      try {
        const username = (accountSession && (accountSession.username || accountSession.displayName)) || localStorage.getItem('bca-username') || 'Student';
        sendAdminTelegramAlert('college_request', {
          name: cleanName,
          submitted_by: submittedBy,
          submitted_by_name: username
        });
      } catch (_e) {}

      return college;
    }

    async function useCustomCollege(){
      const input=$('collegeCustom');
      const name=input?input.value.trim():'';
      if(!name){if(input)input.focus();return}
      const college=await submitCustomCollegeWorkflow(name);
      if(input)input.value='';
      if(college)selectCollege(college[0]);
    }
    let uploadFiles=[]; /* client-side managed File list (enables reorder/delete) */
    function showFile(input){
      refreshUploadFiles(input&&input.files?input.files:null);
    }
    /* Rebuild uploadFiles from a FileList (or null to clear), then re-render UI */
    function refreshUploadFiles(fileList){
      if(!fileList||!fileList.length){uploadFiles=[];$('fileName').textContent='Choose files or drag & drop — PDF, DOCX, PPTX, images';$('uploadFileBadges').hidden=true;renderPhotoGrid();return}
      const files=Array.from(fileList);
      const ALLOWED_EXTS = /\.(pdf|docx?|pptx?|jpe?g|png|webp|heic)$/i;
      const MAX_BATCH_BYTES=15*1024*1024;
      let totalSize=0;
      for(let i=0;i<files.length;i++){
        if(!ALLOWED_EXTS.test(files[i].name)){
          toast('Disallowed file: "'+escHtml(files[i].name)+'". Only PDF, Word, PowerPoint, and photo files are permitted.');
          return;
        }
        totalSize+=files[i].size;
      }
      if(totalSize>MAX_BATCH_BYTES){toast('Total batch too large ('+Math.round(totalSize/1024/1024)+'MB). Max 15MB per upload.');return}
      uploadFiles=files;
      let imgCount=0,docCount=0,otherCount=0;
      for(let i=0;i<files.length;i++){const n=files[i].name.toLowerCase();if(/\.(jpe?g|png|webp|heic)$/i.test(n))imgCount++;else if(/\.(pdf|docx?|pptx?)$/i.test(n))docCount++;else otherCount++}
      if(files.length===1){$('fileName').textContent=files[0].name}else{$('fileName').textContent=files.length+' files selected'}
      const badgesEl=$('uploadFileBadges');badgesEl.innerHTML='';badgesEl.hidden=false;
      if(imgCount>0)badgesEl.innerHTML+='<span class="upload-badge img"><i class="fa-solid fa-image"></i>📸 '+imgCount+' Photo'+(imgCount>1?'s':'')+' selected <span class="upt">→</span> Will be auto-merged into 1 clean PDF</span>';
      if(docCount>0)badgesEl.innerHTML+='<span class="upload-badge doc"><i class="fa-solid fa-file-lines"></i>'+docCount+' Document'+(docCount>1?'s':'')+'</span>';
      if(otherCount>0)badgesEl.innerHTML+='<span class="upload-badge other"><i class="fa-solid fa-file-zipper"></i>'+otherCount+' file'+(otherCount>1?'s':'')+'</span>';
      renderPhotoGrid();
    }
    /* Thumbnail grid of selected photos with reorder (page order) + delete */
    function renderPhotoGrid(){
      const wrap=$('uploadPhotoWrap');if(!wrap)return;
      const imgs=uploadFiles.filter(f=>window.isImageFile?window.isImageFile(f):/\.(jpe?g|png|webp|heic)$/i.test(f.name.toLowerCase()));
      if(!imgs.length){wrap.hidden=true;wrap.innerHTML='';return}
      wrap.hidden=false;
      const header='<div class="photo-grid-head"><span>📸 '+imgs.length+' photo'+(imgs.length>1?'s':'')+'</span><small>Reorder so Page 1, 2, 3 stays in order</small></div>';
      const cards=imgs.map((f,idx)=>`
        <div class="photo-card" data-idx="${idx}">
          <div class="photo-thumb"><img alt="photo ${idx+1}" data-fileidx="${uploadFiles.indexOf(f)}"></div>
          <span class="photo-num">${idx+1}</span>
          <div class="photo-actions">
            <button type="button" class="photo-btn" title="Move up" onclick="moveUploadPhoto(${idx},-1)" ${idx===0?'disabled':''}>&#9650;</button>
            <button type="button" class="photo-btn" title="Move down" onclick="moveUploadPhoto(${idx},1)" ${idx===imgs.length-1?'disabled':''}>&#9660;</button>
            <button type="button" class="photo-btn del" title="Remove" onclick="removeUploadPhoto(${idx})">&times;</button>
          </div>
        </div>`).join('');
      wrap.innerHTML=header+'<div class="photo-grid">'+cards+'</div>';
      /* lazy fill thumbnails */
      imgs.forEach((f,idx)=>{
        const fileIdx=uploadFiles.indexOf(f);
        const imgEl=wrap.querySelector('img[data-fileidx="'+fileIdx+'"]');
        if(imgEl){
          const url=URL.createObjectURL(f);
          imgEl.onload=()=>{try{URL.revokeObjectURL(url)}catch(e){}};
          imgEl.onerror=()=>{imgEl.onerror=null;imgEl.outerHTML='<div class="photo-thumb ph-fallback"><i class="fa-solid fa-image"></i></div>';try{URL.revokeObjectURL(url)}catch(e){}};
          imgEl.src=url;
        }
      });
    }
    function removeUploadPhoto(idx){
      const imgs=uploadFiles.filter(f=>window.isImageFile?window.isImageFile(f):/\.(jpe?g|png|webp|heic)$/i.test(f.name.toLowerCase()));
      const f=imgs[idx];if(!f)return;
      uploadFiles=uploadFiles.filter(x=>x!==f);
      refreshUploadFiles(uploadFiles);
    }
    function moveUploadPhoto(idx,dir){
      const imgs=uploadFiles.filter(f=>window.isImageFile?window.isImageFile(f):/\.(jpe?g|png|webp|heic)$/i.test(f.name.toLowerCase()));
      const to=idx+dir;
      if(!imgs[idx]||to<0||to>=imgs.length)return;
      const ordered=uploadFiles.slice();
      const srcIdxs=imgs.map(f=>ordered.indexOf(f));
      const a=srcIdxs[idx],b=srcIdxs[to];
      const tmp=ordered[a];ordered[a]=ordered[b];ordered[b]=tmp;
      uploadFiles=ordered;
      renderPhotoGrid();
    }
    function clearUploadFiles(){
      refreshUploadFiles(null);
      const input=document.getElementById('file');if(input)input.value='';
    }
    /* Expose for inline onclick handlers in the photo grid */
    window.removeUploadPhoto=removeUploadPhoto;
    window.moveUploadPhoto=moveUploadPhoto;
    window.clearUploadFiles=clearUploadFiles;
    /* ---- Google Drive import (Picker API + drive.readonly OAuth) ----
       User apni Drive se notes/PYQ select karta hai; file bytes Drive API
       se fetch hoti hain aur existing upload batch (uploadFiles) mein add
       ho jaati hain — uske baad normal submit flow (pending approval) chalta hai. */
    const DRIVE_MIME_TYPES='application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation';
    let driveTokenClient=null,driveAccessToken='',drivePickerLoaded=false;
    function loadScriptOnce(src){
      return new Promise((resolve,reject)=>{
        const ex=document.querySelector('script[src="'+src+'"]');
        if(ex){if(ex.dataset.loaded==='1')resolve();else ex.addEventListener('load',()=>resolve(),{once:true});return}
        const s=document.createElement('script');s.src=src;s.async=true;
        s.onload=()=>{s.dataset.loaded='1';resolve()};
        s.onerror=()=>reject(new Error('Could not load '+src));
        document.head.appendChild(s);
      });
    }
    async function openDrivePicker(){
      const clientId=(typeof GOOGLE_CLIENT_ID!=='undefined')?GOOGLE_CLIENT_ID:'';
      const apiKey=(typeof GOOGLE_API_KEY!=='undefined')?GOOGLE_API_KEY:'';
      if(!clientId||!apiKey){toast('Drive import abhi configured nahi hai — supabase-config.js mein GOOGLE_CLIENT_ID & GOOGLE_API_KEY bharo');return}
      try{
        toast('Connecting to Google Drive…');
        await loadScriptOnce('https://apis.google.com/js/api.js');
        if(!drivePickerLoaded){
          await new Promise((resolve,reject)=>{gapi.load('picker',{callback:resolve,onerror:reject})});
          drivePickerLoaded=true;
        }
        if(!driveTokenClient){
          await loadScriptOnce('https://accounts.google.com/gsi/client');
          driveTokenClient=google.accounts.oauth2.initTokenClient({
            client_id:clientId,
            scope:'https://www.googleapis.com/auth/drive.readonly',
            callback:function(resp){
              if(resp&&resp.error){toast('Google Drive permission denied ('+resp.error+')');return}
              driveAccessToken=resp.access_token;
              showDrivePicker(apiKey);
            }
          });
        }
        /* prompt:'' = repeated opens silently reuse the granted consent */
        driveTokenClient.requestAccessToken({prompt:''});
      }catch(e){
        console.error('[BCAPrime] Drive picker error:',e);
        toast('Google Drive import could not start. Check your connection.');
      }
    }
    function showDrivePicker(apiKey){
      const docsView=new google.picker.DocsView()
        .setMimeTypes(DRIVE_MIME_TYPES)
        .setIncludeFolders(true);
      new google.picker.PickerBuilder()
        .addView(docsView)
        .addView(new google.picker.DocsUploadView())
        .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
        .setOAuthToken(driveAccessToken)
        .setDeveloperKey(apiKey)
        .setTitle('Import notes/PYQ from your Drive')
        .setCallback(onDrivePicked)
        .build().setVisible(true);
    }
    window.openDrivePicker=openDrivePicker;
    async function onDrivePicked(data){
      if(!data||data.action!==google.picker.Action.PICKED||!data.docs||!data.docs.length)return;
      let imported=0;
      showUploadProgress(true,'Importing from Google Drive…',10);
      try{
        for(const doc of data.docs){
          try{
            if(doc.mimeType&&doc.mimeType.indexOf('application/vnd.google-apps')===0){
              toast(doc.name+' is a Google Docs file — Drive se PDF/DOCX export karke import karo');
              continue;
            }
            showUploadProgress(true,'Importing '+doc.name+'…',40);
            const res=await fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(doc.id)+'?alt=media',{
              headers:{'Authorization':'Bearer '+driveAccessToken}
            });
            if(!res.ok)throw new Error('Drive fetch failed (HTTP '+res.status+') — file permission check karo');
            const blob=await res.blob();
            const file=new File([blob],doc.name||'drive-file',{type:doc.mimeType||blob.type||'application/octet-stream'});
            if(addFilesToUploadBatch([file]))imported++;
          }catch(fileErr){
            console.error('[BCAPrime] Drive file import failed:',doc.name,fileErr);
            toast((doc.name||'File')+' import nahi hui: '+fileErr.message);
          }
        }
      }finally{
        showUploadProgress(false,'',0);
        toast(imported?('Imported '+imported+' file'+(imported>1?'s':'')+' from Drive ✅'):'No files imported');
      }
    }
    /* Merge Drive files into the existing client-managed upload batch with the
       same 15MB guard + badge/photo-grid rendering used by refreshUploadFiles */
    function addFilesToUploadBatch(newFiles){
      const MAX=15*1024*1024;
      const existing=uploadFiles.slice();
      let total=existing.reduce((s,f)=>s+f.size,0);
      let addedCount=0;
      for(const f of newFiles){
        if(total+f.size>MAX){toast(f.name+' skipped — 15MB batch limit');continue}
        existing.push(f);total+=f.size;addedCount++;
      }
      if(!addedCount)return false;
      uploadFiles=existing;
      let imgCount=0,docCount=0,otherCount=0;
      for(const f of uploadFiles){const n=f.name.toLowerCase();if(/\.(jpe?g|png|webp|heic)$/i.test(n))imgCount++;else if(/\.(pdf|docx?|pptx?)$/i.test(n))docCount++;else otherCount++}
      if(uploadFiles.length===1){$('fileName').textContent=uploadFiles[0].name}else{$('fileName').textContent=uploadFiles.length+' files selected'}
      const badgesEl=$('uploadFileBadges');badgesEl.innerHTML='';badgesEl.hidden=false;
      if(imgCount>0)badgesEl.innerHTML+='<span class="upload-badge img"><i class="fa-solid fa-image"></i>📸 '+imgCount+' Photo'+(imgCount>1?'s':'')+' selected <span class="upt">→</span> Will be auto-merged into 1 clean PDF</span>';
      if(docCount>0)badgesEl.innerHTML+='<span class="upload-badge doc"><i class="fa-solid fa-file-lines"></i>'+docCount+' Document'+(docCount>1?'s':'')+'</span>';
      if(otherCount>0)badgesEl.innerHTML+='<span class="upload-badge other"><i class="fa-solid fa-file-zipper"></i>'+otherCount+' file'+(otherCount>1?'s':'')+'</span>';
      renderPhotoGrid();
      return true;
    }
    /* ---- Drag & drop support for the upload dropzone ---- */
    function bindUploadDropzone(){
      const box=document.getElementById('fileBox');
      if(!box)return;
      ['dragenter','dragover'].forEach(ev=>box.addEventListener(ev,function(e){e.preventDefault();e.stopPropagation();box.classList.add('drag-over')}));
      ['dragleave','dragend','mouseout'].forEach(ev=>box.addEventListener(ev,function(e){e.preventDefault?e.preventDefault():0;box.classList.remove('drag-over')}));
      box.addEventListener('drop',function(e){
        e.preventDefault();e.stopPropagation();box.classList.remove('drag-over');
        const files=e.dataTransfer&&e.dataTransfer.files;
        if(files&&files.length){showFile({files:files})}
        else{toast('That doesn\'t look like a file — drag a PDF/photo here')}
      });
    }
    async function previewResource(id){
      if(!id)return;
      const cleanId=String(id).replace(/^#resource-/,'').trim();
      let resource=resources.find(item=>(item.dbId!=null&&String(item.dbId)===cleanId)||(item.id!=null&&String(item.id)===cleanId)||item.title===id||item.title===cleanId||item.title.replace(/\W/g,'')===cleanId||item.title.replace(/\W/g,'').toLowerCase()===cleanId.toLowerCase());
      if(!resource&&/^\d+$/.test(cleanId)&&typeof supabaseClient!=='undefined'&&supabaseClient){
        try{
          const {data:row}=await supabaseClient.from('resources').select('*').eq('id',Number(cleanId)).maybeSingle();
          if(row&&row.id){
            resource={dbId:row.id,title:row.title,type:row.type,sem:row.semester,year:row.year,subject:row.subject,college:row.college,fileName:row.file_name,fileUrl:row.file_url,downloads:row.downloads||0,upvotes:row.upvotes||0,status:row.status,uploaderUid:row.user_id||'',uploader:row.uploader_name||''};
          }
        }catch(_e){}
      }
      if(!resource){
        const searchInput=document.getElementById('search');
        if(searchInput){
          searchInput.value=cleanId;
          if(typeof window.searchResources==='function')window.searchResources(cleanId);
          searchInput.scrollIntoView({behavior:'smooth'});
        }
        return;
      }
      const src=resource.fileUrl||resource.fileData;if(!src){toast('Preview not available for this demo item');return}
      /* Guest reading unlimited + signed URL (private bucket) */
      if(!consumeGuestPreview(resource))return;
      ensureFileAvailable(resource,'preview').then(async ok=>{
        if(!ok)return;
        const signed=await fetchSignedUrl(resource,'preview');
        if(!signed&&isRemoteFile(src)){toast('Could not preview this file right now.');return}
        showPreview(signed?{...resource,fileUrl:signed}:resource);
      });
    }
    window.previewResource = previewResource;
    function showPreview(resource){const src=resource.fileUrl||resource.fileData;
      window.currentPreviewResource = resource;
      $('previewTitle').textContent=resource.title;
      const kindLabel=resource.type==='pyq'?'Previous year paper':'Notes';
      $('previewMeta').textContent=`${kindLabel} · Semester ${resource.sem}${resource.fileName?' · '+resource.fileName:''}`;
      const body=$('previewBody');body.innerHTML='';body.classList.remove('secure-body');
      const lower=((resource.fileName||'')+' '+src.split('?')[0].split('#')[0]).toLowerCase();
      const isDocx=/\.docx(\?|$)/.test(lower);
      const isPptx=/\.pptx(\?|$)/.test(lower);
      const isOffice=isDocx||isPptx;
      if(src.startsWith('data:image')||/\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/.test(lower)){
        /* Image -> canvas draw (raw src DOM me nahi, right-click/drag blocked) */
        body.classList.add('secure-body');
        renderSecureImage(body,src);
      }else if(src.startsWith('data:application/pdf')||/\.pdf(\?|$)/.test(lower)){
        /* PDF -> CANVAS pages (no iframe, extension scrapers ke liye kuch nahi) */
        body.classList.add('secure-body');
        renderSecurePdf(body,src,{maxPages:5,baseScale:1.1});
      }else if(isOffice&&!src.startsWith('data:')){
        /* Office docs: embed via Google Docs Viewer */
        const gurl='https://docs.google.com/gview?url='+encodeURIComponent(src)+'&embedded=true';
        const frame=document.createElement('iframe');frame.className='preview-embed';frame.src=gurl;frame.setAttribute('title',resource.title);frame.style.minHeight='500px';body.appendChild(frame);
      }else{
        body.innerHTML='<div class="preview-fallback"><i class="fa-solid fa-file-circle-question"></i><strong>Inline preview is not available for this format</strong><small>This file opens only in the secure in-app reader.</small></div>';
      }
      const _pol=$('previewOpenLink');if(_pol){try{_pol.removeAttribute('href')}catch(e){}}
      trackEvent('view',{title:resource.title,type:resource.type,subject:resource.subject,sem:resource.sem});
      trackEvent('note_read',{title:resource.title,type:resource.type,subject:resource.subject,sem:resource.sem});
      bumpView(rcId(resource.title));
      $('previewModal').classList.add('open');
      enableSecureGuards();
    }
    function createLocalUploadRecord(file, upload){return {title:upload.title,type:upload.type,sem:upload.sem,year:upload.year,subject:upload.subject,college:upload.college,uploader:upload.uploader||'Anonymous',date:'Just now',downloads:0,fileName:file.name,fileData:upload.fileData||'',status:upload.status||'pending'}}
    async function uploadResourceToSupabase(file, upload){
      if(!supabaseClient){throw new Error('Supabase client is not available');}
      const safeTitle=(upload.title||'resource').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'') || 'resource';
      const filePath=`${upload.type}/${upload.sem}/${Date.now()}-${safeTitle}-${file.name.replace(/\s+/g,'-')}`;
      const {data:storageData,error:storageError}=await supabaseClient.storage.from('resources').upload(filePath,file,{cacheControl:'3600',upsert:false,contentType:file.type || 'application/octet-stream'});
      if(storageError) throw storageError;
      const {data:publicData}=supabaseClient.storage.from('resources').getPublicUrl(storageData.path);
      const row={title:upload.title,type:upload.type,subject:upload.subject,college:upload.college,semester:upload.sem,year:upload.year,file_name:file.name,file_url:publicData.publicUrl,status:'pending',downloads:0,uploader_email:upload.uploaderEmail||'',uploader_name:upload.uploader||'',uploader_uid:upload.uploaderUid||accountUid()||''};
      const {error:insertError}=await supabaseClient.from('resources').insert(row);
      if(insertError) throw insertError;
      // Fire-and-forget: BCAPrime Admin Telegram Bot alert
      try {
        sendAdminTelegramAlert('resource_upload', {
          title: upload.title,
          type: upload.type,
          subject: upload.subject,
          semester: upload.sem,
          college: upload.college,
          uploader: upload.uploader || 'Anonymous Student'
        });
      } catch (_e) {}
      return {...row,title:row.title,type:row.type,sem:row.semester,fileUrl:row.file_url,downloads:0,status:row.status,fileName:file.name,subject:row.subject,college:row.college,uploader:row.uploader_name||'',uploaderUid:row.uploader_uid||'',uploaderAvatar:contributorAvatarFor(row.uploader_uid||'','')};
    }
    function getUploaderEmail(){return accountSession&&accountSession.email?accountSession.email:''}
    /* ---- Duplicate upload guard ----
       Same title + semester + college combination pehle se ho (pending ya
       approved) to naya upload rok deta hai. */
    async function findExistingUpload(payload){
      if(!supabaseClient)return null;
      try{
        const {data,error}=await supabaseClient.from('resources')
          .select('id,title,status')
          .eq('title',payload.title)
          .eq('semester',payload.sem)
          .eq('college',payload.college)
          .limit(1);
        if(error)return null;
        return data&&data.length?data[0]:null;
      }catch(error){return null}
    }
    function isLocalDuplicate(payload){
      const uploads=JSON.parse(localStorage.getItem('bca-uploads')||'[]');
      return uploads.some(item=>
        normSubject(item.title)===normSubject(payload.title)&&
        Number(item.sem)===payload.sem&&
        item.college===payload.college&&
        (item.status||'pending')!=='rejected'
      );
    }
    async function loadMyUploads(){
      try{
        const uid=accountUid();const email=getUploaderEmail();
        if(!supabaseClient||(!uid&&!email))return[];
        const columns='id,title,type,status,semester,file_name,created_at,downloads';
        /* uid-first: live link hone par email badalne se uploads gayab nahi hote */
        if(uid){
          const byUid=await supabaseClient.from('resources').select(columns).eq('uploader_uid',uid).order('created_at',{ascending:false});
          if(!byUid.error&&(byUid.data||[]).length)return byUid.data;
        }
        if(!email)return[];
        const {data,error}=await supabaseClient.from('resources').select(columns).eq('uploader_email',email).order('created_at',{ascending:false});
        if(error)return[];
        return data||[];
      }catch(error){return[]}
    }
    async function renderMyUploads(){
      const listEl=$('myUploadsList');const summaryEl=$('myUploadsSummary');if(!listEl)return;
      if(!accountUid()&&!getUploaderEmail()){
        if(summaryEl) summaryEl.textContent='';
        if($('profileUploads')) $('profileUploads').textContent='0';
        if($('profileUploadsSub')) $('profileUploadsSub').textContent='0 live · 0 in review';
        listEl.innerHTML=`<div class="profile-empty-state">
          <div class="profile-empty-icon"><i class="fa-solid fa-cloud-arrow-up"></i></div>
          <h4>Track your uploads</h4>
          <p>Login to track your uploaded study material and review status.</p>
          <button class="primary empty-action-btn bca-pressable" type="button" onclick="closeMyUploadsSheet();openSignUpPage('Sign in to track your uploaded study material.')"><i class="fa-solid fa-arrow-right"></i> Sign in to view</button>
        </div>`;
        return;
      }
      listEl.innerHTML=`<div class="profile-uploads-skel" style="display:grid;gap:7px">
        <div class="my-upload-item skel"><span class="sk-line" style="width:60%;height:14px;border-radius:4px"></span><span class="sk-line" style="width:30%;height:12px;border-radius:4px;margin-top:6px"></span></div>
        <div class="my-upload-item skel"><span class="sk-line" style="width:75%;height:14px;border-radius:4px"></span><span class="sk-line" style="width:35%;height:12px;border-radius:4px;margin-top:6px"></span></div>
      </div>`;
      const items=await loadMyUploads();
      const pending=items.filter(item=>item.status==='pending').length;
      const approved=items.filter(item=>item.status==='approved').length;
      if(summaryEl) summaryEl.textContent=`${items.length} total · ${pending} in review · ${approved} live`;
      if($('profileUploads')) $('profileUploads').textContent=items.length;
      if($('profileUploadsSub')) $('profileUploadsSub').textContent=`${approved} live · ${pending} in review`;
      if(!items.length){
        listEl.innerHTML=`<div class="profile-empty-state">
          <div class="profile-empty-icon"><i class="fa-solid fa-cloud-arrow-up"></i></div>
          <h4>No uploads yet</h4>
          <p>Share your first notes or PYQ with your college students.</p>
          <button class="primary empty-action-btn bca-pressable" type="button" onclick="closeModals();openUpload()"><i class="fa-solid fa-plus"></i> Upload material</button>
        </div>`;
        return;
      }
      const labels={pending:'In review',approved:'Live',rejected:'Rejected',archived:'Archived'};
      listEl.innerHTML=items.map(item=>`<div class="my-upload-item"><div><strong>${String(item.title).replace(/[<>&"]/g,'')}</strong><small>Semester ${item.semester} · ${item.type==='pyq'?'PYQ':'Notes'} · ${new Date(item.created_at).toLocaleDateString()}</small></div><span class="my-upload-badge ${item.status}">${labels[item.status]||item.status}</span></div>`).join('');
    }
    function startLibrarySync(){
      if(!supabaseClient)return;
      /* Contributor profiles ka realtime: har user_profiles change par us
         uid wale saare resource cards live update ho jaate hain. */
      startContributorRealtime();
      try{
        const channel=supabaseClient.channel('student-app-live')
          .on('postgres_changes',{event:'*',schema:'public',table:'resources'},()=>loadCloudResources())
          .on('postgres_changes',{event:'*',schema:'public',table:'senior_requests'},()=>{try{loadSeniorRequests()}catch(e){}})
          .on('postgres_changes',{event:'*',schema:'public',table:'lost_found'},()=>{try{loadLostFound(true)}catch(e){}})
          .on('postgres_changes',{event:'*',schema:'public',table:'custom_colleges'},()=>{try{loadApprovedColleges()}catch(e){}});
        channel.subscribe();
      }catch(error){}
      setInterval(()=>{if(document.visibilityState==='visible'){loadCloudResources();try{loadSeniorRequests()}catch(e){}}},30000);
    }
    /* ---- Upload progress helpers ---- */
    function showUploadProgress(show,msg,pct){
      const wrap=$('uploadProgress');const fill=$('uploadProgressFill');const txt=$('uploadProgressText');
      if(wrap)wrap.hidden=!show;
      if(fill)fill.style.width=(pct||0)+'%';
      if(txt)txt.textContent=msg||'';
    }
    function hideUploadProgress(){showUploadProgress(false,'',0)}
    async function submitUpload(event){
      try{
      event.preventDefault();
      const form=event.target;
      /* Client-managed list is the source of truth (allows reorder/delete). Fall back to the native input. */
      const allFiles=uploadFiles.length?uploadFiles.slice():Array.from($('file').files||[]);
      if(!allFiles.length){
        if(typeof trackEvent==='function')trackEvent('material_upload','failed',{error_message:'No file selected'});
        toast('Choose a file first');return;
      }
      /* ---- 15MB batch size guard ---- */
      let totalSize=0;for(const f of allFiles)totalSize+=f.size;
      if(totalSize>15*1024*1024){
        if(typeof trackEvent==='function')trackEvent('material_upload','failed',{error_message:'Batch size exceeds 15MB limit',file_size:totalSize});
        toast('Total batch too large ('+Math.round(totalSize/1024/1024)+'MB). Max 15MB per upload.');return;
      }
      const title=form.querySelector('input[name="title"]').value.trim();
      const sem=Number(form.querySelector('select[name="semester"]').value);
      const type=form.querySelector('select[name="type"]').value.toLowerCase();
      const subjectSel=form.querySelector('select[name="subjectSelect"]');
      const vMsg=$('uploadValidationMsg');
      if(vMsg){vMsg.textContent='';vMsg.hidden=true;}
      if(!type||(type!=='notes'&&type!=='pyq')){
        if(vMsg){vMsg.textContent='Please select a resource type (Notes or PYQ).';vMsg.hidden=false;}
        toast('Please select Type first');
        return;
      }
      if(!subjectSel||!subjectSel.value){
        if(vMsg){vMsg.textContent='Please select a subject before publishing.';vMsg.hidden=false;}
        toast('Please select Subject first');
        return;
      }
      let subject=subjectSel.value!=='__other'?subjectSel.value:'';
      if(subjectSel.value==='__other'){
        const customInput=form.querySelector('input[name="customSubject"]');
        subject=customInput?customInput.value.trim():'';
        if(!subject){
          if(vMsg){vMsg.textContent='Please enter your subject name.';vMsg.hidden=false;}
          toast('Please enter your subject name');
          return;
        }
        addCustomSubject(sem,subject);
      }
      subject=subject||'Community upload';
      if(subject==='Community upload'){const linkInput=form.querySelector('input[name="link"]');if(linkInput&&linkInput.value.trim())subject=linkInput.value.trim();}
      const payload={title,type,sem,year:Math.ceil(sem/2),subject:subject || 'Community upload',college:state.college,status:'pending',uploaderUid:accountUid(),uploader:contributorNameFor(accountUid(),'')||(accountSession?getUserName(accountSession):'Anonymous'),uploaderEmail:accountSession&&accountSession.email?accountSession.email:''};
      if(typeof trackEvent==='function'){
        trackEvent('material_upload','attempt',{title,semester:sem,type,subject,file_count:allFiles.length,total_size:totalSize,college:state.college});
      }
      let existing=null;
      try{existing=await findExistingUpload(payload)}catch(error){}
      if(existing){toast('Duplicate! This material has already been uploaded ('+existing.status+')');return}
      if(isLocalDuplicate(payload)){toast('Duplicate! Ye material aapne pehle hi submit kiya hai — review mein hai');return}
      /* ---- Classify files: images vs other ---- */
      const classified=window.classifyUploadFiles?window.classifyUploadFiles(allFiles):{images:[],others:allFiles};
      const imageFiles=classified.images;
      const otherFiles=classified.others;
      /* ---- Helper: upload a single file and record ---- */
      async function uploadSingleFile(file,opts){
        const reader2=new FileReader();
        const fileData=await new Promise((res,rej)=>{reader2.onload=()=>res(reader2.result);reader2.onerror=rej;reader2.readAsDataURL(file)});
        const cloudUp=await uploadResourceToSupabase(file,{...payload,fileData,...(opts||{})});
        const rec={...cloudUp,title:cloudUp.title,type:cloudUp.type,sem:cloudUp.sem,year:cloudUp.year,subject:cloudUp.subject,college:cloudUp.college,date:'Just now',downloads:0,fileName:file.name,fileData:fileData,status:'pending',uploader:payload.uploader,uploaderUid:payload.uploaderUid||accountUid()||'',uploaderAvatar:contributorAvatarFor(payload.uploaderUid||accountUid(),'')};
        resources.unshift(rec);
        const uploads=JSON.parse(localStorage.getItem('bca-uploads')||'[]').filter(r=>r.type==='notes'||r.type==='pyq');
        uploads.unshift(rec);localStorage.setItem('bca-uploads',JSON.stringify(uploads));
        if(typeof trackEvent==='function'){
          trackEvent('material_upload','success',{title:rec.title,type:rec.type,subject:rec.subject,semester:rec.sem,file_name:file.name,file_url:rec.fileUrl,college:rec.college});
        }
        return rec;
      }
      showUploadProgress(true,'Preparing files…',0);
      const submitBtn=form.querySelector('button[type="submit"]');
      if(submitBtn)submitBtn.disabled=true;
      try{
        /* ---- If images present: auto-convert to single PDF ---- */
        if(imageFiles.length>0&&window.convertImagesToPdf){
          showUploadProgress(true,'Merging '+imageFiles.length+' photo'+(imageFiles.length>1?'s':'')+' into PDF…',5);
          let convResult;
          try{
            convResult=await window.convertImagesToPdf(imageFiles,(pct,msg)=>{showUploadProgress(true,msg,10+pct*0.5)},{subject:subject});
          }catch(convErr){
            console.error('[BCAPrime] Image conversion failed:',convErr);
            toast('Image conversion failed. Uploading images as-is…');
            for(const imgF of imageFiles){await uploadSingleFile(imgF)}
            convResult=null;
          }
          if(convResult&&convResult.blob){
            showUploadProgress(true,'Uploading notes to BCAPrime…',65);
            const convFile=new File([convResult.blob],convResult.filename,{type:'application/pdf'});
            await uploadSingleFile(convFile);
          }
        }
        /* ---- Upload non-image files ---- */
        if(otherFiles.length){
          showUploadProgress(true,'Uploading notes to BCAPrime…',80);
          for(const f of otherFiles){
            showUploadProgress(true,'Uploading '+f.name+'…',80);
            await uploadSingleFile(f);
          }
        }
        showUploadProgress(true,'Submitted successfully! Pending admin approval.',100);
        setTimeout(()=>{hideUploadProgress();closeModals();form.reset();clearUploadFiles();
          render();showUploadSuccess(type);renderMyUploads();
          if(pendingHelpRequest){fulfillJuniorRequest(pendingHelpRequest,'upload');pendingHelpRequest=null}
        },700);
      }catch(error){
        console.error('[BCAPrime] Upload error:',error);
        if(typeof trackEvent==='function'){
          trackEvent('material_upload','failed',{title,semester:sem,type,subject,error_message:(error&&error.message)||String(error)});
        }
        hideUploadProgress();
        toast('Upload problem: '+(error&&error.message||error));
      }finally{if(submitBtn)submitBtn.disabled=false}
      }catch(error){
        console.error('[BCAPrime] Upload error:',error);
        if(typeof trackEvent==='function'){
          trackEvent('material_upload','failed',{error_message:(error&&error.message)||String(error)});
        }
        toast('Upload problem: '+(error&&error.message||error));
      }
    }
    /* ---- Upload success celebration ---- */
    function showUploadSuccess(kind){
      const overlay=$('uploadSuccess');
      if(!overlay){toast('Uploaded for review');return}
      const text=$('uploadSuccessText');
      if(text)text.textContent=kind==='pyq'?'Your PYQ has been uploaded successfully!':'Your notes have been uploaded successfully!';
      // Restart animations on every upload
      overlay.classList.remove('open');
      void overlay.offsetWidth;
      overlay.classList.add('open');
    }
    function closeUploadSuccess(){const overlay=$('uploadSuccess');if(overlay)overlay.classList.remove('open')}
    window.closeUploadSuccess=closeUploadSuccess;
    async function clearReadingHistory(){
      if(!confirm("Clear continue reading history? This will remove all your in-progress reading items without resetting your account or preferences.")) return;
      try {
        const uid = accountUid();
        const key = getReadingProgressStorageKey(uid);
        localStorage.removeItem(key);
        localStorage.removeItem("bcaprime_continue_reading_guest");
        if(uid && supabaseClient) {
          try {
            await supabaseClient.from("user_reading_progress").delete().eq("user_id", uid);
          } catch(e) {
            console.warn("[BCAPrime] clearReadingHistory cloud delete:", e);
          }
        }
        if(typeof resetContinueReadingState === "function") {
          resetContinueReadingState();
        }
        if(window.BCA_UI && typeof window.BCA_UI.triggerLightHaptic === "function") {
          window.BCA_UI.triggerLightHaptic(10);
        }
        if(window.BCA_UI && typeof window.BCA_UI.showToast === "function") {
          window.BCA_UI.showToast("Reading history cleared ✓", "success");
        } else if(typeof toast === "function") {
          toast("Reading history cleared ✓");
        }
      } catch(err) {
        console.error("[BCAPrime] clearReadingHistory error:", err);
      }
    }
    window.clearReadingHistory = clearReadingHistory;

    function resetPreferences(){
      if(!confirm("Reset all preferences? This clears saved items, your uploads list, college and theme on this device.")) return;
      const keys=["bca-onboarded","bca-tour-seen","bca-college","bca-sem","bca-profile-sem","bca-enrolled-sem","bca-default-sem","bca-saved","bca-custom-colleges","bca-uploads","bca-theme","bca-theme-manual"];
      keys.forEach(key=>localStorage.removeItem(key));
      location.reload();
    }
    window.resetPreferences = resetPreferences;
    function toast(message){const node=document.createElement('div');node.className='toast';node.textContent=message;$('toastRoot').append(node);setTimeout(()=>node.remove(),2300)}
    /* HTML escaping — user-supplied strings (college/subject names etc.) ko
       innerHTML me daalne se pehle escape karo, warna XSS possible hai */
    /* ===== Founder credit config =====
       Jab Instagram link add karna ho bas yahan URL daal do — footer me
       button khud dikhne lagega. Khaali ('') rahega to link hidden rahega. */
    const FOUNDER_INSTAGRAM_URL='';
    try{
      const fi=document.getElementById('founderInsta');
      if(fi&&FOUNDER_INSTAGRAM_URL){fi.href=FOUNDER_INSTAGRAM_URL;fi.hidden=false}
    }catch(e){}
    function escHtml(s){return String(s==null?'':s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m])}
    function escAttr(s){return escHtml(s).replace(/'/g,'&#39;').replace(/\\/g,'\\\\')}
    function escJsStr(s){return String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;')}
    let __searchTimeout=null;
    /* ===== Supabase session adapter + bootstrap =====
       (Replaces the old Firebase onAuthStateChanged init + the
        IndexedDB restore-wait helper — Supabase persists sessions
        synchronously, so getSession() answers immediately.) */

    /* Firebase-shape session object banao taaki app ke baaki saare consumers
       (renderAccount, accountUid, profile sync, QR, push uid, getUserName)
       BINA badle chalein. providerData map se federated checks bhi same rehte hain. */
    function normalizeSupabaseUser(u){
      if(!u)return null;
      const meta=u.user_metadata||{};
      const providers=(u.app_metadata&&u.app_metadata.providers)||[];
      const providerData=providers.map(function(p){return{providerId:p==='google'?'google.com':(p==='apple'?'apple.com':p)}});
      let cached=false;try{cached=!!(u.id&&localStorage.getItem('bca-email-verified')===u.id)}catch(e){}
      return{
        uid:u.id,
        email:u.email||'',
        displayName:meta.full_name||meta.name||'',
        photoURL:meta.avatar_url||meta.picture||'',
        providerData:providerData,
        emailVerified:cached,
        getIdToken:async function(){try{const {data}=await supabaseClient.auth.getSession();return (data&&data.session)?data.session.access_token:''}catch(e){return''}}
      };
    }

    /* Claim-on-login: pehli baar Supabase login par purane Firebase-uid wali
       data (user_profiles / resources / device_sessions / push_subscriptions /
       lostfound) naye Supabase uid par re-key ho jaye — claim_legacy_account
       RPC (SECURITY DEFINER, idempotent) se. Fail hone par chup-chaap skip. */
    let __legacyClaimTried=false;
    function tryClaimLegacyAccount(user){
      if(__legacyClaimTried||!supabaseClient||!user||!user.uid||!user.email)return Promise.resolve();
      __legacyClaimTried=true;
      try{
        return supabaseClient.rpc('claim_legacy_account').then(function(r){if(r&&r.error)console.info('[BCAPrime] legacy claim skipped:',r.error.message);return null},function(){return null});
      }catch(e){return Promise.resolve()}
    }

    /* OAuth redirect se wapas aane par queued restricted action resume karo
       (in-memory restrictedAction tab tak delete ho chuka hota hai). */
    function maybeResumePendingAction(){
      try{
        if(!restrictedAction){
          const raw=sessionStorage.getItem('bca-pending-action');
          if(raw){sessionStorage.removeItem('bca-pending-action');restrictedAction=JSON.parse(raw)}
        }
      }catch(e){}
      resumeRestrictedAction();
    }

    /* Boot-time session restore + onAuthStateChange se live tracking.
       (Behaviour mirrored 1:1 from the legacy Firebase initAccount.) */
    async function initAccountSupabase(){
      if(sessionStorage.getItem('bca-guest-mode')==='true'||(function(){try{return localStorage.getItem('bca-auth-known')==='1'}catch(e){return false}})())showAuthenticatedApp();
      let __pendQr=null;
      if(!supabaseClient){const g=$('gateAccountMessage');if(g)g.textContent='Sign-in is not available right now.';}
      else{
        try{
          const {data}=await supabaseClient.auth.getSession();
          accountSession=(data&&data.session)?normalizeSupabaseUser(data.session.user):null;
        }catch(e){accountSession=null}
        if(!accountSession)restoreQrSession();
        if(accountSession){
          currentReadingUserId = accountSession.uid;
          sessionStorage.removeItem('bca-guest-mode');
          await refreshVerificationFlag(accountSession);
          /* Purana Firebase-uid data pehle claim ho jaye (gaalat order me
             ensureDefaultProfile nayi row na bana de) — isliye yahin await.
             CLAIM GATE: sirf tab jab email proven ho (federated / OTP-done). */
          if(isVerifiedUser(accountSession))await tryClaimLegacyAccount(accountSession);
          /* Email verification gate removed — always show the app on login. */
          saveVerificationStatus(true);showAuthenticatedApp();fetchRecentReadingProgress();
        }
        __pendQr=readQrParam();
        supabaseClient.auth.onAuthStateChange(function(event,session){
          if(event === 'SIGNED_OUT' || !session){
            resetAuthGateState({ clearInputs: true });
          }
          try{handleAuthState(session)}catch(e){console.warn('[BCAPrime] auth state handler failed:',e)}
        });
      }
      if(__pendQr)setTimeout(function(){maybePromptQrApproval(__pendQr)},400);
      maybeStartQrLogin();
    }

    function handleAuthState(session){
      const qrLinked=sessionStorage.getItem('bca-qr-linked')==='true';
      const user=session?normalizeSupabaseUser(session.user):null;
      /* QR synthetic session ko signed-out event se overwrite hone se bachao */
      accountSession=user||(qrLinked&&accountSession&&accountSession.uid?accountSession:null);

      // Strict Account-Scoped Isolation for Continue Reading
      const activeUid = (user && user.uid) ? user.uid : (accountSession && accountSession.uid ? accountSession.uid : '');
      if (currentReadingUserId !== activeUid) {
        if (typeof resetContinueReadingState === 'function') resetContinueReadingState();
        currentReadingUserId = activeUid;
      }

      if(authSuppress)return;
      if(user){
        sessionStorage.removeItem('bca-guest-mode');
        /* CLAIM GATE (security): legacy data tabhi claim karo jab email
           ownership proven ho — Google/OAuth login ya pehle OTP-verify. */
        const claimDone=(isFederatedUser(user)||user.emailVerified===true)?tryClaimLegacyAccount(user):Promise.resolve();
        /* Signup finalize & welcome email trigger (strictly once) */
        (async function(){
          let hadPending=false;
          try{
            const raw=sessionStorage.getItem('bca-pending-signup');
            if(raw){sessionStorage.removeItem('bca-pending-signup');pendingSignup=JSON.parse(raw)}
          }catch(e){}
          if(pendingSignup){
            hadPending=true;
            await applyPendingSignup(user);
          }
          if(!hadPending){
            sendWelcomeEmail(user);
          }
        })();
        const finish=async function(){
          try{await claimDone}catch(e){}
          /* Email verification gate removed — always show the app on auth state change. */
          saveVerificationStatus(true);showAuthenticatedApp();maybeResumePendingAction();fetchRecentReadingProgress();
          const pq=sessionStorage.getItem('bca-pending-qr');
          if(pq){sessionStorage.removeItem('bca-pending-qr');setTimeout(function(){maybePromptQrApproval(pq)},400)}
        };
        refreshVerificationFlag(user).then(finish,finish);
      }else{
        stopVerifyPolling();clearProfileRealtime();
        if (typeof resetContinueReadingState === 'function') resetContinueReadingState();
        currentReadingUserId = '';
        resetAuthGateState({ clearInputs: true });
        fetchRecentReadingProgress();
        if(sessionStorage.getItem('bca-guest-mode')!=='true'&&sessionStorage.getItem('bca-qr-linked')!=='true')hideAuthenticatedApp();
      }
      try{if($('profileModal')&&$('profileModal').classList.contains('open'))renderAccount()}catch(e){}
    }
    async function initAccount(){return initAccountSupabase();}
    document.addEventListener('click',e=>{if(e.target.classList.contains('modal'))closeModals(); if(!e.target.closest('.hero-search'))closeSuggestions(); if(!e.target.closest('.profile-pop')&&!e.target.closest('#topbarAvatarBtn'))hideProfileCard();});window.addEventListener('DOMContentLoaded',()=>{init();trackEvent('visit');bindAccountForm();startLibrarySync();setGateMode(gateMode);if($('gateAccountForm'))$('gateAccountForm').addEventListener('submit',submitGateAccount);if($('gateAccountSwitch'))$('gateAccountSwitch').addEventListener('click',()=>setGateMode(gateMode==='signup'?'login':'signup'));if($('accessAuthForm'))$('accessAuthForm').addEventListener('submit',submitAccessAuth);if($('accessAuthSwitch'))$('accessAuthSwitch').addEventListener('click',()=>setAccessAuthMode(accessAuthMode==='signup'?'login':'signup'));initAccount();bindOtpInputs();initOffline();initStudentPresence();fetchRecentReadingProgress();if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){const gate=$('authGate');if(gate)gate.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));}});
    /* ================= Offline / online UX (offline-first PWA) =================
       Big-tech pattern (Google/Netflix ki tarah):
       - Jab user offline ho -> top par dismissible notification banner (ek baar)
       - Net wapas aaye -> ek hi baar "back online ✨" toast (bar-bar nag nahi)
       - Jo file pehle kholi/download ki -> cache-first, offline bhi khulti hai
       - Jo file cache nahi hai aur offline hai -> dialog + WiFi/data setting option
       ================================================================= */
    let __offlineEl=null, __wasOffline=false, __onlineToastAt=0, __pendingOfflineAction=null;

    function showOfflineBanner(){
      if(__offlineEl)return;
      __offlineEl=document.createElement('aside');
      __offlineEl.className='offline-banner';
      __offlineEl.setAttribute('aria-live','polite');
      __offlineEl.innerHTML='<i class="fa-solid fa-wifi"></i><span><strong>You\'re offline</strong>&nbsp;·&nbsp;showing your saved library — files you opened before still work.</span><button type="button" class="offline-dismiss" aria-label="Dismiss" onclick="dismissOfflineBanner()"><i class="fa-solid fa-xmark"></i></button>';
      document.body.appendChild(__offlineEl);
      requestAnimationFrame(()=>{if(__offlineEl)__offlineEl.classList.add('show')});
    }
    function dismissOfflineBanner(){
      if(!__offlineEl)return;
      const el=__offlineEl;__offlineEl=null;
      el.classList.add('hide');
      setTimeout(()=>{try{el.remove()}catch(e){}},350);
    }
    function updateOfflineUI(){
      const offline=!navigator.onLine;
      document.documentElement.setAttribute('data-offline',offline?'true':'false');
      if(offline){
        __wasOffline=true;
        showOfflineBanner();
      }else{
        const cameBack=__wasOffline;
        __wasOffline=false;
        dismissOfflineBanner();
        if(cameBack&&Date.now()-__onlineToastAt>5000){
          __onlineToastAt=Date.now();
          toast('You\'re back online ✨');
        }
      }
    }
    function initOffline(){
      updateOfflineUI();
      window.addEventListener('offline',updateOfflineUI);
      window.addEventListener('online',updateOfflineUI);
      /* Offline reload ki case mein direct library render — navigator.onLine par bharosa */
      if(!navigator.onLine)setTimeout(()=>{try{render()}catch(e){}},300);
    }

    /* ---- Offline dialog: file is remote + uncached + offline ---- */
    function isRemoteFile(src){return /^https?:\/\//i.test(src||'')}
    async function isFileCached(url){
      try{
        if(!('caches' in window))return false;
        const names=await caches.keys();
        for(const name of names){
          try{const cache=await caches.open(name);if(await cache.match(url,{ignoreSearch:true}))return true}catch(e){}
        }
      }catch(e){}
      return false;
    }
    async function ensureFileAvailable(resource,action){
      const src=resource&&(resource.fileUrl||resource.fileData);
      if(!isRemoteFile(src))return true;               // data: URLs hamesha offline available
      if(navigator.onLine)return true;                 // online hai to direct proceed
      if(await isFileCached(src))return true;          // pehle khola/download kiya hai
      __pendingOfflineAction={resource,action};        // nahi -> dialog + net ka option do
      const m=$('offlineModal');if(m)m.classList.add('open');
      return false;
    }
    function retryOfflineAction(){
      if(!__pendingOfflineAction)return;
      const {resource,action}=__pendingOfflineAction;__pendingOfflineAction=null;
      const m=$('offlineModal');if(m)m.classList.remove('open');
      if(navigator.onLine){try{if(action==='preview')previewResource(resource.title.replace(/\W/g,''));else download(resource.title)}catch(e){}}
      else toast('Still offline — turn on WiFi or mobile data, then Retry.');
    }
    function openNetworkSettings(){
      const m=$('offlineModal');if(m)m.classList.remove('open');
      toast('Turn on WiFi or mobile data from your device settings, then press Retry.');
    }
    function closeOfflineModal(){
      const m=$('offlineModal');if(m)m.classList.remove('open');
    }

    /* ---- User profile ko local cache karo taaki offline bhi dikhe ---- */
    function cacheProfile(){
      try{if(!accountSession)return;localStorage.setItem('bca-profile-cache',JSON.stringify({name:getUserName(accountSession),email:accountSession.email||'',photo:accountSession.photoURL||''}))}catch(e){}
    }
    function showOnboarding(force=false){openOnboardingFlow(force)}
    /* ===== NEW FEATURES =====
       1) Save for offline (Netflix-style) — files device pe cache
       2) Library skeleton loading — jaldi dikhe
       3) Upvotes / ratings — community vote
       4) In-app PDF reader — full-screen, zoom + offline */
    const OFFLINE_CACHE='bcaprime-files-v1';
    const OFFLINE_SAVED_KEY='bca-offline-saved';
    const MY_UPVOTES_KEY='bca-my-upvotes';
    function _jsonList(key){try{return JSON.parse(localStorage.getItem(key)||'[]')}catch(e){return[]}}
    function _setJsonList(key,list){try{localStorage.setItem(key,JSON.stringify(list))}catch(e){}}
    /* 1) Save for offline */
    function isOfflineSaved(id){return _jsonList(OFFLINE_SAVED_KEY).includes(id)}
    async function saveOfflineResource(id){
      const resource=resources.find(item=>item.title.replace(/\W/g,'')===id);
      if(!resource)return;
      const src=resource.fileUrl||resource.fileData;
      const saved=_jsonList(OFFLINE_SAVED_KEY);
      if(saved.includes(id)){
        _setJsonList(OFFLINE_SAVED_KEY,saved.filter(x=>x!==id));
        toast('Removed from offline');render();
        return;
      }
      if(!src){toast('Nothing to save for this item');return}
      if(isRemoteFile(src)){
        if(!navigator.onLine){toast('Offline — connect once to save this file');return}
        try{
          const cache=await caches.open(OFFLINE_CACHE);
          const res=await fetch(src);
          if(!res.ok)throw new Error('bad');
          await cache.put(src,res.clone());
        }catch(e){toast('Could not save this file right now');return}
      }
      saved.push(id);
      _setJsonList(OFFLINE_SAVED_KEY,saved);
      toast('Saved for offline ✅');
      render();
    }
    /* 2) Skeleton loading */
    function showSkeleton(){
      const g=$('resources');if(!g)return;
      let s='';for(let i=0;i<6;i++){s+='<div class="resource skeleton-card"><div class="sk sk-line w55"></div><div class="sk sk-line w40"></div><div class="sk sk-line w75"></div><div class="sk sk-line w50"></div><div class="sk sk-line w90"></div></div>'}
      g.innerHTML=s;
      setTimeout(()=>{try{if(!resources.length)render()}catch(e){}},9000);
    }
    /* 3) Upvotes / ratings */
    function didUpvote(id){return _jsonList(MY_UPVOTES_KEY).includes(id)}
    function upvoteDisplay(r){const id=r.title.replace(/\W/g,'');const base=(typeof r.upvotes==='number')?r.upvotes:0;return base+(didUpvote(id)?1:0)}
    async function toggleUpvote(id){
      const list=_jsonList(MY_UPVOTES_KEY);
      const liked=list.includes(id);
      _setJsonList(MY_UPVOTES_KEY,liked?list.filter(x=>x!==id):[...list,id]);
      render();
      toast(liked?'Upvote removed':'Upvoted 👍');
      try{if(supabaseClient){const resource=resources.find(item=>item.title.replace(/\W/g,'')===id);if(resource){const delta=liked?-1:1;const newCount=(typeof resource.upvotes==='number'?resource.upvotes:0)+delta;resource.upvotes=newCount;await supabaseClient.from('resources').update({upvotes:newCount}).eq('title',resource.title)}}}catch(e){}
    }
    /* 4) In-app PDF reader — SECURE CANVAS RENDERER
       ---------------------------------------------------------------
       PDF bytes fetch -> pdf.js se har page CANVAS par render -> DOM me
       sirf <canvas> pixels. Na iframe, na <img src=file>, na download
       link — browser "Save page as" aur PDF extensions ke paas koi
       document nahi bachta (sirf screenshot possible hai).
       - Watermark har page par (CSS overlay, pointer-events:none)
       - Chunked rendering (3 pages ke baad event loop free) */
    let securePdfDoc=null;let secureRenderToken=0;
    function destroySecurePdf(){secureRenderToken++;if(securePdfDoc){try{securePdfDoc.destroy()}catch(e){}securePdfDoc=null}}
    function securePageWrap(){const w=document.createElement('div');w.className='secure-page';return w}

    /* ============================================================
       User Reading Progress Manager (Supabase cross-device sync)
       ============================================================ */
    let currentReadingUserId = null;
    let readingProgressToken = 0;
    let currentReaderInitialPage = 1;
    let currentReaderPage = 1;
    let totalReaderPages = 1;
    let readerScrollDebounceTimer = null;
    let pendingReadingProgressSync = null;
    let readerOpenedAt = 0;
    let readerEngagementTimer = null;

    // Purge un-namespaced legacy key to prevent cross-account leakage
    try { localStorage.removeItem('bca-user-reading-progress'); } catch (e) {}

    function getReadingProgressStorageKey(uid) {
      const resolvedUid = (uid !== undefined && uid !== null) ? String(uid).trim() : accountUid();
      if (resolvedUid) {
        return `bcaprime_continue_reading_${resolvedUid}`;
      }
      return 'bcaprime_continue_reading_guest';
    }

    function isReadingCompleted(item) {
      if (!item) return false;
      if (item.completed === true) return true;
      const cur = Math.max(1, parseInt(item.current_page, 10) || 1);
      const tot = Math.max(1, parseInt(item.total_pages, 10) || 1);
      // Completed only if current_page === total_pages AND total_pages > 1
      // (1-page PYQs/notes stay in Continue Reading for quick access)
      return (cur >= tot && tot > 1);
    }

    function getCachedPdfThumb(pdfId) {
      try {
        return localStorage.getItem('bca-thumb-' + pdfId) || null;
      } catch (e) {
        return null;
      }
    }

    function setCachedPdfThumb(pdfId, dataUrl) {
      try {
        if (pdfId && dataUrl && dataUrl.length < 50000) {
          localStorage.setItem('bca-thumb-' + pdfId, dataUrl);
        }
      } catch (e) {}
    }

    function getLocalReadingProgress(uid) {
      try {
        const key = getReadingProgressStorageKey(uid);
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    }

    function saveLocalReadingProgress(item, uid) {
      if (!item || !item.pdf_id) return;
      try {
        const key = getReadingProgressStorageKey(uid);
        let list = getLocalReadingProgress(uid);
        list = list.filter(x => String(x.pdf_id) !== String(item.pdf_id));
        list.unshift(item);
        list = list.slice(0, 15);
        localStorage.setItem(key, JSON.stringify(list));
      } catch (e) {}
    }

    function resetContinueReadingState() {
      clearTimeout(readerScrollDebounceTimer);
      clearTimeout(readerEngagementTimer);
      pendingReadingProgressSync = null;
      readingProgressToken++;
      const container = $('continueReadingCarousel');
      const section = $('continueReadingSection');
      if (container) {
        container.innerHTML = '';
        container.classList.remove('is-single');
      }
      if (section) {
        section.hidden = true;
      }
    }

    async function syncReadingProgressToSupabase(item) {
      if (!supabaseClient || !item) return;
      const uid = accountUid();
      // Strictly sync only when authenticated and user owns this item
      if (!uid || (item._ownerUid && item._ownerUid !== uid)) return;
      try {
        const payload = {
          user_id: uid,
          pdf_id: String(item.pdf_id),
          title: String(item.title || 'Untitled'),
          current_page: Math.max(1, parseInt(item.current_page, 10) || 1),
          total_pages: Math.max(1, parseInt(item.total_pages, 10) || 1),
          updated_at: new Date().toISOString()
        };
        const { error } = await supabaseClient
          .from('user_reading_progress')
          .upsert(payload, { onConflict: 'user_id,pdf_id' });
        if (error) {
          console.warn('[BCAPrime] user_reading_progress upsert:', error.message);
        }
      } catch (err) {
        console.warn('[BCAPrime] reading progress sync error:', err);
      }
    }

    function recordReadingProgress(resource, page, totalPages, extraOpts) {
      if (!resource) return;
      extraOpts = extraOpts || {};
      const pdfId = String(resource.dbId || resource.id || rcId(resource.title));
      const title = String(resource.title || 'Untitled Document');
      const validPage = Math.max(1, parseInt(page, 10) || 1);
      const validTotal = Math.max(1, parseInt(totalPages, 10) || 1);
      const activeUid = accountUid();

      // Preserve previously achieved engagement for this PDF within the active scope
      const prevList = getLocalReadingProgress(activeUid);
      const prev = prevList.find(x => String(x.pdf_id) === pdfId);
      const isEngaged = Boolean(extraOpts.engaged || (prev && prev.engaged) || (validTotal > 1 && validPage > 1));

      const item = {
        pdf_id: pdfId,
        title: title,
        current_page: validPage,
        total_pages: validTotal,
        engaged: isEngaged,
        updated_at: new Date().toISOString(),
        _ownerUid: activeUid
      };

      saveLocalReadingProgress(item, activeUid);

      if (activeUid) {
        pendingReadingProgressSync = item;
        clearTimeout(readerScrollDebounceTimer);
        readerScrollDebounceTimer = setTimeout(() => {
          if (pendingReadingProgressSync) {
            if (pendingReadingProgressSync._ownerUid === accountUid()) {
              syncReadingProgressToSupabase(pendingReadingProgressSync);
            }
            pendingReadingProgressSync = null;
          }
        }, 600);
      }
    }

    function flushPendingReadingProgress() {
      clearTimeout(readerScrollDebounceTimer);
      if (pendingReadingProgressSync) {
        if (pendingReadingProgressSync._ownerUid === accountUid()) {
          syncReadingProgressToSupabase(pendingReadingProgressSync);
        }
        pendingReadingProgressSync = null;
      }
    }

    function setupReaderScrollTracking(totalPages) {
      totalReaderPages = totalPages || 1;
      const vp = $('readerViewport') || document.querySelector('.reader-viewport');
      if (!vp) return;
      vp.removeEventListener('scroll', onReaderScroll);
      vp.addEventListener('scroll', onReaderScroll, { passive: true });

      // Initial record: if 1-page PDF, do not mark engaged immediately on tap
      if (currentReaderResource) {
        recordReadingProgress(currentReaderResource, currentReaderPage, totalReaderPages, {
          engaged: totalReaderPages > 1 ? (currentReaderPage > 1) : false
        });
      }

      // Minimum threshold: For 1-page PDFs, mark engaged after spending at least 4 seconds actively reading
      clearTimeout(readerEngagementTimer);
      readerEngagementTimer = setTimeout(() => {
        if (currentReaderResource && secureViewOpen()) {
          recordReadingProgress(currentReaderResource, currentReaderPage, totalReaderPages, { engaged: true });
        }
      }, 4000);
    }

    function teardownReaderScrollTracking() {
      const vp = $('readerViewport') || document.querySelector('.reader-viewport');
      if (vp) vp.removeEventListener('scroll', onReaderScroll);
      clearTimeout(readerEngagementTimer);
    }

    function onReaderScroll() {
      const vp = $('readerViewport') || document.querySelector('.reader-viewport');
      if (!vp || !currentReaderResource) return;
      const pageWraps = vp.querySelectorAll('.secure-page[data-page]');
      if (!pageWraps.length) return;

      const vpRect = vp.getBoundingClientRect();
      const probeY = vpRect.top + Math.min(220, vpRect.height * 0.4);

      let activePage = currentReaderPage;
      let minDistance = Infinity;

      for (let i = 0; i < pageWraps.length; i++) {
        const wrap = pageWraps[i];
        const rect = wrap.getBoundingClientRect();
        const dist = Math.abs(rect.top - probeY);
        if (dist < minDistance) {
          minDistance = dist;
          activePage = parseInt(wrap.dataset.page, 10) || 1;
        }
      }

      // Active scroll: user has engaged with the document
      const hasScrolled = vp.scrollTop > 20 || activePage > 1;
      if (activePage !== currentReaderPage || hasScrolled) {
        currentReaderPage = activePage;
        recordReadingProgress(currentReaderResource, activePage, totalReaderPages, { engaged: true });
      }
    }

    async function fetchRecentReadingProgress() {
      const container = $('continueReadingCarousel');
      const section = $('continueReadingSection');
      if (!container || !section) return;

      const currentReadingToken = ++readingProgressToken;
      const uid = accountUid();
      let items = [];

      if (uid && supabaseClient) {
        try {
          const { data, error } = await supabaseClient
            .from('user_reading_progress')
            .select('pdf_id, title, current_page, total_pages, updated_at')
            .eq('user_id', uid)
            .order('updated_at', { ascending: false })
            .limit(10); // Query top 10 so completed multi-page items can be filtered cleanly

          // Discard if token changed or user switched during network fetch
          if (currentReadingToken !== readingProgressToken || accountUid() !== uid) {
            return;
          }

          if (!error && Array.isArray(data) && data.length > 0) {
            const localList = getLocalReadingProgress(uid);
            items = data.map(cloudItem => {
              const matchedLocal = localList.find(l => String(l.pdf_id) === String(cloudItem.pdf_id));
              return {
                ...cloudItem,
                engaged: matchedLocal ? Boolean(matchedLocal.engaged) : (cloudItem.current_page > 1 || cloudItem.total_pages > 1)
              };
            });
            try {
              const key = getReadingProgressStorageKey(uid);
              localStorage.setItem(key, JSON.stringify(items));
            } catch (e) {}
          }
        } catch (err) {
          console.warn('[BCAPrime] fetchRecentReadingProgress error:', err);
        }
      }

      // Guard against race conditions after async operation
      if (currentReadingToken !== readingProgressToken || accountUid() !== uid) {
        return;
      }

      if (!items.length) {
        items = getLocalReadingProgress(uid);
      }

      // Rule: Filter out completed multi-page PDFs; keep 1-page PYQs/notes for quick access
      const activeItems = items.filter(item => !isReadingCompleted(item)).slice(0, 3);

      if (!activeItems.length) {
        section.hidden = true;
        container.innerHTML = '';
        container.classList.remove('is-single');
        return;
      }

      renderContinueReadingCards(activeItems);
    }

    function renderContinueReadingCards(items) {
      const container = $('continueReadingCarousel');
      const section = $('continueReadingSection');
      if (!container || !section) return;

      if (!items || !items.length) {
        section.hidden = true;
        container.innerHTML = '';
        container.classList.remove('is-single');
        return;
      }

      const list = items.slice(0, 3);

      // Adaptive Rule 1: When list has exactly 1 recent item, render sleek full-width horizontal hero card
      if (list.length === 1) {
        container.classList.add('is-single');
        const item = list[0];
        const cur = Math.max(1, parseInt(item.current_page, 10) || 1);
        const tot = Math.max(1, parseInt(item.total_pages, 10) || 1);
        const title = escHtml(item.title || 'Notes');
        const safeTitleJs = escJsStr(item.title || '');
        const safePdfIdJs = escJsStr(String(item.pdf_id));
        const cachedThumb = getCachedPdfThumb(item.pdf_id);

        let percent;
        let progressLabel;
        let pillText;

        if (tot <= 1) {
          if (item.engaged) {
            percent = 100;
            pillText = '100% COMPLETED';
            progressLabel = 'Reviewed · 1 page';
          } else {
            percent = 45;
            pillText = 'READING';
            progressLabel = 'Opened · 1 page';
          }
        } else {
          percent = Math.min(99, Math.max(1, Math.round((cur / tot) * 100)));
          pillText = `${percent}% COMPLETED`;
          progressLabel = `Last read: Page ${cur} of ${tot}`;
        }

        const thumbHtml = cachedThumb
          ? `<img class="cr-thumb-img" src="${cachedThumb}" alt="${title}" loading="lazy">`
          : `<div class="cr-doc-mock">
              <div class="cr-doc-mock-bar"></div>
              <div class="cr-doc-mock-title">${title}</div>
              <div class="cr-doc-mock-lines">
                <div class="cr-doc-mock-line"></div>
                <div class="cr-doc-mock-line short"></div>
                <div class="cr-doc-mock-line medium"></div>
              </div>
            </div>`;

        container.innerHTML = `
          <div class="cr-hero-card bca-pressable" 
               role="button" 
               tabindex="0"
               aria-label="Resume reading ${title}, ${progressLabel}"
               onclick="continueReadingPdf('${safePdfIdJs}', '${safeTitleJs}', ${cur})"
               onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();continueReadingPdf('${safePdfIdJs}', '${safeTitleJs}', ${cur});}">
            <div class="cr-hero-thumb-area">
              <span class="cr-thumb-badge">PDF</span>
              ${thumbHtml}
            </div>
            <div class="cr-hero-body">
              <div class="cr-hero-pill-wrap">
                <span class="cr-hero-pill">${pillText}</span>
              </div>
              <h3 class="cr-hero-title">${title}</h3>
              <div class="cr-hero-progress">
                <span class="cr-hero-progress-text">${progressLabel}</span>
                <div class="cr-progress-track">
                  <div class="cr-progress-fill" style="width: ${percent}%;"></div>
                </div>
              </div>
            </div>
            <div class="cr-hero-action">
              <span class="cr-hero-cta">Resume <i class="fa-solid fa-arrow-right"></i></span>
            </div>
          </div>
        `;

        section.hidden = false;
        if (window.BCA_UI && window.BCA_UI.PressableScale) {
          container.querySelectorAll('.cr-hero-card').forEach(card => {
            window.BCA_UI.PressableScale(card, { scale: 0.98, haptic: true });
          });
        }
        return;
      }

      // Adaptive Rule 2: When >= 2 items, switch back to horizontal multi-card carousel
      container.classList.remove('is-single');
      const cardsHtml = list.map(item => {
        const cur = Math.max(1, parseInt(item.current_page, 10) || 1);
        const tot = Math.max(1, parseInt(item.total_pages, 10) || 1);
        const title = escHtml(item.title || 'Notes');
        const safeTitleJs = escJsStr(item.title || '');
        const safePdfIdJs = escJsStr(String(item.pdf_id));
        const cachedThumb = getCachedPdfThumb(item.pdf_id);

        let percent;
        let progressLabel;
        let pillText;

        if (tot <= 1) {
          // Minimum page threshold for 1-page PYQs/notes
          if (item.engaged) {
            percent = 100;
            pillText = '100%';
            progressLabel = 'Reviewed · 1 page';
          } else {
            percent = 45;
            pillText = 'Reading';
            progressLabel = 'Opened · 1 page';
          }
        } else {
          // Multi-page document
          percent = Math.min(99, Math.max(1, Math.round((cur / tot) * 100)));
          pillText = `${percent}%`;
          progressLabel = `Last read: Page ${cur} of ${tot}`;
        }

        const thumbHtml = cachedThumb
          ? `<img class="cr-thumb-img" src="${cachedThumb}" alt="${title}" loading="lazy">`
          : `<div class="cr-doc-mock">
              <div class="cr-doc-mock-bar"></div>
              <div class="cr-doc-mock-title">${title}</div>
              <div class="cr-doc-mock-lines">
                <div class="cr-doc-mock-line"></div>
                <div class="cr-doc-mock-line short"></div>
                <div class="cr-doc-mock-line medium"></div>
                <div class="cr-doc-mock-line"></div>
              </div>
            </div>`;

        return `
          <div class="cr-card" 
               role="button" 
               tabindex="0"
               aria-label="Continue reading ${title}, ${progressLabel}"
               onclick="continueReadingPdf('${safePdfIdJs}', '${safeTitleJs}', ${cur})"
               onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();continueReadingPdf('${safePdfIdJs}', '${safeTitleJs}', ${cur});}">
            <div class="cr-thumb-area">
              <span class="cr-thumb-badge">PDF</span>
              ${thumbHtml}
            </div>
            <div class="cr-progress-wrap">
              <div class="cr-progress-top">
                <span class="cr-progress-pill">${pillText}</span>
              </div>
              <div class="cr-progress-track">
                <div class="cr-progress-fill" style="width: ${percent}%;"></div>
              </div>
              <div class="cr-progress-text">${progressLabel}</div>
            </div>
            <div class="cr-card-title">${title}</div>
          </div>
        `;
      }).join('');

      container.innerHTML = cardsHtml;
      section.hidden = false;

      // Rule 2: PressableScale on every card
      if (window.BCA_UI && window.BCA_UI.PressableScale) {
        container.querySelectorAll('.cr-card').forEach(card => {
          window.BCA_UI.PressableScale(card, { scale: 0.97, haptic: true });
        });
      }
    }

    window.markReadingFinished = async function(pdfId, event) {
      if (event) {
        try { event.stopPropagation(); event.preventDefault(); } catch(e){}
      }
      if (window.BCA_UI && window.BCA_UI.triggerLightHaptic) {
        window.BCA_UI.triggerLightHaptic(10);
      }
      const uid = accountUid();
      let list = getLocalReadingProgress(uid);
      const target = list.find(x => String(x.pdf_id) === String(pdfId));
      if (target) {
        target.completed = true;
        target.current_page = Math.max(2, target.total_pages || 2);
        target.total_pages = Math.max(2, target.total_pages || 2);
        target.updated_at = new Date().toISOString();
        saveLocalReadingProgress(target, uid);
      }
      if (uid && supabaseClient && target) {
        try {
          await supabaseClient
            .from('user_reading_progress')
            .update({
              current_page: Math.max(2, target.total_pages || 2),
              total_pages: Math.max(2, target.total_pages || 2),
              updated_at: new Date().toISOString()
            })
            .eq('user_id', uid)
            .eq('pdf_id', String(pdfId));
        } catch(e){}
      }
      toast('Marked as finished \u2705');
      fetchRecentReadingProgress();
    };

    window.resetContinueReadingState = resetContinueReadingState;
    window.getReadingProgressStorageKey = getReadingProgressStorageKey;

    window.continueReadingPdf = async function(pdfId, title, page) {
      if (window.BCA_UI && window.BCA_UI.triggerLightHaptic) {
        window.BCA_UI.triggerLightHaptic(10);
      }

      let res = resources.find(r => 
        (r.dbId && String(r.dbId) === String(pdfId)) ||
        (r.id && String(r.id) === String(pdfId)) ||
        rcId(r.title) === String(pdfId) ||
        r.title === title
      );

      if (!res && supabaseClient) {
        try {
          let q = supabaseClient.from('resources').select('*');
          if (/^\d+$/.test(pdfId)) {
            q = q.or(`id.eq.${pdfId},title.eq."${title}"`);
          } else {
            q = q.eq('title', title);
          }
          const { data } = await q.maybeSingle();
          if (data) {
            res = mapCloudResourceRow(data);
            if (!resources.some(x => x.title === res.title)) {
              resources.push(res);
            }
          }
        } catch (e) {
          console.warn('[BCAPrime] continueReadingPdf fetch error:', e);
        }
      }

      if (!res) {
        res = resources.find(r => r.title === title);
      }

      if (res) {
        await readResource(rcId(res.title), page);
      } else {
        toast('Opening document…');
        await readResource(pdfId, page);
      }
    };
    window.fetchRecentReadingProgress = fetchRecentReadingProgress;

    async function renderSecurePdf(container,src,opts){
      opts=opts||{};
      const token=++secureRenderToken;
      container.innerHTML='<div class="secure-loading"><i class="fa-solid fa-spinner fa-spin"></i><span>Preparing secure reader…</span></div>';
      try{
        const pdfjs=await window.loadPdfJs();
        if(token!==secureRenderToken)return;
        const buf=await fetch(src).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()});
        if(token!==secureRenderToken)return;
        const doc=await pdfjs.getDocument({data:new Uint8Array(buf),isEvalSupported:false,disableAutoFetch:true}).promise;
        if(token!==secureRenderToken){try{doc.destroy()}catch(e){}return}
        if(securePdfDoc){try{securePdfDoc.destroy()}catch(e){}}
        securePdfDoc=doc;
        totalReaderPages=doc.numPages;
        const pages=document.createElement('div');pages.className='secure-pages';
        container.innerHTML='';container.appendChild(pages);
        const maxPages=opts.maxPages||doc.numPages;
        const dpr=Math.min(window.devicePixelRatio||1,2);
        const baseScale=(opts.baseScale||1.35)*dpr;
        for(let i=1;i<=Math.min(doc.numPages,maxPages);i++){
          if(token!==secureRenderToken)return;
          const page=await doc.getPage(i);
          const vp1=page.getViewport({scale:1});
          const fitW=(container.clientWidth||760)*dpr/vp1.width;
          const vp=page.getViewport({scale:Math.min(baseScale,fitW)});
          const canvas=document.createElement('canvas');
          canvas.width=Math.floor(vp.width);canvas.height=Math.floor(vp.height);
          canvas.setAttribute('aria-label','Page '+i);
          const wrap=securePageWrap();wrap.appendChild(canvas);
          wrap.dataset.page=i;
          wrap.id='reader-page-'+i;
          pages.appendChild(wrap);
          await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:vp}).promise;

          // Thumbnail capture from page 1
          if(i===1 && currentReaderResource){
            try{
              const thumbC=document.createElement('canvas');
              const thumbScale=Math.min(1, 160 / canvas.width);
              thumbC.width=160;
              thumbC.height=Math.round(canvas.height * thumbScale);
              const thumbCtx=thumbC.getContext('2d');
              thumbCtx.drawImage(canvas, 0, 0, thumbC.width, thumbC.height);
              const tData=thumbC.toDataURL('image/jpeg', 0.7);
              const pId=String(currentReaderResource.dbId||currentReaderResource.id||rcId(currentReaderResource.title));
              setCachedPdfThumb(pId, tData);
            }catch(te){}
          }

          if(opts.initialPage && opts.initialPage>1 && i===opts.initialPage){
            setTimeout(()=>{try{wrap.scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}},40);
          }
          if(i%3===0)await new Promise(r=>setTimeout(r,0));   /* UI responsive rakho */
        }
        if(opts.maxPages&&doc.numPages>opts.maxPages){
          const note=document.createElement('p');note.className='secure-more';
          note.textContent='Preview shows first '+opts.maxPages+' of '+doc.numPages+' pages — open Read for the full document.';
          pages.appendChild(note);
        }
        if(opts.initialPage && opts.initialPage>1){
          setTimeout(()=>{
            const el=document.getElementById('reader-page-'+opts.initialPage);
            if(el)try{el.scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}
          },120);
        }
        setupReaderScrollTracking(doc.numPages);
      }catch(err){
        if(token!==secureRenderToken)return;
        container.innerHTML='<div class="secure-loading"><i class="fa-solid fa-triangle-exclamation"></i><span>Could not open this document securely right now. Please try again.</span></div>';
        console.warn('[BCAPrime] secure pdf render failed:',err);
      }
    }
    async function renderSecureImage(container,src){
      container.innerHTML='<div class="secure-loading"><i class="fa-solid fa-spinner fa-spin"></i><span>Preparing secure viewer…</span></div>';
      try{
        const img=new Image();img.decoding='async';
        await new Promise((res,rej)=>{img.onload=res;img.onerror=()=>rej(new Error('img load'));img.src=src});
        const canvas=document.createElement('canvas');
        const dpr=Math.min(window.devicePixelRatio||1,2);
        canvas.width=Math.max(1,Math.floor(img.naturalWidth*dpr));
        canvas.height=Math.max(1,Math.floor(img.naturalHeight*dpr));
        canvas.getContext('2d',{alpha:false}).drawImage(img,0,0,canvas.width,canvas.height);
        const pages=document.createElement('div');pages.className='secure-pages';
        const wrap=securePageWrap();wrap.appendChild(canvas);pages.appendChild(wrap);
        container.innerHTML='';container.appendChild(pages);
      }catch(e){
        container.innerHTML='<div class="secure-loading"><i class="fa-solid fa-triangle-exclamation"></i><span>Could not open this image securely.</span></div>';
      }
    }
    function isPdfSrc(src,name){
      const clean=(src||'').split('?')[0].split('#')[0].toLowerCase();
      return (src||'').startsWith('data:application/pdf')||/\.pdf$/.test(clean)||(name&&/\.pdf$/i.test(name));
    }
    function isImageSrc(src){
      const clean=(src||'').split('?')[0].split('#')[0].toLowerCase();
      return (src||'').startsWith('data:image')||/\.(png|jpe?g|gif|webp|bmp|svg)$/.test(clean);
    }
    let readerZoom=1;
    let currentReaderResource=null;
    function openReader(resource, initialPage){
      const src=resource.fileUrl||resource.fileData;if(!src)return;
      const name=resource.fileName||'';
      const isDocx=/\.docx$/i.test(name)||/\.docx(\?|#|$)/i.test(src);
      const isOldDoc=/\.doc(\?|#|$)/i.test(name)||/\.doc(\?|#|$)/i.test(src);
      const isPptx=/\.pptx$/i.test(name)||/\.pptx(\?|#|$)/i.test(src);
      const docxPane=$('readerDocx');const frm=$('readerFrame');const pane=$('readerCanvasPane');
      readerZoom=1;
      readerOpenedAt=Date.now();
      clearTimeout(readerEngagementTimer);
      currentReaderResource=resource;
      currentReaderInitialPage=Math.max(1, parseInt(initialPage, 10) || 1);
      currentReaderPage=currentReaderInitialPage;
      totalReaderPages=1;
      $('readerTitle').textContent=resource.title;
      /* SECURE: raw URL kabhi DOM me expose nahi hoti — canvas rendering. */
      const ro=$('readerOpen');if(ro){try{ro.removeAttribute('href');ro.removeAttribute('download')}catch(e){}}
      if(frm){frm.hidden=true;frm.src='about:blank'}
      if(docxPane){docxPane.hidden=true;docxPane.innerHTML=''}
      if(pane){pane.hidden=true;pane.innerHTML=''}
      if(isPptx&&!src.startsWith('data:')){
        /* PPTX: Google Docs Viewer inline (canvas-render nahi ho sakta) */
        if(docxPane){
          docxPane.hidden=false;
          var gurl='https://docs.google.com/gview?url='+encodeURIComponent(src)+'&embedded=true';
          docxPane.innerHTML='<iframe class="gdocs-embed" src="'+gurl+'" title="'+resource.title+'" style="width:100%;height:100%;min-height:500px;border:none"></iframe>';
        }
      }else if(isDocx&&window.mammoth){
        /* DOCX: Mammoth se HTML (no download path) */
        if(docxPane){
          docxPane.hidden=false;
          docxPane.innerHTML='<p class="docx-loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading document…</p>';
          fetch(src).then(r=>{if(!r.ok)throw new Error('fetch failed');return r.arrayBuffer()})
            .then(buf=>window.mammoth.convertToHtml({arrayBuffer:buf}))
            .then(res=>{docxPane.innerHTML=res.value||'<p class="docx-error">This document appears to be empty.</p>';applyReaderZoom()})
            .catch(()=>{docxPane.innerHTML='<p class="docx-error"><i class="fa-solid fa-triangle-exclamation"></i> This document could not be opened in the app right now. Please try again later.</p>'});
        }
      }else if(isOldDoc||isDocx){
        if(docxPane){docxPane.hidden=false;docxPane.innerHTML='<p class="docx-error"><i class="fa-solid fa-file-word"></i> Files in the older .doc format cannot be opened in the app. Please convert it to PDF or DOCX first.</p>'}
      }else{
        /* PDF / image / unknown -> SECURE CANVAS rendering (no iframe, no raw src) */
        if(pane){pane.hidden=false;pane.innerHTML='';}
        if(isPdfSrc(src,name))renderSecurePdf(pane,src,{ initialPage: currentReaderInitialPage });
        else if(isImageSrc(src))renderSecureImage(pane,src);
        else renderSecurePdf(pane,src,{ initialPage: currentReaderInitialPage });   /* unknown = mostly PDF -> canvas try */
      }
      $('readerModal').classList.add('open');
      window.bcaOverlay?.push('readerModal', () => closeReader());
      enableSecureGuards();
      applyReaderZoom();
      const vp=$('readerViewport')||document.querySelector('.reader-viewport');
      if(vp){
        vp.tabIndex=0;
        setTimeout(()=>{try{vp.focus()}catch(e){}},60);
      }
    }
    function closeReader(){
      const m=$('readerModal');
      if(m)m.classList.remove('open');
      window.bcaOverlay?.remove('readerModal');
      if(typeof updateStudentPresenceActivity==='function')updateStudentPresenceActivity('Home Library');
      clearTimeout(readerEngagementTimer);
      const timeSpent = Date.now() - (readerOpenedAt || 0);
      const wasEngaged = timeSpent >= 3500;
      if (currentReaderResource) {
        recordReadingProgress(currentReaderResource, currentReaderPage, totalReaderPages, {
          engaged: wasEngaged
        });
      }
      flushPendingReadingProgress();
      teardownReaderScrollTracking();
      destroySecurePdf();
      const f=$('readerFrame');if(f){f.src='about:blank';f.hidden=true}
      const d=$('readerDocx');if(d){d.hidden=true;d.innerHTML=''}
      const p=$('readerCanvasPane');if(p){p.hidden=true;p.innerHTML=''}
      const vp=$('readerViewport')||document.querySelector('.reader-viewport');
      if(vp){try{vp.scrollTop=0}catch(e){}}
      if(typeof updateDynamicSeo==='function')updateDynamicSeo();
      disableSecureGuards();
      fetchRecentReadingProgress();
    }
    /* ======= Secure-view guards (sirf reader/preview open hone par) =======
       - right-click (context menu) block — viewport ke andar
       - text select/copy/drag block — DOCX pane ke andar
       - Ctrl/Cmd+S, Ctrl/Cmd+P, Ctrl/Cmd+U, Ctrl/Cmd+Shift+S block
       - beforeprint: agar secure view open hai to print hone hi mat do
       NOTE: ye client-side rokk hai (casual copy rokta hai). File bytes
       server-side signed URL se hi milti hain — real enforcement wahi hai. */
    let __secureGuardsOn=false;
    function secureViewOpen(){try{const r=$('readerModal'),p=$('previewModal');return !!((r&&r.classList.contains('open'))||(p&&p.classList.contains('open')))}catch(e){return false}}
    function onSecureContextMenu(e){if(!secureViewOpen())return;try{if(e&&e.target&&e.target.closest&&(e.target.closest('.reader-viewport')||e.target.closest('#previewBody')))e.preventDefault()}catch(err){}}
    function onSecureCopyCut(e){if(!secureViewOpen())return;try{if(e&&e.target&&e.target.closest&&(e.target.closest('.reader-docx')||e.target.closest('#previewBody')))e.preventDefault()}catch(err){}}
    function onSecureDragStart(e){
      if(!secureViewOpen())return;
      try{
        /* Only block drag on media items (canvas/img/a), never on the scrollbar or viewport container */
        const tag=(e&&e.target&&e.target.tagName)||'';
        if(tag==='IMG'||tag==='CANVAS'||tag==='A'){
          e.preventDefault();
        }
      }catch(err){}
    }
    function onSecureKeyDown(e){
      if(!secureViewOpen())return;
      try{
        const k=(e.key||'').toLowerCase();
        /* F12 = devtools (browser UI, best-effort) */
        if(e.key==='F12'){e.preventDefault();e.stopPropagation();try{toast('This shortcut is disabled in the secure viewer')}catch(err){}return false}
        const mod=e.ctrlKey||e.metaKey;
        /* Ctrl+Shift+I/J/C = devtools / console (best-effort) */
        if(mod&&e.shiftKey&&(k==='i'||k==='j'||k==='c')){e.preventDefault();e.stopPropagation();return false}
        if(!mod){
          /* Desktop Keyboard Navigation: Arrow keys, Page Up/Down, Space, Home/End */
          const navKeys=['arrowdown','arrowup','pageup','pagedown',' ','space','home','end'];
          if(navKeys.includes(k)){
            const t=e.target;
            const inField=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable);
            if(!inField){
              const rModal=$('readerModal');
              if(rModal&&rModal.classList.contains('open')){
                const scroller=$('readerViewport')||document.querySelector('.reader-viewport');
                if(scroller){
                  const pageStep=Math.max(200,Math.floor(scroller.clientHeight*0.85));
                  let delta=0;
                  if(k==='arrowdown') delta=60;
                  else if(k==='arrowup') delta=-60;
                  else if(k==='pagedown'||k===' '||k==='space') delta=e.shiftKey?-pageStep:pageStep;
                  else if(k==='pageup') delta=-pageStep;
                  else if(k==='home'){scroller.scrollTo({top:0,behavior:'smooth'});e.preventDefault();return false;}
                  else if(k==='end'){scroller.scrollTo({top:scroller.scrollHeight,behavior:'smooth'});e.preventDefault();return false;}
                  if(delta!==0){
                    scroller.scrollBy({top:delta,behavior:'smooth'});
                    e.preventDefault();
                    return false;
                  }
                }
              }
            }
          }
          return;
        }
        /* S=save, P=print, U=view-source, C/X=copy/cut */
        if(k==='s'||k==='p'||k==='u'||k==='c'||k==='x'){
          const t=e.target;
          const inField=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable);
          if(inField)return;   /* form fields me normal typing chalne do */
          e.preventDefault();e.stopPropagation();
          if(k==='p'){try{toast('Printing is disabled in the secure viewer')}catch(err){}}
          return false;
        }
      }catch(err){}
    }
    function onSecureSelectStart(e){
      if(!secureViewOpen())return;
      try{
        /* Block selection only inside docx text, never on viewport or scrollbars */
        if(e&&e.target&&e.target.closest&&e.target.closest('.reader-docx'))e.preventDefault();
      }catch(err){}
    }
    function onSecureBeforePrint(e){
      if(!secureViewOpen())return;
      try{e.preventDefault()}catch(err){}
      try{toast('Printing is disabled in the secure viewer')}catch(err2){}
    }
    function enableSecureGuards(){
      if(__secureGuardsOn)return;__secureGuardsOn=true;
      try{document.body.classList.add('secure-print-block')}catch(e){}
      try{
        document.addEventListener('contextmenu',onSecureContextMenu,true);
        document.addEventListener('copy',onSecureCopyCut,true);
        document.addEventListener('cut',onSecureCopyCut,true);
        document.addEventListener('dragstart',onSecureDragStart,true);
        document.addEventListener('selectstart',onSecureSelectStart,true);
        document.addEventListener('keydown',onSecureKeyDown,true);
        window.addEventListener('beforeprint',onSecureBeforePrint);
      }catch(e){}
    }
    function disableSecureGuards(){
      if(secureViewOpen())return;   /* dono me se ek bhi khula ho to guards rakho */
      if(!__secureGuardsOn)return;__secureGuardsOn=false;
      try{document.body.classList.remove('secure-print-block')}catch(e){}
      try{
        document.removeEventListener('contextmenu',onSecureContextMenu,true);
        document.removeEventListener('copy',onSecureCopyCut,true);
        document.removeEventListener('cut',onSecureCopyCut,true);
        document.removeEventListener('dragstart',onSecureDragStart,true);
        document.removeEventListener('selectstart',onSecureSelectStart,true);
        document.removeEventListener('keydown',onSecureKeyDown,true);
        window.removeEventListener('beforeprint',onSecureBeforePrint);
      }catch(e){}
    }
    function applyReaderZoom(){const f=$('readerFrame');if(f&&!f.hidden)f.style.transform='scale('+readerZoom+')';const v=$('readerZoomVal');if(v)v.textContent=Math.round(readerZoom*100)+'%';const d=$('readerDocx');if(d&&!d.hidden)d.style.fontSize=Math.round(16*readerZoom)+'px';const cp=$('readerCanvasPane');if(cp&&!cp.hidden)cp.style.setProperty('--secure-zoom',readerZoom)}
    function readerZoomIn(){readerZoom=Math.min(3,+(readerZoom+0.25).toFixed(2));applyReaderZoom()}
    function readerZoomOut(){readerZoom=Math.max(0.5,+(readerZoom-0.25).toFixed(2));applyReaderZoom()}
    /* In-reader download button AB HATA DIYA GAYA HAI (secure view).
       Purana call kahin bacha ho to normal gated download flow me bhejo — seedha blob leak nahi. */
    async function downloadCurrentReaderFile(){
      const resource=currentReaderResource;if(!resource)return;
      if(!accountSession){requireAccount('Sign up or log in to download "'+(resource.title||'this note')+'".','download',resource.title||'');return}
      download(resource.title||'');
    }

    /* ================= SENIOR HELP REQUESTS =================
       Juniors (sem N) apne seniors (sem N+1..6) se notes/PYQ maangte hain.
       Sem 6 = koi senior nahi -> option hidden.
       ------------------------------------------------------ */
    const SENIOR_TABLE='senior_requests';
    const NOTIFY_SENIORS_URL=SUPABASE_URL+'/functions/v1/notify-seniors';
    function mySemNumber(){const v=Number(state.profileSemester||getProfileSemester()||state.sem);return(v>=1&&v<=6)?v:0}
    function myCollegeKey(){return state.college||'all'}
    function canRequestSenior(){return mySemNumber()>=1&&mySemNumber()<=5}

    let srSheetDragBound = false;
    function initSrSheetGestures(){
      // Wire PressableScale on buttons and tabs
      if(window.BCA_UI && window.BCA_UI.PressableScale){
        document.querySelectorAll('.sr-type, .sr-sheet-close, .sr-sheet-submit').forEach(el=>{
          if(!el.dataset.pressableInit){
            el.dataset.pressableInit = 'true';
            window.BCA_UI.PressableScale(el, { scale: 0.97, haptic: true });
          }
        });
      }

      if(srSheetDragBound) return;
      const sheet = $('seniorReqSheet');
      const handle = $('srSheetHandle');
      if(!sheet || !handle) return;
      srSheetDragBound = true;

      let isDragging = false;
      let startY = 0;
      let deltaY = 0;

      const onDragStart = (e) => {
        if(!sheet.classList.contains('open')) return;
        isDragging = true;
        startY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = 0;
        sheet.style.transition = 'none';
      };

      const onDragMove = (e) => {
        if(!isDragging) return;
        const currentY = e.clientY || (e.touches && e.touches[0] ? e.touches[0].clientY : 0);
        deltaY = Math.max(0, currentY - startY);
        sheet.style.transform = 'translateY(' + deltaY + 'px)';
      };

      const onDragEnd = () => {
        if(!isDragging) return;
        isDragging = false;
        sheet.style.transition = '';
        sheet.style.transform = '';
        if(deltaY > 75) {
          if(window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(10);
          else if(navigator.vibrate) navigator.vibrate(10);
          closeSeniorRequest();
        }
        deltaY = 0;
      };

      handle.addEventListener('pointerdown', onDragStart);
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd);
      window.addEventListener('pointercancel', onDragEnd);
    }

    function openSeniorRequest(){
      if(!accountSession){requireAccount('Sign up or log in to ask your seniors for notes and PYQs.','senior-request');return}
      if(!canRequestSenior()){
        if(window.BCA_UI && window.BCA_UI.Toast) window.BCA_UI.Toast.info('You\'re in the final semester, so there are no seniors to ask. You can help juniors instead!');
        else toast('You\'re in the final semester, so there are no seniors to ask. You can help juniors instead!');
        return;
      }
      // Never open the Ask a Senior sheet on top of the auth/signup gate.
      const gate=$('authGate');
      if(gate && !gate.hidden) return;
      const rg=$('srRange');if(rg)rg.textContent=String(mySemNumber()+1)+'–6';
      $('srSubject').value='';$('srMessage').value='';
      const t=document.querySelector('.sr-type.active');if(t){t.classList.remove('active')}
      const def=document.querySelector('.sr-type[data-type="notes"]');if(def)def.classList.add('active');

      if(window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(10);
      else if(navigator.vibrate) navigator.vibrate(10);

      const sheet = $('seniorReqSheet');
      const backdrop = $('srSheetBackdrop');
      if(sheet) sheet.classList.add('open');
      if(backdrop) backdrop.classList.add('open');
      window.bcaOverlay?.push('seniorReqSheet', () => closeSeniorRequest());
      initSrSheetGestures();
    }

    window.__bcaSeniorClosing = false;

    function closeSeniorRequest(){
      window.__bcaSeniorClosing = true;
      if(window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(10);
      else if(navigator.vibrate) navigator.vibrate(10);

      window.bcaOverlay?.remove('seniorReqSheet');
      const sheet = $('seniorReqSheet');
      const backdrop = $('srSheetBackdrop');
      if(sheet) sheet.classList.remove('open');
      if(backdrop) backdrop.classList.remove('open');
      const m=$('seniorReqModal');if(m)m.classList.remove('open');
      if(location.hash==='#ask-seniors'||location.hash==='#seniors'){
        try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
      }
      // Guard against the sheet being re-opened by a hash-driven route while closing settles
      setTimeout(() => { window.__bcaSeniorClosing = false; }, 300);
    }
    window.closeSeniorRequest = closeSeniorRequest;

    function setSrType(btn){
      if(window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(10);
      else if(navigator.vibrate) navigator.vibrate(10);
      document.querySelectorAll('.sr-type').forEach(b=>b.classList.remove('active'));
      if(btn)btn.classList.add('active');
    }

    async function submitSeniorRequest(event){
      event.preventDefault();
      if(window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(10);
      else if(navigator.vibrate) navigator.vibrate(10);

      if(!accountSession){requireAccount('Sign up or log in to send requests to seniors.','senior-request');return}
      const sem=mySemNumber();
      if(!canRequestSenior()){
        if(window.BCA_UI && window.BCA_UI.Toast) window.BCA_UI.Toast.info('Final-semester students cannot request material from seniors');
        else toast('Final-semester students cannot request material from seniors');
        return;
      }
      const subject=$('srSubject').value.trim();
      const message=$('srMessage').value.trim();
      if(!subject){
        if(window.BCA_UI && window.BCA_UI.Toast) window.BCA_UI.Toast.error('Please enter the subject or notes name');
        else toast('Please enter the subject or notes name');
        return;
      }
      const typeBtn=document.querySelector('.sr-type.active')||document.querySelector('.sr-type');
      const type=typeBtn?typeBtn.dataset.type:'notes';
      const btn=$('srSubmit');if(btn){btn.disabled=true;btn.textContent='Sending…'}
      try{
        if(!supabaseClient)throw new Error('no-db');
        const {data:inserted,error}=await supabaseClient.from(SENIOR_TABLE).insert({
          requester_uid:accountUid(),requester_name:getUserName(accountSession)||'A student',
          college:myCollegeKey(),semester:sem,subject:subject,type:type,message:message,status:'pending'
        }).select('id').single();
        if(error)throw error;
        const rid=inserted&&inserted.id;
        closeSeniorRequest();
        if(window.BCA_UI && window.BCA_UI.Toast) window.BCA_UI.Toast.success('Request sent to your seniors 🔔');
        else toast('Request sent to your seniors 🔔');
        // Non-blocking Admin Telegram alert (Ask Seniors / Junior Request)
        try {
          sendAdminTelegramAlert('senior_request', {
            subject: subject,
            semester: sem,
            type: type,
            message: message,
            requester_name: getUserName(accountSession) || 'A student',
            college: myCollegeKey()
          });
        } catch (_e) {}
        if(rid){try{fetch(NOTIFY_SENIORS_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_id:rid})}).catch(()=>{})}catch(e){}}
        loadSeniorHelpDelayed();
      }catch(e){
        if(window.BCA_UI && window.BCA_UI.Toast) window.BCA_UI.Toast.error('Could not send request right now');
        else toast('Could not send request right now');
      }
      finally{if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Send to seniors'}}
    }

    /* ---- Senior side: help juniors ---- */
    let seniorHelpTimer=null;
    function seniorHelpVisible(){return !isGuestMode() && mySemNumber()>=2}
    async function loadSeniorRequests(){
      const host=$('helpJuniors');if(!host)return;
      const mySem=mySemNumber();
      if(!seniorHelpVisible()){host.hidden=true;return}
      host.hidden=false;
      const listEl=$('helpJuniorsList');if(!listEl)return;
      listEl.innerHTML='<p class="help-loading">Checking for junior requests…</p>';
      try{
        if(!supabaseClient){listEl.innerHTML='<p class="help-empty">Setup needed.</p>';return}
        const {data,error}=await supabaseClient.from(SENIOR_TABLE)
          .select('*').lt('semester',mySem).in('status',['pending','notified'])
          .order('created_at',{ascending:false}).limit(20);
        if(error)throw error;
        const mine=(data||[]).filter(r=>myCollegeKey()==='all'||r.college==='all'||r.college===myCollegeKey());
        if(mine.length>0) try{setSeniorNotificationDot(true);}catch(e){}
        const countEl=$('helpJuniorsCount');
        if(countEl)countEl.textContent=mine.length?`${mine.length} junior${mine.length===1?'':'s'}`:'';
        if(!mine.length){listEl.innerHTML='<p class="help-empty">🎉 No junior requests right now. When a junior asks for material, it will appear here.</p>';return}
        listEl.innerHTML=mine.map(r=>{
          helpJuniorCache[r.id]=r;
          const semLabel='Semester '+r.semester;
          const subject=String(r.subject||'notes/PYQ').replace(/[<>&"]/g,'');
          const msg=String(r.message||'').replace(/[<>&"]/g,'');
          const typeLabel=r.type==='pyq'?'PYQ':'Notes';
          const rName=String(r.requester_name||'A student').replace(/[<>&"]/g,'');
          return `<div class="help-item">
            <div class="help-item-head"><span class="badge">${typeLabel}</span><span class="help-sem">${semLabel}</span><span class="help-by"><i class="fa-solid fa-user-graduate"></i> ${rName}</span><span class="help-time">${timeAgo(r.created_at)}</span></div>
            <strong class="help-subject">${subject}</strong>
            ${msg?`<p class="help-msg">${msg}</p>`:''}
            <div class="help-actions">
              <button class="primary" onclick="openUploadForJunior(${r.id})"><i class="fa-solid fa-cloud-arrow-up"></i> Upload</button>
              <button class="secondary" onclick="markSeniorDone(${r.id},this)"><i class="fa-solid fa-check"></i> Done</button>
            </div>
          </div>`;
        }).join('');
      }catch(e){listEl.innerHTML='<p class="help-empty">Could not load requests.</p>'}
    }
    function loadSeniorHelpDelayed(){if(seniorHelpTimer)clearTimeout(seniorHelpTimer);seniorHelpTimer=setTimeout(loadSeniorRequests,900)}
    function timeAgo(iso){try{const s=(Date.now()-new Date(iso).getTime())/1000;if(s<60)return'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago'}catch(e){return ''}}
    async function markSeniorDone(id,btn){
      if(!accountSession){requireAccount('Sign up or log in to help juniors and mark requests done.','juniors-request');return}
      if(btn){btn.disabled=true;btn.textContent='Saving…'}
      try{if(supabaseClient)await supabaseClient.from(SENIOR_TABLE).update({status:'done'}).eq('id',id)}catch(e){}
      fulfillJuniorRequest(helpJuniorCache[id],'done');
      toast('Marked done — junior ko notification chali 🔔');
      setTimeout(loadSeniorRequests,600);
    }
    /* Junior ko fulfillment push bhejo (best-effort — fail ho to chup rehna) */
    function fulfillJuniorRequest(r,kind){
      try{
        if(!r||!r.id)return;
        fetch(NOTIFY_SENIORS_URL,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({mode:'fulfilled',request_id:r.id,kind:kind})}).catch(()=>{});
      }catch(e){}
    }
    /* Junior ki request se direct upload modal pre-fill karke khulta hai */
    const helpJuniorCache={};
    let pendingHelpRequest=null; /* jab is flow se upload hoga to junior ko notification jayegi */
    function openUploadForJunior(id){
      if(!accountSession){requireAccount('Sign up or log in to upload study material for juniors.','upload');return}
      const r=helpJuniorCache[id];if(!r)return;
      pendingHelpRequest=r;
      openUpload();
      if(!$('uploadModal')||!$('uploadModal').classList.contains('open'))return; /* login needed */
      try{
        const subj=String(r.subject||'').trim();
        const semSel=document.querySelector('#uploadModal select[name="semester"]');if(semSel)semSel.value=String(r.semester);
        const typeSel=document.querySelector('#uploadModal select[name="type"]');if(typeSel)typeSel.value=(r.type==='pyq'?'pyq':'notes');
        updateUploadSubjects();
        const sub=$('uploadSubjectSelect');
        if(sub){
          let matched=false;
          if(subj){[...sub.options].forEach(o=>{if(!matched&&o.value!=='__other'&&o.value.toLowerCase()===subj.toLowerCase()){sub.value=o.value;matched=true}});}
          if(!matched)sub.value='__other';
          onUploadSubjectChange(sub);
          if(!matched){const custom=document.querySelector('#uploadModal input[name="customSubject"]');if(custom)custom.value=subj;}
        }
        const titleInput=document.querySelector('#uploadModal input[name="title"]');
        if(titleInput&&!titleInput.value.trim())titleInput.value=subj?`${subj} — ${r.type==='pyq'?'PYQ':'Notes'} (Sem ${r.semester})`:'';
      }catch(e){}
    }

    function proceedFromWelcomeToOnboarding(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const sW=$('obStepWelcome');if(sW)sW.classList.remove('active');
      const s1=$('obStep1');if(s1)s1.classList.add('active');
      const s2=$('obStep2');if(s2)s2.classList.remove('active');
      const modal=$('onboarding');if(modal)modal.classList.remove('is-welcome');
      const shell=document.querySelector('.ob-shell');if(shell)shell.classList.remove('is-welcome');
      const p1=$('obProgSeg1');if(p1)p1.classList.add('active');
      const p2=$('obProgSeg2');if(p2)p2.classList.remove('active');
      const p3=$('obProgSeg3');if(p3)p3.classList.remove('active');
      const sInp=$('onboardingSearch');if(sInp){sInp.value='';try{sInp.focus()}catch(e){}}
      renderOnboardingColleges();
    }

    function backToOnboardingWelcome(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const sW=$('obStepWelcome');if(sW)sW.classList.add('active');
      const s1=$('obStep1');if(s1)s1.classList.remove('active');
      const s2=$('obStep2');if(s2)s2.classList.remove('active');
      const sN=$('obStepNotification');if(sN)sN.classList.remove('active');
      const modal=$('onboarding');if(modal)modal.classList.add('is-welcome');
      const shell=document.querySelector('.ob-shell');if(shell)shell.classList.add('is-welcome');
    }

    function openOnboardingFlow(force=false, startStep='welcome'){
      const uid=accountUid();
      const userOnboarded=uid?(localStorage.getItem('bca-onboarded-'+uid)==='true'):false;
      const globalOnboarded=localStorage.getItem('bca-onboarded')==='true';
      const col=state.college||localStorage.getItem('bca-college');
      const sem=state.profileSemester||localStorage.getItem('bca-sem');
      const isAlreadyOnboarded=(userOnboarded||globalOnboarded)&&isValidCollegeName(col)&&isValidSemesterValue(sem);
      if(!force && isAlreadyOnboarded) return;

      hideDashboardApp();
      try{document.body.classList.add('bca-onboarding-open')}catch(e){}
      try{loadCloudColleges()}catch(e){}
      state.onboardingDone=false;
      state.onboardingSem='';
      const sInp=$('onboardingSearch');if(sInp)sInp.value='';
      const sClr=$('obSearchClear');if(sClr)sClr.hidden=true;
      toggleCustomCollegeDrawer(false);

      const sW=$('obStepWelcome');
      const s1=$('obStep1');
      const s2=$('obStep2');
      const sN=$('obStepNotification');
      const modal=$('onboarding');
      const shell=document.querySelector('.ob-shell');

      if(startStep==='welcome' && sW){
        if(modal)modal.classList.add('is-welcome');
        if(shell)shell.classList.add('is-welcome');
        sW.classList.add('active');
        if(s1)s1.classList.remove('active');
        if(s2)s2.classList.remove('active');
        if(sN)sN.classList.remove('active');
      } else if(startStep==='step2' && s2){
        if(modal)modal.classList.remove('is-welcome');
        if(shell)shell.classList.remove('is-welcome');
        if(sW)sW.classList.remove('active');
        if(s1)s1.classList.remove('active');
        s2.classList.add('active');
        if(sN)sN.classList.remove('active');
        const p1=$('obProgSeg1');if(p1)p1.classList.add('active');
        const p2=$('obProgSeg2');if(p2)p2.classList.add('active');
        const p3=$('obProgSeg3');if(p3)p3.classList.add('active');
        const p4=$('obProgSeg4');if(p4)p4.classList.remove('active');
        const track=$('obTrack');if(track)track.classList.add('step2');
        if(state.onboardingCollege && typeof chooseOnboardingCollege==='function'){
          chooseOnboardingCollege(state.onboardingCollege);
        }
      } else {
        if(modal)modal.classList.remove('is-welcome');
        if(shell)shell.classList.remove('is-welcome');
        if(sW)sW.classList.remove('active');
        if(s1)s1.classList.add('active');
        if(s2)s2.classList.remove('active');
        if(sN)sN.classList.remove('active');
        const p1=$('obProgSeg1');if(p1)p1.classList.add('active');
        const p2=$('obProgSeg2');if(p2)p2.classList.add('active');
        const p3=$('obProgSeg3');if(p3)p3.classList.remove('active');
        const p4=$('obProgSeg4');if(p4)p4.classList.remove('active');
        const track=$('obTrack');if(track)track.classList.remove('step2');
      }

      document.querySelectorAll('#onboardingSemesters .ob-sem-card').forEach(b=>b.classList.remove('selected'));
      renderOnboardingColleges();
      if(modal)modal.classList.add('open');
    }

    function showOnboardingIfNeeded(){
      const uid=accountUid();
      const userOnboarded=uid?(localStorage.getItem('bca-onboarded-'+uid)==='true'):false;
      const globalOnboarded=localStorage.getItem('bca-onboarded')==='true';
      const col=state.college||localStorage.getItem('bca-college');
      const sem=state.profileSemester||localStorage.getItem('bca-sem');
      if((userOnboarded||globalOnboarded)&&isValidCollegeName(col)&&isValidSemesterValue(sem)){
        if(localStorage.getItem('bca-tour-seen')!=='true')setTimeout(startTour,200);
        return;
      }
      if(accountSession||sessionStorage.getItem('bca-guest-mode')==='true')openOnboardingFlow(true, 'welcome');
    }

    function handleOnboardingBack(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const sN=$('obStepNotification');
      const s2=$('obStep2');
      const s1=$('obStep1');
      if(sN&&sN.classList.contains('active')){
        backToOnboardingSemester();
      }else if(s2&&s2.classList.contains('active')){
        backToOnboardingCollege();
      }else if(s1&&s1.classList.contains('active')&&$('obStepWelcome')){
        backToOnboardingWelcome();
      }else{
        const uid=accountUid();
        const userOnboarded=uid?(localStorage.getItem('bca-onboarded-'+uid)==='true'):false;
        const globalOnboarded=localStorage.getItem('bca-onboarded')==='true';
        if(userOnboarded || globalOnboarded){
          const modal=$('onboarding');if(modal)modal.classList.remove('open');
          try{document.body.classList.remove('bca-onboarding-open')}catch(e){}
          try{window.PrimeBuddy?.onDashboardEntered?.()}catch(e){}
          showDashboardApp();
        }else{
          toast('Complete setup to personalize your study desk');
        }
      }
    }

    function toggleCustomCollegeDrawer(show){
      const drawer=$('obCustomDrawer');
      const addBtn=$('obAddCustomBtn');
      if(!drawer)return;
      if(show){
        drawer.hidden=false;
        if(addBtn)addBtn.hidden=true;
        const inp=$('onboardingCustom');if(inp){inp.focus();setTimeout(()=>{try{drawer.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(e){}},120);}
      }else{
        drawer.hidden=true;
        if(addBtn)addBtn.hidden=false;
      }
    }

    function prefillCustomCollege(name){
      toggleCustomCollegeDrawer(true);
      const inp=$('onboardingCustom');
      if(inp){inp.value=name;inp.focus();}
    }

    let obSearchDebounceTimer=null;
    function handleOnboardingSearch(val){
      const sClr=$('obSearchClear');
      if(sClr)sClr.hidden=!(val&&val.trim().length>0);
      clearTimeout(obSearchDebounceTimer);
      obSearchDebounceTimer=setTimeout(()=>{
        renderOnboardingColleges(val);
      },80);
    }

    function clearOnboardingSearch(){
      const sInp=$('onboardingSearch');
      if(sInp){sInp.value='';sInp.focus();}
      const sClr=$('obSearchClear');
      if(sClr)sClr.hidden=true;
      renderOnboardingColleges('');
    }

    function getDynamicOnboardingColleges() {
      const baseColleges = (window.BCA_COLLEGES_MODULE && window.BCA_COLLEGES_MODULE.BCA_BASE_COLLEGES)
        ? window.BCA_COLLEGES_MODULE.BCA_BASE_COLLEGES
        : BCA_COLLEGES_MOD.BCA_BASE_COLLEGES;

      // 1. Valid base colleges (excluding 'all')
      const list = baseColleges.filter(c => c[0] !== 'all').map(c => [c[0], c[1]]);
      const seenNames = new Set(list.map(c => c[1].toLowerCase().trim()));
      const seenIds = new Set(list.map(c => c[0].toLowerCase().trim()));

      // 2. Approved custom colleges from Supabase custom_colleges
      if (Array.isArray(approvedCustomColleges)) {
        approvedCustomColleges.forEach(c => {
          if (!c || !c.name) return;
          const name = String(c.name).trim();
          const nameKey = name.toLowerCase();
          if (seenNames.has(nameKey)) return;

          const id = 'custom-' + (c.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
          seenNames.add(nameKey);
          seenIds.add(id);
          list.push([id, name]);
        });
      }

      // 3. Local custom submissions in this browser
      try {
        const raw = JSON.parse(localStorage.getItem('bca-custom-colleges') || '[]');
        raw.forEach(c => {
          if (Array.isArray(c) && c.length === 2 && c[1]) {
            const name = String(c[1]).trim();
            const nameKey = name.toLowerCase();
            if (!seenNames.has(nameKey)) {
              seenNames.add(nameKey);
              seenIds.add(c[0]);
              list.push(c);
            }
          }
        });
      } catch (_e) {}

      // Strict alphabetical sorting (A -> Z)
      return list.sort((a, b) => a[1].localeCompare(b[1], undefined, { sensitivity: 'base' }));
    }

    function renderOnboardingColleges(query=''){
      const container=$('onboardingList');
      if(!container)return;
      const q=(query||'').trim().toLowerCase();

      // Valid institutions with Avviare & Glocal prioritized, merged with dynamic database additions
      const allList = getDynamicOnboardingColleges();
      const filtered=q?allList.filter(c=>{
        const id=c[0].toLowerCase();
        const name=c[1].toLowerCase();
        const badge=getCollegeBadgeData(c[0],c[1]);
        const mono=badge.monogram.toLowerCase();
        return name.includes(q)||id.includes(q)||mono===q;
      }):allList;

      if(filtered.length===0){
        container.innerHTML=`
          <div class="ob-empty-state">
            <i class="fa-solid fa-building-columns"></i>
            <p style="margin:0;font-weight:600;color:var(--ink);">No college matching "<b>${escHtml(query)}</b>"</p>
            <p style="font-size:13px;color:var(--muted);margin:4px 0 0;">Use the button below to add your college</p>
          </div>`;
        return;
      }

      container.innerHTML=filtered.map(c=>{
        const isSelected=state.onboardingCollege===c[0];
        return `
          <button type="button" class="ob-college-card bca-pressable ${isSelected?'selected':''}" onclick="chooseOnboardingCollege('${c[0]}')">
            ${renderCollegeLogoBadge(c[0],c[1],{className:'ob-college-badge'})}
            <span class="ob-college-details">
              <b class="ob-college-name">${escHtml(c[1])}</b>
              <small class="ob-college-sub">BCA resources</small>
            </span>
            <i class="fa-solid ${isSelected?'fa-circle-check ob-college-check':'fa-chevron-right ob-college-arrow'}"></i>
          </button>
        `;
      }).join('');

      if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
        container.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
      }
    }

    function chooseOnboardingCollege(id){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      state.onboardingCollege=id;
      const colObj=colleges.find(c=>c[0]===id)||[id,id];
      const badge=getCollegeBadgeData(id,colObj[1]);

      // Update Step 2 Hero badge (logo image if available, else crisp royal-blue monogram)
      const badgeEl=$('obSelectedBadge');
      if(badgeEl){
        if(badge.logo){
          badgeEl.innerHTML=`<img src="${badge.logo}" alt="${escHtml(colObj[1])}">`;
          badgeEl.style.background='transparent';
        } else {
          badgeEl.textContent=badge.monogram || 'BC';
          badgeEl.style.background=badge.color || '#2563eb';
        }
      }
      const nameEl=$('obSelectedName');
      if(nameEl){
        nameEl.textContent=colObj[1];
      }

      // Do not pre-select Semester 1 by default; require explicit tap
      document.querySelectorAll('#onboardingSemesters .ob-sem-card').forEach(item => {
        const isMatch = Boolean(state.onboardingSem) && item.getAttribute('data-sem') === String(state.onboardingSem);
        item.classList.toggle('selected', isMatch);
        item.setAttribute('aria-checked', isMatch ? 'true' : 'false');
      });
      const contBtn=$('obContinueBtn');
      if(contBtn)contBtn.disabled=!isValidSemesterValue(state.onboardingSem);

      // Progress bar: step 3 active (Step 1 Welcome -> Step 2 College -> Step 3 Semester)
      const p1=$('obProgSeg1');if(p1)p1.classList.add('active');
      const p2=$('obProgSeg2');if(p2)p2.classList.add('active');
      const p3=$('obProgSeg3');if(p3)p3.classList.add('active');
      const p4=$('obProgSeg4');if(p4)p4.classList.remove('active');

      // Highlight in list
      document.querySelectorAll('#onboardingList .ob-college-card').forEach(b=>b.classList.remove('selected'));
      const activeBtn=document.querySelector(`#onboardingList button[onclick*="'${id}'"]`);
      if(activeBtn)activeBtn.classList.add('selected');

      // Switch active step (zero horizontal overflow)
      const s1=$('obStep1');if(s1)s1.classList.remove('active');
      const s2=$('obStep2');if(s2)s2.classList.add('active');
      const sN=$('obStepNotification');if(sN)sN.classList.remove('active');
      const track=$('obTrack');if(track)track.classList.add('step2');

      if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
        document.querySelectorAll('#obStep2 .bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
      }
    }

    function backToOnboardingCollege(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const p1=$('obProgSeg1');if(p1)p1.classList.add('active');
      const p2=$('obProgSeg2');if(p2)p2.classList.add('active');
      const p3=$('obProgSeg3');if(p3)p3.classList.remove('active');
      const p4=$('obProgSeg4');if(p4)p4.classList.remove('active');

      // Switch active step back to Step 1 (College Selection)
      const sN=$('obStepNotification');if(sN)sN.classList.remove('active');
      const s2=$('obStep2');if(s2)s2.classList.remove('active');
      const s1=$('obStep1');if(s1)s1.classList.add('active');
      const track=$('obTrack');if(track)track.classList.remove('step2');
    }

    function chooseOnboardingSemester(sem,button){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      state.onboardingSem=String(sem);
      document.querySelectorAll('#onboardingSemesters .ob-sem-card').forEach(item => {
        const isMatch = item.getAttribute('data-sem') === String(sem);
        item.classList.toggle('selected', isMatch);
        item.setAttribute('aria-checked', isMatch ? 'true' : 'false');
      });
      const p3=$('obProgSeg3');if(p3)p3.classList.add('active');
      const contBtn=$('obContinueBtn');if(contBtn)contBtn.disabled=false;
    }

    function handleOnboardingContinue(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      if(!isValidSemesterValue(state.onboardingSem)){
        toast('Please select your semester first');
        return;
      }
      goToOnboardingNotification();
    }
    window.handleOnboardingContinue = handleOnboardingContinue;

    function goToOnboardingNotification(){
      const s2=$('obStep2');if(s2)s2.classList.remove('active');
      const sN=$('obStepNotification');if(sN)sN.classList.add('active');

      const p1=$('obProgSeg1');if(p1){p1.classList.remove('active');p1.classList.add('completed');}
      const p2=$('obProgSeg2');if(p2){p2.classList.remove('active');p2.classList.add('completed');}
      const p3=$('obProgSeg3');if(p3){p3.classList.remove('active');p3.classList.add('completed');}
      const p4=$('obProgSeg4');if(p4){p4.classList.remove('completed');p4.classList.add('active');}

      if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
        document.querySelectorAll('#obStepNotification .bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
      }

      // Proactively check or request permission if supported without blocking
      if(typeof window.Notification !== 'undefined' && Notification.permission === 'granted'){
        try{
          localStorage.setItem('bcaprime_notifications_enabled','true');
          localStorage.setItem('bca-notifications-enabled','true');
          localStorage.setItem('bca-notify-choice','on');
          if(state) state.notificationsEnabled = true;
        }catch(e){}
      }
    }
    window.goToOnboardingNotification = goToOnboardingNotification;

    function backToOnboardingSemester(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      const sN=$('obStepNotification');if(sN)sN.classList.remove('active');
      const s2=$('obStep2');if(s2)s2.classList.add('active');

      const p1=$('obProgSeg1');if(p1){p1.classList.add('active');p1.classList.remove('completed');}
      const p2=$('obProgSeg2');if(p2){p2.classList.add('active');p2.classList.remove('completed');}
      const p3=$('obProgSeg3');if(p3){p3.classList.add('active');p3.classList.remove('completed');}
      const p4=$('obProgSeg4');if(p4){p4.classList.remove('active');p4.classList.remove('completed');}

      if(window.BCA_UI&&typeof window.BCA_UI.initPressable==='function'){
        document.querySelectorAll('#obStep2 .bca-pressable').forEach(el=>window.BCA_UI.initPressable(el));
      }
    }
    window.backToOnboardingSemester = backToOnboardingSemester;

    function handleSkipNotifications(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();
      try {
        localStorage.setItem('bca-notifications-prompted', 'true');
        localStorage.setItem('bca-notify-choice', 'off');
        const uid = accountUid();
        if(uid) localStorage.setItem('bca-notify-choice-' + uid, 'off');
      } catch(e) {}
      finishOnboarding();
    }
    window.handleSkipNotifications = handleSkipNotifications;

    function handleAllowNotifications(){
      if(window.BCA_UI&&typeof window.BCA_UI.triggerLightHaptic==='function')window.BCA_UI.triggerLightHaptic();

      let advanced = false;
      const advance = () => {
        if(advanced) return;
        advanced = true;
        finishOnboarding();
      };

      const markGranted = () => {
        try {
          localStorage.setItem('bcaprime_notifications_enabled', 'true');
          localStorage.setItem('bca-notifications-enabled', 'true');
          localStorage.setItem('bca-notify-choice', 'on');
          localStorage.setItem('bca-notifications-prompted', 'true');
          if(state) state.notificationsEnabled = true;
          const uid = accountUid();
          if(uid) localStorage.setItem('bca-notify-choice-' + uid, 'on');
        } catch(e) {}
        if(typeof syncNotifyToggleState === 'function') syncNotifyToggleState();
        if(typeof window.bcaSyncNotificationState === 'function'){
          try { window.bcaSyncNotificationState(); } catch(e) {}
        }
        if(window.BCA_UI&&typeof window.BCA_UI.showToast==='function'){
          window.BCA_UI.showToast('Notifications enabled!', 'success');
        }
      };

      const markDenied = () => {
        try {
          localStorage.setItem('bcaprime_notifications_enabled', 'false');
          localStorage.setItem('bca-notifications-enabled', 'false');
          localStorage.setItem('bca-notify-choice', 'off');
          localStorage.setItem('bca-notifications-prompted', 'true');
          if(state) state.notificationsEnabled = false;
          const uid = accountUid();
          if(uid) localStorage.setItem('bca-notify-choice-' + uid, 'off');
        } catch(e) {}
        if(typeof syncNotifyToggleState === 'function') syncNotifyToggleState();
      };

      if(typeof window.Notification !== 'undefined' && typeof Notification.requestPermission === 'function'){
        try {
          const timeoutId = setTimeout(advance, 1000);
          const handleResult = (perm) => {
            clearTimeout(timeoutId);
            if(perm === 'granted'){
              markGranted();
            } else if(perm === 'denied'){
              markDenied();
            }
            advance();
          };

          const res = Notification.requestPermission(handleResult);
          if(res && typeof res.then === 'function'){
            res.then(handleResult).catch(err => {
              clearTimeout(timeoutId);
              advance();
            });
            return;
          }
          return;
        } catch(e) {
          console.warn('Notification permission request error:', e);
        }
      }

      markGranted();
      advance();
    }
    window.handleAllowNotifications = handleAllowNotifications;

    function ensureCollegeOption(id){const college=colleges.find(c=>c[0]===id);const cf=$('collegeFilter');if(!college||!cf||cf.querySelector(`option[value="${id}"]`))return;const option=document.createElement('option');option.value=college[0];option.textContent=college[1];cf.append(option)}
    function completeOnboarding(id){
      if(state.onboardingDone)return;
      state.onboardingDone=true;
      state.college=id;
      const chosenSem=state.onboardingSem?String(state.onboardingSem):(state.profileSemester||'1');
      try{
        localStorage.setItem('bca-college',id);
        localStorage.setItem('bca-sem',chosenSem);
        localStorage.setItem('bca-onboarded','true');
        const uid=accountUid();
        if(uid){
          localStorage.setItem('bca-college-'+uid,id);
          localStorage.setItem('bca-sem-'+uid,chosenSem);
          localStorage.setItem('bca-onboarded-'+uid,'true');
        }
        if(isGuestMode()){
          localStorage.setItem('bca-guest-onboarded','true');
        }
        sessionStorage.removeItem('bca-is-new-signup');
      }catch(error){console.warn('Could not save preferences.',error)}
      if(chosenSem){
        saveProfileSemester(chosenSem);
      } else {
        try{saveProfileToAccount()}catch(e){}
      }
      try{$('onboarding').classList.remove('open');$('onboarding').classList.remove('is-welcome');document.querySelector('.ob-shell')?.classList.remove('is-welcome')}catch(error){}
      try{document.body.classList.remove('bca-onboarding-open')}catch(e){}
      try{
        updateSemesterOptions();
        if($('collegeLabel')) $('collegeLabel').textContent=(colleges.find(c=>c[0]===id)||colleges[0])[1];
        syncNavSemBadge();
        syncProfileUI();
        syncPrimeFinderUI();
        renderSubjectFilter();
        render();
      }catch(error){console.warn('Library refresh skipped.',error)}
      saveProfileToAccount();
      showDashboardApp();
      setTimeout(startTour,200);
      try{
        window.dispatchEvent(new CustomEvent('bca:auth-state-changed',{detail:{state:'onboarding-complete'}}));
        if(localStorage.getItem('bca-tour-seen')==='true'){
          window.PrimeBuddy?.onDashboardEntered?.();
        }
        window.PrimeBuddy?.startOnboardingIntroTimer?.(17000);
      }catch(e){}
    }
    function finishOnboarding(){
      if(state.onboardingDone)return;
      if(!isValidCollegeName(state.onboardingCollege)){toast('Please choose a valid college first');return}
      const chosenSem = state.onboardingSem || state.profileSemester;
      if(!isValidSemesterValue(chosenSem)){toast('Please choose your semester first');return}
      completeOnboarding(state.onboardingCollege);
    }
    async function addOnboardingCollege(){
      const input=$('onboardingCustom');
      const name=input?input.value.trim():'';
      if(!isValidCollegeName(name)){
        toast('Please enter a valid college or university name.');
        if(input)input.focus();
        return;
      }
      const college=await submitCustomCollegeWorkflow(name);
      if(!college){
        toast('Please enter a valid college or university name.');
        if(input)input.focus();
        return;
      }
      if(input)input.value='';
      toggleCustomCollegeDrawer(false);
      renderOnboardingColleges();
      if(college)chooseOnboardingCollege(college[0]);
    }
    const tourSteps=[
      {icon:'fa-magnifying-glass',title:'Search anything',text:'Find notes, question papers and study material for any subject with one quick search.'},
      {icon:'fa-sliders',title:'Smart filters',text:'Narrow results by your college, year, semester and material type in seconds.'},
      {icon:'fa-layer-group',title:'Semester shelf',text:'Tap your semester to jump straight into the material your syllabus needs.'},
      {icon:'fa-bookmark',title:'Save & download',text:'Bookmark favourites and download files to study anytime, even offline.'}
    ];
    let tourIndex=0;
    function startTour(){
      try{if(localStorage.getItem('bca-tour-seen')==='true')return}catch(error){}
      try{if($('onboarding').classList.contains('open'))return}catch(error){}
      try{$('tour').hidden=false;document.body.style.overflow='hidden'}catch(error){try{localStorage.setItem('bca-tour-seen','true')}catch(ignored){}return}
      tourIndex=0;renderTourStep()
    }
    function renderTourStep(){
      const step=tourSteps[tourIndex]||tourSteps[0];
      try{
        $('tourIcon').className=`fa-solid ${step.icon}`;
        $('tourTitle').textContent=step.title;
        $('tourText').textContent=step.text;
        $('tourBack').hidden=tourIndex===0;
        $('tourNext').innerHTML=tourIndex===tourSteps.length-1?'Get started <i class="fa-solid fa-check"></i>':'Next <i class="fa-solid fa-arrow-right"></i>';
        $('tourDots').innerHTML=tourSteps.map((item,index)=>`<span class="${index===tourIndex?'active':''}"></span>`).join('');
        const stage=$('tourStage');if(stage){stage.classList.remove('slide-in');void stage.offsetWidth;stage.classList.add('slide-in')}
      }catch(error){console.warn('Tour step skipped.',error)}
    }
    function nextTourStep(){if(tourIndex>=tourSteps.length-1){finishTour();return}tourIndex+=1;renderTourStep()}
    function previousTourStep(){if(tourIndex<=0)return;tourIndex-=1;renderTourStep()}
    function finishTour(){
      try{localStorage.setItem('bca-tour-seen','true')}catch(error){}
      try{$('tour').hidden=true}catch(error){}
      try{document.body.style.overflow=''}catch(error){}
      try{
        window.dispatchEvent(new CustomEvent('bca:auth-state-changed',{detail:{state:'tour-finished'}}));
        window.PrimeBuddy?.onDashboardEntered?.();
      }catch(e){}
    }
    function skipTour(){finishTour()}
    window.skipTour=skipTour;window.nextTourStep=nextTourStep;window.previousTourStep=previousTourStep;
    const _tourSkipEl=document.getElementById('tourSkipBtn');if(_tourSkipEl)_tourSkipEl.addEventListener('click',skipTour);
    (function bindTourGestures(){
      let startX=0;
      const active=()=>{const t=$('tour');return t&&!t.hidden};
      document.addEventListener('touchstart',event=>{if(active())startX=event.touches[0].clientX},{passive:true});
      document.addEventListener('touchend',event=>{if(!active())return;const delta=event.changedTouches[0].clientX-startX;if(Math.abs(delta)<50)return;if(delta<0)nextTourStep();else previousTourStep()},{passive:true});
      document.addEventListener('keydown',event=>{if(!active())return;if(event.key==='ArrowRight')nextTourStep();else if(event.key==='ArrowLeft')previousTourStep();else if(event.key==='Escape')skipTour()});
    })();
    new MutationObserver(() => {
      if (!$('onboarding').classList.contains('open') && localStorage.getItem('bca-onboarded') === 'true' && localStorage.getItem('bca-tour-seen') !== 'true') {
        setTimeout(startTour, 200);
      }
    }).observe($('onboarding'), { attributes: true, attributeFilter: ['class'] });
    let deferredInstallPrompt;
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      deferredInstallPrompt = event;
      $('installButton').hidden = false;
      const fib=document.getElementById('footerInstallButton');if(fib)fib.hidden=false;
      setTimeout(() => {
        if (deferredInstallPrompt) $('installBanner').classList.add('show');
      }, 3000);
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      $('installButton').hidden = true;
      const fib2=document.getElementById('footerInstallButton');if(fib2)fib2.hidden=true;
      $('installBanner').classList.remove('show');
      toast('BCAPrime installed');
    });
    async function installApp(){
      if (!deferredInstallPrompt) return;
      $('installBanner').classList.remove('show');
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('installButton').hidden = true;
      const fib3=document.getElementById('footerInstallButton');if(fib3)fib3.hidden=true;
    }
    function dismissInstallBanner(){
      $('installBanner').classList.remove('show');
    }
    if ('serviceWorker' in navigator) {
      /* ===== PWA Auto-update =====
         Har load par + har ghante + tab wapas khulne par update check hota hai.
         Naya SW install hote hi (skipWaiting) controller badal jata hai aur page
         ek baar khud reload ho jata hai — installed PWA users ko naya code milta
         rehta hai bina manual kuch kiye. */
      let __bcaReloading=false;
      navigator.serviceWorker.addEventListener('controllerchange',()=>{
        if(__bcaReloading)return;
        __bcaReloading=true;
        try{sessionStorage.setItem('bca-auto-updated','true')}catch(e){}
        location.reload();
      });
      window.addEventListener('load',()=>{
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(reg=>{
          const check=()=>{try{reg.update().catch(()=>{})}catch(e){}};
          check();
          setInterval(check,3600000); /* har 1 ghante */
          document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
          reg.addEventListener('updatefound',()=>{
            const nw=reg.installing;if(!nw)return;
            nw.addEventListener('statechange',()=>{
              if(nw.state==='installed'&&navigator.serviceWorker.controller)console.info('[BCAPrime] naya version install ho raha hai…');
            });
          });
        }).catch(error => console.info('PWA service worker unavailable.', error.message));
      });
      try{if(sessionStorage.getItem('bca-auto-updated')==='true'){sessionStorage.removeItem('bca-auto-updated');setTimeout(()=>toast('App updated ✅'),1200)}}catch(e){}
    }
    setTimeout(() => {
      showOnboardingIfNeeded();
    }, 1200);
/* ============================================================
   LOST & FOUND (campus lost/found board)
   ============================================================ */
const LOST_FOUND_TABLE='lost_found';
const LOST_FOUND_CLAIMS_TABLE='lost_found_claims';
const LF_MAX_DAILY=3;
const LF_NOTIFY_SECRET=(typeof window!=='undefined'&&window.__lfSecret?window.__lfSecret:'');
const LF_NOTIFY_URL=(typeof SUPABASE_URL!=='undefined'?SUPABASE_URL:'')+'/functions/v1/notify-lostfound';
const LOST_FOUND_CATEGORIES=[
  {value:'phone',label:'Phone',icon:'fa-mobile-screen',emoji:'📱'},
  {value:'wallet',label:'Wallet',icon:'fa-wallet',emoji:'👛'},
  {value:'bottle',label:'Water Bottle',icon:'fa-bottle-water',emoji:'🍶'},
  {value:'bag',label:'Bag / Backpack',icon:'fa-bag-shopping',emoji:'🎒'},
  {value:'keys',label:'Keys',icon:'fa-key',emoji:'🔑'},
  {value:'laptop',label:'Laptop',icon:'fa-laptop',emoji:'💻'},
  {value:'books',label:'Books / Notes',icon:'fa-book',emoji:'📚'},
  {value:'idcard',label:'ID / Library Card',icon:'fa-id-card',emoji:'🪪'},
  {value:'earphones',label:'Earphones / Headphones',icon:'fa-headphones',emoji:'🎧'},
  {value:'spectacles',label:'Spectacles',icon:'fa-glasses',emoji:'👓'},
  {value:'watch',label:'Watch',icon:'fa-clock',emoji:'⌚'},
  {value:'stationery',label:'Stationery',icon:'fa-pen',emoji:'✏️'},
  {value:'other',label:'Other',icon:'fa-circle-question',emoji:'📦'}
];
let lfCache=[];
let lfLoaded=false;
let lfType='all';
let lfPostMode='lost';
let lfImageFile=null;
let lfClaimed=new Set();
function lfEscape(s){return typeof escHtml==='function'?escHtml(s):String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m])}
function lfCatMeta(value){const c=LOST_FOUND_CATEGORIES.find(x=>x.value===value);return c||LOST_FOUND_CATEGORIES[LOST_FOUND_CATEGORIES.length-1]}
function lfItemName(p){if(p.category==='other'&&(p.custom_category||'').trim())return p.custom_category;return lfCatMeta(p.category).label}
function lfTimeAgo(iso){if(!iso)return '';try{const d=new Date(iso);const s=Math.floor((Date.now()-d.getTime())/1000);if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago'}catch(e){return ''}}
function lfCurrentCollege(){return (typeof myCollegeKey==='function')?myCollegeKey():('all')}
function scrollToLostFound(){const sec=$('lostFound');if(!sec)return;sec.scrollIntoView({behavior:'smooth',block:'start'});loadLostFoundIfNeeded()}
function loadLostFoundIfNeeded(){if(lfLoaded){renderLostFoundFeed();return}loadLostFound(false)}
function renderLostFoundSkeleton(){
  const host=$('lostFoundFeed');const empty=$('lostFoundEmpty');if(!host)return;
  if(empty)empty.hidden=true;
  host.innerHTML=[1,2,3].map(()=>
    '<div class="lf-card lf-skeleton-card" style="pointer-events:none">'+
      '<div class="bca-skeleton" style="width:72px;height:72px;border-radius:12px;flex-shrink:0"></div>'+
      '<div style="flex:1;display:flex;flex-direction:column;gap:8px">'+
        '<div style="display:flex;gap:8px;align-items:center"><div class="bca-skeleton" style="width:58px;height:22px;border-radius:999px"></div><div class="bca-skeleton" style="width:78px;height:22px;border-radius:6px"></div></div>'+
        '<div class="bca-skeleton" style="width:40%;height:18px;border-radius:6px"></div>'+
        '<div class="bca-skeleton" style="width:75%;height:14px;border-radius:6px"></div>'+
        '<div style="display:flex;gap:12px;margin-top:auto;padding-top:6px"><div class="bca-skeleton" style="width:110px;height:14px;border-radius:6px"></div><div class="bca-skeleton" style="width:70px;height:14px;border-radius:6px"></div></div>'+
      '</div>'+
    '</div>'
  ).join('');
}
async function loadLostFound(force){
  if(!supabaseClient)return;
  if(!force&&lfLoaded){renderLostFoundFeed();return}
  renderLostFoundSkeleton();
  try{
    const {data,error}=await supabaseClient.from(LOST_FOUND_TABLE).select('*').neq('status','removed').order('id',{ascending:false}).limit(100);
    if(error)throw error;
    lfCache=data||[];
    lfLoaded=true;
    const fsel=$('lfCategoryFilter');
    if(fsel&&fsel.options.length===1){LOST_FOUND_CATEGORIES.forEach(c=>{const o=document.createElement('option');o.value=c.value;o.textContent=c.label;fsel.appendChild(o)})}
    renderLostFoundFeed();
  }catch(error){console.warn('Lost & Found load failed.',error.message);renderLostFoundFeed()}
}
function lfVisibleCollege(post){const c=String(post.college||'all');const mine=lfCurrentCollege();return c==='all'||mine==='all'||c===mine}
let lfFilterDebounceTimer=null;
function applyLostFoundFilters(){clearTimeout(lfFilterDebounceTimer);lfFilterDebounceTimer=setTimeout(()=>{renderLostFoundFeed()},200)}
function setLostFoundType(type,btn){
  document.querySelectorAll('.lf-tabs .lf-tab').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-selected','false')});
  if(btn){btn.classList.add('active');btn.setAttribute('aria-selected','true')}
  lfType=type;
  renderLostFoundFeed();
}
function renderLostFoundFeed(){
  const host=$('lostFoundFeed');const empty=$('lostFoundEmpty');if(!host)return;
  const q=($('lfSearch')?String($('lfSearch').value||''):'').toLowerCase().trim();
  const fsel=$('lfCategoryFilter');const fcat=fsel?String(fsel.value||'all'):'all';
  let items=lfCache.filter(p=>lfVisibleCollege(p)&&p.status!=='pending'&&(lfType==='all'||p.type===lfType)&&(fcat==='all'||p.category===fcat));
  if(q){items=items.filter(p=>{const hay=(lfItemName(p)+' '+(p.description||'')+' '+(p.location||'')+' '+(p.category==='other'?p.custom_category:'')).toLowerCase();return hay.indexOf(q)!==-1})}
  if(!items.length){host.innerHTML='';if(empty)empty.hidden=false;return}
  if(empty)empty.hidden=true;
  host.innerHTML=items.map(p=>lfCardHtml(p)).join('');
  if(typeof window!=='undefined'&&window.BCA_UI&&window.BCA_UI.PressableScale){
    host.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.PressableScale(el));
  }
}
function lfCardHtml(p){
  const meta=lfCatMeta(p.category);const itemName=lfItemName(p);
  const thumb=p.image_url?('<img src="'+lfEscape(p.image_url)+'" alt="" loading="lazy">'):('<i class="fa-solid '+meta.icon+'"></i>');
  const who=p.poster_avatar?('<img src="'+lfEscape(p.poster_avatar)+'" alt="">'):('<i class="fa-solid fa-user-graduate"></i>');
  const badgeCls=p.type==='lost'?'lf-lost':'lf-found';
  const label=p.type==='lost'?'LOST':'FOUND';
  let statusBadge='';
  if(p.status==='resolved')statusBadge='<span class="lf-badge lf-done">Resolved</span>';
  else if(p.status==='claimed')statusBadge='<span class="lf-badge lf-claimed">Claimed</span>';
  return '<div class="lf-card bca-pressable" onclick="openLostFoundDetail('+p.id+')" role="button" tabindex="0" aria-label="'+label+' '+lfEscape(itemName)+'">'+
    '<div class="lf-card-thumb">'+thumb+'</div>'+
    '<div class="lf-card-body">'+
      '<div class="lf-card-top"><span class="lf-badge '+badgeCls+'">'+label+'</span>'+statusBadge+'<span class="lf-cat-chip"><i class="fa-solid '+meta.icon+'"></i> '+lfEscape(meta.label)+'</span></div>'+
      '<span class="lf-card-title">'+lfEscape(itemName)+'</span>'+
      '<span class="lf-card-desc">'+lfEscape(p.description)+'</span>'+
      '<div class="lf-card-meta">'+
        '<span><i class="fa-solid fa-location-dot"></i>'+lfEscape(p.location)+'</span>'+
        '<span><i class="fa-solid fa-clock"></i>'+lfTimeAgo(p.created_at)+'</span>'+
        '<span class="lf-who">'+who+lfEscape(p.poster_name||'Student')+'</span>'+
      '</div>'+
    '</div>'+
  '</div>';
}
function openLostFoundPost(type){
  if(!requireAccount('Log in to post in Lost & Found.','lostfound'))return;
  if(typeof accountSession!=='undefined'&&accountSession&&accountSession.emailVerified===false){toast('Verify your email before posting');return}
  reopenLfForm(type);
  const m=$('lostFoundModal');if(m)m.classList.add('open');
  loadLostFoundIfNeeded();
}
function quickLostFound(type,category){openLostFoundPost(type);const catSel=$('lfCategory');if(catSel&&category)catSel.value=category;onLfCategoryChange(catSel)}
function reopenLfForm(type){
  setLfModeUI(type||'lost');
  const catSel=$('lfCategory');if(catSel)catSel.value='';onLfCategoryChange(catSel);
  const desc=$('lfDesc');if(desc)desc.value='';
  const loc=$('lfLocation');if(loc)loc.value='';
  const when=$('lfWhen');if(when){try{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());when.value=d.toISOString().slice(0,16)}catch(e){}}
  const contact=$('lfContact');if(contact)contact.value=(accountSession&&accountSession.email)?accountSession.email:'';
  clearLfImage();
  const msg=$('lfMessage');if(msg)msg.textContent='';
  const sb=$('lfSubmitBtn');if(sb){sb.disabled=false;sb.innerHTML='<i class="fa-solid fa-paper-plane"></i> Post'}
}
function setLfModeUI(type){lfPostMode=type;document.querySelectorAll('.lf-type-btn').forEach(b=>b.classList.remove('active'));const btn=document.querySelector('.lf-type-btn[data-type="'+type+'"]');if(btn)btn.classList.add('active')}
function setPostType(btn){if(btn)setLfModeUI(btn.dataset.type)}
function onLfCategoryChange(sel){
  const custom=sel&&sel.value==='other';
  const inp=$('lfCustomCategory');
  const lab=document.querySelector('.lf-custom-label');
  if(inp)inp.hidden=!custom;
  if(lab)lab.hidden=!custom;
  if(custom&&inp)inp.setAttribute('required','');else if(inp)inp.removeAttribute('required');
  updateLfCategoryTrigger(sel?sel.value:'');
}
function updateLfCategoryTrigger(val){
  const iconEl=$('lfCatTriggerIcon');
  const labelEl=$('lfCatTriggerLabel');
  const trigger=$('lfCategoryTrigger');
  if(!labelEl)return;
  const cat=LOST_FOUND_CATEGORIES.find(c=>c.value===val);
  if(cat){
    if(iconEl)iconEl.textContent=cat.emoji||'📦';
    labelEl.textContent=cat.label;
    if(trigger)trigger.classList.add('has-value');
  }else{
    if(iconEl)iconEl.textContent='📦';
    labelEl.textContent='Select a category\u2026';
    if(trigger)trigger.classList.remove('has-value');
  }
}
function selectLfCategory(val){
  if(typeof triggerLightHaptic==='function')triggerLightHaptic(10);
  else if(typeof navigator!=='undefined'&&navigator.vibrate)try{navigator.vibrate(10)}catch(e){}
  const catSel=$('lfCategory');
  if(catSel)catSel.value=val;
  onLfCategoryChange(catSel);
  closeLfCategoryPicker();
}
function renderLfCategoryPickerItems(){
  const list=$('lfCategoryList');
  if(!list)return;
  const currentVal=($('lfCategory')&&$('lfCategory').value)||'';
  list.innerHTML=LOST_FOUND_CATEGORIES.map(cat=>{
    const isSelected=cat.value===currentVal;
    return '<div class="lf-cat-item bca-pressable '+(isSelected?'selected':'')+'" role="radio" aria-checked="'+isSelected+'" data-value="'+cat.value+'" onclick="selectLfCategory(\''+cat.value+'\')">'+
      '<div class="lf-cat-item-left">'+
        '<div class="lf-cat-icon-wrap"><span class="lf-cat-emoji">'+(cat.emoji||'📦')+'</span></div>'+
        '<span class="lf-cat-name">'+lfEscape(cat.label)+'</span>'+
      '</div>'+
      '<div class="lf-cat-indicator" aria-hidden="true">'+
        '<svg class="lf-cat-checkmark" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">'+
          '<polyline points="20 6 9 17 4 12"></polyline>'+
        '</svg>'+
      '</div>'+
    '</div>';
  }).join('');
  if(typeof window!=='undefined'&&window.BCA_UI&&window.BCA_UI.PressableScale){
    list.querySelectorAll('.bca-pressable').forEach(el=>window.BCA_UI.PressableScale(el));
  }
}
function openLfCategoryPicker(){
  renderLfCategoryPickerItems();
  const m=$('lfCategoryPickerModal');
  if(m)m.classList.add('open');
  const trigger=$('lfCategoryTrigger');
  if(trigger)trigger.setAttribute('aria-expanded','true');
}
function closeLfCategoryPicker(){
  const m=$('lfCategoryPickerModal');
  if(m)m.classList.remove('open');
  const trigger=$('lfCategoryTrigger');
  if(trigger)trigger.setAttribute('aria-expanded','false');
}
window.openLfCategoryPicker=openLfCategoryPicker;
window.closeLfCategoryPicker=closeLfCategoryPicker;
window.selectLfCategory=selectLfCategory;
function showLfImage(input){
  const f=input&&input.files&&input.files[0];
  if(!f)return;
  const ALLOWED_IMG=/\.(jpe?g|png|webp|heic)$/i;
  if(!ALLOWED_IMG.test(f.name)){
    toast('Only image files (JPG, PNG, WebP, HEIC) are supported.');
    clearLfImage();
    return;
  }
  if(f.size>5*1024*1024){
    toast('Image is too large (max 5MB).');
    clearLfImage();
    return;
  }
  lfImageFile=f;
  const name=$('lfImageName');
  if(name)name.textContent=f.name;
  const r=new FileReader();
  r.onloadend=()=>{const thumb=$('lfThumb');if(thumb)thumb.src=r.result;const wrap=$('lfThumbWrap');if(wrap)wrap.hidden=false};
  r.readAsDataURL(f);
}
function removeLfImage(e){if(e)try{e.preventDefault()}catch(x){}clearLfImage()}
function clearLfImage(){lfImageFile=null;const inp=$('lfImage');if(inp)inp.value='';const name=$('lfImageName');if(name)name.textContent='Attach a photo';const thumb=$('lfThumb');if(thumb)thumb.src='';const wrap=$('lfThumbWrap');if(wrap)wrap.hidden=true}
function closeLostFoundModal(){closeModals()}
async function lfPostsToday(){
  if(!supabaseClient)return 0;
  try{const {data,error}=await supabaseClient.rpc('lost_found_posts_today',{p_uid:accountUid()});if(error)throw error;return Number(data)||0}
  catch(e){try{const {count,error}=await supabaseClient.from(LOST_FOUND_TABLE).select('*',{count:'exact',head:true}).eq('poster_uid',accountUid()).gte('created_at',new Date(Date.now()-29*60*60*1000).toISOString());if(!error&&typeof count==='number')return count}catch(x){}return 0}
}
async function submitLostFoundPost(event){
  event.preventDefault();
  if(!accountSession){toast('Please log in to post');return}
  if(accountSession.emailVerified===false){toast('Verify your email before posting');return}
  const btn=$('lfSubmitBtn');const msg=$('lfMessage');
  const catSel=$('lfCategory');const cat=catSel?String(catSel.value||''):'';
  const custom=cat==='other'?(($('lfCustomCategory')&&$('lfCustomCategory').value)||'').trim():'';
  if(!cat){if(msg)msg.textContent='Please choose a category.';return}
  if(cat==='other'&&!custom){if(msg)msg.textContent='Please type the item name.';return}
  const desc=($('lfDesc').value||'').trim();
  const location=($('lfLocation').value||'').trim();
  if(!desc){if(msg)msg.textContent='Please add a short description.';return}
  if(!location){if(msg)msg.textContent='Please add the location.';return}
  const contact=($('lfContact').value||'').trim()||(accountSession.email||'');
  if(btn){btn.disabled=true;btn.textContent='Posting\u2026'}
  try{
    const todayCount=await lfPostsToday();
    if(todayCount>=LF_MAX_DAILY){toast('Daily limit reached (max '+LF_MAX_DAILY+' posts/day)');if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Post'}return}
    let image_url='';
    if(lfImageFile){
      const ext=(lfImageFile.name.split('.').pop()||'png').toLowerCase().replace(/[^a-z0-9]/g,'')||'png';
      if(!/^(jpe?g|png|webp|heic)$/i.test(ext)){
        toast('Invalid image type. Only JPG, PNG, and WebP are allowed.');
        if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Post'}
        return;
      }
      if(lfImageFile.size>5*1024*1024){
        toast('Image is too large (max 5MB).');
        if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Post'}
        return;
      }
      const path='lost/'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
      const {error:upErr}=await supabaseClient.storage.from('lossfound').upload(path,lfImageFile,{contentType:lfImageFile.type||'image/'+ext});
      if(upErr)throw upErr;
      const {data:pub}=supabaseClient.storage.from('lossfound').getPublicUrl(path);
      image_url=(pub&&pub.publicUrl)?pub.publicUrl:'';
    }
    const row={type:lfPostMode,category:cat,custom_category:custom,description:desc,location:location,image_url:image_url,college:lfCurrentCollege(),poster_uid:accountUid(),poster_name:getUserName(accountSession)||'A student',poster_avatar:(accountSession.photoURL||''),contact:contact,status:'pending'};
    /* NOTE: .select() ka use nahi karte — pending rows anon ko select
       policy se visible nahi hain, isliye RETURNING fail hota hai.
       Insert silent success hi kaafi hai (push admin approve par hoga). */
    const {error}=await supabaseClient.from(LOST_FOUND_TABLE).insert(row);
    if(error)throw error;
    // Non-blocking Admin Telegram alert (Lost & Found)
    try {
      sendAdminTelegramAlert('lost_found', {
        type: row.type,
        category: lfItemName(row) || row.category,
        custom_category: row.custom_category,
        location: row.location,
        description: row.description,
        college: row.college,
        poster_name: row.poster_name,
        contact: row.contact
      });
    } catch (_e) {}
    closeLostFoundModal();
    toast('Post sent for review — approve hone par sabko alert jayega ✅');
    loadLostFound(true);
    /* Push admin APPROVE karne par jaata hai (notify-lostfound) — yahan nahi */
  }catch(e){
    if(msg)msg.textContent='Could not post right now.';
    if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Post'}
  }
}
async function openLostFoundDetail(id){
  if(!supabaseClient)return;
  let p=lfCache.find(x=>String(x.id)===String(id));
  if(!p){try{const {data,error}=await supabaseClient.from(LOST_FOUND_TABLE).select('*').eq('id',id).maybeSingle();if(error)throw error;if(!data){toast('Post not found');return}p=data}catch(e){toast('Could not load post');return}}
  const mine=String(p.poster_uid||'')===accountUid();
  const meta=lfCatMeta(p.category);const itemName=lfItemName(p);
  const label=p.type==='lost'?'LOST':'FOUND';const badgeCls=p.type==='lost'?'lf-lost':'lf-found';
  const canSee=p.status==='resolved'||mine||lfClaimed.has(String(p.id));
  let contactHtml='';
  if(p.contact){contactHtml=mine
    ? ('<span class="lf-contact-note"><i class="fa-solid fa-envelope"></i> Contact: '+lfEscape(p.contact)+' <small>(you posted this)</small></span>')
    : (canSee?('<span class="lf-contact-note"><i class="fa-solid fa-envelope"></i> Contact: '+lfEscape(p.contact)+'</span>'):('<span class="lf-contact-note">Contact info is shown after you claim \u270B</span>'));}
  const statusHtml=p.status==='resolved'?('<span class="lf-badge lf-done">Resolved \u2705</span>'):(p.status==='claimed'?('<span class="lf-badge lf-claimed">Claimed</span>'):'');
  let actions='';
  if(p.status==='active'){
    if(p.type==='found'&&!mine)actions+='<button class="primary" onclick="claimLostFound('+p.id+',\'mine\')"><i class="fa-solid fa-hand"></i> This is Mine!</button>';
    if(p.type==='lost'&&!mine)actions+='<button class="primary" onclick="claimLostFound('+p.id+',\'found\')"><i class="fa-solid fa-hand-holding-heart"></i> I Found It!</button>';
    if(mine)actions+='<button class="secondary lf-resolve" onclick="resolveLostFound('+p.id+')"><i class="fa-solid fa-circle-check"></i> Mark as Resolved</button>';
  } else if(p.status==='resolved'){actions='<span class="lf-contact-note"><i class="fa-solid fa-shield-halved"></i> This has been resolved.</span>'}
  const who=p.poster_avatar?('<img src="'+lfEscape(p.poster_avatar)+'" alt="" style="width:26px;height:26px;border-radius:50%;object-fit:cover">'):('<i class="fa-solid fa-user-graduate"></i>');
  const head=$('lfDetailHead');if(head)head.textContent=(p.type==='lost'?'Lost item':'Found item')+' \u2014 '+itemName;
  const body=$('lfDetailBody');if(!body)return;
  body.innerHTML=
    '<div class="lf-detail-top"><span class="lf-badge '+badgeCls+'">'+label+'</span>'+statusHtml+'</div>'+
    (p.image_url?('<img class="lf-detail-thumb" src="'+lfEscape(p.image_url)+'" alt="">'):'')+
    '<p class="lf-detail-desc"><b>'+lfEscape(itemName)+'</b> \u2014 '+lfEscape(p.description||'')+'</p>'+
    '<div class="lf-card-meta">'+
      '<span><i class="fa-solid fa-location-dot"></i>'+lfEscape(p.location)+'</span>'+
      '<span><i class="fa-solid fa-clock"></i>'+lfTimeAgo(p.created_at)+'</span>'+
      '<span class="lf-who">'+who+lfEscape(p.poster_name||'Student')+'</span>'+
    '</div>'+
    contactHtml+
    '<div class="lf-detail-actions">'+actions+'</div>';
  const m=$('lostFoundDetailModal');if(m)m.classList.add('open');
}
function closeLostFoundDetail(){closeModals()}
/* ============================================================
   LOST & FOUND STORAGE & LIFECYCLE HELPERS
   ============================================================ */

/**
 * Dedicated helper to wipe images directly from Supabase Storage bucket 'lossfound'
 * Accepts a full public URL, bucket path, or array of URLs/paths.
 */
async function wipeLostFoundImageFromStorage(imageUrls) {
  if (!supabaseClient || !imageUrls) return;
  const list = Array.isArray(imageUrls) ? imageUrls : [imageUrls];
  const paths = [];

  for (const item of list) {
    if (!item || typeof item !== 'string') continue;
    let path = item.trim();
    // Match /lossfound/<path> from Supabase storage public URL
    const match = path.match(/\/lossfound\/(.+)$/);
    if (match) {
      path = match[1].split('?')[0].split('#')[0];
    } else if (path.startsWith('http')) {
      const idx = path.indexOf('/lossfound/');
      if (idx !== -1) path = path.slice(idx + '/lossfound/'.length).split('?')[0].split('#')[0];
    }
    if (path && !path.startsWith('http')) {
      paths.push(decodeURIComponent(path));
    }
  }

  if (!paths.length) return;
  try {
    const { data, error } = await supabaseClient.storage.from('lossfound').remove(paths);
    if (error) console.warn('[BCAPrime] lossfound storage image remove note:', error.message);
    else console.info('[BCAPrime] Wiped', paths.length, 'lossfound image(s) from storage.');
  } catch (err) {
    console.warn('[BCAPrime] wipeLostFoundImageFromStorage err:', err);
  }
}
window.wipeLostFoundImageFromStorage = wipeLostFoundImageFromStorage;

/**
 * App-Open Check-in for Lost & Found posts pending confirmation:
 * Whenever post creator opens the app while an item is in 'claimed_pending_confirm',
 * prompt them with a clean mobile slide-up sheet.
 */
let lfActiveCheckinPost = null;
async function checkLostFoundPendingClaims() {
  if (!supabaseClient || !accountUid()) return;
  try {
    const { data, error } = await supabaseClient
      .from(LOST_FOUND_TABLE)
      .select('*')
      .eq('poster_uid', accountUid())
      .eq('claim_status', 'claimed_pending_confirm')
      .limit(1);

    if (!error && data && data.length) {
      promptLfClaimCheckin(data[0]);
    }
  } catch (err) {
    console.warn('[BCAPrime] checkLostFoundPendingClaims error:', err);
  }
}

function promptLfClaimCheckin(post) {
  lfActiveCheckinPost = post;
  const modal = $('lfClaimConfirmModal');
  if (!modal) return;
  const itemName = lfItemName(post);
  const typeLabel = (post.type === 'found' ? 'Found' : 'Lost');
  const msgEl = $('lfClaimConfirmMsg');
  if (msgEl) {
    msgEl.innerHTML = `Update on your <b>${typeLabel}</b> item: <b>${escHtml(itemName)}</b> &mdash; Did you receive / hand over the item?`;
  }
  const badgeEl = $('lfClaimConfirmBadge');
  if (badgeEl) {
    badgeEl.innerHTML = `<span class="lf-badge ${post.type === 'lost' ? 'lf-lost' : 'lf-found'}">${typeLabel.toUpperCase()}</span> <span class="lf-badge lf-claimed">Claim Pending Confirmation</span>`;
  }

  const gotItBtn = $('lfClaimGotItBtn');
  if (gotItBtn) {
    gotItBtn.onclick = () => handleLfClaimConfirmation(true);
  }
  const notYetBtn = $('lfClaimNotYetBtn');
  if (notYetBtn) {
    notYetBtn.onclick = () => handleLfClaimConfirmation(false);
  }

  if (modal.parentElement !== document.body) document.body.appendChild(modal);
  modal.classList.add('open');
  if (window.BCA_UI && window.BCA_UI.triggerLightHaptic) window.BCA_UI.triggerLightHaptic(15);
}

function closeLfClaimConfirm() {
  const modal = $('lfClaimConfirmModal');
  if (modal) modal.classList.remove('open');
  lfActiveCheckinPost = null;
}

async function handleLfClaimConfirmation(confirmedReceived) {
  if (!lfActiveCheckinPost || !supabaseClient) return;
  const post = lfActiveCheckinPost;
  const gotItBtn = $('lfClaimGotItBtn');
  const notYetBtn = $('lfClaimNotYetBtn');
  if (gotItBtn) gotItBtn.disabled = true;
  if (notYetBtn) notYetBtn.disabled = true;

  try {
    if (confirmedReceived) {
      // Option 1: "Yes, Got It! (Remove Post)"
      // 1. Wipe image from Supabase Storage
      if (post.image_url) {
        await wipeLostFoundImageFromStorage(post.image_url);
      }
      // 2. Delete database post record completely (zero storage waste)
      await supabaseClient.from(LOST_FOUND_TABLE).delete().eq('id', post.id);

      closeLfClaimConfirm();
      toast('Item marked resolved & removed. Storage cleaned up! ✅');
      loadLostFound(true);
    } else {
      // Option 2: "Not Yet (Re-Notify College)"
      // 1. Reset claim_status to 'active'
      await supabaseClient.from(LOST_FOUND_TABLE).update({
        claim_status: 'active',
        status: 'active'
      }).eq('id', post.id);

      // 2. Re-notify all students in that specific college via campus push / alert
      if (typeof LF_NOTIFY_URL !== 'undefined') {
        try {
          fetch(LF_NOTIFY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ post_id: post.id, college: post.college, mode: 're-notify', secret: LF_NOTIFY_SECRET })
          }).catch(() => {});
        } catch (_e) {}
      }

      closeLfClaimConfirm();
      toast('Item reactivated! Re-alerted your college students 🔔');
      loadLostFound(true);
    }
  } catch (err) {
    console.error('[BCAPrime] handleLfClaimConfirmation error:', err);
    toast('Could not update status right now.');
  } finally {
    if (gotItBtn) gotItBtn.disabled = false;
    if (notYetBtn) notYetBtn.disabled = false;
  }
}
window.closeLfClaimConfirm = closeLfClaimConfirm;

async function claimLostFound(id,kind){
  if(!requireAccount('Log in to claim an item.','lostfound'))return;
  if(!supabaseClient)return;
  const claimBtn=[].slice.call(document.querySelectorAll('.lf-detail-actions .primary'))[0];
  if(claimBtn){claimBtn.disabled=true;claimBtn.textContent='Sending\u2026'}
  try{
    const {error}=await supabaseClient.from(LOST_FOUND_CLAIMS_TABLE).insert({post_id:id,claimant_uid:accountUid(),claimant_name:getUserName(accountSession)||'A student',kind:kind}).select().single();
    if(error){
      if(error.code==='23505'||String(error.message||'').indexOf('duplicate')!==-1){toast('You already claimed this item');}
      else throw error;
      return;
    }
    // Mark item claim_status = 'claimed_pending_confirm' with claimed_by and claimed_at
    await supabaseClient.from(LOST_FOUND_TABLE).update({
      status: 'claimed',
      claim_status: 'claimed_pending_confirm',
      claimed_by: accountUid(),
      claimed_at: new Date().toISOString()
    }).eq('id', id);

    lfClaimed.add(String(id));
    closeLostFoundDetail();
    toast('Claim sent! Contact info is now revealed to you.');
    const p=lfCache.find(x=>String(x.id)===String(id));
    if(p&&String(p.poster_uid||'')&&typeof SEND_PUSH_FUNCTION_URL!=='undefined'){
      const k=kind==='mine'?'claims it is theirs':'says they found it';
      try{fetch(SEND_PUSH_FUNCTION_URL,{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_PUBLISHABLE_KEY,'Authorization':'Bearer '+SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({title:(kind==='mine'?'\u{1F6A8} ':'\u{1F7E2} ')+'Someone '+k,body:lfItemName(p)+' \u2014 '+(p.location||''),tag:'lostfound-claim-'+id,url:'/index.html#lostfound-'+id,uid:String(p.poster_uid),secret:LF_NOTIFY_SECRET})}).catch(()=>{})}catch(e){}
    }
  }catch(e){toast('Could not send claim right now')}
}
async function resolveLostFound(id){
  if(!accountSession)return;
  if(!supabaseClient)return;
  try{
    const p=lfCache.find(x=>String(x.id)===String(id));
    if(p&&p.image_url){
      await wipeLostFoundImageFromStorage(p.image_url);
    }
    await supabaseClient.from(LOST_FOUND_TABLE).delete().eq('id',id).eq('poster_uid',accountUid());
    toast('Marked as resolved & post removed ✓');
    closeLostFoundDetail();
    loadLostFound(true);
  }catch(e){toast('Could not resolve right now')}
}
function handleLostFoundHash(){try{const h=location.hash||'';const m=h.match(/^#lostfound-(\d+)$/);if(m)openLostFoundDetail(Number(m[1]));if(h==='#feedback'&&typeof openFeedback==='function'){openFeedback();try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}}}catch(e){}}
window.addEventListener('hashchange',handleLostFoundHash);
setTimeout(handleLostFoundHash,1100);

/* ================= Resource Report modal & submission ================= */
function openReportModal(dbId, rawTitle){
  const resource=resources.find(x=>(dbId&&x.dbId===dbId)||rcId(x.title)===rcId(rawTitle)||x.title===rawTitle);
  const targetId=(resource&&resource.dbId)||dbId||null;
  const title=(resource&&resource.title)||rawTitle||'Resource';
  const modal=$('reportModal');
  if(!modal)return;
  const idInput=$('reportResourceId');if(idInput)idInput.value=targetId||'';
  const titleEl=$('reportResourceTitle');if(titleEl)titleEl.textContent=title;
  const reasonSel=$('reportReason');if(reasonSel)reasonSel.value='';
  const customWrap=$('reportCustomReasonWrap');if(customWrap)customWrap.hidden=true;
  const customInput=$('reportCustomReason');if(customInput)customInput.value='';
  const detailsInput=$('reportDetails');if(detailsInput)detailsInput.value='';
  const msgEl=$('reportMessage');if(msgEl){msgEl.textContent='';msgEl.className='account-message';}
  const btn=$('reportSubmitBtn');if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Submit Report';}
  closeModals();
  modal.classList.add('open');
}
function closeReportModal(){const m=$('reportModal');if(m)m.classList.remove('open')}
function onReportReasonChange(selectEl){
  const wrap=$('reportCustomReasonWrap');if(!wrap)return;
  wrap.hidden=selectEl.value!=='Other';
  if(!wrap.hidden){const input=$('reportCustomReason');if(input)input.focus();}
}
async function submitResourceReport(event){
  event.preventDefault();
  const resId=$('reportResourceId').value;
  const resTitle=($('reportResourceTitle').textContent||'').trim();
  const selectReason=$('reportReason').value;
  const customReason=($('reportCustomReason')&&$('reportCustomReason').value||'').trim();
  const reason=(selectReason==='Other'&&customReason)?customReason:selectReason;
  const details=($('reportDetails').value||'').trim();
  const msgEl=$('reportMessage');
  const btn=$('reportSubmitBtn');
  if(!reason){if(msgEl){msgEl.textContent='Please select or describe the issue.';msgEl.className='account-message error';}return;}
  if(btn){btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Submitting\u2026';}
  if(msgEl)msgEl.textContent='';
  try{
    if(!supabaseClient)throw new Error('Database service unavailable.');
    let targetResourceId=resId?Number(resId):null;
    if(!targetResourceId&&resTitle){
      const match=resources.find(x=>x.title===resTitle||rcId(x.title)===rcId(resTitle));
      if(match&&match.dbId)targetResourceId=match.dbId;
    }
    const reporterUid=accountUid()||'';
    const sessionName=(accountSession&&(accountSession.displayName||(accountSession.user_metadata&&accountSession.user_metadata.name)))||'';
    const reporterName=String(sessionName||(accountSession?'Student':'Guest student')).slice(0,120);
    const reporterEmail=getUploaderEmail()||(accountSession&&accountSession.email)||'';
    const payload={
      resource_id:targetResourceId,
      resource_title:resTitle,
      reason:reason,
      details:details.slice(0,500),
      reporter_uid:reporterUid,
      reporter_name:reporterName,
      reporter_email:reporterEmail,
      status:'open'
    };
    const {error}=await supabaseClient.from('resource_reports').insert(payload);
    if(error)throw error;
    closeReportModal();
    toast('Report submitted \u{1F64F} Thank you! Our team will review and fix it.');
  }catch(err){
    console.error('[BCAPrime] Report submit error:',err);
    if(msgEl){msgEl.textContent='Submission failed: '+(err&&err.message?err.message:'Please try again.');msgEl.className='account-message error';}
    else{toast('Could not submit report right now.');}
  }finally{
    if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane"></i> Submit Report';}
  }
}

/* ============================================================
   Quick Actions Routes & Juniors Request Modal Handlers
   ============================================================ */
function openCodeLabRoute() {
  if (typeof updateStudentPresenceActivity === 'function') updateStudentPresenceActivity('Code Lab');
  try {
    if (location.hash !== '#codelab') {
      history.pushState(null, '', '#codelab');
    }
  } catch (e) { location.hash = '#codelab'; }
  if (typeof openCodeLab === 'function') {
    openCodeLab();
  }
}
window.openCodeLabRoute = openCodeLabRoute;

function openMockTestsRoute() {
  if (typeof updateStudentPresenceActivity === 'function') updateStudentPresenceActivity('Mock Test');
  try {
    if (location.hash !== '#mocktests') {
      history.pushState(null, '', '#mocktests');
    }
  } catch (e) { location.hash = '#mocktests'; }
  if (typeof openMockTestHub === 'function') {
    openMockTestHub();
  }
}
window.openMockTestsRoute = openMockTestsRoute;

function openSeniorRequestRoute() {
  if (typeof updateStudentPresenceActivity === 'function') updateStudentPresenceActivity('Ask Seniors');
  setSeniorNotificationDot(false);
  if (isGuestMode()) {
    requireAccount('Sign up or log in to ask your seniors for notes and PYQs.', 'senior-request');
    return;
  }
  try {
    if (location.hash !== '#ask-seniors') {
      history.pushState(null, '', '#ask-seniors');
    }
  } catch (e) { location.hash = '#ask-seniors'; }
  openSeniorRequest();
}
window.openSeniorRequestRoute = openSeniorRequestRoute;

function openLostFoundRoute() {
  try {
    if (location.hash !== '#lostfound') {
      history.pushState(null, '', '#lostfound');
    }
  } catch (e) { location.hash = '#lostfound'; }
  scrollToLostFound();
}
window.openLostFoundRoute = openLostFoundRoute;

function openJuniorsRequestRoute() {
  if (isGuestMode()) {
    requireAccount('Sign up or log in to view and help junior student requests.', 'juniors-request');
    return;
  }
  try {
    if (location.hash !== '#juniors-request') {
      history.pushState(null, '', '#juniors-request');
    }
  } catch (e) { location.hash = '#juniors-request'; }
  openJuniorsRequest();
}
window.openJuniorsRequestRoute = openJuniorsRequestRoute;

function openJuniorsRequest() {
  if (isGuestMode()) {
    requireAccount('Sign up or log in to view and help junior student requests.', 'juniors-request');
    return;
  }
  const modal = $('juniorsReqModal');
  if (!modal) return;
  modal.classList.add('open');
  renderJuniorsModal();
}
window.openJuniorsRequest = openJuniorsRequest;

function closeJuniorsRequest() {
  const modal = $('juniorsReqModal');
  if (modal) modal.classList.remove('open');
  if (location.hash === '#juniors-request' || location.hash === '#juniors') {
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch (e) {}
  }
}
window.closeJuniorsRequest = closeJuniorsRequest;

async function renderJuniorsModal() {
  const container = $('juniorsReqContent');
  if (!container) return;
  const mySem = mySemNumber();

  if (mySem === 1) {
    container.innerHTML = `
      <div class="jr-placeholder-card">
        <div class="jr-placeholder-icon"><i class="fa-solid fa-graduation-cap"></i></div>
        <h3>You're in Semester 1!</h3>
        <p>As a first-semester student, you don't have junior batches yet. You can ask your seniors for notes and PYQs whenever you need help.</p>
        <button class="primary" type="button" onclick="closeJuniorsRequest();openSeniorRequest()"><i class="fa-solid fa-users"></i> Ask seniors for notes</button>
      </div>`;
    return;
  }

  container.innerHTML = '<p class="help-loading" style="padding:24px 0;text-align:center"><i class="fa-solid fa-spinner fa-spin"></i> Checking for junior requests…</p>';

  try {
    if (!supabaseClient) {
      container.innerHTML = `
        <div class="jr-placeholder-card">
          <div class="jr-placeholder-icon"><i class="fa-solid fa-circle-info"></i></div>
          <h3>Offline Mode</h3>
          <p>Please connect to internet to view real-time junior requests.</p>
        </div>`;
      return;
    }

    const query = supabaseClient.from(SENIOR_TABLE)
      .select('*')
      .in('status', ['pending', 'notified'])
      .order('created_at', { ascending: false })
      .limit(20);

    if (mySem >= 2) {
      query.lt('semester', mySem);
    }

    const { data, error } = await query;
    if (error) throw error;

    const mine = (data || []).filter(r => myCollegeKey() === 'all' || r.college === 'all' || r.college === myCollegeKey());

    if (!mine.length) {
      container.innerHTML = `
        <div class="jr-placeholder-card">
          <div class="jr-placeholder-icon"><i class="fa-solid fa-circle-check" style="color:#22c55e"></i></div>
          <h3>All caught up! 🎉</h3>
          <p>No junior requests right now. When a junior asks for material, it will appear here so you can help.</p>
          <button class="primary" type="button" onclick="closeJuniorsRequest();openUpload()"><i class="fa-solid fa-cloud-arrow-up"></i> Share study material</button>
        </div>`;
      return;
    }

    container.innerHTML = mine.map(r => {
      helpJuniorCache[r.id] = r;
      const semLabel = 'Semester ' + r.semester;
      const subject = String(r.subject || 'notes/PYQ').replace(/[<>&"]/g, '');
      const msg = String(r.message || '').replace(/[<>&"]/g, '');
      const typeLabel = r.type === 'pyq' ? 'PYQ' : 'Notes';
      const rName = String(r.requester_name || 'A student').replace(/[<>&"]/g, '');
      return `<div class="help-item">
        <div class="help-item-head">
          <span class="badge">${typeLabel}</span>
          <span class="help-sem">${semLabel}</span>
          <span class="help-by"><i class="fa-solid fa-user-graduate"></i> ${rName}</span>
          <span class="help-time">${timeAgo(r.created_at)}</span>
        </div>
        <strong class="help-subject">${subject}</strong>
        ${msg ? `<p class="help-msg">${msg}</p>` : ''}
        <div class="help-actions">
          <button class="primary" type="button" onclick="closeJuniorsRequest();openUploadForJunior(${r.id})"><i class="fa-solid fa-cloud-arrow-up"></i> Upload</button>
          <button class="secondary" type="button" onclick="markSeniorDone(${r.id},this)"><i class="fa-solid fa-check"></i> Done</button>
        </div>
      </div>`;
    }).join('');
  } catch (e) {
    container.innerHTML = `
      <div class="jr-placeholder-card">
        <div class="jr-placeholder-icon"><i class="fa-solid fa-triangle-exclamation" style="color:#ef4444"></i></div>
        <h3>Could not load requests</h3>
        <p>There was an issue loading requests. Please try again in a moment.</p>
        <button class="secondary" type="button" onclick="renderJuniorsModal()"><i class="fa-solid fa-rotate-right"></i> Retry</button>
      </div>`;
  }
}
window.renderJuniorsModal = renderJuniorsModal;

/* ============================================================
   BCAPrime — Dynamic Client-Side SEO Engine
   Keeps document title, social meta, and screen states updated
   ============================================================ */
const BASE_DOCUMENT_TITLE = 'BCAPrime | Free BCA Notes, Previous Year Papers (PYQs) & Study Library';

function updateDynamicSeo(customTitle) {
  try {
    if (customTitle) {
      document.title = customTitle;
      return;
    }
    const h = (location.hash || '').toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const sem = params.get('sem') || (typeof state !== 'undefined' && state && state.sem && state.sem !== 'all' ? state.sem : null);
    const type = params.get('type') || (typeof state !== 'undefined' && state && state.type && state.type !== 'all' ? state.type : null);
    const query = params.get('q') || (typeof state !== 'undefined' && state && state.query ? state.query : null);

    if (h === '#mocktests' || h === '#mocktest') {
      document.title = 'BCA Mock Tests & Practice Quizzes | BCAPrime';
    } else if (h === '#juniors-request' || h === '#juniors') {
      document.title = 'Help Juniors — Student Requests | BCAPrime';
    } else if (h === '#ask-seniors' || h === '#seniors') {
      document.title = 'Ask Seniors — BCA Study Support | BCAPrime';
    } else if (h === '#lostfound' || h === '#lost-and-found') {
      document.title = 'Campus Lost & Found | BCAPrime';
    } else if (query) {
      document.title = 'Search: "' + query + '" | BCAPrime Library';
    } else if (sem && type) {
      const typeLabel = type === 'pyq' ? 'Previous Year Questions (PYQs)' : 'Notes';
      document.title = 'BCA Semester ' + sem + ' ' + typeLabel + ' | BCAPrime';
    } else if (sem) {
      document.title = 'BCA Semester ' + sem + ' Notes & Papers | BCAPrime';
    } else if (type === 'pyq') {
      document.title = 'BCA Previous Year Question Papers (PYQs) | BCAPrime';
    } else if (type === 'notes') {
      document.title = 'BCA Study Notes — All Semesters | BCAPrime';
    } else {
      document.title = BASE_DOCUMENT_TITLE;
    }
  } catch (e) {}
}
window.updateDynamicSeo = updateDynamicSeo;

function handleQuickActionRoutes() {
  try {
    const h = (location.hash || '').toLowerCase();
    if (h === '#mocktests' || h === '#mocktest') {
      if (typeof openMockTestHub === 'function') openMockTestHub();
    } else if (h === '#juniors-request' || h === '#juniors') {
      openJuniorsRequest();
    } else if (h === '#ask-seniors' || h === '#seniors') {
      if (!window.__bcaSeniorClosing) openSeniorRequest();
    } else if (h === '#lostfound' || h === '#lost-and-found') {
      scrollToLostFound();
    } else if (h.startsWith('#resource-')) {
      const resId = location.hash.slice('#resource-'.length).trim();
      if (typeof previewResource === 'function') previewResource(resId);
    }
    updateDynamicSeo();
  } catch (e) {}
}
window.addEventListener('hashchange', handleQuickActionRoutes);
setTimeout(handleQuickActionRoutes, 1200);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data && event.data.type === 'push-clicked' && event.data.url) {
      const url = event.data.url;
      const hashIdx = url.indexOf('#');
      if (hashIdx !== -1) {
        location.hash = url.slice(hashIdx);
      }
    }
  });
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => updateDynamicSeo());
} else {
  updateDynamicSeo();
}

/* ============================================================
   Recently Joined Peers Strip Engine
   ============================================================ */
(function() {
  const DISMISS_KEY   = "bca-recent-peers-dismiss-count";
  const HIDDEN_KEY    = "bca-recent-peers-hidden";
  const NOTE_KEY      = "bca-has-opened-note";

  /* ── helpers ─────────────────────────────────────────────── */
  function _normalizeStr(s) {
    return String(s || "").trim().toLowerCase();
  }

  function _isGuest() {
    try {
      return typeof isGuestMode === "function" ? isGuestMode() : (sessionStorage.getItem("bca-guest-mode") === "true" || !window.accountSession);
    } catch(e) {
      return true;
    }
  }

  function _getCurrentUserIdentity() {
    const uids = new Set();
    const emails = new Set();
    const names = new Set();

    try {
      if (typeof accountUid === "function") {
        const u = accountUid();
        if (u) uids.add(String(u).trim());
      }
    } catch(e) {}

    let session = null;
    try {
      session = window.accountSession || (typeof accountSession !== "undefined" ? accountSession : null);
    } catch(e) {}

    if (session) {
      if (session.uid) uids.add(String(session.uid).trim());
      if (session.id) uids.add(String(session.id).trim());
      if (session.user_id) uids.add(String(session.user_id).trim());

      if (session.email) emails.add(_normalizeStr(session.email));
      if (session.user_metadata && session.user_metadata.email) emails.add(_normalizeStr(session.user_metadata.email));

      if (session.displayName) names.add(_normalizeStr(session.displayName));
      if (session.name) names.add(_normalizeStr(session.name));
      if (session.display_name) names.add(_normalizeStr(session.display_name));
      if (session.user_metadata && session.user_metadata.full_name) names.add(_normalizeStr(session.user_metadata.full_name));
      if (session.user_metadata && session.user_metadata.name) names.add(_normalizeStr(session.user_metadata.name));
    }

    try {
      const profCache = JSON.parse(localStorage.getItem("bca-profile-cache") || "{}");
      if (profCache.email) emails.add(_normalizeStr(profCache.email));
      if (profCache.name) names.add(_normalizeStr(profCache.name));
    } catch(e) {}

    try {
      const uName = localStorage.getItem("bca-username");
      if (uName) names.add(_normalizeStr(uName));
    } catch(e) {}

    try {
      const domName = document.getElementById("profileIdName")?.textContent;
      if (domName && domName.trim().toLowerCase() !== "guest") names.add(_normalizeStr(domName));
      const domMail = document.getElementById("profileIdMail")?.textContent;
      if (domMail && !domMail.toLowerCase().includes("guest") && domMail.includes("@")) emails.add(_normalizeStr(domMail));
    } catch(e) {}

    // If guest mode flag is explicitly true and no session/token/cache, guest
    const guestFlag = sessionStorage.getItem("bca-guest-mode") === "true";
    const hasAuth = !guestFlag && (uids.size > 0 || emails.size > 0 || names.size > 0);
    return { uids, emails, names, hasAuth };
  }

  function _isSelfPeer(peer, ident) {
    if (!ident || !ident.hasAuth) return false;
    const pUid = String(peer.uid || peer.id || peer.user_id || "").trim();
    if (pUid && ident.uids.has(pUid)) return true;

    const pEmail = _normalizeStr(peer.email);
    if (pEmail && ident.emails.has(pEmail)) return true;

    const pName = _normalizeStr(peer.name || peer.display_name);
    if (pName && ident.names.has(pName)) return true;

    return false;
  }

  function _collegeBadge(collegeId) {
    try {
      if (window.BCA_COLLEGES_MODULE && typeof window.BCA_COLLEGES_MODULE.getCollegeBadgeData === "function") {
        return window.BCA_COLLEGES_MODULE.getCollegeBadgeData(collegeId) || { monogram: (collegeId||"").toUpperCase().slice(0,2), color: "#6366f1" };
      }
    } catch(e) {}
    return { monogram: (collegeId||"").toUpperCase().slice(0,2) || "??", color: "#6366f1" };
  }

  function _collegeName(collegeId) {
    try {
      if (window.BCA_COLLEGES_MODULE && typeof window.BCA_COLLEGES_MODULE.formatCollegeName === "function") {
        return window.BCA_COLLEGES_MODULE.formatCollegeName(collegeId) || collegeId || "";
      }
    } catch(e) {}
    return collegeId || "";
  }

  function _escape(s) {
    return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  /* ── skeleton placeholders ───────────────────────────────── */
  function showRecentPeersSkeletons() {
    const strip = document.getElementById("recentPeersStrip");
    if (!strip) return;
    strip.innerHTML = `<div class="peer-marquee-track peer-skeleton-track">${[0,1,2].map(() => `
      <div class="peer-card peer-card-skeleton">
        <div class="peer-card-top">
          <div class="peer-avatar-wrapper"><div class="bca-skeleton" style="width:44px;height:44px;border-radius:50%;flex-shrink:0"></div></div>
          <div class="peer-student-meta" style="flex:1;gap:6px;display:flex;flex-direction:column">
            <div class="bca-skeleton" style="height:13px;border-radius:6px;width:70%"></div>
            <div class="bca-skeleton" style="height:11px;border-radius:6px;width:45%"></div>
          </div>
        </div>
        <div class="peer-card-college-row" style="margin-top:8px;gap:6px;display:flex;align-items:center">
          <div class="bca-skeleton" style="height:20px;width:34px;border-radius:6px"></div>
          <div class="bca-skeleton" style="height:13px;border-radius:6px;flex:1"></div>
        </div>
      </div>`).join("")}</div>`;
  }

  /* ── build one peer card HTML (no timestamp) ────────────── */
  function _buildPeerCard(p) {
    const badge = _collegeBadge(p.college);
    const initials = (_escape(p.name)||"??").slice(0,2).toUpperCase();
    const avatarHtml = p.avatar_url
      ? `<img class="peer-avatar-img" src="${_escape(p.avatar_url)}" alt="${_escape(p.name)}" loading="lazy" onerror="this.style.display=none;this.nextElementSibling.style.display=flex">`
      : "";
    const fallbackStyle = p.avatar_url ? "display:none" : "";
    return `
      <div class="peer-card bca-pressable" role="listitem" tabindex="0">
        <div class="peer-card-top">
          <div class="peer-avatar-wrapper">
            ${avatarHtml}
            <div class="peer-avatar-fallback" style="background:${_escape(badge.color)};${fallbackStyle}">${initials}</div>
          </div>
          <div class="peer-student-meta">
            <span class="peer-student-name">${_escape(p.name)}</span>
          </div>
        </div>
        <div class="peer-card-college-row">
          ${renderCollegeLogoBadge(p.college, _collegeName(p.college), { className: "peer-college-badge" })}
          <span class="peer-college-text">${_escape(_collegeName(p.college))}</span>
          ${p.semester ? `<span class="peer-sem-badge">Sem ${_escape(String(p.semester))}</span>` : ""}
        </div>
      </div>`;
  }

  /* ── marquee loop state & touch/drag gesture handling ─────── */
  let _marqueeRAF      = null;
  let _marqueePaused   = false;
  let _marqueeOffset   = 0;
  let _marqueeTrack    = null;
  let _resumeTimer     = null;
  let _isDragging      = false;
  let _startX          = 0;
  let _dragMoved       = false;

  const MARQUEE_SPEED  = 0.95; // px per frame (~57px/s at 60fps, noticeably smooth and lively)

  function _stopMarquee() {
    if (_marqueeRAF) { cancelAnimationFrame(_marqueeRAF); _marqueeRAF = null; }
  }

  function _applyTransform() {
    if (!_marqueeTrack) return;
    const halfW = _marqueeTrack.scrollWidth / 2;
    if (halfW > 0) {
      while (_marqueeOffset < 0) _marqueeOffset += halfW;
      while (_marqueeOffset >= halfW) _marqueeOffset -= halfW;
    }
    _marqueeTrack.style.transform = "translateX(-" + _marqueeOffset + "px)";
  }

  function _startMarquee() {
    _stopMarquee();
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    function step() {
      if (!_marqueeTrack || !_marqueeTrack.isConnected) { _stopMarquee(); return; }
      if (!_marqueePaused && !_isDragging) {
        const halfW = _marqueeTrack.scrollWidth / 2;
        if (halfW > 0) {
          _marqueeOffset += MARQUEE_SPEED;
          while (_marqueeOffset >= halfW) _marqueeOffset -= halfW;
          while (_marqueeOffset < 0) _marqueeOffset += halfW;
          _marqueeTrack.style.transform = "translateX(-" + _marqueeOffset + "px)";
        }
      }
      _marqueeRAF = requestAnimationFrame(step);
    }
    _marqueeRAF = requestAnimationFrame(step);
  }

  function _pauseMarquee() {
    _marqueePaused = true;
    if (_resumeTimer) { clearTimeout(_resumeTimer); _resumeTimer = null; }
  }

  function _scheduleResume(delayMs = 1500) {
    if (_resumeTimer) clearTimeout(_resumeTimer);
    _resumeTimer = setTimeout(() => {
      _marqueePaused = false;
      _resumeTimer = null;
    }, delayMs);
  }

  /* ── render peer cards with infinite loop ────────────────── */
  function renderRecentPeers(peers) {
    const strip = document.getElementById("recentPeersStrip");
    if (!strip) return;

    _stopMarquee();
    _marqueeOffset = 0;
    if (_resumeTimer) { clearTimeout(_resumeTimer); _resumeTimer = null; }
    _marqueePaused = false;
    _isDragging = false;

    // Filter out active logged in user strictly
    const ident = _getCurrentUserIdentity();
    const filteredPeers = peers.filter(p => !_isSelfPeer(p, ident));
    if (!filteredPeers.length) {
      const section = document.getElementById("recentPeersSection");
      if (section) section.hidden = true;
      return;
    }

    const cardsHtml = filteredPeers.map(_buildPeerCard).join("");
    const needsLoop = filteredPeers.length >= 2;
    strip.innerHTML = `<div class="peer-marquee-track">${cardsHtml}${needsLoop ? cardsHtml : ""}</div>`;
    _marqueeTrack = strip.querySelector(".peer-marquee-track");

    // Init pressable on cards
    if (window.BCA_UI && typeof window.BCA_UI.initPressable === "function") {
      strip.querySelectorAll(".bca-pressable").forEach(el => window.BCA_UI.initPressable(el));
    }

    // Attach gestures to strip
    _bindInteractions(strip);

    _startMarquee();
  }

  /* ── gesture & interaction bindings ──────────────────────── */
  function _bindInteractions(strip) {
    // 1. Pointer / Hover events (Desktop)
    strip.addEventListener("pointerenter", () => {
      _pauseMarquee();
    }, { passive: true });

    strip.addEventListener("pointerleave", () => {
      if (!_isDragging) _scheduleResume(1500);
    }, { passive: true });

    // 2. Touch / Drag gesture events (Mobile & Pointer)
    strip.addEventListener("touchstart", (e) => {
      if (!e.touches || !e.touches[0]) return;
      _pauseMarquee();
      _isDragging = true;
      _dragMoved = false;
      _startX = e.touches[0].clientX;
    }, { passive: true });

    strip.addEventListener("touchmove", (e) => {
      if (!_isDragging || !e.touches || !e.touches[0]) return;
      const currentX = e.touches[0].clientX;
      const diffX = _startX - currentX;
      _startX = currentX;
      _dragMoved = true;
      _marqueeOffset += diffX;
      _applyTransform();
    }, { passive: true });

    const endTouch = () => {
      if (_isDragging) {
        _isDragging = false;
        _scheduleResume(1500);
      }
    };
    strip.addEventListener("touchend", endTouch, { passive: true });
    strip.addEventListener("touchcancel", endTouch, { passive: true });

    // 3. Pointer drag support (Mouse drag on desktop/tablet)
    strip.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      _pauseMarquee();
      _isDragging = true;
      _dragMoved = false;
      _startX = e.clientX;
    });

    window.addEventListener("mousemove", (e) => {
      if (!_isDragging) return;
      const currentX = e.clientX;
      const diffX = _startX - currentX;
      _startX = currentX;
      _dragMoved = true;
      _marqueeOffset += diffX;
      _applyTransform();
    });

    window.addEventListener("mouseup", () => {
      if (_isDragging) {
        _isDragging = false;
        _scheduleResume(1500);
      }
    });
  }

  /* ── live refresh: re-render with new peers without breaking loop ── */
  function _refreshPeers(newPeers) {
    const ident = _getCurrentUserIdentity();
    const filtered = (newPeers || []).filter(p => !_isSelfPeer(p, ident));
    if (!filtered.length) {
      const section = document.getElementById("recentPeersSection");
      if (section) section.hidden = true;
      return;
    }
    const prevOffset = _marqueeOffset;
    renderRecentPeers(filtered);
    _marqueeOffset = prevOffset;
    _stopMarquee();
    _startMarquee();
  }
  window._refreshRecentPeers = _refreshPeers;

  /* ── dismiss function (global, referenced from HTML onclick) ─ */
  function dismissRecentPeersStrip() {
    const section = document.getElementById("recentPeersSection");
    if (!_isGuest()) {
      const count = parseInt(localStorage.getItem(DISMISS_KEY) || "0") + 1;
      localStorage.setItem(DISMISS_KEY, String(count));
      if (count >= 3) localStorage.setItem(HIDDEN_KEY, "true");
    }
    if (section) {
      section.style.transition = "opacity 200ms ease, transform 200ms ease";
      section.style.opacity = "0";
      section.style.transform = "translateY(-8px)";
      setTimeout(() => { section.hidden = true; }, 220);
    }
    try {
      if (window.BCA_UI && typeof window.BCA_UI.triggerLightHaptic === "function") window.BCA_UI.triggerLightHaptic();
    } catch(e) {}
  }
  window.dismissRecentPeersStrip = dismissRecentPeersStrip;

  /* ── main init ───────────────────────────────────────────── */
  async function initRecentPeers() {
    const section  = document.getElementById("recentPeersSection");
    const strip    = document.getElementById("recentPeersStrip");
    const dismissBtn = document.getElementById("recentPeersDismissBtn");
    if (!section || !strip) return;

    // 1. Permanently hidden check (signed-in users only)
    if (!_isGuest() && localStorage.getItem(HIDDEN_KEY) === "true") return;

    // 2. Dismiss count check
    if (!_isGuest()) {
      const dcount = parseInt(localStorage.getItem(DISMISS_KEY) || "0");
      if (dcount >= 3) { localStorage.setItem(HIDDEN_KEY, "true"); return; }
    }

    // 3. 7-day lifecycle + note-opened (signed-in only)
    if (!_isGuest()) {
      try {
        const createdAt = localStorage.getItem("bca-account-created-at") ||
          (window.accountSession && window.accountSession.user && window.accountSession.user.created_at) || null;
        if (createdAt) {
          const daysSince = (Date.now() - new Date(createdAt).getTime()) / 86400000;
          if (daysSince > 7 && localStorage.getItem(NOTE_KEY) === "true") {
            localStorage.setItem(HIDDEN_KEY, "true");
            return;
          }
        }
      } catch(e) {}
    }

    // 4. Check global app_settings toggle
    if (!window.supabaseClient) return;
    try {
      const { data: setting } = await window.supabaseClient
        .from("app_settings")
        .select("value")
        .eq("key", "recent_joins_enabled")
        .maybeSingle();
      if (setting && (setting.value === false || setting.value === "false")) return;
    } catch(e) {}

    // 5. Show skeletons while loading
    section.hidden = false;
    showRecentPeersSkeletons();

    // 6. Show dismiss button only for signed-in users
    if (dismissBtn) dismissBtn.hidden = _isGuest();

    // 7. Fetch peers
    let peers = [];
    try {
      const { data } = await window.supabaseClient
        .from("user_profiles")
        .select("uid,email,name,avatar_url,college,semester,created_at")
        .eq("show_in_recent_joins", true)
        .not("college", "is", null)
        .not("name", "is", null)
        .neq("college", "")
        .neq("name", "")
        .order("created_at", { ascending: false })
        .limit(20);
      peers = data || [];
    } catch(e) { section.hidden = true; return; }

    // 8. Exclude self reliably
    const ident = _getCurrentUserIdentity();
    const filteredPeers = peers.filter(p => !_isSelfPeer(p, ident));

    // 9. No peers → hide
    if (!filteredPeers.length) { section.hidden = true; return; }

    // 10. Render + start loop
    renderRecentPeers(filteredPeers);
    section.hidden = false;

    // 11. Supabase Realtime — auto-refresh strip when new user joins
    try {
      if (window.supabaseClient && window.supabaseClient.channel) {
        if (window._recentPeersChannel) {
          window.supabaseClient.removeChannel(window._recentPeersChannel);
        }
        window._recentPeersChannel = window.supabaseClient
          .channel("recent-peers-live")
          .on("postgres_changes", {
            event: "INSERT",
            schema: "public",
            table: "user_profiles",
            filter: "show_in_recent_joins=eq.true"
          }, async () => {
            try {
              const { data: fresh } = await window.supabaseClient
                .from("user_profiles")
                .select("uid,email,name,avatar_url,college,semester,created_at")
                .eq("show_in_recent_joins", true)
                .not("college", "is", null)
                .not("name", "is", null)
                .neq("college", "")
                .neq("name", "")
                .order("created_at", { ascending: false })
                .limit(20);
              if (fresh && fresh.length) window._refreshRecentPeers(fresh);
            } catch(e) {}
          })
          .subscribe();
      }
    } catch(e) {}
  }

  window.initRecentPeers = initRecentPeers;
})();
