use crate::error::AppError;
use chrono::NaiveDate;
use serde::Serialize;
use serde_json::{Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::State;

const STORAGE_FILENAME: &str = "fortune-data.json";
const MAX_STORAGE_FILE_BYTES: u64 = 5 * 1024 * 1024;
const MAX_SAFE_INTEGER: i64 = 9_007_199_254_740_991;

const KEY_MODE1: &str = "fortune_mode1_items";
const KEY_MODE1_WINNERS: &str = "fortune_mode1_winners";
const KEY_MODE1_SPINSEC: &str = "fortune_mode1_spinsec";
const KEY_MODE2: &str = "fortune_mode2_items";
const KEY_MODE2_WINNERS: &str = "fortune_mode2_winners";
const KEY_MODE2_SPINSEC: &str = "fortune_mode2_spinsec";
const KEY_MODE2_BACKLOG: &str = "fortune_mode2_backlog";
const KEY_MODE2_REMOVED: &str = "fortune_mode2_removed";
const KEY_MODE2_TIMER: &str = "fortune_mode2_timer";

#[cfg(windows)]
const ERROR_ACCESS_DENIED: i32 = 5;
#[cfg(windows)]
const ERROR_SHARING_VIOLATION: i32 = 32;
#[cfg(windows)]
const ERROR_LOCK_VIOLATION: i32 = 33;

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
struct WinnerEntry {
    name: String,
    date: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
struct StorageData {
    #[serde(
        rename = "fortune_mode1_items",
        skip_serializing_if = "Option::is_none"
    )]
    mode1_items: Option<Vec<String>>,
    #[serde(
        rename = "fortune_mode1_winners",
        skip_serializing_if = "Option::is_none"
    )]
    mode1_winners: Option<Vec<WinnerEntry>>,
    #[serde(
        rename = "fortune_mode1_spinsec",
        skip_serializing_if = "Option::is_none"
    )]
    mode1_spinsec: Option<i64>,
    #[serde(
        rename = "fortune_mode2_items",
        skip_serializing_if = "Option::is_none"
    )]
    mode2_items: Option<Vec<String>>,
    #[serde(
        rename = "fortune_mode2_winners",
        skip_serializing_if = "Option::is_none"
    )]
    mode2_winners: Option<Vec<WinnerEntry>>,
    #[serde(
        rename = "fortune_mode2_spinsec",
        skip_serializing_if = "Option::is_none"
    )]
    mode2_spinsec: Option<i64>,
    #[serde(
        rename = "fortune_mode2_backlog",
        skip_serializing_if = "Option::is_none"
    )]
    mode2_backlog: Option<Vec<String>>,
    #[serde(
        rename = "fortune_mode2_removed",
        skip_serializing_if = "Option::is_none"
    )]
    mode2_removed: Option<Vec<String>>,
    #[serde(
        rename = "fortune_mode2_timer",
        skip_serializing_if = "Option::is_none"
    )]
    mode2_timer: Option<i64>,
}

impl StorageData {
    fn has_any_key(&self) -> bool {
        self.mode1_items.is_some()
            || self.mode1_winners.is_some()
            || self.mode1_spinsec.is_some()
            || self.mode2_items.is_some()
            || self.mode2_winners.is_some()
            || self.mode2_spinsec.is_some()
            || self.mode2_backlog.is_some()
            || self.mode2_removed.is_some()
            || self.mode2_timer.is_some()
    }

    fn from_value(value: Value) -> Result<Self, AppError> {
        let obj = match value {
            Value::Object(map) => map,
            _ => return Err(AppError::InvalidFormat),
        };

        let mode2_items = parse_optional_names(&obj, KEY_MODE2)?;
        let raw_removed = parse_optional_names(&obj, KEY_MODE2_REMOVED)?;
        let mode2_removed = match (&mode2_items, raw_removed) {
            (Some(items), Some(removed)) => {
                let valid: HashSet<&str> = items.iter().map(String::as_str).collect();
                Some(
                    removed
                        .into_iter()
                        .filter(|name| valid.contains(name.as_str()))
                        .collect(),
                )
            }
            _ => None,
        };

        Ok(Self {
            mode1_items: parse_optional_names(&obj, KEY_MODE1)?,
            mode1_winners: parse_optional_history(&obj, KEY_MODE1_WINNERS)?,
            mode1_spinsec: parse_optional_duration(&obj, KEY_MODE1_SPINSEC)?,
            mode2_items,
            mode2_winners: parse_optional_history(&obj, KEY_MODE2_WINNERS)?,
            mode2_spinsec: parse_optional_duration(&obj, KEY_MODE2_SPINSEC)?,
            mode2_backlog: parse_optional_names(&obj, KEY_MODE2_BACKLOG)?,
            mode2_removed,
            mode2_timer: parse_optional_duration(&obj, KEY_MODE2_TIMER)?,
        })
    }

