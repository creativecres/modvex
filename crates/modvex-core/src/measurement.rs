use crate::Diagnostic;
use crate::formula::{Ast, Dimension, Number, evaluate, parse, references};
use crate::grading::{self, GradeContext, GradeRule};
use serde::{Deserialize, Serialize};
use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet, BinaryHeap};
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Measurement {
    pub id: Uuid,
    pub key: String,
    pub dimension: Dimension,
    pub source: MeasurementSource,
    /// Optional grade rule; only literal sources are graded directly.
    #[serde(default)]
    pub grade: Option<GradeRule>,
    /// Optional link to a measurement profile (metadata only).
    #[serde(default)]
    pub profile_id: Option<Uuid>,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum MeasurementSource {
    Literal { value: f64 },
    Formula { expression: String },
}

/// A named value in the `increment` namespace. Increments are formula
/// records that participate in the same dependency graph as measurements,
/// so `measurement.*` and `increment.*` may reference each other.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Increment {
    pub id: Uuid,
    pub key: String,
    pub dimension: Dimension,
    pub source: MeasurementSource,
}

struct Node<'a> {
    namespace: &'static str,
    id: Uuid,
    key: String,
    qualified: String,
    dimension: Dimension,
    source: &'a MeasurementSource,
    grade: Option<&'a GradeRule>,
    ast: Option<Ast>,
    parse_error: Option<Diagnostic>,
    dependencies: BTreeSet<String>,
}

pub fn evaluate_all(
    measurements: &[Measurement],
) -> Result<BTreeMap<String, Number>, Vec<Diagnostic>> {
    evaluate_all_graded(measurements, None)
}

/// Evaluates measurements with an optional grade context. Graded literals
/// resolve through their `GradeRule`; formulas see graded dependency values.
pub fn evaluate_all_graded(
    measurements: &[Measurement],
    grade: Option<&GradeContext>,
) -> Result<BTreeMap<String, Number>, Vec<Diagnostic>> {
    evaluate_document(measurements, &[], grade)
}

