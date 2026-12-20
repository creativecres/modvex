use crate::Diagnostic;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const MAX_SOURCE_BYTES: usize = 16 * 1024;
pub const MAX_TOKENS: usize = 4096;
pub const MAX_AST_DEPTH: usize = 64;
pub const MAX_CALL_ARGUMENTS: usize = 256;
pub const MAX_EVALUATION_FUEL: usize = 1_000_000;
const PARSER_DEPTH_GUARD: usize = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Dimension {
    pub length: i8,
    pub angle: i8,
}
impl Dimension {
    pub const SCALAR: Self = Self {
        length: 0,
        angle: 0,
    };
    pub const LENGTH: Self = Self {
        length: 1,
        angle: 0,
    };
    pub const ANGLE: Self = Self {
        length: 0,
        angle: 1,
    };
    fn in_range(self) -> bool {
        (-4..=4).contains(&self.length) && (-4..=4).contains(&self.angle)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Number {
    pub magnitude: f64,
    pub dimension: Dimension,
}
impl Number {
    fn scalar(magnitude: f64) -> Self {
        Self {
            magnitude,
            dimension: Dimension::SCALAR,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Value {
    Number(Number),
    Boolean(bool),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnOp {
    Pos,
    Neg,
    Not,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BinOp {
    Add,
    Sub,
    Mul,
    Div,
    Rem,
    Pow,
    Lt,
    Le,
    Gt,
    Ge,
    Eq,
    Ne,
    And,
    Or,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Ast {
    Number(f64),
    Boolean(bool),
    Reference(String),
    Unary(UnOp, Box<Ast>),
    Binary(BinOp, Box<Ast>, Box<Ast>),
    Conditional(Box<Ast>, Box<Ast>, Box<Ast>),
    Call(String, Vec<Ast>),
}

pub fn parse(source: &str) -> Result<Ast, Diagnostic> {
    let ast = Parser::new(source)?.parse()?;
    if ast_depth(&ast) > MAX_AST_DEPTH {
        return Err(Diagnostic::error(
            "LIMIT_DEPTH",
            "Formula exceeds the maximum expression depth.",
        ));
    }
    Ok(ast)
}

pub fn references(ast: &Ast) -> Vec<String> {
    let mut result = Vec::new();
    collect_references(ast, &mut result);
    result.sort();
    result.dedup();
    result
}

pub fn evaluate(ast: &Ast, values: &BTreeMap<String, Number>) -> Result<Number, Diagnostic> {
    type_check(ast, values)?;
    let mut fuel = MAX_EVALUATION_FUEL;
    match eval_value(ast, values, &mut fuel)? {
        Value::Number(number) => finite(number),
        Value::Boolean(_) => Err(Diagnostic::error(
            "TYPE_NUMBER_REQUIRED",
            "This formula requires a numeric value.",
        )),
    }
}

fn ast_depth(ast: &Ast) -> usize {
    match ast {
        Ast::Number(_) | Ast::Boolean(_) | Ast::Reference(_) => 1,
        Ast::Unary(_, inner) => 1 + ast_depth(inner),
        Ast::Binary(_, left, right) => 1 + ast_depth(left).max(ast_depth(right)),
        Ast::Conditional(condition, when_true, when_false) => {
            1 + ast_depth(condition)
                .max(ast_depth(when_true))
                .max(ast_depth(when_false))
        }
        Ast::Call(_, args) => 1 + args.iter().map(ast_depth).max().unwrap_or(0),
    }
}

fn collect_references(ast: &Ast, values: &mut Vec<String>) {
    match ast {
        Ast::Reference(name) => values.push(name.clone()),
        Ast::Unary(_, value) => collect_references(value, values),
        Ast::Binary(_, left, right) => {
            collect_references(left, values);
            collect_references(right, values);
        }
        Ast::Conditional(condition, when_true, when_false) => {
            collect_references(condition, values);
            collect_references(when_true, values);
            collect_references(when_false, values);
        }
        Ast::Call(_, args) => {
            for arg in args {
                collect_references(arg, values);
            }
        }
        Ast::Number(_) | Ast::Boolean(_) => {}
    }
}

// ---------------------------------------------------------------------------
// Static dimension checking
// ---------------------------------------------------------------------------

/// `Number(None)` is a numeric value whose dimension can only be known at
/// evaluation time (currently produced by `^`, whose result dimension depends
/// on the exponent magnitude).
#[derive(Debug, Clone, Copy, PartialEq)]
enum StaticValue {
    Number(Option<Dimension>),
    Boolean,
}

fn type_check(ast: &Ast, values: &BTreeMap<String, Number>) -> Result<(), Diagnostic> {
    static_value(ast, values).map(|_| ())
}

fn static_value(ast: &Ast, values: &BTreeMap<String, Number>) -> Result<StaticValue, Diagnostic> {
    match ast {
        Ast::Number(_) => Ok(StaticValue::Number(Some(Dimension::SCALAR))),
        Ast::Boolean(_) => Ok(StaticValue::Boolean),
        Ast::Reference(name) => values
            .get(name)
            .map(|number| StaticValue::Number(Some(number.dimension)))
            .ok_or_else(|| {
                Diagnostic::error(
                    "REF_UNRESOLVED",
                    format!("Formula reference '{name}' is not available."),
                )
            }),
        Ast::Unary(op, inner) => {
            let inner = static_value(inner, values)?;
            match op {
                UnOp::Not => match inner {
                    StaticValue::Boolean => Ok(StaticValue::Boolean),
                    StaticValue::Number(_) => Err(Diagnostic::error(
                        "TYPE_BOOLEAN_REQUIRED",
                        "Logical negation requires a Boolean operand.",
                    )),
                },
                UnOp::Pos | UnOp::Neg => match inner {
                    StaticValue::Number(dimension) => Ok(StaticValue::Number(dimension)),
                    StaticValue::Boolean => Err(Diagnostic::error(
                        "TYPE_NUMBER_REQUIRED",
                        "This formula requires numeric operands.",
                    )),
                },
            }
        }
        Ast::Binary(op, left, right) => {
            let left = static_value(left, values)?;
            let right = static_value(right, values)?;
            static_binary(*op, left, right)
        }
        Ast::Conditional(condition, when_true, when_false) => {
            if static_value(condition, values)? != StaticValue::Boolean {
                return Err(Diagnostic::error(
                    "TYPE_BOOLEAN_REQUIRED",
                    "A conditional condition must be Boolean.",
                ));
            }
            let yes = static_value(when_true, values)?;
            let no = static_value(when_false, values)?;
            if yes == no {
                Ok(yes)
            } else {
                Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "Conditional arms must produce the same type.",
                ))
            }
        }
        Ast::Call(name, args) => {
            let mut statics = Vec::with_capacity(args.len());
            for arg in args {
                statics.push(static_value(arg, values)?);
            }
            static_call(name, &statics)
        }
    }
}

fn static_binary(
    op: BinOp,
    left: StaticValue,
    right: StaticValue,
) -> Result<StaticValue, Diagnostic> {
    use BinOp::*;
    match op {
        And | Or => {
            require_boolean(left)?;
            require_boolean(right)?;
            Ok(StaticValue::Boolean)
        }
        Lt | Le | Gt | Ge | Eq | Ne => {
            let (left, right) = numeric_pair(left, right)?;
            if let (Some(a), Some(b)) = (left, right)
                && a != b
            {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "Comparison requires equal dimensions.",
                ));
            }
            Ok(StaticValue::Boolean)
        }
        Add | Sub => {
            let (left, right) = numeric_pair(left, right)?;
            if let (Some(a), Some(b)) = (left, right) {
                if a != b {
                    return Err(Diagnostic::error(
                        "DIM_MISMATCH",
                        "Addition and subtraction require equal dimensions.",
                    ));
                }
                Ok(StaticValue::Number(Some(a)))
            } else {
                Ok(StaticValue::Number(None))
            }
        }
        Mul | Div => {
            let (left, right) = numeric_pair(left, right)?;
            match (left, right) {
                (Some(a), Some(b)) => Ok(StaticValue::Number(Some(combine(
                    a,
                    b,
                    if op == Mul { 1 } else { -1 },
                )?))),
                _ => Ok(StaticValue::Number(None)),
            }
        }
        Rem => {
            let (left, right) = numeric_pair(left, right)?;
            for dimension in [left, right].into_iter().flatten() {
                if dimension != Dimension::SCALAR {
                    return Err(Diagnostic::error(
                        "DIM_MISMATCH",
                        "Remainder requires scalar operands.",
                    ));
                }
            }
            Ok(StaticValue::Number(Some(Dimension::SCALAR)))
        }
        Pow => {
            let (_, right) = numeric_pair(left, right)?;
            if let Some(dimension) = right
                && dimension != Dimension::SCALAR
            {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "An exponent must be dimensionless.",
                ));
            }
            Ok(StaticValue::Number(None))
        }
    }
}

fn numeric_pair(
    left: StaticValue,
    right: StaticValue,
) -> Result<(Option<Dimension>, Option<Dimension>), Diagnostic> {
    match (left, right) {
        (StaticValue::Number(a), StaticValue::Number(b)) => Ok((a, b)),
        _ => Err(Diagnostic::error(
            "TYPE_NUMBER_REQUIRED",
            "This formula requires numeric operands.",
        )),
    }
}

fn require_boolean(value: StaticValue) -> Result<(), Diagnostic> {
    match value {
        StaticValue::Boolean => Ok(()),
        StaticValue::Number(_) => Err(Diagnostic::error(
            "TYPE_BOOLEAN_REQUIRED",
            "Logical operators require Boolean operands.",
        )),
    }
}

fn static_call(name: &str, args: &[StaticValue]) -> Result<StaticValue, Diagnostic> {
    let dims: Result<Vec<Option<Dimension>>, Diagnostic> = args
        .iter()
        .map(|arg| match arg {
            StaticValue::Number(dimension) => Ok(*dimension),
            StaticValue::Boolean => Err(Diagnostic::error(
                "TYPE_NUMBER_REQUIRED",
                "This function requires numeric arguments.",
            )),
        })
        .collect();
    let dims = dims?;
    let must_be_scalar = |index: usize| -> Result<(), Diagnostic> {
        if dims
            .get(index)
            .copied()
            .flatten()
            .is_some_and(|d| d != Dimension::SCALAR)
        {
            Err(Diagnostic::error(
                "DIM_MISMATCH",
                "Function argument must be dimensionless.",
            ))
        } else {
            Ok(())
        }
    };
    let common = |expected_message: &str| -> Result<Option<Dimension>, Diagnostic> {
        let known: Vec<Dimension> = dims.iter().flatten().copied().collect();
        if known.iter().any(|d| *d != known[0]) {
            return Err(Diagnostic::error("DIM_MISMATCH", expected_message));
        }
        Ok(if known.len() == dims.len() {
            Some(known[0])
        } else {
            None
        })
    };
    match name {
        "pi" | "e" if args.is_empty() => Ok(StaticValue::Number(Some(Dimension::SCALAR))),
        "mm" | "cm" | "inch" => {
            arity(name, args, 1)?;
            must_be_scalar(0)?;
            Ok(StaticValue::Number(Some(Dimension::LENGTH)))
        }
        "rad" | "deg" => {
            arity(name, args, 1)?;
            must_be_scalar(0)?;
            Ok(StaticValue::Number(Some(Dimension::ANGLE)))
        }
        "abs" | "round" | "floor" | "ceil" => {
            arity(name, args, 1)?;
            Ok(StaticValue::Number(dims[0]))
        }
        "min" | "max" => {
            if args.is_empty() {
                return Err(Diagnostic::error(
                    "PARSE_UNEXPECTED",
                    format!("Function '{name}' requires at least one argument."),
                ));
            }
            Ok(StaticValue::Number(common(
                "min and max require equal dimensions.",
            )?))
        }
        "clamp" => {
            arity(name, args, 3)?;
            Ok(StaticValue::Number(common(
                "clamp requires equal dimensions.",
            )?))
        }
        "sqrt" => {
            arity(name, args, 1)?;
            if let Some(dimension) = dims[0] {
                if dimension.length % 2 != 0 || dimension.angle % 2 != 0 {
                    return Err(Diagnostic::error(
                        "DIM_MISMATCH",
                        "Square root requires even dimension exponents.",
                    ));
                }
                return Ok(StaticValue::Number(Some(Dimension {
                    length: dimension.length / 2,
                    angle: dimension.angle / 2,
                })));
            }
            Ok(StaticValue::Number(None))
        }
        "sin" | "cos" | "tan" => {
            arity(name, args, 1)?;
            if dims[0].is_some_and(|d| d != Dimension::ANGLE) {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "Trigonometric functions require an angle.",
                ));
            }
            Ok(StaticValue::Number(Some(Dimension::SCALAR)))
        }
        "asin" | "acos" => {
            arity(name, args, 1)?;
            must_be_scalar(0)?;
            Ok(StaticValue::Number(Some(Dimension::ANGLE)))
        }
        "atan2" => {
            arity(name, args, 2)?;
            if let (Some(a), Some(b)) = (dims[0], dims[1])
                && a != b
            {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "atan2 requires equal dimensions.",
                ));
            }
            Ok(StaticValue::Number(Some(Dimension::ANGLE)))
        }
        "ln" | "log10" | "exp" => {
            arity(name, args, 1)?;
            must_be_scalar(0)?;
            Ok(StaticValue::Number(Some(Dimension::SCALAR)))
        }
        _ => Err(Diagnostic::error(
            "REF_UNRESOLVED",
            format!("Function '{name}' is not allowed."),
        )),
    }
}

