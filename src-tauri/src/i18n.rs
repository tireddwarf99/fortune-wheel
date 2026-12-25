use std::sync::atomic::{AtomicU8, Ordering};

const LOCALE_EN: u8 = 0;
const LOCALE_UK: u8 = 1;

static CURRENT_LOCALE: AtomicU8 = AtomicU8::new(LOCALE_EN);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Locale {
    En,
    Uk,
}

impl Locale {
    pub(crate) fn from_code(code: &str) -> Self {
        let primary = code.trim().split(['-', '_']).next().unwrap_or("");
        if primary.eq_ignore_ascii_case("uk") {
            Self::Uk
        } else {
            Self::En
        }
    }

    pub(crate) fn app_title(self) -> &'static str {
        match self {
            Self::En => "Fortune Wheel",
            Self::Uk => "Колесо Фортуни",
        }
    }

    pub(crate) fn unsaved_title(self) -> &'static str {
        match self {
            Self::En => "Unsaved changes",
            Self::Uk => "Незбережені зміни",
        }
    }

    pub(crate) fn unsaved_message(self) -> &'static str {
        match self {
            Self::En => {
                "The last save failed.\n\nIf you close the app now, unsaved changes will be lost."
            }
            Self::Uk => {
                "Останнє збереження завершилося помилкою.\n\nЯкщо закрити застосунок зараз, незбережені зміни буде втрачено."
            }
        }
    }

    pub(crate) fn close_without_saving(self) -> &'static str {
        match self {
            Self::En => "Close without saving",
            Self::Uk => "Закрити без збереження",
        }
    }

    pub(crate) fn stay_button(self) -> &'static str {
        match self {
            Self::En => "Stay",
            Self::Uk => "Залишитися",
        }
    }
}

pub(crate) fn current_locale() -> Locale {
    match CURRENT_LOCALE.load(Ordering::Relaxed) {
        LOCALE_UK => Locale::Uk,
        _ => Locale::En,
    }
}

pub(crate) fn set_current_locale(code: &str) -> Locale {
    let locale = Locale::from_code(code);
    let raw = match locale {
        Locale::En => LOCALE_EN,
        Locale::Uk => LOCALE_UK,
    };
    CURRENT_LOCALE.store(raw, Ordering::Relaxed);
    locale
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_supported_locales_and_falls_back_to_english() {
        assert_eq!(Locale::from_code("uk"), Locale::Uk);
        assert_eq!(Locale::from_code("uk-UA"), Locale::Uk);
        assert_eq!(Locale::from_code("UK_ua"), Locale::Uk);
        assert_eq!(Locale::from_code("en"), Locale::En);
        assert_eq!(Locale::from_code("en-US"), Locale::En);
        assert_eq!(Locale::from_code("de-DE"), Locale::En);
        assert_eq!(Locale::from_code(""), Locale::En);
    }
}