/// Evaluates the `measurement` and `increment` namespaces as a single
/// dependency graph. References resolve by qualified name
/// (`measurement.<key>`, `increment.<key>`); both namespaces may depend on
/// each other. `geometry.*` and `grade.*` references resolve against values
/// injected by callers through the returned map in future phases.
pub fn evaluate_document(
    measurements: &[Measurement],
    increments: &[Increment],
    grade: Option<&GradeContext>,
) -> Result<BTreeMap<String, Number>, Vec<Diagnostic>> {
    let mut diagnostics = Vec::new();
    let mut nodes: BTreeMap<String, Node> = BTreeMap::new();

    for measurement in measurements {
        let qualified = format!("measurement.{}", measurement.key);
        if nodes.contains_key(&qualified) {
            diagnostics.push(
                Diagnostic::error("NAME_DUPLICATE", "Measurement keys must be unique.")
                    .for_subject(measurement.id),
            );
            continue;
        }
        nodes.insert(
            qualified.clone(),
            Node {
                namespace: "measurement",
                id: measurement.id,
                key: measurement.key.clone(),
                qualified,
                dimension: measurement.dimension,
                source: &measurement.source,
                grade: measurement.grade.as_ref(),
                ast: None,
                parse_error: None,
                dependencies: BTreeSet::new(),
            },
        );
    }
    for increment in increments {
        let qualified = format!("increment.{}", increment.key);
        if nodes.contains_key(&qualified) {
            diagnostics.push(
                Diagnostic::error("NAME_DUPLICATE", "Increment keys must be unique.")
                    .for_subject(increment.id),
            );
            continue;
        }
        nodes.insert(
            qualified.clone(),
            Node {
                namespace: "increment",
                id: increment.id,
                key: increment.key.clone(),
                qualified,
                dimension: increment.dimension,
                source: &increment.source,
                grade: None,
                ast: None,
                parse_error: None,
                dependencies: BTreeSet::new(),
            },
        );
    }
    if !diagnostics.is_empty() {
        return Err(diagnostics);
    }

    let names: BTreeSet<String> = nodes.keys().cloned().collect();
    for node in nodes.values_mut() {
        if let MeasurementSource::Formula { expression } = node.source {
            match parse(expression) {
                Ok(ast) => {
                    node.dependencies = references(&ast)
                        .into_iter()
                        .filter(|reference| names.contains(reference))
                        .collect();
                    node.ast = Some(ast);
                }
                Err(error) => node.parse_error = Some(error),
            }
        }
    }

    let cyclic = cyclic_components(&nodes);
    let mut failed: BTreeSet<String> = BTreeSet::new();
    for component in &cyclic {
        let mut ordered: Vec<&Node> = component.iter().map(|key| &nodes[key]).collect();
        ordered.sort_by_key(|node| node.id);
        let members = ordered
            .iter()
            .map(|node| node.qualified.clone())
            .collect::<Vec<_>>()
            .join(", ");
        for node in ordered {
            diagnostics.push(
                Diagnostic::error(
                    "DEP_CYCLE",
                    format!("Formula dependency cycle involves: {members}."),
                )
                .for_subject(node.id),
            );
            failed.insert(node.qualified.clone());
        }
    }

    let mut values = BTreeMap::new();
    let mut dependents: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    let mut indegree: BTreeMap<String, usize> = BTreeMap::new();
    for (key, node) in &nodes {
        if failed.contains(key) {
            continue;
        }
        let mut count = 0;
        for dependency in &node.dependencies {
            if failed.contains(dependency) {
                continue;
            }
            dependents
                .entry(dependency.clone())
                .or_default()
                .insert(key.clone());
            count += 1;
        }
        indegree.insert(key.clone(), count);
    }
    let mut ready: BinaryHeap<Reverse<(Uuid, String)>> = BinaryHeap::new();
    for (key, node) in &nodes {
        if failed.contains(key) {
            continue;
        }
        if indegree.get(key).copied().unwrap_or(0) == 0 {
            ready.push(Reverse((node.id, key.clone())));
        }
    }

    while let Some(Reverse((_, key))) = ready.pop() {
        let node = &nodes[&key];
        if let Some(error) = &node.parse_error {
            diagnostics.push(error.clone().for_subject(node.id));
            failed.insert(key.clone());
            continue;
        }
        let blocked_by = node
            .dependencies
            .iter()
            .find(|dependency| failed.contains(*dependency))
            .cloned();
        if let Some(dependency) = blocked_by {
            diagnostics.push(
                Diagnostic::error(
                    "DEP_BLOCKED",
                    format!("Formula is blocked by failed dependency '{dependency}'."),
                )
                .for_subject(node.id),
            );
            failed.insert(key.clone());
            continue;
        }
        let candidate = match node.source {
            MeasurementSource::Literal { value } => {
                let graded = match (node.grade, grade) {
                    (Some(rule), Some(context)) => {
                        grading::evaluate_rule(rule, *value, node.dimension, context)
                    }
                    _ => Ok(*value),
                };
                match graded {
                    Ok(magnitude) if magnitude.is_finite() => Ok(Number {
                        magnitude,
                        dimension: node.dimension,
                    }),
                    Ok(_) => Err(Diagnostic::error(
                        "NUM_NONFINITE",
                        "Measurement literal must be finite.",
                    )),
                    Err(error) => Err(error),
                }
            }
            MeasurementSource::Formula { .. } => {
                let ast = node.ast.as_ref().expect("parsed formula AST");
                evaluate(ast, &values)
            }
        };
        match candidate {
            Ok(value) if value.dimension == node.dimension => {
                values.insert(node.qualified.clone(), value);
                if node.namespace == "measurement" {
                    values.insert(node.key.clone(), value);
                }
            }
            Ok(_) => {
                diagnostics.push(
                    Diagnostic::error(
                        "DIM_MISMATCH",
                        "Named value result does not match its declared dimension.",
                    )
                    .for_subject(node.id),
                );
                failed.insert(key.clone());
            }
            Err(error) => {
                diagnostics.push(error.for_subject(node.id));
                failed.insert(key.clone());
            }
        }
        for dependent in dependents.get(&key).cloned().unwrap_or_default() {
            if let Some(count) = indegree.get_mut(&dependent) {
                *count = count.saturating_sub(1);
                if *count == 0
                    && !failed.contains(&dependent)
                    && let Some(dependent_node) = nodes.get(&dependent)
                {
                    ready.push(Reverse((dependent_node.id, dependent)));
                }
            }
        }
    }

    if diagnostics.is_empty() {
        Ok(values)
    } else {
        Err(diagnostics)
    }
}

