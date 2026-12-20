use crate::Diagnostic;
use crate::pattern::{Document, SCHEMA_VERSION};
use crate::validation::validate_document;

pub trait ProjectStore {
    fn save(&self, document: &Document) -> Result<String, Diagnostic>;
    fn open(&self, source: &str) -> Result<Document, Diagnostic>;
}
pub struct JsonProjectStore;
impl ProjectStore for JsonProjectStore {
    fn save(&self, document: &Document) -> Result<String, Diagnostic> {
        if let Some(error) = validate_document(document).into_iter().next() {
            return Err(error);
        }
        serde_json::to_string_pretty(document)
            .map_err(|_| Diagnostic::error("JSON_SERIALIZE", "Project could not be serialized."))
    }
    fn open(&self, source: &str) -> Result<Document, Diagnostic> {
        let value: serde_json::Value = serde_json::from_str(source)
            .map_err(|_| Diagnostic::error("JSON_MALFORMED", "Project JSON is malformed."))?;
        let version = value
            .get("schema_version")
            .and_then(serde_json::Value::as_u64)
            .ok_or_else(|| Diagnostic::error("JSON_MALFORMED", "Project JSON is malformed."))?;
        if version > u64::from(SCHEMA_VERSION) {
            return Err(Diagnostic::error(
                "SCHEMA_FUTURE",
                "Project uses a future schema version.",
            ));
        } else if version != u64::from(SCHEMA_VERSION) {
            return Err(Diagnostic::error(
                "SCHEMA_UNSUPPORTED",
                "Project schema is unsupported.",
            ));
        }
        let document: Document = serde_json::from_value(value)
            .map_err(|_| Diagnostic::error("JSON_MALFORMED", "Project JSON is malformed."))?;
        validate_document(&document)
            .into_iter()
            .next()
            .map_or(Ok(document), Err)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::sample::create_sample_document;
    #[test]
    fn round_trips() {
        let store = JsonProjectStore;
        let document = create_sample_document();
        assert_eq!(
            store.open(&store.save(&document).unwrap()).unwrap(),
            document
        );
    }
    #[test]
    fn rejects_future() {
        let store = JsonProjectStore;
        assert_eq!(
            store.open(r#"{"schema_version":2}"#).unwrap_err().code,
            "SCHEMA_FUTURE"
        );
    }

    #[test]
    fn rejects_malformed() {
        let store = JsonProjectStore;
        for source in [
            "not-json",
            "{}",
            r#"{"schema_version":"1"}"#,
            r#"{"schema_version":1.5}"#,
        ] {
            assert_eq!(
                store.open(source).unwrap_err().code,
                "JSON_MALFORMED",
                "{source}"
            );
        }
    }

    #[test]
    fn rejects_unsupported_schema() {
        let store = JsonProjectStore;
        assert_eq!(
            store.open(r#"{"schema_version":0}"#).unwrap_err().code,
            "SCHEMA_UNSUPPORTED"
        );
    }
}
