use std::{collections::{HashMap, VecDeque}, path::{Path, PathBuf}, sync::Arc, time::Duration};
use serde::{Deserialize, Serialize};
use tauri::{path::BaseDirectory, Emitter, Manager, State};
use tokio::{io::{AsyncBufReadExt, BufReader}, process::Command, sync::{Mutex, Semaphore}};
use tokio_util::sync::CancellationToken;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DownloadTask { id: String, url: String, title: String, status: String, progress: f64, #[serde(default)] error: Option<String>, #[serde(default)] duration: Option<String>, #[serde(default)] file_path: Option<String>, #[serde(default)] download_directory: Option<String> }
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Settings { directory: String, format: String, quality: String, concurrency: usize }
struct AppState { cancellations: Mutex<HashMap<String, CancellationToken>>, semaphore: Mutex<Arc<Semaphore>> }

fn valid_url(value: &str) -> bool {
    let Some(rest) = value.strip_prefix("https://") else { return false; };
    let host = rest.split('/').next().unwrap_or("").split(':').next().unwrap_or("").to_ascii_lowercase();
    host == "youtube.com" || host.ends_with(".youtube.com") || host == "youtu.be"
}
fn safe_directory(raw: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(raw);
    if !path.is_absolute() { return Err("Download folder must be an absolute path".into()); }
    std::fs::create_dir_all(&path).map_err(|e| format!("Cannot create download folder: {e}"))?;
    let canonical = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
    if !canonical.is_dir() { return Err("Download destination is not a directory".into()); }
    Ok(canonical)
}
fn safe_filename_template(dir: &Path) -> String { dir.join("%(title).180B [%(id)s].%(ext)s").to_string_lossy().into_owned() }
fn emit(app: &tauri::AppHandle, task: &DownloadTask) { let _ = app.emit("download-update", task); }
fn bundled_tools_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let development_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources").join("bin");
    if development_dir.join("yt-dlp.exe").is_file() && development_dir.join("ffmpeg.exe").is_file() { return Ok(development_dir); }
    let resource_dir = app.path().resolve("resources/bin", BaseDirectory::Resource).map_err(|e| format!("Cannot resolve bundled media tools: {e}"))?;
    if resource_dir.join("yt-dlp.exe").is_file() && resource_dir.join("ffmpeg.exe").is_file() { Ok(resource_dir) }
    else { Err("Bundled yt-dlp or FFmpeg is missing. Reinstall LoadPleng.".into()) }
}
fn hide_console(command: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.as_std_mut().creation_flags(0x08000000);
    }
    #[cfg(not(windows))]
    let _ = command;
}

