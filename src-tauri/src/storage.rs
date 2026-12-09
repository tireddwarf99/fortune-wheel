use chrono::DateTime;
use serde::Serialize;
use serde_json::{Map, Number, Value};
use std::collections::{HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const STORAGE_FILENAME: &str = "fortune-data.json";
pub const MAX_STORAGE_FILE_BYTES: u64 = 5 * 1024 * 1024;
const MAX_SAFE_INTEGER: i64 = 9_007_199_254_740_991;

pub const KEY_MODE1: &str = "fortune_mode1_items";
pub const KEY_MODE1_WINNERS: &str = "fortune_mode1_winners";
pub const KEY_MODE1_SPINSEC: &str = "fortune_mode1_spinsec";
pub const KEY_MODE2: &str = "fortune_mode2_items";
pub const KEY_MODE2_WINNERS: &str = "fortune_mode2_winners";
pub const KEY_MODE2_SPINSEC: &str = "fortune_mode2_spinsec";
pub const KEY_MODE2_BACKLOG: &str = "fortune_mode2_backlog";
pub const KEY_MODE2_REMOVED: &str = "fortune_mode2_removed";
pub const KEY_MODE2_TIMER: &str = "fortune_mode2_timer";

const NAMES_KEYS: &[&str] = &[KEY_MODE1, KEY_MODE2, KEY_MODE2_BACKLOG, KEY_MODE2_REMOVED];
const HISTORY_KEYS: &[&str] = &[KEY_MODE1_WINNERS, KEY_MODE2_WINNERS];
const DURATION_KEYS: &[&str] = &[KEY_MODE1_SPINSEC, KEY_MODE2_SPINSEC, KEY_MODE2_TIMER];
pub const STORAGE_KEYS: &[&str] = &[
    KEY_MODE1,
    KEY_MODE2,
    KEY_MODE2_BACKLOG,
    KEY_MODE2_REMOVED,
    KEY_MODE1_WINNERS,
    KEY_MODE2_WINNERS,
    KEY_MODE1_SPINSEC,
    KEY_MODE2_SPINSEC,
    KEY_MODE2_TIMER,
];

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadResult {
    pub data: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub migrated_from: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub matches: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChooseLegacyResult {
    pub data: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub migrated_from: Option<String>,
}

fn parse_whole_seconds(value: &Value) -> Option<i64> {
    let parsed = match value {
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                i
            } else if let Some(u) = n.as_u64() {
                i64::try_from(u).ok()?
            } else if let Some(f) = n.as_f64() {
                if !f.is_finite() || f.fract() != 0.0 || f.abs() > MAX_SAFE_INTEGER as f64 {
                    return None;
                }
                f as i64
            } else {
                return None;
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

    if (-MAX_SAFE_INTEGER..=MAX_SAFE_INTEGER).contains(&parsed) {
        Some(parsed)
    } else {
        None
    }
}

fn is_valid_date(date: &str) -> bool {
    DateTime::parse_from_rfc3339(date).is_ok()
        || chrono::NaiveDateTime::parse_from_str(date, "%Y-%m-%dT%H:%M:%S%.f").is_ok()
        || chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d").is_ok()
}

pub fn normalize_storage(value: Value) -> Result<Value, String> {
    let obj = match value {
        Value::Object(map) => map,
        _ => return Err("Некорректный формат файла данных.".into()),
    };

    let mut result = obj.clone();

    for &key in STORAGE_KEYS {
        let Some(entry_val) = obj.get(key) else {
            continue;
        };

        if DURATION_KEYS.contains(&key) {
            let duration = parse_whole_seconds(entry_val)
                .ok_or_else(|| format!("Некорректное значение: {key}"))?;
            result.insert(key.into(), Value::Number(Number::from(duration.max(1))));
        } else if NAMES_KEYS.contains(&key) {
            let arr = entry_val
                .as_array()
                .ok_or_else(|| format!("Некорректное значение: {key}"))?;
            let mut seen = HashSet::with_capacity(arr.len());
            let mut normalized = Vec::with_capacity(arr.len());
            for item in arr {
                let raw = item
                    .as_str()
                    .ok_or_else(|| format!("Некорректное значение: {key}"))?;
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    return Err(format!("Некорректное значение: {key}"));
                }
                if seen.insert(trimmed.to_owned()) {
                    normalized.push(Value::String(trimmed.to_owned()));
                }
            }
            result.insert(key.into(), Value::Array(normalized));
        } else if HISTORY_KEYS.contains(&key) {
            let arr = entry_val
                .as_array()
                .ok_or_else(|| format!("Некорректное значение: {key}"))?;
            let mut normalized = Vec::with_capacity(arr.len());
            for item in arr {
                let map = item
                    .as_object()
                    .ok_or_else(|| format!("Некорректное значение: {key}"))?;
                let name = map
                    .get("name")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| format!("Некорректное значение: {key}"))?;
                let date = map
                    .get("date")
                    .and_then(Value::as_str)
                    .filter(|d| is_valid_date(d))
                    .ok_or_else(|| format!("Некорректное значение: {key}"))?;
                let mut clean = Map::with_capacity(2);
                clean.insert("name".into(), Value::String(name.to_owned()));
                clean.insert("date".into(), Value::String(date.to_owned()));
                normalized.push(Value::Object(clean));
            }
            result.insert(key.into(), Value::Array(normalized));
        }
    }

    if let Some(removed_val) = result.get(KEY_MODE2_REMOVED).cloned() {
        if let Some(mode2_items) = result.get(KEY_MODE2).and_then(Value::as_array) {
            let valid: HashSet<&str> = mode2_items.iter().filter_map(Value::as_str).collect();
            let filtered: Vec<Value> = removed_val
                .as_array()
                .into_iter()
                .flatten()
                .filter(|v| v.as_str().is_some_and(|s| valid.contains(s)))
                .cloned()
                .collect();
            result.insert(KEY_MODE2_REMOVED.into(), Value::Array(filtered));
        } else {
            result.remove(KEY_MODE2_REMOVED);
        }
    }

    Ok(Value::Object(result))
}

pub fn parse_legacy_storage(contents: &str) -> Result<Value, String> {
    let stripped = contents.strip_prefix('\u{FEFF}').unwrap_or(contents);
    let parsed: Value = serde_json::from_str(stripped).map_err(|e| e.to_string())?;
    let normalized = normalize_storage(parsed)?;
    let has_any = normalized
        .as_object()
        .is_some_and(|obj| STORAGE_KEYS.iter().any(|k| obj.contains_key(*k)));
    if !has_any {
        return Err("В файле нет сохранений Колеса Фортуны.".into());
    }
    Ok(normalized)
}

pub fn read_data(file: &Path) -> Result<Option<Value>, String> {
    let raw = match fs::read_to_string(file) {
        Ok(s) => s,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(err) => {
            return Err(format!(
                "Не удалось прочитать {}: {}",
                file.display(),
                err
            ))
        }
    };
    let stripped = raw.strip_prefix('\u{FEFF}').unwrap_or(&raw);
    let parsed: Value = serde_json::from_str(stripped).map_err(|err| {
        format!(
            "Файл данных требует восстановления: {}. {}",
            file.display(),
            err
        )
    })?;
    normalize_storage(parsed).map(Some).map_err(|err| {
        format!(
            "Файл данных требует восстановления: {}. {}",
            file.display(),
            err
        )
    })
}

pub fn read_legacy_file_strict(file: &Path) -> Result<Value, String> {
    let meta = fs::symlink_metadata(file).map_err(|e| e.to_string())?;
    if !meta.is_file() {
        return Err("Выбранный путь не является файлом.".into());
    }
    if meta.len() > MAX_STORAGE_FILE_BYTES {
        return Err("Файл сохранений превышает допустимый размер.".into());
    }
    let contents = fs::read_to_string(file).map_err(|e| e.to_string())?;
    parse_legacy_storage(&contents)
}

fn read_legacy_file_best_effort(file: &Path) -> Option<Value> {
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
    matches!(err.raw_os_error(), Some(5 | 32 | 33))
}

fn rename_with_retry(from: &Path, to: &Path) -> io::Result<()> {
    const ATTEMPTS: u32 = 5;
    for attempt in 0..ATTEMPTS {
        match fs::rename(from, to) {
            Ok(()) => return Ok(()),
            Err(err) if is_retryable_rename_error(&err) && attempt + 1 < ATTEMPTS => {
                thread::sleep(Duration::from_millis(20u64 << attempt));
            }
            Err(err) => return Err(err),
        }
    }
    unreachable!()
}

pub fn write_data(file: &Path, data: Value) -> Result<(), String> {
    let normalized = normalize_storage(data)?;
    let contents = serde_json::to_string_pretty(&normalized).map_err(|e| e.to_string())?;

    if let Some(parent) = file.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Не удалось сохранить {}: {}", file.display(), e))?;
    }

    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let mut tmp_name = file.as_os_str().to_os_string();
    tmp_name.push(format!(".{}-{}-{}.tmp", std::process::id(), nanos, seq));
    let tmp_path = PathBuf::from(tmp_name);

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

    if let Err(err) = write_result {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Не удалось сохранить {}: {}", file.display(), err));
    }

    Ok(())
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
                if let Ok(ft) = entry.file_type() {
                    if ft.is_dir() {
                        paths.push(entry.path().join(STORAGE_FILENAME));
                    }
                }
            }
        }
    }
    paths
}