    fn content_signature(&self) -> Result<String, AppError> {
        Ok(serde_json::to_string(self)?)
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LoadResult {
    data: Option<StorageData>,
    #[serde(skip_serializing_if = "Option::is_none")]
    migrated_from: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    matches: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ChooseLegacyResult {
    data: StorageData,
    #[serde(skip_serializing_if = "Option::is_none")]
    migrated_from: Option<String>,
}

#[derive(Default)]
enum PrefetchState {
    #[default]
    Idle,
    Ready(Box<Result<LoadResult, AppError>>),
    Consumed,
}

#[derive(Default)]
struct StorageIoState {
    migration_choices: Vec<String>,
    prefetch: PrefetchState,
}

const CLOSE_ACK_NONE: u8 = 0;
const CLOSE_ACK_FLUSHING: u8 = 1;
const CLOSE_ACK_DONE: u8 = 2;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CloseAction {
    Allow,
    Ignore,
    StartClose(u64),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CloseFinishAction {
    CloseWindow,
    ConfirmUnsaved,
    None,
}

#[derive(Default)]
pub(crate) struct CloseState {
    pub(crate) pending_writes: usize,
    pub(crate) last_write_failed: bool,
    write_gen: u64,
    flushed_gen: Option<u64>,
    closing: bool,
    force_close: bool,
    confirm_dialog_open: bool,
    close_req_id: u64,
    close_ack_stage: u8,
}

pub(crate) struct AppStorageState {
    file: PathBuf,
    previous_files: Vec<PathBuf>,
    legacy_folders: Vec<PathBuf>,
    io: Mutex<StorageIoState>,
    close: Mutex<CloseState>,
    close_cv: Condvar,
}

struct PendingWriteGuard {
    state: Arc<AppStorageState>,
}

impl Drop for PendingWriteGuard {
    fn drop(&mut self) {
        let mut close = lock_unpoisoned(&self.state.close);
        close.pending_writes = close.pending_writes.saturating_sub(1);
        if close.pending_writes == 0 {
            self.state.close_cv.notify_all();
        }
    }
}

impl AppStorageState {
    pub(crate) fn new() -> Self {
        Self::with_paths(
            profile_file_path(),
            previous_candidate_files(),
            legacy_discovery_folders(),
        )
    }

    fn with_paths(
        file: PathBuf,
        previous_files: Vec<PathBuf>,
        legacy_folders: Vec<PathBuf>,
    ) -> Self {
        Self {
            file,
            previous_files,
            legacy_folders,
            io: Mutex::new(StorageIoState::default()),
            close: Mutex::new(CloseState::default()),
            close_cv: Condvar::new(),
        }
    }

    pub(crate) fn spawn_prefetch(self: &Arc<Self>) {
        let state = Arc::clone(self);
        thread::spawn(move || {
            state.run_prefetch();
        });
    }

    fn run_prefetch(&self) {
        let mut io = lock_unpoisoned(&self.io);
        if !matches!(io.prefetch, PrefetchState::Idle) {
            return;
        }
        let result =
            load_data_with_migration(&self.file, &self.previous_files, &self.legacy_folders);
        io.prefetch = PrefetchState::Ready(Box::new(result));
    }

    fn load_or_consume_prefetch(&self) -> Result<LoadResult, AppError> {
        let mut io = lock_unpoisoned(&self.io);
        let result = match std::mem::replace(&mut io.prefetch, PrefetchState::Consumed) {
            PrefetchState::Ready(res) => (*res)?,
            PrefetchState::Idle | PrefetchState::Consumed => {
                load_data_with_migration(&self.file, &self.previous_files, &self.legacy_folders)?
            }
        };
        io.migration_choices = result.matches.clone().unwrap_or_default();
        Ok(result)
    }

    fn begin_write(self: &Arc<Self>) -> PendingWriteGuard {
        let mut close = lock_unpoisoned(&self.close);
        close.pending_writes += 1;
        close.write_gen = close.write_gen.wrapping_add(1);
        close.flushed_gen = None;
        PendingWriteGuard {
            state: Arc::clone(self),
        }
    }

    fn set_last_write_failed(&self, failed: bool) {
        let mut close = lock_unpoisoned(&self.close);
        close.last_write_failed = failed;
        if failed {
            close.flushed_gen = None;
        }
    }

    pub(crate) fn request_close(&self) -> CloseAction {
        let mut close = lock_unpoisoned(&self.close);
        if close.force_close {
            return CloseAction::Allow;
        }
        if close.pending_writes == 0
            && !close.last_write_failed
            && close.flushed_gen == Some(close.write_gen)
        {
            return CloseAction::Allow;
        }
        if close.closing || close.confirm_dialog_open {
            return CloseAction::Ignore;
        }
        close.closing = true;
        close.flushed_gen = None;
        close.close_req_id = close.close_req_id.wrapping_add(1);
        close.close_ack_stage = CLOSE_ACK_NONE;
        CloseAction::StartClose(close.close_req_id)
    }

    pub(crate) fn ack_close_flush(&self, req_id: u64, pending: bool) {
        let mut close = lock_unpoisoned(&self.close);
        if req_id != close.close_req_id {
            return;
        }
        let next_stage = if pending {
            CLOSE_ACK_FLUSHING
        } else {
            CLOSE_ACK_DONE
        };
        if next_stage > close.close_ack_stage {
            close.close_ack_stage = next_stage;
            self.close_cv.notify_all();
        }
    }

    pub(crate) fn finish_close_wait(
        &self,
        req_id: u64,
        ack_timeout: Duration,
        flush_timeout: Duration,
    ) -> CloseFinishAction {
        let mut close = lock_unpoisoned(&self.close);
        let (guard, _) = self
            .close_cv
            .wait_timeout_while(close, ack_timeout, |state| {
                state.close_req_id == req_id && state.close_ack_stage == CLOSE_ACK_NONE
            })
            .unwrap_or_else(|err| err.into_inner());
        close = guard;

        if close.close_req_id == req_id && close.close_ack_stage == CLOSE_ACK_FLUSHING {
            let (guard, _) = self
                .close_cv
                .wait_timeout_while(close, flush_timeout, |state| {
                    state.close_req_id == req_id && state.close_ack_stage == CLOSE_ACK_FLUSHING
                })
                .unwrap_or_else(|err| err.into_inner());
            close = guard;
        }

        close = self
            .close_cv
            .wait_while(close, |state| state.pending_writes > 0)
            .unwrap_or_else(|err| err.into_inner());

        close.closing = false;
        if close.last_write_failed {
            if !close.confirm_dialog_open {
                close.confirm_dialog_open = true;
                CloseFinishAction::ConfirmUnsaved
            } else {
                CloseFinishAction::None
            }
        } else {
            close.flushed_gen = Some(close.write_gen);
            CloseFinishAction::CloseWindow
        }
    }

    pub(crate) fn resolve_confirm_close(&self, close_without_save: bool) -> bool {
        let mut close = lock_unpoisoned(&self.close);
        close.confirm_dialog_open = false;
        if close_without_save {
            close.last_write_failed = false;
            close.force_close = true;
            true
        } else {
            close.flushed_gen = None;
            false
        }
    }

    pub(crate) fn wait_until_writes_finish(&self) -> MutexGuard<'_, CloseState> {
        let guard = lock_unpoisoned(&self.close);
        self.close_cv
            .wait_while(guard, |state| state.pending_writes > 0)
            .unwrap_or_else(|err| err.into_inner())
    }
}

fn lock_unpoisoned<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|err| err.into_inner())
}

fn parse_whole_seconds(value: &Value) -> Option<i64> {
    let parsed = match value {
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                i
            } else if let Some(u) = n.as_u64() {
                i64::try_from(u).ok()?
            } else {
                let f = n.as_f64()?;
                if !f.is_finite() || f.fract() != 0.0 || f.abs() > MAX_SAFE_INTEGER as f64 {
                    return None;
                }
                f as i64
            }
        }
        Value::String(s) => {
            let trimmed = s.trim();
            if trimmed.is_empty() || !trimmed.bytes().all(|b| b.is_ascii_digit()) {
                return None;
            }
            trimmed.parse::<i64>().ok()?
        }
        _ => return None,
    };

    if (0..=MAX_SAFE_INTEGER).contains(&parsed) {
        Some(parsed)
    } else {
        None
    }
}

