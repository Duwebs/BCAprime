/**
 * BCAPrime — Student Telemetry & Admin Observability System
 * Non-blocking Supabase Telemetry Logger & Real-Time Observer
 * File: lib/telemetry.js
 */

(function () {
  'use strict';

  // State caches
  let isPwaCached = null;
  const recentErrorCache = new Map();
  let heartbeatTimer = null;

  /**
   * Detect whether BCAPrime is running inside an installed PWA or native container
   */
  function isPwaInstalled() {
    if (isPwaCached !== null) return isPwaCached;
    try {
      const isStandaloneMedia = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
      const isNavStandalone = window.navigator && window.navigator.standalone === true;
      const isAndroidAppReferrer = document.referrer && document.referrer.includes('android-app://');
      const isLocalFlag = localStorage.getItem('bca-pwa-installed') === '1';

      isPwaCached = Boolean(isStandaloneMedia || isNavStandalone || isAndroidAppReferrer || isLocalFlag);
    } catch (_e) {
      isPwaCached = false;
    }
    return isPwaCached;
  }

  /**
   * Detect general device category (mobile | tablet | desktop)
   */
  function getDeviceType() {
    try {
      const ua = navigator.userAgent || '';
      const w = window.innerWidth || screen.width || 0;
      if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua) || (w >= 601 && w <= 1024)) {
        return 'tablet';
      }
      if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua) || w <= 600) {
        return 'mobile';
      }
      return 'desktop';
    } catch (_e) {
      return 'mobile';
    }
  }

  /**
   * Retrieve active authenticated student credentials safely from memory or storage
   */
  function getActiveUser() {
    let uid = '';
    let email = '';
    let name = '';

    // Check window / app level accountSession
    try {
      if (typeof window.accountSession === 'object' && window.accountSession) {
        uid = window.accountSession.uid || window.accountSession.id || '';
        email = window.accountSession.email || '';
        name = window.accountSession.displayName || window.accountSession.name || '';
      }
    } catch (_e) {}

    // Check accountUid() helper if available
    if (!uid && typeof window.accountUid === 'function') {
      try { uid = window.accountUid() || ''; } catch (_e) {}
    }

    // Check localStorage Supabase auth tokens as fallback
    if (!uid) {
      try {
        const keys = Object.keys(localStorage);
        const authKey = keys.find(k => k.includes('-auth-token') && !k.includes('bca-admin') && !k.includes('bca-analytics'));
        if (authKey) {
          const raw = JSON.parse(localStorage.getItem(authKey) || '{}');
          const u = raw?.user || raw?.currentSession?.user;
          if (u?.id) {
            uid = u.id;
            if (!email) email = u.email || '';
            if (!name) name = u.user_metadata?.full_name || u.user_metadata?.name || '';
          }
        }
      } catch (_e) {}
    }

    // Check username in localStorage
    if (!name) {
      try { name = localStorage.getItem('bca-username') || ''; } catch (_e) {}
    }

    return { uid, email, name };
  }

  /**
   * Update live auth state and PWA status on user profile
   */
  async function syncAuthState(state) {
    const user = getActiveUser();
    if (!user.uid) return;

    const sb = window.supabaseClient || window.adminSupabaseClient;
    if (!sb) return;

    const isPwa = isPwaInstalled();
    const payload = {
      auth_state: state,
      is_pwa_installed: isPwa,
      last_active_at: new Date().toISOString()
    };

    try {
      await sb.from('user_profiles').update(payload).eq('uid', user.uid);
    } catch (_err) {
      // Non-blocking, ignore silent error
    }
  }

  /**
   * Increment profile counters safely via RPC or direct fallback
   */
  function incrementProfileCounter(uid, column) {
    if (!uid || !column) return;
    const sb = window.supabaseClient || window.adminSupabaseClient;
    if (!sb) return;

    // Use RPC if available, otherwise direct update
    sb.rpc('increment_student_telemetry', {
      p_uid: uid,
      p_column: column
    }).then(
      () => {},
      () => {
        // Fallback: direct update if RPC is missing
        sb.from('user_profiles')
          .select(column)
          .eq('uid', uid)
          .maybeSingle()
          .then(({ data }) => {
            if (data && typeof data[column] === 'number') {
              const nextVal = (data[column] || 0) + 1;
              sb.from('user_profiles')
                .update({ [column]: nextVal, last_active_at: new Date().toISOString() })
                .eq('uid', uid)
                .then(() => {}, () => {});
            }
          }, () => {});
      }
    );
  }

  /**
   * Core non-blocking event tracker
   * Signature: trackEvent(eventName, status, metadata)
   * Also supports legacy trackEvent(eventName, metadata)
   */
  function trackEvent(eventName, statusOrMeta, metadata) {
    if (!eventName) return;

    // Normalize arguments (support legacy trackEvent(eventName, metadataObj))
    let status = 'success';
    let meta = {};

    if (typeof statusOrMeta === 'string' && (statusOrMeta === 'attempt' || statusOrMeta === 'success' || statusOrMeta === 'failed')) {
      status = statusOrMeta;
      meta = metadata && typeof metadata === 'object' ? metadata : {};
    } else if (typeof statusOrMeta === 'object' && statusOrMeta !== null) {
      status = 'success';
      meta = statusOrMeta;
    } else if (metadata && typeof metadata === 'object') {
      meta = metadata;
    }

    const errorMsg = meta.error_message || meta.error || null;
    const cleanMeta = { ...meta };
    delete cleanMeta.error_message;
    delete cleanMeta.error;

    // Asynchronous non-blocking dispatch
    setTimeout(() => {
      try {
        const sb = window.supabaseClient || window.adminSupabaseClient;
        if (!sb) return;

        const user = getActiveUser();
        const pwa = isPwaInstalled();
        const devType = getDeviceType();

        const row = {
          user_id: user.uid || null,
          user_email: user.email || '',
          user_name: user.name || '',
          event_type: String(eventName),
          status: status,
          error_message: errorMsg ? String(errorMsg) : null,
          metadata: cleanMeta,
          is_pwa_installed: pwa,
          device_type: devType,
          created_at: new Date().toISOString()
        };

        // 1. Insert into student_telemetry table
        sb.from('student_telemetry')
          .insert(row)
          .then(() => {}, () => {});

        // 2. Update summary flags on user profile when authenticated
        if (user.uid) {
          if (eventName === 'material_upload') {
            if (status === 'attempt') incrementProfileCounter(user.uid, 'uploads_attempted');
            else if (status === 'success') incrementProfileCounter(user.uid, 'uploads_succeeded');
            else if (status === 'failed') incrementProfileCounter(user.uid, 'uploads_failed');
          } else if (eventName === 'subject_add') {
            if (status === 'attempt') incrementProfileCounter(user.uid, 'subjects_attempted');
            else if (status === 'success') incrementProfileCounter(user.uid, 'subjects_succeeded');
            else if (status === 'failed') incrementProfileCounter(user.uid, 'subjects_failed');
          } else if (eventName === 'primecode_run') {
            if (status === 'success') incrementProfileCounter(user.uid, 'primecode_runs_succeeded');
            else if (status === 'failed') incrementProfileCounter(user.uid, 'primecode_runs_failed');
          } else if (eventName === 'pdf_opened' && status === 'success') {
            incrementProfileCounter(user.uid, 'pdfs_read');
          }

          // Keep PWA flag and last_active_at in sync
          if (pwa) {
            sb.from('user_profiles')
              .update({ is_pwa_installed: true, last_active_at: new Date().toISOString() })
              .eq('uid', user.uid)
              .then(() => {}, () => {});
          }
        }
      } catch (_e) {
        // Non-blocking, never throw
      }
    }, 0);
  }

  /**
   * Log uncaught client runtime errors with 10-second deduplication
   */
  function trackRuntimeError(message, filename, lineno, colno, stack) {
    if (!message) return;
    const key = `${message}:${filename}:${lineno}`;
    const now = Date.now();
    const last = recentErrorCache.get(key) || 0;
    if (now - last < 10000) return; // Deduplicate identical errors within 10s
    recentErrorCache.set(key, now);

    trackEvent('app_runtime_error', 'failed', {
      error_message: message,
      filename: filename || '',
      lineno: lineno || 0,
      colno: colno || 0,
      stack: stack ? String(stack).slice(0, 1000) : '',
      url: window.location.href,
      path: window.location.pathname
    });
  }

  /**
   * Start 2-minute activity heartbeat for live active student presence
   */
  function startHeartbeat() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      try {
        if (!document.hidden) {
          syncAuthState('signed_in');
        }
      } catch (_e) {}
    }, 120000); // 2 minutes
  }

  /**
   * Initialize all global browser telemetry listeners
   */
  function initTelemetry() {
    // 1. PWA Installation Event
    window.addEventListener('appinstalled', () => {
      isPwaCached = true;
      try { localStorage.setItem('bca-pwa-installed', '1'); } catch (_e) {}
      trackEvent('pwa_install', 'success', { source: 'browser_prompt' });
      syncAuthState('signed_in');
    });

    // 2. Global Uncaught Error Logger
    window.addEventListener('error', (event) => {
      trackRuntimeError(event.message, event.filename, event.lineno, event.colno, event.error?.stack);
    });

    // 3. Global Unhandled Rejection Logger
    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      trackRuntimeError(
        reason?.message || String(reason || 'Unhandled Promise Rejection'),
        '',
        0,
        0,
        reason?.stack || ''
      );
    });

    // 4. On page load / session restore
    setTimeout(() => {
      const user = getActiveUser();
      if (user.uid) {
        syncAuthState('signed_in');
        startHeartbeat();
      }
    }, 1000);

    // 5. Visibility change sync
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        const user = getActiveUser();
        if (user.uid) {
          syncAuthState('signed_in');
        }
      }
    });
  }

  // Auto-initialize when script loads
  if (typeof window !== 'undefined') {
    window.trackEvent = trackEvent;
    window.isPwaInstalled = isPwaInstalled;
    window.getDeviceType = getDeviceType;
    window.syncAuthState = syncAuthState;
    window.initTelemetry = initTelemetry;
    window.BCA_Telemetry = {
      trackEvent,
      isPwaInstalled,
      getDeviceType,
      syncAuthState,
      initTelemetry
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initTelemetry);
    } else {
      initTelemetry();
    }
  }
})();