fn content_signature(data: &Value) -> String {
    let arr: Vec<Value> = STORAGE_KEYS
        .iter()
        .map(|k| data.get(*k).cloned().unwrap_or(Value::Null))
        .collect();
    serde_json::to_string(&arr).unwrap_or_default()
}

pub fn load_data_with_migration(
    file: &Path,
    previous_files: &[PathBuf],
    folders: &[PathBuf],
) -> Result<LoadResult, String> {
    if let Some(saved) = read_data(file)? {
        return Ok(LoadResult {
            data: Some(saved),
            migrated_from: None,
            matches: None,
        });
    }

    let mut visited = HashSet::new();
    visited.insert(normalize_path_key(file));

    let mut check_candidate = |source: &Path| -> Option<(String, Value)> {
        let key = normalize_path_key(source);
        if !visited.insert(key) {
            return None;
        }
        let data = read_legacy_file_best_effort(source)?;
        Some((source.to_string_lossy().into_owned(), data))
    };

    for source in previous_files {
        if let Some((path_str, data)) = check_candidate(source) {
            write_data(file, data.clone())?;
            return Ok(LoadResult {
                data: Some(data),
                migrated_from: Some(path_str),
                matches: None,
            });
        }
    }

    let mut unique: HashMap<String, (String, Value)> = HashMap::new();
    let mut order: Vec<String> = Vec::new();
    for candidate_path in collect_legacy_paths(folders) {
        if let Some((path_str, data)) = check_candidate(&candidate_path) {
            let sig = content_signature(&data);
            if !unique.contains_key(&sig) {
                order.push(sig.clone());
                unique.insert(sig, (path_str, data));
            }
        }
    }

    if order.len() == 1 {
        let (path_str, data) = unique.remove(&order[0]).unwrap();
        write_data(file, data.clone())?;
        return Ok(LoadResult {
            data: Some(data),
            migrated_from: Some(path_str),
            matches: None,
        });
    }

    let matches: Vec<String> = order
        .into_iter()
        .filter_map(|sig| unique.remove(&sig).map(|(p, _)| p))
        .collect();

    Ok(LoadResult {
        data: None,
        migrated_from: None,
        matches: Some(matches),
    })
}