fn arity(name: &str, args: &[StaticValue], expected: usize) -> Result<(), Diagnostic> {
    if args.len() == expected {
        Ok(())
    } else {
        Err(Diagnostic::error(
            "PARSE_UNEXPECTED",
            format!("Function '{name}' requires {expected} arguments."),
        ))
    }
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

fn eval_value(
    ast: &Ast,
    values: &BTreeMap<String, Number>,
    fuel: &mut usize,
) -> Result<Value, Diagnostic> {
    *fuel = fuel.checked_sub(1).ok_or_else(|| {
        Diagnostic::error("LIMIT_FUEL", "Formula evaluation exceeded its fuel budget.")
    })?;
    match ast {
        Ast::Number(value) => Ok(Value::Number(Number::scalar(*value))),
        Ast::Boolean(value) => Ok(Value::Boolean(*value)),
        Ast::Reference(name) => values.get(name).copied().map(Value::Number).ok_or_else(|| {
            Diagnostic::error(
                "REF_UNRESOLVED",
                format!("Formula reference '{name}' is not available."),
            )
        }),
        Ast::Unary(op, inner) => {
            let value = eval_value(inner, values, fuel)?;
            match op {
                UnOp::Not => match value {
                    Value::Boolean(flag) => Ok(Value::Boolean(!flag)),
                    Value::Number(_) => Err(Diagnostic::error(
                        "TYPE_BOOLEAN_REQUIRED",
                        "Logical negation requires a Boolean operand.",
                    )),
                },
                UnOp::Pos => number(value).map(Value::Number),
                UnOp::Neg => number(value).map(|n| {
                    Value::Number(Number {
                        magnitude: -n.magnitude,
                        dimension: n.dimension,
                    })
                }),
            }
        }
        Ast::Binary(op, left, right) => {
            let left = eval_value(left, values, fuel)?;
            let right = eval_value(right, values, fuel)?;
            eval_binary(*op, left, right)
        }
        Ast::Conditional(condition, when_true, when_false) => {
            match eval_value(condition, values, fuel)? {
                Value::Boolean(true) => eval_value(when_true, values, fuel),
                Value::Boolean(false) => eval_value(when_false, values, fuel),
                Value::Number(_) => Err(Diagnostic::error(
                    "TYPE_BOOLEAN_REQUIRED",
                    "A conditional condition must be Boolean.",
                )),
            }
        }
        Ast::Call(name, args) => {
            let mut evaluated = Vec::with_capacity(args.len());
            for arg in args {
                evaluated.push(number(eval_value(arg, values, fuel)?)?);
            }
            call(name, &evaluated).map(Value::Number)
        }
    }
}

fn eval_binary(op: BinOp, left: Value, right: Value) -> Result<Value, Diagnostic> {
    use BinOp::*;
    match op {
        And | Or => {
            let (a, b) = (boolean(left)?, boolean(right)?);
            Ok(Value::Boolean(if op == And { a && b } else { a || b }))
        }
        Lt | Le | Gt | Ge | Eq | Ne => {
            let (a, b) = (number(left)?, number(right)?);
            let result = match op {
                Lt => a.magnitude < b.magnitude,
                Le => a.magnitude <= b.magnitude,
                Gt => a.magnitude > b.magnitude,
                Ge => a.magnitude >= b.magnitude,
                Eq => a.magnitude == b.magnitude,
                _ => a.magnitude != b.magnitude,
            };
            Ok(Value::Boolean(result))
        }
        _ => {
            let (a, b) = (number(left)?, number(right)?);
            numeric_binary(op, a, b).map(Value::Number)
        }
    }
}

fn boolean(value: Value) -> Result<bool, Diagnostic> {
    match value {
        Value::Boolean(flag) => Ok(flag),
        Value::Number(_) => Err(Diagnostic::error(
            "TYPE_BOOLEAN_REQUIRED",
            "Logical operators require Boolean operands.",
        )),
    }
}

fn number(value: Value) -> Result<Number, Diagnostic> {
    match value {
        Value::Number(n) => Ok(n),
        Value::Boolean(_) => Err(Diagnostic::error(
            "TYPE_NUMBER_REQUIRED",
            "This formula requires numeric operands.",
        )),
    }
}

fn numeric_binary(op: BinOp, left: Number, right: Number) -> Result<Number, Diagnostic> {
    use BinOp::*;
    let dimension = match op {
        Add | Sub => {
            if left.dimension != right.dimension {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "Addition and subtraction require equal dimensions.",
                ));
            }
            left.dimension
        }
        Mul => combine(left.dimension, right.dimension, 1)?,
        Div => {
            if right.magnitude == 0.0 {
                return Err(Diagnostic::error(
                    "NUM_DIV_ZERO",
                    "Division by zero is invalid.",
                ));
            }
            combine(left.dimension, right.dimension, -1)?
        }
        Rem => {
            if left.dimension != Dimension::SCALAR || right.dimension != Dimension::SCALAR {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "Remainder requires scalar operands.",
                ));
            }
            if right.magnitude == 0.0 {
                return Err(Diagnostic::error(
                    "NUM_DIV_ZERO",
                    "Division by zero is invalid.",
                ));
            }
            Dimension::SCALAR
        }
        Pow => {
            if right.dimension != Dimension::SCALAR {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "An exponent must be dimensionless.",
                ));
            }
            if right.magnitude.fract() != 0.0 || right.magnitude.abs() > 4.0 {
                return Err(Diagnostic::error(
                    "NUM_DOMAIN",
                    "An exponent must be an integer between -4 and 4.",
                ));
            }
            let exponent = right.magnitude as i8;
            let dimension = Dimension {
                length: left.dimension.length * exponent,
                angle: left.dimension.angle * exponent,
            };
            if !dimension.in_range() {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "Formula result exceeds supported dimensions.",
                ));
            }
            return finite(Number {
                magnitude: left.magnitude.powf(right.magnitude),
                dimension,
            });
        }
        _ => unreachable!(),
    };
    let magnitude = match op {
        Add => left.magnitude + right.magnitude,
        Sub => left.magnitude - right.magnitude,
        Mul => left.magnitude * right.magnitude,
        Div => left.magnitude / right.magnitude,
        Rem => left.magnitude % right.magnitude,
        _ => unreachable!(),
    };
    finite(Number {
        magnitude,
        dimension,
    })
}

