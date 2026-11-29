import { useEffect, useMemo, useState } from 'react';
import { Activity, AudioLines, Check, ChevronDown, CircleHelp, Clock3, Download, Folder, FolderOpen, History, ListMusic, LoaderCircle, Music2, Search, Settings, ShieldCheck, Trash2, X, Zap } from 'lucide-react';
import type { AudioFormat, DownloadTask, Status } from './types';
import loadPlengLogo from './assets/loadpleng-logo.png';

const defaultSettings = { directory: 'C:\\Users\\You\\Music\\LoadPleng', format: 'MP3' as AudioFormat, quality: '320 kbps', concurrency: 5, accent: '#8b5cf6', language: 'en' as 'en' | 'th', thaiFont: 'Prompt' };
const accentColors = [{ name: 'Purple', thai: 'ม่วง', hex: '#8b5cf6' }, { name: 'Blue', thai: 'น้ำเงิน', hex: '#3b82f6' }, { name: 'Teal', thai: 'เขียวอมฟ้า', hex: '#14b8a6' }, { name: 'Pink', thai: 'ชมพู', hex: '#ec4899' }, { name: 'Orange', thai: 'ส้ม', hex: '#f97316' }];
const tr = (language: 'en' | 'th', english: string, thai: string) => language === 'th' ? thai : english;
const iconMap = { Downloads: Download, History: History, Settings: Settings };
type Page = keyof typeof iconMap;
const appApi = (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
const isDesktop = Boolean(appApi);

function validUrl(raw: string) { try { const u = new URL(raw); return u.protocol === 'https:' && (u.hostname === 'youtube.com' || u.hostname.endsWith('.youtube.com') || u.hostname === 'youtu.be' || u.hostname.endsWith('.youtu.be')); } catch { return false; } }
function fmtStatus(status: Status) { return status.toLowerCase(); }

export default function App() {
  const [page, setPage] = useState<Page>('Downloads');
  const [urlText, setUrlText] = useState('');
  const [tasks, setTasks] = useState<DownloadTask[]>([]);
  const [settings, setSettings] = useState(defaultSettings);
  const [filter, setFilter] = useState('');
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);
  const language = settings.language;

  useEffect(() => { try { const s = localStorage.getItem('rustube.settings'); if (s) { const saved = JSON.parse(s); setSettings({ ...defaultSettings, ...saved, thaiFont: !saved.thaiFont || saved.thaiFont === 'Leelawadee UI' ? 'Prompt' : saved.thaiFont }); } const t = localStorage.getItem('rustube.tasks'); if (t) setTasks(JSON.parse(t)); } catch { /* use safe defaults */ } }, []);
  useEffect(() => { localStorage.setItem('rustube.settings', JSON.stringify(settings)); }, [settings]);
  useEffect(() => { localStorage.setItem('rustube.tasks', JSON.stringify(tasks)); }, [tasks]);
  useEffect(() => {
    if (!isDesktop) return;
    let unlisten: (() => void) | undefined;
    let alive = true;
    void import('@tauri-apps/api/event').then(async ({ listen }) => {
      const off = await listen<DownloadTask>('download-update', e => setTasks(current => current.map(t => t.id === e.payload.id ? { ...t, ...e.payload } : t)));
      if (alive) unlisten = off; else off();
    }).catch(() => undefined);
    return () => { alive = false; unlisten?.(); };
  }, []);
  useEffect(() => { if (notice) { const id = setTimeout(() => setNotice(''), 4200); return () => clearTimeout(id); } }, [notice]);

  const queued = tasks.filter(t => t.status === 'Waiting' || t.status === 'Fetching metadata' || t.status === 'Downloading' || t.status === 'Processing audio');
  const complete = tasks.filter(t => t.status === 'Completed');
  const active = tasks.filter(t => t.status === 'Downloading' || t.status === 'Processing audio');
  const visibleTasks = useMemo(() => tasks.filter(t => `${t.title} ${t.status} ${t.url}`.toLowerCase().includes(filter.toLowerCase())), [tasks, filter]);

  async function addUrls() {
    const lines = [...new Set(urlText.split(/\r?\n/).map(x => x.trim()).filter(Boolean))];
    if (!lines.length) { setNotice('Paste one or more YouTube URLs to add downloads.'); return; }
    const good = lines.filter(validUrl), bad = lines.filter(x => !validUrl(x));
    const ids = new Set(tasks.map(x => x.url));
    const fresh = good.filter(x => !ids.has(x)).map((url): DownloadTask => ({ id: crypto.randomUUID(), url, title: url, status: 'Waiting', progress: 0 }));
    setTasks(current => [...current, ...fresh]); setUrlText('');
    if (bad.length) setNotice(`${bad.length} invalid URL${bad.length === 1 ? '' : 's'} skipped. Use an HTTPS youtube.com or youtu.be link.`);
    else if (good.length && !fresh.length) setNotice('These URLs are already in your list.');
    else setNotice(`${fresh.length} URL${fresh.length === 1 ? '' : 's'} added to downloads.`);
    if (isDesktop && fresh.length) await startTasks(fresh);
  }

  async function startTasks(selected: DownloadTask[]) {
    if (!isDesktop) { setNotice('Connect the LoadPleng desktop backend to start real downloads. The browser preview can manage a local queue only.'); return; }
    if (!selected.length) return;
    setWorking(true);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('start_downloads', { tasks: selected, settings });
    } catch (err) { const error = String(err); setTasks(current => current.map(t => selected.some(s => s.id === t.id) ? { ...t, status: 'Failed', error } : t)); setNotice(`Could not start downloads: ${error}`); }
    finally { setWorking(false); }
  }

  async function remove(id: string) {
    const task = tasks.find(x => x.id === id);
    if (isDesktop && task && ['Waiting', 'Fetching metadata', 'Downloading', 'Processing audio'].includes(task.status)) {
      try { const { invoke } = await import('@tauri-apps/api/core'); await invoke('cancel_download', { id }); }
      catch (err) { setNotice(`${tr(language, 'Could not cancel the download', 'ยกเลิกดาวน์โหลดไม่สำเร็จ')}: ${String(err)}`); }
    }
    setTasks(current => current.filter(x => x.id !== id));
  }
  async function chooseDirectory() {
    if (!isDesktop) { setNotice('Folder selection is available in the Windows desktop app.'); return; }
    try { const { open } = await import('@tauri-apps/plugin-dialog'); const path = await open({ directory: true, multiple: false }); if (typeof path === 'string') setSettings(s => ({ ...s, directory: path })); } catch (e) { setNotice(String(e)); }
  }
  async function openDownloadFolder(filePath: string, downloadDirectory: string) {
    if (!isDesktop) { setNotice(tr(language, 'Folder opening is available in the Windows app.', 'เปิดโฟลเดอร์ได้ในแอป Windows')); return; }
    try { const { invoke } = await import('@tauri-apps/api/core'); await invoke('open_download_folder', { filePath, downloadDirectory }); }
    catch (e) { setNotice(`${tr(language, 'Could not open the download folder', 'เปิดโฟลเดอร์ดาวน์โหลดไม่สำเร็จ')}: ${String(e)}`); }
  }

  return <div lang={language} data-accent style={{ '--accent': settings.accent, '--thai-font': `"${settings.thaiFont}"` } as React.CSSProperties} className="app-shell min-h-screen text-[#f3f1f8] flex">
    <aside className="sidebar fixed inset-y-0 left-0 z-20 flex w-[250px] flex-col border-r border-white/[.055] px-4 py-5 max-md:w-[72px] max-md:px-2">
      <div className="brand-mark mb-8 flex justify-center"><img src={loadPlengLogo} alt="LoadPleng" className="w-[196px] rounded-2xl max-md:w-12" /></div>
      <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-zinc-600 max-md:hidden">{tr(language, 'Workspace', 'เมนูหลัก')}</div>
      <nav className="space-y-1">{(Object.keys(iconMap) as Page[]).map((item) => { const Icon = iconMap[item]; const count = item === 'History' ? complete.length : 0; const label = ({ Downloads: tr(language, 'Downloads', 'ดาวน์โหลด'), History: tr(language, 'History', 'ประวัติ'), Settings: tr(language, 'Settings', 'ตั้งค่า') })[item]; return <button onClick={() => setPage(item)} key={item} style={page === item ? { backgroundColor: `${settings.accent}22`, color: settings.accent } : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-colors ${page === item ? '' : 'text-zinc-500 hover:bg-white/[.035] hover:text-zinc-200'}`}><Icon size={17}/><span className="flex-1 text-left max-md:hidden">{label}</span>{count > 0 && <span className="rounded-md bg-white/[.06] px-1.5 py-0.5 text-[10px] text-zinc-400 max-md:hidden">{count}</span>}</button>; })}</nav>
      <div className="sidebar-note mt-auto rounded-xl border border-white/[.055] p-3 max-md:hidden"><div className="mb-2 flex items-center gap-2 text-[11px] font-medium text-zinc-300"><ShieldCheck size={14} className="text-emerald-400"/> {tr(language, 'Authorized use', 'ใช้งานอย่างได้รับอนุญาต')}</div><p className="text-[10px] leading-relaxed text-zinc-500">{tr(language, 'Download only content you own or have permission to save.', 'ดาวน์โหลดเฉพาะเนื้อหาที่คุณเป็นเจ้าของหรือได้รับอนุญาต')}</p></div>
    </aside>
    <main className="ml-[250px] flex min-h-screen flex-1 flex-col max-md:ml-[72px]">
      <header className="topbar flex h-[64px] items-center justify-between border-b border-white/[.055] px-8 max-sm:px-4"><div><div className="text-[13px] font-semibold">{page === 'Settings' ? tr(language, 'Settings', 'ตั้งค่า') : page === 'History' ? tr(language, 'History', 'ประวัติ') : tr(language, 'Downloads', 'ดาวน์โหลด')}</div><div className="mt-0.5 text-[11px] text-zinc-500">{tr(language, 'Your audio, in one place', 'จัดการไฟล์เสียงของคุณได้ในที่เดียว')}</div></div><div className="flex items-center gap-3"><button onClick={() => setNotice(tr(language, 'Downloads are processed locally by yt-dlp and FFmpeg in the desktop app.', 'แอปเดสก์ท็อปใช้ yt-dlp และ FFmpeg ประมวลผลไฟล์ในเครื่อง'))} className="grid size-8 place-items-center rounded-lg text-zinc-500 hover:bg-white/[.05] hover:text-white"><CircleHelp size={16}/></button><div className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] ${isDesktop ? 'border-emerald-400/15 bg-emerald-400/[.06] text-emerald-300' : 'border-amber-400/15 bg-amber-400/[.06] text-amber-300'}`}><span className={`size-1.5 rounded-full ${isDesktop ? 'bg-emerald-400' : 'bg-amber-300'}`}/>{isDesktop ? tr(language, 'Desktop ready', 'พร้อมใช้งาน') : tr(language, 'Preview mode', 'โหมดตัวอย่าง')}</div><div className="grid size-8 place-items-center rounded-full border border-white/[.08] bg-[#1b1a23] text-[11px] font-semibold text-violet-200">LP</div></div></header>
      <div className="mx-auto w-full max-w-[1480px] px-7 py-6 max-lg:px-5 max-sm:px-3">
        {page === 'Settings' ? <SettingsPage settings={settings} update={setSettings} chooseDirectory={chooseDirectory} language={language}/> : page === 'History' ? <ListPage title={tr(language, 'Download history', 'ประวัติการดาวน์โหลด')} subtitle={tr(language, 'Recently completed audio downloads', 'รายการดาวน์โหลดที่เสร็จแล้ว')} tasks={visibleTasks.filter(t=>t.status==='Completed')} filter={filter} setFilter={setFilter} onRemove={remove} onOpenFolder={openDownloadFolder} language={language} accent={settings.accent}/> : <>
          <section className="hero-banner mb-5"><div className="hero-copy"><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-[10px] font-medium tracking-wide text-violet-200"><Zap size={12}/> {tr(language,'AUDIO DOWNLOAD STUDIO','สตูดิโอดาวน์โหลดเพลง')}</div><h1>{tr(language,'Your music, made simple.','โหลดเพลงได้ง่ายๆ')}</h1><p>{tr(language,'Fast, high-quality audio downloads in one place.','รวดเร็ว คุณภาพสูง จัดการได้ในแอปเดียว')}</p><div className="hero-pills"><span><Zap size={14}/>{tr(language,'Fast','รวดเร็ว')}</span><span><AudioLines size={14}/>{tr(language,'High quality','คุณภาพเสียงคมชัด')}</span><span><ShieldCheck size={14}/>{tr(language,'Authorized use','ใช้งานอย่างปลอดภัย')}</span></div></div><div className="hero-art" aria-hidden="true"><div className="hero-orbit"/><div className="hero-disc"><Music2 size={82}/></div><div className="hero-spark spark-one">♫</div><div className="hero-spark spark-two">♪</div></div></section>
          <section className="download-card rounded-2xl border p-5"><div className="mb-4 flex items-start justify-between gap-4"><div className="flex items-start gap-3"><div className="download-icon"><Download size={19}/></div><div><h2 className="text-[15px] font-semibold">{tr(language,'Download audio','ดาวน์โหลดเพลง')}</h2><p className="mt-1 text-[11px] text-zinc-400">{tr(language,'Paste a YouTube video or playlist link','วางลิงก์ YouTube หรือเพลย์ลิสต์ที่ต้องการ')}</p></div></div><div className="flex items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/[.06] px-2.5 py-1.5 text-[10px] text-emerald-300"><ShieldCheck size={13}/>{tr(language,'Safe & authorized','ใช้งานได้อย่างปลอดภัย')}</div></div><textarea value={urlText} onChange={e=>setUrlText(e.target.value)} placeholder={'https://www.youtube.com/watch?v=...\nhttps://youtu.be/...'} rows={2} className="url-input w-full resize-y rounded-xl border p-3.5 font-mono text-[12px] leading-6 text-zinc-200 outline-none transition placeholder:text-zinc-500 focus:border-violet-400/50"/><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><button onClick={chooseDirectory} title={settings.directory} className="folder-select flex max-w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[11px] text-zinc-200 transition hover:border-violet-300/35"><Folder size={16} className="shrink-0 text-violet-300"/><span className="max-w-[360px] truncate">{settings.directory}</span><ChevronDown size={14} className="ml-auto shrink-0 text-zinc-500"/></button><div className="flex items-center gap-2"><select value={settings.format} onChange={e=>setSettings(s=>({...s,format:e.target.value as AudioFormat}))} className="format-select rounded-xl border px-3.5 py-2.5 text-[11px] text-zinc-200 outline-none"><option>Best available</option><option>Original</option><option>MP3</option><option>FLAC</option><option>WAV</option></select><button disabled={working} onClick={addUrls} style={{backgroundColor:settings.accent}} className="download-button flex items-center gap-2 rounded-xl px-5 py-2.5 text-[12px] font-semibold text-white transition hover:brightness-110 disabled:opacity-60"><Download size={16}/> {tr(language,'Download','ดาวน์โหลด')}</button></div></div></section>
          <div className="my-4 grid grid-cols-3 gap-3 max-sm:grid-cols-1"><Stat icon={<ListMusic size={19}/>} label={tr(language,'Waiting','รอดาวน์โหลด')} value={String(queued.length)} accent="violet"/><Stat icon={<Activity size={19}/>} label={tr(language,'Active now','กำลังดาวน์โหลด')} value={String(active.length)} accent="blue"/><Stat icon={<Check size={19}/>} label={tr(language,'Completed','เสร็จแล้ว')} value={String(complete.length)} accent="green"/></div>
            <section className="list-card overflow-hidden rounded-2xl border"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.055] px-5 py-4"><div><h2 className="text-[14px] font-semibold">{tr(language,'Download list','รายการดาวน์โหลด')}</h2><p className="mt-1 text-[10px] text-zinc-400">{tasks.length ? `${tasks.length} ${tr(language,'items','รายการ')} · ${tr(language,'max','สูงสุด')} ${settings.concurrency} ${tr(language,'concurrent','รายการพร้อมกัน')}` : tr(language,'Your downloads will show up here','รายการดาวน์โหลดจะแสดงที่นี่')}</p></div><div className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-zinc-500"/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder={tr(language,'Search','ค้นหา')} className="search-input w-40 rounded-xl border py-2 pl-8 pr-2 text-[10px] text-zinc-200 outline-none focus:border-violet-500/30"/></div></div>
            {visibleTasks.length ? <div>{visibleTasks.slice().reverse().map(t=><TaskRow key={t.id} task={t} onRemove={remove} onOpenFolder={openDownloadFolder} language={language} accent={settings.accent}/>)}</div> : <div className="grid min-h-[190px] place-items-center px-4 py-8 text-center"><div><div className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl border border-white/[.06] bg-white/[.02] text-zinc-600"><Music2 size={20}/></div><div className="text-[12px] font-medium text-zinc-400">{filter ? tr(language,'No matching downloads','ไม่พบรายการดาวน์โหลด') : tr(language,'Nothing here yet','ยังไม่มีรายการ')}</div><div className="mt-1 text-[10px] text-zinc-600">{filter ? tr(language,'Try another search term.','ลองใช้คำค้นหาอื่น') : tr(language,'Add YouTube URLs above to start downloading.','เพิ่ม YouTube URL ด้านบนเพื่อเริ่มดาวน์โหลด')}</div></div></div>}
            <div className="flex items-center justify-between border-t border-white/[.05] px-5 py-3 text-[10px] text-zinc-600"><span><span className="mr-1.5 inline-block size-1.5 rounded-full bg-emerald-400"/>{tr(language,'Ready for audio tasks','พร้อมจัดการไฟล์เสียง')}</span><span className="flex items-center gap-1.5"><Clock3 size={12}/>{tr(language,'Download status updates automatically','สถานะดาวน์โหลดอัปเดตอัตโนมัติ')}</span></div>
          </section>
        </>}
      </div>
      {notice && <div className="fixed bottom-5 right-5 z-50 flex max-w-[min(440px,calc(100vw-2rem))] items-start gap-3 rounded-xl border border-violet-300/15 bg-[#1b1924] px-4 py-3 text-[12px] text-zinc-200 shadow-xl"><div className="mt-0.5 text-violet-300"><Activity size={15}/></div><span className="flex-1 leading-relaxed">{notice}</span><button onClick={()=>setNotice('')} aria-label={tr(language,'Dismiss','ปิด')}><X size={14} className="text-zinc-500"/></button></div>}
    </main>
  </div>;
}

function Stat({icon,label,value,accent}:{icon:React.ReactNode;label:string;value:string;accent:string}) { const color=accent==='green'?'text-emerald-300':accent==='blue'?'text-sky-300':'text-violet-300'; return <div className="stat-card flex items-center justify-between rounded-xl border px-4 py-3.5"><div className="flex items-center gap-3"><div className={`stat-icon grid size-10 place-items-center rounded-xl ${color}`}>{icon}</div><span className="text-[11px] text-zinc-300">{label}</span></div><span className="text-[21px] font-semibold tabular-nums tracking-tight">{value}</span></div>; }

function TaskRow({task,onRemove,onOpenFolder,language,accent}:{task:DownloadTask;onRemove:(id:string)=>void;onOpenFolder:(filePath:string,directory:string)=>void;language:'en'|'th';accent:string}) {
  const live=['Downloading','Processing audio','Fetching metadata'].includes(task.status);
  const done=task.status==='Completed';
  const failed=task.status==='Failed';
  const statusThai:Record<Status,string>={Waiting:'รอคิว','Fetching metadata':'กำลังดึงข้อมูล',Downloading:'กำลังดาวน์โหลด','Processing audio':'กำลังประมวลผลเสียง',Completed:'เสร็จแล้ว',Failed:'ล้มเหลว',Cancelled:'ยกเลิกแล้ว'};
  const status=language==='th'?statusThai[task.status]:fmtStatus(task.status);
  return <div className="task-row flex items-center gap-3 border-b border-white/[.045] px-5 py-3.5 last:border-0 max-sm:px-3">
    <div className={`grid size-9 shrink-0 place-items-center rounded-lg ${done?'bg-emerald-400/10 text-emerald-300':failed?'bg-rose-400/10 text-rose-300':'bg-violet-400/[.08] text-violet-300'}`}>{live?<LoaderCircle size={16} className="animate-spin"/>:done?<Check size={16}/>:failed?<X size={16}/>:<Music2 size={16}/>}</div>
    <div className="min-w-0 flex-1"><div className="truncate text-[11px] font-medium text-zinc-200">{task.title}</div><div className="mt-1 flex items-center gap-2 text-[10px] text-zinc-600"><span>{task.duration ?? task.url}</span><span>·</span><span className={failed?'text-rose-300':done?'text-emerald-300':'text-zinc-500'}>{status}</span>{task.error && <span title={task.error} className="truncate text-rose-300">· {task.error}</span>}</div>{live&&<div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[.055]"><div style={{width:`${task.progress}%`,backgroundColor:accent}} className="h-full rounded-full transition-all"/></div>}</div>
    <div className="flex min-w-[72px] flex-col items-end gap-1 text-[10px] text-zinc-600">{live?<><span className="tabular-nums text-zinc-300">{task.progress}%</span><span>{task.speed??tr(language,'Waiting…','กำลังรอ…')} {task.eta&&`· ${task.eta}`}</span></>:done?<span>{tr(language,'Complete','เสร็จแล้ว')}</span>:<span>{status}</span>}</div>
    {done && task.filePath && task.downloadDirectory && <button onClick={()=>onOpenFolder(task.filePath!,task.downloadDirectory!)} title={`${tr(language,'Select in folder','เลือกไฟล์ในโฟลเดอร์')}: ${task.filePath}`} aria-label={tr(language,'Select downloaded file in folder','เลือกไฟล์ที่ดาวน์โหลดในโฟลเดอร์')} className="grid size-7 shrink-0 place-items-center rounded-md text-zinc-500 transition hover:bg-violet-500/10 hover:text-violet-300"><FolderOpen size={14}/></button>}
    <button onClick={()=>onRemove(task.id)} title={live?tr(language,'Cancel download','ยกเลิกดาวน์โหลด'):tr(language,'Remove task','ลบรายการ')} className="grid size-7 shrink-0 place-items-center rounded-md text-zinc-700 transition hover:bg-rose-500/10 hover:text-rose-300"><Trash2 size={14}/></button>
  </div>;
}

function ListPage({title,subtitle,tasks,filter,setFilter,onRemove,onOpenFolder,language,accent}:{title:string;subtitle:string;tasks:DownloadTask[];filter:string;setFilter:(v:string)=>void;onRemove:(id:string)=>void;onOpenFolder:(filePath:string,directory:string)=>void;language:'en'|'th';accent:string}) { return <><div className="mb-7"><div className="mb-1 text-[11px] font-medium uppercase tracking-[.16em] text-violet-300">{tr(language,'Library','คลังไฟล์')}</div><h1 className="text-[26px] font-semibold tracking-[-.035em]">{title}</h1><p className="mt-1 text-[12px] text-zinc-500">{subtitle}</p></div><section className="overflow-hidden rounded-2xl border border-white/[.065] bg-[#111118]"><div className="flex items-center justify-between border-b border-white/[.055] px-5 py-4"><div className="text-[13px] font-semibold">{tasks.length} {tr(language,'completed','เสร็จแล้ว')}</div><div className="relative"><Search size={13} className="absolute left-2.5 top-2.5 text-zinc-600"/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder={tr(language,'Search','ค้นหา')} className="w-36 rounded-lg border border-white/[.06] bg-[#0c0c12] py-2 pl-8 pr-2 text-[10px] outline-none"/></div></div>{tasks.length?tasks.map(t=><TaskRow task={t} key={t.id} onRemove={onRemove} onOpenFolder={onOpenFolder} language={language} accent={accent}/>):<div className="grid min-h-48 place-items-center text-[12px] text-zinc-600">{tr(language,'No completed downloads yet.','ยังไม่มีรายการดาวน์โหลดที่เสร็จสมบูรณ์')}</div>}</section></>; }

function SettingsPage({settings,update,chooseDirectory,language}:{settings:typeof defaultSettings;update:React.Dispatch<React.SetStateAction<typeof defaultSettings>>;chooseDirectory:()=>void;language:'en'|'th'}) {
  const word = (en:string,th:string) => tr(language,en,th);
  const selectClass = 'rounded-lg border border-white/[.08] bg-[#17161f] px-3 py-2 text-[11px] text-zinc-200 outline-none';
  return <><div className="mb-7"><div className="mb-1 text-[11px] font-medium uppercase tracking-[.16em] text-violet-300">{word('Preferences','การตั้งค่า')}</div><h1 className="text-[26px] font-semibold tracking-[-.035em]">{word('Settings','ตั้งค่า')}</h1><p className="mt-1 text-[12px] text-zinc-500">{word('Choose where and how your audio is saved.','เลือกตำแหน่งและรูปแบบการบันทึกไฟล์เสียง')}</p></div>
    <section className="max-w-2xl divide-y divide-white/[.055] rounded-2xl border border-white/[.065] bg-[#111118] px-5">
      <Setting label={word('Language','ภาษา')} description={word('Choose the interface language.','เลือกภาษาที่ใช้ในแอป')}><select value={language} onChange={e=>update(s=>({...s,language:e.target.value as 'en'|'th'}))} className={selectClass}><option value="en">English</option><option value="th">ไทย</option></select></Setting>
      <Setting label={word('Thai font','ฟอนต์ภาษาไทย')} description={word('Choose the font used when Thai is selected.','เลือกฟอนต์ที่ใช้เมื่อเลือกภาษาไทย')}><select value={settings.thaiFont} onChange={e=>update(s=>({...s,thaiFont:e.target.value}))} className={selectClass}><option>Prompt</option><option>Leelawadee UI</option><option>Tahoma</option></select></Setting>
      <Setting label={word('Accent color','สีเน้น')} description={word('Choose the color used for buttons and highlights.','เลือกสีของปุ่มและส่วนที่เน้น')}><div className="flex flex-wrap items-center gap-2">{accentColors.map(color=><button key={color.hex} type="button" title={word(color.name,color.thai)} aria-label={word(color.name,color.thai)} aria-pressed={settings.accent===color.hex} onClick={()=>update(s=>({...s,accent:color.hex}))} style={{backgroundColor:color.hex}} className={`size-7 rounded-full ring-offset-2 ring-offset-[#111118] transition hover:scale-110 ${settings.accent===color.hex?'ring-2 ring-white':''}`}/>)}</div></Setting>
      <Setting label={word('Download folder','โฟลเดอร์ดาวน์โหลด')} description={word('Choose a destination for completed downloads.','เลือกโฟลเดอร์สำหรับบันทึกไฟล์ที่ดาวน์โหลดเสร็จ')}><button onClick={chooseDirectory} className="flex max-w-[280px] items-center gap-2 rounded-lg border border-white/[.08] px-3 py-2 text-[11px] text-zinc-300 hover:bg-white/[.04]"><Folder size={14}/><span className="truncate">{settings.directory}</span></button></Setting>
      <Setting label={word('Audio format','รูปแบบเสียง')} description={word('Original preserves the source audio when available.','เลือก Original เพื่อเก็บรูปแบบเสียงต้นฉบับเมื่อมี')}><select value={settings.format} onChange={e=>update(s=>({...s,format:e.target.value as AudioFormat}))} className={selectClass}>{['Best available','Original','MP3','FLAC','WAV'].map(x=><option key={x}>{x}</option>)}</select></Setting>
      <Setting label={word('Audio quality','คุณภาพเสียง')} description={word('Applied when the selected format supports conversion.','ใช้เมื่อรูปแบบที่เลือกสามารถแปลงคุณภาพเสียงได้')}><select value={settings.quality} onChange={e=>update(s=>({...s,quality:e.target.value}))} className={selectClass}>{['Best quality','320 kbps','256 kbps','192 kbps','128 kbps'].map(x=><option key={x}>{x}</option>)}</select></Setting>
      <Setting label={word('Concurrent downloads','จำนวนดาวน์โหลดพร้อมกัน')} description={word('Number of active downloads at once.','จำนวนรายการที่ดาวน์โหลดพร้อมกัน')}><div className="flex items-center gap-3"><input type="range" min="1" max="20" value={settings.concurrency} onChange={e=>update(s=>({...s,concurrency:+e.target.value}))} style={{accentColor:settings.accent}}/><span className="min-w-6 text-center text-[12px] tabular-nums text-zinc-300">{settings.concurrency}</span></div></Setting>
      <Setting label={word('Theme','ธีม')} description={word('LoadPleng interface appearance.','รูปแบบหน้าตาของ LoadPleng')}><span className="rounded-lg border border-white/[.08] bg-white/[.04] px-3 py-2 text-[11px] text-zinc-200">{word('Dark','มืด')}</span></Setting>
    </section><p className="mt-4 flex items-center gap-2 text-[10px] text-zinc-600"><Check size={12} className="text-emerald-400"/>{word('Settings save automatically on this device.','บันทึกการตั้งค่าอัตโนมัติในอุปกรณ์นี้')}</p></>;
}
function Setting({label,description,children}:{label:string;description:string;children:React.ReactNode}) { return <div className="flex flex-wrap items-center justify-between gap-4 py-5"><div><div className="text-[12px] font-medium text-zinc-200">{label}</div><div className="mt-1 text-[10px] text-zinc-600">{description}</div></div>{children}</div>; }