pub fn profile_file_path() -> PathBuf {
    if let Ok(override_dir) = std::env::var("FORTUNE_DATA_DIR") {
        if !override_dir.is_empty() {
            return PathBuf::from(override_dir).join(STORAGE_FILENAME);
        }
    }
    let base = dirs::config_dir()
        .or_else(dirs::data_dir)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("fortune-wheel").join(STORAGE_FILENAME)
}

pub fn previous_candidate_files() -> Vec<PathBuf> {
    if std::env::var_os("FORTUNE_DATA_DIR").is_some() {
        return Vec::new();
    }
    let mut files = Vec::new();
    if let Ok(portable) = std::env::var("PORTABLE_EXECUTABLE_DIR") {
        if !portable.is_empty() {
            files.push(PathBuf::from(portable).join(STORAGE_FILENAME));
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            files.push(dir.join(STORAGE_FILENAME));
        }
    }
    files
}

pub fn legacy_discovery_folders() -> Vec<PathBuf> {
    if std::env::var_os("FORTUNE_DATA_DIR").is_some() {
        return Vec::new();
    }
    [dirs::document_dir(), dirs::download_dir(), dirs::desktop_dir()]
        .into_iter()
        .flatten()
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn normalizes_and_validates_storage() {
        let raw = json!({
            KEY_MODE1: [" A ", "A", "B"],
            KEY_MODE2_TIMER: "3",
            KEY_MODE1_WINNERS: [{ "name": " Alice ", "date": "2026-12-09T12:00:00.000Z", "extra": 1 }],
            KEY_MODE2_REMOVED: ["Orphan"]
        });
        let normalized = normalize_storage(raw).unwrap();
        assert_eq!(normalized[KEY_MODE1], json!(["A", "B"]));
        assert_eq!(normalized[KEY_MODE2_TIMER], json!(3));
        assert_eq!(
            normalized[KEY_MODE1_WINNERS],
            json!([{ "name": "Alice", "date": "2026-12-09T12:00:00.000Z" }])
        );
        assert!(normalized.get(KEY_MODE2_REMOVED).is_none());

        assert!(normalize_storage(json!({ KEY_MODE1: null })).is_err());
        assert!(normalize_storage(json!({
            KEY_MODE2_WINNERS: [{ "name": "A", "date": "not-a-date" }]
        }))
        .is_err());
    }

    #[test]
    fn writes_reads_and_migrates_atomically() {
        let dir = std::env::temp_dir().join(format!(
            "fortune-tauri-test-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let profile = dir.join("profile.json");
        let legacy = dir.join("fortune-data.json");

        fs::write(
            &legacy,
            format!(
                "\u{FEFF}{}",
                json!({ KEY_MODE1: ["A", "B"], KEY_MODE2: ["X", "Y"] })
            ),
        )
        .unwrap();

        let res = load_data_with_migration(&profile, &[legacy.clone()], &[]).unwrap();
        assert!(res.migrated_from.is_some());
        assert_eq!(
            read_data(&profile).unwrap().unwrap(),
            json!({ KEY_MODE1: ["A", "B"], KEY_MODE2: ["X", "Y"] })
        );

        let updated = json!({ KEY_MODE1: ["A", "B", "C"] });
        write_data(&profile, updated.clone()).unwrap();
        assert_eq!(read_data(&profile).unwrap().unwrap(), updated);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn preserves_corrupt_profile_and_handles_ambiguous_or_oversized_legacy() {
        let dir = std::env::temp_dir().join(format!(
            "fortune-tauri-edge-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let sub1 = dir.join("old1");
        let sub2 = dir.join("old2");
        fs::create_dir_all(&sub1).unwrap();
        fs::create_dir_all(&sub2).unwrap();

        let profile = dir.join("profile.json");
        fs::write(&profile, "{\"fortune_mode1_items\":").unwrap();
        assert!(read_data(&profile).is_err());
        assert_eq!(fs::read_to_string(&profile).unwrap(), "{\"fortune_mode1_items\":");
        fs::remove_file(&profile).unwrap();

        fs::write(sub1.join(STORAGE_FILENAME), json!({ KEY_MODE1: ["A"] }).to_string()).unwrap();
        fs::write(sub2.join(STORAGE_FILENAME), json!({ KEY_MODE1: ["B"] }).to_string()).unwrap();
        let ambiguous = load_data_with_migration(&profile, &[], &[dir.clone()]).unwrap();
        assert!(ambiguous.data.is_none());
        assert_eq!(ambiguous.matches.unwrap().len(), 2);
        assert!(read_data(&profile).unwrap().is_none());

        let huge = dir.join("huge.json");
        fs::write(&huge, vec![b' '; (MAX_STORAGE_FILE_BYTES + 1) as usize]).unwrap();
        assert!(read_legacy_file_strict(&huge).is_err());

        let _ = fs::remove_dir_all(&dir);
    }
}