fn combine(left: Dimension, right: Dimension, sign: i8) -> Result<Dimension, Diagnostic> {
    let dimension = Dimension {
        length: left.length + sign * right.length,
        angle: left.angle + sign * right.angle,
    };
    if dimension.in_range() {
        Ok(dimension)
    } else {
        Err(Diagnostic::error(
            "DIM_MISMATCH",
            "Formula result exceeds supported dimensions.",
        ))
    }
}

fn call(name: &str, args: &[Number]) -> Result<Number, Diagnostic> {
    match name {
        "mm" | "cm" | "inch" => {
            one_scalar(name, args)?;
            let factor = match name {
                "mm" => 1.0,
                "cm" => 10.0,
                _ => 25.4,
            };
            finite(Number {
                magnitude: args[0].magnitude * factor,
                dimension: Dimension::LENGTH,
            })
        }
        "rad" | "deg" => {
            one_scalar(name, args)?;
            let factor = if name == "rad" {
                1.0
            } else {
                std::f64::consts::PI / 180.0
            };
            finite(Number {
                magnitude: args[0].magnitude * factor,
                dimension: Dimension::ANGLE,
            })
        }
        "pi" if args.is_empty() => Ok(Number::scalar(std::f64::consts::PI)),
        "e" if args.is_empty() => Ok(Number::scalar(std::f64::consts::E)),
        "abs" => {
            one(name, args)?;
            finite(Number {
                magnitude: args[0].magnitude.abs(),
                dimension: args[0].dimension,
            })
        }
        "round" | "floor" | "ceil" => {
            one(name, args)?;
            let magnitude = match name {
                "round" => args[0].magnitude.round(),
                "floor" => args[0].magnitude.floor(),
                _ => args[0].magnitude.ceil(),
            };
            finite(Number {
                magnitude,
                dimension: args[0].dimension,
            })
        }
        "min" | "max" => {
            if args.is_empty() {
                return Err(Diagnostic::error(
                    "PARSE_UNEXPECTED",
                    format!("Function '{name}' requires at least one argument."),
                ));
            }
            if args.iter().any(|arg| arg.dimension != args[0].dimension) {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "min and max require equal dimensions.",
                ));
            }
            let magnitude = args
                .iter()
                .map(|arg| arg.magnitude)
                .reduce(if name == "min" { f64::min } else { f64::max })
                .unwrap_or(f64::NAN);
            finite(Number {
                magnitude,
                dimension: args[0].dimension,
            })
        }
        "clamp" => {
            if args.len() != 3 {
                return Err(Diagnostic::error(
                    "PARSE_UNEXPECTED",
                    "Function 'clamp' requires three arguments.",
                ));
            }
            if args.iter().any(|arg| arg.dimension != args[0].dimension) {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "clamp requires equal dimensions.",
                ));
            }
            if args[1].magnitude > args[2].magnitude {
                return Err(Diagnostic::error(
                    "NUM_DOMAIN",
                    "clamp requires its lower bound not to exceed its upper bound.",
                ));
            }
            finite(Number {
                magnitude: args[0]
                    .magnitude
                    .clamp(args[1].magnitude, args[2].magnitude),
                dimension: args[0].dimension,
            })
        }
        "sqrt" => {
            one(name, args)?;
            if args[0].dimension.length % 2 != 0
                || args[0].dimension.angle % 2 != 0
                || args[0].magnitude < 0.0
            {
                return Err(Diagnostic::error(
                    "NUM_DOMAIN",
                    "Square root requires a nonnegative value with even dimension exponents.",
                ));
            }
            finite(Number {
                magnitude: args[0].magnitude.sqrt(),
                dimension: Dimension {
                    length: args[0].dimension.length / 2,
                    angle: args[0].dimension.angle / 2,
                },
            })
        }
        "sin" | "cos" | "tan" => {
            one(name, args)?;
            if args[0].dimension != Dimension::ANGLE {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "Trigonometric functions require an angle.",
                ));
            }
            let magnitude = match name {
                "sin" => args[0].magnitude.sin(),
                "cos" => args[0].magnitude.cos(),
                _ => args[0].magnitude.tan(),
            };
            finite(Number::scalar(magnitude))
        }
        "asin" | "acos" => {
            one_scalar(name, args)?;
            if !(-1.0..=1.0).contains(&args[0].magnitude) {
                return Err(Diagnostic::error(
                    "NUM_DOMAIN",
                    "Inverse trigonometric argument must be within [-1, 1].",
                ));
            }
            let magnitude = if name == "asin" {
                args[0].magnitude.asin()
            } else {
                args[0].magnitude.acos()
            };
            finite(Number {
                magnitude,
                dimension: Dimension::ANGLE,
            })
        }
        "atan2" => {
            if args.len() != 2 {
                return Err(Diagnostic::error(
                    "PARSE_UNEXPECTED",
                    "Function 'atan2' requires two arguments.",
                ));
            }
            if args[0].dimension != args[1].dimension {
                return Err(Diagnostic::error(
                    "DIM_MISMATCH",
                    "atan2 requires equal dimensions.",
                ));
            }
            finite(Number {
                magnitude: args[0].magnitude.atan2(args[1].magnitude),
                dimension: Dimension::ANGLE,
            })
        }
        "ln" | "log10" | "exp" => {
            one_scalar(name, args)?;
            let magnitude = match name {
                "ln" => {
                    if args[0].magnitude <= 0.0 {
                        return Err(Diagnostic::error(
                            "NUM_DOMAIN",
                            "ln requires a positive argument.",
                        ));
                    }
                    args[0].magnitude.ln()
                }
                "log10" => {
                    if args[0].magnitude <= 0.0 {
                        return Err(Diagnostic::error(
                            "NUM_DOMAIN",
                            "log10 requires a positive argument.",
                        ));
                    }
                    args[0].magnitude.log10()
                }
                _ => args[0].magnitude.exp(),
            };
            finite(Number::scalar(magnitude))
        }
        _ => Err(Diagnostic::error(
            "REF_UNRESOLVED",
            format!("Function '{name}' is not allowed."),
        )),
    }
}

