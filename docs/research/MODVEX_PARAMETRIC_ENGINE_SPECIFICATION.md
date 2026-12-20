# MODVEX Parametric Engine Specification

## 1. Scope and evidence boundary

This specification defines an original, deterministic MODVEX expression and parametric-evaluation engine. It does not implement, reproduce, or claim compatibility with a third-party parser, document schema, or measurement file format.

- **SOURCE FINDING** — The reviewed Seamly2D snapshot has an expression subsystem with numeric literals, variables, constants, functions, unary minus, arithmetic, comparison, logical and ternary-related tokens; it lists `_pi` and `_e` and a broad math-function set. `dossiers/DOSSIER_C.md`, §1, `@commit unavailable (non-Git snapshot)`.
- **SOURCE FINDING** — The reviewed snapshot's calculator performs a token-resolution pass against its variable container, evaluates formulas, and marks empty or non-finite `VFormula` results as errors with numeric zero. Its persisted evaluation representation uses semicolon arguments, commas as thousands separators, and decimal points. `dossiers/DOSSIER_C.md`, §1, `@commit unavailable (non-Git snapshot)`.
- **SOURCE FINDING** — The reviewed snapshot records individual measurement values as formula/value expressions. Its multisize rows store base value plus independent size and height increments, and inspected code computes a linear selected value. `dossiers/DOSSIER_C.md`, §§2–5, `@commit unavailable (non-Git snapshot)`.
- **SOURCE FINDING** — The inspected multisize calculation warns and returns zero for inch-based gradation. `dossiers/DOSSIER_C.md`, §§4–5, `@commit unavailable (non-Git snapshot)`.
- **OBSERVED BEHAVIOR** — No Seamly2D parser, measurement conversion, grading interaction, or test was run. All comparative statements above are static-source findings, not verified runtime behavior.
- **MODVEX HYPOTHESIS/PROPOSAL** — MODVEX persists a locale-invariant language, has explicit dimension errors rather than zero fallbacks, and uses a separately specified evaluation snapshot.

## 2. Values, names, and evaluation context

### 2.1 Typed values

- **MODVEX HYPOTHESIS/PROPOSAL** — A runtime value is either `Number { magnitude: finite binary64, dimension: Dimension }` or `Boolean`. `Dimension` is an integer exponent vector `(length, angle)` whose supported exponents are each in `[-4,4]`. The common dimensions are `Scalar=(0,0)`, `Length=(1,0)`, `Area=(2,0)`, and `Angle=(0,1)`.
- **MODVEX HYPOTHESIS/PROPOSAL** — Persisted lengths use millimetres and angles use radians. `displayUnit` is presentation metadata and never changes a value's dimension or canonical magnitude.
- **MODVEX HYPOTHESIS/PROPOSAL** — Every result must be finite. Overflow, division by zero, invalid function domains, invalid powers, and NaN are evaluation errors; they never become an arbitrary sentinel value.

### 2.2 Namespaces and records

- **MODVEX HYPOTHESIS/PROPOSAL** — Names use ASCII identifier spelling in version 1: `[A-Za-z_][A-Za-z0-9_]{0,127}`. A document exposes names through explicit namespaces: `measurement.<id>`, `increment.<id>`, `geometry.<id>`, and `grade.<id>`. The dot separates namespace and identifier and is not part of either identifier.
- **MODVEX HYPOTHESIS/PROPOSAL** — A measurement record contains UUID, namespace-qualified ID, localized label, description, classification (`known` or `custom`), provenance, declared dimension, source expression or fixed value, and display-unit preference. `known`/`custom` is an explicit field, not a name-prefix convention.
- **MODVEX HYPOTHESIS/PROPOSAL** — Geometry variables are read-only context values with typed meanings, such as a point coordinate (`Length`), segment length (`Length`), or included angle (`Angle`). The geometry subsystem publishes them only from a validated, immutable geometry snapshot.

## 3. Persisted expression grammar

The language is locale-invariant. Whitespace may occur between tokens. Decimal points are `.`; digit grouping, localized decimals, assignment, member access beyond the namespace separator, string literals, and implicit multiplication are intentionally absent.