#[tauri::command]
async fn start_downloads(app: tauri::AppHandle, state: State<'_, AppState>, tasks: Vec<DownloadTask>, settings: Settings) -> Result<(), String> {
    if !(1..=20).contains(&settings.concurrency) { return Err("Concurrent downloads must be between 1 and 20".into()); }
    let dir = safe_directory(&settings.directory)?;
    let tools_dir = bundled_tools_dir(&app)?;
    let yt_dlp_path = tools_dir.join("yt-dlp.exe");
    let ffmpeg_dir = tools_dir.clone();
    if !["Best available", "Original", "MP3", "FLAC", "WAV"].contains(&settings.format.as_str()) { return Err("Unsupported audio format".into()); }
    let batch_semaphore = { let mut current = state.semaphore.lock().await; *current = Arc::new(Semaphore::new(settings.concurrency)); current.clone() };
    let quality = settings.quality.clone();
    for mut task in tasks {
        if !valid_url(&task.url) { task.status = "Failed".into(); task.error = Some("Only HTTPS YouTube URLs are supported".into()); emit(&app, &task); continue; }
        let token = CancellationToken::new();
        { let mut map = state.cancellations.lock().await; if map.contains_key(&task.id) { continue; } map.insert(task.id.clone(), token.clone()); }
        let app2 = app.clone(); let state2 = batch_semaphore.clone(); let dir2 = dir.clone(); let format = settings.format.clone(); let yt_dlp = yt_dlp_path.clone(); let ffmpeg = ffmpeg_dir.clone();
        let quality = quality.clone();
        tauri::async_runtime::spawn(async move {
            let permit = match state2.acquire_owned().await { Ok(p) => p, Err(_) => return };
            let mut current = task; current.status = "Fetching metadata".into(); current.progress = 0.0; current.download_directory = Some(dir2.to_string_lossy().into_owned()); emit(&app2, &current);
            let mut metadata_command = Command::new(&yt_dlp);
            metadata_command.args(["--encoding", "UTF-8", "--no-warnings", "--no-playlist", "--skip-download", "--dump-single-json", "--", current.url.as_str()]);
            hide_console(&mut metadata_command);
            let metadata = metadata_command.output();
            let output = tokio::select! { _ = token.cancelled() => { current.status = "Cancelled".into(); emit(&app2, &current); drop(permit); return; }, result = metadata => result };
            match output {
                Ok(out) if out.status.success() => { if let Ok(metadata) = serde_json::from_slice::<serde_json::Value>(&out.stdout) { if let Some(title) = metadata.get("title").and_then(serde_json::Value::as_str) { if !title.is_empty() { current.title = title.to_owned(); } } if let Some(duration) = metadata.get("duration_string").and_then(serde_json::Value::as_str) { if !duration.is_empty() && duration != "NA" { current.duration = Some(duration.to_owned()); } } } },
                Ok(out) => { current.status = "Failed".into(); current.error = Some(String::from_utf8_lossy(&out.stderr).chars().take(360).collect()); emit(&app2, &current); drop(permit); return; },
                Err(e) => { current.status = "Failed".into(); current.error = Some(format!("Could not run yt-dlp: {e}")); emit(&app2, &current); drop(permit); return; }
            }
            current.status = "Downloading".into(); emit(&app2, &current);
            let output_template = safe_filename_template(&dir2);
            let mut cmd = Command::new(&yt_dlp);
            cmd.args(["--encoding", "UTF-8", "--newline", "--progress", "--no-playlist", "--no-overwrites", "--progress-template", "download:%(progress._percent_str)s", "--print", "after_move:FILEPATH:%(filepath)s", "--ffmpeg-location", ffmpeg.to_string_lossy().as_ref(), "-f", "bestaudio/best", "-o", output_template.as_str()]);
            if format != "Original" && format != "Best available" {
                let codec = match format.as_str() { "MP3" => "mp3", "FLAC" => "flac", "WAV" => "wav", _ => "best" };
                if codec != "best" { cmd.args(["-x", "--audio-format", codec]); if codec == "mp3" { let kbps = quality.split_whitespace().next().unwrap_or("320"); if kbps.parse::<u16>().is_ok() { cmd.args(["--audio-quality", format!("{kbps}K").as_str()]); } } }
            }
            cmd.args(["--", current.url.as_str()]).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).kill_on_drop(true);
            hide_console(&mut cmd);
            let child_result = cmd.spawn();
            let mut child = match child_result { Ok(c) => c, Err(e) => { current.status = "Failed".into(); current.error = Some(format!("Could not run yt-dlp: {e}")); emit(&app2, &current); drop(permit); return; } };
            let stdout = child.stdout.take().expect("piped stdout"); let mut lines = BufReader::new(stdout).lines();
            let stderr = child.stderr.take().expect("piped stderr");
            let stderr_task = tokio::spawn(async move {
                let mut stderr_lines = BufReader::new(stderr).lines();
                let mut recent = VecDeque::new();
                while let Ok(Some(line)) = stderr_lines.next_line().await {
                    recent.push_back(line.chars().take(1000).collect::<String>());
                    while recent.len() > 12 { recent.pop_front(); }
                }
                recent.into_iter().collect::<Vec<_>>().join("\n")
            });
            loop {
                tokio::select! {
                    _ = token.cancelled() => { let _ = child.kill().await; stderr_task.abort(); current.status = "Cancelled".into(); emit(&app2, &current); drop(permit); return; },
                    line = lines.next_line() => match line {
                        Ok(Some(line)) => { let line = line.trim(); if let Some(file_path) = line.strip_prefix("FILEPATH:") { current.file_path = Some(file_path.to_owned()); } let value = line.strip_prefix("download:").unwrap_or(line).trim_end_matches('%').trim(); if let Some(percent) = value.parse::<f64>().ok() { current.progress = percent.clamp(0.0,100.0); emit(&app2,&current); } },
                        Ok(None) => break,
                        Err(e) => { current.status="Failed".into(); current.error=Some(e.to_string()); emit(&app2,&current); drop(permit); return; }
                    }
                }
            }
            let status = child.wait().await;
            let stderr_message = stderr_task.await.unwrap_or_default();
            match status { Ok(status) if status.success() => { current.progress=100.0; current.status="Completed".into(); }, Ok(_) => { current.status="Failed".into(); current.error=Some(if stderr_message.trim().is_empty() { "yt-dlp failed without reporting a reason. Check that the source is available and authorized.".into() } else { stderr_message.trim().to_owned() }); }, Err(e) => { current.status="Failed".into(); current.error=Some(e.to_string()); } }
            emit(&app2,&current); drop(permit);
        });
    }
    Ok(())
}

#[tauri::command]
async fn cancel_download(state: State<'_, AppState>, id: String) -> Result<(), String> {
    if let Some(token) = state.cancellations.lock().await.get(&id).cloned() { token.cancel(); Ok(()) } else { Err("Download is not active".into()) }
}
#[tauri::command]
fn open_download_folder(file_path: String, download_directory: String) -> Result<(), String> {
    let download_dir = std::fs::canonicalize(&download_directory).map_err(|e| format!("Cannot locate download folder: {e}"))?;
    if !download_dir.is_dir() { return Err("Download folder is no longer available".into()); }
    let file_to_select = std::fs::canonicalize(&file_path).map_err(|e| format!("Cannot locate downloaded file at '{file_path}': {e}"))?;
    if !file_to_select.is_file() || !file_to_select.starts_with(&download_dir) {
        return Err(format!("Downloaded file is outside its saved download folder: {file_path}"));
    }
    let mut explorer = Command::new("explorer.exe");
    explorer.arg("/select,").arg(file_to_select);
    hide_console(&mut explorer);
    explorer.spawn().map(|_| ()).map_err(|e| format!("Cannot open download folder: {e}"))
}
#[tauri::command]
fn check_tools(app: tauri::AppHandle) -> HashMap<&'static str, bool> {
    let mut result = HashMap::new();
    let found = bundled_tools_dir(&app).is_ok();
    result.insert("ytDlp", found);
    result.insert("ffmpeg", found);
    result
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default().plugin(tauri_plugin_dialog::init()).manage(AppState { cancellations: Mutex::new(HashMap::new()), semaphore: Mutex::new(Arc::new(Semaphore::new(5))) })
        .invoke_handler(tauri::generate_handler![start_downloads,cancel_download,open_download_folder,check_tools])
        .setup(|app| { let handle = app.handle().clone(); tauri::async_runtime::spawn(async move { loop { handle.state::<AppState>().cancellations.lock().await.retain(|_, token| !token.is_cancelled()); tokio::time::sleep(Duration::from_secs(45)).await; } }); Ok(()) })
        .run(tauri::generate_context!()).expect("error while running LoadPleng");
}