fn one(name: &str, args: &[Number]) -> Result<(), Diagnostic> {
    if args.len() == 1 {
        Ok(())
    } else {
        Err(Diagnostic::error(
            "PARSE_UNEXPECTED",
            format!("Function '{name}' requires one argument."),
        ))
    }
}
fn one_scalar(name: &str, args: &[Number]) -> Result<(), Diagnostic> {
    one(name, args)?;
    if args[0].dimension == Dimension::SCALAR {
        Ok(())
    } else {
        Err(Diagnostic::error(
            "DIM_MISMATCH",
            format!("Function '{name}' requires a scalar argument."),
        ))
    }
}
fn finite(number: Number) -> Result<Number, Diagnostic> {
    if number.magnitude.is_finite() {
        Ok(number)
    } else {
        Err(Diagnostic::error(
            "NUM_NONFINITE",
            "Formula evaluation produced a non-finite result.",
        ))
    }
}

// ---------------------------------------------------------------------------
// Lexer and parser (EBNF in MODVEX_PARAMETRIC_ENGINE_SPECIFICATION.md §3)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq)]
enum Token {
    Number(f64),
    Boolean(bool),
    Name(String),
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Caret,
    LParen,
    RParen,
    Comma,
    Dot,
    Lt,
    Le,
    Gt,
    Ge,
    Eq,
    Ne,
    And,
    Or,
    Bang,
    Question,
    Colon,
    End,
}

