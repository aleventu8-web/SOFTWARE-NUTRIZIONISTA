// Fogli di stile: APP_CSS (interfaccia), CS_CSS (scheda cliente), DOC_CSS (documento scaricabile), PG_CSS (vista Paziente a pagine A4)

export const CS_CSS = `
.cs tr.chg td,.cs tr.chg td b{color:#c62828}
.cs-legend{color:#c62828;font-size:12px;margin:4px 0 10px}
.cs-legend2{color:#5b6a79;font-size:11.5px;margin:14px 0 0}
.cs{font-family:'Poppins',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1c2733;font-size:13px;line-height:1.5;max-width:820px;margin:0 auto}
.cs h1,.cs h2,.cs h3,.cs h4,.cs p,.cs dl,.cs dd{margin:0}
.cs-cover{padding:24px 26px 20px;border-radius:10px;background:#f2f8f7;border-left:5px solid #0f766e;color:#18222d;margin-bottom:18px}
.cs-kicker{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#0f766e;font-weight:600}
.cs-cover h1{font-size:28px;font-weight:700;margin:6px 0 4px;letter-spacing:.01em;line-height:1.2}
.cs-meta{font-size:12.5px;color:#5b6a79}
.cs-plannote{padding:12px 14px;background:#f1f7f6;border-left:3px solid #0f766e;border-radius:6px;margin-bottom:16px;font-size:12.5px}
.cs-gen{margin:0 0 18px}
.cs-gen .cs-pb{border-top:1px dashed #c9d3da;margin:14px 0}
@media print{.cs-gen .cs-pb{border:0;margin:0;break-before:page;page-break-before:always}.cs-gen h2,.cs-gen h3{break-after:avoid;page-break-after:avoid}.cs-gen p,.cs-gen ul,.cs-gen .cs-note{break-inside:avoid}}
.cs-gen h2{font-size:12.5px;letter-spacing:.09em;text-transform:uppercase;color:#0f766e;margin:18px 0 8px;font-weight:600}
.cs-gen h2:first-child{margin-top:0}
.cs-gen h3{font-size:13.5px;font-weight:600;margin:10px 0 2px}
.cs-gen p{font-size:12.5px;color:#33414e;margin:0 0 8px}
.cs-gen ul{font-size:12.5px;color:#33414e;margin:0 0 8px;padding-left:20px}
.cs-gen li{margin:2px 0}
.cs-gen .cs-note{padding:10px 14px;background:#f1f7f6;border-left:3px solid #0f766e;border-radius:6px;margin:4px 0 10px;font-size:12.5px}
.cs-week{margin-top:28px}
.cs-wk{font-size:18px;font-weight:700;margin-bottom:6px;padding-bottom:6px;border-bottom:2px solid #0f766e}
.cs-wdur{margin:-2px 0 10px;font-size:12px;color:#5b6b78}
.cs-wnote{margin:8px 0 12px;padding:10px 12px;background:#fff7e8;border-left:3px solid #e8a317;border-radius:6px;font-size:12.5px}
.cs-sess{margin:14px 0 18px;break-inside:avoid}
.cs-sess h3{font-size:14px;font-weight:600;margin-bottom:6px;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.cs-dur{font-size:11.5px;color:#6a7886;font-weight:400}
.cs-snote{font-size:12px;color:#44525f;margin-bottom:6px}
.cs-t{width:100%;border-collapse:collapse;font-size:12.5px}
.cs-t th{background:#e6f2ef;color:#0f766e;font-weight:600;font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;padding:6px 8px;text-align:center}
.cs-t th.ex{text-align:left}
.cs-t td{padding:7px 8px;border-bottom:1px solid #e8edf1;text-align:center;vertical-align:top}
.cs-t td.ex{text-align:left}
.cs-t td.n{width:30px;color:#6a7886;font-weight:600}
.cs-t td:not(.ex):not(.n):not([colspan]){white-space:nowrap;width:1%}
.cs-t tr.g-h td{background:#eef7f6;border-bottom:0}
.cs-t tr.g-i td.ex{padding-left:14px}
.cs-t .nt{font-size:11.5px;color:#6a7886;font-weight:400;margin-top:2px}
.cs-t .int{font-size:12px;color:var(--pri);font-weight:600;margin-top:2px}
.cs-t tr.tx td{text-align:left;background:#faf8f2;font-size:12px}
.cs-t tr{break-inside:avoid}
.cs-t .exw{display:flex;align-items:flex-start;gap:9px}
.cs-t .exb{min-width:0;flex:1}
.cs-t .xi{flex:none;display:block;width:56px;height:56px;border-radius:6px;border:1px solid #e3e9ee;background:#fff;object-fit:contain}
.cs-t .xi.sp{border-color:transparent;visibility:hidden}
.cs-foot{margin-top:28px;padding-top:14px;border-top:1px solid #e3e9ee;font-size:12px;color:#44525f}
.cs-foot p{margin-bottom:4px}
.cs-foot .pro{margin-top:10px;display:flex;flex-direction:column;gap:1px}
.cs-foot .pro b{color:#1c2733;font-size:13px}
@media (max-width:640px){.cs-cover h1{font-size:22px}}
`;

