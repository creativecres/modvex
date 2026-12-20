use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::diagnostic::Diagnostic;
use crate::formula::Dimension;

/// A grade axis selection: which value was chosen for a grade dimension.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct GradeSelection {
    pub dimension_id: Uuid,
    pub value: f64,
}

/// A grading dimension: ordered allowed values define the selectable range.
/// Version 1 supports Length dimensions (`size`, `height`, or custom keys).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GradeDimension {
    pub id: Uuid,
    pub key: String,
    pub dimension: Dimension,
    /// Canonical base value shown when nothing is selected.
    pub base_value: f64,
    /// Ordered allowed values; selections interpolate between them.
    pub allowed_values: Vec<f64>,
    pub display_unit: String,
}

/// How a measurement derives its graded value.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum GradeRule {
    /// `base + Σ ((x[i] - base_i) / step_i) × increment_i` (PAR-005).
    Linear {
        base_value: f64,
        axes: Vec<GradeAxis>,
    },
    /// Bilinear interpolation over a value grid (PAR-006).
    Grid { table: GridTable },
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct GradeAxis {
    pub dimension_id: Uuid,
    pub base_value: f64,
    pub step: f64,
    pub increment: f64,
}

/// Row-major grid of stored values. `axes` lists the grade dimension IDs in
/// grid order; `values` has one row per combination, last axis fastest.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GridTable {
    pub axes: Vec<Uuid>,
    pub values: Vec<Vec<f64>>,
}

/// Evaluation context: the document's grade dimensions and current selection.
pub struct GradeContext<'a> {
    pub dimensions: &'a [GradeDimension],
    pub selection: &'a [GradeSelection],
}

impl<'a> GradeContext<'a> {
    fn dimension(&self, id: Uuid) -> Option<&'a GradeDimension> {
        self.dimensions.iter().find(|dimension| dimension.id == id)
    }

    fn selected(&self, id: Uuid) -> Option<f64> {
        self.selection
            .iter()
            .find(|selection| selection.dimension_id == id)
            .map(|selection| selection.value)
    }
}

fn err(code: &str, message: impl Into<String>) -> Diagnostic {
    Diagnostic::error(code, message)
}

fn check_range(dimension: &GradeDimension, value: f64) -> Result<(), Diagnostic> {
    let min = dimension
        .allowed_values
        .iter()
        .copied()
        .fold(f64::INFINITY, f64::min);
    let max = dimension
        .allowed_values
        .iter()
        .copied()
        .fold(f64::NEG_INFINITY, f64::max);
    if !value.is_finite() || value < min || value > max {
        return Err(err(
            "GRADE_OUT_OF_RANGE",
            format!(
                "Grade selection for '{}' is outside the allowed range.",
                dimension.key
            ),
        ));
    }
    Ok(())
}

fn axis_value(context: &GradeContext, axis_id: Uuid) -> Result<Option<f64>, Diagnostic> {
    let dimension = context.dimension(axis_id).ok_or_else(|| {
        err(
            "REF_UNRESOLVED",
            "Grade axis references an unknown dimension.",
        )
    })?;
    match context.selected(axis_id) {
        Some(value) => {
            check_range(dimension, value)?;
            Ok(Some(value))
        }
        None => Ok(None),
    }
}

/// Computes the effective magnitude of a graded literal measurement.
/// Returns the ungraded literal when no selection covers the rule's axes.
pub fn evaluate_rule(
    rule: &GradeRule,
    base_literal: f64,
    declared: Dimension,
    context: &GradeContext,
) -> Result<f64, Diagnostic> {
    match rule {
        GradeRule::Linear { base_value, axes } => {
            let mut total = *base_value;
            let mut any_selected = false;
            for axis in axes {
                let Some(selected) = axis_value(context, axis.dimension_id)? else {
                    continue;
                };
                any_selected = true;
                let dimension = context
                    .dimension(axis.dimension_id)
                    .expect("checked in axis_value");
                if dimension.dimension != declared {
                    return Err(err(
                        "DIM_MISMATCH",
                        "Grade axis dimension does not match the measurement.",
                    ));
                }
                if axis.step == 0.0 {
                    return Err(err(
                        "GRADE_RULE_INVALID",
                        "Grade axis step must be non-zero.",
                    ));
                }
                let ratio = (selected - axis.base_value) / axis.step;
                total += ratio * axis.increment;
            }
            if any_selected {
                if !total.is_finite() {
                    return Err(err("NUM_NONFINITE", "Graded value is not finite."));
                }
                Ok(total)
            } else {
                Ok(base_literal)
            }
        }
        GradeRule::Grid { table } => {
            if table.axes.is_empty() || table.axes.len() > 2 {
                return Err(err(
                    "GRADE_RULE_INVALID",
                    "Grid grading supports one or two axes.",
                ));
            }
            let mut selected = Vec::with_capacity(table.axes.len());
            let mut any = false;
            for axis_id in &table.axes {
                match axis_value(context, *axis_id)? {
                    Some(value) => {
                        any = true;
                        selected.push(value);
                    }
                    None => return Ok(base_literal),
                }
            }
            if !any {
                return Ok(base_literal);
            }
            grid_value(table, context, &selected, declared)
        }
    }
}