struct Parser {
    tokens: Vec<Token>,
    index: usize,
    depth: usize,
}

impl Parser {
    fn new(source: &str) -> Result<Self, Diagnostic> {
        if source.len() > MAX_SOURCE_BYTES {
            return Err(Diagnostic::error(
                "LIMIT_TOKENS",
                "Formula source exceeds 16 KiB.",
            ));
        }
        let mut tokens = Vec::new();
        let chars: Vec<char> = source.chars().collect();
        let mut i = 0;
        while i < chars.len() {
            let c = chars[i];
            if c.is_whitespace() {
                i += 1;
                continue;
            }
            if c.is_ascii_digit()
                || (c == '.' && chars.get(i + 1).is_some_and(|n| n.is_ascii_digit()))
            {
                let start = i;
                while i < chars.len() && chars[i].is_ascii_digit() {
                    i += 1;
                }
                if i < chars.len() && chars[i] == '.' {
                    i += 1;
                    while i < chars.len() && chars[i].is_ascii_digit() {
                        i += 1;
                    }
                }
                if i < chars.len() && matches!(chars[i], 'e' | 'E') {
                    let save = i;
                    i += 1;
                    if i < chars.len() && matches!(chars[i], '+' | '-') {
                        i += 1;
                    }
                    if i < chars.len() && chars[i].is_ascii_digit() {
                        while i < chars.len() && chars[i].is_ascii_digit() {
                            i += 1;
                        }
                    } else {
                        i = save;
                    }
                }
                let text: String = chars[start..i].iter().collect();
                tokens.push(Token::Number(text.parse().map_err(|_| {
                    Diagnostic::error("LEX_INVALID", "Formula contains an invalid number.")
                })?));
            } else if c.is_ascii_alphabetic() || c == '_' {
                let start = i;
                i += 1;
                while i < chars.len() && (chars[i].is_ascii_alphanumeric() || chars[i] == '_') {
                    i += 1;
                }
                let name: String = chars[start..i].iter().collect();
                tokens.push(match name.as_str() {
                    "true" => Token::Boolean(true),
                    "false" => Token::Boolean(false),
                    _ => Token::Name(name),
                });
            } else {
                let two = chars.get(i + 1).copied();
                let (token, width) = match (c, two) {
                    ('=', Some('=')) => (Token::Eq, 2),
                    ('!', Some('=')) => (Token::Ne, 2),
                    ('<', Some('=')) => (Token::Le, 2),
                    ('>', Some('=')) => (Token::Ge, 2),
                    ('&', Some('&')) => (Token::And, 2),
                    ('|', Some('|')) => (Token::Or, 2),
                    ('+', _) => (Token::Plus, 1),
                    ('-', _) => (Token::Minus, 1),
                    ('*', _) => (Token::Star, 1),
                    ('/', _) => (Token::Slash, 1),
                    ('%', _) => (Token::Percent, 1),
                    ('^', _) => (Token::Caret, 1),
                    ('(', _) => (Token::LParen, 1),
                    (')', _) => (Token::RParen, 1),
                    (',', _) => (Token::Comma, 1),
                    ('.', _) => (Token::Dot, 1),
                    ('<', _) => (Token::Lt, 1),
                    ('>', _) => (Token::Gt, 1),
                    ('!', _) => (Token::Bang, 1),
                    ('?', _) => (Token::Question, 1),
                    (':', _) => (Token::Colon, 1),
                    _ => {
                        return Err(Diagnostic::error(
                            "LEX_INVALID",
                            "Formula contains an unsupported character.",
                        ));
                    }
                };
                tokens.push(token);
                i += width;
            }
            if tokens.len() > MAX_TOKENS {
                return Err(Diagnostic::error(
                    "LIMIT_TOKENS",
                    "Formula exceeds 4,096 tokens.",
                ));
            }
        }
        tokens.push(Token::End);
        Ok(Self {
            tokens,
            index: 0,
            depth: 0,
        })
    }