/// Tarjan strongly connected components over the measurement dependency
/// graph. Returns components that form a cycle (size > 1 or a self-loop),
/// each sorted internally by member UUID for stable diagnostics.
fn cyclic_components(nodes: &BTreeMap<String, Node>) -> Vec<Vec<String>> {
    struct Tarjan<'a> {
        nodes: &'a BTreeMap<String, Node<'a>>,
        index: usize,
        indices: BTreeMap<String, usize>,
        lowlink: BTreeMap<String, usize>,
        stack: Vec<String>,
        on_stack: BTreeSet<String>,
        components: Vec<Vec<String>>,
    }
    impl<'a> Tarjan<'a> {
        fn visit(&mut self, key: &str) {
            let index = self.index;
            self.index += 1;
            self.indices.insert(key.to_string(), index);
            self.lowlink.insert(key.to_string(), index);
            self.stack.push(key.to_string());
            self.on_stack.insert(key.to_string());
            let dependencies: Vec<String> = self.nodes[key].dependencies.iter().cloned().collect();
            for dependency in dependencies {
                if !self.indices.contains_key(&dependency) {
                    self.visit(&dependency);
                    let low = self.lowlink[&dependency].min(self.lowlink[key]);
                    self.lowlink.insert(key.to_string(), low);
                } else if self.on_stack.contains(&dependency) {
                    let low = self.indices[&dependency].min(self.lowlink[key]);
                    self.lowlink.insert(key.to_string(), low);
                }
            }
            if self.lowlink[key] == self.indices[key] {
                let mut component = Vec::new();
                while let Some(member) = self.stack.pop() {
                    self.on_stack.remove(&member);
                    let done = member == key;
                    component.push(member);
                    if done {
                        break;
                    }
                }
                let cyclic = component.len() > 1
                    || self.nodes[&component[0]]
                        .dependencies
                        .contains(&component[0]);
                if cyclic {
                    self.components.push(component);
                }
            }
        }
    }
    let mut tarjan = Tarjan {
        nodes,
        index: 0,
        indices: BTreeMap::new(),
        lowlink: BTreeMap::new(),
        stack: Vec::new(),
        on_stack: BTreeSet::new(),
        components: Vec::new(),
    };
    for key in nodes.keys() {
        if !tarjan.indices.contains_key(key) {
            tarjan.visit(key);
        }
    }
    tarjan.components
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::formula::Dimension;

    fn measurement(key: &str, source: MeasurementSource) -> Measurement {
        Measurement {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, key.as_bytes()),
            key: key.into(),
            dimension: Dimension::LENGTH,
            source,
            grade: None,
            profile_id: None,
        }
    }

    fn literal(key: &str, value: f64) -> Measurement {
        measurement(key, MeasurementSource::Literal { value })
    }

    fn formula(key: &str, expression: &str) -> Measurement {
        measurement(
            key,
            MeasurementSource::Formula {
                expression: expression.into(),
            },
        )
    }

    fn increment(key: &str, source: MeasurementSource) -> Increment {
        Increment {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, format!("increment:{key}").as_bytes()),
            key: key.into(),
            dimension: Dimension::LENGTH,
            source,
        }
    }

    fn increment_formula(key: &str, expression: &str) -> Increment {
        increment(
            key,
            MeasurementSource::Formula {
                expression: expression.into(),
            },
        )
    }

    #[test]
    fn par_002_increment_namespace_graph_ordering() {
        // measurement.waist=cm(70), increment.ease=cm(4),
        // increment.half=(measurement.waist + increment.ease)/2 = 370 mm.
        let waist = literal("waist", 0.0);
        let waist = Measurement {
            source: MeasurementSource::Formula {
                expression: "cm(70)".into(),
            },
            ..waist
        };
        let ease = increment(
            "ease",
            MeasurementSource::Formula {
                expression: "cm(4)".into(),
            },
        );
        let half = increment_formula("half", "(measurement.waist + increment.ease) / 2");
        let values = evaluate_document(&[waist], &[ease, half], None).unwrap();
        let result = values["increment.half"];
        assert!((result.magnitude - 370.0).abs() <= 1e-8);
        assert_eq!(result.dimension, Dimension::LENGTH);
    }

    #[test]
    fn increments_and_measurements_share_one_graph() {
        // A measurement may depend on an increment and vice versa.
        let waist = literal("waist", 700.0);
        let derived = formula("derived", "measurement.waist + increment.step");
        let step = increment("step", MeasurementSource::Literal { value: 5.0 });
        let back = increment_formula("back", "measurement.derived - measurement.waist");
        let values = evaluate_document(&[waist, derived], &[step, back], None).unwrap();
        assert_eq!(values["measurement.derived"].magnitude, 705.0);
        assert_eq!(values["increment.back"].magnitude, 5.0);
    }

    #[test]
    fn par_004_increment_cycle_lists_members() {
        let a = increment_formula("a", "increment.b + mm(1)");
        let b = increment_formula("b", "increment.a + mm(1)");
        let (id_a, id_b) = (a.id, b.id);
        let errors = evaluate_document(&[], &[a, b], None).unwrap_err();
        let cycle: Vec<_> = errors.iter().filter(|d| d.code == "DEP_CYCLE").collect();
        assert_eq!(cycle.len(), 2);
        let mut subjects: Vec<Uuid> = cycle.iter().filter_map(|d| d.subject).collect();
        subjects.sort();
        assert_eq!(subjects, vec![id_a.min(id_b), id_a.max(id_b)]);
        for diagnostic in &cycle {
            assert!(diagnostic.message.contains("increment.a"));
            assert!(diagnostic.message.contains("increment.b"));
        }
    }

    #[test]
    fn duplicate_increment_keys_rejected() {
        let a = increment("dup", MeasurementSource::Literal { value: 1.0 });
        let b = increment("dup", MeasurementSource::Literal { value: 2.0 });
        assert!(
            evaluate_document(&[], &[a, b], None)
                .unwrap_err()
                .iter()
                .any(|d| d.code == "NAME_DUPLICATE")
        );
    }

    #[test]
    fn measurement_and_increment_may_share_a_key() {
        // Namespaces are distinct: measurement.ease and increment.ease coexist.
        let measurement = literal("ease", 10.0);
        let increment = increment("ease", MeasurementSource::Literal { value: 4.0 });
        let values = evaluate_document(&[measurement], &[increment], None).unwrap();
        assert_eq!(values["measurement.ease"].magnitude, 10.0);
        assert_eq!(values["increment.ease"].magnitude, 4.0);
    }

    #[test]
    fn resolves_forward_formula() {
        let a = formula("a", "measurement.b / 2");
        let b = formula("b", "cm(4)");
        assert_eq!(
            evaluate_all(&[a, b]).unwrap()["measurement.a"].magnitude,
            20.0
        );
    }

    #[test]
    fn rejects_duplicate_names() {
        assert!(
            evaluate_all(&[literal("waist", 700.0), literal("waist", 720.0)])
                .unwrap_err()
                .iter()
                .any(|diagnostic| diagnostic.code == "NAME_DUPLICATE")
        );
    }

    #[test]
    fn detects_cycles() {
        let a = formula("a", "measurement.b");
        let b = formula("b", "measurement.a");
        assert!(
            evaluate_all(&[a, b])
                .unwrap_err()
                .iter()
                .any(|d| d.code == "DEP_CYCLE")
        );
    }

    #[test]
    fn par_004_cycle_lists_scc_members_in_uuid_order() {
        // Keys chosen so lexical key order differs from UUID order.
        let a = formula("zzz", "measurement.aaa");
        let b = formula("aaa", "measurement.zzz");
        let dependent = formula("mid", "measurement.zzz + measurement.aaa");
        let (id_a, id_b) = (a.id, b.id);
        let errors = evaluate_all(&[a, b, dependent]).unwrap_err();
        let cycle: Vec<_> = errors.iter().filter(|d| d.code == "DEP_CYCLE").collect();
        assert_eq!(cycle.len(), 2);
        let mut subjects: Vec<Uuid> = cycle.iter().filter_map(|d| d.subject).collect();
        subjects.sort();
        assert_eq!(subjects, vec![id_a.min(id_b), id_a.max(id_b)]);
        for diagnostic in &cycle {
            let message = &diagnostic.message;
            assert!(message.contains("aaa") && message.contains("zzz"));
        }
        assert!(errors.iter().any(|d| d.code == "DEP_BLOCKED"));
    }

    #[test]
    fn blocked_dependents_do_not_commit_stale_values() {
        let broken = formula("broken", "measurement.missing");
        let dependent = formula("dependent", "measurement.broken + mm(1)");
        let errors = evaluate_all(&[broken, dependent]).unwrap_err();
        assert!(errors.iter().any(|d| d.code == "REF_UNRESOLVED"));
        assert!(errors.iter().any(|d| d.code == "DEP_BLOCKED"));
    }

    #[test]
    fn determinism_100_evaluations_byte_identical() {
        let measurements = vec![
            literal("waist", 700.0),
            formula("ease", "measurement.waist / 4 + cm(2)"),
            formula("half", "(measurement.waist + measurement.ease) / 2"),
            formula("angle", "sin(deg(30)) * measurement.half"),
            literal("height", 1760.0),
        ];
        let mut expected = None;
        for _ in 0..100 {
            let report = serde_json::to_string(&evaluate_all(&measurements).unwrap()).unwrap();
            match &expected {
                None => expected = Some(report),
                Some(previous) => assert_eq!(&report, previous),
            }
        }
    }

    #[test]
    fn dimension_mismatch_fails_measurement() {
        let bad = Measurement {
            id: Uuid::new_v5(&Uuid::NAMESPACE_URL, b"bad"),
            key: "bad".into(),
            dimension: Dimension::LENGTH,
            source: MeasurementSource::Formula {
                expression: "1 + 1".into(),
            },
            grade: None,
            profile_id: None,
        };
        assert!(
            evaluate_all(&[bad])
                .unwrap_err()
                .iter()
                .any(|d| d.code == "DIM_MISMATCH")
        );
    }
}