fn parse_optional_duration(
    obj: &Map<String, Value>,
    key: &'static str,
) -> Result<Option<i64>, AppError> {
    let Some(value) = obj.get(key) else {
        return Ok(None);
    };
    let duration = parse_whole_seconds(value).ok_or(AppError::InvalidValue(key))?;
    Ok(Some(duration.max(1)))
}

fn parse_optional_names(
    obj: &Map<String, Value>,
    key: &'static str,
) -> Result<Option<Vec<String>>, AppError> {
    let Some(value) = obj.get(key) else {
        return Ok(None);
    };
    let arr = value.as_array().ok_or(AppError::InvalidValue(key))?;
    let mut seen = HashSet::with_capacity(arr.len());
    let mut normalized = Vec::with_capacity(arr.len());

    for item in arr {
        let raw = item.as_str().ok_or(AppError::InvalidValue(key))?;
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Err(AppError::InvalidValue(key));
        }
        if seen.insert(trimmed) {
            normalized.push(trimmed.to_owned());
        }
    }

    Ok(Some(normalized))
}

fn parse_optional_history(
    obj: &Map<String, Value>,
    key: &'static str,
) -> Result<Option<Vec<WinnerEntry>>, AppError> {
    let Some(value) = obj.get(key) else {
        return Ok(None);
    };
    let arr = value.as_array().ok_or(AppError::InvalidValue(key))?;
    let mut normalized = Vec::with_capacity(arr.len());

    for item in arr {
        let map = item.as_object().ok_or(AppError::InvalidValue(key))?;
        let name = map
            .get("name")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or(AppError::InvalidValue(key))?;
        let date = map
            .get("date")
            .and_then(Value::as_str)
            .filter(|d| is_valid_date(d))
            .ok_or(AppError::InvalidValue(key))?;
        normalized.push(WinnerEntry {
            name: name.to_owned(),
            date: date.to_owned(),
        });
    }

    Ok(Some(normalized))
}

fn parse_ascii_digits(bytes: &[u8]) -> Option<u32> {
    let mut value: u32 = 0;
    for &b in bytes {
        if !b.is_ascii_digit() {
            return None;
        }
        value = value * 10 + u32::from(b - b'0');
    }
    Some(value)
}