    fn parse(mut self) -> Result<Ast, Diagnostic> {
        let ast = self.conditional()?;
        if !matches!(self.current(), Token::End) {
            return Err(Diagnostic::error(
                "PARSE_UNEXPECTED",
                "Formula has trailing tokens.",
            ));
        }
        Ok(ast)
    }

    fn descend<T>(
        &mut self,
        parse: impl FnOnce(&mut Self) -> Result<T, Diagnostic>,
    ) -> Result<T, Diagnostic> {
        if self.depth >= PARSER_DEPTH_GUARD {
            return Err(Diagnostic::error(
                "LIMIT_DEPTH",
                "Formula exceeds the maximum nesting depth.",
            ));
        }
        self.depth += 1;
        let result = parse(self);
        self.depth -= 1;
        result
    }

    fn conditional(&mut self) -> Result<Ast, Diagnostic> {
        let condition = self.logical_or()?;
        if matches!(self.current(), Token::Question) {
            self.index += 1;
            let when_true = self.descend(Self::expression)?;
            if !matches!(self.current(), Token::Colon) {
                return Err(Diagnostic::error(
                    "PARSE_UNEXPECTED",
                    "Expected ':' in conditional expression.",
                ));
            }
            self.index += 1;
            let when_false = self.descend(Self::conditional)?;
            return Ok(Ast::Conditional(
                Box::new(condition),
                Box::new(when_true),
                Box::new(when_false),
            ));
        }
        Ok(condition)
    }

