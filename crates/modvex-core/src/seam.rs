//! Seam allowance engine (spec §6). Derived cut contours are computed from a
//! validated, ordered, closed source contour; the engine never repairs or
//! substitutes geometry — unresolved topology yields diagnostics and no
//! contour.
//!
//! Version-1 scope: lines are offset exactly; cubics and circular arcs are
//! flattened at the declared tolerance before offsetting (provenance is
//! retained per output vertex). The planar-arrangement face classification
//! of spec §6.2 is approximated by a self-intersection check on the candidate
//! offset: any residual crossing rejects the whole result with
//! `SA_TOPOLOGY_INVALID`.

use crate::Diagnostic;
use crate::geometry::{
    CircularArc, CubicBezier, PointMm, Segment, line_intersection, signed_area_mm2,
};
use crate::pattern::Document;
use crate::topology::{ContourEdge, contour_issues};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use uuid::Uuid;

pub const DEFAULT_MITER_LIMIT: f64 = 4.0;

/// Which side of the material the allowance is taken on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SeamSide {
    #[default]
    Exterior,
    Interior,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JoinStyle {
    #[default]
    Miter,
    Bevel,
    Round,
}

/// A directed contour primitive. `id` is the stable source edge UUID used
/// for diagnostics and `(edge, arc-length)` provenance.
#[derive(Debug, Clone, PartialEq)]
pub enum PrimitiveEdge {
    Line {
        id: Uuid,
        start: PointMm,
        end: PointMm,
    },
    Cubic {
        id: Uuid,
        curve: CubicBezier,
    },
    Arc {
        id: Uuid,
        arc: CircularArc,
    },
}

impl PrimitiveEdge {
    pub fn id(&self) -> Uuid {
        match self {
            Self::Line { id, .. } | Self::Cubic { id, .. } | Self::Arc { id, .. } => *id,
        }
    }

    pub fn start_point(&self) -> Result<PointMm, Diagnostic> {
        match self {
            Self::Line { start, .. } => Ok(*start),
            Self::Cubic { curve, .. } => curve.evaluate(0.0),
            Self::Arc { arc, .. } => arc.evaluate(0.0),
        }
    }

    pub fn end_point(&self) -> Result<PointMm, Diagnostic> {
        match self {
            Self::Line { end, .. } => Ok(*end),
            Self::Cubic { curve, .. } => curve.evaluate(1.0),
            Self::Arc { arc, .. } => arc.evaluate(1.0),
        }
    }
}

/// Linear width profile over an edge's normalized arc length. Knots are
/// `(fraction, width_mm)` pairs sorted by fraction in `[0, 1]`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EdgeWidthProfile {
    pub knots: Vec<(f64, f64)>,
}