fn grid_value(
    table: &GridTable,
    context: &GradeContext,
    selected: &[f64],
    declared: Dimension,
) -> Result<f64, Diagnostic> {
    let dims: Vec<&GradeDimension> = table
        .axes
        .iter()
        .map(|id| {
            context.dimension(*id).ok_or_else(|| {
                err(
                    "REF_UNRESOLVED",
                    "Grade axis references an unknown dimension.",
                )
            })
        })
        .collect::<Result<_, _>>()?;
    for (dimension, _) in dims.iter().zip(selected.iter()) {
        if dimension.dimension != declared {
            return Err(err(
                "DIM_MISMATCH",
                "Grade axis dimension does not match the measurement.",
            ));
        }
    }
    match table.axes.len() {
        1 => {
            let allowed = &dims[0].allowed_values;
            if table.values.len() != allowed.len() || table.values.iter().any(|row| row.len() != 1)
            {
                return Err(err(
                    "GRADE_GRID_INCOMPLETE",
                    "Grid table does not match the dimension's allowed values.",
                ));
            }
            Ok(interpolate_1d(allowed, selected[0], |i| {
                table.values[i][0]
            })?)
        }
        2 => {
            let rows = dims[0].allowed_values.len();
            let cols = dims[1].allowed_values.len();
            if table.values.len() != rows || table.values.iter().any(|row| row.len() != cols) {
                return Err(err(
                    "GRADE_GRID_INCOMPLETE",
                    "Grid table does not match the dimensions' allowed values.",
                ));
            }
            bilinear(
                &dims[0].allowed_values,
                &dims[1].allowed_values,
                selected[0],
                selected[1],
                |i, j| table.values[i][j],
            )
        }
        _ => unreachable!("axis count validated"),
    }
}

/// Linear interpolation over ordered knots; exact knots return stored values.
fn interpolate_1d(knots: &[f64], x: f64, value: impl Fn(usize) -> f64) -> Result<f64, Diagnostic> {
    if knots.len() < 2 {
        return Err(err(
            "GRADE_GRID_INCOMPLETE",
            "Grid dimension needs at least two allowed values.",
        ));
    }
    if x <= knots[0] {
        return Ok(value(0));
    }
    if x >= knots[knots.len() - 1] {
        return Ok(value(knots.len() - 1));
    }
    for i in 0..knots.len() - 1 {
        if x == knots[i] {
            return Ok(value(i));
        }
        if x > knots[i] && x < knots[i + 1] {
            let span = knots[i + 1] - knots[i];
            if span == 0.0 {
                return Err(err("GRADE_GRID_INCOMPLETE", "Grid knots must increase."));
            }
            let t = (x - knots[i]) / span;
            return Ok(value(i) * (1.0 - t) + value(i + 1) * t);
        }
    }
    Ok(value(knots.len() - 1))
}

fn bilinear(
    axis0: &[f64],
    axis1: &[f64],
    x: f64,
    y: f64,
    value: impl Fn(usize, usize) -> f64,
) -> Result<f64, Diagnostic> {
    if axis0.len() < 2 || axis1.len() < 2 {
        return Err(err(
            "GRADE_GRID_INCOMPLETE",
            "Grid dimensions need at least two allowed values.",
        ));
    }
    // Locate bracketing cells; exact knots collapse to the lower cell edge.
    let (i, u) = bracket(axis0, x)?;
    let (j, v) = bracket(axis1, y)?;
    let v00 = value(i, j);
    let v10 = value(i + 1, j);
    let v01 = value(i, j + 1);
    let v11 = value(i + 1, j + 1);
    Ok((1.0 - u) * (1.0 - v) * v00 + u * (1.0 - v) * v10 + (1.0 - u) * v * v01 + u * v * v11)
}

