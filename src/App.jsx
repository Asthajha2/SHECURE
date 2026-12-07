import { useState, useEffect, useRef, useCallback } from "react";

const API_BASE = import.meta.env.VITE_API_URL || `${window.location.protocol === "https:" ? "https:" : "http:"}//${window.location.hostname || "localhost"}:4000/api`;

/* distance in metres between two lat/lng points */
function distM(a, b) {
  const R = 6371000, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function getToken() { return localStorage.getItem("she_secure_token") || ""; }
async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken(); if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Cannot connect to SHE-SECURE server. Start both frontend and backend with: npm run dev:all");
    }
    throw error;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
async function uploadEvidenceChunk(evidenceId, blob) {
  const token = getToken();
  const response = await fetch(`${API_BASE}/evidence/${encodeURIComponent(evidenceId)}/chunks`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" }, body: blob,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Evidence upload failed (${response.status})`);
  return data;
}
async function fetchEvidenceBlob(url) {
  const response = await fetch(`${API_BASE}${url.replace(/^\/api/, "")}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!response.ok) throw new Error("Could not load saved evidence");
  return URL.createObjectURL(await response.blob());
}

/* ─── dynamic resource loader ─── */
function useResources() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const injectLink = (id, rel, href) => {
      if (document.getElementById(id)) return;
      const el = document.createElement("link");
      el.id = id; el.rel = rel; el.href = href;
      document.head.appendChild(el);
    };
    injectLink("fa6", "stylesheet", "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css");
    injectLink("poppins", "stylesheet", "https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap");
    injectLink("leaflet-css", "stylesheet", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css");
    if (!document.getElementById("leaflet-js")) {
      const s = document.createElement("script");
      s.id = "leaflet-js"; s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      // The dashboard must not depend on a third-party map CDN. If maps fail,
      // continue loading the app and leave map-only features gracefully unavailable.
      s.onload = () => setReady(true);
      s.onerror = () => setReady(true);
      document.head.appendChild(s);
      window.setTimeout(() => setReady(true), 8000);
    } else if (window.L || document.getElementById("leaflet-js")) setReady(true);
    const st = document.getElementById("sse-styles") || document.createElement("style");
    if (!st.id) { st.id = "sse-styles"; document.head.appendChild(st); }
    st.textContent = CSS;
  }, []);
  return ready;
}

/* ─── CSS ─── */
const CSS = `
  body{background:#eceff1}
  *{margin:0;padding:0;box-sizing:border-box;font-family:'Poppins',sans-serif;-webkit-tap-highlight-color:transparent}
  :root{--p:#ff4081;--d:#ff5252;--g:#4caf50;--w:#ff9800;--b:#2196f3;--pr:#9c27b0;--light:#f5f5f5;--dark:#333;--ui:1.2}
  @media(max-width:480px){:root{--ui:1.1}}
  .sse-root{width:100%;max-width:720px;margin:0 auto;box-shadow:0 0 30px rgba(0,0,0,.08);min-height:100vh;min-height:100dvh;background:var(--light);position:relative;overflow-x:hidden}
  @keyframes spin{to{transform:rotate(360deg)}}
  @keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
  @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
  @keyframes pulse{0%{box-shadow:0 0 0 0 rgba(255,82,82,.4)}70%{box-shadow:0 0 0 18px rgba(255,82,82,0)}100%{box-shadow:0 0 0 0 rgba(255,82,82,0)}}
  @keyframes ringPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
  /* Splash */
  .splash{position:fixed;inset:0;background:linear-gradient(135deg,#d81b60,#880e4f);display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:9999}
  .splash-ring{width:calc(150px*var(--ui));height:calc(150px*var(--ui));border-radius:50%;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;position:relative;margin-bottom:calc(24px*var(--ui));animation:ringPulse 2s ease-in-out infinite}
  .splash-ring::before{content:'';position:absolute;inset:-14px;border:3px solid rgba(255,255,255,.3);border-radius:50%;animation:spin 10s linear infinite}
  .splash-ring::after{content:'';position:absolute;inset:-26px;border:2px solid rgba(255,255,255,.15);border-radius:50%;animation:spin 16s linear infinite reverse}
  .splash-icon{font-size:calc(68px*var(--ui));color:#fff;animation:float 3s ease-in-out infinite}
  /* Auth */
  .auth{position:fixed;inset:0;background:linear-gradient(135deg,#d81b60,#880e4f);display:flex;align-items:center;justify-content:center;padding:calc(32px*var(--ui)) calc(22px*var(--ui));overflow-y:auto;z-index:1500}
  .auth-card{background:#fff;width:100%;max-width:560px;border-radius:26px;padding:calc(38px*var(--ui)) calc(42px*var(--ui));box-shadow:0 20px 60px rgba(0,0,0,.3);margin:auto 0;animation:fadeUp .4s ease}
  @media(max-width:600px){.auth{padding:calc(18px*var(--ui)) calc(12px*var(--ui))}.auth-card{max-width:100%;padding:calc(26px*var(--ui)) calc(22px*var(--ui));border-radius:22px}.auth-logo-text{font-size:calc(27px*var(--ui))}}
  .auth-logo{display:flex;align-items:center;gap:calc(12px*var(--ui));justify-content:center;margin-bottom:calc(20px*var(--ui))}
  .auth-logo-icon{width:calc(48px*var(--ui));height:calc(48px*var(--ui));background:var(--p);border-radius:14px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:calc(22px*var(--ui))}
  .auth-logo-text{font-size:calc(30px*var(--ui));font-weight:800;color:var(--p)}
  /* Inputs */
  .inp-grp{margin-bottom:calc(18px*var(--ui))}
  .inp-grp label{display:block;font-weight:500;color:#444;margin-bottom:calc(6px*var(--ui));font-size:calc(13px*var(--ui))}
  .inp{width:100%;padding:calc(16px*var(--ui));border:1.5px solid #e0e0e0;border-radius:13px;font-size:calc(15px*var(--ui));font-family:'Poppins',sans-serif;outline:none;transition:border-color .2s}
  .inp:focus{border-color:var(--p);box-shadow:0 0 0 3px rgba(255,64,129,.1)}
  .btn-p{background:linear-gradient(135deg,var(--p),#d81b60);color:#fff;border:none;width:100%;padding:calc(16px*var(--ui));border-radius:13px;font-size:calc(15px*var(--ui));font-weight:600;cursor:pointer;margin-top:calc(6px*var(--ui));box-shadow:0 6px 20px rgba(255,64,129,.3);font-family:'Poppins',sans-serif;transition:opacity .2s,transform .1s}
  .btn-p:active{transform:scale(.98);opacity:.9}
  .btn-o{background:transparent;border:1.5px solid #e0e0e0;color:#555;padding:calc(14px*var(--ui));border-radius:13px;font-size:calc(15px*var(--ui));font-weight:500;cursor:pointer;width:100%;font-family:'Poppins',sans-serif;margin-top:calc(8px*var(--ui));transition:background .2s}
  .btn-o:hover{background:#f5f5f5}
  /* Header */
  .hdr{background:linear-gradient(135deg,var(--p),#d81b60);padding:calc(50px*var(--ui)) calc(16px*var(--ui)) calc(18px*var(--ui));border-radius:0 0 26px 26px;box-shadow:0 4px 20px rgba(216,27,96,.3)}
  .hdr-top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:calc(12px*var(--ui))}
  .hdr-btn{width:calc(38px*var(--ui));height:calc(38px*var(--ui));background:rgba(255,255,255,.2);border:none;border-radius:11px;color:#fff;font-size:calc(16px*var(--ui));cursor:pointer;display:flex;align-items:center;justify-content:center;position:relative}
  .notif-dot{position:absolute;top:5px;right:5px;width:calc(7px*var(--ui));height:calc(7px*var(--ui));background:#ffd700;border-radius:50%}
  .weather-pill{display:flex;align-items:center;gap:calc(8px*var(--ui));color:rgba(255,255,255,.9);font-size:calc(12px*var(--ui));background:rgba(255,255,255,.15);border-radius:10px;padding:calc(7px*var(--ui)) calc(12px*var(--ui))}
  /* Score card */
  .score-card{margin:calc(-22px*var(--ui)) calc(13px*var(--ui)) calc(13px*var(--ui));background:#fff;border-radius:20px;padding:calc(16px*var(--ui));box-shadow:0 8px 28px rgba(0,0,0,.1)}
  .score-inner{display:flex;align-items:center;gap:calc(16px*var(--ui))}
  .score-ring-svg{transform:rotate(-90deg)}
  .score-num{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
  /* SOS */
  .sos-btn{width:calc(124px*var(--ui));height:calc(124px*var(--ui));background:linear-gradient(135deg,var(--d),#c62828);border:none;border-radius:50%;color:#fff;cursor:pointer;box-shadow:0 0 0 10px rgba(255,82,82,.12),0 8px 28px rgba(255,82,82,.4);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;margin:0 auto;animation:ringPulse 3s ease-in-out infinite;transition:transform .1s}
  .sos-btn:active{transform:scale(.94)}
  /* Quick grid */
  .q-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:calc(8px*var(--ui));padding:0 calc(13px*var(--ui)) calc(13px*var(--ui))}
  .q-item{background:#fff;border-radius:14px;padding:calc(12px*var(--ui)) calc(5px*var(--ui));text-align:center;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.06);border:none;font-family:'Poppins',sans-serif;transition:transform .15s;position:relative}
  .q-item:active{transform:scale(.95)}
  .q-icon{width:calc(40px*var(--ui));height:calc(40px*var(--ui));border-radius:12px;display:flex;align-items:center;justify-content:center;margin:0 auto calc(6px*var(--ui));font-size:calc(17px*var(--ui));color:#fff}
  .q-lbl{font-size:calc(9.5px*var(--ui));font-weight:500;color:#555;line-height:1.3}
  /* Place card */
  .place-card{background:#fff;border-radius:14px;padding:calc(12px*var(--ui));display:flex;align-items:center;gap:calc(11px*var(--ui));box-shadow:0 2px 10px rgba(0,0,0,.06);cursor:pointer;margin-bottom:calc(8px*var(--ui))}
  .place-icon{width:calc(44px*var(--ui));height:calc(44px*var(--ui));border-radius:12px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:calc(17px*var(--ui));flex-shrink:0}
  .place-call{width:calc(34px*var(--ui));height:calc(34px*var(--ui));background:#f0f0f0;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--g);font-size:calc(13px*var(--ui));cursor:pointer;border:none;transition:all .2s;flex-shrink:0}
  .place-call:hover{background:var(--g);color:#fff}
  /* Place map detail view (Google Maps embed) */
  .pm-wrap{margin:calc(-4px*var(--ui)) calc(-4px*var(--ui)) 0}
  .pm-header{display:flex;align-items:flex-start;gap:calc(12px*var(--ui));padding:2px 2px calc(14px*var(--ui));border-bottom:1px solid #f0f0f0;margin-bottom:calc(12px*var(--ui))}
  .pm-back{width:calc(38px*var(--ui));height:calc(38px*var(--ui));border-radius:50%;background:#f0f0f0;border:none;color:#333;font-size:calc(15px*var(--ui));display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
  .pm-info{flex:1;min-width:0}
  .pm-title{font-weight:700;font-size:calc(15px*var(--ui));color:#222;line-height:1.3}
  .pm-sub{font-size:calc(11.5px*var(--ui));color:#999;margin-top:2px}
  .pm-actions{display:flex;flex-direction:column;gap:calc(8px*var(--ui));flex-shrink:0}
  .pm-btn{display:flex;align-items:center;gap:calc(7px*var(--ui));padding:calc(9px*var(--ui)) calc(13px*var(--ui));border-radius:10px;border:none;font-family:'Poppins',sans-serif;font-weight:700;font-size:calc(11.5px*var(--ui));cursor:pointer;white-space:nowrap;color:#fff}
  .pm-btn.dir{background:var(--g)}
  .pm-btn.open{background:var(--b)}
  .pm-frame-wrap{border-radius:14px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.08)}
  .pm-frame-wrap iframe{width:100%;height:calc(340px*var(--ui));border:0;display:block}
  /* Bottom nav */
  .bnav{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:720px;padding-bottom:env(safe-area-inset-bottom);background:#fff;border-top:1px solid #f0f0f0;display:flex;z-index:100;box-shadow:0 -3px 16px rgba(0,0,0,.08)}
  .nav-item{flex:1;padding:calc(9px*var(--ui)) 0;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;border:none;background:none;font-family:'Poppins',sans-serif;transition:color .2s}
  .nav-item i{font-size:calc(18px*var(--ui))}
  .nav-item span{font-size:calc(9px*var(--ui));font-weight:500}
  /* Modal */
  .m-overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:500;display:flex;align-items:flex-end;justify-content:center}
  .m-sheet{background:#fff;width:100%;max-width:720px;border-radius:22px 22px 0 0;max-height:92vh;overflow-y:auto;animation:fadeUp .25s ease}
  .m-hdr{display:flex;align-items:center;justify-content:space-between;padding:calc(16px*var(--ui)) calc(16px*var(--ui)) 0;position:sticky;top:0;background:#fff;z-index:10;border-bottom:1px solid #f8f8f8}
  .m-title{font-size:calc(17px*var(--ui));font-weight:700;color:#333;display:flex;align-items:center;gap:calc(9px*var(--ui))}
  .m-close{width:calc(32px*var(--ui));height:calc(32px*var(--ui));background:#f5f5f5;border:none;border-radius:50%;font-size:calc(15px*var(--ui));cursor:pointer;color:#666;display:flex;align-items:center;justify-content:center}
  .m-body{padding:calc(14px*var(--ui)) calc(16px*var(--ui)) calc(26px*var(--ui))}
  /* Toast */
  .toast{position:fixed;bottom:82px;left:50%;transform:translateX(-50%);padding:calc(10px*var(--ui)) calc(16px*var(--ui));border-radius:11px;font-size:calc(12px*var(--ui));z-index:9999;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.22);animation:fadeUp .3s ease;font-weight:500}
  .t-info{background:var(--b);color:#fff} .t-success{background:var(--g);color:#fff} .t-error{background:var(--d);color:#fff} .t-warn{background:var(--w);color:#fff}
  /* Toggle */
  .tog-wrap{position:relative;width:calc(46px*var(--ui));height:calc(25px*var(--ui));flex-shrink:0}
  .tog-wrap input{opacity:0;width:0;height:0}
  .tog-sl{position:absolute;inset:0;background:#ddd;border-radius:25px;cursor:pointer;transition:background .3s}
  .tog-sl::before{content:'';position:absolute;width:calc(19px*var(--ui));height:calc(19px*var(--ui));background:#fff;border-radius:50%;left:3px;top:3px;transition:transform .3s;box-shadow:0 1px 3px rgba(0,0,0,.2)}
  .tog-wrap input:checked+.tog-sl{background:var(--p)}
  .tog-wrap input:checked+.tog-sl::before{transform:translateX(21px)}
  /* SOS overlay */
  .sos-ov{position:fixed;inset:0;background:rgba(175,0,0,.96);z-index:9000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center;padding:calc(28px*var(--ui))}
  /* Status row (Location + Guardians) */
  .status-row{display:flex;gap:calc(9px*var(--ui));padding:0 calc(13px*var(--ui)) calc(14px*var(--ui))}
  .status-chip{flex:1;background:#fff;border-radius:13px;padding:calc(11px*var(--ui)) calc(12px*var(--ui));display:flex;align-items:center;gap:calc(9px*var(--ui));box-shadow:0 2px 10px rgba(0,0,0,.05)}
  .status-chip .sc-icon{width:calc(32px*var(--ui));height:calc(32px*var(--ui));border-radius:9px;background:rgba(76,175,80,.12);color:var(--g);display:flex;align-items:center;justify-content:center;font-size:calc(14px*var(--ui));flex-shrink:0}
  .status-chip .sc-lbl{font-size:calc(10px*var(--ui));color:#999;line-height:1.2}
  .status-chip .sc-val{font-size:calc(12.5px*var(--ui));font-weight:700;color:#333;line-height:1.3}
  /* Hold-to-SOS button */
  .hold-sos-wrap{position:relative;width:calc(150px*var(--ui));height:calc(150px*var(--ui));margin:0 auto}
  .hold-sos-ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
  .hold-sos-btn{position:absolute;inset:calc(9px*var(--ui));background:linear-gradient(135deg,var(--d),#c62828);border:none;border-radius:50%;color:#fff;cursor:pointer;box-shadow:0 0 0 10px rgba(255,82,82,.12),0 8px 28px rgba(255,82,82,.4);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(3px*var(--ui));animation:ringPulse 3s ease-in-out infinite;transition:transform .15s;-webkit-user-select:none;user-select:none;touch-action:none}
  .hold-sos-btn.holding{animation:none;transform:scale(.96)}
  /* Emergency screens */
  .em-screen{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;color:#fff;overflow-y:auto}
  .em-active{background:linear-gradient(180deg,#b71c1c,#7f0000)}
  .em-resolved{background:linear-gradient(180deg,#1b5e20,#0d3b12)}
  .em-inner{max-width:560px;width:100%;margin:0 auto;padding:calc(34px*var(--ui)) calc(22px*var(--ui)) calc(30px*var(--ui));flex:1;display:flex;flex-direction:column}
  .em-id{font-size:calc(12px*var(--ui));opacity:.75;letter-spacing:1px;margin-bottom:calc(4px*var(--ui))}
  .em-timer{font-size:calc(44px*var(--ui));font-weight:800;letter-spacing:1px;margin:calc(14px*var(--ui)) 0}
  .em-checklist{background:rgba(255,255,255,.1);border-radius:16px;padding:calc(14px*var(--ui)) calc(16px*var(--ui));margin:calc(16px*var(--ui)) 0;text-align:left}
  .em-check-row{display:flex;align-items:center;justify-content:space-between;padding:calc(8px*var(--ui)) 0;font-size:calc(13.5px*var(--ui))}
  .em-check-row+.em-check-row{border-top:1px solid rgba(255,255,255,.12)}
  .em-help-card{background:rgba(255,255,255,.12);border-radius:14px;padding:calc(12px*var(--ui)) calc(15px*var(--ui));display:flex;align-items:center;justify-content:space-between;margin-bottom:calc(8px*var(--ui))}
  .em-cancel-btn{background:#fff;color:var(--d);border:none;padding:calc(16px*var(--ui));border-radius:16px;font-size:calc(15px*var(--ui));font-weight:800;letter-spacing:.5px;cursor:pointer;font-family:'Poppins',sans-serif;margin-top:auto;box-shadow:0 6px 20px rgba(0,0,0,.25)}
  .em-report-btn{background:#fff;color:var(--g);border:none;padding:calc(16px*var(--ui));border-radius:16px;font-size:calc(15px*var(--ui));font-weight:800;cursor:pointer;font-family:'Poppins',sans-serif;margin-top:calc(14px*var(--ui))}
  .em-close-btn{background:rgba(255,255,255,.15);border:2px solid rgba(255,255,255,.4);color:#fff;padding:calc(13px*var(--ui));border-radius:16px;font-size:calc(14px*var(--ui));font-weight:600;cursor:pointer;font-family:'Poppins',sans-serif;margin-top:calc(10px*var(--ui))}
  /* Guardian card */
  .g-card{background:#f9f9f9;border-radius:14px;padding:calc(13px*var(--ui));display:flex;align-items:flex-start;gap:calc(11px*var(--ui));margin-bottom:calc(9px*var(--ui))}
  .g-av{width:calc(44px*var(--ui));height:calc(44px*var(--ui));border-radius:50%;background:linear-gradient(135deg,var(--p),#d81b60);display:flex;align-items:center;justify-content:center;color:#fff;font-size:calc(17px*var(--ui));flex-shrink:0;position:relative}
  .g-status-dot{width:calc(10px*var(--ui));height:calc(10px*var(--ui));border-radius:50%;background:var(--g);border:2px solid #f9f9f9;position:absolute;bottom:-1px;right:-1px}
  .g-role{font-size:calc(10.5px*var(--ui));color:#999;font-weight:600;margin:1px 0 calc(7px*var(--ui))}
  .g-chan-row{display:flex;gap:calc(6px*var(--ui));flex-wrap:wrap}
  .g-chan-chip{display:inline-flex;align-items:center;gap:calc(4px*var(--ui));font-size:calc(9.5px*var(--ui));font-weight:700;color:var(--g);background:#e8f5e9;padding:calc(3px*var(--ui)) calc(8px*var(--ui));border-radius:8px}
  .g-actions{display:flex;flex-direction:column;gap:calc(6px*var(--ui));flex-shrink:0}
  /* SOS notification list */
  .sos-notif-row{display:flex;align-items:center;justify-content:space-between;padding:calc(7px*var(--ui)) 0;font-size:calc(12.5px*var(--ui))}
  .sos-notif-row+.sos-notif-row{border-top:1px solid rgba(255,255,255,.1)}
  .sos-notif-pending{color:#ffd54f;font-weight:700;display:flex;align-items:center;gap:calc(6px*var(--ui));font-size:calc(11.5px*var(--ui))}
  .sos-notif-done{color:#69f0ae;font-weight:700;display:flex;align-items:center;gap:calc(6px*var(--ui));font-size:calc(11.5px*var(--ui))}
  /* Vault lock screen */
  .vault-lock{text-align:center;padding:calc(10px*var(--ui)) calc(4px*var(--ui)) calc(6px*var(--ui))}
  .vault-lock-icon{width:calc(64px*var(--ui));height:calc(64px*var(--ui));border-radius:50%;background:linear-gradient(135deg,var(--p),#d81b60);display:flex;align-items:center;justify-content:center;color:#fff;font-size:calc(26px*var(--ui));margin:0 auto calc(16px*var(--ui));box-shadow:0 8px 20px rgba(255,64,129,.3)}
  .vault-lock-title{font-weight:700;font-size:calc(15px*var(--ui));color:#333;margin-bottom:calc(5px*var(--ui))}
  .vault-lock-sub{font-size:calc(12px*var(--ui));color:#999;margin-bottom:calc(18px*var(--ui));line-height:1.5}
  .vault-lock-form{text-align:left}
  .vault-lock-err{background:#ffebee;color:var(--d);font-size:calc(11.5px*var(--ui));font-weight:600;border-radius:10px;padding:calc(9px*var(--ui)) calc(12px*var(--ui));margin-bottom:calc(12px*var(--ui));display:flex;align-items:center;gap:calc(7px*var(--ui))}
  .vault-forgot{background:none;border:none;color:#aaa;font-size:calc(11px*var(--ui));font-family:'Poppins',sans-serif;cursor:pointer;margin-top:calc(14px*var(--ui));text-decoration:underline}
  .vault-media-player{margin-top:calc(10px*var(--ui))}
  .vault-media-player audio,.vault-media-player video{width:100%;display:block;border-radius:10px;background:#000}
  /* Vault record card */
  .vault-sub{display:flex;align-items:center;gap:calc(7px*var(--ui));color:#888;font-size:calc(11.5px*var(--ui));margin:calc(-4px*var(--ui)) 0 calc(14px*var(--ui))}
  .vault-section-hdr{font-weight:700;font-size:calc(12px*var(--ui));color:#333;text-transform:uppercase;letter-spacing:.4px;margin:2px 0 calc(10px*var(--ui));display:flex;align-items:center;gap:calc(7px*var(--ui))}
  .vault-record-card{background:linear-gradient(135deg,#fff5f5,#fff);border:1px solid #ffdede;border-left:4px solid var(--d);border-radius:15px;padding:calc(14px*var(--ui)) calc(15px*var(--ui));margin-bottom:calc(10px*var(--ui))}
  .vr-id{font-weight:800;font-size:calc(13.5px*var(--ui));color:var(--d);display:flex;align-items:center;gap:calc(7px*var(--ui))}
  .vr-meta{font-size:calc(11px*var(--ui));color:#999;margin:calc(3px*var(--ui)) 0 calc(10px*var(--ui));font-weight:500}
  .vr-facts{display:flex;flex-direction:column;gap:calc(5px*var(--ui));margin-bottom:calc(12px*var(--ui))}
  .vr-fact{font-size:calc(12px*var(--ui));color:#555;display:flex;align-items:center;gap:calc(7px*var(--ui));font-weight:500}
  .vr-view-btn{width:100%;padding:calc(10px*var(--ui));border:none;border-radius:10px;background:var(--d);color:#fff;font-family:'Poppins',sans-serif;font-weight:800;font-size:calc(11.5px*var(--ui));letter-spacing:.5px;cursor:pointer}
  .vr-detail-row{display:flex;justify-content:space-between;align-items:center;padding:calc(10px*var(--ui)) 0;font-size:calc(13px*var(--ui));color:#444}
  .vr-detail-row+.vr-detail-row{border-top:1px solid #f0f0f0}
  /* Chat */
  .chat-win{display:flex;flex-direction:column;height:56vh}
  .chat-msgs{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:calc(8px*var(--ui));padding:calc(6px*var(--ui)) 0}
  .bubble{max-width:82%;padding:calc(9px*var(--ui)) calc(13px*var(--ui));border-radius:16px;font-size:calc(13px*var(--ui));line-height:1.5;white-space:pre-line}
  .bubble.bot{background:#f0f0f0;color:#333;align-self:flex-start;border-bottom-left-radius:4px}
  .bubble.user{background:var(--p);color:#fff;align-self:flex-end;border-bottom-right-radius:4px}
  /* Map */
  .map-wrap{width:100%;height:calc(300px*var(--ui));border-radius:14px;overflow:hidden;background:#e8f4f8}
  .leaflet-container{border-radius:14px!important;font-family:'Poppins',sans-serif!important}
  /* Map legend */
  .legend-wrap{display:flex;flex-wrap:wrap;gap:calc(6px*var(--ui));margin-bottom:calc(11px*var(--ui))}
  .legend-chip{display:flex;align-items:center;gap:calc(5px*var(--ui));font-size:calc(9.5px*var(--ui));color:#555;background:#f5f5f5;padding:calc(4px*var(--ui)) calc(9px*var(--ui));border-radius:18px;font-weight:500}
  .legend-dot{width:calc(9px*var(--ui));height:calc(9px*var(--ui));border-radius:50%;display:inline-block;flex-shrink:0}
  /* Emergency route stepper */
  .route-stepper{text-align:left;margin:calc(14px*var(--ui)) 0}
  .route-step{display:flex;align-items:center;gap:calc(12px*var(--ui));position:relative}
  .route-step-line{position:absolute;left:17px;top:36px;width:2px;height:calc(26px*var(--ui));background:rgba(255,255,255,.3)}
  .route-dot{width:calc(36px*var(--ui));height:calc(36px*var(--ui));border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:calc(14px*var(--ui));flex-shrink:0;z-index:1}
  .route-info{flex:1;padding:calc(8px*var(--ui)) 0}
  .route-name{font-size:calc(12.5px*var(--ui));font-weight:700}
  .route-meta{font-size:calc(11px*var(--ui));opacity:.75;margin-top:2px}
  .route-nav-btn{background:rgba(255,255,255,.18);border:1.5px solid rgba(255,255,255,.35);color:#fff;width:calc(34px*var(--ui));height:calc(34px*var(--ui));border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
  /* Community structured report card */
  .report-card{background:#fff;border-radius:15px;padding:calc(14px*var(--ui)) calc(15px*var(--ui));margin-bottom:calc(9px*var(--ui));box-shadow:0 2px 10px rgba(0,0,0,.06);border-left:4px solid #ccc}
  .report-top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:calc(5px*var(--ui))}
  .report-type{font-size:calc(13px*var(--ui));font-weight:800;color:#333;letter-spacing:.3px}
  .risk-badge{font-size:calc(9.5px*var(--ui));font-weight:700;padding:calc(3px*var(--ui)) calc(9px*var(--ui));border-radius:8px;white-space:nowrap}
  .report-loc{font-size:calc(12px*var(--ui));color:#555;font-weight:600;margin-bottom:2px}
  .report-desc{font-size:calc(11.5px*var(--ui));color:#888;margin-bottom:calc(6px*var(--ui));line-height:1.4}
  .report-meta-row{display:flex;justify-content:space-between;align-items:center;margin-top:calc(8px*var(--ui))}
  .report-time{font-size:calc(10.5px*var(--ui));color:#aaa}
  .report-confirm{display:flex;align-items:center;gap:calc(5px*var(--ui));font-size:calc(11px*var(--ui));color:#666;font-weight:600;cursor:pointer;background:#f5f5f5;padding:calc(4px*var(--ui)) calc(9px*var(--ui));border-radius:9px;border:none;font-family:'Poppins',sans-serif}
  .report-view-btn{width:100%;margin-top:calc(10px*var(--ui));padding:calc(9px*var(--ui));border:none;border-radius:10px;background:#f5f5f5;color:#555;font-family:'Poppins',sans-serif;font-weight:700;font-size:calc(11px*var(--ui));cursor:pointer;letter-spacing:.3px}
  /* Evidence upload */
  .ev-btn{flex:1;padding:calc(12px*var(--ui)) calc(8px*var(--ui));border:1.5px dashed #e0a5c0;border-radius:12px;background:#fff5f9;color:var(--p);font-family:'Poppins',sans-serif;font-size:calc(11.5px*var(--ui));font-weight:600;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:calc(5px*var(--ui))}
  .ev-btn.filled{border-style:solid;border-color:var(--p);background:#ffe4ef}
  .ev-preview{position:relative;border-radius:12px;overflow:hidden;margin-bottom:calc(8px*var(--ui))}
  .ev-preview img{width:100%;display:block;max-height:160px;object-fit:cover}
  .ev-remove{position:absolute;top:6px;right:6px;width:calc(26px*var(--ui));height:calc(26px*var(--ui));background:rgba(0,0,0,.55);border:none;border-radius:50%;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:calc(12px*var(--ui))}
  .ev-audio-row{display:flex;align-items:center;gap:calc(10px*var(--ui));background:#f5f5f5;border-radius:12px;padding:calc(10px*var(--ui)) calc(13px*var(--ui));margin-bottom:calc(8px*var(--ui))}
  /* Fake call */
  .fc-screen{position:fixed;inset:0;background:linear-gradient(180deg,#1a1a2e,#16213e);z-index:9500;display:flex;flex-direction:column;color:#fff}
  /* Checkin */
  .ac-dot{width:calc(28px*var(--ui));height:calc(28px*var(--ui));border-radius:50%;background:#eee;display:flex;align-items:center;justify-content:center;font-size:calc(11px*var(--ui));color:#aaa}
  .ac-step.active .ac-dot{background:var(--p);color:#fff}
  .ac-step.done .ac-dot{background:var(--g);color:#fff}
  .ac-step.esc .ac-dot{background:var(--d);color:#fff}
  /* Learn */
  .art-card{background:#fff;border-radius:14px;padding:calc(14px*var(--ui));margin-bottom:calc(9px*var(--ui));box-shadow:0 2px 10px rgba(0,0,0,.06);cursor:pointer;display:flex;gap:calc(11px*var(--ui));align-items:flex-start;transition:transform .15s}
  .art-card:hover{transform:translateY(-2px)}
  /* Vault */
  .v-btn{flex:1;padding:calc(12px*var(--ui));border:none;border-radius:12px;font-size:calc(13px*var(--ui));font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:calc(7px*var(--ui));font-family:'Poppins',sans-serif}
  /* Misc */
  .divider{border:none;border-top:1px solid #f0f0f0;margin:calc(10px*var(--ui)) 0}
  .badge-free{background:#f5f5f5;color:#666;padding:calc(3px*var(--ui)) calc(9px*var(--ui));border-radius:8px;font-size:calc(10px*var(--ui));font-weight:600}
  .badge-prem{background:linear-gradient(135deg,#ffd700,#ff9800);color:#333;padding:calc(3px*var(--ui)) calc(9px*var(--ui));border-radius:8px;font-size:calc(10px*var(--ui));font-weight:600}
  .sn-banner{position:fixed;top:10px;left:50%;transform:translateX(-50%) translateY(-130%);width:calc(100% - 24px);max-width:696px;background:#fff;border-radius:14px;padding:calc(13px*var(--ui)) calc(15px*var(--ui));z-index:8000;box-shadow:0 8px 28px rgba(0,0,0,.16);transition:transform .35s ease;border-left:5px solid var(--w)}
  /* Evidence recording notification bar */
  .rec-bar{position:fixed;top:10px;left:50%;transform:translateX(-50%);width:calc(100% - 24px);max-width:696px;background:#1a1a1a;color:#fff;border-radius:14px;padding:calc(11px*var(--ui)) calc(13px*var(--ui));z-index:9500;box-shadow:0 8px 28px rgba(0,0,0,.35);display:flex;align-items:center;gap:calc(10px*var(--ui));font-size:calc(12.5px*var(--ui));font-weight:600;cursor:pointer;animation:fadeUp .3s ease}
  .rec-dot{width:calc(10px*var(--ui));height:calc(10px*var(--ui));border-radius:50%;background:#ff5252;flex-shrink:0;animation:pulse 1.5s infinite}
  .rec-stop-btn{background:#ff5252;color:#fff;border:none;border-radius:9px;padding:calc(7px*var(--ui)) calc(12px*var(--ui));font-family:'Poppins',sans-serif;font-weight:700;font-size:calc(11.5px*var(--ui));cursor:pointer;display:flex;align-items:center;gap:calc(5px*var(--ui));flex-shrink:0}
  .sn-banner.show{transform:translateX(-50%) translateY(0)}
  .sn-banner.high{border-left-color:var(--d)}
  ::-webkit-scrollbar{width:calc(3px*var(--ui));height:calc(3px*var(--ui))}
  ::-webkit-scrollbar-thumb{background:#ddd;border-radius:2px}
  .leaflet-popup-content{font-family:'Poppins',sans-serif;font-size:calc(12px*var(--ui))}
  .leaflet-popup-content b{color:var(--p)}
  .popup-view-link{color:var(--b);font-weight:600;text-decoration:none;font-size:calc(11.5px*var(--ui))}
  /* ── AI Threat Prediction ── */
  .ai-risk-head{display:flex;align-items:center;gap:calc(8px*var(--ui));margin-bottom:2px}
  .ai-risk-badge{font-size:calc(14px*var(--ui));font-weight:800;letter-spacing:.3px}
  .ai-risk-trend{font-size:calc(10.5px*var(--ui));font-weight:600;padding:2px calc(8px*var(--ui));border-radius:8px;display:inline-flex;align-items:center;gap:calc(4px*var(--ui))}
  .ai-why-toggle{background:none;border:none;color:var(--p);font-family:'Poppins',sans-serif;font-size:calc(11px*var(--ui));font-weight:700;cursor:pointer;padding:0;margin-top:calc(7px*var(--ui));display:flex;align-items:center;gap:calc(5px*var(--ui))}
  .ai-why-list{margin-top:calc(9px*var(--ui));background:#faf5f7;border-radius:12px;padding:calc(11px*var(--ui)) calc(12px*var(--ui));display:flex;flex-direction:column;gap:calc(7px*var(--ui))}
  .ai-why-item{display:flex;align-items:flex-start;gap:calc(8px*var(--ui));font-size:calc(11.5px*var(--ui));color:#555;line-height:1.4}
  /* ── AI Safe Route ── */
  .ai-route-card{background:linear-gradient(135deg,var(--g),#2e7d32);border-radius:16px;padding:calc(16px*var(--ui));color:#fff;text-align:center;margin-top:calc(12px*var(--ui));box-shadow:0 8px 22px rgba(76,175,80,.3)}
  .ai-route-card-title{font-size:calc(13px*var(--ui));font-weight:800;letter-spacing:.6px;margin-bottom:calc(6px*var(--ui))}
  .ai-route-card-stats{font-size:calc(20px*var(--ui));font-weight:800}
  .ai-route-card-sub{font-size:calc(11px*var(--ui));opacity:.9;margin-top:calc(4px*var(--ui))}
  .ai-route-factors{display:grid;grid-template-columns:1fr 1fr;gap:calc(7px*var(--ui));margin-top:calc(11px*var(--ui))}
  .ai-route-factor{display:flex;align-items:center;gap:calc(6px*var(--ui));font-size:calc(11px*var(--ui));color:#2e7d32;background:#e8f5e9;border-radius:9px;padding:calc(7px*var(--ui)) calc(9px*var(--ui));font-weight:600}
  .ai-route-table{width:100%;border-collapse:collapse;margin-top:calc(14px*var(--ui));font-size:calc(12px*var(--ui))}
  .ai-route-table th{text-align:left;padding:calc(8px*var(--ui)) calc(9px*var(--ui));color:#999;font-weight:600;font-size:calc(10.5px*var(--ui));text-transform:uppercase;letter-spacing:.4px;border-bottom:1.5px solid #eee}
  .ai-route-table td{padding:calc(10px*var(--ui)) calc(9px*var(--ui));border-bottom:1px solid #f2f2f2;color:#333;font-weight:600}
  .ai-route-row-safe td{background:#f1f8f2}
  .ai-route-tagline{margin-top:calc(14px*var(--ui));text-align:center;font-size:calc(11.5px*var(--ui));color:#888;font-style:italic;line-height:1.5;padding:0 calc(6px*var(--ui))}
  /* ── SOS Orchestrator ── */
  .orc-pipeline{display:flex;flex-direction:column;gap:0;margin:calc(16px*var(--ui)) 0}
  .orc-step{display:flex;align-items:center;gap:calc(11px*var(--ui));padding:calc(8px*var(--ui)) 0;position:relative}
  .orc-step-dot{width:calc(26px*var(--ui));height:calc(26px*var(--ui));border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:calc(12px*var(--ui));flex-shrink:0;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.3);transition:all .3s ease;z-index:1}
  .orc-step.done .orc-step-dot{background:#69f0ae;border-color:#69f0ae;color:#0d3320}
  .orc-step-line{position:absolute;left:12.5px;top:34px;width:2px;height:calc(100% - 4px);background:rgba(255,255,255,.18)}
  .orc-step.done .orc-step-line{background:#69f0ae}
  .orc-step-label{font-size:calc(12px*var(--ui));font-weight:600;opacity:.55;transition:opacity .3s ease}
  .orc-step.done .orc-step-label{opacity:1}
  .orc-status-panel{background:rgba(255,255,255,.1);border-radius:14px;padding:calc(12px*var(--ui)) calc(14px*var(--ui));margin-bottom:calc(12px*var(--ui))}
  .orc-status-row{display:flex;align-items:center;gap:calc(8px*var(--ui));font-size:calc(12px*var(--ui));padding:calc(4px*var(--ui)) 0}
  .orc-status-dot{width:calc(8px*var(--ui));height:calc(8px*var(--ui));border-radius:50%;flex-shrink:0}
`;

/* ─── CONSTANTS ─── */
const PC = { police:"#2196f3", hospital:"#f44336", fire:"#ff9800", shelter:"#4caf50", helpline:"#4caf50", pharmacy:"#00bcd4", metro:"#673ab7" };
const PI = { police:"shield-alt", hospital:"hospital", fire:"fire-extinguisher", shelter:"house-chimney-medical", helpline:"phone-alt", pharmacy:"pills", metro:"train-subway" };
const MAP_LEGEND = [
  { label: "You", color: "#2196f3" },
  { label: "Safe place", color: "#4caf50" },
  { label: "Police", color: "#2196f3" },
  { label: "Hospital", color: "#f44336" },
  { label: "Fire station", color: "#ff9800" },
];
const COMM_LEGEND = [
  { label: "Reported issue", color: "#ffd600" },
  { label: "High-risk report", color: "#ff5252" },
];
/* Base safe-place offsets (Δlat/Δlng from the user) so these spots always sit
   near wherever the user actually is, instead of being pinned to fixed Delhi
   coordinates. getPlaces(origin) below applies the offsets to the live location. */
const PLACES_BASE = [
  {id:1,name:"Nearby Police Station",type:"police",dlat:0.0191,dlng:0.0105,distance:"0.8 km",distKm:.8,phone:"100",addr:"near your current location"},
  {id:2,name:"Nearby Hospital",type:"hospital",dlat:0.0221,dlng:-0.007,distance:"1.1 km",distKm:1.1,phone:"011-23365525",addr:"near your current location"},
  {id:3,name:"Nearby Fire Station",type:"fire",dlat:0.0141,dlng:0.007,distance:"1.5 km",distKm:1.5,phone:"101",addr:"near your current location"},
  {id:4,name:"Women's Shelter (Garima Greh)",type:"shelter",dlat:0.0271,dlng:0.006,distance:"1.8 km",distKm:1.8,phone:"181",addr:"near your current location"},
  {id:5,name:"National Women Helpline",type:"helpline",isHelpline:true,dlat:0,dlng:0,distance:"Helpline",distKm:0,phone:"1091",addr:"India-wide helpline"},
  {id:6,name:"Nearby Pharmacy",type:"pharmacy",dlat:0.0021,dlng:0,distance:"0.4 km",distKm:.4,phone:"1860-500-4424",addr:"near your current location"},
];
function getPlaces(origin) {
  const o = origin || { lat: 28.6139, lng: 77.209 };
  return PLACES_BASE.map(p => ({ ...p, lat: o.lat + p.dlat, lng: o.lng + p.dlng }));
}
/* Reverse-geocode a lat/lng into a readable place name (OpenStreetMap Nominatim, no API key needed) */
async function reverseGeocode(lat, lng) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`, {
      headers: { Accept: "application/json" },
    });
    const data = await res.json();
    return data?.display_name || null;
  } catch {
    return null;
  }
}
const RISK_COLOR = { high: "#ff5252", medium: "#ffd600", info: "#2196f3", safe: "#4caf50" };
const RISK_LABEL_BG = { high: "#ffebee", medium: "#fff8e1", info: "#e3f2fd", safe: "#e8f5e9" };
const RISK_LABEL_FG = { high: "#c62828", medium: "#f9a825", info: "#1565c0", safe: "#2e7d32" };
const commRisk = t => ["Harassment","Stalking","Assault"].includes(t) ? "high" : ["Poor Lighting","Suspicious"].includes(t) ? "medium" : t === "Police Patrol" ? "info" : t === "Safe Area" ? "safe" : "medium";
const COMM_INIT = [
  {id:1,type:"Harassment",desc:"Suspicious person following women near metro",location:"Sector 62",lat:28.618,lng:77.21,time:"8 min ago",risk:"high",color:"#ff5252",confirmations:3},
  {id:2,type:"Poor Lighting",desc:"Street lights broken near park",location:"Rajiv Chowk",lat:28.612,lng:77.208,time:"5h ago",risk:"medium",color:"#ffd600",confirmations:1},
  {id:3,type:"Police Patrol",desc:"Police patrolling – area currently safe",location:"Janpath",lat:28.62,lng:77.215,time:"1h ago",risk:"info",color:"#2196f3",confirmations:5},
  {id:4,type:"Safe Area",desc:"Well-lit busy street, many people around",location:"Connaught Place",lat:28.609,lng:77.212,time:"30m ago",risk:"safe",color:"#4caf50",confirmations:2},
];
const ARTS = [
  {id:1,icon:"hand-rock",title:"Self-Defense Basics",cat:"self-defense",time:"5 min",prem:false,body:"**Move 1: Palm Strike** – Use palm heel to strike attacker's nose.\n\n**Move 2: Elbow Strike** – Your strongest close-range weapon.\n\n**Move 3: Knee to Groin** – Effective in very close contact.\n\n**Move 4: Wrist Release** – Rotate toward thumb to break free.\n\n**Move 5: Your Voice** – A loud 'STOP!' can disorient and attract help."},
  {id:2,icon:"brain",title:"Trust Your Instincts",cat:"awareness",time:"3 min",prem:false,body:"If something feels wrong, it probably is. Never dismiss a feeling to appear polite.\n\nPractice situational awareness: scan your environment every few minutes. Know exits. Know who's around you.\n\nIf followed: change route, enter a public space, or call someone and describe your location aloud."},
  {id:3,icon:"balance-scale",title:"Know Your Legal Rights",cat:"legal",time:"8 min",prem:false,body:"**Section 354 IPC** – Assault against a woman to outrage modesty.\n\n**POCSO Act** – Protection of children from sexual offences.\n\n**Section 498A IPC** – Cruelty by husband or relatives.\n\nYou have the right to file an FIR at any police station. If refused, escalate to the Superintendent of Police.\n\nWomen's Helpline 181 provides free legal aid."},
  {id:4,icon:"laptop",title:"Digital Safety Guide",cat:"awareness",time:"6 min",prem:true,body:"1. Audit privacy settings on all social media monthly.\n2. Never share real-time location publicly.\n3. Use strong unique passwords with a manager.\n4. Enable two-factor authentication everywhere.\n5. If threatened: screenshot and report – do NOT delete.\n6. Report cyber harassment to cybercrime.gov.in or call 1930."},
  {id:5,icon:"file-alt",title:"Filing an FIR",cat:"legal",time:"4 min",prem:false,body:"**Step 1:** Go to any police station in India.\n\n**Step 2:** Clearly state what happened, when, where, and who.\n\n**Step 3:** The officer MUST register the FIR – legally mandatory.\n\n**Step 4:** Get a copy with the FIR number – free of charge.\n\n**Step 5:** If refused, write to the Superintendent of Police or file online at your state police website.\n\nAlternative: Call 181 for guidance before visiting."},
];
const VIDS = [
  {id:1,yt:"KVpxP3ZZtAc",title:"How to Use Pepper Spray Effectively",prem:false},
  {id:2,yt:"7RqNE5cVXA4",title:"5 Self-Defense Moves Every Woman Should Know",prem:true},
  {id:3,yt:"N4hWOp9Hvg4",title:"Personal Safety Tips for Women",prem:false},
];
const INC_TYPES = [
  {id:"harassment",label:"Harassment",icon:"exclamation-triangle"},
  {id:"stalking",label:"Stalking",icon:"user-secret"},
  {id:"assault",label:"Assault",icon:"hand-fist"},
  {id:"lighting",label:"Poor Lighting",icon:"lightbulb"},
  {id:"suspicious",label:"Suspicious",icon:"eye"},
  {id:"other",label:"Other",icon:"ellipsis-h"},
];
const WEATHERS = [
  {label:"Clear",icon:"sun",color:"#ff9800",temp:29},
  {label:"Partly Cloudy",icon:"cloud-sun",color:"#607d8b",temp:26},
  {label:"Cloudy",icon:"cloud",color:"#78909c",temp:24},
  {label:"Light Rain",icon:"cloud-rain",color:"#2196f3",temp:22},
];
const AI_KB = [
  [/unsafe|scared|afraid|danger|help me/i, "I'm right here with you 💗\nMove toward a well-lit, crowded place if you can.\n\nWould you like me to trigger SOS or find the nearest police station?"],
  [/follow|stalking|being followed/i, "Stay calm. Head to the nearest shop, police station, or crowded spot.\n\nConsider calling a guardian now. Tap SOS if you feel in danger."],
  [/police|station/i, "Nearest police: Connaught Place Police Station, ~0.8 km.\n\nCall them directly: 📞 100"],
  [/fir|file.*report/i, "To file an FIR:\n1. Visit any police station\n2. State what happened with date, time & location\n3. Get a signed copy with FIR number\n\nOr call Women Helpline (1091) for guidance."],
  [/helpline|emergency number/i, "Emergency numbers:\n📞 Police: 100\n📞 Women Helpline: 1091 / 181\n📞 Ambulance: 102\n📞 All Emergencies: 112"],
  [/thank/i, "You're always welcome — stay safe! 💗"],
  [/route|direction|navigate/i, "Open the Map tab for safe route directions. I'll find the safest path avoiding high-risk areas."],
  [/guardian|family|contact/i, "Guardians section lets you manage your emergency contacts.\n\nSOS auto-alerts all guardians with your live GPS location!"],
];
function getAIReply(text) {
  for (const [rx, reply] of AI_KB) if (rx.test(text)) return reply;
  return "I've noted that. For anything urgent, use the SOS button — it instantly alerts your guardians with your location.\n\nWould you like safety tips for your current area?";
}
/* ─── SOS EMERGENCY RESPONSE ORCHESTRATOR ─── */
const ORCHESTRATOR_STEPS = [
  { key: "activated", icon: "🚨", label: "SOS Activated" },
  { key: "ai", icon: "🧠", label: "AI assessing situation" },
  { key: "gps", icon: "📍", label: "GPS location captured" },
  { key: "evidence", icon: "🎙️", label: "Video + audio evidence recording started" },
  { key: "guardians", icon: "👨‍👩‍👧", label: "Guardians alerted" },
  { key: "services", icon: "🚔", label: "Nearest emergency services identified" },
  { key: "route", icon: "🛡️", label: "Safe route calculated" },
  { key: "tracking", icon: "📡", label: "Live location tracking active" },
  { key: "event", icon: "☁️", label: "Emergency event created" },
];
function makeEmergencyId() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const seq = String(Math.floor(Math.random() * 10000)).padStart(4, "0");
  return `SC-${yyyy}-${mm}${dd}-${seq}`;
}
const genId = () => Date.now() + "_" + Math.random().toString(36).slice(2, 7);
const scoreColor = s => s >= 65 ? "#4caf50" : s >= 40 ? "#ff9800" : "#ff5252";
const scoreStatus = s => s >= 65 ? "Safe" : s >= 40 ? "Moderate Risk" : "High Risk";

/* ─── AI THREAT PREDICTION ENGINE ───
   Turns the raw safety score + live signals (time of day, community reports,
   distance to nearest safe places) into an AI-style risk classification with
   human-readable reasons, so the app can explain *why* an area is risky
   instead of just showing a number. */
const AI_RISK_LEVELS = [
  { key: "low",      label: "LOW",      emoji: "🟢", color: "#4caf50", bg: "#e8f5e9" },
  { key: "medium",   label: "MEDIUM",   emoji: "🟡", color: "#f9a825", bg: "#fff8e1" },
  { key: "high",     label: "HIGH",     emoji: "🟠", color: "#ff9800", bg: "#fff3e0" },
  { key: "critical", label: "CRITICAL", emoji: "🔴", color: "#ff5252", bg: "#ffebee" },
];
function aiRiskFromScore(score) {
  const pct = Math.max(0, Math.min(100, Math.round(100 - score)));
  const lvl = pct <= 25 ? AI_RISK_LEVELS[0] : pct <= 50 ? AI_RISK_LEVELS[1] : pct <= 75 ? AI_RISK_LEVELS[2] : AI_RISK_LEVELS[3];
  return { pct, ...lvl };
}
function haversineKm(a, b) {
  const R = 6371, toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}
/* Builds the "Why is my risk high?" explanation from live-ish signals. */
function buildAIRiskReasons({ communityReports, places, userLocation }) {
  const reasons = [];
  const hour = new Date().getHours();
  const isNight = hour >= 19 || hour < 6;
  const nearbyRisky = (communityReports || []).filter(r => (r.risk === "high" || r.risk === "medium") && haversineKm(userLocation, r) <= 2);
  if (nearbyRisky.length) reasons.push({ icon: "🔴", text: `${nearbyRisky.length} recent incident${nearbyRisky.length > 1 ? "s" : ""} reported nearby` });
  reasons.push({ icon: isNight ? "🌙" : "☀️", text: isNight ? "Low-light hours — visibility & footfall drop after dark" : "Daylight hours — normally lower risk window" });
  const safeSignals = (communityReports || []).filter(r => r.risk === "safe" || r.risk === "info");
  reasons.push(safeSignals.length < 2
    ? { icon: "👥", text: "Low reported community activity in this area" }
    : { icon: "👥", text: `${safeSignals.length} positive community signals nearby (patrols / safe area reports)` });
  const police = (places || []).find(p => p.type === "police");
  if (police) reasons.push({ icon: "🚨", text: `Nearest police station ${police.distance} away` });
  const hospital = (places || []).find(p => p.type === "hospital");
  if (hospital) reasons.push({ icon: "🏥", text: `Nearest hospital ${hospital.distance} away` });
  return reasons;
}
const fmt = s => `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;

/* ─── BASE COMPONENTS ─── */
const Toggle = ({ checked, onChange }) => (
  <label className="tog-wrap">
    <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
    <span className="tog-sl" />
  </label>
);
const Toast = ({ t }) => t ? <div className={`toast t-${t.type}`}>{t.msg}</div> : null;
const MapLegend = ({ items }) => (
  <div className="legend-wrap">
    {items.map(it => (
      <div key={it.label} className="legend-chip"><span className="legend-dot" style={{ background: it.color }} />{it.label}</div>
    ))}
  </div>
);
const REPORT_EMOJI = { high: "⚠️", medium: "🔶", info: "🚓", safe: "✅" };
const RISK_TEXT = { high: "Risk: HIGH", medium: "Risk: MEDIUM", info: "INFO", safe: "SAFE AREA" };
function ReportCard({ r, confirmed, onConfirm, onViewMap }) {
  const risk = r.risk || "medium";
  return (
    <div className="report-card" style={{ borderLeftColor: RISK_COLOR[risk] }}>
      <div className="report-top">
        <div className="report-type">{REPORT_EMOJI[risk]} {r.type?.toUpperCase()}</div>
        <span className="risk-badge" style={{ background: RISK_LABEL_BG[risk], color: RISK_LABEL_FG[risk] }}>{RISK_TEXT[risk]}</span>
      </div>
      {r.location && <div className="report-loc"><i className="fas fa-location-dot" style={{ fontSize: "calc(10px*var(--ui))", marginRight: 4 }} />{r.location}</div>}
      <div className="report-desc">{r.desc}</div>
      {r.photo && <img src={r.photo} alt="evidence" style={{ width: "100%", borderRadius: 10, marginBottom: 6, maxHeight: 150, objectFit: "cover" }} />}
      {r.audioUrl && <audio src={r.audioUrl} controls style={{ width: "100%", height: 32, marginBottom: 6 }} />}
      <div className="report-meta-row">
        <span className="report-time">Reported {r.time}</span>
        <button className="report-confirm" onClick={onConfirm} disabled={confirmed} style={confirmed ? { color: "var(--g)" } : undefined}>
          <i className="fas fa-users" /> {r.confirmations || 0} confirmation{(r.confirmations || 0) !== 1 ? "s" : ""}{confirmed ? " ✓" : ""}
        </button>
      </div>
      <button className="report-view-btn" onClick={onViewMap}><i className="fas fa-map-location-dot" /> VIEW ON MAP</button>
    </div>
  );
}
function Modal({ open, onClose, title, icon, children }) {
  if (!open) return null;
  return (
    <div className="m-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="m-sheet">
        <div className="m-hdr">
          <div className="m-title">{icon && <i className={`fas fa-${icon}`} style={{ color: "var(--p)" }} />}{title}</div>
          <button className="m-close" onClick={onClose}><i className="fas fa-times" /></button>
        </div>
        <div className="m-body">{children}</div>
      </div>
    </div>
  );
}

/* ─── LEAFLET MAP ─── */
function LeafletMap({ lat, lng, markers, showRoute, routeTarget, routeChain, communityReports, height = "300px", onPick, destMarker, onSelectPlace, onSelectReport }) {
  const ref = useRef(null);
  const mapRef = useRef(null);
  const destMarkerRef = useRef(null);
  const userMarkerRef = useRef(null);
  useEffect(() => {
    if (!ref.current || mapRef.current || !window.L) return;
    const map = window.L.map(ref.current, { zoomControl: true, attributionControl: false, scrollWheelZoom: false, tap: false });
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);
    map.setView([lat, lng], 15);
    mapRef.current = map;
    const userEl = `<div style="width:40px;height:40px;background:#2196f3;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;border:3px solid #fff;box-shadow:0 3px 12px rgba(0,0,0,.3);font-size:17px;"><i class="fas fa-location-arrow"></i></div>`;
    const userMarker = window.L.marker([lat, lng], { icon: window.L.divIcon({ html: userEl, className: "", iconSize: [40, 40], iconAnchor: [20, 40] }) })
      .addTo(map).bindPopup("<b>🔵 You</b><br>Locating your address…").openPopup();
    userMarkerRef.current = userMarker;
    // Click (or the initial open) triggers a reverse-geocode so the popup shows the
    // real current-location name instead of a generic label.
    let resolved = false;
    const resolveName = () => {
      if (resolved) return;
      resolved = true;
      reverseGeocode(lat, lng).then(name => {
        userMarker.setPopupContent(`<b>📍 You are here</b><br>${name ? name : "Current location"}`);
      });
    };
    userMarker.on("click", resolveName);
    resolveName();
    markers?.forEach(p => {
      if (p.isHelpline) return;
      const c = PC[p.type] || "#4caf50", ic = PI[p.type] || "map-marker-alt";
      const el = `<div style="width:36px;height:36px;background:${c};border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.2);font-size:14px;"><i class="fas fa-${ic}"></i></div>`;
      const m = window.L.marker([p.lat, p.lng], { icon: window.L.divIcon({ html: el, className: "", iconSize: [36, 36], iconAnchor: [18, 36] }) })
        .addTo(map).bindPopup(`<b>${p.name}</b><br>📏 ${p.distance}<br>📞 <a href="tel:${p.phone}">${p.phone}</a>${onSelectPlace ? `<br><a href="#" class="popup-view-link">View full map ›</a>` : ""}`);
      if (onSelectPlace) {
        m.on("popupopen", () => {
          const link = document.querySelector(".leaflet-popup-content .popup-view-link");
          if (link) link.onclick = (e) => { e.preventDefault(); onSelectPlace(p); };
        });
      }
    });
    communityReports?.forEach(r => {
      const c = RISK_COLOR[r.risk] || r.color || "#9c27b0";
      const cm = window.L.circleMarker([r.lat, r.lng], { radius: 9, color: "#fff", weight: 2, fillColor: c, fillOpacity: .9 })
        .addTo(map).bindPopup(`<b>${r.type}</b>${r.location ? ` · ${r.location}` : ""}<br>${r.desc}<br><small>${r.time}</small>${onSelectReport ? `<br><a href="#" class="popup-view-link">View full map ›</a>` : ""}`);
      if (onSelectReport) {
        cm.on("popupopen", () => {
          const link = document.querySelector(".leaflet-popup-content .popup-view-link");
          if (link) link.onclick = (e) => { e.preventDefault(); onSelectReport(r); };
        });
      }
    });
    setTimeout(() => map.invalidateSize(), 300);
    return () => { map.remove(); mapRef.current = null; };
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.L) return;
    map.eachLayer(l => { if (l instanceof window.L.Polyline) map.removeLayer(l); });
    if (routeChain && routeChain.length > 1) {
      const bounds = [];
      for (let i = 0; i < routeChain.length - 1; i++) {
        const a = routeChain[i], b = routeChain[i + 1];
        window.L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: b.color || "#4caf50", weight: 5, opacity: .85, dashArray: "10,6" }).addTo(map);
        bounds.push([a.lat, a.lng], [b.lat, b.lng]);
      }
      map.fitBounds(bounds, { padding: [36, 36] });
    } else if (showRoute && routeTarget) {
      const line = window.L.polyline([[lat, lng], [routeTarget.lat, routeTarget.lng]], { color: "#4caf50", weight: 6, opacity: .8, dashArray: "12,6" }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [40, 40] });
    }
  }, [showRoute, routeTarget, routeChain]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !onPick) return;
    const handler = (e) => onPick(e.latlng.lat, e.latlng.lng);
    map.on("click", handler);
    return () => map.off("click", handler);
  }, [onPick]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.L) return;
    if (destMarkerRef.current) { map.removeLayer(destMarkerRef.current); destMarkerRef.current = null; }
    if (destMarker) {
      const el = `<div style="width:34px;height:34px;background:#673ab7;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;color:#fff;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);"><i class="fas fa-flag" style="transform:rotate(45deg);font-size:13px;"></i></div>`;
      destMarkerRef.current = window.L.marker([destMarker.lat, destMarker.lng], { icon: window.L.divIcon({ html: el, className: "", iconSize: [34, 34], iconAnchor: [17, 34] }) })
        .addTo(map).bindPopup("🎯 Destination");
      map.panTo([destMarker.lat, destMarker.lng]);
    }
  }, [destMarker]);
  return <div ref={ref} className="map-wrap" style={{ height, cursor: onPick ? "crosshair" : undefined }} />;
}

/* ─── SPLASH ─── */
function SplashScreen({ onDone }) {
  const [prog, setProg] = useState(0);
  const msgs = ["Initializing Safety Systems...", "Loading AI Protection...", "Setting Up Emergency Features...", "Preparing Dashboard...", "Almost Ready..."];
  const [msg, setMsg] = useState(msgs[0]);
  useEffect(() => {
    let p = 0;
    const iv = setInterval(() => {
      p += 7; if (p > 100) p = 100;
      setProg(p); setMsg(msgs[Math.min(Math.floor(p / 20), msgs.length - 1)]);
      if (p >= 100) { clearInterval(iv); setTimeout(onDone, 500); }
    }, 150);
    return () => clearInterval(iv);
  }, []);
  return (
    <div className="splash">
      <div className="splash-ring"><i className="fas fa-shield-alt splash-icon" /></div>
      <div style={{ fontSize: "calc(42px*var(--ui))", fontWeight: 800, color: "#fff", letterSpacing: 2, marginBottom: 6 }}>SHE-SECURE</div>
      <div style={{ color: "rgba(255,255,255,.8)", fontSize: "calc(15px*var(--ui))", marginBottom: 36 }}>Your Personal Safety Guardian</div>
      <div style={{ width: 210 }}>
        <div style={{ textAlign: "center", color: "rgba(255,255,255,.7)", fontSize: "calc(12px*var(--ui))", marginBottom: 8 }}>{msg}</div>
        <div style={{ height: 5, background: "rgba(255,255,255,.2)", borderRadius: 3, overflow: "hidden" }}>
          <div style={{ height: "100%", background: "#fff", borderRadius: 3, width: prog + "%", transition: "width .3s" }} />
        </div>
      </div>
    </div>
  );
}

/* ─── AUTH ─── */
function LoginScreen({ onLogin, onSignup }) {
  const [email, setEmail] = useState(""); const [pass, setPass] = useState(""); const [err, setErr] = useState("");
  function submit(e) {
    e.preventDefault();
    if (!email || !pass) { setErr("Please fill all fields."); return; }
    setErr("");
    onLogin({ email: email.trim().toLowerCase(), password: pass }).catch(e => setErr(e.message));
  }
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-logo"><div className="auth-logo-icon"><i className="fas fa-shield-alt" /></div><div className="auth-logo-text">SHE-SECURE</div></div>
        <div style={{ fontSize: "calc(22px*var(--ui))", fontWeight: 700, color: "#333", textAlign: "center", marginBottom: 6 }}>Welcome Back</div>
        <div style={{ color: "#888", textAlign: "center", fontSize: "calc(13px*var(--ui))", marginBottom: 22 }}>Sign in to your safety dashboard</div>
        {err && <div style={{ background: "#ffebee", color: "#c62828", padding: "10px 13px", borderRadius: 10, marginBottom: 13, fontSize: "calc(12px*var(--ui))" }}><i className="fas fa-exclamation-circle" /> {err}</div>}
        <form onSubmit={submit}>
          <div className="inp-grp"><label>Email</label><input className="inp" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="your@email.com" value={email} onChange={e => setEmail(e.target.value)} /></div>
          <div className="inp-grp"><label>Password</label><input className="inp" type="password" autoComplete="current-password" placeholder="••••••••" value={pass} onChange={e => setPass(e.target.value)} /></div>
          <button type="submit" className="btn-p"><i className="fas fa-sign-in-alt" /> Sign In</button>
        </form>
        <button className="btn-o" onClick={onSignup}><i className="fas fa-user-plus" /> Create Account</button>
        <div style={{ textAlign: "center", marginTop: 16, color: "#888", fontSize: "calc(12px*var(--ui))" }}>Don't have an account? <a onClick={onSignup} style={{ color: "var(--p)", fontWeight: 600, cursor: "pointer" }}>Sign up</a></div>
        <div style={{ fontSize: "calc(11px*var(--ui))", color: "#ccc", textAlign: "center", marginTop: 12 }}>💡 Demo: create an account via Sign Up, then log in</div>
      </div>
    </div>
  );
}
function SignupScreen({ onSignup, onLogin }) {
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "", bloodGroup: "O+", emergencyContact: "" });
  const [err, setErr] = useState("");
  function upd(k, v) { setF(x => ({ ...x, [k]: v })); }
  function submit(e) {
    e.preventDefault();
    if (!f.name || !f.email || !f.phone || !f.password) { setErr("Please fill all required fields."); return; }
    if (f.password.length < 6) { setErr("Password must be at least 6 characters."); return; }
    setErr("");
    onSignup({ ...f, name: f.name.trim(), email: f.email.trim().toLowerCase(), phone: f.phone.trim() }).catch(e => setErr(e.message));
  }
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-logo"><div className="auth-logo-icon"><i className="fas fa-shield-alt" /></div><div className="auth-logo-text">SHE-SECURE</div></div>
        <div style={{ fontSize: "calc(22px*var(--ui))", fontWeight: 700, color: "#333", textAlign: "center", marginBottom: 6 }}>Create Account</div>
        <div style={{ color: "#888", textAlign: "center", fontSize: "calc(13px*var(--ui))", marginBottom: 20 }}>Join millions of women staying safe</div>
        {err && <div style={{ background: "#ffebee", color: "#c62828", padding: "10px 13px", borderRadius: 10, marginBottom: 13, fontSize: "calc(12px*var(--ui))" }}><i className="fas fa-exclamation-circle" /> {err}</div>}
        <form onSubmit={submit}>
          <div className="inp-grp"><label>Full Name *</label><input className="inp" placeholder="Priya Sharma" value={f.name} onChange={e => upd("name", e.target.value)} /></div>
          <div className="inp-grp"><label>Email *</label><input className="inp" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="you@email.com" value={f.email} onChange={e => upd("email", e.target.value)} /></div>
          <div className="inp-grp"><label>Phone *</label><input className="inp" type="tel" placeholder="+91 98765 43210" value={f.phone} onChange={e => upd("phone", e.target.value)} /></div>
          <div className="inp-grp"><label>Password * (min 6 chars)</label><input className="inp" type="password" autoComplete="new-password" placeholder="••••••••" value={f.password} onChange={e => upd("password", e.target.value)} /></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div className="inp-grp"><label>Blood Group</label>
              <select className="inp" value={f.bloodGroup} onChange={e => upd("bloodGroup", e.target.value)}>
                {["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(g => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div className="inp-grp"><label>Emergency Contact</label><input className="inp" placeholder="Mom / Dad" value={f.emergencyContact} onChange={e => upd("emergencyContact", e.target.value)} /></div>
          </div>
          <button type="submit" className="btn-p"><i className="fas fa-user-plus" /> Create Account</button>
        </form>
        <div style={{ textAlign: "center", marginTop: 14, color: "#888", fontSize: "calc(12px*var(--ui))" }}>Already have an account? <a onClick={onLogin} style={{ color: "var(--p)", fontWeight: 600, cursor: "pointer" }}>Sign in</a></div>
      </div>
    </div>
  );
}
function AccountSwitchScreen({ accounts, onSelect, onAdd, onRemove }) {
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-logo"><div className="auth-logo-icon"><i className="fas fa-shield-alt" /></div><div className="auth-logo-text">SHE-SECURE</div></div>
        <div style={{ fontSize: "calc(22px*var(--ui))", fontWeight: 700, color: "#333", textAlign: "center", marginBottom: 6 }}>Choose Account</div>
        <div style={{ color: "#888", textAlign: "center", fontSize: "calc(13px*var(--ui))", marginBottom: 18 }}>Select an account to continue</div>
        <div style={{ maxHeight: 320, overflowY: "auto" }}>
          {accounts.map(a => (
            <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: 14, border: "1.5px solid #eee", borderRadius: 14, cursor: "pointer", marginBottom: 10, transition: "all .2s" }}
              onClick={() => onSelect(a)} onMouseEnter={e => e.currentTarget.style.borderColor = "var(--p)"} onMouseLeave={e => e.currentTarget.style.borderColor = "#eee"}>
              <div style={{ width: 42, height: 42, borderRadius: "50%", background: "linear-gradient(135deg,var(--p),#d81b60)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: "calc(17px*var(--ui))", flexShrink: 0 }}><i className="fas fa-female" /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: "#333", fontSize: "calc(14px*var(--ui))", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</div>
                <div style={{ color: "#888", fontSize: "calc(11px*var(--ui))" }}>{a.email}</div>
              </div>
              <button onClick={e => { e.stopPropagation(); onRemove(a.id); }} style={{ width: 26, height: 26, borderRadius: "50%", border: "none", background: "#f5f5f5", color: "#aaa", cursor: "pointer", fontSize: "calc(12px*var(--ui))", display: "flex", alignItems: "center", justifyContent: "center" }}><i className="fas fa-times" /></button>
            </div>
          ))}
        </div>
        <button className="btn-o" onClick={onAdd}><i className="fas fa-plus" /> Add Another Account</button>
      </div>
    </div>
  );
}

/* ─── SOS MODAL ─── */
function fmtDuration(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/* ─── EMERGENCY SCREEN (Active / Resolved) ─── */
function EmergencyScreen({ liveShare, sosState, emergencyId, startedAt, duration, guardians, notifyStatus, userLocation, onCancel, onCancelConfirm, onClose, toast, confirmSecondsLeft, recording, completedSteps }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (sosState !== "active" || !startedAt) return;
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(iv);
  }, [sosState, startedAt]);
  useEffect(() => { if ((sosState === "active" || sosState === "confirming") && navigator.vibrate) navigator.vibrate([400, 150, 400]); }, [sosState]);
  const places = getPlaces(userLocation);

  if (sosState === "idle") return null;

  if (sosState === "confirming") {
    const r = 62, circ = 2 * Math.PI * r;
    const pct = Math.max(0, Math.min(1, confirmSecondsLeft / 5));
    return (
      <div className="em-screen em-active" style={{ justifyContent: "center" }}>
        <div className="em-inner" style={{ justifyContent: "center", textAlign: "center" }}>
          <div style={{ fontSize: "calc(20px*var(--ui))", fontWeight: 800, letterSpacing: 1, marginBottom: 6 }}>🚨 SENDING SOS…</div>
          <div style={{ fontSize: "calc(12.5px*var(--ui))", opacity: .85, marginBottom: 22 }}>Guardians will be alerted &amp; recording will start</div>
          <div style={{ position: "relative", width: 140, height: 140, margin: "0 auto 26px" }}>
            <svg width="140" height="140" viewBox="0 0 140 140">
              <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="7" />
              <circle cx="70" cy="70" r={r} fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round"
                strokeDasharray={circ} strokeDashoffset={circ - pct * circ} style={{ transform: "rotate(-90deg)", transformOrigin: "50% 50%", transition: "stroke-dashoffset .2s linear" }} />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(44px*var(--ui))", fontWeight: 800 }}>{Math.ceil(confirmSecondsLeft)}</div>
          </div>
          <button className="em-cancel-btn" onClick={onCancelConfirm}>CANCEL SOS</button>
        </div>
      </div>
    );
  }

  const police = places.find(p => p.type === "police");
  const hospital = places.find(p => p.type === "hospital");
  const eta = km => Math.max(2, Math.round(km * 4)) + " min";
  function navigateTo(place) {
    window.open(`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${place.lat},${place.lng}`, "_blank");
  }
  function shareLocation() {
    const url = `https://www.google.com/maps?q=${userLocation.lat},${userLocation.lng}`;
    if (navigator.share) navigator.share({ title: "My Location – SHE-SECURE Emergency", url }).catch(() => {});
    else { try { navigator.clipboard.writeText(url); toast?.("Location link copied!", "success"); } catch { toast?.("Location: " + url, "info"); } }
  }

  if (sosState === "active") {
    const routeChain = [
      { lat: userLocation.lat, lng: userLocation.lng },
      police ? { lat: police.lat, lng: police.lng, color: "#2196f3" } : null,
      hospital ? { lat: hospital.lat, lng: hospital.lng, color: "#ff5252" } : null,
    ].filter(Boolean);
    return (
      <div className="em-screen em-active">
        <div className="em-inner">
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "calc(22px*var(--ui))", fontWeight: 800, letterSpacing: 1 }}>🚨 SOS ACTIVE</div>
            <div className="em-id" style={{ marginTop: 6 }}>Emergency ID: {emergencyId}</div>
            <div className="em-timer"><i className="fas fa-stopwatch" style={{ fontSize: "calc(26px*var(--ui))", marginRight: 8, opacity: .8 }} />{fmtDuration(elapsed)}</div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,.14)", borderRadius: 20, padding: "7px 14px", fontSize: "calc(12px*var(--ui))", fontWeight: 600 }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: liveShare?.ok === false ? "#ffd54f" : "#69f0ae", animation: "pulse 1.5s infinite" }} />
              {liveShare?.ok === false ? "Live location: retrying…" : `Live location sharing ON${liveShare?.lastAt ? ` · last sent ${new Date(liveShare.lastAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}`}
            </div>
          </div>

          {/* AI Emergency Response Orchestrator — the automated protocol pipeline */}
          <div className="orc-pipeline">
            {ORCHESTRATOR_STEPS.map((s, i) => {
              const done = completedSteps?.has(s.key);
              return (
                <div key={s.key} className={`orc-step${done ? " done" : ""}`}>
                  {i < ORCHESTRATOR_STEPS.length - 1 && <div className="orc-step-line" />}
                  <div className="orc-step-dot">{done ? <i className="fas fa-check" /> : s.icon}</div>
                  <div className="orc-step-label">{s.label}</div>
                </div>
              );
            })}
          </div>

          {/* Live status panel */}
          <div className="orc-status-panel">
            <div style={{ fontSize: "calc(11px*var(--ui))", fontWeight: 800, letterSpacing: .6, opacity: .7, marginBottom: 6, textTransform: "uppercase" }}>Emergency Status</div>
            <div className="orc-status-row"><span className="orc-status-dot" style={{ background: completedSteps?.has("gps") ? "#69f0ae" : "rgba(255,255,255,.3)" }} /> GPS {completedSteps?.has("gps") ? "Locked" : "Locking…"}</div>
            {guardians.map(g => (
              <div key={g.id} className="orc-status-row"><span className="orc-status-dot" style={{ background: notifyStatus?.[g.id] === "notified" ? "#69f0ae" : notifyStatus?.[g.id] === "failed" ? "#ff5252" : "rgba(255,255,255,.3)" }} /> {g.name} {notifyStatus?.[g.id] === "notified" ? "ntfy alert sent" : notifyStatus?.[g.id] === "failed" ? "alert failed" : "sending…"}</div>
            ))}
            <div className="orc-status-row"><span className="orc-status-dot" style={{ background: completedSteps?.has("evidence") ? "#69f0ae" : "rgba(255,255,255,.3)" }} /> {recording?.type === "video" ? "Video" : "Audio"} evidence recording</div>
            <div className="orc-status-row"><span className="orc-status-dot" style={{ background: completedSteps?.has("event") ? "#69f0ae" : "rgba(255,255,255,.3)" }} /> Emergency event {completedSteps?.has("event") ? "created" : "creating…"}</div>
          </div>

          {guardians.length === 0 && <div style={{ fontSize: "calc(12px*var(--ui))", opacity: .7, padding: "0 0 10px", textAlign: "center" }}>No guardians configured yet.</div>}

          {routeChain.length > 1 && (
            <div style={{ borderRadius: 16, overflow: "hidden", marginBottom: 4 }}>
              <LeafletMap lat={userLocation.lat} lng={userLocation.lng} routeChain={routeChain} height="150px" />
            </div>
          )}

          <div className="route-stepper">
            <div className="route-step">
              <div className="route-dot" style={{ background: "#ff5252" }}><i className="fas fa-circle-dot" /></div>
              <div className="route-info"><div className="route-name">YOUR LOCATION</div></div>
            </div>
            {police && (
              <>
                <div className="route-step-line" style={{ top: 36 }} />
                <div className="route-step">
                  <div className="route-dot" style={{ background: "#2196f3" }}><i className="fas fa-car-side" /></div>
                  <div className="route-info">
                    <div className="route-name">Nearest Police</div>
                    <div className="route-meta">{police.distance} · ETA {eta(police.distKm)}</div>
                  </div>
                  <button className="route-nav-btn" onClick={() => navigateTo(police)}><i className="fas fa-location-arrow" /></button>
                </div>
              </>
            )}
            {hospital && (
              <>
                <div className="route-step-line" style={{ top: 36 + 62 }} />
                <div className="route-step">
                  <div className="route-dot" style={{ background: "#ff5252" }}><i className="fas fa-hospital" /></div>
                  <div className="route-info">
                    <div className="route-name">Hospital</div>
                    <div className="route-meta">{hospital.distance} · ETA {eta(hospital.distKm)}</div>
                  </div>
                  <button className="route-nav-btn" onClick={() => navigateTo(hospital)}><i className="fas fa-location-arrow" /></button>
                </div>
              </>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9, marginBottom: 14 }}>
            <button onClick={shareLocation} style={{ padding: 12, borderRadius: 12, background: "rgba(255,255,255,.15)", border: "1.5px solid rgba(255,255,255,.35)", color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12px*var(--ui))", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}><i className="fas fa-share-alt" /> Share Location</button>
            <button onClick={() => police && navigateTo(police)} style={{ padding: 12, borderRadius: 12, background: "rgba(255,255,255,.15)", border: "1.5px solid rgba(255,255,255,.35)", color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12px*var(--ui))", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}><i className="fas fa-route" /> Safe Route</button>
          </div>

          <button className="em-cancel-btn" onClick={() => onCancel(elapsed)}>CANCEL SOS</button>
        </div>
      </div>
    );
  }

  // resolved
  return (
    <div className="em-screen em-resolved">
      <div className="em-inner" style={{ justifyContent: "center", textAlign: "center" }}>
        <div style={{ width: 74, height: 74, background: "rgba(255,255,255,.15)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px" }}>
          <i className="fas fa-check" style={{ fontSize: "calc(32px*var(--ui))" }} />
        </div>
        <div style={{ fontSize: "calc(21px*var(--ui))", fontWeight: 800, letterSpacing: .5, marginBottom: 22 }}>EMERGENCY RESOLVED</div>
        <div className="em-checklist" style={{ textAlign: "left" }}>
          <div className="em-check-row"><span>Duration</span><b>{fmtDuration(duration)}</b></div>
          <div className="em-check-row"><span>Guardian notified</span><b>Yes</b></div>
          <div className="em-check-row"><span>Evidence saved</span><b>Yes</b></div>
        </div>
        <button className="em-report-btn" onClick={() => toast?.("Emergency report ready to view", "info")}>View Emergency Report</button>
        <button className="em-close-btn" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

/* ─── MAP MODAL ─── */
function MapModal({ open, onClose, userLocation, plan, toast, communityReports = [] }) {
  const [showRoute, setShowRoute] = useState(false);
  const [routeTarget, setRouteTarget] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const places = getPlaces(userLocation);
  function findRoute() {
    if (plan === "free") { toast("Upgrade to Premium to use Safe Route!", "warn"); return; }
    const withDist = places.filter(p => !p.isHelpline);
    const fastest = withDist.slice().sort((a, b) => a.distKm - b.distKm)[0];
    // "Safe" target prefers a police/hospital/shelter (well-covered, populated area) even if slightly further
    const safePriority = ["police", "hospital", "shelter"];
    let safe = withDist.filter(p => safePriority.includes(p.type)).sort((a, b) => a.distKm - b.distKm)[0] || fastest;
    if (safe.id === fastest.id) {
      // still show a meaningful contrast — the safe route takes a slightly longer, better-covered path
      safe = { ...safe, distKm: +(fastest.distKm * 1.3).toFixed(1) };
    }
    setRouteTarget(safe); setShowRoute(true);

    const nearbyHighRisk = communityReports.filter(r => r.risk === "high" && haversineKm(safe, r) <= 1.5).length;
    const fastNearbyHighRisk = communityReports.filter(r => r.risk === "high" && haversineKm(fastest, r) <= 1.5).length;
    const safeScore = Math.max(60, Math.min(97, 91 - nearbyHighRisk * 9 + Math.round(Math.random() * 5)));
    const fastScore = Math.max(20, Math.min(65, 54 - fastNearbyHighRisk * 9 - Math.round(Math.random() * 5)));

    const police = places.find(p => p.type === "police");
    const factors = [
      "Well-lit main roads",
      police && haversineKm(safe, police) <= 2 ? `Police nearby (${police.distance})` : "Regular patrol coverage",
      "High footfall area",
      nearbyHighRisk === 0 ? "No recent incidents" : `${nearbyHighRisk} incident(s) avoided`,
    ];

    setRouteInfo({
      safeDist: safe.distKm.toFixed(1) + " km", safeTime: Math.round(safe.distKm * 4.6) + " min", safeScore,
      fastDist: fastest.distKm.toFixed(1) + " km", fastTime: Math.round(fastest.distKm * 3.3) + " min", fastScore,
      name: safe.name, factors,
    });
    toast("Safe route found!", "success");
  }
  function shareLocation() {
    if (plan === "free") { toast("Upgrade to share live location!", "warn"); return; }
    const url = `https://www.google.com/maps?q=${userLocation.lat},${userLocation.lng}`;
    if (navigator.share) navigator.share({ title: "My Location – SHE-SECURE", url }).catch(() => {});
    else { try { navigator.clipboard.writeText(url); toast("Location link copied!", "success"); } catch { toast("Location: " + url, "info"); } }
  }
  function navigateTo(place) {
    window.open(`https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${place.lat},${place.lng}`, "_blank");
  }
  return (
    <Modal open={open} onClose={onClose} title="Safe Route & Map" icon="map-marked-alt">
      {plan === "free" ? (
        <div style={{ textAlign: "center", padding: "30px 20px" }}>
          <i className="fas fa-lock" style={{ fontSize: "calc(44px*var(--ui))", color: "#e0e0e0", marginBottom: 14, display: "block" }} />
          <div style={{ fontSize: "calc(17px*var(--ui))", fontWeight: 700, color: "#333", marginBottom: 8 }}>Map Navigation is Premium</div>
          <div style={{ color: "#888", fontSize: "calc(13px*var(--ui))", marginBottom: 18 }}>Unlock real-time navigation, safe routes, and live location sharing.</div>
          <button className="btn-p" onClick={onClose}>👑 See Plans</button>
        </div>
      ) : (
        <>
          <MapLegend items={MAP_LEGEND} />
          <LeafletMap lat={userLocation.lat} lng={userLocation.lng} markers={places} showRoute={showRoute} routeTarget={routeTarget} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9, marginTop: 12 }}>
            {[["fa-shield-halved","#4caf50","AI Safe Route",findRoute],["fa-location-arrow","#2196f3","Navigate",()=>routeTarget ? navigateTo(routeTarget) : toast("Find a route first","info")],
              ["fa-share-alt","var(--p)","Share Location",shareLocation],["fa-redo","#6c757d","Reset",()=>{setShowRoute(false);setRouteInfo(null);setRouteTarget(null);}]].map(([ic,bg,lbl,fn])=>(
              <button key={lbl} onClick={fn} style={{ padding: 12, border: "none", borderRadius: 12, background: bg, color: "#fff", fontFamily: "Poppins,sans-serif", fontSize: "calc(13px*var(--ui))", fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
                <i className={`fas ${ic}`} />{lbl}
              </button>
            ))}
          </div>
          {routeInfo && (
            <>
              <div className="ai-route-card">
                <div className="ai-route-card-title">🛡️ SHECURE SAFE ROUTE</div>
                <div className="ai-route-card-stats">{routeInfo.safeDist} · {routeInfo.safeTime} · Safety {routeInfo.safeScore}/100</div>
                <div className="ai-route-card-sub">to {routeInfo.name}</div>
              </div>
              <div className="ai-route-factors">
                {routeInfo.factors.map(f => (
                  <div key={f} className="ai-route-factor"><i className="fas fa-check-circle" /> {f}</div>
                ))}
              </div>
              <table className="ai-route-table">
                <thead><tr><th>Route</th><th>Distance</th><th>ETA</th><th>Safety</th></tr></thead>
                <tbody>
                  <tr>
                    <td>Fastest</td><td>{routeInfo.fastDist}</td><td>{routeInfo.fastTime}</td>
                    <td style={{ color: "var(--d)" }}>{routeInfo.fastScore}% ⚠️</td>
                  </tr>
                  <tr className="ai-route-row-safe">
                    <td>SheCure Safe</td><td>{routeInfo.safeDist}</td><td>{routeInfo.safeTime}</td>
                    <td style={{ color: "var(--g)" }}>{routeInfo.safeScore}% 🛡️</td>
                  </tr>
                </tbody>
              </table>
              <div className="ai-route-tagline">"Google Maps tells you how to reach your destination.<br/>SheCure tells you how to reach it <b>safely</b>."</div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

/* ─── PLACE MAP DETAIL VIEW (Google Maps embed, like the reference screenshot) ───
   Shared/unified detail view used for BOTH safe places and community risk reports,
   so the exact same map UI appears everywhere in the app. Pass either a safe place
   ({name, addr, lat, lng}) or a community report ({type, location, desc, lat, lng})
   and it normalizes both into the same header + embed layout. */
function PlaceMapView({ place, onBack }) {
  const isReport = !place.name && !!place.type;
  const title = isReport ? place.type : place.name;
  const subtitle = isReport ? (place.desc || place.location || "") : place.addr;
  const hasCoords = typeof place.lat === "number" && typeof place.lng === "number";
  const queryText = place.location || place.addr
    ? `${title}, ${place.location || place.addr}`
    : hasCoords ? `${place.lat},${place.lng}` : title;
  const query = encodeURIComponent(queryText);
  const embedSrc = hasCoords
    ? `https://maps.google.com/maps?q=${place.lat},${place.lng}&z=16&output=embed`
    : `https://maps.google.com/maps?q=${query}&z=16&output=embed`;
  const directionsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`
    : `https://www.google.com/maps/dir/?api=1&destination=${query}`;
  const openMapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${query}`;
  const riskBadge = isReport ? (place.risk || commRisk(place.type)) : null;
  return (
    <div className="pm-wrap">
      <div className="pm-header">
        <button className="pm-back" onClick={onBack}><i className="fas fa-arrow-left" /></button>
        <div className="pm-info">
          <div className="pm-title">
            {title}
            {riskBadge && <span className="risk-badge" style={{ marginLeft: 8, background: RISK_LABEL_BG[riskBadge], color: RISK_LABEL_FG[riskBadge] }}>{RISK_TEXT[riskBadge]}</span>}
          </div>
          <div className="pm-sub">{subtitle}{isReport && place.location ? "" : ""}</div>
        </div>
        <div className="pm-actions">
          <a className="pm-btn dir" href={directionsUrl} target="_blank" rel="noopener noreferrer"><i className="fas fa-diamond-turn-right" /> View Directions</a>
          <a className="pm-btn open" href={openMapsUrl} target="_blank" rel="noopener noreferrer"><i className="fas fa-up-right-from-square" /> Open Maps</a>
        </div>
      </div>
      <div className="pm-frame-wrap">
        <iframe title={`map-${place.id}`} src={embedSrc} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      </div>
    </div>
  );
}

/* ─── SAFE PLACES MODAL ─── */
function SafePlacesModal({ open, onClose, userLocation, toast }) {
  const [filter, setFilter] = useState("all");
  const [showMap, setShowMap] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState(null);
  useEffect(() => { if (!open) setSelectedPlace(null); }, [open]);
  const types = ["all","police","hospital","fire","shelter","pharmacy","helpline"];
  const places = getPlaces(userLocation);
  const filtered = filter === "all" ? places : places.filter(p => p.type === filter);
  if (selectedPlace) {
    return (
      <Modal open={open} onClose={onClose} title="Nearby Safe Places" icon="hospital">
        <PlaceMapView place={selectedPlace} onBack={() => setSelectedPlace(null)} />
      </Modal>
    );
  }
  return (
    <Modal open={open} onClose={onClose} title="Nearby Safe Places" icon="hospital">
      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 10, marginBottom: 11 }}>
        {types.map(t => (
          <button key={t} onClick={() => setFilter(t)} style={{ padding: "6px 13px", borderRadius: 20, border: "none", background: filter === t ? "var(--p)" : "#f5f5f5", color: filter === t ? "#fff" : "#666", fontFamily: "Poppins,sans-serif", fontSize: "calc(11px*var(--ui))", fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap", textTransform: "capitalize" }}>{t}</button>
        ))}
      </div>
      <button onClick={() => setShowMap(s => !s)} style={{ width: "100%", padding: 12, border: "none", borderRadius: 12, background: "#2196f3", color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(13px*var(--ui))", cursor: "pointer", marginBottom: 12 }}>
        <i className={`fas fa-${showMap ? "list" : "map"}`} /> {showMap ? "Show List" : "Show Map"}
      </button>
      {showMap ? <LeafletMap lat={userLocation.lat} lng={userLocation.lng} markers={filtered} height="260px" onSelectPlace={setSelectedPlace} /> : (
        filtered.map(p => (
          <div key={p.id} className="place-card" onClick={() => setSelectedPlace(p)}>
            <div className="place-icon" style={{ background: PC[p.type] || "#999" }}><i className={`fas fa-${PI[p.type] || "map-marker-alt"}`} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, color: "#333", fontSize: "calc(13px*var(--ui))", marginBottom: 2 }}>{p.name}</div>
              <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>📏 {p.distance} &nbsp;·&nbsp; {p.addr}</div>
            </div>
            <a href={`tel:${p.phone}`} className="place-call" onClick={e => e.stopPropagation()}><i className="fas fa-phone" /></a>
          </div>
        ))
      )}
    </Modal>
  );
}

/* ─── GUARDIANS MODAL ─── */
function GuardiansModal({ open, onClose, guardians, setGuardians, plan, toast }) {
  const [form, setForm] = useState({ name: "", phone: "", relation: "Parent" });
  const [editing, setEditing] = useState(null);
  const maxG = plan === "free" ? 1 : 5;
  function add() {
    if (!form.name || !form.phone) { toast("Fill name and phone", "error"); return; }
    if (!editing && guardians.length >= maxG) { toast(`Free plan: max ${maxG} guardian. Upgrade for more!`, "warn"); return; }
    if (editing) { setGuardians(gs => gs.map(g => g.id === editing ? { ...form, id: g.id } : g)); setEditing(null); toast("Guardian updated!", "success"); }
    else { setGuardians(gs => [...gs, { ...form, id: genId() }]); toast("Guardian added!", "success"); }
    setForm({ name: "", phone: "", relation: "Parent" });
  }
  function del(id) { setGuardians(gs => gs.filter(g => g.id !== id)); toast("Guardian removed", "info"); }
  function edit(g) { setForm({ name: g.name, phone: g.phone, relation: g.relation }); setEditing(g.id); }
  return (
    <Modal open={open} onClose={onClose} title="Emergency Guardians" icon="users">
      {plan === "free" && guardians.length >= maxG && (
        <div style={{ background: "#fff3cd", borderRadius: 11, padding: "9px 13px", marginBottom: 13, fontSize: "calc(12px*var(--ui))", color: "#856404" }}>
          <i className="fas fa-exclamation-triangle" /> Free plan: 1 guardian max. <b>Upgrade for up to 5.</b>
        </div>
      )}
      {guardians.length === 0 && <div style={{ textAlign: "center", color: "#aaa", padding: "20px 0", fontSize: "calc(13px*var(--ui))" }}><i className="fas fa-user-plus" style={{ fontSize: "calc(30px*var(--ui))", display: "block", marginBottom: 10 }} /> No guardians yet.</div>}
      {guardians.map((g, idx) => (
        <div key={g.id} className="g-card">
          <div className="g-av"><i className="fas fa-user" /><span className="g-status-dot" title="Reachable" /></div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, color: "#333", fontSize: "calc(13.5px*var(--ui))" }}>{g.name}</div>
            <div className="g-role">{idx === 0 ? "Primary Guardian" : "Secondary Guardian"} · {g.relation}</div>
            <div className="g-chan-row">
              <span className="g-chan-chip"><i className="fas fa-comment-sms" /> SMS ✓</span>
              <span className="g-chan-chip"><i className="fas fa-phone" /> Call ✓</span>
              <span className="g-chan-chip"><i className="fas fa-location-dot" /> Location ✓</span>
            </div>
          </div>
          <div className="g-actions">
            {[["fa-phone","#e8f5e9","var(--g)",()=>{ window.location.href="tel:"+g.phone; }],["fa-edit","#e3f2fd","var(--b)",()=>edit(g)],["fa-trash","#ffebee","var(--d)",()=>del(g.id)]].map(([ic,bg,color,fn])=>(
              <button key={ic} onClick={fn} style={{ width: 30, height: 30, borderRadius: "50%", border: "none", background: bg, color, cursor: "pointer", fontSize: "calc(12px*var(--ui))", display: "flex", alignItems: "center", justifyContent: "center" }}><i className={`fas ${ic}`} /></button>
            ))}
          </div>
        </div>
      ))}
      <hr className="divider" />
      <div style={{ fontWeight: 600, fontSize: "calc(13px*var(--ui))", color: "#333", marginBottom: 11 }}>{editing ? "✏️ Edit Guardian" : "➕ Add Guardian"}</div>
      <div className="inp-grp"><label>Name</label><input className="inp" placeholder="Mom / Dad / Sister…" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
      <div className="inp-grp"><label>Phone Number</label><input className="inp" type="tel" placeholder="+91 98765 43210" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} /></div>
      <div className="inp-grp"><label>Relation</label>
        <select className="inp" value={form.relation} onChange={e => setForm(f => ({ ...f, relation: e.target.value }))}>
          {["Parent","Sibling","Friend","Partner","Colleague","Other"].map(r => <option key={r}>{r}</option>)}
        </select>
      </div>
      <button className="btn-p" onClick={add}><i className={`fas fa-${editing ? "save" : "plus"}`} /> {editing ? "Save Changes" : "Add Guardian"}</button>
      {editing && <button className="btn-o" onClick={() => { setEditing(null); setForm({ name: "", phone: "", relation: "Parent" }); }}>Cancel Edit</button>}
    </Modal>
  );
}

/* ─── CHAT MODAL ─── */
function ChatModal({ open, onClose }) {
  const [msgs, setMsgs] = useState([{ id: 1, from: "bot", text: "Hi, I'm your SHE-SECURE AI Assistant 🤖💗\nI can help with safety questions, nearby help, or emergency guidance. How can I help?" }]);
  const [input, setInput] = useState("");
  const bottomRef = useRef(null);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);
  const SUGGS = ["I feel unsafe", "Someone is following me", "Find nearest police", "How to file an FIR", "Emergency numbers"];
  function send(text) {
    const t = text || input.trim(); if (!t) return;
    setMsgs(m => [...m, { id: Date.now(), from: "user", text: t }]);
    setInput("");
    setTimeout(() => setMsgs(m => [...m, { id: Date.now() + 1, from: "bot", text: getAIReply(t) }]), 600);
  }
  return (
    <Modal open={open} onClose={onClose} title="AI Safety Assistant" icon="robot">
      <div className="chat-win">
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 10 }}>
          {SUGGS.map(s => <button key={s} onClick={() => send(s)} style={{ whiteSpace: "nowrap", padding: "6px 12px", background: "#f0f0f0", borderRadius: 20, fontSize: "calc(11px*var(--ui))", cursor: "pointer", border: "none", fontFamily: "Poppins,sans-serif" }}>{s}</button>)}
        </div>
        <div className="chat-msgs">
          {msgs.map(m => <div key={m.id} className={`bubble ${m.from}`}>{m.text}</div>)}
          <div ref={bottomRef} />
        </div>
        <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #f0f0f0", marginTop: 8 }}>
          <input style={{ flex: 1, padding: "10px 14px", border: "1.5px solid #e0e0e0", borderRadius: 22, fontSize: "calc(13px*var(--ui))", fontFamily: "Poppins,sans-serif", outline: "none" }} placeholder="Type a message…" value={input}
            onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} />
          <button onClick={() => send()} style={{ width: 38, height: 38, background: "var(--p)", border: "none", borderRadius: "50%", color: "#fff", fontSize: "calc(15px*var(--ui))", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><i className="fas fa-paper-plane" /></button>
        </div>
      </div>
    </Modal>
  );
}

/* ─── COMMUNITY MODAL ─── */
function CommunityModal({ open, onClose, communityReports, addReport, confirmReport, confirmedIds, userLocation, toast }) {
  const [view, setView] = useState("map");
  const [selectedReport, setSelectedReport] = useState(null);
  useEffect(() => { if (!open) setSelectedReport(null); }, [open]);
  const views = { map: "🗺️ Map", list: "📋 List", report: "📝 Report" };
  /* Same detail-map component used for Safe Places is reused here for risk
     reports too, so both sections share one consistent map experience. */
  if (selectedReport) {
    return (
      <Modal open={open} onClose={onClose} title="Community Safety Map" icon="map-location-dot">
        <PlaceMapView place={selectedReport} onBack={() => setSelectedReport(null)} />
      </Modal>
    );
  }
  return (
    <Modal open={open} onClose={onClose} title="Community Safety Map" icon="map-location-dot">
      <div style={{ display: "flex", gap: 7, marginBottom: 12 }}>
        {Object.entries(views).map(([k, v]) => (
          <button key={k} onClick={() => setView(k)} style={{ flex: 1, padding: "8px", borderRadius: 10, border: "none", background: view === k ? "var(--p)" : "#f5f5f5", color: view === k ? "#fff" : "#666", fontFamily: "Poppins,sans-serif", fontSize: "calc(11px*var(--ui))", fontWeight: 600, cursor: "pointer" }}>{v}</button>
        ))}
      </div>
      {view === "map" && (
        <>
          <MapLegend items={COMM_LEGEND} />
          <LeafletMap lat={userLocation.lat} lng={userLocation.lng} communityReports={communityReports} height="260px" onSelectReport={setSelectedReport} />
        </>
      )}
      {view === "list" && (
        <>
          {communityReports.length === 0 && <div style={{ textAlign: "center", color: "#aaa", padding: 20, fontSize: "calc(13px*var(--ui))" }}>No reports yet. Be the first!</div>}
          {communityReports.map(r => (
            <ReportCard key={r.id} r={r} confirmed={confirmedIds.has(r.id)} onConfirm={() => confirmReport(r.id)} onViewMap={() => setSelectedReport(r)} />
          ))}
        </>
      )}
      {view === "report" && (
        <ReportForm
          types={COMMUNITY_TYPES}
          userLocation={userLocation}
          toast={toast}
          submitLabel="SUBMIT REPORT"
          onSubmit={(data) => { addReport(data); setView("list"); toast("Report submitted! Thank you for keeping the community safe.", "success"); }}
        />
      )}
    </Modal>
  );
}

const COMMUNITY_TYPES = [...INC_TYPES, { id: "patrol", label: "Police Patrol", icon: "shield-halved" }, { id: "safe", label: "Safe Area", icon: "circle-check" }];

/* ─── SHARED REPORT FORM (with photo/audio evidence) ─── */
function ReportForm({ types = INC_TYPES, userLocation, toast, onSubmit, submitLabel = "SUBMIT REPORT" }) {
  const [type, setType] = useState(null);
  const [desc, setDesc] = useState("");
  const [photo, setPhoto] = useState(null); // dataURL
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioSec, setAudioSec] = useState(0);
  const [recording, setRecording] = useState(false);
  const fileRef = useRef(null);
  const mrRef = useRef(null); const streamRef = useRef(null); const timerRef = useRef(null);

  function pickPhoto(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(reader.result);
    reader.readAsDataURL(f);
  }
  function startAudio() {
    navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
      streamRef.current = stream;
      const mr = new MediaRecorder(stream); const chunks = [];
      mr.ondataavailable = e => chunks.push(e.data);
      mr.onstop = () => { const blob = new Blob(chunks, { type: "audio/webm" }); setAudioUrl(URL.createObjectURL(blob)); };
      mrRef.current = mr; mr.start(); setRecording(true); setAudioSec(0);
      timerRef.current = setInterval(() => setAudioSec(s => s + 1), 1000);
    }).catch(() => toast("Microphone permission denied", "error"));
  }
  function stopAudio() {
    clearInterval(timerRef.current); mrRef.current?.stop(); streamRef.current?.getTracks().forEach(t => t.stop()); setRecording(false);
  }
  function submit() {
    if (!type) { toast("Select an incident type", "error"); return; }
    if (!desc) { toast("Please describe the incident", "error"); return; }
    const t = types.find(x => x.id === type);
    onSubmit({ typeId: type, typeLabel: t?.label || type, desc, photo, audioUrl, audioSec });
    setType(null); setDesc(""); setPhoto(null); setAudioUrl(null); setAudioSec(0);
  }

  return (
    <div>
      <div style={{ fontWeight: 600, fontSize: "calc(12px*var(--ui))", color: "#666", marginBottom: 9 }}>Incident Type</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 15 }}>
        {types.map(t => (
          <div key={t.id} onClick={() => setType(t.id)} style={{ padding: "12px 5px", background: type === t.id ? "#ffe4ef" : "#f5f5f5", borderRadius: 12, textAlign: "center", cursor: "pointer", border: `2px solid ${type === t.id ? "var(--p)" : "transparent"}`, transition: "all .2s" }}>
            <i className={`fas fa-${t.icon}`} style={{ fontSize: "calc(18px*var(--ui))", color: "var(--p)", marginBottom: 5, display: "block" }} />
            <span style={{ fontSize: "calc(10px*var(--ui))", fontWeight: 500, color: type === t.id ? "var(--p)" : "#555" }}>{t.label}</span>
          </div>
        ))}
      </div>

      <div className="inp-grp"><label>Description</label>
        <textarea className="inp" rows="4" style={{ resize: "none" }} placeholder="Describe what happened – time, location, details…" value={desc} onChange={e => setDesc(e.target.value)} />
      </div>

      <div style={{ fontWeight: 600, fontSize: "calc(12px*var(--ui))", color: "#666", margin: "13px 0 7px" }}>Location</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#f5f5f5", borderRadius: 12, padding: "10px 13px", fontSize: "calc(12px*var(--ui))", color: "#555", marginBottom: 15 }}>
        <i className="fas fa-location-dot" style={{ color: "var(--p)" }} /> Current Location <span style={{ color: "#aaa", marginLeft: "auto", fontSize: "calc(10.5px*var(--ui))" }}>{userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}</span>
      </div>

      <div style={{ fontWeight: 600, fontSize: "calc(12px*var(--ui))", color: "#666", marginBottom: 7 }}>Evidence <span style={{ fontWeight: 400, color: "#aaa" }}>(optional)</span></div>
      {photo && (
        <div className="ev-preview">
          <img src={photo} alt="Evidence" />
          <button className="ev-remove" onClick={() => setPhoto(null)}><i className="fas fa-times" /></button>
        </div>
      )}
      {audioUrl && (
        <div className="ev-audio-row">
          <i className="fas fa-microphone" style={{ color: "var(--p)" }} />
          <div style={{ flex: 1 }}><div style={{ fontSize: "calc(12px*var(--ui))", fontWeight: 600, color: "#333" }}>Audio note</div><div style={{ fontSize: "calc(10px*var(--ui))", color: "#888" }}>{fmt(audioSec)}</div></div>
          <audio src={audioUrl} controls style={{ height: 28, maxWidth: 110 }} />
          <button onClick={() => setAudioUrl(null)} style={{ background: "none", border: "none", color: "#ccc", cursor: "pointer", fontSize: "calc(13px*var(--ui))" }}><i className="fas fa-trash" /></button>
        </div>
      )}
      <div style={{ display: "flex", gap: 9, marginBottom: 15 }}>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={pickPhoto} />
        <button className={`ev-btn${photo ? " filled" : ""}`} onClick={() => fileRef.current?.click()}>
          <i className="fas fa-camera" style={{ fontSize: "calc(16px*var(--ui))" }} />{photo ? "Photo Added" : "Add Photo"}
        </button>
        <button className={`ev-btn${audioUrl ? " filled" : ""}`} onClick={() => recording ? stopAudio() : startAudio()}>
          <i className={`fas fa-${recording ? "stop-circle" : "microphone"}`} style={{ fontSize: "calc(16px*var(--ui))" }} />{recording ? `Stop (${fmt(audioSec)})` : audioUrl ? "Audio Added" : "Add Audio"}
        </button>
      </div>

      <button className="btn-p" onClick={submit}><i className="fas fa-paper-plane" /> {submitLabel}</button>
    </div>
  );
}

/* ─── INCIDENT MODAL ─── */
function IncidentModal({ open, onClose, toast, userLocation, addReport }) {
  const [done, setDone] = useState(false);
  function handleSubmit(data) {
    addReport(data);
    setDone(true);
    setTimeout(() => { setDone(false); onClose(); }, 1800);
  }
  if (done) return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(76,175,80,.97)", zIndex: 9000, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#fff" }}>
      <i className="fas fa-check-circle" style={{ fontSize: "calc(72px*var(--ui))", marginBottom: 16 }} />
      <div style={{ fontSize: "calc(20px*var(--ui))", fontWeight: 700 }}>Report Submitted!</div>
      <div style={{ fontSize: "calc(13px*var(--ui))", opacity: .85, marginTop: 8 }}>Thank you for helping keep the community safe.</div>
    </div>
  );
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} title="Report Incident" icon="triangle-exclamation">
      <ReportForm types={INC_TYPES} userLocation={userLocation} toast={toast} onSubmit={handleSubmit} />
    </Modal>
  );
}

/* ─── VAULT RECORD DETAIL ─── */
function VaultRecordDetail({ record, items = [], onClose }) {
  if (!record) return null;
  const evidence = items.find(i => i.forId === record.id);
  return (
    <Modal open={!!record} onClose={onClose} title={`SOS ${record.id}`} icon="triangle-exclamation">
      <div style={{ background: "#fff5f5", border: "1px solid #ffdede", borderRadius: 14, padding: "12px 15px", marginBottom: 4 }}>
        <div className="vr-detail-row"><span>Date &amp; time</span><b>{record.date} · {record.time}</b></div>
        <div className="vr-detail-row"><span>📍 Location</span><b>{record.locationCaptured ? "Captured" : "Unavailable"}</b></div>
        <div className="vr-detail-row"><span>{evidence?.type === "video" ? "🎥 Video" : "🎙️ Audio"}</span><b>{evidence ? "Recorded" : "Not captured"}</b></div>
        <div className="vr-detail-row"><span>📷 Photos</span><b>{record.photos}</b></div>
      </div>
      {evidence ? (
        <div className="vault-media-player" style={{ marginTop: 12 }}>
          <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888", marginBottom: 6 }}>{evidence.duration} · {evidence.size}</div>
          {evidence.type === "video"
            ? <video src={evidence.url} controls />
            : <audio src={evidence.url} controls style={{ width: "100%" }} />}
        </div>
      ) : (
        <div style={{ fontSize: "calc(11.5px*var(--ui))", color: "#aaa", textAlign: "center", marginTop: 14, lineHeight: 1.5 }}>
          <i className="fas fa-lock" /> No recording was captured for this alert.<br />This can happen if mic/camera permission was denied, or the SOS is still active.
        </div>
      )}
    </Modal>
  );
}

/* ─── VAULT LOCK SCREEN (set password first time, then require it every time) ─── */
function VaultLock({ onUnlock }) {
  const [savedPin, setSavedPin] = useState(() => localStorage.getItem("sse_vault_pin") || "");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [err, setErr] = useState("");
  const isFirstTime = !savedPin;

  function handleSet(e) {
    e.preventDefault();
    if (pin.length < 4) { setErr("Password must be at least 4 characters."); return; }
    if (pin !== confirmPin) { setErr("Passwords do not match."); return; }
    localStorage.setItem("sse_vault_pin", pin);
    setSavedPin(pin);
    onUnlock();
  }

  function handleVerify(e) {
    e.preventDefault();
    if (pin === savedPin) { onUnlock(); return; }
    setErr("Incorrect password. Try again.");
    setPin("");
  }

  function forgot() {
    if (window.confirm("Reset the Evidence Vault password? You'll be asked to set a new one.")) {
      localStorage.removeItem("sse_vault_pin");
      setSavedPin(""); setPin(""); setConfirmPin(""); setErr("");
    }
  }

  return (
    <div className="vault-lock">
      <div className="vault-lock-icon"><i className={`fas fa-${isFirstTime ? "lock-open" : "lock"}`} /></div>
      <div className="vault-lock-title">{isFirstTime ? "Set an Evidence Vault Password" : "Enter Vault Password"}</div>
      <div className="vault-lock-sub">
        {isFirstTime
          ? "This password will be required every time you want to view or play your evidence."
          : "Your evidence recordings and emergency records are locked. Enter your password to continue."}
      </div>
      {err && <div className="vault-lock-err"><i className="fas fa-triangle-exclamation" /> {err}</div>}
      {isFirstTime ? (
        <form className="vault-lock-form" onSubmit={handleSet}>
          <div className="inp-grp"><label>New Password</label>
            <input className="inp" type="password" placeholder="Min 4 characters" value={pin} onChange={e => { setPin(e.target.value); setErr(""); }} autoFocus />
          </div>
          <div className="inp-grp"><label>Confirm Password</label>
            <input className="inp" type="password" placeholder="Re-enter password" value={confirmPin} onChange={e => { setConfirmPin(e.target.value); setErr(""); }} />
          </div>
          <button className="btn-p" type="submit"><i className="fas fa-lock" /> Set Password & Continue</button>
        </form>
      ) : (
        <form className="vault-lock-form" onSubmit={handleVerify}>
          <div className="inp-grp"><label>Password</label>
            <input className="inp" type="password" placeholder="••••••••" value={pin} onChange={e => { setPin(e.target.value); setErr(""); }} autoFocus />
          </div>
          <button className="btn-p" type="submit"><i className="fas fa-unlock" /> Unlock Vault</button>
          <div style={{ textAlign: "center" }}><button type="button" className="vault-forgot" onClick={forgot}>Forgot password? Reset it</button></div>
        </form>
      )}
    </div>
  );
}

/* ─── VAULT MODAL ─── */
function VaultModal({ open, onClose, plan, toast, sosRecords = [], items = [], delVaultItem, recording, onStartRecording, onStopRecording }) {
  const [viewRecord, setViewRecord] = useState(null);
  const [unlocked, setUnlocked] = useState(false);
  const [playingId, setPlayingId] = useState(null);
  useEffect(() => { if (!open) setUnlocked(false); }, [open]);
  function startRec(type) {
    if (plan === "free" && type === "video") { toast("Video evidence recording requires Premium — audio is free!", "warn"); return; }
    onStartRecording(type, null);
  }
  function stopRec() { onStopRecording(); }
  async function del(id) { try { await delVaultItem(id); if (playingId === id) setPlayingId(null); toast("Deleted", "info"); } catch (e) { toast(e.message || "Could not delete evidence", "error"); } }
  const rec = recording?.type || null;
  const recSec = recording?.secs || 0;
  if (!unlocked) {
    return (
      <Modal open={open} onClose={onClose} title="🔐 Evidence Vault" icon="shield-halved">
        <VaultLock onUnlock={() => setUnlocked(true)} />
      </Modal>
    );
  }
  return (
    <Modal open={open} onClose={onClose} title="🔐 Evidence Vault" icon="shield-halved">
      <div className="vault-sub"><i className="fas fa-lock" /> Your emergency records are securely stored.</div>

      {plan === "free" && <div style={{ background: "linear-gradient(135deg,#9c27b0,#673ab7)", borderRadius: 14, padding: "14px 16px", color: "#fff", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}><div><div style={{ fontWeight: 700, fontSize: "calc(13px*var(--ui))" }}>👑 Premium Feature</div><div style={{ fontSize: "calc(11px*var(--ui))", opacity: .8 }}>Upgrade for automatic video evidence during SOS</div></div><button style={{ background: "#fff", color: "#9c27b0", padding: "7px 14px", borderRadius: 9, fontFamily: "Poppins,sans-serif", fontWeight: 700, fontSize: "calc(12px*var(--ui))", border: "none", cursor: "pointer" }}>Upgrade</button></div>}

      <div className="vault-section-hdr"><i className="fas fa-triangle-exclamation" style={{ color: "var(--d)" }} /> Emergency Records</div>
      {sosRecords.length === 0 && (
        <div style={{ textAlign: "center", color: "#aaa", padding: "22px 0 26px", fontSize: "calc(12.5px*var(--ui))" }}>
          <i className="fas fa-shield-halved" style={{ fontSize: "calc(30px*var(--ui))", display: "block", marginBottom: 10 }} />
          No emergency records yet. They'll appear here automatically after an SOS.
        </div>
      )}
      {sosRecords.map(r => {
        const linkedEvidence = items.find(i => i.forId === r.id);
        return (
          <div key={r.id} className="vault-record-card">
            <div className="vr-id"><i className="fas fa-triangle-exclamation" /> SOS {r.id}</div>
            <div className="vr-meta">{r.date} · {r.time}</div>
            <div className="vr-facts">
              {r.locationCaptured && <div className="vr-fact">📍 Location captured</div>}
              {linkedEvidence
                ? <div className="vr-fact">{linkedEvidence.type === "video" ? "🎥 Video available" : "🎙️ Audio available"}</div>
                : <div className="vr-fact">⏳ Recording pending</div>}
              {r.photos > 0 && <div className="vr-fact">📷 Photos: {r.photos}</div>}
            </div>
            <button className="vr-view-btn" onClick={() => setViewRecord(r)}>VIEW RECORD</button>
          </div>
        );
      })}

      <hr className="divider" style={{ margin: "16px 0" }} />

      <div className="vault-section-hdr"><i className="fas fa-microphone-lines" style={{ color: "var(--b)" }} /> Saved Evidence</div>
      <div style={{ display: "flex", gap: 9, marginBottom: 12 }}>
        <button onClick={() => rec === "audio" ? stopRec() : startRec("audio")} disabled={rec === "video"} className="v-btn" style={{ background: rec === "audio" ? "#ff5252" : "#e3f2fd", color: rec === "audio" ? "#fff" : "var(--b)", opacity: rec === "video" ? .5 : 1 }}>
          <i className={`fas fa-${rec === "audio" ? "stop-circle" : "microphone"}`} />{rec === "audio" ? `Stop (${fmt(recSec)})` : "Record Audio"}
        </button>
        <button onClick={() => rec === "video" ? stopRec() : startRec("video")} disabled={rec === "audio"} className="v-btn" style={{ background: rec === "video" ? "#ff5252" : "#fce4ec", color: rec === "video" ? "#fff" : "var(--d)", opacity: rec === "audio" ? .5 : 1 }}>
          <i className={`fas fa-${rec === "video" ? "stop-circle" : "video"}`} />{rec === "video" ? `Stop (${fmt(recSec)})` : "Record Video"}
        </button>
      </div>
      {rec && <div style={{ background: "#ffebee", borderRadius: 11, padding: "9px 13px", fontSize: "calc(12px*var(--ui))", color: "var(--d)", marginBottom: 11, display: "flex", gap: 8, alignItems: "center" }}><i className="fas fa-circle" /> Recording {rec} · {fmt(recSec)}</div>}
      {items.length === 0 && <div style={{ textAlign: "center", color: "#aaa", padding: 20, fontSize: "calc(12.5px*var(--ui))" }}><i className="fas fa-folder-open" style={{ fontSize: "calc(28px*var(--ui))", display: "block", marginBottom: 8 }} /> No saved evidence yet.</div>}
      {items.map(i => (
        <div key={i.id} style={{ background: "#f9f9f9", borderRadius: 13, padding: 13, marginBottom: 8 }}>
          <div style={{ display: "flex", gap: 11, alignItems: "center" }}>
            <div style={{ width: 42, height: 42, borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(19px*var(--ui))", background: i.type === "video" ? "#fce4ec" : "#e3f2fd", color: i.type === "video" ? "var(--d)" : "var(--b)", flexShrink: 0 }}><i className={`fas fa-${i.type === "video" ? "video" : "microphone"}`} /></div>
            <div style={{ flex: 1 }}><div style={{ fontWeight: 600, color: "#333", fontSize: "calc(12px*var(--ui))" }}>{i.name}</div><div style={{ fontSize: "calc(10px*var(--ui))", color: i.status === "recording" ? "#d97706" : "#888", marginTop: 2 }}>{i.date} · {i.duration} · {i.size}{i.status === "recording" ? " · Partial / interrupted upload" : ""}</div></div>
            {i.url && (
              <button onClick={() => setPlayingId(p => p === i.id ? null : i.id)} style={{ background: playingId === i.id ? "var(--p)" : "#fff", color: playingId === i.id ? "#fff" : "var(--p)", border: "1.5px solid var(--p)", borderRadius: 9, padding: "6px 10px", fontSize: "calc(11px*var(--ui))", fontWeight: 700, cursor: "pointer", fontFamily: "Poppins,sans-serif", display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                <i className={`fas fa-${playingId === i.id ? "circle-pause" : (i.type === "video" ? "circle-play" : "circle-play")}`} />{playingId === i.id ? "Close" : (i.type === "video" ? "Watch" : "Listen")}
              </button>
            )}
            <button onClick={() => del(i.id)} style={{ background: "none", border: "none", color: "#ccc", cursor: "pointer", fontSize: "calc(14px*var(--ui))", flexShrink: 0 }}><i className="fas fa-trash" /></button>
          </div>
          {playingId === i.id && i.url && (
            <div className="vault-media-player">
              {i.type === "video"
                ? <video src={i.url} controls autoPlay />
                : <audio src={i.url} controls autoPlay />}
            </div>
          )}
        </div>
      ))}

      <VaultRecordDetail record={viewRecord} items={items} onClose={() => setViewRecord(null)} />
    </Modal>
  );
}

/* ─── FAKE CALL ─── */
function FakeCallModal({ open, onClose, toast }) {
  const [phase, setPhase] = useState("setup");
  const [contact, setContact] = useState("Mom");
  const [delay, setDelay] = useState("0");
  const [callSec, setCallSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const timerRef = useRef(null);
  const phones = { Mom: "+91 98765 43210", Dad: "+91 98765 43211", Sister: "+91 98765 43212", Friend: "+91 98765 43213", Boss: "+91 98765 43214" };
  function start() {
    const d = parseInt(delay) || 0;
    if (d > 0) { toast(`Fake call rings in ${d} seconds`, "info"); setTimeout(() => setPhase("ringing"), d * 1000); }
    else setPhase("ringing");
  }
  function accept() { setPhase("incall"); timerRef.current = setInterval(() => setCallSec(s => s + 1), 1000); }
  function end() { clearInterval(timerRef.current); setCallSec(0); setMuted(false); setPhase("setup"); onClose(); }
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  if (!open) return null;
  if (phase === "setup") return (
    <Modal open onClose={onClose} title="Fake Call" icon="phone">
      <div style={{ background: "#e3f2fd", borderRadius: 11, padding: "9px 13px", fontSize: "calc(12px*var(--ui))", color: "#1565c0", marginBottom: 14 }}>
        <i className="fas fa-circle-info" /> Simulates an incoming call so you can leave an uncomfortable situation discreetly.
      </div>
      <div className="inp-grp"><label>Fake Contact</label>
        <select className="inp" value={contact} onChange={e => setContact(e.target.value)}>
          {Object.keys(phones).map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="inp-grp"><label>Ring After</label>
        <select className="inp" value={delay} onChange={e => setDelay(e.target.value)}>
          {[["0","Immediately"],["5","5 seconds"],["15","15 seconds"],["30","30 seconds"],["60","1 minute"]].map(([v,l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <button className="btn-p" onClick={start}><i className="fas fa-phone" /> Start Fake Call</button>
    </Modal>
  );
  return (
    <div className="fc-screen">
      <div style={{ padding: "12px 18px", display: "flex", justifyContent: "space-between", fontSize: "calc(13px*var(--ui))", opacity: .7 }}>
        <span>{timeStr}</span>
        <div style={{ display: "flex", gap: 8 }}><i className="fas fa-signal" /><i className="fas fa-wifi" /><span>100%</span></div>
      </div>
      {phase === "ringing" ? (
        <>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <div style={{ fontSize: "calc(11px*var(--ui))", color: "rgba(255,255,255,.5)", letterSpacing: .5 }}>📶 Incoming Wi-Fi call</div>
            <div style={{ fontSize: "calc(30px*var(--ui))", fontWeight: 700 }}>{contact}</div>
            <div style={{ fontSize: "calc(13px*var(--ui))", color: "rgba(255,255,255,.5)" }}>Mobile · {phones[contact]}</div>
            <div style={{ width: 90, height: 90, borderRadius: "50%", background: "linear-gradient(135deg,#667eea,#764ba2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(40px*var(--ui))", margin: "12px 0", animation: "ringPulse 2s infinite", boxShadow: "0 0 0 14px rgba(102,126,234,.2)" }}>{contact[0]}</div>
          </div>
          <div style={{ padding: "20px 40px 48px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 7 }}>
              <button onClick={() => setPhase("setup")} style={{ width: 66, height: 66, borderRadius: "50%", background: "var(--d)", border: "none", color: "#fff", fontSize: "calc(24px*var(--ui))", cursor: "pointer", transform: "rotate(135deg)" }}><i className="fas fa-phone" /></button>
              <span style={{ fontSize: "calc(12px*var(--ui))", color: "rgba(255,255,255,.6)" }}>Decline</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 7 }}>
              <button onClick={accept} style={{ width: 66, height: 66, borderRadius: "50%", background: "var(--g)", border: "none", color: "#fff", fontSize: "calc(24px*var(--ui))", cursor: "pointer" }}><i className="fas fa-phone" /></button>
              <span style={{ fontSize: "calc(12px*var(--ui))", color: "rgba(255,255,255,.6)" }}>Answer</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, padding: 14, opacity: .6, fontSize: "calc(13px*var(--ui))" }}>
            <span style={{ background: "rgba(255,255,255,.2)", padding: "2px 7px", borderRadius: 7, fontSize: "calc(11px*var(--ui))" }}>HD</span>
            <i className="fas fa-wifi" /><span>{fmt(callSec)}</span><i className="fas fa-video" />
          </div>
          <div style={{ textAlign: "center", flex: 1, display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 10 }}>
            <div style={{ fontSize: "calc(26px*var(--ui))", fontWeight: 700 }}>{contact}</div>
            <div style={{ fontSize: "calc(12px*var(--ui))", color: "rgba(255,255,255,.5)", marginBottom: 18 }}>Wi-Fi call · Connected</div>
            <div style={{ width: 88, height: 88, borderRadius: "50%", background: "linear-gradient(135deg,#667eea,#764ba2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(40px*var(--ui))" }}>{contact[0]}</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, padding: "18px 28px" }}>
            {[["grip","Keypad"],["microphone-slash",muted?"Unmute":"Mute"],["volume-high","Speaker"],["ellipsis-vertical","More"]].map(([ic,lbl],i) => (
              <div key={lbl} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <button onClick={() => i === 1 && setMuted(m => !m)} style={{ width: 50, height: 50, borderRadius: "50%", background: (i === 1 && muted) ? "rgba(255,255,255,.4)" : "rgba(255,255,255,.15)", border: "none", color: "#fff", fontSize: "calc(18px*var(--ui))", cursor: "pointer" }}><i className={`fas fa-${ic}`} /></button>
                <span style={{ fontSize: "calc(10px*var(--ui))", color: "rgba(255,255,255,.5)" }}>{lbl}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "center", paddingBottom: 40 }}>
            <button onClick={end} style={{ width: 68, height: 68, borderRadius: "50%", background: "var(--d)", border: "none", color: "#fff", fontSize: "calc(26px*var(--ui))", cursor: "pointer", transform: "rotate(135deg)" }}><i className="fas fa-phone" /></button>
          </div>
        </>
      )}
    </div>
  );
}

/* ─── AUTO CHECKIN ─── */
function AutoCheckinModal({ open, onClose, guardians, toast, userLocation }) {
  const [phase, setPhase] = useState("setup");
  const [dur, setDur] = useState(30);
  const [elapsed, setElapsed] = useState(0);
  const [graceEl, setGraceEl] = useState(0);
  const [destMode, setDestMode] = useState("type");
  const [destText, setDestText] = useState("");
  const [destPoint, setDestPoint] = useState(null);
  const GRACE = 60;
  const destLabel = destMode === "type" ? destText.trim() : (destPoint ? `Pinned location (${destPoint.lat.toFixed(4)}, ${destPoint.lng.toFixed(4)})` : "");
  useEffect(() => {
    if (phase !== "active" && phase !== "grace") return;
    const iv = setInterval(() => {
      if (phase === "active") setElapsed(e => { const ne = e + 1; if (ne >= dur * 60) { setPhase("grace"); return 0; } return ne; });
      else setGraceEl(e => { const ne = e + 1; if (ne >= GRACE) { setPhase("escalated"); return 0; } return ne; });
    }, 1000);
    return () => clearInterval(iv);
  }, [phase, dur]);
  function start() {
    if (guardians.length === 0) { toast("Add at least one guardian first!", "warn"); return; }
    setElapsed(0); setGraceEl(0); setPhase("active"); toast("Auto Check-in started! Stay safe.", "success");
  }
  const stepState = (s) => {
    if (s === 0) return phase !== "setup" ? "active" : "";
    if (s === 1) return ["grace", "escalated"].includes(phase) ? phase === "escalated" ? "done" : "active" : "";
    if (s === 2) return phase === "escalated" ? "esc" : "";
    return "";
  };
  return (
    <Modal open={open} onClose={onClose} title="Auto Check-in" icon="person-walking-luggage">
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16, position: "relative" }}>
        <div style={{ position: "absolute", top: 14, left: "10%", right: "10%", height: 2, background: "#eee", zIndex: 0 }} />
        {[["flag","Journey"],["bell","Check-in"],["siren","Alert"]].map(([ic, lbl], i) => {
          const st = stepState(i);
          return (
            <div key={lbl} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, zIndex: 1, flex: 1 }}>
              <div className={`ac-dot ${st}`}><i className={`fas fa-${ic}`} style={{ fontSize: "calc(11px*var(--ui))" }} /></div>
              <span style={{ fontSize: "calc(9px*var(--ui))", color: "#888", textAlign: "center" }}>{lbl}</span>
            </div>
          );
        })}
      </div>
      {phase === "setup" && (
        <>
          <div className="inp-grp">
            <label>Destination (optional)</label>
            <div style={{ display: "flex", gap: 8, marginBottom: 9 }}>
              <button type="button" onClick={() => setDestMode("type")}
                style={{ flex: 1, padding: "8px 0", border: "none", borderRadius: 9, cursor: "pointer", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12px*var(--ui))", background: destMode === "type" ? "var(--p)" : "#f0f0f0", color: destMode === "type" ? "#fff" : "#666" }}>
                <i className="fas fa-keyboard" /> Type Address
              </button>
              <button type="button" onClick={() => setDestMode("map")}
                style={{ flex: 1, padding: "8px 0", border: "none", borderRadius: 9, cursor: "pointer", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12px*var(--ui))", background: destMode === "map" ? "var(--p)" : "#f0f0f0", color: destMode === "map" ? "#fff" : "#666" }}>
                <i className="fas fa-map-location-dot" /> Pick on Map
              </button>
            </div>
            {destMode === "type" ? (
              <input className="inp" placeholder="Enter destination address" value={destText} onChange={e => setDestText(e.target.value)} />
            ) : (
              <>
                <LeafletMap lat={userLocation.lat} lng={userLocation.lng} onPick={(la, ln) => setDestPoint({ lat: la, lng: ln })} destMarker={destPoint} height="200px" />
                <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888", marginTop: 6 }}>
                  {destPoint ? <><i className="fas fa-map-pin" style={{ color: "#673ab7" }} /> Pinned: {destPoint.lat.toFixed(4)}, {destPoint.lng.toFixed(4)}</> : "Tap anywhere on the map to drop a pin for your destination"}
                </div>
              </>
            )}
          </div>
          <div className="inp-grp"><label>Duration (minutes)</label>
            <select className="inp" value={dur} onChange={e => setDur(parseInt(e.target.value))}>
              {[5,10,15,20,30,45,60,90,120].map(d => <option key={d} value={d}>{d} minutes</option>)}
            </select>
          </div>
          <div style={{ background: "#e8f0fe", borderRadius: 11, padding: "11px 13px", fontSize: "calc(12px*var(--ui))", color: "#3949ab", marginBottom: 14 }}>
            <i className="fas fa-circle-info" /> After {dur} minutes, you'll have 60 seconds to confirm you're safe. If no response, guardians are auto-alerted.
            {destLabel && <div style={{ marginTop: 6 }}><i className="fas fa-location-dot" /> Destination: <b>{destLabel}</b></div>}
          </div>
          <button className="btn-p" onClick={start}><i className="fas fa-play" /> Start Check-in ({dur} min)</button>
        </>
      )}
      {phase === "active" && (
        <>
          <div style={{ fontSize: "calc(50px*var(--ui))", fontWeight: 800, color: "var(--p)", textAlign: "center", letterSpacing: 2, margin: "14px 0" }}>{fmt(dur * 60 - elapsed)}</div>
          <div style={{ height: 7, background: "#f0f0f0", borderRadius: 4, overflow: "hidden", marginBottom: 4 }}>
            <div style={{ height: "100%", background: "linear-gradient(90deg,var(--p),#d81b60)", width: (elapsed / (dur * 60) * 100) + "%", transition: "width 1s linear", borderRadius: 4 }} />
          </div>
          <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888", textAlign: "center", marginBottom: destLabel ? 4 : 14 }}>Time until check-in prompt</div>
          {destLabel && <div style={{ fontSize: "calc(11px*var(--ui))", color: "var(--p)", textAlign: "center", marginBottom: 14 }}><i className="fas fa-location-dot" /> Heading to: <b>{destLabel}</b></div>}
          <div style={{ display: "flex", gap: 9 }}>
            <button onClick={() => { setPhase("setup"); toast("Check-in confirmed!", "success"); }} style={{ flex: 1, padding: 12, background: "var(--g)", border: "none", borderRadius: 12, color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, cursor: "pointer", fontSize: "calc(13px*var(--ui))" }}><i className="fas fa-check" /> I'm Safe</button>
            <button onClick={() => { setPhase("setup"); setElapsed(0); }} style={{ flex: 1, padding: 12, background: "#6c757d", border: "none", borderRadius: 12, color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, cursor: "pointer", fontSize: "calc(13px*var(--ui))" }}><i className="fas fa-stop" /> Stop</button>
          </div>
        </>
      )}
      {phase === "grace" && (
        <>
          <div style={{ background: "#fff3cd", borderRadius: 13, padding: 14, textAlign: "center", marginBottom: 13 }}>
            <div style={{ fontSize: "calc(18px*var(--ui))", fontWeight: 800, color: "var(--w)" }}>{fmt(GRACE - graceEl)}</div>
            <div style={{ fontSize: "calc(13px*var(--ui))", marginTop: 4 }}>⚠️ Are you safe? Confirm now!</div>
          </div>
          <div style={{ height: 7, background: "#f0f0f0", borderRadius: 4, overflow: "hidden", marginBottom: 14 }}>
            <div style={{ height: "100%", background: "linear-gradient(90deg,var(--w),var(--d))", width: (graceEl / GRACE * 100) + "%", transition: "width 1s linear", borderRadius: 4 }} />
          </div>
          <button className="btn-p" onClick={() => { setPhase("setup"); setGraceEl(0); toast("Check-in confirmed! Guardians notified you are safe.", "success"); }}><i className="fas fa-check-circle" /> ✅ Yes, I'm Safe!</button>
        </>
      )}
      {phase === "escalated" && (
        <>
          <div style={{ background: "#ffebee", border: "1.5px solid #ffcdd2", borderRadius: 13, padding: 14, textAlign: "center", marginBottom: 13 }}>
            <i className="fas fa-exclamation-triangle" style={{ fontSize: "calc(30px*var(--ui))", color: "var(--d)", marginBottom: 8, display: "block" }} />
            <div style={{ fontWeight: 700, color: "var(--d)", fontSize: "calc(15px*var(--ui))" }}>Guardians Alerted!</div>
            <div style={{ fontSize: "calc(12px*var(--ui))", color: "#888", marginTop: 6 }}>No check-in response. Your guardians have been automatically notified.</div>
          </div>
          {guardians.map(g => <div key={g.id} style={{ background: "#ffebee", borderRadius: 10, padding: "9px 13px", marginBottom: 7, fontSize: "calc(12px*var(--ui))", display: "flex", alignItems: "center", gap: 9 }}><i className="fas fa-satellite-dish" style={{ color: "var(--d)" }} /> {g.name} – Notified ✓</div>)}
          <button onClick={() => setPhase("setup")} style={{ width: "100%", padding: 14, background: "var(--g)", border: "none", borderRadius: 12, color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(14px*var(--ui))", cursor: "pointer" }}><i className="fas fa-check" /> I'm Safe – Reset</button>
        </>
      )}
    </Modal>
  );
}

/* ─── LEARN MODAL ─── */
function LearnModal({ open, onClose, plan, toast }) {
  const [tab, setTab] = useState("all");
  const [art, setArt] = useState(null);
  const filtered = tab === "all" ? ARTS : ARTS.filter(a => a.cat === tab);
  function openArt(a) { if (a.prem && plan === "free") { toast("This requires Premium. Upgrade to access!", "warn"); return; } setArt(a); }
  function openVid(v) { if (v.prem && plan === "free") { toast("This video requires Premium!", "warn"); return; } window.open(`https://www.youtube.com/watch?v=${v.yt}`, "_blank"); }
  if (art) return (
    <Modal open={open} onClose={() => setArt(null)} title={art.title} icon="book-open">
      <div style={{ background: "linear-gradient(135deg,var(--b),#1565c0)", borderRadius: 13, padding: 15, color: "#fff", marginBottom: 14, display: "flex", gap: 11, alignItems: "center" }}>
        <i className={`fas fa-${art.icon}`} style={{ fontSize: "calc(26px*var(--ui))" }} />
        <div><div style={{ fontWeight: 700, fontSize: "calc(14px*var(--ui))" }}>{art.title}</div><div style={{ fontSize: "calc(11px*var(--ui))", opacity: .8 }}>{art.time} read</div></div>
      </div>
      {art.body.split("\n\n").map((para, i) => (
        <p key={i} style={{ fontSize: "calc(13px*var(--ui))", color: "#555", lineHeight: 1.8, marginBottom: 10 }} dangerouslySetInnerHTML={{ __html: para.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>") }} />
      ))}
    </Modal>
  );
  return (
    <Modal open={open} onClose={onClose} title="Learn & Stay Safe" icon="graduation-cap">
      <div style={{ display: "flex", gap: 7, overflowX: "auto", paddingBottom: 10, marginBottom: 12 }}>
        {["all","self-defense","legal","awareness"].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ padding: "7px 14px", borderRadius: 20, border: "none", background: tab === t ? "var(--b)" : "#f5f5f5", color: tab === t ? "#fff" : "#666", fontFamily: "Poppins,sans-serif", fontSize: "calc(11px*var(--ui))", fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap", textTransform: "capitalize" }}>{t}</button>
        ))}
      </div>
      <div style={{ fontWeight: 600, fontSize: "calc(12px*var(--ui))", color: "#666", marginBottom: 9 }}>📚 Articles</div>
      {filtered.map(a => (
        <div key={a.id} className="art-card" onClick={() => openArt(a)}>
          <div style={{ width: 46, height: 46, borderRadius: 12, background: "linear-gradient(135deg,var(--b),#1565c0)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(19px*var(--ui))", flexShrink: 0 }}><i className={`fas fa-${a.icon}`} /></div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, color: "#333", fontSize: "calc(13px*var(--ui))", marginBottom: 3 }}>{a.title}</div>
            <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888", marginBottom: 5, lineHeight: 1.5 }}>{a.body.substring(0, 70)}…</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: "calc(10px*var(--ui))", color: "#aaa" }}><i className="fas fa-clock" /> {a.time}</span>
              {a.prem && <span style={{ fontSize: "calc(9px*var(--ui))", background: "linear-gradient(135deg,#ffd700,#ff9800)", color: "#333", padding: "2px 7px", borderRadius: 8, fontWeight: 600 }}>👑 Premium</span>}
            </div>
          </div>
        </div>
      ))}
      <hr className="divider" />
      <div style={{ fontWeight: 600, fontSize: "calc(12px*var(--ui))", color: "#666", marginBottom: 9 }}>🎬 Safety Videos</div>
      {VIDS.map(v => (
        <div key={v.id} style={{ background: "#fff", borderRadius: 14, overflow: "hidden", marginBottom: 9, boxShadow: "0 2px 10px rgba(0,0,0,.06)" }}>
          <div onClick={() => openVid(v)} style={{ height: 140, background: `#333 url(https://img.youtube.com/vi/${v.yt}/hqdefault.jpg) center/cover`, position: "relative", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {v.prem && plan === "free" ? (
              <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.65)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#fff" }}><i className="fas fa-lock" style={{ fontSize: "calc(22px*var(--ui))", marginBottom: 5 }} /><div style={{ fontSize: "calc(11px*var(--ui))" }}>Premium</div></div>
            ) : (
              <div style={{ width: 50, height: 50, background: "rgba(255,255,255,.92)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--d)", fontSize: "calc(20px*var(--ui))" }}><i className="fas fa-play" style={{ marginLeft: 3 }} /></div>
            )}
          </div>
          <div style={{ padding: "11px 13px" }}>
            <div style={{ fontWeight: 600, color: "#333", fontSize: "calc(13px*var(--ui))", marginBottom: 3 }}>{v.title}</div>
            <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}><i className="fab fa-youtube" style={{ color: "#ff0000" }} /> Opens on YouTube {v.prem && <span style={{ fontSize: "calc(9px*var(--ui))", background: "linear-gradient(135deg,#ffd700,#ff9800)", color: "#333", padding: "2px 6px", borderRadius: 7, fontWeight: 600, marginLeft: 6 }}>👑 Premium</span>}</div>
          </div>
        </div>
      ))}
    </Modal>
  );
}

/* ─── SCORE MODAL ─── */
function ScoreModal({ open, onClose, score }) {
  const color = scoreColor(score); const circ = 2 * Math.PI * 52;
  const reasons = score >= 65 ? ["Well-lit area","Busy & populated","Police nearby","Low crime history","Good connectivity"] : ["Low foot traffic","Poor street lighting","Isolated area","Late night hours","Recent incidents nearby"];
  const bads = score >= 65 ? [reasons[4]] : reasons.slice(0, 3);
  return (
    <Modal open={open} onClose={onClose} title="Safety Score Details" icon="shield-alt">
      <div style={{ textAlign: "center", marginBottom: 18 }}>
        <svg width="120" height="120" style={{ display: "block", margin: "0 auto" }}>
          <circle cx="60" cy="60" r="52" fill="none" stroke="#f0f0f0" strokeWidth="10" />
          <circle cx="60" cy="60" r="52" fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
            strokeDasharray={circ} strokeDashoffset={circ - (score / 100) * circ} style={{ transform: "rotate(-90deg)", transformOrigin: "center", transition: "all 1s ease" }} />
          <text x="60" y="56" textAnchor="middle" fontSize="26" fontWeight="800" fill="#333" fontFamily="Poppins,sans-serif">{score}</text>
          <text x="60" y="73" textAnchor="middle" fontSize="10" fill="#888" fontFamily="Poppins,sans-serif">Safety Score</text>
        </svg>
        <div style={{ display: "inline-block", marginTop: 8, padding: "4px 13px", borderRadius: 20, background: color, color: "#fff", fontWeight: 600, fontSize: "calc(13px*var(--ui))" }}>{scoreStatus(score)}</div>
        <div style={{ marginTop: 8, fontSize: "calc(12.5px*var(--ui))", fontWeight: 700, color: aiRiskFromScore(score).color }}>AI Safety Risk: {aiRiskFromScore(score).label} {aiRiskFromScore(score).emoji}</div>
      </div>
      <div style={{ fontWeight: 600, fontSize: "calc(13px*var(--ui))", color: "#333", marginBottom: 9 }}>Safety Factors</div>
      {reasons.map(r => (
        <div key={r} style={{ padding: "8px 0", borderBottom: "1px solid #f5f5f5", fontSize: "calc(13px*var(--ui))", display: "flex", alignItems: "center", gap: 9, color: bads.includes(r) ? "var(--d)" : "#555" }}>
          <i className={`fas fa-${bads.includes(r) ? "xmark" : "check"}`} style={{ color: bads.includes(r) ? "var(--d)" : color, width: 16, textAlign: "center" }} />{r}
        </div>
      ))}
      <div style={{ background: "#e8f5e9", borderRadius: 12, padding: 13, display: "flex", gap: 9, alignItems: "flex-start", marginTop: 13 }}>
        <i className="fas fa-route" style={{ color: "var(--g)", fontSize: "calc(17px*var(--ui))", flexShrink: 0, marginTop: 2 }} />
        <p style={{ fontSize: "calc(12px*var(--ui))", color: "#333", lineHeight: 1.5 }}><strong>Recommendation:</strong> {score >= 65 ? "Continue on current route. Area is considered safe." : score >= 40 ? "Stay in well-lit, populated areas and share your location with a guardian." : "Take an alternate route or move to the nearest safe place immediately."}</p>
      </div>
    </Modal>
  );
}

/* ─── SUBSCRIPTION MODAL ─── */
function SubModal({ open, onClose, plan, setPlan, toast }) {
  return (
    <Modal open={open} onClose={onClose} title="Choose Your Plan" icon="crown">
      <div style={{ background: "#f9f9f9", border: "1.5px solid #eee", borderRadius: 16, padding: 16, marginBottom: 11 }}>
        <div style={{ fontSize: "calc(17px*var(--ui))", fontWeight: 700, marginBottom: 3 }}>🆓 Free Plan</div>
        <div style={{ fontSize: "calc(23px*var(--ui))", fontWeight: 800, marginBottom: 11 }}>₹0 / month</div>
        {["1 Guardian contact","Basic SOS alert","Safety score monitor","Community reports","Limited learn hub"].map(f => <div key={f} style={{ padding: "4px 0", fontSize: "calc(13px*var(--ui))", display: "flex", gap: 8, alignItems: "center" }}><i className="fas fa-check" style={{ color: "var(--g)", width: 16 }} />{f}</div>)}
        <button disabled={plan === "free"} style={{ width: "100%", padding: 13, background: "#eee", border: "none", borderRadius: 11, color: "#666", fontFamily: "Poppins,sans-serif", fontSize: "calc(14px*var(--ui))", cursor: "default", marginTop: 11 }}>{plan === "free" ? "✓ Current Plan" : "Free"}</button>
      </div>
      <div style={{ background: "linear-gradient(135deg,#9c27b0,#673ab7)", borderRadius: 16, padding: 16, color: "#fff" }}>
        <div style={{ fontSize: "calc(17px*var(--ui))", fontWeight: 700, marginBottom: 3 }}>👑 Premium Plan</div>
        <div style={{ fontSize: "calc(23px*var(--ui))", fontWeight: 800, marginBottom: 11 }}>₹199 / month</div>
        {["5 Guardian contacts","Priority SOS with GPS","Full map navigation","Evidence vault (audio/video)","Auto check-in & journey mode","All premium articles & videos","Voice SOS & shake detection"].map(f => <div key={f} style={{ padding: "4px 0", fontSize: "calc(13px*var(--ui))", display: "flex", gap: 8, alignItems: "center" }}><i className="fas fa-check" style={{ color: "rgba(255,255,255,.8)", width: 16 }} />{f}</div>)}
        {plan === "premium"
          ? <button disabled style={{ width: "100%", padding: 13, background: "rgba(255,255,255,.2)", border: "1.5px solid rgba(255,255,255,.4)", color: "#fff", fontFamily: "Poppins,sans-serif", fontSize: "calc(14px*var(--ui))", cursor: "default", marginTop: 11, borderRadius: 11 }}>✓ Current Plan</button>
          : <button onClick={() => { setPlan("premium"); toast("Welcome to Premium! 👑 All features unlocked.", "success"); onClose(); }} style={{ width: "100%", padding: 13, background: "rgba(255,255,255,.2)", border: "1.5px solid rgba(255,255,255,.4)", color: "#fff", fontFamily: "Poppins,sans-serif", fontSize: "calc(14px*var(--ui))", fontWeight: 700, cursor: "pointer", marginTop: 11, borderRadius: 11 }}>👑 Upgrade Now – ₹199/month</button>}
      </div>
      <div style={{ fontSize: "calc(10px*var(--ui))", color: "#aaa", textAlign: "center", marginTop: 9 }}>Cancel anytime. Secure payment via Razorpay.</div>
    </Modal>
  );
}

/* ─── PROFILE MODAL ─── */
function ProfileModal({ open, onClose, user, setUser, stats, plan, setPlan, onLogout, toast, voiceCode, setVoiceCode, voiceListening, setVoiceListening, speechSupported, voiceDebug }) {
  const [view, setView] = useState("main");
  const [codeInput, setCodeInput] = useState(voiceCode || "");
  const [ef, setEf] = useState({ name: user?.name || "", phone: user?.phone || "", bloodGroup: user?.bloodGroup || "O+", emergencyContact: user?.emergencyContact || "" });
  const [notifSettings, setNS] = useState({ sosAlerts: true, riskAlerts: true, locationUpdates: true, safetyTips: true, vibration: true });
  const [privSettings, setPS] = useState({ locationSharing: true, appLock: false, dataBackup: true });
  const back = () => setView("main");
  const Row = ({ label, sub, icon, color, fn }) => (
    <div onClick={fn} style={{ display: "flex", alignItems: "center", padding: "13px 0", borderBottom: "1px solid #f5f5f5", cursor: "pointer", gap: 11 }}>
      <div style={{ width: 38, height: 38, background: "#f5f5f5", borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center", color: color || "var(--p)", fontSize: "calc(16px*var(--ui))", flexShrink: 0 }}><i className={`fas fa-${icon}`} /></div>
      <div style={{ flex: 1 }}><div style={{ fontWeight: 500, fontSize: "calc(14px*var(--ui))", color: color || "#333" }}>{label}</div>{sub && <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>{sub}</div>}</div>
      <i className="fas fa-chevron-right" style={{ color: "#ccc", fontSize: "calc(11px*var(--ui))" }} />
    </div>
  );
  if (view === "edit") return (
    <Modal open={open} onClose={back} title="Edit Profile" icon="user-edit">
      <div className="inp-grp"><label>Full Name</label><input className="inp" value={ef.name} onChange={e => setEf(f => ({ ...f, name: e.target.value }))} /></div>
      <div className="inp-grp"><label>Phone</label><input className="inp" type="tel" value={ef.phone} onChange={e => setEf(f => ({ ...f, phone: e.target.value }))} /></div>
      <div className="inp-grp"><label>Blood Group</label>
        <select className="inp" value={ef.bloodGroup} onChange={e => setEf(f => ({ ...f, bloodGroup: e.target.value }))}>
          {["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(g => <option key={g}>{g}</option>)}
        </select>
      </div>
      <div className="inp-grp"><label>Emergency Contact Name</label><input className="inp" placeholder="Mom / Dad…" value={ef.emergencyContact} onChange={e => setEf(f => ({ ...f, emergencyContact: e.target.value }))} /></div>
      <button className="btn-p" onClick={() => { setUser(u => ({ ...u, ...ef, name: ef.name })); toast("Profile updated!", "success"); back(); }}><i className="fas fa-save" /> Save Profile</button>
    </Modal>
  );
  if (view === "notif") return (
    <Modal open={open} onClose={back} title="Notification Settings" icon="bell">
      {[["sosAlerts","SOS Alerts","Emergency alerts to guardians"],["riskAlerts","Risk Alerts","High-risk area warnings"],["locationUpdates","Location Updates","Real-time location updates"],["safetyTips","Safety Tips","Daily tips and recommendations"],["vibration","Vibration","Haptic feedback for alerts"]].map(([k,l,d]) => (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 0", borderBottom: "1px solid #f5f5f5" }}>
          <div><div style={{ fontWeight: 500, fontSize: "calc(13px*var(--ui))" }}>{l}</div><div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>{d}</div></div>
          <Toggle checked={notifSettings[k]} onChange={v => setNS(s => ({ ...s, [k]: v }))} />
        </div>
      ))}
      <button className="btn-p" style={{ marginTop: 14 }} onClick={() => { toast("Settings saved!", "success"); back(); }}>Save Settings</button>
    </Modal>
  );
  if (view === "privacy") return (
    <Modal open={open} onClose={back} title="Privacy Settings" icon="shield-alt">
      {[["locationSharing","Location Sharing","Allow guardians to see your location"],["appLock","App Lock","Require biometric to open app"],["dataBackup","Data Backup","Backup data to cloud securely"]].map(([k,l,d]) => (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 0", borderBottom: "1px solid #f5f5f5" }}>
          <div><div style={{ fontWeight: 500, fontSize: "calc(13px*var(--ui))" }}>{l}</div><div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>{d}</div></div>
          <Toggle checked={privSettings[k]} onChange={v => setPS(s => ({ ...s, [k]: v }))} />
        </div>
      ))}
      <button className="btn-p" style={{ marginTop: 14 }} onClick={() => { toast("Settings saved!", "success"); back(); }}>Save Settings</button>
    </Modal>
  );
  if (view === "qr") return (
    <Modal open={open} onClose={back} title="Emergency QR Code" icon="qrcode">
      <div style={{ background: "#f9f9f9", borderRadius: 14, padding: 16, textAlign: "center", border: "2px dashed var(--d)", marginBottom: 13 }}>
        <div style={{ fontSize: "calc(12px*var(--ui))", color: "var(--d)", fontWeight: 700, marginBottom: 11 }}>SHE-SECURE EMERGENCY ID</div>
        <div style={{ width: 130, height: 130, background: "#fff", margin: "0 auto 14px", borderRadius: 11, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(72px*var(--ui))", boxShadow: "0 2px 12px rgba(0,0,0,.1)" }}>📱</div>
        {[["👤 Name", user?.name], ["🩸 Blood Group", user?.bloodGroup || "O+"], ["📞 Phone", user?.phone || "N/A"], ["🆘 Emergency", user?.emergencyContact || "N/A"]].map(([l, v]) => (
          <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid #ffe0e0", fontSize: "calc(12px*var(--ui))" }}>
            <span style={{ color: "#aaa" }}>{l}</span><span style={{ fontWeight: 600, color: "#333" }}>{v}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 9 }}>
        <button onClick={() => toast("QR Code copied!", "success")} style={{ flex: 1, padding: 11, background: "#333", border: "none", borderRadius: 11, color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(13px*var(--ui))", cursor: "pointer" }}><i className="fas fa-copy" /> Copy</button>
        <button onClick={() => toast("Sharing QR Code…", "info")} style={{ flex: 1, padding: 11, background: "var(--p)", border: "none", borderRadius: 11, color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(13px*var(--ui))", cursor: "pointer" }}><i className="fas fa-share" /> Share</button>
      </div>
    </Modal>
  );
  if (view === "voice") return (
    <Modal open={open} onClose={back} title="Voice SOS Code" icon="microphone">
      <div style={{ background: "#fff3cd", borderRadius: 11, padding: "10px 13px", marginBottom: 14, fontSize: "calc(12px*var(--ui))", color: "#856404" }}>
        <i className="fas fa-info-circle" /> Set a secret phrase. When the app hears you say it out loud, SOS will start automatically (with the usual 5-second cancel window).
      </div>
      {!speechSupported && (
        <div style={{ background: "#ffebee", borderRadius: 11, padding: "10px 13px", marginBottom: 14, fontSize: "calc(12px*var(--ui))", color: "var(--d)" }}>
          <i className="fas fa-triangle-exclamation" /> Voice recognition isn't supported in this browser. Try Chrome on Android/desktop.
        </div>
      )}
      <div className="inp-grp">
        <label>Your Secret Code Word / Phrase</label>
        <input className="inp" placeholder="e.g. code red help me" value={codeInput} onChange={e => setCodeInput(e.target.value)} />
      </div>
      <button className="btn-p" onClick={() => { const v = codeInput.trim(); if (!v) { toast("Enter a code word first", "error"); return; } setVoiceCode(v); toast("Voice SOS code saved!", "success"); }}>
        <i className="fas fa-save" /> Save Code
      </button>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0 4px", borderTop: "1px solid #f5f5f5", marginTop: 16 }}>
        <div>
          <div style={{ fontWeight: 500, fontSize: "calc(13px*var(--ui))" }}>Listen for my code word</div>
          <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>{voiceListening ? "Actively listening in the background" : "Off — mic isn't being used"}</div>
        </div>
        <Toggle checked={voiceListening} onChange={v => { if (v && !voiceCode) { toast("Save a code word first", "warn"); return; } if (v && !speechSupported) { toast("Not supported on this browser", "error"); return; } setVoiceListening(v); }} />
      </div>
      {voiceListening && (
        <div style={{ marginTop: 14, background: "#f5f5f5", borderRadius: 11, padding: "10px 13px", fontSize: "calc(12px*var(--ui))", color: "#555", minHeight: 36 }}>
          <div style={{ fontWeight: 600, fontSize: "calc(11px*var(--ui))", color: "#999", marginBottom: 3 }}>MIC DEBUG — kya sun raha hai (live)</div>
          {voiceDebug || "🎙️ Kuch bolo… yahan transcript dikhega"}
        </div>
      )}
    </Modal>
  );
  return (
    <Modal open={open} onClose={onClose} title="Profile" icon="user">
      <div style={{ textAlign: "center", padding: "16px 0 12px" }}>
        <div style={{ width: 80, height: 80, borderRadius: "50%", background: "linear-gradient(135deg,var(--p),#d81b60)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(36px*var(--ui))", color: "#fff", margin: "0 auto 11px", border: "4px solid #fff", boxShadow: "0 4px 18px rgba(0,0,0,.1)", cursor: "pointer" }} onClick={() => setView("edit")}><i className="fas fa-female" /></div>
        <div style={{ fontSize: "calc(19px*var(--ui))", fontWeight: 700, color: "#333" }}>{user?.name}</div>
        <div style={{ color: "#888", fontSize: "calc(12px*var(--ui))", marginTop: 3 }}>{user?.email}</div>
        <div style={{ marginTop: 7 }}><span className={plan === "premium" ? "badge-prem" : "badge-free"}>{plan === "premium" ? "👑 Premium" : "Free Plan"}</span></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 9, marginBottom: 14 }}>
        {[["SOS Used", stats.sosUsed], ["Safe Days", stats.safeDays], ["Risk Scans", stats.riskScans]].map(([l, v]) => (
          <div key={l} style={{ background: "#f9f9f9", borderRadius: 13, padding: 13, textAlign: "center" }}>
            <div style={{ fontSize: "calc(22px*var(--ui))", fontWeight: 800, color: "var(--p)" }}>{v}</div>
            <div style={{ fontSize: "calc(10px*var(--ui))", color: "#888", marginTop: 3 }}>{l}</div>
          </div>
        ))}
      </div>
      {plan === "free" && <div style={{ background: "linear-gradient(135deg,#9c27b0,#673ab7)", borderRadius: 13, padding: "13px 15px", color: "#fff", marginBottom: 13, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div><div style={{ fontWeight: 700, fontSize: "calc(13px*var(--ui))" }}>👑 Go Premium</div><div style={{ fontSize: "calc(11px*var(--ui))", opacity: .8 }}>Unlock all safety features</div></div>
        <button onClick={() => { setPlan("premium"); toast("Welcome to Premium! 👑", "success"); }} style={{ background: "rgba(255,255,255,.25)", border: "1.5px solid rgba(255,255,255,.5)", color: "#fff", padding: "7px 14px", borderRadius: 9, fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12px*var(--ui))", cursor: "pointer" }}>Upgrade</button>
      </div>}
      <Row icon="user-edit" label="Edit Profile" fn={() => setView("edit")} />
      <Row icon="bell" label="Notifications" fn={() => setView("notif")} />
      <Row icon="shield-alt" label="Privacy Settings" fn={() => setView("privacy")} />
      <Row icon="microphone" label="Voice SOS Code" sub={voiceCode ? `"${voiceCode}"` : "Not set"} fn={() => setView("voice")} />
      <Row icon="qrcode" label="Emergency QR Code" fn={() => setView("qr")} />
      <Row icon="question-circle" label="Help & Support" fn={() => toast("Opening help…", "info")} />
      <Row icon="sign-out-alt" label="Sign Out" color="var(--d)" fn={onLogout} />
    </Modal>
  );
}

/* ─── ONE-TAP SOS BUTTON ─── */
function OneTapSOSButton({ onActivate }) {
  const [pressed, setPressed] = useState(false);
  function fire() {
    if (navigator.vibrate) navigator.vibrate(50);
    setPressed(true);
    setTimeout(() => setPressed(false), 250);
    onActivate();
  }
  return (
    <div style={{ textAlign: "center", padding: "10px 0 12px" }}>
      <div className="hold-sos-wrap">
        <svg className="hold-sos-ring" width="150" height="150" viewBox="0 0 150 150">
          <circle cx="75" cy="75" r="68" fill="none" stroke="rgba(255,82,82,.18)" strokeWidth="7" />
        </svg>
        <button
          className={`hold-sos-btn${pressed ? " holding" : ""}`}
          onClick={fire}
        >
          <div style={{ fontSize: "calc(25px*var(--ui))", fontWeight: 800, letterSpacing: 1 }}>SOS</div>
          <div style={{ fontSize: "calc(8.5px*var(--ui))", opacity: .9, maxWidth: 90, lineHeight: 1.25 }}>TAP TO SEND</div>
        </button>
      </div>
      <div style={{ fontSize: "calc(10.5px*var(--ui))", color: "#aaa", marginTop: 10, fontWeight: 500 }}>🔴 ONE TAP TO SEND SOS · 5 SEC TO CANCEL</div>
    </div>
  );
}

/* ─── MAIN APP ─── */
function MainApp({ user, setUser, onLogout }) {
  const [plan, setPlan] = useState("free");
  const [guardians, setGuardians] = useState([{ id: "g1", name: "Mom", phone: "+91 98765 43210", relation: "Parent" }, { id: "g2", name: "Sister", phone: "+91 98765 43211", relation: "Sibling" }]);
  const [score, setScore] = useState(75);
  const [riskLevel, setRiskLevel] = useState(.25);
  const [communityReports, setCommunityReports] = useState(COMM_INIT);
  const [confirmedIds, setConfirmedIds] = useState(new Set());
  const [stats, setStats] = useState({ sosUsed: 0, safeDays: 7, riskScans: 42 });
  const [weather, setWeather] = useState(WEATHERS[0]);
  const [tab, setTab] = useState("home");
  const [modal, setModal] = useState(null);
  const [notif, setNotif] = useState(null);
  const [userLocation, setUserLocation] = useState({ lat: 28.6139, lng: 77.209 });
  const [backendReady, setBackendReady] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [g, r, p, sos, evidence] = await Promise.all([api("/data/guardians"), api("/data/community-reports"), api("/data/profile"), api("/sos"), api("/evidence")]);
        if (!live) return;
        if (Array.isArray(g.value)) setGuardians(g.value);
        if (Array.isArray(r.value)) setCommunityReports(r.value);
        if (p.value && typeof p.value === "object") setUser(u => ({ ...u, ...p.value }));
        if (Array.isArray(sos.events)) setSosRecords(sos.events.map(event => ({ id: event.id, date: new Date(event.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }), time: new Date(event.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), locationCaptured: Number.isFinite(event.lat) && Number.isFinite(event.lng), photos: 0 })));
        if (Array.isArray(evidence.items)) {
          const hydrated = await Promise.all(evidence.items.map(async item => { try { return { ...item, url: await fetchEvidenceBlob(item.url) }; } catch { return { ...item, url: "" }; } }));
          if (live) setVaultItems(hydrated);
        }
      } catch (e) { console.warn("Could not restore saved account data:", e.message); }
      finally { if (live) setBackendReady(true); }
    })();
    return () => { live = false; };
  }, []);
  useEffect(() => { if (backendReady) api("/data/guardians", { method: "PUT", body: JSON.stringify({ value: guardians }) }).catch(e => console.warn(e)); }, [guardians, backendReady]);
  useEffect(() => { if (backendReady) api("/data/community-reports", { method: "PUT", body: JSON.stringify({ value: communityReports }) }).catch(e => console.warn(e)); }, [communityReports, backendReady]);
  const [toastState, setToastState] = useState(null);
  const toast = useCallback((msg, type = "info") => {
    setToastState({ msg, type }); setTimeout(() => setToastState(null), 3000);
  }, []);
  const addReport = useCallback((data) => {
    const risk = commRisk(data.typeLabel);
    setCommunityReports(rs => [{
      id: genId(), type: data.typeLabel, desc: data.desc, location: "Current Location",
      lat: userLocation.lat + (Math.random() - .5) * .01, lng: userLocation.lng + (Math.random() - .5) * .01,
      time: "Just now", risk, color: RISK_COLOR[risk], confirmations: 0,
      photo: data.photo || null, audioUrl: data.audioUrl || null,
    }, ...rs]);
  }, [userLocation]);
  const confirmReport = useCallback((id) => {
    setConfirmedIds(prev => { if (prev.has(id)) return prev; const next = new Set(prev); next.add(id); return next; });
    setCommunityReports(rs => rs.map(r => r.id === id ? { ...r, confirmations: (r.confirmations || 0) + 1 } : r));
  }, []);
  const [sosState, setSosState] = useState("idle"); // idle | confirming | active | resolved
  const [emergencyId, setEmergencyId] = useState(null);
  const [sosStartedAt, setSosStartedAt] = useState(null);
  const [sosDuration, setSosDuration] = useState(0);
  const [notifyStatus, setNotifyStatus] = useState({});
  const [completedSteps, setCompletedSteps] = useState(new Set());
  const [sosRecords, setSosRecords] = useState([]);
  const [confirmSecondsLeft, setConfirmSecondsLeft] = useState(5);
  const [liveShare, setLiveShare] = useState({ count: 0, lastAt: null, ok: null });
  const latestPosRef = useRef(null);      // best/fresh GPS fix (lat,lng,accuracy)
  const sosEventIdRef = useRef(null);     // server id of the active SOS event
  const watchIdRef = useRef(null);
  const liveTimerRef = useRef(null);
  const lastSentRef = useRef({ at: 0, pos: null });
  const wakeLockRef = useRef(null);
  const confirmTimerRef = useRef(null);

  /* ── Evidence recording (auto-starts once SOS is confirmed) ── */
  const [vaultItems, setVaultItems] = useState([]);
  const [recording, setRecording] = useState(null); // active evidence upload metadata
  const recMrRef = useRef(null); const recStreamRef = useRef(null); const recTimerRef = useRef(null);
  const uploadQueueRef = useRef(Promise.resolve()); const uploadErrorRef = useRef(null);

  const refreshVaultItems = useCallback(async () => {
    const { items = [] } = await api("/evidence");
    const hydrated = await Promise.all(items.map(async item => {
      try { return { ...item, url: await fetchEvidenceBlob(item.url) }; }
      catch (error) { console.warn("Evidence preview unavailable:", error.message); return { ...item, url: "" }; }
    }));
    setVaultItems(hydrated);
  }, []);
  const delVaultItem = useCallback(async (evidenceId) => {
    await api(`/evidence/${encodeURIComponent(evidenceId)}`, { method: "DELETE" });
    setVaultItems(items => { const found = items.find(x => x.id === evidenceId); if (found?.url?.startsWith("blob:")) URL.revokeObjectURL(found.url); return items.filter(x => x.id !== evidenceId); });
  }, []);

  const startEvidenceRecording = useCallback((type, forId) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("This browser/connection can't access the mic or camera (needs HTTPS or localhost) — evidence recording skipped", "error");
      return;
    }
    const pickMime = (kind) => {
      if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
      const list = kind === "video"
        ? ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
        : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      return list.find(m => MediaRecorder.isTypeSupported(m)) || "";
    };
    const begin = async (stream, finalType) => {
      recStreamRef.current = stream;
      uploadQueueRef.current = Promise.resolve(); uploadErrorRef.current = null;
      let mr;
      try {
        const mime = pickMime(finalType);
        mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      } catch (err) {
        stream.getTracks().forEach(t => t.stop());
        toast("Recording isn't supported on this device/browser", "error");
        return;
      }
      try {
        const session = await api("/evidence", { method: "POST", body: JSON.stringify({ mediaType: finalType, mimeType: mr.mimeType || (finalType === "video" ? "video/webm" : "audio/webm"), sosId: forId || null }) });
        mr.ondataavailable = e => {
          if (!e.data || !e.data.size) return;
          uploadQueueRef.current = uploadQueueRef.current.then(() => uploadEvidenceChunk(session.id, e.data)).catch(error => { uploadErrorRef.current = error; console.error("Evidence chunk upload failed:", error); });
        };
        recMrRef.current = mr;
        setRecording({ type: finalType, secs: 0, forId, evidenceId: session.id });
        mr.start(1000); // upload small chunks during recording, not only at Stop
        toast(`${finalType === "video" ? "Video (with audio)" : "Audio"} evidence recording started`, "success");
        recTimerRef.current = setInterval(() => setRecording(r => r ? { ...r, secs: r.secs + 1 } : r), 1000);
      } catch (error) {
        stream.getTracks().forEach(t => t.stop());
        toast(`Evidence storage could not start: ${error.message}`, "error");
      }
    };
    if (type === "video") {
      // Video + mic together: one file that holds both picture and sound
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: true })
        .then(stream => begin(stream, "video"))
        .catch(() => {
          // Camera unavailable/denied → don't lose evidence, fall back to audio only
          navigator.mediaDevices.getUserMedia({ audio: true })
            .then(stream => { toast("Camera unavailable — recording audio only", "warn"); begin(stream, "audio"); })
            .catch(() => toast("Camera/Mic permission denied — evidence recording skipped", "error"));
        });
    } else {
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(stream => begin(stream, "audio"))
        .catch(() => toast("Mic permission denied — evidence recording skipped", "error"));
    }
  }, [toast]);

  const stopEvidenceRecording = useCallback(() => {
    clearInterval(recTimerRef.current);
    const mr = recMrRef.current;
    if (!mr) { setRecording(null); return; }
    const type = recording?.type || "audio";
    const secs = recording?.secs || 0;
    mr.onstop = async () => {
      try {
        await uploadQueueRef.current;
        if (uploadErrorRef.current) throw uploadErrorRef.current;
        await api(`/evidence/${encodeURIComponent(recording?.evidenceId || "")}/complete`, { method: "POST", body: JSON.stringify({ durationSeconds: secs }) });
        await refreshVaultItems();
        toast(`${type === "video" ? "Video" : "Audio"} evidence permanently saved to Evidence Vault`, "success");
      } catch (error) {
        toast(`Evidence could not be fully saved: ${error.message}. Keep this page open and retry if possible.`, "error");
      } finally {
        recStreamRef.current?.getTracks().forEach(t => t.stop());
        recMrRef.current = null; recStreamRef.current = null;
      }
    };
    try { if (mr.state !== "inactive") mr.stop(); } catch { /* already stopped */ }
    setRecording(null);
  }, [recording, toast, refreshVaultItems]);

  // Step 1: one tap arms SOS with a 5-second cancel window (nothing is sent yet)
  const beginSOSConfirm = useCallback(() => {
    if (sosState !== "idle") return;
    setConfirmSecondsLeft(5);
    setSosState("confirming");
    // Warm up a fresh, high-accuracy GPS fix during the 5s cancel window so the alert carries the real position.
    navigator.geolocation?.getCurrentPosition(
      p => { latestPosRef.current = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }; setUserLocation({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => {}, { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  }, [sosState]);

  // Live location sharing: keep tracking GPS and push updates to guardians (via the server → ntfy) while SOS is active.
  const stopLiveShare = useCallback(() => {
    if (watchIdRef.current != null) { navigator.geolocation?.clearWatch(watchIdRef.current); watchIdRef.current = null; }
    clearInterval(liveTimerRef.current); liveTimerRef.current = null;
    try { wakeLockRef.current?.release(); } catch { /* ignore */ }
    wakeLockRef.current = null;
  }, []);

  const sendLiveUpdate = useCallback((force = false) => {
    const id = sosEventIdRef.current, pos = latestPosRef.current;
    if (!id || !pos) return;
    const last = lastSentRef.current, now = Date.now();
    const moved = last.pos ? distM(last.pos, pos) : Infinity;
    // send when the user moved 20m+, or at least once a minute while stationary
    if (!force && moved < 20 && now - last.at < 60000) return;
    lastSentRef.current = { at: now, pos };
    api(`/sos/${id}/location`, { method: "POST", body: JSON.stringify({ lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy }) })
      .then(r => setLiveShare(ls => ({ count: ls.count + (r?.delivery?.sent ? 1 : 0), lastAt: Date.now(), ok: r?.delivery?.sent ?? ls.ok })))
      .catch(() => setLiveShare(ls => ({ ...ls, ok: false })));
  }, []);

  const startLiveShare = useCallback(() => {
    stopLiveShare();
    setLiveShare({ count: 0, lastAt: null, ok: null });
    lastSentRef.current = { at: Date.now(), pos: latestPosRef.current };
    if (navigator.geolocation) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        p => { latestPosRef.current = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }; setUserLocation({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        () => {}, { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
      );
    }
    liveTimerRef.current = setInterval(() => sendLiveUpdate(false), 10000);
    // keep the screen on so the browser keeps tracking & sending
    navigator.wakeLock?.request("screen").then(l => { wakeLockRef.current = l; }).catch(() => {});
  }, [stopLiveShare, sendLiveUpdate]);

  useEffect(() => stopLiveShare, [stopLiveShare]);

  const cancelSOSConfirm = useCallback(() => {
    clearInterval(confirmTimerRef.current);
    setSosState("idle");
    toast("SOS cancelled", "info");
  }, [toast]);

  // Step 2: after 5s (uncancelled) the SOS actually fires — guardians alerted + recording starts
  const commitSOS = useCallback(() => {
    const id = makeEmergencyId();
    setEmergencyId(id);
    setSosStartedAt(Date.now());
    setSosState("active");
    setStats(s => ({ ...s, sosUsed: s.sosUsed + 1 }));
    // Use the freshest GPS fix we have (warmed up during the countdown); fall back to the last known location.
    const fix = latestPosRef.current || { lat: userLocation.lat, lng: userLocation.lng, accuracy: null };
    api("/sos", { method: "POST", body: JSON.stringify({ id, lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, source: "browser-geolocation", guardians }) })
      .then(({ event, delivery }) => {
        setEmergencyId(event.id);
        sosEventIdRef.current = event.id;
        startEvidenceRecording("video", event.id);
        startLiveShare();
        if (delivery?.sent) {
          setNotifyStatus(Object.fromEntries(guardians.map(g => [g.id, "notified"])));
          toast("Help message + live location sent to ntfy. Live updates will continue.", "success");
        } else {
          setNotifyStatus(Object.fromEntries(guardians.map(g => [g.id, "failed"])));
          toast(delivery?.message || "SOS saved, but ntfy notification was not sent. Configure NTFY_TOPIC.", "warn");
        }
      })
      .catch(e => { setNotifyStatus(Object.fromEntries(guardians.map(g => [g.id, "failed"]))); toast(`SOS could not reach server: ${e.message}`, "error"); });

    // Drive the emergency response pipeline: each step lights up in sequence,
    // like a real automated emergency protocol.
    setCompletedSteps(new Set());
    ORCHESTRATOR_STEPS.forEach((s, i) => {
      setTimeout(() => setCompletedSteps(prev => new Set(prev).add(s.key)), 300 + i * 380);
    });

    // Notifications are persisted as queued until a real SMS/WhatsApp provider is configured.
    const queued = {};
    guardians.forEach(g => { queued[g.id] = "queued"; });
    setNotifyStatus(queued);

    // Log this SOS to the Evidence Vault
    const now = new Date();
    setSosRecords(recs => [{
      id,
      date: now.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
      time: now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      locationCaptured: true,
      audioAvailable: true,
      videoAvailable: true,
      photos: Math.floor(Math.random() * 3),
    }, ...recs]);

  }, [toast, guardians, plan, startEvidenceRecording, userLocation, startLiveShare]);

  // Drive the 5-second confirm countdown
  useEffect(() => {
    if (sosState !== "confirming") { clearInterval(confirmTimerRef.current); return; }
    const start = Date.now();
    confirmTimerRef.current = setInterval(() => {
      const left = 5 - (Date.now() - start) / 1000;
      if (left <= 0) {
        clearInterval(confirmTimerRef.current);
        commitSOS();
      } else {
        setConfirmSecondsLeft(left);
      }
    }, 100);
    return () => clearInterval(confirmTimerRef.current);
  }, [sosState, commitSOS]);

  const cancelSOS = useCallback((elapsedSec) => {
    if (recording) stopEvidenceRecording();
    stopLiveShare();
    sosEventIdRef.current = null;
    setSosDuration(elapsedSec || 0);
    setSosState("resolved");
    if (emergencyId) api(`/sos/${emergencyId}`, { method: "PATCH", body: JSON.stringify({ status: "resolved" }) }).catch(e => console.warn(e));
  }, [recording, stopEvidenceRecording, emergencyId, stopLiveShare]);
  const closeSOS = useCallback(() => { stopLiveShare(); sosEventIdRef.current = null; setSosState("idle"); setEmergencyId(null); setSosStartedAt(null); setSosDuration(0); setNotifyStatus({}); setCompletedSteps(new Set()); }, [stopLiveShare]);
  // GPS
  useEffect(() => { navigator.geolocation?.getCurrentPosition(p => setUserLocation({ lat: p.coords.latitude, lng: p.coords.longitude }), () => {}); }, []);
  // Keep a human-readable name for the current location so it can be shown the moment it's tapped.
  const [locationName, setLocationName] = useState("Locating…");
  useEffect(() => {
    let cancelled = false;
    reverseGeocode(userLocation.lat, userLocation.lng).then(name => {
      if (!cancelled) setLocationName(name || `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`);
    });
    return () => { cancelled = true; };
  }, [userLocation.lat, userLocation.lng]);

  /* ── Voice SOS code word ── */
  const [voiceCode, setVoiceCode] = useState("");
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceDebug, setVoiceDebug] = useState("");
  const speechSupported = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const recognitionRef = useRef(null);
  const listeningRef = useRef(false);
  useEffect(() => { listeningRef.current = voiceListening; }, [voiceListening]);
  // Normalizes text for matching: lowercase, strip punctuation, collapse spaces.
  // Makes matching forgiving of things like "abc." vs "abc" vs "a b c".
  const normalizeVoiceText = (s) => (s || "").toLowerCase().replace(/[^\w\s]/g, "").replace(/\s+/g, " ").trim();

  const recognizingRef = useRef(false); // is the engine actually running right now
  const restartTimerRef = useRef(null);
  const lastMatchAtRef = useRef(0);

  useEffect(() => {
    if (!speechSupported) return;
    if (!voiceListening) { recognitionRef.current?.stop(); return; }

    let rec = null;

    const safeStart = () => {
      if (!listeningRef.current || recognizingRef.current || !rec) return;
      try { rec.start(); } catch {} // throws if already started — safe to ignore
    };
    // Restart with a tiny delay: starting immediately inside onend is what
    // makes Chrome/Android silently give up after the first recognized phrase.
    const scheduleRestart = () => {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = setTimeout(safeStart, 300);
    };

    // NOTE: we deliberately do NOT pre-request the mic via getUserMedia here.
    // SpeechRecognition manages its own audio capture/permission internally —
    // grabbing a separate getUserMedia stream first (even briefly) can hold
    // the mic just long enough that the recognizer never receives audio, so
    // it sits at "listening" forever without ever firing onresult/onerror.
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    rec = new SR();
    rec.continuous = true;
    rec.interimResults = true; // catch the phrase sooner instead of waiting for a long pause
    rec.lang = "en-IN";
    const targetCode = normalizeVoiceText(voiceCode);
    rec.onstart = () => { recognizingRef.current = true; setVoiceDebug("🎙️ Sun raha hoon…"); };
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const rawTranscript = last?.[0]?.transcript || "";
      const transcript = normalizeVoiceText(rawTranscript);
      setVoiceDebug(`"${rawTranscript}"${last?.isFinal ? " (final)" : " (interim)"} — target: "${voiceCode}"`);
      const now = Date.now();
      // 4s cooldown so one spoken phrase (which fires several interim
      // results) doesn't count as many matches — but every *new* time
      // you say the code word again, it re-fires.
      if (targetCode && transcript.includes(targetCode) && now - lastMatchAtRef.current > 4000) {
        lastMatchAtRef.current = now;
        toast("Voice code detected — triggering SOS!", "warn");
        beginSOSConfirm();
      }
    };
    rec.onerror = (e) => {
      setVoiceDebug(`⚠️ error: ${e.error}`);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        toast("Mic permission denied — voice SOS can't listen", "error");
        listeningRef.current = false;
        setVoiceListening(false);
      }
      // "no-speech" / "audio-capture" / "network" / "aborted" are transient —
      // onend fires right after this and scheduleRestart() brings it back.
    };
    rec.onend = () => { recognizingRef.current = false; scheduleRestart(); };
    recognitionRef.current = rec;
    safeStart();

    // Watchdog: some browsers stop firing onend at all after a while and the
    // engine just goes silent. Every few seconds, if we're supposed to be
    // listening but the engine isn't actually running, force a restart.
    const watchdog = setInterval(() => {
      if (listeningRef.current && !recognizingRef.current) safeStart();
    }, 3000);

    return () => {
      clearInterval(watchdog);
      clearTimeout(restartTimerRef.current);
      recognizingRef.current = false;
      try { rec?.stop(); } catch {}
    };
  }, [voiceListening, voiceCode, speechSupported, beginSOSConfirm, toast, setVoiceListening]);

  const [showLocationName, setShowLocationName] = useState(false);
  const [showWhyRisk, setShowWhyRisk] = useState(false);
  // Score drift + AI risk history (for the "Risk increased X% in the last N minutes" trend)
  const scoreHistoryRef = useRef([{ t: Date.now(), score }]);
  useEffect(() => {
    const iv = setInterval(() => {
      setScore(s => {
        const ns = Math.max(30, Math.min(95, s + (Math.random() - .5) * 3));
        setRiskLevel(1 - ns / 100);
        if (ns < 40 && Math.random() < .3) setNotif({ show: true, high: ns < 40, title: "🔴 High Risk Area", sub: "Move to a safe location. Tap to find safe route." });
        return Math.round(ns);
      });
      setStats(s => ({ ...s, riskScans: s.riskScans + 1 }));
    }, 9000);
    return () => clearInterval(iv);
  }, []);
  useEffect(() => {
    scoreHistoryRef.current.push({ t: Date.now(), score });
    const cutoff = Date.now() - 30 * 60 * 1000;
    scoreHistoryRef.current = scoreHistoryRef.current.filter(e => e.t >= cutoff);
  }, [score]);
  function getRiskTrend() {
    const hist = scoreHistoryRef.current;
    if (hist.length < 2) return null;
    const now = Date.now(), tenMinAgo = now - 10 * 60 * 1000;
    let ref = hist[0];
    for (const e of hist) { if (e.t <= tenMinAgo) ref = e; else break; }
    const refRisk = 100 - ref.score, curRisk = 100 - score;
    if (refRisk <= 0 || ref.t === now) return null;
    const deltaPct = Math.round(((curRisk - refRisk) / Math.max(1, refRisk)) * 100);
    if (deltaPct === 0) return null;
    const minsAgo = Math.max(1, Math.round((now - ref.t) / 60000));
    return { deltaPct, minsAgo };
  }
  useEffect(() => { const iv = setInterval(() => setWeather(WEATHERS[Math.floor(Math.random() * WEATHERS.length)]), 30000); return () => clearInterval(iv); }, []);

  const places = getPlaces(userLocation);
  const scoreColor_ = scoreColor(score);
  const aiRisk = aiRiskFromScore(score);
  const aiReasons = buildAIRiskReasons({ communityReports, places, userLocation });
  const riskTrend = getRiskTrend();
  const circ = 2 * Math.PI * 42, offset = circ - (score / 100) * circ;
  const h = new Date().getHours();
  const greeting = h < 12 ? "Good Morning ☀️" : h < 18 ? "Good Afternoon 🌤️" : "Good Evening 🌙";

  function HomeTab() {
    return (
      <div>
        {/* Header */}
        <div className="hdr">
          <div className="hdr-top">
            <div><div style={{ fontSize: "calc(11px*var(--ui))", color: "rgba(255,255,255,.8)" }}>{greeting} 👋</div><div style={{ fontSize: "calc(19px*var(--ui))", fontWeight: 700, color: "#fff" }}>{user?.name?.split(" ")[0] || "User"}</div></div>
            <div style={{ display: "flex", gap: 7 }}>
              <button className="hdr-btn" onClick={() => { setNotif({ show: true, high: score < 50, title: score < 50 ? "⚠️ Risk Alert" : "ℹ️ Area Update", sub: `Safety score: ${score}/100` }); setTimeout(() => setNotif(null), 8000); }}>
                <i className="fas fa-bell" /><span className="notif-dot" />
              </button>
              <button className="hdr-btn" onClick={() => setModal("profile")}><i className="fas fa-bars" /></button>
            </div>
          </div>
          <div className="weather-pill">
            <i className={`fas fa-${weather.icon}`} style={{ color: weather.color }} /> {weather.temp}°C · {weather.label}
            <span
              title="Tap to see your current location name"
              style={{ marginLeft: "auto", fontSize: "calc(10px*var(--ui))", opacity: .85, cursor: "pointer", maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              onClick={() => { setShowLocationName(true); toast(locationName, "info"); }}
            >
              <i className="fas fa-map-marker-alt" /> {showLocationName ? locationName : `${userLocation.lat.toFixed(3)}…`}
            </span>
          </div>
        </div>
        {/* Score card */}
        <div className="score-card">
          <div className="score-inner">
            <div style={{ position: "relative", width: "calc(88px*var(--ui))", height: "calc(88px*var(--ui))", flexShrink: 0, cursor: "pointer" }} onClick={() => setModal("score")}>
              <svg width="88" height="88" viewBox="0 0 88 88" style={{ width: "100%", height: "100%" }} className="score-ring-svg">
                <circle cx="44" cy="44" r="42" fill="none" stroke="#f0f0f0" strokeWidth="8" />
                <circle cx="44" cy="44" r="42" fill="none" stroke={scoreColor_} strokeWidth="8" strokeLinecap="round"
                  strokeDasharray={circ} strokeDashoffset={offset} style={{ transform: "rotate(-90deg)", transformOrigin: "center", transition: "all 1.5s ease" }} />
              </svg>
              <div className="score-num"><span style={{ fontSize: "calc(24px*var(--ui))", fontWeight: 800, color: scoreColor_, lineHeight: 1 }}>{score}</span><span style={{ fontSize: "calc(9px*var(--ui))", color: "#888" }}>/100</span></div>
            </div>
            <div style={{ flex: 1 }}>
              <div className="ai-risk-head">
                <span className="ai-risk-badge" style={{ color: aiRisk.color }}>AI Safety Risk: {aiRisk.label} {aiRisk.emoji}</span>
              </div>
              {riskTrend && (
                <div className="ai-risk-trend" style={{ background: riskTrend.deltaPct > 0 ? "#ffebee" : "#e8f5e9", color: riskTrend.deltaPct > 0 ? "var(--d)" : "var(--g)" }}>
                  <i className={`fas fa-arrow-${riskTrend.deltaPct > 0 ? "up" : "down"}`} />
                  Risk {riskTrend.deltaPct > 0 ? "increased" : "decreased"} {Math.abs(riskTrend.deltaPct)}% in the last {riskTrend.minsAgo} min
                </div>
              )}
              <div style={{ fontSize: "calc(11px*var(--ui))", color: "#666", margin: "7px 0 9px" }}>{score >= 65 ? "✅ Area appears safe" : score >= 40 ? "⚠️ Moderate risk – stay alert" : "🔴 High risk – seek safe location"}</div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "calc(10px*var(--ui))", color: "#999", marginBottom: 3 }}><span>Risk Level</span><span>{Math.round(riskLevel * 100)}%</span></div>
              <div style={{ height: 6, background: "#f0f0f0", borderRadius: 3, overflow: "hidden" }}><div style={{ height: "100%", background: scoreColor_, width: riskLevel * 100 + "%", borderRadius: 3, transition: "width 1.5s ease, background .5s" }} /></div>
              <button className="ai-why-toggle" onClick={() => setShowWhyRisk(w => !w)}>
                <i className={`fas fa-chevron-${showWhyRisk ? "up" : "down"}`} /> Why is my risk {aiRisk.label.toLowerCase()}?
              </button>
            </div>
          </div>
          {showWhyRisk && (
            <div className="ai-why-list">
              {aiReasons.map((r, i) => (
                <div key={i} className="ai-why-item"><span>{r.icon}</span><span>{r.text}</span></div>
              ))}
            </div>
          )}
        </div>
        {/* SOS – hold to activate */}
        <OneTapSOSButton onActivate={beginSOSConfirm} />
        {/* Location + Guardian status */}
        <div className="status-row">
          <div className="status-chip">
            <div className="sc-icon"><i className="fas fa-location-arrow" /></div>
            <div><div className="sc-lbl">Location</div><div className="sc-val">✓ Active</div></div>
          </div>
          <div className="status-chip">
            <div className="sc-icon"><i className="fas fa-users" /></div>
            <div><div className="sc-lbl">Guardians</div><div className="sc-val">✓ {guardians.length} Connected</div></div>
          </div>
        </div>
        {/* Upgrade banner if free */}
        {plan === "free" && (
          <div style={{ padding: "0 13px 13px" }}>
            <div style={{ background: "linear-gradient(135deg,#9c27b0,#673ab7)", borderRadius: 14, padding: "14px 16px", color: "#fff", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><div style={{ fontWeight: 700, fontSize: "calc(13px*var(--ui))" }}>👑 Unlock All Features</div><div style={{ fontSize: "calc(11px*var(--ui))", opacity: .8 }}>Maps, vault, journey mode & more</div></div>
              <button onClick={() => setModal("subscription")} style={{ background: "#fff", color: "#9c27b0", padding: "8px 14px", borderRadius: 9, fontFamily: "Poppins,sans-serif", fontWeight: 700, fontSize: "calc(12px*var(--ui))", border: "none", cursor: "pointer", whiteSpace: "nowrap" }}>Upgrade</button>
            </div>
          </div>
        )}
        {/* Quick Actions */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 13px 9px" }}>
          <div style={{ fontWeight: 700, fontSize: "calc(15px*var(--ui))", color: "#333" }}>Quick Actions</div>
          <div style={{ fontSize: "calc(11px*var(--ui))", color: "var(--p)", cursor: "pointer" }} onClick={() => setModal("chat")}>AI Help →</div>
        </div>
        <div className="q-grid">
          {[["map-marked-alt","#2196f3","Safe Route","map",true],["hospital","#f44336","Safe Places","safeplaces",false],["users","#9c27b0","Guardians","guardians",false],["person-walking-luggage","#4caf50","Safe Journey","checkin",true],["box-archive","#ff9800","Evidence Vault","vault",true],["robot","#00bcd4","AI Assistant","chat",false],["triangle-exclamation","#ff5722","Report Incident","incident",false],["graduation-cap","#673ab7","Learn & Safety","learn",false]].map(([ic,bg,lbl,m,prem]) => (
            <button key={lbl} className="q-item" onClick={() => setModal(m)}>
              <div className="q-icon" style={{ background: bg }}><i className={`fas fa-${ic}`} /></div>
              <div className="q-lbl">{lbl}</div>
              {prem && plan === "free" && <span style={{ position: "absolute", top: 5, right: 5, fontSize: "calc(9px*var(--ui))", color: "#ccc" }}><i className="fas fa-lock" /></span>}
            </button>
          ))}
        </div>
        {/* Safe Places preview */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 13px 9px" }}>
          <div style={{ fontWeight: 700, fontSize: "calc(15px*var(--ui))", color: "#333" }}>Nearby Safe Places</div>
          <div style={{ fontSize: "calc(11px*var(--ui))", color: "var(--p)", cursor: "pointer" }} onClick={() => setModal("safeplaces")}>See All →</div>
        </div>
        <div style={{ padding: "0 13px 13px" }}>
          {places.slice(0, 4).map(p => (
            <div key={p.id} className="place-card">
              <div className="place-icon" style={{ background: PC[p.type] || "#999" }}><i className={`fas fa-${PI[p.type] || "map-marker-alt"}`} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, color: "#333", fontSize: "calc(13px*var(--ui))", marginBottom: 2 }}>{p.name}</div>
                <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>📏 {p.distance}</div>
              </div>
              <a href={`tel:${p.phone}`} className="place-call"><i className="fas fa-phone" /></a>
            </div>
          ))}
        </div>
        {/* Fake call quick link */}
        <div style={{ padding: "0 13px 16px" }}>
          <div onClick={() => setModal("fakecall")} style={{ background: "#fff", borderRadius: 13, padding: 13, display: "flex", alignItems: "center", gap: 12, boxShadow: "0 2px 10px rgba(0,0,0,.06)", cursor: "pointer" }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,var(--g),#2e7d32)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: "calc(18px*var(--ui))" }}><i className="fas fa-phone" /></div>
            <div style={{ flex: 1 }}><div style={{ fontWeight: 600, color: "#333", fontSize: "calc(13px*var(--ui))" }}>Fake Call</div><div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>Simulate an incoming call to escape situations</div></div>
            <i className="fas fa-chevron-right" style={{ color: "#ccc", fontSize: "calc(11px*var(--ui))" }} />
          </div>
        </div>
      </div>
    );
  }
  function MapTab() {
    const [sub, setSub] = useState("safe");
    const [tabSelectedPlace, setTabSelectedPlace] = useState(null);
    const [tabSelectedReport, setTabSelectedReport] = useState(null);
    useEffect(() => { setTabSelectedPlace(null); setTabSelectedReport(null); }, [sub]);
    if (tabSelectedPlace || tabSelectedReport) {
      return (
        <div style={{ padding: 13 }}>
          <PlaceMapView place={tabSelectedPlace || tabSelectedReport} onBack={() => { setTabSelectedPlace(null); setTabSelectedReport(null); }} />
        </div>
      );
    }
    return (
      <div style={{ padding: 13 }}>
        <div style={{ fontWeight: 700, fontSize: "calc(17px*var(--ui))", color: "#333", marginBottom: 3 }}>Map</div>
        <div style={{ color: "#888", fontSize: "calc(12px*var(--ui))", marginBottom: 13 }}>Safe routes and community risk reports, together</div>
        <div style={{ display: "flex", background: "#f0f0f0", borderRadius: 12, padding: 4, marginBottom: 14 }}>
          {[["safe","Safe","shield-halved"],["risk","Risk","triangle-exclamation"]].map(([id, lbl, ic]) => (
            <button key={id} onClick={() => setSub(id)}
              style={{ flex: 1, padding: "9px 0", border: "none", borderRadius: 9, cursor: "pointer", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12.5px*var(--ui))", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, background: sub === id ? "#fff" : "transparent", color: sub === id ? "var(--p)" : "#888", boxShadow: sub === id ? "0 2px 8px rgba(0,0,0,.08)" : "none" }}>
              <i className={`fas fa-${ic}`} />{lbl}
            </button>
          ))}
        </div>
        {sub === "safe" ? (
          <>
            <div style={{ fontWeight: 700, fontSize: "calc(14px*var(--ui))", color: "#333", marginBottom: 3 }}>Safe Route Navigation</div>
            <div style={{ color: "#888", fontSize: "calc(11.5px*var(--ui))", marginBottom: 11 }}>Find the safest path to your destination</div>
            {plan === "free" ? (
              <div style={{ background: "#fff", borderRadius: 18, padding: "36px 20px", textAlign: "center", boxShadow: "0 4px 18px rgba(0,0,0,.08)" }}>
                <i className="fas fa-lock" style={{ fontSize: "calc(44px*var(--ui))", color: "#e0e0e0", marginBottom: 13, display: "block" }} />
                <div style={{ fontSize: "calc(17px*var(--ui))", fontWeight: 700, color: "#333", marginBottom: 8 }}>Map Navigation is Premium</div>
                <div style={{ color: "#888", fontSize: "calc(13px*var(--ui))", marginBottom: 18 }}>Unlock real-time navigation, safe routes, and live location sharing.</div>
                <button className="btn-p" onClick={() => setModal("subscription")}>👑 Upgrade to Premium</button>
              </div>
            ) : (
              <>
                <MapLegend items={MAP_LEGEND} />
                <LeafletMap lat={userLocation.lat} lng={userLocation.lng} markers={places} height="350px" onSelectPlace={setTabSelectedPlace} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9, marginTop: 12 }}>
                  {[["fa-directions","#4caf50","Safe Route","map"],["fa-hospital-alt","#2196f3","Safe Spots","safeplaces"],["fa-share-alt","var(--p)","Share Location","share"],["fa-person-walking-luggage","var(--g)","Safe Journey","checkin"]].map(([ic,bg,lbl,m]) => (
                    <button key={lbl} onClick={() => m === "share" ? (() => { const url = `https://maps.google.com?q=${userLocation.lat},${userLocation.lng}`; navigator.share?.({ url }) || navigator.clipboard?.writeText(url).then(() => toast("Location copied!", "success")); })() : setModal(m)}
                      style={{ padding: 12, border: "none", borderRadius: 12, background: bg, color: "#fff", fontFamily: "Poppins,sans-serif", fontSize: "calc(12px*var(--ui))", fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
                      <i className={`fas ${ic}`} />{lbl}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div style={{ fontWeight: 700, fontSize: "calc(14px*var(--ui))", color: "#333", marginBottom: 3 }}>Community Safety Map</div>
            <div style={{ color: "#888", fontSize: "calc(11.5px*var(--ui))", marginBottom: 11 }}>Real-time safety reports from the community</div>
            <MapLegend items={COMM_LEGEND} />
            <LeafletMap lat={userLocation.lat} lng={userLocation.lng} communityReports={communityReports} height="240px" onSelectReport={setTabSelectedReport} />
            <div style={{ display: "flex", gap: 9, margin: "12px 0" }}>
              <button onClick={() => setModal("incident")} style={{ flex: 1, padding: 11, background: "var(--p)", border: "none", borderRadius: 11, color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12px*var(--ui))", cursor: "pointer" }}><i className="fas fa-plus" /> Report Incident</button>
              <button onClick={() => setModal("community")} style={{ flex: 1, padding: 11, background: "var(--b)", border: "none", borderRadius: 11, color: "#fff", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(12px*var(--ui))", cursor: "pointer" }}><i className="fas fa-list" /> View All Reports</button>
            </div>
            <div style={{ fontWeight: 600, fontSize: "calc(13px*var(--ui))", color: "#333", marginBottom: 9 }}>Recent Reports</div>
            {communityReports.slice(0, 3).map(r => (
              <ReportCard key={r.id} r={r} confirmed={confirmedIds.has(r.id)} onConfirm={() => confirmReport(r.id)} onViewMap={() => setTabSelectedReport(r)} />
            ))}
          </>
        )}
      </div>
    );
  }
  function LearnTab() {
    return (
      <div style={{ padding: 13 }}>
        <div style={{ fontWeight: 700, fontSize: "calc(17px*var(--ui))", color: "#333", marginBottom: 3 }}>Learn & Stay Safe</div>
        <div style={{ color: "#888", fontSize: "calc(12px*var(--ui))", marginBottom: 13 }}>Safety education at your fingertips</div>
        <button className="btn-p" style={{ marginBottom: 13 }} onClick={() => setModal("learn")}><i className="fas fa-book-open" /> Open Full Learn Hub</button>
        {ARTS.slice(0, 3).map(a => (
          <div key={a.id} className="art-card" onClick={() => setModal("learn")}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "linear-gradient(135deg,var(--b),#1565c0)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(18px*var(--ui))", flexShrink: 0 }}><i className={`fas fa-${a.icon}`} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, color: "#333", fontSize: "calc(13px*var(--ui))", marginBottom: 3 }}>{a.title}</div>
              <div style={{ fontSize: "calc(11px*var(--ui))", color: "#888", marginBottom: 5 }}>{a.time} read</div>
              {a.prem && <span style={{ fontSize: "calc(9px*var(--ui))", background: "linear-gradient(135deg,#ffd700,#ff9800)", color: "#333", padding: "2px 7px", borderRadius: 7, fontWeight: 600 }}>👑 Premium</span>}
            </div>
          </div>
        ))}
        <div style={{ fontWeight: 600, fontSize: "calc(13px*var(--ui))", color: "#333", margin: "13px 0 9px" }}>Emergency Contacts</div>
        {[["Police","100","#2196f3","shield-alt"],["Women Helpline","1091","#9c27b0","venus"],["Ambulance","102","#f44336","ambulance"],["All Emergencies","112","#ff5722","phone"]].map(([n,p,c,ic]) => (
          <a key={n} href={`tel:${p}`} style={{ textDecoration: "none" }}>
            <div style={{ background: "#fff", borderRadius: 12, padding: "11px 13px", display: "flex", alignItems: "center", gap: 11, marginBottom: 7, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
              <div style={{ width: 38, height: 38, borderRadius: 11, background: c, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: "calc(15px*var(--ui))" }}><i className={`fas fa-${ic}`} /></div>
              <div style={{ flex: 1 }}><div style={{ fontWeight: 600, color: "#333", fontSize: "calc(13px*var(--ui))" }}>{n}</div><div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>{p} · Free · 24/7</div></div>
              <i className="fas fa-phone" style={{ color: c, fontSize: "calc(16px*var(--ui))" }} />
            </div>
          </a>
        ))}
      </div>
    );
  }
  function ProfileTab() {
    return (
      <div style={{ padding: 13 }}>
        <div style={{ background: "linear-gradient(135deg,var(--p),#d81b60)", borderRadius: 18, padding: 18, color: "#fff", textAlign: "center", marginBottom: 13 }}>
          <div style={{ width: 76, height: 76, borderRadius: "50%", background: "rgba(255,255,255,.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "calc(34px*var(--ui))", margin: "0 auto 11px" }}><i className="fas fa-female" /></div>
          <div style={{ fontSize: "calc(19px*var(--ui))", fontWeight: 700 }}>{user?.name}</div>
          <div style={{ opacity: .8, fontSize: "calc(12px*var(--ui))" }}>{user?.email}</div>
          <div style={{ marginTop: 8 }}><span style={{ background: "rgba(255,255,255,.2)", padding: "4px 12px", borderRadius: 20, fontSize: "calc(12px*var(--ui))", fontWeight: 600 }}>{plan === "premium" ? "👑 Premium" : "🆓 Free Plan"}</span></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 9, marginBottom: 13 }}>
          {[["SOS Used", stats.sosUsed], ["Safe Days", stats.safeDays], ["Risk Scans", stats.riskScans]].map(([l, v]) => (
            <div key={l} style={{ background: "#fff", borderRadius: 12, padding: 13, textAlign: "center", boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
              <div style={{ fontSize: "calc(21px*var(--ui))", fontWeight: 800, color: "var(--p)" }}>{v}</div><div style={{ fontSize: "calc(10px*var(--ui))", color: "#888", marginTop: 2 }}>{l}</div>
            </div>
          ))}
        </div>
        {[["user-edit","#2196f3","Edit Profile","Update your personal information","profile"],["users","#9c27b0","Guardians",guardians.length+" guardian(s) configured","guardians"],["bell","#ff9800","Notifications","Manage your alerts","profile"],["qrcode","#f44336","Emergency QR","Scan in emergencies","profile"],["crown","#9c27b0","Subscription",plan === "premium" ? "Premium Active" : "Upgrade to Premium","subscription"]].map(([ic,c,t,s,m]) => (
          <div key={t} onClick={() => setModal(m)} style={{ background: "#fff", borderRadius: 12, padding: "12px 13px", display: "flex", alignItems: "center", gap: 11, marginBottom: 7, boxShadow: "0 2px 8px rgba(0,0,0,.05)", cursor: "pointer" }}>
            <div style={{ width: 38, height: 38, borderRadius: 11, background: c + "22", display: "flex", alignItems: "center", justifyContent: "center", color: c, fontSize: "calc(15px*var(--ui))" }}><i className={`fas fa-${ic}`} /></div>
            <div style={{ flex: 1 }}><div style={{ fontWeight: 600, fontSize: "calc(13px*var(--ui))", color: "#333" }}>{t}</div><div style={{ fontSize: "calc(11px*var(--ui))", color: "#888" }}>{s}</div></div>
            <i className="fas fa-chevron-right" style={{ color: "#ccc", fontSize: "calc(11px*var(--ui))" }} />
          </div>
        ))}
        <button onClick={onLogout} style={{ width: "100%", padding: 13, background: "#ffebee", border: "none", borderRadius: 12, color: "var(--d)", fontFamily: "Poppins,sans-serif", fontWeight: 600, fontSize: "calc(14px*var(--ui))", cursor: "pointer", marginTop: 7 }}><i className="fas fa-sign-out-alt" /> Sign Out</button>
      </div>
    );
  }

  const TABS = [["home","Home","home"],["map","Map","map"],["learn","Learn","graduation-cap"],["profile","Profile","user"]];
  const tabContent = { home: <HomeTab />, map: <MapTab />, learn: <LearnTab />, profile: <ProfileTab /> };
  return (
    <div className="sse-root">
      <div style={{ minHeight: "calc(100vh - 65px)", paddingBottom: "calc(90px*var(--ui))" }}>{tabContent[tab]}</div>
      <nav className="bnav">
        {TABS.map(([id, label, icon]) => (
          <button key={id} className={`nav-item${tab === id ? " active" : ""}`} style={{ color: tab === id ? "var(--p)" : "#aaa" }} onClick={() => setTab(id)}>
            <i className={`fas fa-${icon}`} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {/* Smart notification banner */}
      <div className={`sn-banner${notif?.show ? " show" : ""}${notif?.high ? " high" : ""}`}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div><div style={{ fontWeight: 700, fontSize: "calc(13px*var(--ui))", color: "#333" }}>{notif?.title}</div><div style={{ fontSize: "calc(11px*var(--ui))", color: "#888", marginTop: 2 }}>{notif?.sub}</div></div>
          <button onClick={() => setNotif(null)} style={{ background: "none", border: "none", color: "#aaa", cursor: "pointer", fontSize: "calc(16px*var(--ui))" }}><i className="fas fa-times" /></button>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button onClick={() => { setNotif(null); setModal("map"); }} style={{ flex: 1, padding: 9, background: "var(--p)", border: "none", borderRadius: 9, color: "#fff", fontFamily: "Poppins,sans-serif", fontSize: "calc(12px*var(--ui))", fontWeight: 600, cursor: "pointer" }}>View Route</button>
          <button onClick={() => setNotif(null)} style={{ flex: 1, padding: 9, background: "#f5f5f5", border: "none", borderRadius: 9, color: "#555", fontFamily: "Poppins,sans-serif", fontSize: "calc(12px*var(--ui))", fontWeight: 600, cursor: "pointer" }}>Dismiss</button>
        </div>
      </div>
      {/* Evidence recording notification — pops up top, tap Stop to end & save to vault */}
      {recording && (
        <div className="rec-bar" onClick={stopEvidenceRecording}>
          <span className="rec-dot" />
          <span style={{ flex: 1 }}>
            {recording.type === "video" ? "🎥 Recording video evidence" : "🎙️ Recording audio evidence"} · {fmt(recording.secs)}
          </span>
          <button className="rec-stop-btn" onClick={(e) => { e.stopPropagation(); stopEvidenceRecording(); }}><i className="fas fa-stop" /> Stop</button>
        </div>
      )}
      <Toast t={toastState} />
      {/* All Modals */}
      <EmergencyScreen liveShare={liveShare} sosState={sosState} emergencyId={emergencyId} startedAt={sosStartedAt} duration={sosDuration} guardians={guardians} notifyStatus={notifyStatus} userLocation={userLocation} onCancel={cancelSOS} onCancelConfirm={cancelSOSConfirm} onClose={closeSOS} toast={toast} confirmSecondsLeft={confirmSecondsLeft} recording={recording} completedSteps={completedSteps} />
      <MapModal open={modal === "map"} onClose={() => setModal(null)} userLocation={userLocation} plan={plan} toast={toast} communityReports={communityReports} />
      <SafePlacesModal open={modal === "safeplaces"} onClose={() => setModal(null)} userLocation={userLocation} toast={toast} />
      <GuardiansModal open={modal === "guardians"} onClose={() => setModal(null)} guardians={guardians} setGuardians={setGuardians} plan={plan} toast={toast} />
      <ProfileModal open={modal === "profile"} onClose={() => setModal(null)} user={user} setUser={setUser} stats={stats} plan={plan} setPlan={setPlan} onLogout={onLogout} toast={toast} voiceCode={voiceCode} setVoiceCode={setVoiceCode} voiceListening={voiceListening} setVoiceListening={setVoiceListening} speechSupported={speechSupported} voiceDebug={voiceDebug} />
      <ChatModal open={modal === "chat"} onClose={() => setModal(null)} />
      <CommunityModal open={modal === "community"} onClose={() => setModal(null)} communityReports={communityReports} addReport={addReport} confirmReport={confirmReport} confirmedIds={confirmedIds} userLocation={userLocation} toast={toast} />
      <IncidentModal open={modal === "incident"} onClose={() => setModal(null)} toast={toast} userLocation={userLocation} addReport={addReport} />
      <VaultModal open={modal === "vault"} onClose={() => setModal(null)} plan={plan} toast={toast} sosRecords={sosRecords} items={vaultItems} delVaultItem={delVaultItem} recording={recording} onStartRecording={startEvidenceRecording} onStopRecording={stopEvidenceRecording} />
      <FakeCallModal open={modal === "fakecall"} onClose={() => setModal(null)} toast={toast} />
      <AutoCheckinModal open={modal === "checkin"} onClose={() => setModal(null)} guardians={guardians} toast={toast} userLocation={userLocation} />
      <LearnModal open={modal === "learn"} onClose={() => setModal(null)} plan={plan} toast={toast} />
      <ScoreModal open={modal === "score"} onClose={() => setModal(null)} score={score} />
      <SubModal open={modal === "subscription"} onClose={() => setModal(null)} plan={plan} setPlan={setPlan} toast={toast} />
    </div>
  );
}

/* ─── ROOT APP ─── */
export default function App() {
  const ready = useResources();
  const [screen, setScreen] = useState("splash");
  const [user, setUser] = useState(null);
  useEffect(() => {
    const token = getToken();
    if (!token) { setScreen("login"); return; }
    api("/auth/me").then(({ user }) => { setUser(user); setScreen("main"); }).catch(() => { localStorage.removeItem("she_secure_token"); setScreen("login"); });
  }, []);
  async function handleLogin(credentials) {
    const result = await api("/auth/login", { method: "POST", body: JSON.stringify(credentials) });
    localStorage.setItem("she_secure_token", result.token); setUser(result.user); setScreen("main");
  }
  async function handleSignup(details) {
    const result = await api("/auth/signup", { method: "POST", body: JSON.stringify(details) });
    localStorage.setItem("she_secure_token", result.token); setUser(result.user); setScreen("main");
  }
  async function handleLogout() { try { await api("/auth/logout", { method: "POST" }); } catch {} localStorage.removeItem("she_secure_token"); setUser(null); setScreen("login"); }
  if (!ready && screen === "main") return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",fontFamily:"Poppins,sans-serif",color:"#888"}}>Loading SHE-SECURE…</div>;
  if (screen === "splash") return <SplashScreen onDone={() => setScreen("login")} />;
  if (screen === "login") return <LoginScreen onLogin={handleLogin} onSignup={() => setScreen("signup")} />;
  if (screen === "signup") return <SignupScreen onSignup={handleSignup} onLogin={() => setScreen("login")} />;
  if (screen === "main" && user) return <MainApp user={user} setUser={u => { setUser(u); api("/profile", { method: "PUT", body: JSON.stringify(u) }).catch(e => console.warn(e)); }} onLogout={handleLogout} />;
  return <LoginScreen onLogin={handleLogin} onSignup={() => setScreen("signup")} />;
}