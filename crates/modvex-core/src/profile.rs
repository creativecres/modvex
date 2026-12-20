use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Classification of a measurement profile: `known` profiles use standard
/// body-measurement identifiers; `custom` profiles are user-defined.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProfileKind {
    Known,
    #[default]
    Custom,
}

/// A named set of personal measurements. Metadata (subject label, notes,
/// provenance) is separate from formula data and never participates in
/// calculations or diagnostics.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MeasurementProfile {
    pub id: Uuid,
    pub name: String,
    #[serde(default)]
    pub subject_label: Option<String>,
    #[serde(default)]
    pub notes: Option<String>,
    /// Where the values came from: "manual", "import", etc.
    #[serde(default = "default_provenance")]
    pub provenance: String,
    #[serde(default)]
    pub classification: ProfileKind,
    /// Display preference for values entered through this profile.
    #[serde(default = "default_display_unit")]
    pub display_unit: String,
}

fn default_provenance() -> String {
    "manual".to_string()
}

fn default_display_unit() -> String {
    "mm".to_string()
}

impl MeasurementProfile {
    pub fn new(id: Uuid, name: impl Into<String>) -> Self {
        Self {
            id,
            name: name.into(),
            subject_label: None,
            notes: None,
            provenance: default_provenance(),
            classification: ProfileKind::Custom,
            display_unit: default_display_unit(),
        }
    }
}
