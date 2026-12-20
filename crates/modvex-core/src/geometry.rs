use crate::Diagnostic;
use serde::{Deserialize, Serialize};

pub const MAX_MAGNITUDE_MM: f64 = 1e12;
pub const POSITION_TOLERANCE_MM: f64 = 1e-8;
pub const RELATIVE_TOLERANCE: f64 = 1e-12;
pub const JOIN_TOLERANCE_MM: f64 = 1e-6;
pub const ANGULAR_TOLERANCE_RAD: f64 = 1e-10;
pub const AREA_TOLERANCE_MM2: f64 = 1e-10;
pub const MAX_SWEEP_RADIANS: f64 = 2.0 * std::f64::consts::PI;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct PointMm {
    pub x: f64,
    pub y: f64,
}

impl PointMm {
    pub fn new(x: f64, y: f64) -> Result<Self, Diagnostic> {
        validate_coordinate(x)?;
        validate_coordinate(y)?;
        Ok(Self { x, y })
    }

    pub fn distance_to(self, other: Self) -> Result<f64, Diagnostic> {
        self.validate()?;
        other.validate()?;
        let value = (self.x - other.x).hypot(self.y - other.y);
        finite_result(value)
    }

    pub fn validate(self) -> Result<(), Diagnostic> {
        validate_coordinate(self.x)?;
        validate_coordinate(self.y)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Segment {
    pub start: PointMm,
    pub end: PointMm,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum SegmentIntersection {
    None,
    One {
        point: PointMm,
        first_t: f64,
        second_t: f64,
    },
    Coincident,
    Degenerate,
}

impl Segment {
    pub fn intersection(self, other: Self) -> Result<SegmentIntersection, Diagnostic> {
        self.start.validate()?;
        self.end.validate()?;
        other.start.validate()?;
        other.end.validate()?;
        let rx = self.end.x - self.start.x;
        let ry = self.end.y - self.start.y;
        let sx = other.end.x - other.start.x;
        let sy = other.end.y - other.start.y;
        let cross = rx * sy - ry * sx;
        let qpx = other.start.x - self.start.x;
        let qpy = other.start.y - self.start.y;
        if rx.hypot(ry) <= POSITION_TOLERANCE_MM || sx.hypot(sy) <= POSITION_TOLERANCE_MM {
            return Ok(SegmentIntersection::Degenerate);
        }
        if approximately_zero(cross) {
            return if approximately_zero(qpx * ry - qpy * rx) {
                Ok(SegmentIntersection::Coincident)
            } else {
                Ok(SegmentIntersection::None)
            };
        }
        let first_t = (qpx * sy - qpy * sx) / cross;
        let second_t = (qpx * ry - qpy * rx) / cross;
        if !(0.0..=1.0).contains(&first_t) || !(0.0..=1.0).contains(&second_t) {
            return Ok(SegmentIntersection::None);
        }
        let point = PointMm::new(self.start.x + first_t * rx, self.start.y + first_t * ry)?;
        Ok(SegmentIntersection::One {
            point,
            first_t,
            second_t,
        })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct CubicBezier {
    pub p0: PointMm,
    pub p1: PointMm,
    pub p2: PointMm,
    pub p3: PointMm,
}

/// Validates a scalar millimetre quantity at the public boundary.
pub fn validate_length_mm(value: f64) -> Result<(), Diagnostic> {
    validate_coordinate(value)
}

/// Point at `distance_mm` from `(x, y)` along `angle_deg` degrees.
/// 0° is +X and 90° is +Y; axis angles land exactly on the axis.
pub fn point_at_distance_angle(
    x: f64,
    y: f64,
    distance_mm: f64,
    angle_deg: f64,
) -> Result<PointMm, Diagnostic> {
    for value in [x, y, distance_mm, angle_deg] {
        validate_coordinate(value)?;
    }
    let turn = angle_deg.rem_euclid(360.0);
    if turn == 0.0 {
        return PointMm::new(x + distance_mm, y);
    }
    if turn == 90.0 {
        return PointMm::new(x, y + distance_mm);
    }
    if turn == 180.0 {
        return PointMm::new(x - distance_mm, y);
    }
    if turn == 270.0 {
        return PointMm::new(x, y - distance_mm);
    }
    let radians = angle_deg.to_radians();
    PointMm::new(
        x + distance_mm * radians.cos(),
        y + distance_mm * radians.sin(),
    )
}

/// Point at `distance_mm` from `start` toward `end`. The ray continues past
/// `end` when the distance exceeds the segment length.
pub fn point_along_line(
    start: PointMm,
    end: PointMm,
    distance_mm: f64,
) -> Result<PointMm, Diagnostic> {
    start.validate()?;
    end.validate()?;
    validate_coordinate(distance_mm)?;
    let dx = end.x - start.x;
    let dy = end.y - start.y;
    let length = dx.hypot(dy);
    if length <= POSITION_TOLERANCE_MM {
        return Err(Diagnostic::error(
            "GEO_DEGENERATE",
            "The segment has no length.",
        ));
    }
    let scale = distance_mm / length;
    PointMm::new(start.x + dx * scale, start.y + dy * scale)
}

pub fn midpoint(start: PointMm, end: PointMm) -> Result<PointMm, Diagnostic> {
    start.validate()?;
    end.validate()?;
    PointMm::new((start.x + end.x) / 2.0, (start.y + end.y) / 2.0)
}

/// Intersection of the infinite lines through `a`-`b` and `c`-`d`.
/// Returns `None` for parallel or coincident lines.
pub fn line_intersection(
    a: PointMm,
    b: PointMm,
    c: PointMm,
    d: PointMm,
) -> Result<Option<PointMm>, Diagnostic> {
    a.validate()?;
    b.validate()?;
    c.validate()?;
    d.validate()?;
    let abx = b.x - a.x;
    let aby = b.y - a.y;
    let cdx = d.x - c.x;
    let cdy = d.y - c.y;
    let denom = abx * cdy - aby * cdx;
    let scale = abx.hypot(aby) * cdx.hypot(cdy);
    if scale.partial_cmp(&0.0) != Some(std::cmp::Ordering::Greater) || denom.abs() <= 1e-12 * scale
    {
        return Ok(None);
    }
    let t = ((c.x - a.x) * cdy - (c.y - a.y) * cdx) / denom;
    PointMm::new(a.x + t * abx, a.y + t * aby).map(Some)
}

/// Foot of the perpendicular from `point` onto the infinite line through
/// `line_start`-`line_end`. Errors when the line is degenerate.
pub fn perpendicular_foot(
    point: PointMm,
    line_start: PointMm,
    line_end: PointMm,
) -> Result<PointMm, Diagnostic> {
    point.validate()?;
    line_start.validate()?;
    line_end.validate()?;
    let dx = line_end.x - line_start.x;
    let dy = line_end.y - line_start.y;
    let length_sq = dx * dx + dy * dy;
    if length_sq <= POSITION_TOLERANCE_MM * POSITION_TOLERANCE_MM {
        return Err(Diagnostic::error(
            "GEO_DEGENERATE",
            "The reference line has no length.",
        ));
    }
    let t = ((point.x - line_start.x) * dx + (point.y - line_start.y) * dy) / length_sq;
    PointMm::new(line_start.x + t * dx, line_start.y + t * dy)
}

/// Maximum chord deviation for cubic flattening in construction tools.
pub const CONSTRUCTION_FLATTEN_TOLERANCE_MM: f64 = 0.05;

fn cubic_flat_enough(curve: CubicBezier, tolerance: f64) -> bool {
    let chord_x = curve.p3.x - curve.p0.x;
    let chord_y = curve.p3.y - curve.p0.y;
    let chord_len = chord_x.hypot(chord_y);
    let dist = |p: PointMm| {
        if chord_len <= f64::EPSILON {
            (p.x - curve.p0.x).hypot(p.y - curve.p0.y)
        } else {
            ((p.x - curve.p0.x) * chord_y - (p.y - curve.p0.y) * chord_x).abs() / chord_len
        }
    };
    dist(curve.p1).max(dist(curve.p2)) <= tolerance
}

fn flatten_cubic_into(
    curve: CubicBezier,
    tolerance: f64,
    depth: usize,
    out: &mut Vec<PointMm>,
) -> Result<(), Diagnostic> {
    const MAX_DEPTH: usize = 16;
    if depth >= MAX_DEPTH || cubic_flat_enough(curve, tolerance) {
        out.push(curve.p3);
        return Ok(());
    }
    let (left, right) = curve.split(0.5)?;
    flatten_cubic_into(left, tolerance, depth + 1, out)?;
    flatten_cubic_into(right, tolerance, depth + 1, out)
}

/// Flattens a cubic Bézier into a polyline whose chord deviation stays
/// within `tolerance_mm`. Deterministic.
pub fn flatten_cubic(curve: CubicBezier, tolerance_mm: f64) -> Result<Vec<PointMm>, Diagnostic> {
    curve.p0.validate()?;
    curve.p3.validate()?;
    validate_coordinate(tolerance_mm)?;
    let mut points = vec![curve.p0];
    flatten_cubic_into(curve, tolerance_mm, 0, &mut points)?;
    Ok(points)
}

/// Total arc length of the flattened cubic approximation.
pub fn cubic_arc_length(curve: CubicBezier, tolerance_mm: f64) -> Result<f64, Diagnostic> {
    let points = flatten_cubic(curve, tolerance_mm)?;
    let mut length = 0.0;
    for pair in points.windows(2) {
        length += pair[0].distance_to(pair[1])?;
    }
    Ok(length)
}

/// Point at `distance_mm` arc length along the cubic. Errors with
/// `GEO_DISTANCE_RANGE` when the distance falls outside `[0, length]`.
pub fn point_at_arc_length(
    curve: CubicBezier,
    distance_mm: f64,
    tolerance_mm: f64,
) -> Result<PointMm, Diagnostic> {
    let points = flatten_cubic(curve, tolerance_mm)?;
    let mut remaining = distance_mm;
    for pair in points.windows(2) {
        let seg_len = pair[0].distance_to(pair[1])?;
        if remaining <= seg_len {
            if seg_len <= POSITION_TOLERANCE_MM {
                return Ok(pair[0]);
            }
            let t = remaining / seg_len;
            return PointMm::new(
                pair[0].x + t * (pair[1].x - pair[0].x),
                pair[0].y + t * (pair[1].y - pair[0].y),
            );
        }
        remaining -= seg_len;
    }
    Err(Diagnostic::error(
        "GEO_DISTANCE_RANGE",
        "The distance exceeds the curve length.",
    ))
}

/// Intersection points between two cubics (flattened at `tolerance_mm`),
/// returning the candidate nearest to `near`. `None` when the curves do
/// not cross within tolerance.
pub fn curve_intersection_near(
    curve_a: CubicBezier,
    curve_b: CubicBezier,
    near: PointMm,
    tolerance_mm: f64,
) -> Result<Option<PointMm>, Diagnostic> {
    let poly_a = flatten_cubic(curve_a, tolerance_mm)?;
    let poly_b = flatten_cubic(curve_b, tolerance_mm)?;
    let mut best: Option<(f64, PointMm)> = None;
    for a in poly_a.windows(2) {
        for b in poly_b.windows(2) {
            let seg_a = Segment {
                start: a[0],
                end: a[1],
            };
            let seg_b = Segment {
                start: b[0],
                end: b[1],
            };
            if let Ok(SegmentIntersection::One { point, .. }) = seg_a.intersection(seg_b) {
                let d = near.distance_to(point)?;
                if best.is_none_or(|(bd, _)| d < bd) {
                    best = Some((d, point));
                }
            }
        }
    }
    Ok(best.map(|(_, p)| p))
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct BoundsMm {
    pub min: PointMm,
    pub max: PointMm,
}

impl CubicBezier {
    pub fn evaluate(self, t: f64) -> Result<PointMm, Diagnostic> {
        validate_parameter(t)?;
        self.p0.validate()?;
        self.p1.validate()?;
        self.p2.validate()?;
        self.p3.validate()?;
        let u = 1.0 - t;
        PointMm::new(
            u.powi(3) * self.p0.x
                + 3.0 * u.powi(2) * t * self.p1.x
                + 3.0 * u * t.powi(2) * self.p2.x
                + t.powi(3) * self.p3.x,
            u.powi(3) * self.p0.y
                + 3.0 * u.powi(2) * t * self.p1.y
                + 3.0 * u * t.powi(2) * self.p2.y
                + t.powi(3) * self.p3.y,
        )
    }

    pub fn derivative(self, t: f64) -> Result<PointMm, Diagnostic> {
        validate_parameter(t)?;
        self.p0.validate()?;
        self.p1.validate()?;
        self.p2.validate()?;
        self.p3.validate()?;
        let u = 1.0 - t;
        PointMm::new(
            3.0 * u.powi(2) * (self.p1.x - self.p0.x)
                + 6.0 * u * t * (self.p2.x - self.p1.x)
                + 3.0 * t.powi(2) * (self.p3.x - self.p2.x),
            3.0 * u.powi(2) * (self.p1.y - self.p0.y)
                + 6.0 * u * t * (self.p2.y - self.p1.y)
                + 3.0 * t.powi(2) * (self.p3.y - self.p2.y),
        )
    }

    pub fn sample(self, segments: usize) -> Result<Vec<PointMm>, Diagnostic> {
        if segments == 0 {
            return Err(Diagnostic::error(
                "GEO_DEGENERATE",
                "A curve sample requires at least one segment.",
            ));
        }
        (0..=segments)
            .map(|index| self.evaluate(index as f64 / segments as f64))
            .collect()
    }

    pub fn bounds(self) -> Result<BoundsMm, Diagnostic> {
        let points = [self.p0, self.p1, self.p2, self.p3];
        for point in points {
            point.validate()?;
        }
        let min = PointMm::new(
            points.iter().map(|p| p.x).fold(f64::INFINITY, f64::min),
            points.iter().map(|p| p.y).fold(f64::INFINITY, f64::min),
        )?;
        let max = PointMm::new(
            points.iter().map(|p| p.x).fold(f64::NEG_INFINITY, f64::max),
            points.iter().map(|p| p.y).fold(f64::NEG_INFINITY, f64::max),
        )?;
        Ok(BoundsMm { min, max })
    }

    /// De Casteljau subdivision at `t`. Both halves share the split point
    /// and reproduce the original curve exactly up to binary64 rounding.
    pub fn split(self, t: f64) -> Result<(Self, Self), Diagnostic> {
        validate_parameter(t)?;
        self.p0.validate()?;
        self.p1.validate()?;
        self.p2.validate()?;
        self.p3.validate()?;
        let lerp = |a: PointMm, b: PointMm| -> Result<PointMm, Diagnostic> {
            PointMm::new(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y))
        };
        let q0 = lerp(self.p0, self.p1)?;
        let q1 = lerp(self.p1, self.p2)?;
        let q2 = lerp(self.p2, self.p3)?;
        let r0 = lerp(q0, q1)?;
        let r1 = lerp(q1, q2)?;
        let s = lerp(r0, r1)?;
        Ok((
            Self {
                p0: self.p0,
                p1: q0,
                p2: r0,
                p3: s,
            },
            Self {
                p0: s,
                p1: r1,
                p2: q2,
                p3: self.p3,
            },
        ))
    }
}

/// Signed sweep direction reported by [`signed_area_mm2`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Orientation {
    CounterClockwise,
    Clockwise,
}

/// Compensated (Neumaier) shoelace signed area of a closed polygonal chain.
/// Positive area means counter-clockwise in the right-handed model plane.
pub fn signed_area_mm2(points: &[PointMm]) -> Result<f64, Diagnostic> {
    if points.len() < 3 {
        return Err(Diagnostic::error(
            "GEO_DEGENERATE",
            "A closed contour requires at least three positions.",
        ));
    }
    for point in points {
        point.validate()?;
    }
    let mut sum = 0.0;
    let mut compensation = 0.0;
    for index in 0..points.len() {
        let current = points[index];
        let next = points[(index + 1) % points.len()];
        let cross = current.x * next.y - next.x * current.y;
        let adjusted = cross - compensation;
        let new_sum = sum + adjusted;
        compensation = (new_sum - sum) - adjusted;
        sum = new_sum;
    }
    finite_result(0.5 * sum)
}

pub fn orientation(points: &[PointMm]) -> Result<Orientation, Diagnostic> {
    let area = signed_area_mm2(points)?;
    if area.abs() <= AREA_TOLERANCE_MM2 {
        return Err(Diagnostic::error(
            "GEO_DEGENERATE",
            "Contour signed area is below the tolerance.",
        ));
    }
    Ok(if area > 0.0 {
        Orientation::CounterClockwise
    } else {
        Orientation::Clockwise
    })
}

/// Circular arc primitive: center, positive radius, start angle, signed sweep.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct CircularArc {
    pub center: PointMm,
    pub radius: f64,
    pub start_angle: f64,
    pub sweep: f64,
}

impl CircularArc {
    pub fn new(
        center: PointMm,
        radius: f64,
        start_angle: f64,
        sweep: f64,
    ) -> Result<Self, Diagnostic> {
        center.validate()?;
        if !radius.is_finite() || !start_angle.is_finite() || !sweep.is_finite() {
            return Err(Diagnostic::error(
                "GEO_NONFINITE",
                "Arc values must be finite.",
            ));
        }
        if radius.abs() > MAX_MAGNITUDE_MM {
            return Err(Diagnostic::error(
                "GEO_RANGE",
                "Arc radius exceeds the supported range.",
            ));
        }
        if radius <= POSITION_TOLERANCE_MM {
            return Err(Diagnostic::error(
                "GEO_DEGENERATE",
                "Arc radius must exceed the position tolerance.",
            ));
        }
        if sweep == 0.0 {
            return Err(Diagnostic::error(
                "GEO_DEGENERATE",
                "Arc sweep must be nonzero.",
            ));
        }
        if sweep.abs() > MAX_SWEEP_RADIANS {
            return Err(Diagnostic::error(
                "GEO_RANGE",
                "Arc sweep must not exceed one full turn.",
            ));
        }
        Ok(Self {
            center,
            radius,
            start_angle,
            sweep,
        })
    }

    /// Point at normalized parameter `t` in `[0, 1]` along the sweep.
    pub fn evaluate(&self, t: f64) -> Result<PointMm, Diagnostic> {
        validate_parameter(t)?;
        let angle = self.start_angle + t * self.sweep;
        PointMm::new(
            self.center.x + self.radius * angle.cos(),
            self.center.y + self.radius * angle.sin(),
        )
    }

    pub fn length(&self) -> Result<f64, Diagnostic> {
        finite_result(self.radius * self.sweep.abs())
    }
}

fn validate_coordinate(value: f64) -> Result<(), Diagnostic> {
    if !value.is_finite() {
        Err(Diagnostic::error(
            "GEO_NONFINITE",
            "Geometry values must be finite.",
        ))
    } else if value.abs() > MAX_MAGNITUDE_MM {
        Err(Diagnostic::error(
            "GEO_RANGE",
            "Geometry values exceed the supported range.",
        ))
    } else {
        Ok(())
    }
}
fn validate_parameter(value: f64) -> Result<(), Diagnostic> {
    if value.is_finite() && (0.0..=1.0).contains(&value) {
        Ok(())
    } else {
        Err(Diagnostic::error(
            "GEO_PARAMETER",
            "Curve parameters must be finite values from zero through one.",
        ))
    }
}
fn finite_result(value: f64) -> Result<f64, Diagnostic> {
    if value.is_finite() {
        Ok(value)
    } else {
        Err(Diagnostic::error(
            "GEO_NONFINITE",
            "Geometry calculation produced a non-finite value.",
        ))
    }
}
fn approximately_zero(value: f64) -> bool {
    value.abs() <= POSITION_TOLERANCE_MM.max(RELATIVE_TOLERANCE * value.abs())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn measures_and_intersects_segments() {
        assert_eq!(
            PointMm::new(0.0, 0.0)
                .unwrap()
                .distance_to(PointMm::new(3.0, 4.0).unwrap())
                .unwrap(),
            5.0
        );
        let hit = Segment {
            start: PointMm::new(0., 0.).unwrap(),
            end: PointMm::new(10., 0.).unwrap(),
        }
        .intersection(Segment {
            start: PointMm::new(5., -5.).unwrap(),
            end: PointMm::new(5., 5.).unwrap(),
        })
        .unwrap();
        assert!(
            matches!(hit, SegmentIntersection::One { point, .. } if point == PointMm {x:5.,y:0.})
        );
    }
    fn sample_curve() -> CubicBezier {
        CubicBezier {
            p0: PointMm::new(0., 0.).unwrap(),
            p1: PointMm::new(0., 3.).unwrap(),
            p2: PointMm::new(3., 3.).unwrap(),
            p3: PointMm::new(3., 0.).unwrap(),
        }
    }

    #[test]
    fn evaluates_cubic() {
        assert_eq!(
            sample_curve().evaluate(0.5).unwrap(),
            PointMm { x: 1.5, y: 2.25 }
        );
    }

    #[test]
    fn rejects_nonfinite_and_out_of_range_coordinates() {
        assert_eq!(
            PointMm::new(f64::NAN, 0.0).unwrap_err().code,
            "GEO_NONFINITE"
        );
        assert_eq!(
            PointMm::new(f64::INFINITY, 1.0).unwrap_err().code,
            "GEO_NONFINITE"
        );
        assert_eq!(
            PointMm::new(MAX_MAGNITUDE_MM + 1.0, 0.0).unwrap_err().code,
            "GEO_RANGE"
        );
    }

    #[test]
    fn classifies_parallel_miss_and_degenerate_segment() {
        let horizontal = Segment {
            start: PointMm::new(0.0, 0.0).unwrap(),
            end: PointMm::new(10.0, 0.0).unwrap(),
        };
        let parallel = Segment {
            start: PointMm::new(0.0, 2.0).unwrap(),
            end: PointMm::new(10.0, 2.0).unwrap(),
        };
        assert_eq!(
            horizontal.intersection(parallel).unwrap(),
            SegmentIntersection::None
        );
        let degenerate = Segment {
            start: PointMm::new(1.0, 1.0).unwrap(),
            end: PointMm::new(1.0, 1.0).unwrap(),
        };
        assert_eq!(
            degenerate.intersection(horizontal).unwrap(),
            SegmentIntersection::Degenerate
        );
    }

    #[test]
    fn rejects_parameter_and_empty_sample() {
        let curve = sample_curve();
        assert_eq!(curve.evaluate(-0.1).unwrap_err().code, "GEO_PARAMETER");
        assert_eq!(curve.evaluate(1.1).unwrap_err().code, "GEO_PARAMETER");
        assert_eq!(curve.sample(0).unwrap_err().code, "GEO_DEGENERATE");
    }

    #[test]
    fn control_bounds_contain_curve_samples() {
        let curve = sample_curve();
        let bounds = curve.bounds().unwrap();
        for t in [0.0, 0.5, 1.0] {
            let point = curve.evaluate(t).unwrap();
            assert!(point.x >= bounds.min.x && point.x <= bounds.max.x);
            assert!(point.y >= bounds.min.y && point.y <= bounds.max.y);
        }
    }

    #[test]
    fn geo_003_triangle_area_and_orientation() {
        let triangle = [
            PointMm::new(0.0, 0.0).unwrap(),
            PointMm::new(10.0, 0.0).unwrap(),
            PointMm::new(0.0, 10.0).unwrap(),
        ];
        let area = signed_area_mm2(&triangle).unwrap();
        assert!((area - 50.0).abs() <= 1e-10);
        assert_eq!(
            orientation(&triangle).unwrap(),
            Orientation::CounterClockwise
        );
        let reversed = [triangle[0], triangle[2], triangle[1]];
        assert!(signed_area_mm2(&reversed).unwrap() < 0.0);
        assert_eq!(orientation(&reversed).unwrap(), Orientation::Clockwise);
    }

    #[test]
    fn geo_004_cubic_split_shares_endpoint() {
        let curve = sample_curve();
        let (left, right) = curve.split(0.5).unwrap();
        let joint = left.p3;
        assert_eq!(right.p0, joint);
        let expected = curve.evaluate(0.5).unwrap();
        assert!((joint.x - expected.x).abs() <= 1e-8);
        assert!((joint.y - expected.y).abs() <= 1e-8);
        for t in [0.0, 0.25, 0.5, 0.75, 1.0] {
            let whole = curve.evaluate(t).unwrap();
            let piece = if t <= 0.5 {
                left.evaluate(t * 2.0).unwrap()
            } else {
                right.evaluate((t - 0.5) * 2.0).unwrap()
            };
            assert!((piece.x - whole.x).abs() <= 1e-8, "t={t}");
            assert!((piece.y - whole.y).abs() <= 1e-8, "t={t}");
        }
    }

    #[test]
    fn geo_005_quarter_arc_length_and_midpoint() {
        let arc = CircularArc::new(
            PointMm::new(0.0, 0.0).unwrap(),
            10.0,
            0.0,
            std::f64::consts::FRAC_PI_2,
        )
        .unwrap();
        let expected_length = 5.0 * std::f64::consts::PI;
        assert!((arc.length().unwrap() - expected_length).abs() <= 1e-8);
        let mid = arc.evaluate(0.5).unwrap();
        let expected = 5.0 * std::f64::consts::SQRT_2;
        assert!((mid.x - expected).abs() <= 1e-8);
        assert!((mid.y - expected).abs() <= 1e-8);
    }

    #[test]
    fn geo_008_segment_intersection_parameters_stable() {
        let first = Segment {
            start: PointMm::new(0.0, 0.0).unwrap(),
            end: PointMm::new(10.0, 0.0).unwrap(),
        };
        let second = Segment {
            start: PointMm::new(5.0, -5.0).unwrap(),
            end: PointMm::new(5.0, 5.0).unwrap(),
        };
        for _ in 0..100 {
            let hit = first.intersection(second).unwrap();
            match hit {
                SegmentIntersection::One {
                    point,
                    first_t,
                    second_t,
                } => {
                    assert!((point.x - 5.0).abs() <= 1e-8);
                    assert!((point.y - 0.0).abs() <= 1e-8);
                    assert!((first_t - 0.5).abs() <= 1e-8);
                    assert!((second_t - 0.5).abs() <= 1e-8);
                }
                other => panic!("expected one intersection, got {other:?}"),
            }
        }
    }

    #[test]
    fn arc_rejects_degenerate_values() {
        let center = PointMm::new(0.0, 0.0).unwrap();
        assert!(CircularArc::new(center, 0.0, 0.0, 1.0).is_err());
        assert!(CircularArc::new(center, 5.0, 0.0, 0.0).is_err());
        assert!(CircularArc::new(center, 5.0, 0.0, 3.0 * std::f64::consts::PI).is_err());
    }
}
