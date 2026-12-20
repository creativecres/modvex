import { invoke, isTauri } from "@tauri-apps/api/core";

export interface Dimension {
  length: number;
  angle: number;
}

export interface Diagnostic {
  code: string;
  severity: string;
  message: string;
  subject: string | null;
}

export interface Measurement {
  id: string;
  key: string;
  dimension: Dimension;
  source:
    | { kind: "literal"; value: number }
    | { kind: "formula"; expression: string };
  grade?: GradeRule | null;
  profile_id?: string | null;
}

export interface Increment {
  id: string;
  key: string;
  dimension: Dimension;
  source:
    | { kind: "literal"; value: number }
    | { kind: "formula"; expression: string };
}

export interface ConstructionPoint {
  id: string;
  name: string;
  point: { x: number; y: number };
  x_measurement: string | null;
  block_id?: string | null;
  label_dx?: number | null;
  label_dy?: number | null;
}

export interface Piece {
  id: string;
  name: string;
  letter?: string;
  quantity?: number;
  visible?: boolean;
  locked?: boolean;
  seam_mm?: number;
  seam_side?: "exterior" | "interior";
  seam_join?: "miter" | "bevel" | "round";
  show_seam?: boolean;
  show_stitch?: boolean;
  include_in_layout?: boolean;
  forbid_flip?: boolean;
  show_grainline?: boolean;
  show_pattern_label?: boolean;
  show_piece_label?: boolean;
  grainline?: { x1: number; y1: number; x2: number; y2: number } | null;
  notches?: { id: string; point_id: string; kind?: NotchKind }[];
  /** Edges drawn inside the piece (dart legs, pocket lines); not part of the contour. */
  internal_edge_ids?: string[];
  offset_x?: number;
  offset_y?: number;
}

export type NotchKind = "slit" | "t" | "u" | "v";

export interface StraightSegment {
  id: string;
  piece_id: string;
  start_id: string;
  end_id: string;
  block_id?: string | null;
}

export interface CubicCurve {
  id: string;
  piece_id: string;
  start_id: string;
  control_1_id: string;
  control_2_id: string;
  end_id: string;
  block_id?: string | null;
}

export interface MeasurementProfile {
  id: string;
  name: string;
  subject_label?: string | null;
  notes?: string | null;
  provenance?: string;
  classification?: "known" | "custom";
  display_unit?: string;
}

export interface DraftBlock {
  id: string;
  name: string;
}

export interface PatternDocument {
  schema_version: number;
  id: string;
  name: string;
  measurements: Measurement[];
  increments?: Increment[];
  construction_points: ConstructionPoint[];
  pieces: Piece[];
  segments: StraightSegment[];
  curves: CubicCurve[];
  grade_dimensions?: GradeDimension[];
  grade_selection?: GradeSelection[];
  measurement_profiles?: MeasurementProfile[];
  blocks?: DraftBlock[];
  active_block?: string | null;
  groups?: ObjectGroup[];
}

export interface ObjectGroup {
  id: string;
  name: string;
  visible?: boolean;
  point_ids?: string[];
  segment_ids?: string[];
  curve_ids?: string[];
}

export interface EvaluatedMeasurement {
  key: string;
  magnitude: number;
  dimension: Dimension;
}

export type SeamSide = "exterior" | "interior";
export type SeamJoin = "miter" | "bevel" | "round";

export interface SeamVertex {
  point: { x: number; y: number };
  source_edge: string;
  source_fraction: number;
}

export interface SeamAllowance {
  vertices: SeamVertex[];
  warnings: Diagnostic[];
}

export interface SeamResult {
  allowance: SeamAllowance | null;
  diagnostics: Diagnostic[];
}

export interface WorkspaceProjection {
  version: number;
  revision?: number;
  document: PatternDocument | null;
  diagnostics: Diagnostic[];
  evaluated_measurements: EvaluatedMeasurement[];
  can_undo?: boolean;
  can_redo?: boolean;
  undo_labels?: string[];
  redo_labels?: string[];
}

