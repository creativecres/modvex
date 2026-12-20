//! Contour topology validation. Reports self-intersections and overlaps with
//! the implicated edge UUIDs instead of repairing geometry silently.

use crate::Diagnostic;
use crate::geometry::{PointMm, Segment, SegmentIntersection};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// A directed contour edge: stable edge UUID plus its segment geometry.
pub type ContourEdge = (Uuid, Segment);

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TopologyIssue {
    pub code: &'static str,
    pub first_edge: Uuid,
    pub second_edge: Uuid,
    pub point: Option<PointMm>,
}

/// Adjacency is positional: only consecutive edges in the contour order (and
/// the wrap pair for closed contours) are exempt. Nonconsecutive edges that
/// happen to share a vertex are self-touches and must be reported.
fn edges_adjacent(closed: bool, index_a: usize, index_b: usize, len: usize) -> bool {
    index_b == index_a + 1 || (closed && index_a == 0 && index_b == len - 1)
}

/// Finds intersections between nonadjacent contour edges. Adjacent edges are
/// skipped; every other crossing, touch, or overlap is reported with both
/// edge UUIDs.
pub fn contour_issues(
    edges: &[ContourEdge],
    closed: bool,
) -> Result<Vec<TopologyIssue>, Diagnostic> {
    for (_, segment) in edges {
        segment.start.validate()?;
        segment.end.validate()?;
    }
    let mut issues = Vec::new();
    for i in 0..edges.len() {
        for j in (i + 1)..edges.len() {
            if edges_adjacent(closed, i, j, edges.len()) {
                continue;
            }
            match edges[i].1.intersection(edges[j].1)? {
                SegmentIntersection::One { point, .. } => issues.push(TopologyIssue {
                    code: "TOPO_SELF_INTERSECTION",
                    first_edge: edges[i].0,
                    second_edge: edges[j].0,
                    point: Some(point),
                }),
                SegmentIntersection::Coincident => issues.push(TopologyIssue {
                    code: "TOPO_OVERLAP",
                    first_edge: edges[i].0,
                    second_edge: edges[j].0,
                    point: None,
                }),
                SegmentIntersection::None | SegmentIntersection::Degenerate => {}
            }
        }
    }
    Ok(issues)
}

pub fn issue_diagnostics(
    edges: &[ContourEdge],
    closed: bool,
) -> Result<Vec<Diagnostic>, Diagnostic> {
    Ok(contour_issues(edges, closed)?
        .into_iter()
        .map(|issue| {
            let message = match issue.point {
                Some(point) => format!(
                    "Contour edges {} and {} intersect at ({:.6}, {:.6}) mm.",
                    issue.first_edge, issue.second_edge, point.x, point.y
                ),
                None => format!(
                    "Contour edges {} and {} overlap.",
                    issue.first_edge, issue.second_edge
                ),
            };
            Diagnostic::error(issue.code, message).for_subject(issue.first_edge)
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::PointMm;

    fn point(x: f64, y: f64) -> PointMm {
        PointMm::new(x, y).unwrap()
    }

    fn edge(name: &str, a: PointMm, b: PointMm) -> ContourEdge {
        (
            Uuid::new_v5(&Uuid::NAMESPACE_URL, name.as_bytes()),
            Segment { start: a, end: b },
        )
    }

    #[test]
    fn geo_007_bow_tie_reports_self_intersection() {
        let edges = vec![
            edge("ab", point(0.0, 0.0), point(10.0, 10.0)),
            edge("bc", point(10.0, 10.0), point(0.0, 10.0)),
            edge("cd", point(0.0, 10.0), point(10.0, 0.0)),
            edge("da", point(10.0, 0.0), point(0.0, 0.0)),
        ];
        let issues = contour_issues(&edges, true).unwrap();
        assert!(!issues.is_empty());
        assert!(
            issues
                .iter()
                .all(|issue| issue.code == "TOPO_SELF_INTERSECTION")
        );
        let diagnostics = issue_diagnostics(&edges, true).unwrap();
        assert!(
            diagnostics
                .iter()
                .any(|d| d.code == "TOPO_SELF_INTERSECTION")
        );
        // Every reported pair must name two distinct edge UUIDs.
        for issue in &issues {
            assert_ne!(issue.first_edge, issue.second_edge);
        }
    }

    #[test]
    fn simple_square_has_no_issues() {
        let edges = vec![
            edge("e0", point(0.0, 0.0), point(10.0, 0.0)),
            edge("e1", point(10.0, 0.0), point(10.0, 10.0)),
            edge("e2", point(10.0, 10.0), point(0.0, 10.0)),
            edge("e3", point(0.0, 10.0), point(0.0, 0.0)),
        ];
        assert!(contour_issues(&edges, true).unwrap().is_empty());
    }

    #[test]
    fn overlapping_nonadjacent_edges_report_overlap() {
        let edges = vec![
            edge("e0", point(0.0, 0.0), point(10.0, 0.0)),
            edge("e1", point(10.0, 0.0), point(10.0, 10.0)),
            edge("e2", point(10.0, 10.0), point(0.0, 10.0)),
            edge("e3", point(2.0, 0.0), point(8.0, 0.0)),
        ];
        // e3 lies on top of e0 -> TOPO_OVERLAP between nonadjacent edges.
        let issues = contour_issues(&edges, false).unwrap();
        assert!(issues.iter().any(|issue| issue.code == "TOPO_OVERLAP"));
        assert!(
            issues
                .iter()
                .all(|issue| issue.first_edge != issue.second_edge)
        );
    }
}