/// Validates RFC 3339, naive ISO datetime, and ISO calendar date — aligned with JS `storageSchema.js`.
fn is_valid_date(date: &str) -> bool {
    let bytes = date.as_bytes();
    if bytes.len() < 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return false;
    }
    let (Some(year), Some(month), Some(day)) = (
        parse_ascii_digits(&bytes[0..4]),
        parse_ascii_digits(&bytes[5..7]),
        parse_ascii_digits(&bytes[8..10]),
    ) else {
        return false;
    };
    if NaiveDate::from_ymd_opt(year as i32, month, day).is_none() {
        return false;
    }
    if bytes.len() == 10 {
        return true;
    }
    if bytes.len() < 19
        || !matches!(bytes[10], b'T' | b't')
        || bytes[13] != b':'
        || bytes[16] != b':'
    {
        return false;
    }
    let (Some(hour), Some(minute), Some(second)) = (
        parse_ascii_digits(&bytes[11..13]),
        parse_ascii_digits(&bytes[14..16]),
        parse_ascii_digits(&bytes[17..19]),
    ) else {
        return false;
    };
    if hour > 23 || minute > 59 || second > 59 {
        return false;
    }

    let mut rest = &bytes[19..];
    if let Some(after_dot) = rest.strip_prefix(b".") {
        let frac_len = after_dot.iter().take_while(|b| b.is_ascii_digit()).count();
        if frac_len == 0 {
            return false;
        }
        rest = &after_dot[frac_len..];
    }

    match rest {
        [] | [b'Z'] | [b'z'] => true,
        [b'+' | b'-', h1, h2, b':', m1, m2] => {
            matches!(
                (parse_ascii_digits(&[*h1, *h2]), parse_ascii_digits(&[*m1, *m2])),
                (Some(h), Some(m)) if h <= 23 && m <= 59
            )
        }
        _ => false,
    }
}

fn parse_legacy_storage(contents: &str) -> Result<StorageData, AppError> {
    let stripped = contents.strip_prefix('\u{FEFF}').unwrap_or(contents);
    let parsed: Value = serde_json::from_str(stripped)?;
    let normalized = StorageData::from_value(parsed)?;
    if !normalized.has_any_key() {
        return Err(AppError::NoFortuneData);
    }
    Ok(normalized)
}

fn read_data(file: &Path) -> Result<Option<StorageData>, AppError> {
    let meta = match fs::metadata(file) {
        Ok(meta) => meta,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(source) => {
            return Err(AppError::ReadFailed {
                path: file.to_path_buf(),
                source,
            });
        }
    };

    if meta.len() > MAX_STORAGE_FILE_BYTES {
        return Err(AppError::CorruptDataFile {
            path: file.to_path_buf(),
            reason: Box::new(AppError::FileTooLarge),
        });
    }

    let raw = match fs::read_to_string(file) {
        Ok(contents) => contents,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(source) => {
            return Err(AppError::ReadFailed {
                path: file.to_path_buf(),
                source,
            });
        }
    };

    let stripped = raw.strip_prefix('\u{FEFF}').unwrap_or(&raw);
    let parsed: Value =
        serde_json::from_str(stripped).map_err(|err| AppError::CorruptDataFile {
            path: file.to_path_buf(),
            reason: Box::new(AppError::Json(err)),
        })?;

    StorageData::from_value(parsed)
        .map(Some)
        .map_err(|err| AppError::CorruptDataFile {
            path: file.to_path_buf(),
            reason: Box::new(err),
        })
}

fn read_legacy_file_strict(file: &Path) -> Result<StorageData, AppError> {
    let meta = fs::symlink_metadata(file)?;
    if !meta.is_file() {
        return Err(AppError::NotAFile);
    }
    if meta.len() > MAX_STORAGE_FILE_BYTES {
        return Err(AppError::FileTooLarge);
    }
    let contents = fs::read_to_string(file)?;
    parse_legacy_storage(&contents)
}

fn read_legacy_file_best_effort(file: &Path) -> Option<StorageData> {
    let meta = fs::symlink_metadata(file).ok()?;
    if !meta.is_file() || meta.len() > MAX_STORAGE_FILE_BYTES {
        return None;
    }
    let contents = fs::read_to_string(file).ok()?;
    parse_legacy_storage(&contents).ok()
}