export interface Grainline {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PiecePatch {
  name?: string;
  letter?: string;
  quantity?: number;
  visible?: boolean;
  locked?: boolean;
  seam_mm?: number;
  seam_side?: "exterior" | "interior";
  seam_join?: "miter" | "bevel" | "round";
  show_seam?: boolean;
  show_stitch?: boolean;
  include_in_layout?: boolean;
  forbid_flip?: boolean;
  show_grainline?: boolean;
  show_pattern_label?: boolean;
  show_piece_label?: boolean;
  grainline?: Grainline | null;
  internal_edges?: string[];
  offset_x?: number;
  offset_y?: number;
}

export interface GradeSelection {
  dimension_id: string;
  value: number;
}

export interface GradeDimension {
  id: string;
  key: string;
  dimension: Dimension;
  base_value: number;
  allowed_values: number[];
  display_unit: string;
}

export type GradeRule =
  | { kind: "linear"; base_value: number; axes: { dimension_id: string; base_value: number; step: number; increment: number }[] }
  | { kind: "grid"; table: { axes: string[]; values: number[][] } };

export type EditCommand =
  | { type: "add_point"; x_mm: number; y_mm: number }
  | { type: "move_point"; id: string; x_mm: number; y_mm: number }
  | {
      type: "move_point_label";
      id: string;
      label_dx_mm: number | null;
      label_dy_mm: number | null;
    }
  | { type: "rename_point"; id: string; name: string }
  | { type: "delete_point"; id: string }
  | { type: "delete_segment"; id: string }
  | { type: "delete_curve"; id: string }
  | { type: "add_segment"; start_id: string; end_id: string }
  | { type: "add_curve"; start_id: string; control_1_id: string; control_2_id: string; end_id: string }
  | { type: "add_measurement"; key: string; value_mm: number }
  | { type: "set_measurement_literal"; key: string; value_mm: number }
  | { type: "set_measurement_formula"; key: string; expression: string }
  | { type: "delete_measurement"; key: string }
  | { type: "update_piece"; id: string; patch: PiecePatch }
  | { type: "reorder_piece"; id: string; up: boolean }
  | { type: "delete_piece"; id: string }
  | { type: "create_piece"; name: string; letter: string }
  | { type: "duplicate_piece"; id: string }
  | { type: "create_block"; name: string }
  | { type: "create_group"; name: string }
  | { type: "rename_group"; id: string; name: string }
  | { type: "delete_group"; id: string }
  | { type: "set_group_visible"; id: string; visible: boolean }
  | {
      type: "set_group_members";
      id: string;
      point_ids: string[];
      segment_ids: string[];
      curve_ids: string[];
    }
  | { type: "rename_block"; id: string; name: string }
  | { type: "delete_block"; id: string }
  | { type: "set_active_block"; id: string }
  | {
      type: "point_on_bisector";
      first_id: string;
      center_id: string;
      second_id: string;
      length_mm: number;
    }
  | { type: "symmetric_point"; point_id: string; center_id: string }
  | {
      type: "triangle_point";
      first_id: string;
      second_id: string;
      first_mm: number;
      second_mm: number;
    }
  | {
      type: "point_along_perpendicular";
      first_id: string;
      second_id: string;
      point_id: string;
      length_mm: number;
    }
  | {
      type: "create_arc";
      center_id: string;
      radius_mm: number;
      first_angle_deg: number;
      second_angle_deg: number;
    }
  | {
      type: "create_ellipse";
      center_id: string;
      radius_x_mm: number;
      radius_y_mm: number;
      rotation_deg: number;
      first_angle_deg: number;
      second_angle_deg: number;
    }
  | { type: "create_dart"; apex_id: string; base_a_id: string; base_b_id: string }
  | { type: "create_spline"; point_ids: string[] }
  | {
      type: "move_objects";
      point_ids: string[];
      segment_ids: string[];
      curve_ids: string[];
      dx_mm: number;
      dy_mm: number;
    }
  | {
      type: "rotate_objects";
      point_ids: string[];
      segment_ids: string[];
      curve_ids: string[];
      center_id: string;
      angle_deg: number;
    }
  | {
      type: "mirror_objects";
      point_ids: string[];
      segment_ids: string[];
      curve_ids: string[];
      first_id: string;
      second_id: string;
    }
  | { type: "assign_segment_to_piece"; segment_id: string; piece_id: string }
  | { type: "assign_curve_to_piece"; curve_id: string; piece_id: string }
  | { type: "add_notch"; piece_id: string; point_id: string; kind?: NotchKind | null }
  | { type: "point_at_angle"; origin_id: string; distance_mm: number; angle_deg: number }
  | { type: "point_on_line"; start_id: string; end_id: string; distance_mm: number }
  | { type: "midpoint"; start_id: string; end_id: string }
  | { type: "line_intersection"; a_id: string; b_id: string; c_id: string; d_id: string }
  | { type: "intersect_xy"; first_id: string; second_id: string }
  | { type: "perpendicular_foot"; point_id: string; line_start_id: string; line_end_id: string }
  | { type: "point_on_segment"; start_id: string; end_id: string; distance_mm: number }
  | { type: "point_along_curve"; curve_id: string; distance_mm: number }
  | { type: "curve_intersection"; curve_a_id: string; curve_b_id: string; near_x_mm: number; near_y_mm: number }
  | { type: "set_grade_dimensions"; dimensions: GradeDimension[] }
  | { type: "set_grade_selection"; selection: GradeSelection[] }
  | { type: "set_measurement_grade"; key: string; rule: GradeRule | null }
  | { type: "upsert_measurement_profile"; profile: MeasurementProfile }
  | { type: "delete_measurement_profile"; id: string }
  | { type: "set_measurement_profile"; key: string; profile_id: string | null }
  | { type: "upsert_increment"; increment: Increment }
  | { type: "delete_increment"; id: string };

export { isTauri };

export function createSampleDocument(): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("create_sample_document");
}