/// Returns `(lower_index, local_t)` for `x` inside the knot range.
fn bracket(knots: &[f64], x: f64) -> Result<(usize, f64), Diagnostic> {
    let last = knots.len() - 1;
    if x <= knots[0] {
        return Ok((0, 0.0));
    }
    if x >= knots[last] {
        return Ok((last - 1, 1.0));
    }
    for i in 0..last {
        if x == knots[i] {
            return Ok((i, 0.0));
        }
        if x > knots[i] && x < knots[i + 1] {
            let span = knots[i + 1] - knots[i];
            if span == 0.0 {
                return Err(err("GRADE_GRID_INCOMPLETE", "Grid knots must increase."));
            }
            return Ok((i, (x - knots[i]) / span));
        }
    }
    Ok((last - 1, 1.0))
}

/// Convenience: build a context map from a selection list.
pub fn selection_map(selection: &[GradeSelection]) -> BTreeMap<Uuid, f64> {
    selection
        .iter()
        .map(|item| (item.dimension_id, item.value))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::editing::{EditCommand, apply, new_document};
    use crate::formula::Dimension;
    use crate::measurement::{Measurement, MeasurementSource, evaluate_all_graded};
    use crate::pattern::Document;

    fn dimension(key: &str, base: f64, allowed: &[f64]) -> GradeDimension {
        GradeDimension {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, key.as_bytes()),
            key: key.into(),
            dimension: Dimension::LENGTH,
            base_value: base,
            allowed_values: allowed.to_vec(),
            display_unit: "mm".into(),
        }
    }

    fn measurement(key: &str, value: f64, grade: Option<GradeRule>) -> Measurement {
        Measurement {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, key.as_bytes()),
            key: key.into(),
            dimension: Dimension::LENGTH,
            source: MeasurementSource::Literal { value },
            grade,
            profile_id: None,
        }
    }

    fn context<'a>(
        dimensions: &'a [GradeDimension],
        selection: &'a [GradeSelection],
    ) -> GradeContext<'a> {
        GradeContext {
            dimensions,
            selection,
        }
    }

    #[test]
    fn par_005_linear_grade() {
        // baseValue=900, size base 500 step 20 inc 20, height base 1760
        // step 60 inc 6; select size 540 height 1880 → ratios 2,2 → 952.
        let size = dimension("size", 500.0, &[500.0, 520.0, 540.0, 560.0]);
        let height = dimension("height", 1760.0, &[1760.0, 1820.0, 1880.0, 1940.0]);
        let dimensions = vec![size.clone(), height.clone()];
        let rule = GradeRule::Linear {
            base_value: 900.0,
            axes: vec![
                GradeAxis {
                    dimension_id: size.id,
                    base_value: 500.0,
                    step: 20.0,
                    increment: 20.0,
                },
                GradeAxis {
                    dimension_id: height.id,
                    base_value: 1760.0,
                    step: 60.0,
                    increment: 6.0,
                },
            ],
        };
        let measurements = vec![measurement("chest", 900.0, Some(rule))];
        let selection = vec![
            GradeSelection {
                dimension_id: size.id,
                value: 540.0,
            },
            GradeSelection {
                dimension_id: height.id,
                value: 1880.0,
            },
        ];
        let values =
            evaluate_all_graded(&measurements, Some(&context(&dimensions, &selection))).unwrap();
        let value = values["measurement.chest"].magnitude;
        assert!((value - 952.0).abs() <= 1e-8, "got {value}");
    }

    #[test]
    fn par_006_bilinear_grid() {
        // Corners V00=10, V10=20, V01=30, V11=50; u=0.25, v=0.5 → 23.75.
        let u_axis = dimension("u", 0.0, &[0.0, 100.0]);
        let v_axis = dimension("v", 0.0, &[0.0, 100.0]);
        let dimensions = vec![u_axis.clone(), v_axis.clone()];
        let rule = GradeRule::Grid {
            table: GridTable {
                axes: vec![u_axis.id, v_axis.id],
                values: vec![vec![10.0, 30.0], vec![20.0, 50.0]],
            },
        };
        let measurements = vec![measurement("panel", 10.0, Some(rule))];
        let selection = vec![
            GradeSelection {
                dimension_id: u_axis.id,
                value: 25.0,
            },
            GradeSelection {
                dimension_id: v_axis.id,
                value: 50.0,
            },
        ];
        let values =
            evaluate_all_graded(&measurements, Some(&context(&dimensions, &selection))).unwrap();
        let value = values["measurement.panel"].magnitude;
        assert!((value - 23.75).abs() <= 1e-8, "got {value}");
    }

    #[test]
    fn grade_out_of_range_rejects_selection() {
        let size = dimension("size", 500.0, &[500.0, 520.0, 540.0]);
        let dimensions = vec![size.clone()];
        let rule = GradeRule::Linear {
            base_value: 900.0,
            axes: vec![GradeAxis {
                dimension_id: size.id,
                base_value: 500.0,
                step: 20.0,
                increment: 20.0,
            }],
        };
        let measurements = vec![measurement("chest", 900.0, Some(rule))];
        let selection = vec![GradeSelection {
            dimension_id: size.id,
            value: 999.0,
        }];
        let errors = evaluate_all_graded(&measurements, Some(&context(&dimensions, &selection)))
            .unwrap_err();
        assert!(errors.iter().any(|d| d.code == "GRADE_OUT_OF_RANGE"));
    }

    #[test]
    fn grid_incomplete_table_fails() {
        let u_axis = dimension("u", 0.0, &[0.0, 100.0]);
        let v_axis = dimension("v", 0.0, &[0.0, 100.0]);
        let dimensions = vec![u_axis.clone(), v_axis.clone()];
        let rule = GradeRule::Grid {
            table: GridTable {
                axes: vec![u_axis.id, v_axis.id],
                values: vec![vec![10.0]],
            },
        };
        let measurements = vec![measurement("panel", 10.0, Some(rule))];
        let selection = vec![
            GradeSelection {
                dimension_id: u_axis.id,
                value: 50.0,
            },
            GradeSelection {
                dimension_id: v_axis.id,
                value: 50.0,
            },
        ];
        let errors = evaluate_all_graded(&measurements, Some(&context(&dimensions, &selection)))
            .unwrap_err();
        assert!(errors.iter().any(|d| d.code == "GRADE_GRID_INCOMPLETE"));
    }

    #[test]
    fn grade_selection_transaction_preserves_snapshot() {
        let size = dimension("size", 500.0, &[500.0, 520.0, 540.0]);
        let mut document = Document {
            grade_dimensions: vec![size.clone()],
            ..new_document("graded")
        };
        apply(
            &mut document,
            &EditCommand::AddMeasurement {
                key: "chest".into(),
                value_mm: 900.0,
            },
        )
        .unwrap();
        apply(
            &mut document,
            &EditCommand::SetMeasurementGrade {
                key: "chest".into(),
                rule: Some(GradeRule::Linear {
                    base_value: 900.0,
                    axes: vec![GradeAxis {
                        dimension_id: size.id,
                        base_value: 500.0,
                        step: 20.0,
                        increment: 20.0,
                    }],
                }),
            },
        )
        .unwrap();
        let before = document.grade_selection.clone();
        let bad = vec![GradeSelection {
            dimension_id: size.id,
            value: 999.0,
        }];
        let result = apply(
            &mut document,
            &EditCommand::SetGradeSelection { selection: bad },
        );
        assert!(result.is_err());
        assert_eq!(document.grade_selection, before);
        let good = vec![GradeSelection {
            dimension_id: size.id,
            value: 540.0,
        }];
        apply(
            &mut document,
            &EditCommand::SetGradeSelection { selection: good },
        )
        .unwrap();
        assert_eq!(document.grade_selection.len(), 1);
    }

    #[test]
    fn ungraded_document_evaluates_without_context() {
        let measurements = vec![measurement("plain", 42.0, None)];
        let values = evaluate_all_graded(&measurements, None).unwrap();
        assert_eq!(values["measurement.plain"].magnitude, 42.0);
    }
}
