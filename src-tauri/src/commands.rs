use modvex_core::dxf::scene_to_dxf;
use modvex_core::editing::{self, EditCommand, EditHistory};
use modvex_core::formula::Dimension;
use modvex_core::grading::GradeContext;
use modvex_core::manufacturing::{LayoutOptions, build_manufacturing_scene_with};
use modvex_core::measurement::evaluate_document;
use modvex_core::persistence::{JsonProjectStore, ProjectStore};
use modvex_core::sample::{
    create_empty_document as create_core_empty_document,
    create_sample_document as create_core_sample_document,
};
use modvex_core::seam::{self, JoinStyle, SeamAllowance, SeamSide, SeamSpec};
use modvex_core::validation::validate_document;
use modvex_core::{Diagnostic, Document};
use serde::Serialize;
use std::sync::Mutex;
use tauri::State;

#[derive(Default)]
pub struct Workspace {
    pub document: Option<Document>,
    pub history: EditHistory,
    pub revision: u64,
}

#[derive(Default)]
pub struct WorkspaceState(pub Mutex<Workspace>);

#[derive(Serialize)]
pub struct EvaluatedMeasurement {
    pub key: String,
    pub magnitude: f64,
    pub dimension: Dimension,
}

#[derive(Serialize)]
pub struct WorkspaceProjection {
    pub version: u32,
    pub revision: u64,
    pub document: Option<Document>,
    pub diagnostics: Vec<Diagnostic>,
    pub evaluated_measurements: Vec<EvaluatedMeasurement>,
    pub can_undo: bool,
    pub can_redo: bool,
    pub undo_labels: Vec<String>,
    pub redo_labels: Vec<String>,
}

fn projection(workspace: &Workspace) -> WorkspaceProjection {
    let diagnostics = workspace
        .document
        .as_ref()
        .map(validate_document)
        .unwrap_or_default();
    let evaluated_measurements = workspace
        .document
        .as_ref()
        .map(evaluated_measurements)
        .unwrap_or_default();
    WorkspaceProjection {
        version: 1,
        revision: workspace.revision,
        document: workspace.document.clone(),
        diagnostics,
        evaluated_measurements,
        can_undo: workspace.history.can_undo(),
        can_redo: workspace.history.can_redo(),
        undo_labels: workspace.history.undo_labels(),
        redo_labels: workspace.history.redo_labels(),
    }
}

fn evaluated_measurements(document: &Document) -> Vec<EvaluatedMeasurement> {
    let context = GradeContext {
        dimensions: &document.grade_dimensions,
        selection: &document.grade_selection,
    };
    let Ok(values) =
        evaluate_document(&document.measurements, &document.increments, Some(&context))
    else {
        return Vec::new();
    };
    document
        .measurements
        .iter()
        .filter_map(|measurement| {
            let value = values.get(&format!("measurement.{}", measurement.key))?;
            Some(EvaluatedMeasurement {
                key: measurement.key.clone(),
                magnitude: value.magnitude,
                dimension: value.dimension,
            })
        })
        .collect()
}

fn lock_workspace<'a>(
    state: &'a State<'_, WorkspaceState>,
) -> Result<std::sync::MutexGuard<'a, Workspace>, String> {
    state
        .0
        .lock()
        .map_err(|_| "Workspace state is unavailable.".to_string())
}

fn set_document(workspace: &mut Workspace, mut document: Document) {
    document.ensure_blocks();
    workspace.document = Some(document);
    workspace.history.clear();
    workspace.revision += 1;
}

fn check_revision(workspace: &Workspace, expected: Option<u64>) -> Result<(), String> {
    match expected {
        Some(expected) if expected != workspace.revision => {
            Err("REVISION_MISMATCH: the workspace changed since the last projection.".to_string())
        }
        _ => Ok(()),
    }
}