fn is_retryable_rename_error(err: &io::Error) -> bool {
    if err.kind() == io::ErrorKind::PermissionDenied {
        return true;
    }
    #[cfg(windows)]
    {
        matches!(
            err.raw_os_error(),
            Some(ERROR_ACCESS_DENIED | ERROR_SHARING_VIOLATION | ERROR_LOCK_VIOLATION)
        )
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn rename_with_retry(from: &Path, to: &Path) -> io::Result<()> {
    const ATTEMPTS: u32 = 5;
    let mut attempt = 0;
    loop {
        match fs::rename(from, to) {
            Ok(()) => return Ok(()),
            Err(err) if is_retryable_rename_error(&err) && attempt + 1 < ATTEMPTS => {
                thread::sleep(Duration::from_millis(20u64 << attempt));
                attempt += 1;
            }
            Err(err) => return Err(err),
        }
    }
}

struct TempFileGuard {
    path: PathBuf,
    armed: bool,
}

impl TempFileGuard {
    fn new(path: PathBuf) -> Self {
        Self { path, armed: true }
    }

    fn disarm(&mut self) {
        self.armed = false;
    }
}

impl Drop for TempFileGuard {
    fn drop(&mut self) {
        if self.armed {
            let _ = fs::remove_file(&self.path);
        }
    }
}

fn write_data(file: &Path, data: &StorageData) -> Result<(), AppError> {
    let contents = serde_json::to_string_pretty(data)?;

    if let Some(parent) = file.parent() {
        fs::create_dir_all(parent).map_err(|err| AppError::SaveFailed {
            path: file.to_path_buf(),
            reason: err.to_string(),
        })?;
    }

    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let mut tmp_name = file.as_os_str().to_os_string();
    tmp_name.push(format!(".{}-{}-{}.tmp", std::process::id(), nanos, seq));
    let tmp_path = PathBuf::from(tmp_name);
    let mut guard = TempFileGuard::new(tmp_path.clone());

    let write_result = (|| -> io::Result<()> {
        let mut handle = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)?;
        handle.write_all(contents.as_bytes())?;
        handle.sync_all()?;
        drop(handle);
        rename_with_retry(&tmp_path, file)
    })();

    match write_result {
        Ok(()) => {
            guard.disarm();
            Ok(())
        }
        Err(err) => Err(AppError::SaveFailed {
            path: file.to_path_buf(),
            reason: err.to_string(),
        }),
    }
}

fn normalize_path_key(path: &Path) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

fn collect_legacy_paths(folders: &[PathBuf]) -> Vec<PathBuf> {
    let mut seen_folders = HashSet::new();
    let mut paths = Vec::new();
    for folder in folders {
        if !seen_folders.insert(folder.clone()) {
            continue;
        }
        paths.push(folder.join(STORAGE_FILENAME));
        if let Ok(entries) = fs::read_dir(folder) {
            for entry in entries.flatten() {
                if entry.file_type().is_ok_and(|file_type| file_type.is_dir()) {
                    paths.push(entry.path().join(STORAGE_FILENAME));
                }
            }
        }
    }
    paths
}

fn load_data_with_migration(
    file: &Path,
    previous_files: &[PathBuf],
    folders: &[PathBuf],
) -> Result<LoadResult, AppError> {
    if let Some(saved) = read_data(file)? {
        return Ok(LoadResult {
            data: Some(saved),
            migrated_from: None,
            matches: None,
        });
    }

    let mut visited = HashSet::new();
    visited.insert(normalize_path_key(file));

    let mut check_candidate = |source: &Path| -> Option<(String, StorageData)> {
        let key = normalize_path_key(source);
        if !visited.insert(key) {
            return None;
        }
        let path_str = source.to_str()?.to_owned();
        let data = read_legacy_file_best_effort(source)?;
        Some((path_str, data))
    };

    for source in previous_files {
        if let Some((path_str, data)) = check_candidate(source) {
            write_data(file, &data)?;
            return Ok(LoadResult {
                data: Some(data),
                migrated_from: Some(path_str),
                matches: None,
            });
        }
    }

    let mut unique: HashMap<String, (String, StorageData)> = HashMap::new();
    let mut order: Vec<String> = Vec::new();
    for candidate_path in collect_legacy_paths(folders) {
        let Some((path_str, data)) = check_candidate(&candidate_path) else {
            continue;
        };
        let Ok(sig) = data.content_signature() else {
            continue;
        };
        if let std::collections::hash_map::Entry::Vacant(slot) = unique.entry(sig.clone()) {
            order.push(sig);
            slot.insert((path_str, data));
        }
    }

    if let [only] = order.as_slice() {
        if let Some((path_str, data)) = unique.remove(only) {
            write_data(file, &data)?;
            return Ok(LoadResult {
                data: Some(data),
                migrated_from: Some(path_str),
                matches: None,
            });
        }
    }

    let matches: Vec<String> = order
        .into_iter()
        .filter_map(|sig| unique.remove(&sig).map(|(path, _)| path))
        .collect();

    Ok(LoadResult {
        data: None,
        migrated_from: None,
        matches: Some(matches),
    })
}

fn data_dir_override() -> Option<PathBuf> {
    parse_data_dir_override(std::env::var_os("FORTUNE_DATA_DIR"))
}

fn parse_data_dir_override(value: Option<std::ffi::OsString>) -> Option<PathBuf> {
    value
        .filter(|v| v.to_str().map_or(!v.is_empty(), |s| !s.trim().is_empty()))
        .map(PathBuf::from)
}

/// Keeps the profile under `%APPDATA%/fortune-wheel/fortune-data.json` for backward
/// compatibility with pre-Tauri releases instead of Tauri's `com.fortune.wheel` folder.
fn profile_file_path() -> PathBuf {
    if let Some(override_dir) = data_dir_override() {
        return override_dir.join(STORAGE_FILENAME);
    }
    let base = dirs::config_dir()
        .or_else(dirs::data_dir)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("fortune-wheel").join(STORAGE_FILENAME)
}

fn previous_candidate_files() -> Vec<PathBuf> {
    if data_dir_override().is_some() {
        return Vec::new();
    }
    let mut files = Vec::new();
    if let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(Path::to_path_buf))
    {
        files.push(dir.join(STORAGE_FILENAME));
    }
    files
}

fn legacy_discovery_folders() -> Vec<PathBuf> {
    if data_dir_override().is_some() {
        return Vec::new();
    }
    [
        dirs::document_dir(),
        dirs::download_dir(),
        dirs::desktop_dir(),
    ]
    .into_iter()
    .flatten()
    .collect()
}

#[tauri::command]
pub(crate) async fn storage_load(
    state: State<'_, Arc<AppStorageState>>,
) -> Result<LoadResult, AppError> {
    let st = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || st.load_or_consume_prefetch())
        .await
        .map_err(|err| AppError::TaskJoin(err.to_string()))?
}