```ebnf
expression       = conditional ;
conditional      = logical_or, [ "?", expression, ":", conditional ] ;
logical_or       = logical_and, { "||", logical_and } ;
logical_and      = equality, { "&&", equality } ;
equality         = comparison, { ( "==" | "!=" ), comparison } ;
comparison       = additive, { ( "<" | "<=" | ">" | ">=" ), additive } ;
additive         = multiplicative, { ( "+" | "-" ), multiplicative } ;
multiplicative   = power, { ( "*" | "/" | "%" ), power } ;
power            = unary, [ "^", power ] ;
unary            = ( "+" | "-" | "!" ), unary | primary ;
primary          = number | boolean | reference | call | "(", expression, ")" ;
call             = identifier, "(", [ expression, { ",", expression } ], ")" ;
reference        = namespace, ".", identifier ;
namespace        = identifier ;
identifier       = identifier_start, { identifier_continue } ;
identifier_start = "A"…"Z" | "a"…"z" | "_" ;
identifier_continue = identifier_start | "0"…"9" ;
number           = digits, [ ".", digits ], [ exponent ]
                 | ".", digits, [ exponent ] ;
digits           = digit, { digit } ;
digit            = "0"…"9" ;
exponent         = ( "e" | "E" ), [ "+" | "-" ], digits ;
boolean          = "true" | "false" ;
```

- **MODVEX HYPOTHESIS/PROPOSAL** — `^` is right-associative. All other binary operators associate left-to-right within their EBNF level. The parser is defined by this grammar and an explicit precedence table, not by host-language evaluation.
- **MODVEX HYPOTHESIS/PROPOSAL** — The `? :` condition must be Boolean. Only the selected arm is evaluated, and both arms must type-check to the same dimension during validation.
- **MODVEX HYPOTHESIS/PROPOSAL** — A source expression serializes in normalized UTF-8 form without comments. The formatter writes one canonical whitespace-free representation and preserves the original editor text separately for user experience if desired.

## 4. Semantics and dimensions

### 4.1 Operators

| Operator | Operand requirements | Result |
|---|---|---|
| `+`, `-` | Same dimension | Same dimension |
| `*` | Any supported dimensions | Exponents added |
| `/` | Nonzero divisor, supported dimensions | Exponents subtracted |
| `%` | Scalar operands; nonzero right operand | Scalar remainder |
| `^` | Base dimension supported; exponent must be dimensionless integral value in `[-4,4]` | Base exponents multiplied by exponent |
| `<`, `<=`, `>`, `>=`, `==`, `!=` | Same dimensions | Boolean |
| `&&`, `||`, `!` | Boolean operands | Boolean |

