use std::{
    path::{Path, PathBuf},
    time::Duration,
};

#[cfg(target_os = "macos")]
use std::process::Command;

use serde::Serialize;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};

use crate::{locale, models::CodexStatus};

#[cfg(target_os = "macos")]
#[path = "codex_macos.rs"]
mod platform;
#[cfg(target_os = "windows")]
#[path = "codex_windows.rs"]
mod platform;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CodexInstallation {
    pub app_path: PathBuf,
    pub executable: PathBuf,
    pub version: String,
    pub identity: String,
}

pub fn discover() -> Result<CodexInstallation, String> {
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    {
        platform::discover()
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    Err(locale::localize(
        "Codex NN 目前只支持 macOS 和 Windows",
        "Codex NN currently supports only macOS and Windows",
    ))
}

pub fn status() -> CodexStatus {
    match discover() {
        Ok(installation) => CodexStatus {
            installed: true,
            running: is_running(&installation),
            version: Some(installation.version),
            path: Some(installation.app_path.to_string_lossy().into_owned()),
            message: None,
        },
        Err(message) => CodexStatus {
            installed: false,
            running: false,
            version: None,
            path: None,
            message: Some(message),
        },
    }
}

pub fn is_running(installation: &CodexInstallation) -> bool {
    !main_pids(installation).is_empty()
}

pub fn main_pids(installation: &CodexInstallation) -> Vec<u32> {
    let Some(expected) = executable_path_key(&installation.executable) else {
        return Vec::new();
    };
    let mut system = System::new();
    system.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_exe(sysinfo::UpdateKind::Always),
    );
    system
        .processes()
        .iter()
        .filter(|(_, process)| {
            process
                .exe()
                .is_some_and(|path| matches_executable(path, &installation.executable, &expected))
        })
        .map(|(pid, _)| pid.as_u32())
        .collect()
}

pub async fn stop(installation: &CodexInstallation, allow_force: bool) -> Result<(), String> {
    let captured = main_pids(installation);
    if captured.is_empty() {
        return Ok(());
    }
    platform::request_quit(&captured)?;
    if wait_stopped(installation, Duration::from_secs(15)).await {
        return Ok(());
    }
    if !allow_force {
        return Err(locale::localize(
            "Codex 未能在 15 秒内退出，需要明确允许强制重启",
            "Codex did not quit within 15 seconds. Force restart must be explicitly allowed.",
        ));
    }
    platform::force_stop(&captured)?;
    if wait_stopped(installation, Duration::from_secs(5)).await {
        Ok(())
    } else {
        Err(locale::localize(
            "Codex 未能安全退出，请手动关闭后重试",
            "Codex could not quit safely. Close it manually and try again.",
        ))
    }
}

pub fn launch(installation: &CodexInstallation, port: Option<u16>) -> Result<(), String> {
    platform::launch(installation, port)
}

pub fn listener_belongs_to_codex(port: u16, installation: &CodexInstallation) -> bool {
    let listeners = match platform::listener_pids(port) {
        Ok(pids) if !pids.is_empty() => pids,
        _ => return false,
    };
    let roots = main_pids(installation);
    if roots.is_empty() {
        return false;
    }
    let mut system = System::new_all();
    system.refresh_processes(ProcessesToUpdate::All, true);
    listeners
        .into_iter()
        .all(|pid| roots.contains(&pid) || is_descendant(pid, &roots, &system))
}

pub fn select_available_port(preferred: u16) -> Result<u16, String> {
    let end = preferred.saturating_add(100);
    for port in preferred..=end {
        if std::net::TcpListener::bind(("127.0.0.1", port)).is_ok() {
            return Ok(port);
        }
    }
    Err(locale::localize(
        &format!("端口 {preferred} 到 {end} 都已被占用"),
        &format!("Ports {preferred} through {end} are all in use"),
    ))
}

pub fn default_port() -> u16 {
    if cfg!(target_os = "windows") {
        9335
    } else {
        9341
    }
}

fn matches_executable(process_path: &Path, installed_path: &Path, expected: &Path) -> bool {
    let same_name = process_path
        .file_name()
        .zip(installed_path.file_name())
        .is_some_and(|(a, b)| a.eq_ignore_ascii_case(b));
    same_name && executable_path_key(process_path).as_deref() == Some(expected)
}

#[cfg(target_os = "windows")]
fn executable_path_key(path: &Path) -> Option<PathBuf> {
    // A Store package on another volume can be exposed through a WindowsApps junction.
    std::fs::canonicalize(path).ok()
}

#[cfg(not(target_os = "windows"))]
fn executable_path_key(path: &Path) -> Option<PathBuf> {
    let value = path.to_string_lossy().replace('\\', "/");
    Some(if cfg!(target_os = "macos") {
        PathBuf::from(value.to_ascii_lowercase())
    } else {
        PathBuf::from(value)
    })
}

fn is_descendant(pid: u32, roots: &[u32], system: &System) -> bool {
    let mut current = Pid::from_u32(pid);
    for _ in 0..32 {
        let Some(process) = system.process(current) else {
            return false;
        };
        let Some(parent) = process.parent() else {
            return false;
        };
        if roots.contains(&parent.as_u32()) {
            return true;
        }
        if parent == current {
            return false;
        }
        current = parent;
    }
    false
}

async fn wait_stopped(installation: &CodexInstallation, timeout: Duration) -> bool {
    let deadline = tokio::time::Instant::now() + timeout;
    while tokio::time::Instant::now() < deadline {
        if !is_running(installation) {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(200)).await;
    }
    !is_running(installation)
}

#[cfg(target_os = "macos")]
pub(crate) fn spawn(mut command: Command) -> Result<(), String> {
    command.spawn().map(|_| ()).map_err(|error| {
        locale::localize(
            &format!("无法启动 Codex：{error}"),
            &format!("Unable to launch Codex: {error}"),
        )
    })
}

#[cfg(test)]
mod tests {
    use super::select_available_port;

    #[cfg(target_os = "windows")]
    #[test]
    fn store_image_must_resolve_to_the_installed_executable() {
        use super::{executable_path_key, matches_executable};

        let root = tempfile::tempdir().unwrap();
        let other = root.path().join("other");
        std::fs::create_dir(&other).unwrap();
        let image = root.path().join("ChatGPT.exe");
        let lookalike = other.join("ChatGPT.exe");
        std::fs::write(&image, b"official").unwrap();
        std::fs::write(&lookalike, b"other").unwrap();
        let manifest_path = other.join("..").join("ChatGPT.exe");
        let expected = executable_path_key(&manifest_path).unwrap();
        assert!(matches_executable(&image, &manifest_path, &expected));
        assert!(!matches_executable(&lookalike, &manifest_path, &expected));
        std::fs::remove_file(&lookalike).unwrap();
        assert!(!matches_executable(&lookalike, &manifest_path, &expected));
    }

    #[test]
    fn selects_a_free_loopback_port() {
        let occupied = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = occupied.local_addr().unwrap().port();
        if port < u16::MAX {
            assert_ne!(select_available_port(port).unwrap(), port);
        }
    }
}