impl AppStorageState {
    fn choose_legacy_inner(&self, source: Option<String>) -> Result<ChooseLegacyResult, AppError> {
        let mut io = lock_unpoisoned(&self.io);
        if source
            .as_deref()
            .is_some_and(|src| !io.migration_choices.iter().any(|item| item == src))
        {
            return Err(AppError::InvalidLegacyChoice);
        }
        if let Some(saved) = read_data(&self.file)? {
            io.migration_choices.clear();
            return Ok(ChooseLegacyResult {
                data: saved,
                migrated_from: None,
            });
        }
        let data = match &source {
            None => StorageData::default(),
            Some(src) => read_legacy_file_strict(Path::new(src))?,
        };
        write_data(&self.file, &data)?;
        self.set_last_write_failed(false);
        io.migration_choices.clear();
        Ok(ChooseLegacyResult {
            data,
            migrated_from: source,
        })
    }

    fn save_inner(&self, data: Value, is_migration: bool) -> Result<(), AppError> {
        let normalized = match StorageData::from_value(data) {
            Ok(data) => data,
            Err(err) => {
                if !is_migration {
                    self.set_last_write_failed(true);
                }
                return Err(err);
            }
        };
        let _io = lock_unpoisoned(&self.io);
        match write_data(&self.file, &normalized) {
            Ok(()) => {
                self.set_last_write_failed(false);
                Ok(())
            }
            Err(err) => {
                if !is_migration {
                    self.set_last_write_failed(true);
                }
                Err(err)
            }
        }
    }
}

#[tauri::command]
pub(crate) async fn storage_choose_legacy(
    state: State<'_, Arc<AppStorageState>>,
    source: Option<String>,
) -> Result<ChooseLegacyResult, AppError> {
    let st = Arc::clone(&state);
    let write_guard = st.begin_write();
    tauri::async_runtime::spawn_blocking(move || {
        let _write_guard = write_guard;
        st.choose_legacy_inner(source)
    })
    .await
    .map_err(|err| AppError::TaskJoin(err.to_string()))?
}

#[tauri::command]
pub(crate) async fn storage_save(
    state: State<'_, Arc<AppStorageState>>,
    data: Value,
    migration: Option<bool>,
) -> Result<(), AppError> {
    let is_migration = migration.unwrap_or(false);
    let st = Arc::clone(&state);
    let write_guard = st.begin_write();
    tauri::async_runtime::spawn_blocking(move || {
        let _write_guard = write_guard;
        st.save_inner(data, is_migration)
    })
    .await
    .map_err(|err| AppError::TaskJoin(err.to_string()))?
}