impl EdgeWidthProfile {
    pub fn width_at(&self, fraction: f64) -> Result<f64, Diagnostic> {
        if self.knots.is_empty() {
            return Err(Diagnostic::error(
                "SA_PROFILE_EMPTY",
                "A width profile requires at least one knot.",
            ));
        }
        for &(f, w) in &self.knots {
            if !f.is_finite() || !(0.0..=1.0).contains(&f) || !w.is_finite() || w < 0.0 {
                return Err(Diagnostic::error(
                    "SA_WIDTH_INVALID",
                    "Width profile knots must be finite fractions in [0, 1] with nonnegative widths.",
                ));
            }
        }
        if fraction <= self.knots[0].0 {
            return Ok(self.knots[0].1);
        }
        for pair in self.knots.windows(2) {
            let (f0, w0) = pair[0];
            let (f1, w1) = pair[1];
            if fraction <= f1 {
                let t = if f1 > f0 {
                    (fraction - f0) / (f1 - f0)
                } else {
                    0.0
                };
                let width = w0 + t * (w1 - w0);
                return if width.is_finite() {
                    Ok(width)
                } else {
                    Err(Diagnostic::error(
                        "SA_WIDTH_INVALID",
                        "Interpolated seam width is not finite.",
                    ))
                };
            }
        }
        Ok(self.knots.last().unwrap().1)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SeamSpec {
    pub side: SeamSide,
    /// Default width in mm; must be finite and nonnegative.
    pub width_mm: f64,
    /// Optional per-edge width profiles keyed by source edge UUID.
    #[serde(default)]
    pub widths: BTreeMap<Uuid, EdgeWidthProfile>,
    pub join: JoinStyle,
    #[serde(default = "default_miter_limit")]
    pub miter_limit: f64,
    /// Flattening tolerance in mm for curved edges, round joins, and the
    /// result self-intersection check.
    pub tolerance_mm: f64,
}

fn default_miter_limit() -> f64 {
    DEFAULT_MITER_LIMIT
}

/// One output vertex with its `(edge UUID, arc-length fraction)` provenance.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct SeamVertex {
    pub point: PointMm,
    pub source_edge: Uuid,
    /// Normalized arc-length fraction along the source edge.
    pub source_fraction: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SeamAllowance {
    /// Closed polygon: `vertices[i]` connects to `vertices[i+1]`, and the
    /// last connects back to the first.
    pub vertices: Vec<SeamVertex>,
    pub warnings: Vec<Diagnostic>,
}

// ---------------------------------------------------------------------------
// Contour extraction
// ---------------------------------------------------------------------------

/// Orders a piece's segments and curves into a single closed loop of
/// primitives. Fails with diagnostics when the piece has no edges, branches,
/// or does not close.
pub fn piece_contour(
    document: &Document,
    piece_id: Uuid,
) -> Result<Vec<PrimitiveEdge>, Vec<Diagnostic>> {
    let mut edges: Vec<(Uuid, Uuid, Uuid, Option<CubicBezier>)> = Vec::new();
    // (id, start_point, end_point, curve)
    for segment in &document.segments {
        if segment.piece_id != piece_id {
            continue;
        }
        edges.push((segment.id, segment.start_id, segment.end_id, None));
    }
    for curve in &document.curves {
        if curve.piece_id != piece_id {
            continue;
        }
        edges.push((
            curve.id,
            curve.start_id,
            curve.end_id,
            Some(CubicBezier {
                p0: point_of(document, curve.start_id)?,
                p1: point_of(document, curve.control_1_id)?,
                p2: point_of(document, curve.control_2_id)?,
                p3: point_of(document, curve.end_id)?,
            }),
        ));
    }
    if edges.is_empty() {
        return Err(vec![
            Diagnostic::error("SEAM_EMPTY", "The piece has no contour edges.")
                .for_subject(piece_id),
        ]);
    }

    // Undirected single-loop check: every contour point must have degree
    // exactly two (one incoming, one outgoing edge regardless of the
    // direction the user drew it in).
    let mut adjacency: BTreeMap<Uuid, Vec<(usize, Uuid)>> = BTreeMap::new();
    for (index, (_, start, end, _)) in edges.iter().enumerate() {
        adjacency.entry(*start).or_default().push((index, *end));
        adjacency.entry(*end).or_default().push((index, *start));
    }
    for (point, incident) in &adjacency {
        match incident.len() {
            0 | 1 => {
                return Err(vec![
                    Diagnostic::error(
                        "SEAM_NOT_CLOSED",
                        "The piece contour does not form a single closed loop.",
                    )
                    .for_subject(*point),
                ]);
            }
            2 => {}
            _ => {
                return Err(vec![
                    Diagnostic::error(
                        "SEAM_BRANCH",
                        "The piece contour branches at a construction point.",
                    )
                    .for_subject(*point),
                ]);
            }
        }
    }
    for incident in adjacency.values_mut() {
        incident.sort_by_key(|(index, _)| edges[*index].0);
    }

    // Deterministic start: the edge with the smallest UUID, entered at its
    // start point.
    let start_index = edges
        .iter()
        .enumerate()
        .min_by_key(|(_, edge)| edge.0)
        .map(|(index, _)| index)
        .unwrap();
    let first_point = edges[start_index].1;

    // Walk the loop: (edge index, traversed forward?) pairs.
    let mut walk: Vec<(usize, bool)> = Vec::with_capacity(edges.len());
    let mut current_point = first_point;
    let mut arrived_on: Option<usize> = None;
    loop {
        let incident = adjacency.get(&current_point).ok_or_else(|| {
            vec![
                Diagnostic::error(
                    "SEAM_NOT_CLOSED",
                    "The piece contour does not form a single closed loop.",
                )
                .for_subject(piece_id),
            ]
        })?;
        let next = incident
            .iter()
            .find(|(index, _)| Some(*index) != arrived_on && !walk.iter().any(|(w, _)| w == index));
        match next {
            Some(&(edge_index, other)) => {
                let forward = edges[edge_index].1 == current_point;
                walk.push((edge_index, forward));
                arrived_on = Some(edge_index);
                current_point = other;
                if current_point == first_point {
                    break;
                }
            }
            None => {
                return Err(vec![
                    Diagnostic::error(
                        "SEAM_NOT_CLOSED",
                        "The piece contour does not form a single closed loop.",
                    )
                    .for_subject(piece_id),
                ]);
            }
        }
    }
    if walk.len() != edges.len() {
        return Err(vec![
            Diagnostic::error(
                "SEAM_NOT_CLOSED",
                "The piece contour does not form a single closed loop.",
            )
            .for_subject(piece_id),
        ]);
    }

    let mut primitives = Vec::with_capacity(walk.len());
    for (index, forward) in walk {
        let (id, start_id, end_id, curve) = &edges[index];
        match curve {
            Some(bezier) => {
                let bezier = if forward {
                    *bezier
                } else {
                    CubicBezier {
                        p0: bezier.p3,
                        p1: bezier.p2,
                        p2: bezier.p1,
                        p3: bezier.p0,
                    }
                };
                primitives.push(PrimitiveEdge::Cubic {
                    id: *id,
                    curve: bezier,
                });
            }
            None => {
                let (start, end) = if forward {
                    (*start_id, *end_id)
                } else {
                    (*end_id, *start_id)
                };
                primitives.push(PrimitiveEdge::Line {
                    id: *id,
                    start: point_of(document, start)?,
                    end: point_of(document, end)?,
                });
            }
        }
    }
    // Verify geometric closure.
    let first = primitives[0].start_point().map_err(|e| vec![e])?;
    let last = primitives
        .last()
        .unwrap()
        .end_point()
        .map_err(|e| vec![e])?;
    if first.distance_to(last).map_err(|e| vec![e])? > crate::geometry::JOIN_TOLERANCE_MM {
        return Err(vec![
            Diagnostic::error(
                "SEAM_NOT_CLOSED",
                "The piece contour endpoints do not meet within join tolerance.",
            )
            .for_subject(piece_id),
        ]);
    }
    Ok(primitives)
}

fn point_of(document: &Document, id: Uuid) -> Result<PointMm, Vec<Diagnostic>> {
    document
        .construction_points
        .iter()
        .find(|point| point.id == id)
        .map(|point| point.point)
        .ok_or_else(|| {
            vec![
                Diagnostic::error("REF_UNRESOLVED", "Construction point is unavailable.")
                    .for_subject(id),
            ]
        })
}

// ---------------------------------------------------------------------------
// Flattening
// ---------------------------------------------------------------------------

/// One flattened source segment with normalized arc-length fractions.
#[derive(Debug, Clone, Copy)]
pub(crate) struct FlatSeg {
    pub(crate) a: PointMm,
    pub(crate) b: PointMm,
    pub(crate) f0: f64,
    pub(crate) f1: f64,
    pub(crate) edge: Uuid,
}

pub(crate) fn flatten_edge(
    edge: &PrimitiveEdge,
    tolerance: f64,
) -> Result<Vec<FlatSeg>, Diagnostic> {
    match edge {
        PrimitiveEdge::Line { id, start, end } => Ok(vec![FlatSeg {
            a: *start,
            b: *end,
            f0: 0.0,
            f1: 1.0,
            edge: *id,
        }]),
        PrimitiveEdge::Cubic { id, curve } => {
            let mut out = Vec::new();
            flatten_cubic(*curve, *id, 0.0, 1.0, 0, tolerance, &mut out)?;
            Ok(out)
        }
        PrimitiveEdge::Arc { id, arc } => {
            let radius = arc.radius;
            // Sagitta-limited angular step: chord deviation <= tolerance.
            let ratio = (1.0 - tolerance / radius).clamp(-1.0, 1.0);
            let max_step = 2.0 * ratio.acos();
            let steps = ((arc.sweep.abs() / max_step).ceil() as usize).clamp(1, 4096);
            let mut out = Vec::with_capacity(steps);
            for i in 0..steps {
                let t0 = i as f64 / steps as f64;
                let t1 = (i + 1) as f64 / steps as f64;
                out.push(FlatSeg {
                    a: arc.evaluate(t0)?,
                    b: arc.evaluate(t1)?,
                    f0: t0,
                    f1: t1,
                    edge: *id,
                });
            }
            Ok(out)
        }
    }
}

fn flatten_cubic(
    curve: CubicBezier,
    edge: Uuid,
    t0: f64,
    t1: f64,
    depth: usize,
    tolerance: f64,
    out: &mut Vec<FlatSeg>,
) -> Result<(), Diagnostic> {
    const MAX_DEPTH: usize = 16;
    let flat = cubic_flatness(curve);
    if flat <= tolerance || depth >= MAX_DEPTH {
        out.push(FlatSeg {
            a: curve.evaluate(0.0)?,
            b: curve.evaluate(1.0)?,
            f0: t0,
            f1: t1,
            edge,
        });
        return Ok(());
    }
    let (left, right) = curve.split(0.5)?;
    let mid = (t0 + t1) / 2.0;
    flatten_cubic(left, edge, t0, mid, depth + 1, tolerance, out)?;
    flatten_cubic(right, edge, mid, t1, depth + 1, tolerance, out)
}

/// Maximum distance of the control points from the baseline chord.
fn cubic_flatness(curve: CubicBezier) -> f64 {
    let dx = curve.p3.x - curve.p0.x;
    let dy = curve.p3.y - curve.p0.y;
    let len = dx.hypot(dy);
    if len <= crate::geometry::POSITION_TOLERANCE_MM {
        return curve
            .p1
            .distance_to(curve.p0)
            .unwrap_or(f64::INFINITY)
            .max(curve.p2.distance_to(curve.p0).unwrap_or(f64::INFINITY));
    }
    let dist = |p: PointMm| ((p.x - curve.p0.x) * dy - (p.y - curve.p0.y) * dx).abs() / len;
    dist(curve.p1).max(dist(curve.p2))
}

// ---------------------------------------------------------------------------
// Offset
// ---------------------------------------------------------------------------

struct OffsetSeg {
    /// Unit offset direction (left normal scaled by side sign).
    dir: PointMm,
    width: f64,
    /// Offset line anchor: source start + dir * width.
    line_start: PointMm,
    line_dir: PointMm,
    edge: Uuid,
    f0: f64,
    f1: f64,
}

/// Computes the seam allowance for an ordered closed contour.
///
/// Returns `Err` with diagnostics (and no contour) when the source topology
/// is invalid or the candidate offset self-intersects.
pub fn offset_contour(
    edges: &[PrimitiveEdge],
    spec: &SeamSpec,
) -> Result<SeamAllowance, Vec<Diagnostic>> {
    validate_spec(spec)?;
    if edges.len() < 3 {
        return Err(vec![Diagnostic::error(
            "SEAM_DEGENERATE",
            "A seam allowance requires at least three contour edges.",
        )]);
    }

    // Flatten every edge, then verify source topology on the flattened
    // polyline (adjacent flat segments share endpoints and are exempt).
    let mut flat: Vec<FlatSeg> = Vec::new();
    for edge in edges {
        flat.extend(flatten_edge(edge, spec.tolerance_mm).map_err(|e| vec![e])?);
    }
    if flat.len() < 3 {
        return Err(vec![Diagnostic::error(
            "SEAM_DEGENERATE",
            "The flattened contour has fewer than three segments.",
        )]);
    }

    // Source self-intersection check (GEO-007 semantics on flattened form).
    let topo_edges: Vec<ContourEdge> = flat
        .iter()
        .map(|seg| {
            (
                seg.edge,
                Segment {
                    start: seg.a,
                    end: seg.b,
                },
            )
        })
        .collect();
    if !contour_issues(&topo_edges, true)
        .map_err(|e| vec![e])?
        .is_empty()
    {
        let diagnostics = crate::topology::issue_diagnostics(&topo_edges, true)
            .map_err(|e| vec![e])?
            .into_iter()
            .map(|mut d| {
                d.code = "SA_TOPOLOGY_INVALID".to_string();
                d
            })
            .collect();
        return Err(diagnostics);
    }

    // Signed area decides which side is material; winding is normalized by
    // the sign rather than rewriting the contour.
    let points: Vec<PointMm> = flat.iter().map(|seg| seg.a).collect();
    let area = signed_area_mm2(&points).map_err(|e| vec![e])?;
    if area.abs() <= crate::geometry::AREA_TOLERANCE_MM2 {
        return Err(vec![Diagnostic::error(
            "SA_TOPOLOGY_INVALID",
            "The source contour has near-zero signed area.",
        )]);
    }
    let area_sign = if area > 0.0 { 1.0 } else { -1.0 };
    // Exterior offset points away from the enclosed area: for CCW that is
    // the right normal, i.e. left normal * -1.
    let side_sign = match spec.side {
        SeamSide::Exterior => -area_sign,
        SeamSide::Interior => area_sign,
    };

    // Build offset segments.
    let mut offsets: Vec<OffsetSeg> = Vec::with_capacity(flat.len());
    for seg in &flat {
        let dx = seg.b.x - seg.a.x;
        let dy = seg.b.y - seg.a.y;
        let len = dx.hypot(dy);
        if len <= crate::geometry::POSITION_TOLERANCE_MM {
            return Err(vec![
                Diagnostic::error(
                    "SA_DEGENERATE_EDGE",
                    "A flattened contour segment has no length.",
                )
                .for_subject(seg.edge),
            ]);
        }
        let tangent = PointMm {
            x: dx / len,
            y: dy / len,
        };
        // Left normal (-ty, tx) scaled by the side sign.
        let dir = PointMm {
            x: -tangent.y * side_sign,
            y: tangent.x * side_sign,
        };
        let mid_fraction = (seg.f0 + seg.f1) / 2.0;
        let width = width_at(spec, seg.edge, mid_fraction).map_err(|e| vec![e])?;
        offsets.push(OffsetSeg {
            dir,
            width,
            line_start: PointMm {
                x: seg.a.x + dir.x * width,
                y: seg.a.y + dir.y * width,
            },
            line_dir: tangent,
            edge: seg.edge,
            f0: seg.f0,
            f1: seg.f1,
        });
    }

    // Joins at every junction (cyclic). Junction k sits at the shared source
    // vertex between flat segment k-1 (incoming) and k (outgoing).
    let n = offsets.len();
    let vertex = |k: usize| flat[k].a; // start of segment k == end of k-1
    let mut warnings: Vec<Diagnostic> = Vec::new();
    // join_points[k] = points emitted at junction k, in traversal order.
    let mut join_points: Vec<Vec<SeamVertex>> = Vec::with_capacity(n);
    for k in 0..n {
        let incoming = &offsets[(k + n - 1) % n];
        let outgoing = &offsets[k];
        let v = vertex(k);
        let w_in = incoming.width;
        let w_out = outgoing.width;
        let local_width = w_in.max(w_out);
        // Points where each offset line meets the perpendicular through V.
        let a_in = PointMm {
            x: v.x + incoming.dir.x * w_in,
            y: v.y + incoming.dir.y * w_in,
        };
        let b_out = PointMm {
            x: v.x + outgoing.dir.x * w_out,
            y: v.y + outgoing.dir.y * w_out,
        };
        let same_edge = incoming.edge == outgoing.edge;
        match (spec.join, same_edge) {
            // Junctions inside one flattened source edge are smooth
            // continuations, never corners: connect the two offset feet.
            (_, true) | (JoinStyle::Bevel, false) => {
                join_points.push(vec![
                    SeamVertex {
                        point: a_in,
                        source_edge: incoming.edge,
                        source_fraction: incoming.f1,
                    },
                    SeamVertex {
                        point: b_out,
                        source_edge: outgoing.edge,
                        source_fraction: outgoing.f0,
                    },
                ]);
            }
            (JoinStyle::Miter, false) => {
                let miter = miter_point(incoming, outgoing, v, local_width, spec, &mut warnings)
                    .map_err(|e| vec![e])?;
                match miter {
                    Some(point) => join_points.push(vec![SeamVertex {
                        point,
                        source_edge: outgoing.edge,
                        source_fraction: outgoing.f0,
                    }]),
                    None => join_points.push(vec![
                        SeamVertex {
                            point: a_in,
                            source_edge: incoming.edge,
                            source_fraction: incoming.f1,
                        },
                        SeamVertex {
                            point: b_out,
                            source_edge: outgoing.edge,
                            source_fraction: outgoing.f0,
                        },
                    ]),
                }
            }
            (JoinStyle::Round, false) => {
                let mut pts = vec![SeamVertex {
                    point: a_in,
                    source_edge: incoming.edge,
                    source_fraction: incoming.f1,
                }];
                pts.extend(
                    round_join_points(v, incoming, outgoing, spec.tolerance_mm)
                        .map_err(|e| vec![e])?,
                );
                pts.push(SeamVertex {
                    point: b_out,
                    source_edge: outgoing.edge,
                    source_fraction: outgoing.f0,
                });
                join_points.push(pts);
            }
        }
    }

    // Assemble: concatenating the per-junction point lists in order yields
    // the closed offset polyline — the stretch between the last point of
    // junction k and the first point of junction k+1 is exactly the offset
    // of flat segment k.
    let mut vertices: Vec<SeamVertex> = Vec::new();
    for junction in &join_points {
        for point in junction {
            push_unique(&mut vertices, *point);
        }
    }
    // Drop a duplicated closing vertex if the first and last coincide.
    if vertices.len() > 1
        && vertices.first().zip(vertices.last()).is_some_and(|(a, b)| {
            a.point.distance_to(b.point).unwrap_or(f64::INFINITY)
                <= crate::geometry::POSITION_TOLERANCE_MM
        })
    {
        vertices.pop();
    }
    if vertices.len() < 3 {
        return Err(vec![Diagnostic::error(
            "SA_TOPOLOGY_INVALID",
            "The seam allowance collapsed to fewer than three vertices.",
        )]);
    }

    // Result self-intersection check on the candidate offset.
    let mut result_segments: Vec<ContourEdge> = Vec::new();
    for i in 0..vertices.len() {
        let a = vertices[i].point;
        let b = vertices[(i + 1) % vertices.len()].point;
        if a.distance_to(b).unwrap_or(0.0) <= crate::geometry::POSITION_TOLERANCE_MM {
            continue;
        }
        result_segments.push((vertices[i].source_edge, Segment { start: a, end: b }));
    }
    let result_issues = contour_issues(&result_segments, true).map_err(|e| vec![e])?;
    if !result_issues.is_empty() {
        let mut diagnostics: Vec<Diagnostic> = result_issues
            .iter()
            .map(|issue| {
                Diagnostic::error(
                    "SA_TOPOLOGY_INVALID",
                    format!(
                        "The seam allowance self-intersects near source edges {} and {}.",
                        issue.first_edge, issue.second_edge
                    ),
                )
                .for_subject(issue.first_edge)
            })
            .collect();
        diagnostics.sort_by(|a, b| a.code.cmp(&b.code).then(a.message.cmp(&b.message)));
        diagnostics.dedup_by(|a, b| a.code == b.code && a.message == b.message);
        return Err(diagnostics);
    }

    // Final area sanity: the offset of a valid contour must enclose area.
    let out_points: Vec<PointMm> = vertices.iter().map(|v| v.point).collect();
    match signed_area_mm2(&out_points) {
        Ok(area) if area.abs() > crate::geometry::AREA_TOLERANCE_MM2 => {}
        _ => {
            return Err(vec![Diagnostic::error(
                "SA_TOPOLOGY_INVALID",
                "The seam allowance encloses no valid area.",
            )]);
        }
    }

    Ok(SeamAllowance { vertices, warnings })
}

fn validate_spec(spec: &SeamSpec) -> Result<(), Vec<Diagnostic>> {
    if !spec.width_mm.is_finite() || spec.width_mm < 0.0 {
        return Err(vec![Diagnostic::error(
            "SA_WIDTH_INVALID",
            "The seam width must be finite and nonnegative.",
        )]);
    }
    if !spec.tolerance_mm.is_finite() || spec.tolerance_mm <= 0.0 {
        return Err(vec![Diagnostic::error(
            "SA_TOLERANCE_INVALID",
            "The flattening tolerance must be positive and finite.",
        )]);
    }
    if !spec.miter_limit.is_finite() || spec.miter_limit <= 0.0 {
        return Err(vec![Diagnostic::error(
            "SA_MITER_INVALID",
            "The miter limit must be positive and finite.",
        )]);
    }
    Ok(())
}

fn width_at(spec: &SeamSpec, edge: Uuid, fraction: f64) -> Result<f64, Diagnostic> {
    match spec.widths.get(&edge) {
        Some(profile) => profile.width_at(fraction),
        None => Ok(spec.width_mm),
    }
}

fn push_unique(vertices: &mut Vec<SeamVertex>, vertex: SeamVertex) {
    if let Some(last) = vertices.last()
        && last
            .point
            .distance_to(vertex.point)
            .unwrap_or(f64::INFINITY)
            <= crate::geometry::POSITION_TOLERANCE_MM
    {
        return;
    }
    vertices.push(vertex);
}

/// Intersection of the two offset tangent lines through the junction.
/// Returns `None` for parallel lines (bevel fallback) and emits
/// `SA_MITER_CLIPPED` when the miter exceeds `miter_limit × localWidth`.
fn miter_point(
    incoming: &OffsetSeg,
    outgoing: &OffsetSeg,
    vertex: PointMm,
    local_width: f64,
    spec: &SeamSpec,
    warnings: &mut Vec<Diagnostic>,
) -> Result<Option<PointMm>, Diagnostic> {
    // Lines through each offset anchor along the segment tangent.
    let in_end = PointMm {
        x: incoming.line_start.x + incoming.line_dir.x,
        y: incoming.line_start.y + incoming.line_dir.y,
    };
    let out_end = PointMm {
        x: outgoing.line_start.x + outgoing.line_dir.x,
        y: outgoing.line_start.y + outgoing.line_dir.y,
    };
    let Some(point) = line_intersection(incoming.line_start, in_end, outgoing.line_start, out_end)?
    else {
        return Ok(None);
    };
    let miter_length = point.distance_to(vertex)?;
    if local_width > 0.0 && miter_length > spec.miter_limit * local_width {
        warnings.push(
            Diagnostic::warning(
                "SA_MITER_CLIPPED",
                "Miter join exceeded the limit and fell back to bevel.",
            )
            .for_subject(incoming.edge),
        );
        return Ok(None);
    }
    Ok(Some(point))
}

/// Points along a circular-ish join around `center` from the incoming offset
/// direction to the outgoing one, interpolating the radius between the two
/// local widths. Interior points carry the outgoing edge's provenance.
fn round_join_points(
    center: PointMm,
    incoming: &OffsetSeg,
    outgoing: &OffsetSeg,
    tolerance: f64,
) -> Result<Vec<SeamVertex>, Diagnostic> {
    let dir_in = incoming.dir;
    let dir_out = outgoing.dir;
    let w_in = incoming.width;
    let w_out = outgoing.width;
    let cross = dir_in.x * dir_out.y - dir_in.y * dir_out.x;
    let dot = (dir_in.x * dir_out.x + dir_in.y * dir_out.y).clamp(-1.0, 1.0);
    let mut sweep = dot.acos();
    if cross < 0.0 {
        sweep = -sweep;
    }
    if sweep.abs() <= crate::geometry::ANGULAR_TOLERANCE_RAD {
        return Ok(Vec::new());
    }
    // Choose the sweep that stays on the offset (exterior) side: the short
    // way around is correct for convex corners; reflex corners take the long
    // way only when the short sweep would cross the material — approximated
    // here by always taking the sweep whose midpoint matches the bisector of
    // the offset directions.
    let radius = w_in.max(w_out);
    let ratio = (1.0 - tolerance / radius.max(tolerance)).clamp(-1.0, 1.0);
    let max_step = if radius > tolerance {
        2.0 * ratio.acos()
    } else {
        std::f64::consts::PI
    };
    let steps = ((sweep.abs() / max_step).ceil() as usize).clamp(1, 256);
    let mut points = Vec::with_capacity(steps.saturating_sub(1));
    for i in 1..steps {
        let t = i as f64 / steps as f64;
        let angle = dir_in_angle(dir_in) + sweep * t;
        let r = w_in + t * (w_out - w_in);
        points.push(SeamVertex {
            point: PointMm::new(center.x + r * angle.cos(), center.y + r * angle.sin())?,
            source_edge: outgoing.edge,
            source_fraction: outgoing.f0,
        });
    }
    Ok(points)
}

fn dir_in_angle(dir: PointMm) -> f64 {
    dir.y.atan2(dir.x)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::PointMm;

    fn pt(x: f64, y: f64) -> PointMm {
        PointMm::new(x, y).unwrap()
    }

    fn line(id: &str, a: PointMm, b: PointMm) -> PrimitiveEdge {
        PrimitiveEdge::Line {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, id.as_bytes()),
            start: a,
            end: b,
        }
    }

    fn ccw_square() -> Vec<PrimitiveEdge> {
        vec![
            line("e0", pt(0.0, 0.0), pt(10.0, 0.0)),
            line("e1", pt(10.0, 0.0), pt(10.0, 10.0)),
            line("e2", pt(10.0, 10.0), pt(0.0, 10.0)),
            line("e3", pt(0.0, 10.0), pt(0.0, 0.0)),
        ]
    }

    fn spec(width: f64, join: JoinStyle) -> SeamSpec {
        SeamSpec {
            side: SeamSide::Exterior,
            width_mm: width,
            widths: BTreeMap::new(),
            join,
            miter_limit: DEFAULT_MITER_LIMIT,
            tolerance_mm: 0.01,
        }
    }

    #[test]
    fn geo_006_square_exterior_miter() {
        let result = offset_contour(&ccw_square(), &spec(1.0, JoinStyle::Miter)).unwrap();
        assert!(result.warnings.is_empty());
        let points: Vec<PointMm> = result.vertices.iter().map(|v| v.point).collect();
        assert_eq!(points.len(), 4);
        let expected = [
            pt(-1.0, -1.0),
            pt(11.0, -1.0),
            pt(11.0, 11.0),
            pt(-1.0, 11.0),
        ];
        // Canonical CCW order starting anywhere; compare as cyclic sequence.
        let start = points
            .iter()
            .position(|p| *p == expected[0])
            .expect("expected corner missing");
        for i in 0..4 {
            let got = points[(start + i) % 4];
            let want = expected[i];
            assert!(
                got.distance_to(want).unwrap() <= 1e-8,
                "vertex {i}: got {got:?}, want {want:?}"
            );
        }
        let area = signed_area_mm2(&points).unwrap();
        assert!((area.abs() - 144.0).abs() <= 1e-8);
        assert!(area > 0.0, "result must stay CCW");
    }

    #[test]
    fn interior_offset_goes_inward() {
        let result = offset_contour(
            &ccw_square(),
            &SeamSpec {
                side: SeamSide::Interior,
                ..spec(1.0, JoinStyle::Miter)
            },
        )
        .unwrap();
        let points: Vec<PointMm> = result.vertices.iter().map(|v| v.point).collect();
        let area = signed_area_mm2(&points).unwrap();
        assert!((area - 64.0).abs() <= 1e-8);
    }

    #[test]
    fn cw_contour_exterior_still_outward() {
        // Same square wound clockwise: exterior must still expand outward.
        let cw = vec![
            line("e0", pt(0.0, 0.0), pt(0.0, 10.0)),
            line("e1", pt(0.0, 10.0), pt(10.0, 10.0)),
            line("e2", pt(10.0, 10.0), pt(10.0, 0.0)),
            line("e3", pt(10.0, 0.0), pt(0.0, 0.0)),
        ];
        let result = offset_contour(&cw, &spec(1.0, JoinStyle::Miter)).unwrap();
        let points: Vec<PointMm> = result.vertices.iter().map(|v| v.point).collect();
        let area = signed_area_mm2(&points).unwrap();
        assert!(area < 0.0, "CW source keeps CW offset");
        assert!((area.abs() - 144.0).abs() <= 1e-8);
    }

    #[test]
    fn negative_width_rejected() {
        let errors = offset_contour(&ccw_square(), &spec(-1.0, JoinStyle::Miter)).unwrap_err();
        assert!(errors.iter().any(|d| d.code == "SA_WIDTH_INVALID"));
    }

    #[test]
    fn bow_tie_rejected_without_contour() {
        let bow = vec![
            line("e0", pt(0.0, 0.0), pt(10.0, 10.0)),
            line("e1", pt(10.0, 10.0), pt(0.0, 10.0)),
            line("e2", pt(0.0, 10.0), pt(10.0, 0.0)),
            line("e3", pt(10.0, 0.0), pt(0.0, 0.0)),
        ];
        let errors = offset_contour(&bow, &spec(1.0, JoinStyle::Miter)).unwrap_err();
        assert!(errors.iter().any(|d| d.code == "SA_TOPOLOGY_INVALID"));
    }

    #[test]
    fn concave_notch_uses_miter() {
        // L-shape: 20x20 square minus a 10x10 corner notch.
        let lshape = vec![
            line("e0", pt(0.0, 0.0), pt(20.0, 0.0)),
            line("e1", pt(20.0, 0.0), pt(20.0, 10.0)),
            line("e2", pt(20.0, 10.0), pt(10.0, 10.0)),
            line("e3", pt(10.0, 10.0), pt(10.0, 20.0)),
            line("e4", pt(10.0, 20.0), pt(0.0, 20.0)),
            line("e5", pt(0.0, 20.0), pt(0.0, 0.0)),
        ];
        let result = offset_contour(&lshape, &spec(1.0, JoinStyle::Miter)).unwrap();
        let points: Vec<PointMm> = result.vertices.iter().map(|v| v.point).collect();
        // Source area 300; exterior miter offset area = A + w*perimeter + w^2*pi-ish.
        // For polygons with miter joins: A' = A + w*P + w^2 * sum(tan(ext/2)).
        // Just assert it grew and stays valid.
        let area = signed_area_mm2(&points).unwrap();
        assert!(area > 300.0);
        assert!(result.warnings.is_empty());
    }

    #[test]
    fn bevel_join_chamfers_corners() {
        let result = offset_contour(&ccw_square(), &spec(1.0, JoinStyle::Bevel)).unwrap();
        // 4 corners x 2 bevel points = 8 vertices.
        assert_eq!(result.vertices.len(), 8);
    }

    #[test]
    fn acute_spike_falls_back_to_bevel_with_warning() {
        // Sharp dart: a narrow V notch forces miter length beyond 4x width.
        let dart = vec![
            line("e0", pt(0.0, 0.0), pt(20.0, 0.0)),
            line("e1", pt(20.0, 0.0), pt(20.0, 20.0)),
            line("e2", pt(20.0, 20.0), pt(10.0, 1.0)),
            line("e3", pt(10.0, 1.0), pt(0.0, 20.0)),
            line("e4", pt(0.0, 20.0), pt(0.0, 0.0)),
        ];
        let result = offset_contour(&dart, &spec(1.0, JoinStyle::Miter)).unwrap();
        assert!(
            result.warnings.iter().any(|w| w.code == "SA_MITER_CLIPPED"),
            "expected miter clipping warning"
        );
    }

    #[test]
    fn cubic_edge_flattens_and_offsets() {
        // Triangle with one curved side (flattened at tolerance).
        // Two line edges + one cubic closing the loop.
        let curved = vec![
            line("e0", pt(0.0, 0.0), pt(10.0, 0.0)),
            line("e1", pt(10.0, 0.0), pt(20.0, 0.0)),
            PrimitiveEdge::Cubic {
                id: Uuid::new_v5(&Uuid::NAMESPACE_URL, b"c1"),
                curve: CubicBezier {
                    p0: pt(20.0, 0.0),
                    p1: pt(20.0, 20.0),
                    p2: pt(0.0, 20.0),
                    p3: pt(0.0, 0.0),
                },
            },
        ];
        let result = offset_contour(&curved, &spec(1.0, JoinStyle::Miter)).unwrap();
        assert!(result.vertices.len() > 8, "flattened curve adds vertices");
        let points: Vec<PointMm> = result.vertices.iter().map(|v| v.point).collect();
        assert!(signed_area_mm2(&points).unwrap() > 300.0);
    }

    #[test]
    fn per_edge_width_profile() {
        let mut widths = BTreeMap::new();
        let edge_id = Uuid::new_v5(&Uuid::NAMESPACE_URL, b"e0");
        widths.insert(
            edge_id,
            EdgeWidthProfile {
                knots: vec![(0.0, 1.0), (1.0, 3.0)],
            },
        );
        let s = SeamSpec {
            widths,
            ..spec(1.0, JoinStyle::Bevel)
        };
        let result = offset_contour(&ccw_square(), &s).unwrap();
        assert!(result.vertices.len() >= 8);
    }

    #[test]
    fn provenance_maps_vertices_to_source_edges() {
        let result = offset_contour(&ccw_square(), &spec(1.0, JoinStyle::Miter)).unwrap();
        let ids: Vec<Uuid> = ccw_square().iter().map(|e| e.id()).collect();
        for vertex in &result.vertices {
            assert!(ids.contains(&vertex.source_edge));
            assert!((0.0..=1.0).contains(&vertex.source_fraction));
        }
    }

    #[test]
    fn round_join_produces_arc_vertices() {
        let result = offset_contour(&ccw_square(), &spec(1.0, JoinStyle::Round)).unwrap();
        // 4 corners with several arc samples each.
        assert!(result.vertices.len() > 8);
        let points: Vec<PointMm> = result.vertices.iter().map(|v| v.point).collect();
        let area = signed_area_mm2(&points).unwrap();
        // Rounded corners cut area versus the mitered 144 mm².
        assert!(area > 100.0 && area < 144.0);
    }
}