    fn expression(&mut self) -> Result<Ast, Diagnostic> {
        self.conditional()
    }

    fn logical_or(&mut self) -> Result<Ast, Diagnostic> {
        let mut left = self.logical_and()?;
        while matches!(self.current(), Token::Or) {
            self.index += 1;
            let right = self.logical_and()?;
            left = Ast::Binary(BinOp::Or, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn logical_and(&mut self) -> Result<Ast, Diagnostic> {
        let mut left = self.equality()?;
        while matches!(self.current(), Token::And) {
            self.index += 1;
            let right = self.equality()?;
            left = Ast::Binary(BinOp::And, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn equality(&mut self) -> Result<Ast, Diagnostic> {
        let mut left = self.comparison()?;
        loop {
            let op = match self.current() {
                Token::Eq => BinOp::Eq,
                Token::Ne => BinOp::Ne,
                _ => break,
            };
            self.index += 1;
            let right = self.comparison()?;
            left = Ast::Binary(op, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn comparison(&mut self) -> Result<Ast, Diagnostic> {
        let mut left = self.additive()?;
        loop {
            let op = match self.current() {
                Token::Lt => BinOp::Lt,
                Token::Le => BinOp::Le,
                Token::Gt => BinOp::Gt,
                Token::Ge => BinOp::Ge,
                _ => break,
            };
            self.index += 1;
            let right = self.additive()?;
            left = Ast::Binary(op, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn additive(&mut self) -> Result<Ast, Diagnostic> {
        let mut left = self.multiplicative()?;
        loop {
            let op = match self.current() {
                Token::Plus => BinOp::Add,
                Token::Minus => BinOp::Sub,
                _ => break,
            };
            self.index += 1;
            let right = self.multiplicative()?;
            left = Ast::Binary(op, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn multiplicative(&mut self) -> Result<Ast, Diagnostic> {
        let mut left = self.power()?;
        loop {
            let op = match self.current() {
                Token::Star => BinOp::Mul,
                Token::Slash => BinOp::Div,
                Token::Percent => BinOp::Rem,
                _ => break,
            };
            self.index += 1;
            let right = self.power()?;
            left = Ast::Binary(op, Box::new(left), Box::new(right));
        }
        Ok(left)
    }

    fn power(&mut self) -> Result<Ast, Diagnostic> {
        let base = self.unary()?;
        if matches!(self.current(), Token::Caret) {
            self.index += 1;
            let exponent = self.descend(Self::power)?;
            return Ok(Ast::Binary(BinOp::Pow, Box::new(base), Box::new(exponent)));
        }
        Ok(base)
    }

    fn unary(&mut self) -> Result<Ast, Diagnostic> {
        match self.current() {
            Token::Plus => {
                self.index += 1;
                Ok(Ast::Unary(UnOp::Pos, Box::new(self.descend(Self::unary)?)))
            }
            Token::Minus => {
                self.index += 1;
                Ok(Ast::Unary(UnOp::Neg, Box::new(self.descend(Self::unary)?)))
            }
            Token::Bang => {
                self.index += 1;
                Ok(Ast::Unary(UnOp::Not, Box::new(self.descend(Self::unary)?)))
            }
            _ => self.primary(),
        }
    }

    fn primary(&mut self) -> Result<Ast, Diagnostic> {
        match self.current().clone() {
            Token::Number(v) => {
                self.index += 1;
                Ok(Ast::Number(v))
            }
            Token::Boolean(v) => {
                self.index += 1;
                Ok(Ast::Boolean(v))
            }
            Token::Name(name) => {
                self.index += 1;
                if matches!(self.current(), Token::Dot) {
                    self.index += 1;
                    let Token::Name(id) = self.current().clone() else {
                        return Err(Diagnostic::error(
                            "PARSE_UNEXPECTED",
                            "Expected a name after namespace.",
                        ));
                    };
                    self.index += 1;
                    Ok(Ast::Reference(format!("{name}.{id}")))
                } else if matches!(self.current(), Token::LParen) {
                    self.index += 1;
                    let mut args = Vec::new();
                    if !matches!(self.current(), Token::RParen) {
                        loop {
                            args.push(self.descend(Self::expression)?);
                            if args.len() > MAX_CALL_ARGUMENTS {
                                return Err(Diagnostic::error(
                                    "LIMIT_ARGS",
                                    "Function call exceeds 256 arguments.",
                                ));
                            }
                            if matches!(self.current(), Token::Comma) {
                                self.index += 1;
                            } else {
                                break;
                            }
                        }
                    }
                    self.expect_rparen()?;
                    Ok(Ast::Call(name, args))
                } else {
                    Err(Diagnostic::error(
                        "PARSE_UNEXPECTED",
                        "Names must be references or function calls.",
                    ))
                }
            }
            Token::LParen => {
                self.index += 1;
                let ast = self.descend(Self::expression)?;
                self.expect_rparen()?;
                Ok(ast)
            }
            _ => Err(Diagnostic::error(
                "PARSE_UNEXPECTED",
                "Expected a formula value.",
            )),
        }
    }

    fn expect_rparen(&mut self) -> Result<(), Diagnostic> {
        if matches!(self.current(), Token::RParen) {
            self.index += 1;
            Ok(())
        } else {
            Err(Diagnostic::error(
                "PARSE_UNEXPECTED",
                "Expected closing parenthesis.",
            ))
        }
    }

    fn current(&self) -> &Token {
        &self.tokens[self.index]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn eval(source: &str) -> Result<Number, Diagnostic> {
        evaluate(&parse(source).unwrap(), &BTreeMap::new())
    }

    #[test]
    fn evaluates_units() {
        assert_eq!(
            eval("mm(10) + cm(2)").unwrap(),
            Number {
                magnitude: 30.0,
                dimension: Dimension::LENGTH
            }
        );
    }

    #[test]
    fn par_001_units_combine() {
        let value = eval("mm(10) + cm(2)").unwrap();
        assert!((value.magnitude - 30.0).abs() <= 1e-8);
        assert_eq!(value.dimension, Dimension::LENGTH);
    }

    #[test]
    fn par_003_dimension_mismatch() {
        assert_eq!(eval("mm(1) + deg(1)").unwrap_err().code, "DIM_MISMATCH");
    }

    #[test]
    fn par_007_sqrt_halves_dimensions() {
        let value = eval("sqrt(mm(9) * mm(9))").unwrap();
        assert!((value.magnitude - 9.0).abs() <= 1e-8);
        assert_eq!(value.dimension, Dimension::LENGTH);
    }

    #[test]
    fn par_008_sin_degrees() {
        let value = eval("sin(deg(30))").unwrap();
        assert!((value.magnitude - 0.5).abs() <= 1e-15);
        assert_eq!(value.dimension, Dimension::SCALAR);
    }

    #[test]
    fn par_009_domain_errors() {
        assert_eq!(eval("1 / 0").unwrap_err().code, "NUM_DIV_ZERO");
        assert_eq!(eval("ln(0)").unwrap_err().code, "NUM_DOMAIN");
    }

    #[test]
    fn par_010_token_limit() {
        let source = format!("1{}1", "+".repeat(4096));
        assert_eq!(parse(&source).unwrap_err().code, "LIMIT_TOKENS");
    }

    #[test]
    fn rejects_dimension_mismatch() {
        let ast = parse("mm(1)+sqrt(4)").unwrap();
        assert_eq!(
            evaluate(&ast, &BTreeMap::new()).unwrap_err().code,
            "DIM_MISMATCH"
        );
    }

    #[test]
    fn rejects_division_by_zero() {
        let ast = parse("mm(1) / 0").unwrap();
        assert_eq!(
            evaluate(&ast, &BTreeMap::new()).unwrap_err().code,
            "NUM_DIV_ZERO"
        );
    }

    #[test]
    fn rejects_unresolved_reference() {
        let ast = parse("measurement.missing").unwrap();
        assert_eq!(
            evaluate(&ast, &BTreeMap::new()).unwrap_err().code,
            "REF_UNRESOLVED"
        );
    }

    #[test]
    fn rejects_invalid_character() {
        assert_eq!(parse("mm(1) $ 2").unwrap_err().code, "LEX_INVALID");
    }

    #[test]
    fn evaluates_inch_conversion() {
        let value = eval("inch(1)").unwrap();
        assert_eq!(value.magnitude, 25.4);
        assert_eq!(value.dimension, Dimension::LENGTH);
    }

    #[test]
    fn evaluates_power_right_associative() {
        let value = eval("2^2^2").unwrap();
        assert_eq!(value.magnitude, 16.0);
    }

    #[test]
    fn evaluates_remainder() {
        assert_eq!(eval("7 % 3").unwrap().magnitude, 1.0);
        assert_eq!(eval("mm(7) % 3").unwrap_err().code, "DIM_MISMATCH");
    }

    #[test]
    fn boolean_results_require_boolean_context() {
        assert_eq!(eval("1 < 2").unwrap_err().code, "TYPE_NUMBER_REQUIRED");
        let mut values = BTreeMap::new();
        values.insert(
            "measurement.a".to_string(),
            Number {
                magnitude: 5.0,
                dimension: Dimension::LENGTH,
            },
        );
        let ast = parse("measurement.a > mm(1) ? mm(2) : mm(3)").unwrap();
        assert_eq!(evaluate(&ast, &values).unwrap().magnitude, 2.0);
    }

    #[test]
    fn conditional_arms_must_match() {
        let ast = parse("true ? mm(1) : 2").unwrap();
        assert_eq!(
            evaluate(&ast, &BTreeMap::new()).unwrap_err().code,
            "DIM_MISMATCH"
        );
    }

    #[test]
    fn rejects_excessive_depth() {
        let source = format!("1{}", "+1".repeat(70));
        assert_eq!(parse(&source).unwrap_err().code, "LIMIT_DEPTH");
    }
}