#[tauri::command]
pub(crate) fn storage_ack_close(
    state: State<'_, Arc<AppStorageState>>,
    req_id: u64,
    pending: bool,
) {
    state.ack_close_flush(req_id, pending);
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(prefix: &str) -> Self {
            let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
            let nanos = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let path = std::env::temp_dir().join(format!("{prefix}-{nanos}-{seq}"));
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }

        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn normalizes_and_validates_storage() {
        let raw = json!({
            KEY_MODE1: [" A ", "A", "B"],
            KEY_MODE2_TIMER: "3",
            KEY_MODE1_WINNERS: [{ "name": " Alice ", "date": "2026-12-09T12:00:00.000Z", "extra": 1 }],
            KEY_MODE2_REMOVED: ["Orphan"],
            "unknown_key": true
        });
        let normalized = StorageData::from_value(raw).unwrap();
        assert_eq!(normalized.mode1_items, Some(vec!["A".into(), "B".into()]));
        assert_eq!(normalized.mode2_timer, Some(3));
        assert_eq!(
            normalized.mode1_winners,
            Some(vec![WinnerEntry {
                name: "Alice".into(),
                date: "2026-12-09T12:00:00.000Z".into(),
            }])
        );
        assert!(normalized.mode2_removed.is_none());

        assert!(StorageData::from_value(json!({ KEY_MODE1: null })).is_err());
        assert!(StorageData::from_value(json!({ KEY_MODE2_TIMER: -5 })).is_err());
        assert!(StorageData::from_value(json!({
            KEY_MODE2_WINNERS: [{ "name": "A", "date": "not-a-date" }]
        }))
        .is_err());
    }

    #[test]
    fn validates_dates_strictly_in_parity_with_js_schema() {
        for valid in [
            "2024-02-29",
            "2026-12-09",
            "2026-12-09t12:00:00z",
            "2026-12-09T12:00:00.123456+03:00",
            "2026-12-09T23:59:59",
            "2026-12-09t00:00:00",
        ] {
            assert!(is_valid_date(valid), "expected valid date: {valid}");
        }

        for invalid in [
            "2026-02-30",
            "2026-02-29",
            "2026-04-31",
            "2026-13-01",
            "2026-12-09 12:00:00Z",
            "2026-12-09T24:00:00Z",
            "2026-12-09T12:00:60Z",
            "2026-12-09T12:00:00+24:00",
            "2026-12-09T12:00:00.",
        ] {
            assert!(!is_valid_date(invalid), "expected invalid date: {invalid}");
        }
    }

    #[test]
    fn writes_reads_and_migrates_atomically() {
        let dir = TempDir::new("fortune-tauri-test");
        let profile = dir.path().join("profile.json");
        let legacy = dir.path().join("fortune-data.json");

        fs::write(
            &legacy,
            format!(
                "\u{FEFF}{}",
                json!({ KEY_MODE1: ["A", "B"], KEY_MODE2: ["X", "Y"] })
            ),
        )
        .unwrap();

        let res = load_data_with_migration(&profile, std::slice::from_ref(&legacy), &[]).unwrap();
        assert!(res.migrated_from.is_some());
        let expected = StorageData {
            mode1_items: Some(vec!["A".into(), "B".into()]),
            mode2_items: Some(vec!["X".into(), "Y".into()]),
            ..StorageData::default()
        };
        assert_eq!(read_data(&profile).unwrap().unwrap(), expected);

        let updated = StorageData {
            mode1_items: Some(vec!["A".into(), "B".into(), "C".into()]),
            ..StorageData::default()
        };
        write_data(&profile, &updated).unwrap();
        assert_eq!(read_data(&profile).unwrap().unwrap(), updated);
    }

    #[test]
    fn preserves_corrupt_profile_and_handles_ambiguous_or_oversized_legacy() {
        let dir = TempDir::new("fortune-tauri-edge");
        let sub1 = dir.path().join("old1");
        let sub2 = dir.path().join("old2");
        fs::create_dir_all(&sub1).unwrap();
        fs::create_dir_all(&sub2).unwrap();

        let profile = dir.path().join("profile.json");
        fs::write(&profile, "{\"fortune_mode1_items\":").unwrap();
        assert!(read_data(&profile).is_err());
        assert_eq!(
            fs::read_to_string(&profile).unwrap(),
            "{\"fortune_mode1_items\":"
        );
        fs::remove_file(&profile).unwrap();

        fs::write(
            sub1.join(STORAGE_FILENAME),
            json!({ KEY_MODE1: ["A"] }).to_string(),
        )
        .unwrap();
        fs::write(
            sub2.join(STORAGE_FILENAME),
            json!({ KEY_MODE1: ["B"] }).to_string(),
        )
        .unwrap();
        let ambiguous =
            load_data_with_migration(&profile, &[], &[dir.path().to_path_buf()]).unwrap();
        assert!(ambiguous.data.is_none());
        assert_eq!(ambiguous.matches.unwrap().len(), 2);
        assert!(read_data(&profile).unwrap().is_none());

        let huge = dir.path().join("huge.json");
        fs::write(&huge, vec![b' '; (MAX_STORAGE_FILE_BYTES + 1) as usize]).unwrap();
        assert!(read_legacy_file_strict(&huge).is_err());
        assert!(read_data(&huge).is_err());
    }

    #[test]
    fn prefetch_preserves_error_variant_and_never_caches_stale_result_after_load() {
        // Case A: prefetch runs before load, surfaces exact CorruptDataFile variant, and retry reloads fresh data.
        let dir_a = TempDir::new("fortune-prefetch-a");
        let profile_a = dir_a.path().join("profile.json");
        fs::write(&profile_a, "{bad json").unwrap();

        let state_a = AppStorageState::with_paths(profile_a.clone(), Vec::new(), Vec::new());
        state_a.run_prefetch();
        assert!(matches!(
            state_a.load_or_consume_prefetch(),
            Err(AppError::CorruptDataFile { .. })
        ));

        fs::write(&profile_a, json!({ KEY_MODE1: ["Recovered"] }).to_string()).unwrap();
        let retried_a = state_a.load_or_consume_prefetch().unwrap();
        assert_eq!(
            retried_a.data.unwrap().mode1_items,
            Some(vec!["Recovered".into()])
        );

        // Case B: load runs BEFORE prefetch thread executes; late prefetch must be a no-op so retry reads fixed file.
        let dir_b = TempDir::new("fortune-prefetch-b");
        let profile_b = dir_b.path().join("profile.json");
        fs::write(&profile_b, "{bad json").unwrap();

        let state_b = AppStorageState::with_paths(profile_b.clone(), Vec::new(), Vec::new());
        assert!(matches!(
            state_b.load_or_consume_prefetch(),
            Err(AppError::CorruptDataFile { .. })
        ));
        // Late prefetch runs while file is still corrupt — must not populate stale cache.
        state_b.run_prefetch();

        fs::write(&profile_b, json!({ KEY_MODE1: ["Fresh"] }).to_string()).unwrap();
        let retried_b = state_b.load_or_consume_prefetch().unwrap();
        assert_eq!(
            retried_b.data.unwrap().mode1_items,
            Some(vec!["Fresh".into()])
        );
    }

    #[test]
    fn pending_write_guard_decrements_and_notifies_on_drop() {
        let state = Arc::new(AppStorageState::new());
        let guard = state.begin_write();
        assert_eq!(lock_unpoisoned(&state.close).pending_writes, 1);
        drop(guard);
        assert_eq!(lock_unpoisoned(&state.close).pending_writes, 0);
    }

    #[test]
    fn parse_data_dir_override_ignores_empty_and_whitespace() {
        use std::ffi::OsString;
        assert_eq!(parse_data_dir_override(None), None);
        assert_eq!(parse_data_dir_override(Some(OsString::from(""))), None);
        assert_eq!(
            parse_data_dir_override(Some(OsString::from("   \t\n "))),
            None
        );
        assert_eq!(
            parse_data_dir_override(Some(OsString::from("D:\\custom\\dir"))),
            Some(PathBuf::from("D:\\custom\\dir"))
        );
    }

    #[test]
    fn close_flow_waits_for_frontend_flush_and_protects_new_writes() {
        let state = Arc::new(AppStorageState::new());
        let CloseAction::StartClose(req_id) = state.request_close() else {
            panic!("expected StartClose");
        };
        assert_eq!(state.request_close(), CloseAction::Ignore);

        let st = Arc::clone(&state);
        let waiter = thread::spawn(move || {
            st.finish_close_wait(req_id, Duration::from_millis(500), Duration::from_secs(5))
        });

        // Frontend acknowledges pending flush, then starts a write before finishing flush.
        state.ack_close_flush(req_id, true);
        let write_guard = state.begin_write();
        state.ack_close_flush(req_id, false);
        assert!(!waiter.is_finished());

        drop(write_guard);
        assert_eq!(waiter.join().unwrap(), CloseFinishAction::CloseWindow);

        // Clean close is allowed while no new write starts.
        assert_eq!(state.request_close(), CloseAction::Allow);

        // If a new write starts before the window closes, close must NOT be allowed immediately.
        let late_write = state.begin_write();
        assert!(matches!(state.request_close(), CloseAction::StartClose(_)));
        drop(late_write);
    }

    #[test]
    fn close_flow_handles_out_of_order_ack_and_unresponsive_frontend() {
        let state = Arc::new(AppStorageState::new());
        let CloseAction::StartClose(req_id) = state.request_close() else {
            panic!("expected StartClose");
        };

        // Out-of-order: Done arrives before Flushing; late Flushing must not stall close.
        state.ack_close_flush(req_id, false);
        state.ack_close_flush(req_id, true);
        assert_eq!(
            state.finish_close_wait(req_id, Duration::from_millis(50), Duration::from_secs(5)),
            CloseFinishAction::CloseWindow
        );

        // Unresponsive frontend (no ack at all) falls through after ack_timeout without hanging.
        let state_timeout = Arc::new(AppStorageState::new());
        let CloseAction::StartClose(req2) = state_timeout.request_close() else {
            panic!("expected StartClose");
        };
        let timeout = Duration::from_millis(20);
        assert_eq!(
            state_timeout.finish_close_wait(req2, timeout, timeout),
            CloseFinishAction::CloseWindow
        );
    }

    #[test]
    fn close_flow_prompts_on_failed_write_and_honors_confirm_choice() {
        let dir = TempDir::new("fortune-close-fail");
        let state = Arc::new(AppStorageState::with_paths(
            dir.path().join("profile.json"),
            Vec::new(),
            Vec::new(),
        ));

        // Validation error on a user save must mark last_write_failed = true.
        assert!(state.save_inner(json!({ KEY_MODE1: null }), false).is_err());
        assert!(lock_unpoisoned(&state.close).last_write_failed);

        let CloseAction::StartClose(req_id) = state.request_close() else {
            panic!("expected StartClose");
        };
        state.ack_close_flush(req_id, false);
        assert_eq!(
            state.finish_close_wait(req_id, Duration::from_millis(50), Duration::from_millis(50)),
            CloseFinishAction::ConfirmUnsaved
        );
        // While confirmation dialog is open, repeated close requests are ignored.
        assert_eq!(state.request_close(), CloseAction::Ignore);

        // User chooses "Stay": dialog closes, next close request still requires confirmation.
        assert!(!state.resolve_confirm_close(false));
        let CloseAction::StartClose(req2) = state.request_close() else {
            panic!("expected StartClose after stay");
        };
        state.ack_close_flush(req2, false);
        assert_eq!(
            state.finish_close_wait(req2, Duration::from_millis(50), Duration::from_millis(50)),
            CloseFinishAction::ConfirmUnsaved
        );

        // User chooses "Close without saving": force_close allows immediate close.
        assert!(state.resolve_confirm_close(true));
        assert_eq!(state.request_close(), CloseAction::Allow);
    }

    #[test]
    fn migration_and_choose_legacy_failures_do_not_flag_unsaved_user_edits() {
        let dir = TempDir::new("fortune-migration-fail");
        // Point target file at an existing directory so write_data fails deterministically.
        let unwritable_target = dir.path().join("as-dir");
        fs::create_dir_all(&unwritable_target).unwrap();

        let state = Arc::new(AppStorageState::with_paths(
            unwritable_target,
            Vec::new(),
            Vec::new(),
        ));

        assert!(state.save_inner(json!({ KEY_MODE1: null }), true).is_err());
        assert!(!lock_unpoisoned(&state.close).last_write_failed);

        assert!(state.save_inner(json!({ KEY_MODE1: ["A"] }), true).is_err());
        assert!(!lock_unpoisoned(&state.close).last_write_failed);

        assert!(matches!(
            state.choose_legacy_inner(Some("not-in-choices.json".into())),
            Err(AppError::InvalidLegacyChoice)
        ));
        assert!(!lock_unpoisoned(&state.close).last_write_failed);

        // Skipping legacy migration (source = None) tries to write `{}` to the directory and fails,
        // without falsely marking unsaved user edits.
        assert!(state.choose_legacy_inner(None).is_err());
        assert!(!lock_unpoisoned(&state.close).last_write_failed);
    }
}