- **MODVEX HYPOTHESIS/PROPOSAL** — Numeric literals are `Scalar`. Unit construction is explicit: `mm(x)`, `cm(x)`, and `inch(x)` accept a Scalar and return Length; `rad(x)` and `deg(x)` accept a Scalar and return Angle. Thus `cm(2)` is a Length, while bare `2` is a Scalar.
- **MODVEX HYPOTHESIS/PROPOSAL** — The built-in constants are `pi()` and `e()`, both Scalar. The version-1 pure function allowlist is `abs`, `min`, `max`, `clamp`, `round`, `floor`, `ceil`, `sqrt`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan2`, `ln`, `log10`, `exp`, `mm`, `cm`, `inch`, `rad`, and `deg`.
- **MODVEX HYPOTHESIS/PROPOSAL** — `abs`, `min`, `max`, `clamp`, `round`, `floor`, and `ceil` preserve a common input dimension. `sqrt` requires even exponents and halves them. `sin`, `cos`, and `tan` require Angle and return Scalar. `asin` and `acos` require Scalar in `[-1,1]` and return Angle. `atan2` requires two values of the same dimension and returns Angle. `ln`, `log10`, and `exp` require Scalar; logarithms additionally require a positive argument.
- **MODVEX HYPOTHESIS/PROPOSAL** — `min` and `max` require one or more arguments of the same dimension. The engine has no assignment operator and no mutable variable creation from an expression.

### 4.2 Calculation semantics

- **MODVEX HYPOTHESIS/PROPOSAL** — Parsing produces a typed AST. Static name resolution collects references before evaluation. Evaluation reads a single immutable context snapshot and returns either `Value` or an ordered diagnostic set.
- **MODVEX HYPOTHESIS/PROPOSAL** — Decimal source text is parsed with a documented correctly-rounded decimal-to-binary64 routine. Arithmetic uses supported-target IEEE-754 binary64 round-to-nearest, ties-to-even. Fast-math transformations, locale APIs, system time, random values, network access, and filesystem reads are prohibited in the evaluator.
- **MODVEX HYPOTHESIS/PROPOSAL** — Functions have no side effects. Function arguments evaluate left-to-right. A document's formula results are committed together only if all required formulas and downstream geometry validation succeed.

## 5. Dependency graph, updates, and cycle handling

- **MODVEX HYPOTHESIS/PROPOSAL** — The engine builds a directed graph with an edge `A → B` when formula `A` references variable `B`. Nodes include measurements, increments, derived geometry variables, grade parameters, and formula-backed construction parameters.
- **MODVEX HYPOTHESIS/PROPOSAL** — Resolve names against one schema version and context snapshot. Duplicate normalized IDs in a namespace fail validation with `NAME_DUPLICATE`; unresolved references fail with `REF_UNRESOLVED` and name the referring source span.
- **MODVEX HYPOTHESIS/PROPOSAL** — Use Tarjan strongly connected components in lexical UUID order. An SCC of more than one node, or a self-reference, produces `DEP_CYCLE` for every member. Nodes depending on a cyclic or failed node receive `DEP_BLOCKED` with the causal diagnostic ID; they are never evaluated using stale values.
- **MODVEX HYPOTHESIS/PROPOSAL** — Acyclic nodes evaluate in a stable topological order. Among ready nodes, select lexical raw UUID order. Formula edits and grade-selection changes create a candidate snapshot; failed candidate evaluation leaves the prior valid snapshot intact and returns diagnostics for UI review.
- **MODVEX HYPOTHESIS/PROPOSAL** — Incremental evaluation may reuse a node only when its canonical AST, resolved dependency IDs and values, grade selection, function-set version, unit policy, and tolerance profile match the cached evaluation key.

## 6. Measurements and grading

### 6.1 Individual measurements

- **MODVEX HYPOTHESIS/PROPOSAL** — An individual measurement may be fixed or formula-backed. Its declared dimension is normally Length; the engine validates this after evaluation. Metadata (person/profile information, notes, provenance) is separate from formula data and does not participate in calculations.
- **MODVEX HYPOTHESIS/PROPOSAL** — A user may reference another measurement only by its namespace-qualified ID. Forward references are valid because the dependency graph, rather than document order, decides evaluation order.

### 6.2 Grade dimensions and table policies

- **MODVEX HYPOTHESIS/PROPOSAL** — A grading dimension has UUID, ID, physical dimension, canonical base value, allowed ordered values, interpolation policy, and display unit. Version 1 supports `size` and `height` as Length dimensions but does not encode their semantics in special parser behavior.
- **MODVEX HYPOTHESIS/PROPOSAL** — A `LinearGradeRule` declares `baseValue`, `baseDimensionValue[i]`, and `incrementPerStep[i]`. For selected vector `x`, it evaluates `baseValue + Σ ((x[i]-baseDimensionValue[i])/step[i]) × incrementPerStep[i]`. Each ratio is Scalar; each increment has the same dimension as the base value.
- **MODVEX HYPOTHESIS/PROPOSAL** — A `GridGradeTable` stores complete values at ordered coordinates. In one dimension, non-knot selections use linear interpolation. In two dimensions, they use bilinear interpolation: `(1-u)(1-v)V00 + u(1-v)V10 + (1-u)vV01 + uvV11`. A selection exactly on a knot returns the stored value.
- **MODVEX HYPOTHESIS/PROPOSAL** — Default policy rejects selections outside declared allowed values with `GRADE_OUT_OF_RANGE`; no implicit extrapolation occurs. A future schema may opt into bounded linear extrapolation, but it must declare the interval and show a user-visible warning.
- **MODVEX HYPOTHESIS/PROPOSAL** — Grade selection changes all affected measurements, formulas, and geometry in one transaction. If an affected value, formula, constraint, or geometry validation fails, the selection is not committed.

### 6.3 Evidence comparison

- **SOURCE FINDING** — The reviewed Seamly2D snapshot’s multisize records contain base, size-increase, and height-increase fields and its inspected calculation uses independent size/height linear terms. `dossiers/DOSSIER_C.md`, §§2, 4, and 5, `@commit unavailable (non-Git snapshot)`.
- **SOURCE FINDING** — Inspected Seamly2D UI code updates measurements, requests a lightweight document parse, and attempts restoration on failure after size/height changes. `dossiers/DOSSIER_C.md`, §5, `@commit unavailable (non-Git snapshot)`.
- **MODVEX HYPOTHESIS/PROPOSAL** — MODVEX adopts an explicit transactional graph evaluation and supports documented grid interpolation as an independent product decision. This is not a claim about Seamly2D’s table interpolation, direct grade rules, atomicity, or user-visible behavior.

## 7. Diagnostics and error model

- **MODVEX HYPOTHESIS/PROPOSAL** — A diagnostic contains stable code, severity (`error` or `warning`), source span where relevant, subject UUID, dependency path, safe human message, and structured details. Messages must not include secrets or host paths.

| Code | Condition | Result |
|---|---|---|
| `LEX_INVALID` / `PARSE_UNEXPECTED` | Invalid token or grammar violation | No AST for formula |
| `NAME_DUPLICATE` / `REF_UNRESOLVED` | Duplicate ID or missing name | Candidate snapshot invalid |
| `TYPE_BOOLEAN_REQUIRED` / `DIM_MISMATCH` | Invalid Boolean use or dimensional arithmetic | Formula invalid |
| `NUM_DIV_ZERO` / `NUM_DOMAIN` / `NUM_NONFINITE` | Numerical fault | Formula invalid |
| `DEP_CYCLE` / `DEP_BLOCKED` | Cycle or causal failure | Affected values unavailable |
| `GRADE_OUT_OF_RANGE` / `GRADE_GRID_INCOMPLETE` | Invalid selection/table | Grade transaction rejected |
| `LIMIT_TOKENS` / `LIMIT_DEPTH` / `LIMIT_FUEL` | Resource limit reached | Evaluation aborted safely |

- **MODVEX HYPOTHESIS/PROPOSAL** — Errors are values in the evaluation result, not exceptions that cross the host/UI boundary. A warning may accompany a valid result only for an explicit, versioned policy such as approved extrapolation. Errors block dependent engineering output.

## 8. Reproducibility and security

### 8.1 Reproducibility

- **MODVEX HYPOTHESIS/PROPOSAL** — Canonical evaluation input includes expression grammar version, canonical AST hash, resolved variable UUIDs and typed values, grade selection, function-set version, and numeric-policy version. The engine emits this input hash and the output typed value in its report.
- **MODVEX HYPOTHESIS/PROPOSAL** — Canonical numeric data uses the same hexadecimal binary64 serialization defined by `MODVEX_GEOMETRY_SPECIFICATION.md`. Node order, graph traversal, and diagnostic ordering are stable as defined above.
- **MODVEX HYPOTHESIS/PROPOSAL** — Golden tests compare typed values and canonical diagnostics. Cross-platform support requires byte-identical canonical reports for the conformance set; a target that cannot meet this requirement is not a supported deterministic-evaluation target.

### 8.2 Security boundary

- **MODVEX HYPOTHESIS/PROPOSAL** — Expressions are data interpreted solely by the grammar in §3. They cannot execute shell commands, scripts, WASM, SQL, plugins, macros, network calls, filesystem operations, dynamic library loading, reflection, or arbitrary host functions.
- **MODVEX HYPOTHESIS/PROPOSAL** — The version-1 limits are: expression UTF-8 length 16 KiB; 4,096 tokens; AST depth 64; 256 call arguments; 10,000 graph nodes per document; 100,000 dependency edges; 1,000,000 evaluation fuel units per transaction; and 64 MiB temporary evaluator memory. Exceeding any limit returns the matching `LIMIT_*` error without partial state commit.
- **MODVEX HYPOTHESIS/PROPOSAL** — The evaluator exposes an immutable typed context only. Plugin-defined functions and user-defined functions are out of scope for version 1 and require a separately sandboxed, capability-reviewed specification if introduced.

## 9. Conformance tests and acceptance criteria

Every vector in this section is a **MODVEX HYPOTHESIS/PROPOSAL**. It is independently derived and does not state Seamly2D behavior.

| ID | Input and derivation | Expected result | Acceptance criterion |
|---|---|---|---|
| PAR-001 | `mm(10) + cm(2)`. `cm(2)=20 mm`, so `10+20=30`. | `30 mm`, dimension Length | Magnitude error ≤ `1e-8 mm`; type is Length. |
| PAR-002 | `measurement.waist=cm(70)`, `increment.ease=cm(4)`, `increment.half=(measurement.waist + increment.ease)/2`. Sum is `74 cm`; divide by Scalar `2`. | `increment.half=37 cm = 370 mm` | Graph orders dependencies before `half`; result is Length. |
| PAR-003 | `mm(1) + deg(1)`. Addition requires equal dimensions. | `DIM_MISMATCH` | No numeric result or snapshot commit. |
| PAR-004 | `increment.a=increment.b+1`; `increment.b=increment.a+1`. Each node reaches the other. | `DEP_CYCLE` on `a` and `b` | Both diagnostics list the SCC members in UUID order; neither value evaluates. |
| PAR-005 | Linear grade: `baseValue=900 mm`, base size `500 mm`, base height `1760 mm`, steps `20 mm` and `60 mm`, increments `20 mm` and `6 mm`; choose size `540 mm`, height `1880 mm`. Ratios are `(540-500)/20=2` and `(1880-1760)/60=2`; value is `900+2×20+2×6`. | `952 mm` | Exact within `1e-8 mm`; transaction reports selected coordinates. |
| PAR-006 | Grid values `V00=10`, `V10=20`, `V01=30`, `V11=50` mm at normalized rectangle corners. Select `u=0.25,v=0.5`: `0.75×0.5×10 + 0.25×0.5×20 + 0.75×0.5×30 + 0.25×0.5×50`. | `23.75 mm` | Bilinear result within `1e-8 mm`. |
| PAR-007 | `sqrt(mm(9) * mm(9))`. Product dimension is Area and magnitude is `81 mm²`; square root halves exponents. | `9 mm`, dimension Length | Magnitude error ≤ `1e-8 mm`; type is Length. |
| PAR-008 | `sin(deg(30))`; `30°=π/6` radians and `sin(π/6)=0.5`. | Scalar `0.5` | Error ≤ `1e-15`; function requires Angle. |
| PAR-009 | `1 / 0` and `ln(0)`. | `NUM_DIV_ZERO`; `NUM_DOMAIN` | Each fails without a non-finite result. |
| PAR-010 | A source string containing 4,097 tokens, with otherwise valid syntax. | `LIMIT_TOKENS` | Evaluation stops within resource limit and has no side effects. |

The parametric engine is accepted when all conformance vectors pass, all canonical reports are byte-identical across 100 repeated evaluations, cycles do not commit partial results, and static dimension checking catches invalid formulas before geometry generation. Integration acceptance additionally requires a grade-selection failure to preserve the prior valid measurement and geometry snapshot.

## 10. Research follow-up

- **MODVEX HYPOTHESIS/PROPOSAL** — Obtain a pinned Seamly2D checkout before any runtime comparison. In a no-space, authorized test environment, separately test formula parsing, locale entry/display behavior, invalid values, individual-measurement dependencies, multisize selection, and rollback. Preserve inputs, tool versions, commands, outputs, and checksums as new evidence.
- **MODVEX HYPOTHESIS/PROPOSAL** — Maintain this MODVEX grammar and tests as independently authored artifacts. A future interoperability feature requires a distinct product decision, legal review, parser-isolation design, and tests; it must not change the MODVEX canonical grammar by default.
