//! MODVEX's UI-free, deterministic version-one domain slice.

pub mod diagnostic;
pub mod dxf;
pub mod editing;
pub mod formula;
pub mod geometry;
pub mod grading;
pub mod manufacturing;
pub mod measurement;
pub mod pattern;
pub mod persistence;
pub mod profile;
pub mod sample;
pub mod seam;
pub mod topology;
pub mod validation;

pub use diagnostic::{Diagnostic, Severity};
pub use pattern::Document;