/// Applies an edit transactionally: the command runs on a clone and is only
/// committed (with an undo snapshot) when it succeeds.
fn apply_edit(workspace: &mut Workspace, command: &EditCommand) -> Result<(), String> {
    let current = workspace
        .document
        .clone()
        .ok_or_else(|| "No workspace document is open.".to_string())?;
    let mut next = current.clone();
    editing::apply(&mut next, command).map_err(|diagnostic| diagnostic.message)?;
    let move_point = match command {
        EditCommand::MovePoint { id, .. } => Some(*id),
        _ => None,
    };
    // Switching the active block is a view change, not a document edit — it
    // must not create an undo step.
    if !matches!(command, EditCommand::SetActiveBlock { .. }) {
        workspace
            .history
            .record(current, move_point, editing::command_label(command));
    }
    workspace.document = Some(next);
    workspace.revision += 1;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
pub fn create_sample_document(
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let mut workspace = lock_workspace(&state)?;
    set_document(&mut workspace, create_core_sample_document());
    Ok(projection(&workspace))
}

#[tauri::command(rename_all = "snake_case")]
pub fn create_empty_document(
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let mut workspace = lock_workspace(&state)?;
    set_document(&mut workspace, create_core_empty_document());
    Ok(projection(&workspace))
}

#[tauri::command(rename_all = "snake_case")]
pub fn get_workspace_projection(
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let workspace = lock_workspace(&state)?;
    Ok(projection(&workspace))
}

#[tauri::command(rename_all = "snake_case")]
pub fn execute_edit(
    command: EditCommand,
    expected_revision: Option<u64>,
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let mut workspace = lock_workspace(&state)?;
    check_revision(&workspace, expected_revision)?;
    apply_edit(&mut workspace, &command)?;
    Ok(projection(&workspace))
}

#[tauri::command(rename_all = "snake_case")]
pub fn undo_edit(
    expected_revision: Option<u64>,
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let mut workspace = lock_workspace(&state)?;
    check_revision(&workspace, expected_revision)?;
    let current = workspace
        .document
        .clone()
        .ok_or_else(|| "No workspace document is open.".to_string())?;
    if let Some(previous) = workspace.history.undo(current) {
        workspace.document = Some(previous);
        workspace.revision += 1;
    }
    Ok(projection(&workspace))
}

#[tauri::command(rename_all = "snake_case")]
pub fn redo_edit(
    expected_revision: Option<u64>,
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let mut workspace = lock_workspace(&state)?;
    check_revision(&workspace, expected_revision)?;
    let current = workspace
        .document
        .clone()
        .ok_or_else(|| "No workspace document is open.".to_string())?;
    if let Some(next) = workspace.history.redo(current) {
        workspace.document = Some(next);
        workspace.revision += 1;
    }
    Ok(projection(&workspace))
}

#[derive(Serialize)]
pub struct SeamResult {
    pub allowance: Option<SeamAllowance>,
    pub diagnostics: Vec<Diagnostic>,
}

/// Computes the seam allowance for a piece. Engine failures are returned as
/// structured diagnostics with no contour, never as silent repairs.
#[tauri::command(rename_all = "snake_case")]
pub fn seam_allowance(
    piece_id: String,
    side: SeamSide,
    width_mm: f64,
    join: JoinStyle,
    tolerance_mm: f64,
    miter_limit: Option<f64>,
    state: State<'_, WorkspaceState>,
) -> Result<SeamResult, String> {
    let piece_id =
        uuid::Uuid::parse_str(&piece_id).map_err(|_| "Piece identifier is invalid.".to_string())?;
    let workspace = lock_workspace(&state)?;
    let document = workspace
        .document
        .as_ref()
        .ok_or_else(|| "No workspace document is open.".to_string())?;
    let spec = SeamSpec {
        side,
        width_mm,
        widths: std::collections::BTreeMap::new(),
        join,
        miter_limit: miter_limit.unwrap_or(seam::DEFAULT_MITER_LIMIT),
        tolerance_mm,
    };
    match seam::piece_contour(document, piece_id)
        .and_then(|edges| seam::offset_contour(&edges, &spec))
    {
        Ok(allowance) => Ok(SeamResult {
            allowance: Some(allowance),
            diagnostics: Vec::new(),
        }),
        Err(diagnostics) => Ok(SeamResult {
            allowance: None,
            diagnostics,
        }),
    }
}

#[derive(Serialize)]
pub struct DxfExport {
    pub dxf: Option<String>,
    pub diagnostics: Vec<Diagnostic>,
    pub copies: usize,
    pub sheet_width_mm: f64,
    pub sheet_height_mm: f64,
}

/// Builds the canonical manufacturing scene and serializes it to DXF
/// (ADR-001). Scene diagnostics are returned alongside; error-severity
/// diagnostics yield `dxf: None`.
#[tauri::command(rename_all = "snake_case")]
pub fn export_dxf(
    state: State<'_, WorkspaceState>,
    options: Option<LayoutOptions>,
) -> Result<DxfExport, String> {
    let workspace = lock_workspace(&state)?;
    let document = workspace
        .document
        .as_ref()
        .ok_or_else(|| "No workspace document is open.".to_string())?;
    let scene = build_manufacturing_scene_with(document, &options.unwrap_or_default());
    let has_errors = scene
        .diagnostics
        .iter()
        .any(|d| d.severity == modvex_core::diagnostic::Severity::Error);
    let (copies, w, h) = (
        scene.copies.len(),
        scene.sheet_width_mm,
        scene.sheet_height_mm,
    );
    let dxf = if has_errors {
        None
    } else {
        Some(scene_to_dxf(&scene))
    };
    let diagnostics = scene.diagnostics;
    Ok(DxfExport {
        dxf,
        diagnostics,
        copies,
        sheet_width_mm: w,
        sheet_height_mm: h,
    })
}

#[tauri::command(rename_all = "snake_case")]
pub fn move_construction_point(
    id: String,
    x_mm: f64,
    y_mm: f64,
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let id = uuid::Uuid::parse_str(&id)
        .map_err(|_| "Construction point identifier is invalid.".to_string())?;
    let command = EditCommand::MovePoint { id, x_mm, y_mm };
    execute_edit(command, None, state)
}

#[tauri::command(rename_all = "snake_case")]
pub fn open_project(
    contents: String,
    state: State<'_, WorkspaceState>,
) -> Result<WorkspaceProjection, String> {
    let document = JsonProjectStore
        .open(&contents)
        .map_err(|diagnostic| diagnostic.message)?;
    let mut workspace = lock_workspace(&state)?;
    set_document(&mut workspace, document);
    Ok(projection(&workspace))
}

#[tauri::command(rename_all = "snake_case")]
pub fn save_project(state: State<'_, WorkspaceState>) -> Result<String, String> {
    let workspace = lock_workspace(&state)?;
    let document = workspace
        .document
        .clone()
        .ok_or_else(|| "No workspace document is open.".to_string())?;
    JsonProjectStore
        .save(&document)
        .map_err(|diagnostic| diagnostic.message)
}
