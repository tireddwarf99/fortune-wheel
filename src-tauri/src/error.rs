use crate::i18n::{self, Locale};
use serde::Serialize;
use std::io;
use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error)]
pub(crate) enum AppError {
    #[error("Invalid data file format.")]
    InvalidFormat,

    #[error("Invalid value: {0}")]
    InvalidValue(&'static str),

    #[error("This file does not contain Fortune Wheel saves.")]
    NoFortuneData,

    #[error("The selected path is not a file.")]
    NotAFile,

    #[error("The save file exceeds the maximum allowed size.")]
    FileTooLarge,

    #[error("Choose one of the discovered save files.")]
    InvalidLegacyChoice,

    #[error("Failed to read {}: {source}", path.display())]
    ReadFailed {
        path: PathBuf,
        #[source]
        source: io::Error,
    },

    #[error("Data file needs recovery: {}. {reason}", path.display())]
    CorruptDataFile {
        path: PathBuf,
        reason: Box<AppError>,
    },

    #[error("Failed to save {}: {reason}", path.display())]
    SaveFailed { path: PathBuf, reason: String },

    #[error("{0}")]
    Io(#[from] io::Error),

    #[error("{0}")]
    Json(#[from] serde_json::Error),

    #[error("{0}")]
    TaskJoin(String),

    #[error("Check for updates first.")]
    UpdaterNotChecked,

    #[error("An update is already being installed.")]
    UpdateInProgress,

    #[error("No release with an update manifest has been published on GitHub yet.")]
    UpdaterReleaseNotFound,

    #[error("No internet connection.")]
    UpdaterNoInternet,

    #[error("Could not verify the update signature.")]
    UpdaterSignatureInvalid,

    #[error("There are unsaved changes. Retry saving before updating.")]
    UpdaterUnsavedChanges,

    #[error("{0}")]
    Updater(String),
}

impl AppError {
    pub(crate) fn message(&self, locale: Locale) -> String {
        match locale {
            Locale::En => self.to_string(),
            Locale::Uk => match self {
                Self::InvalidFormat => "Некоректний формат файлу даних.".to_owned(),
                Self::InvalidValue(key) => format!("Некоректне значення: {key}"),
                Self::NoFortuneData => "У файлі немає збережень Колеса Фортуни.".to_owned(),
                Self::NotAFile => "Вибраний шлях не є файлом.".to_owned(),
                Self::FileTooLarge => "Файл збережень перевищує допустимий розмір.".to_owned(),
                Self::InvalidLegacyChoice => {
                    "Виберіть один зі знайдених файлів збережень.".to_owned()
                }
                Self::ReadFailed { path, source } => {
                    format!("Не вдалося прочитати {}: {source}", path.display())
                }
                Self::CorruptDataFile { path, reason } => format!(
                    "Файл даних потребує відновлення: {}. {}",
                    path.display(),
                    reason.message(locale)
                ),
                Self::SaveFailed { path, reason } => {
                    format!("Не вдалося зберегти {}: {reason}", path.display())
                }
                Self::Io(err) => err.to_string(),
                Self::Json(err) => err.to_string(),
                Self::TaskJoin(msg) | Self::Updater(msg) => msg.clone(),
                Self::UpdaterNotChecked => "Спочатку перевірте наявність оновлень.".to_owned(),
                Self::UpdateInProgress => "Оновлення вже встановлюється.".to_owned(),
                Self::UpdaterReleaseNotFound => {
                    "Реліз із файлом оновлень ще не опубліковано на GitHub.".to_owned()
                }
                Self::UpdaterNoInternet => "Немає підключення до інтернету.".to_owned(),
                Self::UpdaterSignatureInvalid => {
                    "Не вдалося перевірити підпис оновлення.".to_owned()
                }
                Self::UpdaterUnsavedChanges => {
                    "Є незбережені зміни. Повторіть збереження перед оновленням.".to_owned()
                }
            },
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.message(i18n::current_locale()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn localizes_nested_corrupt_data_file_errors() {
        let err = AppError::CorruptDataFile {
            path: PathBuf::from("fortune-data.json"),
            reason: Box::new(AppError::FileTooLarge),
        };
        assert_eq!(
            err.message(Locale::En),
            "Data file needs recovery: fortune-data.json. The save file exceeds the maximum allowed size."
        );
        assert_eq!(
            err.message(Locale::Uk),
            "Файл даних потребує відновлення: fortune-data.json. Файл збережень перевищує допустимий розмір."
        );
    }
}