export function createEmptyDocument(): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("create_empty_document");
}

export function getWorkspaceProjection(): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("get_workspace_projection");
}

export function moveConstructionPoint(
  id: string,
  xMm: number,
  yMm: number,
): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("move_construction_point", {
    id,
    x_mm: xMm,
    y_mm: yMm,
  });
}

export function openProject(contents: string): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("open_project", { contents });
}

export function saveProject(): Promise<string> {
  return invoke<string>("save_project");
}

export function executeEdit(
  command: EditCommand,
  expectedRevision?: number,
): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("execute_edit", {
    command,
    expected_revision: expectedRevision ?? null,
  });
}

export function seamAllowance(
  pieceId: string,
  side: SeamSide,
  widthMm: number,
  join: SeamJoin,
  toleranceMm: number,
  miterLimit?: number,
): Promise<SeamResult> {
  return invoke<SeamResult>("seam_allowance", {
    piece_id: pieceId,
    side,
    width_mm: widthMm,
    join,
    tolerance_mm: toleranceMm,
    miter_limit: miterLimit ?? null,
  });
}

export interface DxfExport {
  dxf: string | null;
  diagnostics: Diagnostic[];
  copies: number;
  sheet_width_mm: number;
  sheet_height_mm: number;
}

export interface LayoutOptionsInput {
  sheet_width_mm: number;
  margin_mm: number;
  gap_mm: number;
}

export function exportDxf(options?: LayoutOptionsInput): Promise<DxfExport> {
  return invoke<DxfExport>("export_dxf", { options: options ?? null });
}

export function undoEdit(expectedRevision?: number): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("undo_edit", {
    expected_revision: expectedRevision ?? null,
  });
}

export function redoEdit(expectedRevision?: number): Promise<WorkspaceProjection> {
  return invoke<WorkspaceProjection>("redo_edit", {
    expected_revision: expectedRevision ?? null,
  });
}