export const DOC_CSS = `
*{box-sizing:border-box}
body{margin:0;background:#f4f6f8;padding:24px}
.cs-bar{max-width:820px;margin:0 auto 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;font:13px/1.4 'Poppins',system-ui,sans-serif;color:#44525f}
.cs-bar button{background:#0f766e;color:#fff;border:0;border-radius:8px;padding:9px 14px;font:600 13px 'Poppins',system-ui,sans-serif;cursor:pointer}
.cs{background:#fff;padding:28px;border-radius:12px;box-shadow:0 1px 3px rgba(16,24,40,.12)}
@page{size:A4;margin:12mm}
@media print{
  body{background:#fff;padding:0}
  .cs-bar{display:none}
  .cs{box-shadow:none;padding:0;max-width:none;border-radius:0}
  .cs-week{break-before:page;margin-top:0}
  .cs-sp .cs-sess+.cs-sess{break-before:page;page-break-before:always}
  .cs-t td{padding:5px 7px}
  .cs-sess{margin:10px 0 12px}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;

export const TOUR_CSS = `
.tour{position:fixed;inset:0;z-index:200}
.tour-shade{position:absolute;inset:0;background:transparent}
.tour-hole{position:fixed;border-radius:10px;box-shadow:0 0 0 9999px rgba(15,23,32,.55);border:2px solid #fff;pointer-events:none;transition:all .18s}
.tour-pop{position:fixed;background:#fff;border-radius:14px;padding:16px 18px;box-shadow:0 20px 60px rgba(16,24,40,.35)}
.tour-step{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#667085)}
.tour-pop h3{margin:4px 0 6px;font-size:16px}
.tour-pop p{margin:0 0 14px;font-size:13.5px;line-height:1.5;color:#344054}
.tour-foot{display:flex;align-items:center;gap:8px}
.tour-foot .sp{flex:1}
`;
export const APP_CSS =
  TOUR_CSS +
  `
:root{
  --bg:#f4f6f8;--card:#fff;--ink:#18222d;--mut:#5b6a79;--line:#dbe2e9;--line2:#edf1f5;
  --pri:#0f766e;--pri-d:#0b5c56;--pri-l:#e3f4f2;
  --ov:#e8710a;--ov-l:#fff1e2;
  --coach:#6d28d9;--coach-l:#f3eefe;
  --ok:#15803d;--ok-l:#e3f6e9;--warn:#b45309;--warn-l:#fdf1dc;--bad:#b91c1c;--bad-l:#fde8e8;
  --shadow:0 1px 2px rgba(16,24,40,.05),0 1px 3px rgba(16,24,40,.07);
}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font-family:'Poppins',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.45}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
:focus-visible{outline:2px solid var(--pri);outline-offset:1px}
h1,h2,h3,h4,h5{font-weight:600}
.app{min-height:100vh}
.sp{flex:1}
.sub{color:var(--mut);font-weight:400;font-size:11.5px}
.hint{color:var(--mut);font-size:12.5px;margin:6px 0}
.hint.small{font-size:12px}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
.empty{color:var(--mut);padding:14px;text-align:center}
.empty.big{background:#fff;border:1px dashed var(--line);border-radius:12px;padding:36px;display:grid;gap:12px;justify-items:center}

/* ---- controlli ---- */
.btn{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:1px solid var(--line);background:#fff;border-radius:8px;font-weight:500;font-size:13px;white-space:nowrap;line-height:1.2}
.btn:hover:not(:disabled){background:#f4f7f9}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.sm{padding:4px 9px;font-size:12px;border-radius:7px}
.btn.primary{background:var(--pri);border-color:var(--pri);color:#fff}
.btn.primary:hover:not(:disabled){background:var(--pri-d)}
.btn.ghost{border-color:transparent;background:transparent}
.btn.danger{color:var(--bad)}
.iconbtn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border:0;background:transparent;border-radius:7px;color:var(--mut);flex:none}
.iconbtn:hover:not(:disabled){background:var(--line2);color:var(--ink)}
.iconbtn.has{color:var(--pri)}
.iconbtn:disabled{opacity:.35;cursor:not-allowed}
.dot{position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:var(--pri)}
.dot.coach{background:var(--coach)}
.link{background:none;border:0;padding:0;color:var(--pri);text-decoration:underline;font-size:inherit}
.linkbtn{background:none;border:0;padding:0;color:var(--pri-d);font-weight:600;font-size:11px;text-decoration:underline}
.inp{width:100%;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:#fff}
.inp:focus{border-color:var(--pri);outline:none;box-shadow:0 0 0 3px rgba(15,118,110,.15)}
textarea.inp{resize:vertical;line-height:1.4}
.sel{padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:#fff;max-width:100%}
.sel.mini{padding:2px 4px;font-size:12px}
.fld{display:grid;gap:4px}
.fld>span{font-size:12px;color:var(--mut);font-weight:500}
.chk{display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer}
.chk input{accent-color:var(--pri)}
.chk-list{display:grid;gap:6px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;background:#eef2f5;padding:2px;gap:2px}
.seg button{border:0;background:transparent;padding:5px 12px;border-radius:7px;font-size:13px;font-weight:500;color:var(--mut)}
.seg button.on{background:#fff;color:var(--pri-d);box-shadow:var(--shadow)}
.seg.sm button{padding:3px 9px;font-size:12px}
.cell{position:relative;display:inline-block}
.cell input{width:100%;padding:5px 4px;text-align:center;border:1px solid transparent;border-radius:7px;background:#f1f4f7;font-weight:500}
.cell input:hover{border-color:var(--line)}
.cell input:focus{background:#fff;border-color:var(--pri);outline:none;box-shadow:0 0 0 3px rgba(15,118,110,.15)}
.cell.ov input{background:var(--ov-l);border-color:#f3c79b}
.cell.bad input{border-color:var(--bad);background:var(--bad-l)}
.ovdot{position:absolute;top:-5px;right:-5px;width:13px;height:13px;border-radius:50%;background:var(--ov);border:2px solid #fff;padding:0}
.chip{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:500;background:var(--line2);color:var(--mut);border:1px solid transparent;white-space:nowrap;line-height:1.5}
.chip.muscle{background:#e8f3f1;color:#0b5c56}
.chip.auto{background:#eef2ff;color:#3730a3}
.chip.var{background:#fdf0f7;color:#9d174d}
.chip.ovc{background:var(--ov-l);color:#9a4a07}
.chip.uni{background:#eaf6fd;color:#075985}
.chip.spec{background:#fdf6c8;color:#854d0e}
button.chip.sel{background:#fff;border-color:var(--line);color:var(--ink);font-size:12px;padding:2px 10px}
button.chip.sel.on{background:var(--pri);color:#fff;border-color:var(--pri)}
button.chip.toggle{background:#fff;border-color:var(--line);color:var(--coach);padding:2px 10px}
button.chip.toggle.on{background:var(--pri-l);color:var(--pri-d);border-color:#a8d8d3}
.chips{display:inline-flex;gap:4px;flex-wrap:wrap;align-items:center}
.menu-wrap{position:relative;display:inline-block}
.split{display:inline-flex;align-items:stretch}
.split>.btn{border-top-right-radius:0;border-bottom-right-radius:0}
.split .split-arrow{border-top-left-radius:0;border-bottom-left-radius:0;padding-left:7px;padding-right:7px;border-left:1px solid rgba(255,255,255,.35);height:100%}
.split .menu-wrap{display:flex}
.menu{position:absolute;z-index:60;top:calc(100% + 4px);min-width:230px;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 10px 30px rgba(16,24,40,.16);padding:5px}
.menu.right{right:0}.menu.left{left:0}
.mi{display:flex;align-items:center;gap:9px;width:100%;padding:7px 10px;border:0;background:none;border-radius:7px;text-align:left;font-size:13px}
.mi:hover:not(:disabled){background:var(--line2)}
.mi:disabled{opacity:.4;cursor:not-allowed}
.mi.danger{color:var(--bad)}
.msep{height:1px;background:var(--line2);margin:4px 2px}
.modal-back{position:fixed;inset:0;z-index:100;background:rgba(15,23,32,.45);display:flex;align-items:flex-start;justify-content:center;padding:6vh 16px;overflow:auto}
.modal{background:#fff;border-radius:14px;width:min(520px,100%);box-shadow:0 20px 60px rgba(16,24,40,.3)}
.modal.wide{width:min(880px,100%)}
.modal-h{display:flex;align-items:center;justify-content:space-between;padding:12px 16px 12px 18px;border-bottom:1px solid var(--line2)}
.modal-h h3{margin:0;font-size:16px}
.modal-b{padding:16px 18px;max-height:68vh;overflow:auto}
.modal-b p{margin:0 0 8px}
.modal-f{display:flex;gap:8px;justify-content:flex-end;padding:12px 18px;border-top:1px solid var(--line2)}
.toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#18222d;color:#fff;padding:10px 16px;border-radius:10px;z-index:200;font-size:13px;box-shadow:0 10px 30px rgba(16,24,40,.3);max-width:90vw}
.callout{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-radius:9px;font-size:12.5px;margin:8px 0}
.callout svg{flex:none;margin-top:2px}
.callout.info{background:#eef5ff;color:#1e429f}
.callout.warn{background:var(--warn-l);color:#7c4a03}
.callout.ok{background:var(--ok-l);color:#14532d}
.callout.wide{margin:0 0 14px}

/* ---- barra superiore ---- */
.topbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:10px;padding:9px 18px;background:#fff;border-bottom:1px solid var(--line);flex-wrap:wrap}
.tb-proto{font-size:12px;color:var(--mut);background:var(--line2);border-radius:999px;padding:3px 10px}
.saved{font-size:12px;color:var(--mut)}
.saved.draft{background:#fef3c7;color:#92400e;border-radius:999px;padding:2px 9px;font-weight:600}
.layout{display:grid;grid-template-columns:minmax(0,1fr) 370px;gap:18px;padding:14px 18px 40px;max-width:1720px;margin:0 auto;align-items:start}
.side{position:sticky;top:64px;max-height:calc(100vh - 78px);overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow)}

/* ---- editor ---- */
.editor-main{min-width:0}
.weekbar{position:sticky;top:56px;z-index:20;display:flex;gap:6px;background:var(--bg);padding:6px 0 10px;overflow-x:auto}
.wk{display:flex;flex-direction:column;align-items:flex-start;padding:6px 12px;border:1px solid var(--line);background:#fff;border-radius:10px;min-width:84px;flex:none}
.wk b{font-size:13px}.wk small{font-size:11px;color:var(--mut)}
.wk.on{background:var(--pri);color:#fff;border-color:var(--pri)}
.wk.on small{color:#cdeeea}
.wk.dl:not(.on){background:#f3f0fb}
.wk.map{margin-right:6px}
.wk.map b{display:inline-flex;gap:5px;align-items:center}
.weeknote{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:10px}
.weeknote label{display:block;font-size:12px;margin-bottom:4px;color:var(--mut)}
.sessnav{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
.pill{border:1px solid var(--line);background:#fff;border-radius:999px;padding:3px 11px;font-size:12px}
.pill:hover{border-color:var(--pri);color:var(--pri-d)}
.pill.add{color:var(--pri-d);border-style:dashed}
.hibar{background:#fff7e8;border:1px solid #f2d9a6;border-radius:8px;padding:6px 10px;margin-bottom:10px;font-size:12.5px}
.sess{background:#fff;border:1px solid var(--line);border-radius:12px;margin-bottom:14px;box-shadow:var(--shadow);scroll-margin-top:120px}
.sess-h{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--line2);flex-wrap:wrap;background:#fbfcfd;border-radius:12px 12px 0 0}
.sess-name{font-weight:700;letter-spacing:.02em;width:210px;border-color:transparent;background:transparent}
.sess-name:hover{border-color:var(--line)}
.sess-title{font-weight:700}
.stat{display:inline-flex;gap:5px;align-items:center;font-size:12px;color:var(--mut);white-space:nowrap}
.sess-b{padding:4px 8px 10px}
.thead,.row-main{display:grid;grid-template-columns:22px 22px minmax(190px,1fr) 52px 86px 92px 92px 76px 66px;gap:6px;align-items:center}
.thead{font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);padding:5px 2px;border-bottom:1px solid var(--line2)}
.thead span{text-align:center}.thead .c-name{text-align:left}
.row{border-bottom:1px solid var(--line2);padding:6px 2px;border-radius:8px}
.row:last-child{border-bottom:0}
.row.hl{background:#fff9e6}
.row.dim{opacity:.38}
.row.open{background:#fafbfc}
.row.in-group{padding-left:8px}
.c-lab{font-weight:600;color:var(--mut);text-align:center}
.c-sets,.c-reps,.c-rest,.c-rir{display:flex;justify-content:center}
.c-act{display:flex;justify-content:flex-end}
.dash{color:#aab4bf}
.nm{background:none;border:0;padding:2px 0;text-align:left;font-weight:600;font-size:13.5px}
.nm:hover{color:var(--pri)}
.nm.empty{color:var(--ov);font-style:italic}
.meta{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin-top:2px}
.rolesel{font-size:11px;padding:1px 4px;border:1px solid var(--line);border-radius:6px;background:#fff;max-width:180px;color:var(--mut)}
.grip{display:inline-flex;cursor:grab;color:#a2adb9}
.grip:active{cursor:grabbing}
.dz-idle{height:0}
.dz{height:30px;border:2px dashed #9fd3cd;background:#f0faf8;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--pri-d);margin:2px 0}
.dz.over{background:#d7f0ec;border-color:var(--pri)}
.group{border:1.5px solid #cfe6e3;background:#f7fcfb;border-radius:10px;margin:6px 0;padding:4px 6px}
.group-h{display:flex;align-items:center;gap:10px;padding:4px 2px;flex-wrap:wrap}
.gk{font-size:13px;color:var(--pri-d)}
.inl{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--mut)}
.textblock{border:1px dashed #d8c9a3;background:#fffbf1;border-radius:10px;padding:8px 10px;margin:6px 0;display:grid;gap:6px}
.tb-h{display:flex;gap:8px;align-items:center}
.tb-title{font-weight:600;flex:1}
.notes{padding:8px 10px 10px 54px;display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.sess-notes{padding:10px}
.nfield label{display:block;font-size:12px;font-weight:500;margin-bottom:3px}
.nfield.coach label{color:var(--coach)}
.nfield.coach .inp{background:var(--coach-l);border-color:#dccffa}
.autos{grid-column:1/-1;display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px}
.mx-scroll{overflow-x:auto;padding:0 8px 8px}
.mx{border-collapse:collapse;width:100%;font-size:12px}
.mx th,.mx td{border-bottom:1px solid var(--line2);padding:5px 7px;text-align:center;white-space:nowrap}
.mx th{font-size:11px;color:var(--mut);background:#fbfcfd;font-weight:600}
.mx.prof th:first-child{text-align:left}
.mx.prof td{padding:4px}

/* ---- pannelli laterali ---- */
.panel{padding:12px 14px 16px}
.ph{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap}
.ph h4{margin:0;font-size:14px}
.ph h4 small{color:var(--mut);font-weight:400;margin-left:6px;font-size:12px}
.panel h5{margin:12px 0 6px;font-size:11.5px;text-transform:uppercase;letter-spacing:.07em;color:var(--mut)}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}
.kpis div{background:var(--line2);border-radius:9px;padding:8px;text-align:center}
.kpis b{display:block;font-size:18px}
.kpis span{font-size:11px;color:var(--mut)}
.vlist{list-style:none;margin:6px 0 12px;padding:0}
.vrow{display:grid;grid-template-columns:92px 1fr 34px 26px 54px;gap:8px;align-items:center;width:100%;padding:4px 6px;border:0;background:none;border-radius:7px;text-align:left}
.vrow:hover{background:var(--line2)}
.vrow.sel{background:#fff7e8;outline:1px solid #f2d9a6}
.vl{font-size:12.5px}
.vbar{position:relative;height:12px;background:var(--line2);border-radius:6px;overflow:hidden}
.band{position:absolute;top:0;bottom:0;background:rgba(15,118,110,.2);border-left:1px solid rgba(15,118,110,.55);border-right:1px solid rgba(15,118,110,.55)}
.fill{position:absolute;left:0;top:3px;height:6px;border-radius:3px;background:#94a3b8}
.fill.ok{background:var(--ok)}.fill.low{background:#d97706}.fill.zero{background:#94a3b8}.fill.high{background:var(--bad)}
.vn{font-weight:600;font-size:12.5px;text-align:right}
.vf{font-size:11px;color:var(--mut);text-align:right}
.vs{font-size:11px;text-align:right}
.vs.ok{color:var(--ok)}.vs.low{color:var(--warn)}.vs.zero{color:var(--mut)}.vs.high{color:var(--bad)}
.spark{display:flex;align-items:stretch;gap:6px;height:104px}
.sb{flex:1;display:flex;flex-direction:column;align-items:center;min-width:0}
.sbar{flex:1;display:flex;align-items:flex-end;width:100%}
.sbar i{display:block;width:100%;background:#a8d8d3;border-radius:4px 4px 0 0;min-height:2px}
.sb.on .sbar i{background:var(--pri)}
.sb.dl .sbar i{background:#c9b8f0}
.sb span{font-size:10.5px;color:var(--mut)}
.sb em{font-size:10.5px;font-style:normal;font-weight:600}
.psec{border-top:1px solid var(--line2);padding-top:6px;margin-top:10px}
.field{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;padding:4px 0}
.field.stack{grid-template-columns:minmax(0,1fr);gap:4px}
.field.stack .sel{width:100%}
.fl label{display:block;font-weight:500;font-size:13px}
.tlist{list-style:none;margin:6px 0;padding:0;display:grid;gap:4px}
.tlist li{display:flex;justify-content:space-between;align-items:center;gap:8px}
.tin{display:inline-flex;gap:4px;align-items:center}
.spec{display:grid;gap:6px}
.specrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.specrow b{width:28px;font-size:12px}
.prof-top{display:flex;gap:8px;align-items:center;margin:8px 0;flex-wrap:wrap}
.prof-name{flex:1;min-width:160px;width:auto}
.btn-col{display:grid;gap:8px;grid-template-columns:minmax(0,1fr)}
.btn-col .btn{white-space:normal;text-align:left}
.btn-col .btn.primary{justify-content:center}
.inl-row{min-width:0}
.inl-row .btn{flex:none}
.inl-row{display:flex;gap:6px}
.inl-row .sel{flex:1;min-width:0}


/* ---- database esercizi (come il database alimenti) ---- */
.fm{display:grid;grid-template-columns:minmax(0,310px) minmax(0,1fr);gap:18px;min-height:480px}
.fm-l,.fm-r{min-width:0}
.fm-l{display:grid;gap:8px;align-content:start}
.fm-search{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:9px;padding:0 8px;background:#fff;color:var(--mut)}
.fm-search input{flex:1 1 0;border:0;height:34px;background:transparent;min-width:0;width:100%}
.fm-search input:focus{outline:0}
.fm-search select{flex:0 0 auto;max-width:112px;border:0;background:transparent;font-size:12px;text-overflow:ellipsis}
.btn.wide{width:100%;justify-content:center}
.fm-io{display:flex;gap:6px;flex-wrap:wrap}
label.btn{cursor:pointer}
.fm-dirty{margin:0;font-size:12.5px;color:var(--warn);display:flex;gap:6px;align-items:flex-start}
.fm-dirty svg{margin-top:2px;flex:none}
.fm-ok{margin:0;font-size:12.5px;color:var(--mut)}
.fm-msg{margin:0;font-size:12.5px;color:var(--pri-d)}
.fm-list{list-style:none;margin:0;padding:0;max-height:380px;overflow:auto;display:grid;gap:1px}
.fm-list button{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;border:0;background:transparent;padding:6px 8px;border-radius:7px}
.fm-it{flex:1;min-width:0;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.fm-list button:hover{background:var(--line2)}
.fm-list button.on{background:var(--pri-l)}
.fm-list button.hid{opacity:.55}
.fm-list small{color:var(--mut);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px}
.fm-list em{font-style:normal;color:var(--mut);font-size:11px}
.fm-list .more{color:var(--mut);font-size:12px;padding:6px 8px}
.fm-hid{font-size:12px;color:var(--mut)}
.fm-count{margin:0;font-size:11.5px;color:var(--mut)}
.fm-ed{display:grid;gap:12px;align-content:start}
.fm-ed h4{margin:6px 0 0;font-size:11.5px;text-transform:uppercase;letter-spacing:.07em;color:var(--mut)}
.fm-ed h4 small{text-transform:none;letter-spacing:0;font-weight:400;margin-left:6px}
.fm-foot{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--line2);padding-top:10px;margin-top:4px}
.empty-hint{border:1px dashed var(--line);border-radius:12px;padding:18px;color:var(--mut);text-align:center}
.sec-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.sec-row h2{margin:0}
.known{margin-bottom:10px;max-width:340px}
@media (max-width:760px){.fm{grid-template-columns:1fr}.grid2{grid-template-columns:1fr}}
/* ---- selettore esercizi ---- */
.psearch{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:2px 10px;color:var(--mut)}
.psearch .inp{border:0;box-shadow:none !important}
.cats{margin:10px 0}
.scope{display:grid;gap:4px;margin:6px 0 10px;padding:8px 10px;background:var(--line2);border-radius:9px}
.plist{list-style:none;margin:0;padding:0;max-height:44vh;overflow:auto;border:1px solid var(--line2);border-radius:10px}
.plist li{display:flex;align-items:center;border-bottom:1px solid var(--line2)}
.plist li.cur{background:var(--pri-l)}
.pitem{flex:1;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;text-align:left;border:0;background:none;padding:8px 10px}
.pitem:hover{background:var(--line2)}
.alias{color:var(--mut);font-size:12px}
.pfoot{margin-top:10px}
.exform{display:grid;gap:12px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.form-actions{display:flex;justify-content:flex-end;gap:8px}

/* ---- home ---- */
.home{max-width:1180px;margin:0 auto;padding:26px 20px 60px}
.home-h{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px;flex-wrap:wrap}
.home>section:not(.card){margin-bottom:18px}
.home-h h1{margin:0;font-size:26px}
.home-h p{margin:4px 0 0;color:var(--mut)}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:16px;box-shadow:var(--shadow)}
.card h2,.sec-h{margin:0 0 12px;font-size:15px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.card h2 small,.sec-h small{font-weight:400;color:var(--mut);font-size:12px}
.stepn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:var(--pri);color:#fff;font-size:12px;font-weight:600;flex:none}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.pcard{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px;box-shadow:var(--shadow);text-align:left}
.pc-d{margin:0;color:var(--mut);font-size:12.5px}
.pc-s{display:flex;gap:4px;flex-wrap:wrap}
.pc-m{font-size:12px;color:var(--mut)}
.pcard.add{border:2px dashed #b8c6d1;background:transparent;box-shadow:none;align-items:center;justify-content:center;color:var(--mut);min-height:180px;text-align:center}
.pcard.add:hover{border-color:var(--pri);color:var(--pri-d)}
.pcard.add span{font-size:12px}
.folders{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}
.folder{border:1px solid var(--line);border-radius:12px;padding:10px 12px}
.fo-h{display:flex;gap:8px;align-items:center;margin-bottom:6px}
.folder ul{list-style:none;margin:0;padding:0}
.folder li{display:flex;gap:6px;align-items:center;border-top:1px solid var(--line2);padding:4px 0}
.fo-open{flex:1;display:flex;flex-direction:column;align-items:flex-start;border:0;background:none;padding:2px 4px;text-align:left}
.fo-open b{font-size:13px}
.fo-open span{font-size:12px;color:var(--mut)}
.fo-open:hover b{color:var(--pri)}
.boundary{padding:40px;max-width:560px;margin:0 auto}

/* ---- vista cliente ---- */
.client-wrap{display:grid;grid-template-columns:320px minmax(0,1fr);gap:18px;padding:14px 18px 40px;max-width:1500px;margin:0 auto;align-items:start}
.client-opts{position:sticky;top:64px;max-height:calc(100vh - 80px);overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow)}
.client-prev{min-width:0}

/* ---- immagini degli esercizi ---- */
.xthumb{flex:none;display:block;border-radius:8px;object-fit:contain;background:#fff;border:1px solid var(--line2)}
.xthumb.ph{background:transparent;border-style:dashed;border-color:var(--line)}
.xthumb.ph.bad{display:flex;align-items:center;justify-content:center;color:var(--bad);font-weight:700;width:40px;height:40px}
.xthumb-btn{flex:none;display:block;padding:0;border:0;background:none;border-radius:8px;cursor:zoom-in}
.xthumb-btn:hover .xthumb{border-color:var(--pri)}
.xbig{display:flex;justify-content:center}
.xbig img{width:min(100%,380px);border-radius:10px;border:1px solid var(--line2);background:#fff}
.xbig{flex-direction:column;align-items:center;gap:6px}
.xbig-seq{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;width:100%}
.xbig-seq figure{margin:0;flex:1 1 0;min-width:120px;max-width:240px;text-align:center}
.xbig-seq img{width:100%;aspect-ratio:1;object-fit:contain}
.xbig-seq figcaption{font-size:12px;color:var(--mut,#6b7785);margin-top:3px}
.xbig-cr{margin:0;font-size:11px;color:var(--mut,#6b7785)}
.nm-wrap{display:flex;gap:10px;align-items:flex-start}
.nm-body{min-width:0;flex:1}
.pitem .xthumb{margin-right:2px}
.fm-img{display:grid;gap:7px;padding:9px 10px;border:1px solid var(--line);border-radius:10px;background:#fbfcfd}
.fm-img .fm-io .btn{flex:1 1 auto;justify-content:center}
.fm-img.warn{display:flex;gap:8px;align-items:flex-start;background:var(--warn-l);border-color:#f0d9a8;color:#7c4a03;font-size:12.5px}
.fm-img-h{display:flex;align-items:center;gap:7px;font-size:13px}
.fm-img-h .sub{margin-left:auto}
.fm-sw{font-size:12.5px;align-items:flex-start}
.fm-sw input{margin-top:3px}
.fm-img-ask{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.fm-img-note{margin:0;font-size:11.5px;color:var(--mut);line-height:1.4}
.fm-img-note.warn{color:var(--warn)}
.xi-ed{display:flex;gap:14px;align-items:center;padding:10px;border:1px solid var(--line2);border-radius:10px;background:#fbfcfd}
.xi-prev{flex:none;width:112px;height:112px;border-radius:10px;border:1px dashed var(--line);background:#fff;display:flex;align-items:center;justify-content:center;color:#a2adb9;overflow:hidden}
.xi-prev img{width:100%;height:100%;object-fit:contain}
.xi-side{display:grid;gap:6px;min-width:0}
.xi-btns{display:flex;gap:6px;flex-wrap:wrap}
.xi-err{color:var(--bad);font-size:12px}
.btn.dis{opacity:.5;pointer-events:none}
.xi-flt{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
.xi-list{list-style:none;margin:0 0 10px;padding:0;border:1px solid var(--line2);border-radius:10px}
.xi-list li{display:flex;align-items:center;gap:10px;padding:7px 10px;border-bottom:1px solid var(--line2)}
.xi-list li:last-child{border-bottom:0}
.xi-list li.off{opacity:.55}
.xi-list li.more{justify-content:center;color:var(--mut);font-size:12.5px}
.xi-names{min-width:0;flex:1;display:grid;gap:2px}
.xi-file{font-size:11.5px;color:var(--mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xi-to{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px}
.xi-sum{margin-right:auto;font-size:12.5px;color:var(--mut);align-self:center}
.chip.ok{background:var(--ok-l);color:var(--ok)}
.chip.warn{background:var(--warn-l);color:var(--warn)}
.chip.mut{background:var(--line2);color:var(--mut)}
/* ---- valori scritti a mano per tutte le settimane (puntino verde) ---- */
.cell.fx input{background:#e9f7ef;border-color:#b5dfc6}
.ovdot.fxdot{background:var(--ok)}
.chip.type{background:#f1f5f9;color:#475569}
.row.wkmode .row-main,.thead.wkmode{grid-template-columns:22px minmax(190px,1fr) 52px 86px 92px 92px 76px 66px}
.textblock.ro{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;background:#fbf7ec}
.wkhint{margin:0 0 10px;padding:8px 12px;background:#fff7ed;border:1px solid #f6d9b8;border-radius:10px;font-size:12.5px;color:#7c4a03}

/* ---- passi 1 e 2: pagine come un documento, come nella dieta ---- */
.doc-page{max-width:1000px}
.docmeta{margin:0 0 14px}
.docmeta .from{display:block;color:var(--mut);font-size:12px;margin:0 0 2px}
.pat{display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap;margin-top:6px}
.pat>label{display:flex;flex-direction:column;font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.06em;gap:2px}
.pat input,.pat .inp{height:32px;padding:0 9px;border:1px solid var(--line);border-radius:7px;background:#fff;font-size:14px;text-transform:none;letter-spacing:0;color:var(--ink);min-width:200px}
.pat .pat2{display:flex;gap:6px}
.pat .pat2 .inp{min-width:0;width:150px}
.pat input.ro{background:var(--line2)}
.pat input[type=date]{min-width:150px;width:auto}
.section{margin-top:22px}
.gp{background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);margin-top:16px}
.gp-h{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border:0;background:none;text-align:left;border-radius:12px}
.gp-h:hover{background:#fbfcfd}
.gp-t{display:grid;gap:2px;flex:1;min-width:0}
.gp-t h2{margin:0;font-size:18px;font-weight:600}
.gp-s{font-size:12px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:42%}
.gp-b{padding:4px 14px 14px;border-top:1px solid var(--line2)}
.prog-b{display:grid;gap:10px}
.prog-top{display:flex;flex-wrap:wrap;gap:12px 22px;align-items:flex-end;padding-top:8px}
.prog-f{display:grid;gap:4px}
.prog-f .lbl{font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--mut)}
.prog-f .inp[type=date]{height:34px}
.dur{display:inline-flex;gap:4px;align-items:center}
.dur .dur-n{width:58px;height:32px;padding:4px 6px;text-align:center}
.dur .dur-u{height:32px;padding:2px 6px;font-size:13px}
.dur.own .dur-n,.dur.own .dur-u{border-color:#9fd3cb;background:#f4fbfa}
.prog-list{display:grid;border:1px solid var(--line2);border-radius:10px;overflow:hidden}
.prog-r{display:grid;grid-template-columns:32px minmax(120px,1fr) 176px 226px 118px 64px 34px;gap:10px;align-items:center;padding:6px 10px;border-top:1px solid var(--line2)}
.prog-r:first-child{border-top:0}
.prog-r.dl{background:#f7f5fd}
.prog-r.now{background:#f1f8f7}
.prog-k{width:26px;height:26px;border-radius:50%;background:#e6f3f1;color:var(--pri);font-weight:700;font-size:13px;display:inline-flex;align-items:center;justify-content:center}
.prog-r.dl .prog-k{background:#ece8fb;color:#6b5bb8}
.prog-name.inp{height:32px}
.prog-d{font-size:12.5px;color:var(--mut);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.prog-now{font-size:11px;font-weight:600;color:#fff;background:var(--pri);border-radius:20px;padding:1px 8px}
.prog-dur1,.ph-dur1{font-size:13px;color:var(--mut)}
.prog-x{display:flex;justify-content:flex-end}
.sent-chip{display:inline-flex;align-items:center;gap:4px;border:1px dashed #c3ced6;background:#fff;color:var(--mut);border-radius:20px;padding:3px 10px;font-size:12px;cursor:pointer;white-space:nowrap}
.sent-chip:hover{border-color:var(--pri);color:var(--pri)}
.sent-chip.on{border-style:solid;border-color:#9fd3cb;background:#eaf6f4;color:#0f6b62;font-weight:600}
.sent-chip.sm{padding:2px 8px;font-size:11.5px}
.prog-pr{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:9px 12px;margin-top:8px;border-radius:10px;background:#eaf6f4;color:#0f514b;font-size:13.5px}
.prog-pr.done{background:#f2f4f6;color:var(--ink)}
.prog-pr .btn{margin-left:auto}
.ph-head .ph-back{margin-right:2px}
.prog-open{white-space:nowrap}
.prog-add{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.prog-add .prog-pdf{margin-left:auto;font-size:13px}
@media(max-width:720px){.prog-r{grid-template-columns:28px minmax(0,1fr) auto 34px;grid-template-areas:"k n n x" "k u u u" "k d d d" "k s o o"}.prog-r>.prog-k{grid-area:k}.prog-r>.prog-name{grid-area:n}.prog-r>.dur,.prog-r>.prog-dur1{grid-area:u}.prog-r>.prog-d{grid-area:d}.prog-r>.prog-x{grid-area:x}.prog-r>.prog-s{grid-area:s}.prog-r>.prog-open{grid-area:o;justify-self:end}.prog-add .prog-pdf{margin-left:0}}
.ph-head{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin:4px 0 8px;padding:10px 12px;background:#fff;border:1px solid var(--line);border-radius:12px}
.ph-head.dl{background:#faf8ff}
.ph-head .ph-name.inp{font-size:17px;font-weight:700;height:36px;max-width:280px;border-color:transparent;background:transparent}
.ph-head .ph-name.inp:hover{border-color:var(--line2)}
.ph-head .ph-name.inp:focus{background:#fff;border-color:var(--pri)}
.ph-head .ph-dates{font-size:13px;color:var(--mut)}
.ph-head .sp{flex:1}
.weekbar .wk.add{border-style:dashed;color:var(--pri)}
.logwk{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--mut)}
.logwk .sel.mini{height:30px}
.gp-b .psec:first-child{border-top:0}
/* parte generale impaginata come la dieta: titoli in grassetto e riquadri di testo bianchi che si allungano con il testo */
.inp.grow{resize:none;overflow:hidden;line-height:1.5}
.gp-b.dietlike{padding:6px 12px 14px}
.gp-b.dietlike .psec{border-top:0;margin-top:16px;padding-top:0}
.gp-b.dietlike .psec>h5{font-size:15px;font-weight:700;color:var(--ink);margin:0 0 8px;padding:0 2px;text-transform:none;letter-spacing:0}
.gp-b.dietlike .nfield .inp{background:#fff}
.gp-b.dietlike .btn.sm{background:none;border-color:transparent;color:var(--pri)}
.gp-b.dietlike .btn.sm:hover{background:#eef6f5}
.gen{display:grid;gap:0}
.gen-top{display:flex;gap:4px;align-items:center;margin:0 0 6px}
.gen-top h5{margin:0!important;flex:1;font-size:15px;font-weight:700;color:var(--ink);padding:0 2px;text-transform:none;letter-spacing:0}
.gb{display:flex;align-items:flex-start;gap:4px;border-radius:8px;padding:1px 2px}
.gb:hover,.gb:focus-within{background:#f7f9fa}
.gb-fold{flex:none;width:24px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:0;background:none;color:var(--mut);border-radius:6px;padding:0}
.gb-fold:hover{background:#e9eef1;color:var(--ink)}
.gb-fold.sp{pointer-events:none}
.gb-main{flex:1;min-width:0;display:grid}
.gb .gb-in{border:1px solid transparent;background:transparent;box-shadow:none;padding:4px 6px;border-radius:6px;width:100%;resize:none;line-height:1.45;font:inherit;color:var(--ink)}
.gb .gb-in:hover{border-color:var(--line2)}
.gb .gb-in:focus{background:#fff;border-color:var(--pri);outline:none}
.gb.k-h2{margin-top:12px}
.gb.k-h2:first-of-type{margin-top:0}
.gb .t-h2{font-size:16.5px;font-weight:700}
.gb.k-h3{margin-top:4px}
.gb .t-h3{font-size:14px;font-weight:600}
.gb .t-p,.gb .t-ul{font-size:13.5px;color:#33414e}
.gb .t-ul{border-left:2px dotted #b9c6cf;border-radius:0 6px 6px 0;padding-left:10px}
.gb .t-note{background:#f1f7f6;border-left:3px solid var(--pri);border-radius:6px;font-size:13.5px}
.gb.folded .gb-in{color:var(--ink)}
.gb-more{font-size:11.5px;color:var(--mut);padding:0 7px 4px}
.gb-priv{font-size:11.5px;color:#8a6d1f;padding:0 7px 4px;display:inline-flex;gap:4px;align-items:center}
.gb.is-hidden .gb-in{color:var(--mut);text-decoration:none;opacity:.75}
.gb-tools{flex:none;display:flex;align-items:center;gap:0;opacity:0;transition:opacity .12s;padding-top:1px}
.gb:hover .gb-tools,.gb:focus-within .gb-tools{opacity:1}
.gb-tools .iconbtn{width:26px;height:28px}
.gb-tools .iconbtn.on{color:#8a6d1f}
.gb-kind{font-size:12px;padding:3px 4px;margin-right:2px}
.gb .gb-pb{flex:1;display:flex;align-items:center;gap:6px;font-size:12px;color:var(--mut);padding:8px 6px;border-top:1px dashed var(--line2);margin-top:6px}
.gen-add{display:flex;flex-wrap:wrap;gap:2px;margin-top:8px;padding-top:8px;border-top:1px dashed var(--line2)}
@media (hover:none){.gb-tools{opacity:1}}
.proto-banner{display:flex;gap:6px 12px;align-items:baseline;flex-wrap:wrap;padding:9px 18px;background:#fff7e8;border-bottom:1px solid #f2d9a6;font-size:13px}
.proto-banner span{color:#7c4a03}

/* ---- colonna laterale: sezioni sempre visibili, niente schede ---- */
.side-sec{padding:12px 14px 14px;border-bottom:1px solid var(--line2)}
.side-sec:last-child{border-bottom:0}
.side-sec h4{margin:0 0 4px;font-size:14px}
.side-sec h4 small{color:var(--mut);font-weight:400;margin-left:6px;font-size:12px}
.side-sec h5{margin:12px 0 6px;font-size:11.5px;text-transform:uppercase;letter-spacing:.07em;color:var(--mut)}
.side-sec .ph{margin-bottom:4px}
.side-sec .psec:first-child{border-top:0;margin-top:4px}
.imp-sec{background:#fffcf3}
.imp-sec.filled{background:#fff6dd}
.imp-sec h4{display:flex;align-items:center;gap:6px;color:#7c4a03}
.imp-sec .inp{background:#fff;width:100%;box-sizing:border-box}
.imp-sec .hint{margin:6px 0 0}

/* ---- pagina di scelta del protocollo (come nella dieta) ---- */
ul.pgrid{list-style:none;margin:0;padding:0}
.pc-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.pc-name{font-size:15px;font-weight:600;cursor:text;display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}
.pc-name:hover{color:var(--pri-d)}
.pc-ren{width:100%;font:inherit;font-size:15px;font-weight:600;padding:2px 6px;border:1px solid var(--pri);border-radius:7px}
.pc-act{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:auto;padding-top:6px}
.pc-ask{font-size:12px;color:var(--bad)}
.pc-v{margin-top:2px}
.pcard[draggable=true]{cursor:grab}
.pcard.padd{border:2px dashed #b8c6d1;background:transparent;box-shadow:none;justify-content:flex-start}
.pcard.padd .pc-act{margin-top:4px;padding-top:0}
.pcard.padd .pc-name{cursor:default}
.pcard.add{padding:0}
.pcard.add>button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;height:100%;min-height:180px;border:0;background:none;color:inherit;padding:14px}
.proto-io{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.home-search{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:9px;padding:0 10px;background:#fff;color:var(--mut)}
.home-search input{border:0;height:34px;background:transparent;min-width:190px}
.home-search input:focus{outline:0}
.home-actions{display:flex;gap:8px;flex-wrap:wrap}
.home-empty{margin:10px 0}
/* rosso delle modifiche rispetto alla scheda di partenza */
.chgw.chg{box-shadow:inset 3px 0 0 #c62828;border-radius:4px}
.chgw.chg .nm,.chgw.chg .gk,.chgw.chg .cell input,.chgw.chg .tb-title,.chgw.chg .textblock b{color:#c62828}
.chg-legend{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12.5px;color:var(--mut);margin:0 0 10px}
.chg-legend b{color:#c62828}
.setup-det{background:#fff;border:1px solid var(--line);border-radius:14px;padding:11px 16px;margin-bottom:16px;box-shadow:var(--shadow)}
.setup-det summary{cursor:pointer;font-weight:600;font-size:14px;display:flex;align-items:center;gap:10px;list-style:none}
.setup-det summary::-webkit-details-marker{display:none}
.setup-det summary::before{content:'';flex:none;width:7px;height:7px;border-right:2px solid var(--mut);border-bottom:2px solid var(--mut);transform:rotate(-45deg);transition:transform .15s;margin:0 2px}
.setup-det[open] summary::before{transform:rotate(45deg)}
.setup-det .sd-t{flex:none}
.setup-det .sd-line{flex:1 1 auto;min-width:0;font-weight:400;color:var(--mut);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.setup-det summary .btn{flex:none;margin-left:auto}
.setup-det .af{margin-top:14px;padding-top:14px;border-top:1px solid var(--line2)}
.setup-det .sd-foot{margin:10px 0 0}
.af{display:grid;gap:14px}
.af-row{display:grid;gap:12px 16px;align-items:start}
.af-row.c3{grid-template-columns:repeat(3,minmax(0,1fr))}
.af-row.c4{grid-template-columns:repeat(4,minmax(0,1fr))}
.af .fld>span small{font-weight:400;color:var(--mut)}
.af .seg{display:flex;width:100%}
.af .seg button{flex:1 1 0;white-space:nowrap}
.af .sel{height:36px}
.af-line{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}
.af-line .seg{width:auto;flex:none}
.af .seg button.on{background:var(--pri-l);color:var(--pri-d);box-shadow:inset 0 0 0 1px var(--pri)}
.af .seg button{min-height:30px}
@media(max-width:900px){.af-row.c3,.af-row.c4{grid-template-columns:1fr 1fr}}
@media(max-width:560px){.af-row.c3,.af-row.c4{grid-template-columns:1fr}}
.setup-det summary small{font-weight:400;color:var(--mut);margin-left:6px}

/* ---- adattamento a schermi stretti ---- */
@media (max-width:1100px){
  .layout{grid-template-columns:1fr}
  .side{position:static;max-height:none}
  .client-wrap{grid-template-columns:1fr}
  .client-opts{position:static;max-height:none}
  .weekbar{top:0}
}
.sess-b{padding:2px 8px 8px}
/* sedute compatte, come una tabella (1/12/2026): una riga per esercizio, celle accostate come in un foglio di calcolo */
.thead,.row-main{gap:0;column-gap:0}
.thead{padding:4px 0}
.row{padding:1px 0;border-radius:0}
.row.in-group{padding-left:0}
.row-main{min-height:34px}
.row-main>div{align-self:stretch;display:flex;align-items:center;border-left:1px solid var(--line2);min-width:0}
.row-main>.c-grip,.row-main>.c-lab,.row-main>.c-act{border-left:0}
.row-main>.c-name{padding:0 8px}
.c-sets,.c-reps,.c-rest,.c-rir{justify-content:center}
.c-sets .cell,.c-reps .cell,.c-rest .cell,.c-rir .cell{width:100% !important;height:100%}
.row-main .cell input{height:100%;min-height:32px;border-radius:0;background:transparent;border:1px solid transparent;padding:4px}
.row-main .cell input:hover{background:#f6f8fa;border-color:transparent}
.row-main .cell input:focus{background:#fff;border-color:var(--pri);box-shadow:inset 0 0 0 1px var(--pri)}
.row-main .cell.ov input{background:var(--ov-l);border-color:transparent}
.row-main .cell.fx input{background:#eef8f2;border-color:transparent}
.nm-wrap{gap:8px;align-items:center;min-width:0;width:100%}
.nm-body{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden}
.nm{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none;max-width:60%;font-size:13px;padding:0}
.meta{flex-wrap:nowrap;margin-top:0;overflow:hidden;min-width:0;-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent)}
.meta .rolesel{font-size:11px;padding:1px 2px;max-width:150px}
.meta .chip{font-size:10.5px;padding:0 6px}
.cell.gsel input,.c-name.gsel{background:#d9f0ec !important}
.cell.gsel input{box-shadow:inset 0 0 0 1px #8fcfc5}
body.g-drag,body.g-drag *{user-select:none !important;cursor:cell !important}
.group-h{padding:4px 6px}
@media (max-width:820px){
  .topbar{padding:8px 10px;position:static}
  .layout,.client-wrap{padding:10px}
  .grid3{grid-template-columns:1fr 1fr}
  .thead{display:none}
  .row-main{grid-template-columns:22px 1fr 1fr 1fr 1fr 1fr auto;grid-template-areas:"g n n n n n a" "g s r l t i ."}
  .row.wkmode .row-main{grid-template-columns:1fr 1fr 1fr 1fr 1fr auto;grid-template-areas:"n n n n n a" "s r l t i ."}
  .c-grip{grid-area:g}.c-lab{display:none}.c-name{grid-area:n}.c-act{grid-area:a}
  .c-sets{grid-area:s}.c-reps{grid-area:r}.c-rest{grid-area:t}.c-rir{grid-area:i}
  .c-sets,.c-reps,.c-rest,.c-rir{flex-direction:column;align-items:center;gap:2px}
  .c-sets::before,.c-reps::before,.c-rest::before,.c-rir::before{content:attr(data-l);font-size:10px;color:var(--mut)}
  .c-sets .cell,.c-reps .cell,.c-rest .cell,.c-rir .cell{width:100% !important;max-width:90px}
  .notes{padding-left:10px}
  .xi-ed{flex-direction:column;align-items:flex-start}
  .sess-name{width:100%}
}
@media (max-width:560px){
  .grid3,.grid2{grid-template-columns:1fr}
}
/* ---- dentro il programma unico (Studio) ---- */
.embedded .home{max-width:1100px;padding:26px 22px 60px}
.avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;width:38px;height:38px;border-radius:50%;background:var(--pri-l);color:var(--pri-d);font-weight:600;font-size:14px}
.visit-ctx .vc-row{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.vc-who{display:flex;align-items:center;gap:12px}
.vc-who b{display:block;font-size:16px}
.vc-who .muted{font-size:12.5px;color:var(--mut)}
.visit-ctx .visit-date{width:190px}
.visit-found{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--pri-l);color:var(--pri-d);font-size:13px}
.embedded .topbar{top:0}

.chip.flag-hard{background:var(--bad-l);color:var(--bad)}
.chip.flag-soft{background:var(--warn-l);color:var(--warn)}
button.chip.flag-hard,button.chip.flag-soft{cursor:pointer;border-color:transparent}
.cons-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;border:1px solid var(--line);background:#fff;border-radius:12px;padding:9px 12px;margin:0 0 12px;font-size:13px}
.cons-bar .cb-t{display:grid;gap:2px;flex:1 1 260px;min-width:0}
.cons-bar.none{background:var(--line2);color:var(--mut)}
.cons-bar.ok{background:var(--ok-l);border-color:#b7e3c3;color:var(--ok)}
.cons-bar.warn{background:var(--warn-l);border-color:#ecd9a0;color:var(--ink)}
.cons-bar.bad{background:var(--bad-l);border-color:#efb7b1;color:var(--ink)}
.cons-pick{display:grid;gap:6px;margin:4px 0 8px;font-size:12.5px}
.cons-pick .cp-alt{display:grid;gap:4px;background:var(--warn-l);border-radius:8px;padding:7px 10px}
/* ---- registro carichi ---- */
button.chip.logchip{background:#fff;border:1px dashed #a8d8d3;color:var(--pri-d);padding:1px 9px;cursor:pointer}
button.chip.logchip:hover{background:var(--pri-l)}
button.chip.logchip.on{background:var(--pri-l);border-style:solid;font-weight:600}
.logp{margin:6px 0 4px 54px;padding:10px 12px;border:1px solid #cfe6e3;background:#f7fcfb;border-radius:10px;display:grid;gap:9px}
.logp-h{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap;font-size:12.5px}
.logp-t{display:inline-flex;gap:6px;align-items:center;color:var(--pri-d)}
.logp-d{display:inline-flex;align-items:center;gap:6px}
.logp-d .inp{width:auto;padding:3px 8px;font-size:12.5px}
.logp-sets{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.logp-set{display:inline-flex;align-items:center;gap:5px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:3px 7px 3px 5px}
.logp-n{font-size:11px;font-weight:600;color:var(--mut);width:14px;text-align:center}
.logp-in{width:60px;padding:5px 6px;border:1px solid var(--line);border-radius:6px;text-align:center;background:#fff}
.logp-x{color:var(--mut)}
.logp-info{display:flex;gap:4px 18px;flex-wrap:wrap;align-items:center;font-size:12.5px}
.logp-hint{display:flex;gap:6px;align-items:flex-start;margin:0;font-size:12.5px;background:var(--warn-l);border-radius:8px;padding:6px 10px}
.logp-hint svg{flex:none;margin-top:2px;color:var(--warn)}
.logp-note{display:grid;gap:3px}
.logp-note .inp{font-size:12.5px}
.lc-svg{width:100%;height:auto;display:block;background:#fff;border:1px solid var(--line);border-radius:10px}
.lc-grid{stroke:var(--line2);stroke-width:1}
.lc-tick{font-size:11px;fill:var(--mut)}
.lc-line{fill:none;stroke:var(--pri);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}
.lc-dot{fill:#fff;stroke:var(--pri);stroke-width:2}
.lc-dot.last{fill:var(--pri)}
.lc-lastv{font-size:12px;font-weight:600;fill:var(--pri-d)}
.prg{display:grid;gap:10px}
.prg-sum{margin:0;font-size:13px}
.prg-tab{width:100%;border-collapse:collapse;font-size:12.5px}
.prg-tab th,.prg-tab td{padding:5px 8px;border-bottom:1px solid var(--line2);text-align:left}
.prg-tab th{font-size:11px;color:var(--mut);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
.prg-n{color:var(--mut);font-style:normal}
@media(max-width:720px){.logp{margin-left:0}.logp-in{width:54px}}

/* ---- varianti e livelli degli esercizi ---- */
.lvrow{margin:2px 0 6px}
.lvrow .sel{padding:3px 8px;font-size:12.5px}
.var-strip{display:grid;gap:6px;margin:4px 0 8px;padding:8px 10px;border:1px solid #cfe6e3;background:#f7fcfb;border-radius:10px;font-size:12.5px}
.vs-t{display:flex;gap:6px;align-items:center;flex-wrap:wrap;color:var(--pri-d)}
.vs-row{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap}
.vs-l{flex:none;min-width:84px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:var(--mut);padding-top:3px}
button.chip.var-pick{background:#fff;border-color:#a8d8d3;color:var(--pri-d);font-size:12px;padding:2px 10px}
button.chip.var-pick:hover{background:var(--pri-l)}
button.chip.var-pick.flagged{border-color:#ecd9a0;color:var(--warn)}
.chip.lvl3{background:#efe9fb;color:#5b21b6}
.auto{display:grid;gap:12px}
.auto .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}
.auto .grid2 .sel{height:38px}
.auto-chips{display:flex;flex-wrap:wrap;gap:6px}
.achip{border:1px solid var(--line);background:#fff;border-radius:999px;padding:4px 12px;font-size:12.5px;font-weight:500;color:var(--mut)}
.achip.on{background:var(--pri-l);border-color:var(--pri);color:var(--pri-d)}
.achip.static{cursor:default;background:#eef2f5}
.auto-prev{background:#f6f8fa;border:1px solid var(--line2);border-radius:10px;padding:10px 12px;display:grid;gap:6px}
.auto-badge{margin-left:8px;font-size:10.5px;font-weight:600;background:#efe9fb;color:#5b21b6;border-radius:999px;padding:2px 8px;vertical-align:middle}
.pcard.add.auto{border-style:solid;border-color:var(--pri)}
@media(max-width:640px){.auto .grid2{grid-template-columns:1fr}}

/* ---- i quattro passi del programma (2/12/2026): barre in alto, testata della pagina, avanti e indietro ---- */
.bars{position:sticky;top:0;z-index:30;background:#fff;border-bottom:1px solid var(--line)}
.bars .topbar{position:static;border-bottom:1px solid var(--line2)}
.stepbar{display:flex;align-items:center;gap:2px;padding:5px 18px;overflow-x:auto;background:#fff}
.st{display:flex;align-items:center;gap:9px;padding:4px 14px 4px 5px;border:1px solid transparent;border-radius:999px;background:none;text-align:left;flex:none;color:var(--mut)}
.st:hover{background:var(--line2);color:var(--ink)}
.st-n{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;border:1.5px solid #b8c6d1;font-size:12px;font-weight:600;flex:none;background:#fff}
.st-t{display:flex;flex-direction:column;line-height:1.2}
.st-t b{font-size:13px;font-weight:600;color:inherit}
.st-t small{font-size:11px;color:var(--mut)}
.st.on{background:var(--pri-l);color:var(--pri-d);border-color:#a8d8d3}
.st.on .st-n{background:var(--pri);border-color:var(--pri);color:#fff}
.st.done .st-n{border-color:var(--pri);color:var(--pri-d)}
.st-sep{display:flex;align-items:center;color:#c3ced8;padding:0 2px}
.step-h{display:flex;gap:12px;align-items:flex-start;margin:2px 0 14px}
.step-h .stepn{width:30px;height:30px;font-size:14px;margin-top:2px}
.step-h h1{margin:0;font-size:23px;font-weight:600;letter-spacing:-.01em;line-height:1.25}
.step-h p{margin:3px 0 0;color:var(--mut);font-size:13px;max-width:860px}
.step-h p svg{vertical-align:-2px}
.step-nav{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:22px 0 6px;padding-top:14px;border-top:1px solid var(--line)}
.client-opts .step-nav{margin:14px 0 0;padding-top:12px}
.weekbar{top:var(--bars-h,98px)}
.side,.client-opts{top:calc(var(--bars-h,98px) + 10px);max-height:calc(100vh - var(--bars-h,98px) - 24px)}
.sess{scroll-margin-top:calc(var(--bars-h,98px) + 64px)}
.client-page{max-width:1500px;margin:0 auto;padding:14px 18px 0}
.client-page .client-wrap{padding:0 0 40px;max-width:none}
.client-opts .psec.first{border-top:0;margin-top:0;padding-top:0}
.cv-load{margin-top:10px;display:grid;gap:4px}
.cv-load .sel{width:100%}
/* passo 1 */
.gp-h.static{cursor:default}
.gp-h.static:hover{background:none}
.set-card h2{margin-bottom:8px}
.set-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px 22px;align-items:start}
.set-grid .field.stack .sub{display:block;margin-top:2px}
.set-grid.adv{margin-top:10px}
.set-grid.adv .psec{margin-top:0}
.set-adv{margin-top:10px;display:inline-block}
.auto-note{display:flex;gap:6px;align-items:flex-start;margin:8px 0 0}
/* righe: Serie · Reps · Carico · Recupero · RIR, come nelle schede in Excel */
.c-load{display:flex;justify-content:center}
.c-load .cell{width:100% !important;height:100%}
.thead .c-load{text-align:center}
.nm{max-width:52%}
.nm-sum{flex:1 1 auto;min-width:0;display:inline-flex;align-items:center;gap:4px;border:0;background:none;padding:2px 4px;border-radius:5px;color:var(--mut);font-size:11.5px;text-align:left;white-space:nowrap;overflow:hidden}
.nm-sum span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nm-sum:hover{background:var(--line2);color:var(--ink)}
.nm-sum svg{flex:none;color:var(--pri)}
.row.open>.row-main{background:#f4faf9}
/* dettagli dell'esercizio */
.exd{display:grid;grid-template-columns:minmax(200px,.8fr) minmax(300px,1.6fr) minmax(220px,1fr);gap:10px 18px;padding:10px 12px 12px 48px;background:#f7fbfa;border-top:1px solid #dcefec;border-bottom:1px solid #dcefec}
.exd.wk{background:#fffaf3;border-color:#f6e2c8}
.exd-s{min-width:0;display:grid;gap:6px;align-content:start}
.exd-s h6{margin:0;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:var(--mut);font-weight:600}
.exd-s h6 small{text-transform:none;letter-spacing:0;color:var(--ov);font-weight:600;margin-left:4px}
.exd-type{width:100%}
.exd-tn{font-size:13px}
.exd-trend{margin:0;font-size:12px;color:var(--ink);background:#fff;border:1px solid var(--line2);border-radius:8px;padding:5px 8px}
.exd-v2{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12.5px}
.exd-notes .nfield label{font-size:12px}
.link.small{font-size:12px}
.xv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px 14px;align-items:start}
.xv{display:grid;gap:3px;min-width:0}
.xv.xv-wide{grid-column:span 2}
.xv-l{font-size:12px;font-weight:500}
.xv-c{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.xv-h{font-size:11px;color:var(--mut);line-height:1.3}
.xv-in input{background:#fff;border:1px solid var(--line);border-radius:7px;height:30px;text-align:left;padding:4px 8px}
.xv-in.ov input{background:var(--ov-l);border-color:#f3c79b}
.xv-in input::placeholder{color:#a3afba}
.xv-step,.xv-u,.xv-sub{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--mut)}
.xv-sel{font-size:12.5px;padding:5px 6px;max-width:100%}
.xv-sel.ov{background:var(--ov-l);border-color:#f3c79b}
@media (max-width:1300px){.exd{grid-template-columns:1fr 1fr}.exd-vars{grid-column:1/-1;order:-1}}
/* passo 3: tabella della progressione (a tutta larghezza, senza la colonna a destra) */
.layout.wide{grid-template-columns:minmax(0,1fr);max-width:1720px}
.pr-card{padding:12px 16px;margin-bottom:12px}
.pr-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px 22px}
.pr-box{display:grid;gap:4px;align-content:start}
.pr-box h5{margin:0;font-size:11.5px;text-transform:uppercase;letter-spacing:.07em;color:var(--mut)}
.pr-box .hint{margin:0}
.pr-box .btn{justify-self:start}
.pr-btns{display:flex;gap:6px;flex-wrap:wrap}
.pr-spec{margin-top:10px;padding-top:10px;border-top:1px solid var(--line2)}
.imp-banner{display:flex;gap:6px;align-items:baseline;margin:0 0 10px;padding:8px 12px;background:#fff8e6;border:1px solid #f3dfa7;border-radius:10px;font-size:13px;white-space:pre-wrap}
.imp-banner svg{flex:none;color:#92400e;align-self:center}
.ptable .pt-top{display:flex;justify-content:space-between;gap:10px 16px;align-items:center;flex-wrap:wrap;margin:0 0 10px}
.ptable .pt-top .hint{margin:0;max-width:720px}
.pt-tools{display:flex;gap:6px 12px;align-items:center;flex-wrap:wrap;font-size:12.5px}
.chk.small{font-size:12.5px}
.lg{padding:0 4px;border-radius:4px}
.lg.o{background:var(--ov-l);color:#9a4a07;font-weight:600}
.lg.d{font-weight:700;color:var(--ink)}
.pt{border-collapse:separate;border-spacing:0;width:100%;font-size:12px}
.pt th,.pt td{border-bottom:1px solid var(--line2);padding:0;text-align:center;vertical-align:top}
.pt thead th{font-size:11px;color:var(--mut);background:#fbfcfd;font-weight:600;padding:6px 6px;white-space:nowrap}
.pt thead th.dl{background:#f6f2fd}
.pt .pt-h0{text-align:left;min-width:220px}
.pt .pt-n{text-align:left;padding:6px 8px;min-width:220px;max-width:300px;font-weight:500;background:#fff;position:sticky;left:0;z-index:1;border-right:1px solid var(--line2)}
.pt-name{display:block;font-size:12.5px;line-height:1.3;margin-bottom:4px}
.pt-name b{color:var(--mut);margin-right:4px}
.pt-n .rolesel{max-width:100%;width:100%}
.pt-c{min-width:96px;border-left:1px solid var(--line2)}
.pt-c.dl{background:#faf8ff}
.pt-c.ov{box-shadow:inset 3px 0 0 var(--ov)}
.pt-c.on{background:#e8f5f3}
.pt-btn{display:flex;flex-direction:column;align-items:center;gap:1px;width:100%;min-height:100%;border:0;background:none;padding:6px 5px;font-size:12px;line-height:1.35;color:var(--ink)}
.pt-btn:hover{background:#f2f8f7}
.pt-btn span{white-space:nowrap}
.pt-btn .o{color:#b45309;font-weight:600}
.pt-btn .d{font-weight:700}
.pt-btn .o.d{color:#b45309}
.pt-ex{font-size:11px;color:#9d174d;font-style:italic;white-space:normal;max-width:140px}
.pt-ex.o{color:#b45309}
.pt-it{font-size:11.5px;color:var(--mut)}
.pt-pop{position:fixed;z-index:70;width:min(600px,calc(100vw - 16px));max-height:min(78vh,640px);overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 18px 44px rgba(16,24,40,.22)}
.pt-pop-h{display:flex;align-items:center;gap:8px;padding:10px 10px 8px 14px;border-bottom:1px solid var(--line2);position:sticky;top:0;background:#fff;z-index:1}
.pt-pop-h b{font-size:14px}
.pt-pop-b{padding:10px 14px;display:grid;gap:10px}
.pt-pop-f{display:flex;gap:8px;align-items:center;padding:8px 14px 12px;border-top:1px solid var(--line2)}
.pt-exl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13px}
.pt-exl .link{font-weight:600}
.pt-item{display:grid;gap:6px;padding-top:8px;border-top:1px dashed var(--line)}
.pt-il{font-size:12px;color:var(--pri-d)}
.chip.dl{background:#efe9fb;color:#5b21b6}
@media (max-width:820px){
  .bars{position:static}
  .weekbar{top:0}
  .stepbar{padding:5px 10px}
  .st-t small{display:none}
  .c-load{grid-area:l;flex-direction:column;align-items:center;gap:2px}
  .c-load::before{content:attr(data-l);font-size:10px;color:var(--mut)}
  .c-load .cell{width:100% !important;max-width:90px}
  .exd{grid-template-columns:1fr;padding-left:10px}
  .xv.xv-wide{grid-column:auto}
  .pt .pt-n{min-width:160px}
}


`;

// Vista Paziente a pagine A4 (clientpaged.js + src/paginate.js): misure in punti come in pdf.js.
// pdfmake moltiplica l'interlinea per quella di Poppins (1,4): 1.22 → 1.708, 1.3 → 1.82, 1.15 → 1.61.
// I contenitori sono colonne flex perché in pdfmake i margini fra blocchi si sommano invece di fondersi.
export const PG_CSS = `
.client-prev .pg-outer{position:relative;width:100%;max-width:794px;margin:0 auto}
.pg-in{position:relative;transform-origin:0 0}
.pg-sheet{position:absolute;left:0;background:#fff;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.12),0 10px 30px rgba(0,0,0,.12)}
.pg-foot{position:absolute;display:grid;grid-template-columns:1fr auto 1fr;gap:8pt;border-top:.5pt solid #dbe2e9;padding-top:5pt;font:7.5pt/1.708 'Poppins',system-ui,sans-serif;color:#5b6a79}
.pg-foot .c{text-align:center;white-space:nowrap}
.pg-foot .r{text-align:right}
.pg-flow{position:relative;z-index:1}
.cs.pdfish{max-width:none;margin:0;font:10pt/1.708 'Poppins',system-ui,sans-serif;color:#18222d;display:flex;flex-direction:column}
.cs.pdfish .pd-grp,.cs.pdfish .pd-sx,.cs.pdfish .pd-end{display:flex;flex-direction:column}
.pdfish h1,.pdfish h2,.pdfish h3,.pdfish p,.pdfish ul{margin:0}
.pdfish .pd-cover{background:#f2f8f7;color:#18222d;border-left:4pt solid #0f766e;padding:18pt 20pt 16pt;margin:0 0 14pt}
.pdfish .pd-cover .k{font-size:8pt;font-weight:600;color:#0f766e;letter-spacing:1.8pt}
.pdfish .pd-cover h1{font-size:24pt;font-weight:600;line-height:1.61;margin:5pt 0 3pt}
.pdfish .pd-cover .m{font-size:9.5pt;color:#5b6a79}
.pdfish .pd-legend{font-size:9pt;color:#c62828;margin:0 0 8pt}
.pdfish .pd-legend2{font-size:8.5pt;color:#5b6a79;margin:10pt 0 0}
.pdfish .pd-box{padding:6pt 8pt 6pt 10pt;border-left:3pt solid #0f766e;background:#f1f7f6;margin:0 0 10pt;font-size:9.5pt;white-space:normal}
.pdfish .pd-wnote{background:#fff7e8;border-left-color:#e8a317}
.pdfish .pd-h2{font-size:9.5pt;font-weight:600;color:#0f766e;letter-spacing:1.1pt;text-transform:uppercase;margin:14pt 0 7pt}
.pdfish .pd-h2.first{margin-top:4pt}
.pdfish .pd-h3{font-size:10.5pt;font-weight:600;margin:4pt 0 3pt}
.pdfish .pd-p,.pdfish .pd-ul{font-size:9.5pt;line-height:1.82;color:#33414e;margin:0 0 6pt}
.pdfish .pd-ul{padding-left:12pt}
.pdfish .pd-ul li{margin:0}
.pdfish .pd-pb{display:block;height:0}
.pdfish .pd-wk{font-size:18pt;font-weight:600;color:#18222d;margin:0 0 4pt}
.pdfish .pd-wk.has-sub{margin-bottom:1pt}
.pdfish .pd-wsub{font-size:9pt;color:#5b6a79;margin:0 0 4pt}
.pdfish .pd-wline{display:block;height:2pt;margin:0 0 8pt;border-top:1.6pt solid #0f766e}
.pdfish .pd-sess{font-size:12.5pt;font-weight:600;margin:10pt 0 3pt;display:block}
.pdfish .pd-dur{font-size:9pt;color:#5b6a79;font-weight:400;white-space:pre}
.pdfish .pd-snote{font-size:9.5pt;font-style:italic;color:#5b6a79;margin:0 0 5pt}
.pdfish .pd-t{width:100%;table-layout:fixed;border-collapse:collapse;margin:0 0 6pt;font-size:9.5pt}
.pdfish .pd-t.part{margin:0}
.pdfish .pd-t.part.last{margin-bottom:6pt}
.pdfish .pd-t[data-kn]{margin:0}
.pdfish .pd-t th{background:#e6f2ef;color:#0f766e;font-size:8.5pt;font-weight:600;padding:4.5pt 5pt;text-align:center}
.pdfish .pd-t th.ex{text-align:left}
.pdfish .pd-t td{padding:4.5pt 5pt;text-align:center;vertical-align:top;border-top:.4pt solid #dbe2e9}
.pdfish .pd-t thead + tbody tr:first-child td,.pdfish .pd-t.part tbody tr:first-child td{border-top:.4pt solid #dbe2e9}
.pdfish .pd-t thead + tbody tr:first-child td{border-top:0}
.pdfish .pd-t td.n{color:#5b6a79;font-weight:600}
.pdfish .pd-t td.ex{text-align:left}
.pdfish .pd-t tr.gi td.ex{padding-left:15pt}
.pdfish .pd-t tr.gh td{background:#e3f4f2}
.pdfish .pd-t tr.gh td.n{color:#0f766e}
.pdfish .pd-t tr.tx td{background:#fff7e8;text-align:left;font-size:9pt;color:#5b6a79}
.pdfish .pd-t tr.tx td b{display:block;font-size:9.5pt;color:#18222d}
.pdfish .pd-exname{font-size:10pt;font-weight:600}
.pdfish .pd-exn{font-size:8.5pt;color:#5b6a79;margin-top:1pt}
.pdfish .pd-exn.int{color:#0f766e}
.pdfish .pd-t tr.chg td,.pdfish .pd-t tr.chg td b,.pdfish .pd-t tr.chg .pd-exn{color:#c62828}
.pdfish .pd-exw{display:flex;gap:8pt;align-items:flex-start}
.pdfish .pd-exw > div{min-width:0;flex:1}
.pdfish .pd-xi{flex:none;display:block;width:44pt;height:44pt;object-fit:contain}
.pdfish .pd-end{margin:16pt 0 0;font-size:8.5pt;color:#5b6a79}
.pdfish .pd-endline{display:block;border-top:.6pt solid #dbe2e9;margin:0 0 8pt}
.pdfish .pd-end .tip{font-size:9.5pt;color:#18222d;margin:0 0 3pt}
.pdfish .pd-end .ref{font-size:8pt}
.pdfish .pd-end b{font-size:10pt;color:#18222d;margin-top:8pt}
`;
