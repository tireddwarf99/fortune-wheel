use serde::Serialize;
use std::io;
use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error)]
pub(crate) enum AppError {
    #[error("Некорректный формат файла данных.")]
    InvalidFormat,

    #[error("Некорректное значение: {0}")]
    InvalidValue(&'static str),

    #[error("В файле нет сохранений Колеса Фортуны.")]
    NoFortuneData,

    #[error("Выбранный путь не является файлом.")]
    NotAFile,

    #[error("Файл сохранений превышает допустимый размер.")]
    FileTooLarge,

    #[error("Выберите найденный файл сохранений.")]
    InvalidLegacyChoice,

    #[error("Не удалось прочитать {}: {source}", path.display())]
    ReadFailed {
        path: PathBuf,
        #[source]
        source: io::Error,
    },

    #[error("Файл данных требует восстановления: {}. {reason}", path.display())]
    CorruptDataFile { path: PathBuf, reason: String },

    #[error("Не удалось сохранить {}: {reason}", path.display())]
    SaveFailed { path: PathBuf, reason: String },

    #[error("{0}")]
    Io(#[from] io::Error),

    #[error("{0}")]
    Json(#[from] serde_json::Error),

    #[error("{0}")]
    TaskJoin(String),

    #[error("Сначала проверьте наличие обновлений.")]
    UpdaterNotChecked,

    #[error("Обновление уже устанавливается.")]
    UpdateInProgress,

    #[error("{0}")]
    Updater(String),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}
