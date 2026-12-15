"""Code quality and maintainability analysis engine.

Produces measured metrics and documented heuristic estimates without fabricating
arbitrary quality scores or premature test coverage percentages.
"""

import uuid
from collections import defaultdict

from app.schemas.schemas import (
    FindingResponse,
    HeuristicMetrics,
    MeasuredMetrics,
)
from app.services.parser_service import FunctionMetricsRecord, ProjectParseOutput

# Documented heuristic thresholds
LONG_FUNCTION_LINE_THRESHOLD = 40
DEEP_NESTING_THRESHOLD = 4
HIGH_COMPLEXITY_THRESHOLD = 10


def evaluate_code_quality(
    parse_output: ProjectParseOutput,
) -> tuple[MeasuredMetrics, HeuristicMetrics, list[FindingResponse]]:
    """Compute measured metrics, heuristic estimates, and duplication/maintainability findings."""
    findings: list[FindingResponse] = []

    long_functions: list[FunctionMetricsRecord] = []
    deeply_nested: list[FunctionMetricsRecord] = []
    high_complexity: list[FunctionMetricsRecord] = []
    hash_groups: dict[str, list[FunctionMetricsRecord]] = defaultdict(list)

    for fn in parse_output.functions:
        if fn.line_span > LONG_FUNCTION_LINE_THRESHOLD:
            long_functions.append(fn)
            findings.append(
                FindingResponse(
                    id=str(uuid.uuid4()),
                    file_path=fn.file_path,
                    line_number=fn.line_number,
                    end_line=fn.end_line,
                    category="Maintainability",
                    severity="Low",
                    rule_id="QUAL-LONG-FUNC",
                    title=f"Long function '{fn.qualified_name}' ({fn.line_span} lines)",
                    description=(
                        f"Function '{fn.qualified_name}' spans {fn.line_span} lines, exceeding the "
                        f"maintainability threshold of {LONG_FUNCTION_LINE_THRESHOLD} lines."
                    ),
                    recommendation=(
                        "Split this function into smaller, single-purpose helper functions."
                    ),
                    detected_by="Quality Engine",
                    status="Open",
                )
            )

        if fn.max_nesting_depth >= DEEP_NESTING_THRESHOLD:
            deeply_nested.append(fn)
            findings.append(
                FindingResponse(
                    id=str(uuid.uuid4()),
                    file_path=fn.file_path,
                    line_number=fn.line_number,
                    end_line=fn.end_line,
                    category="Maintainability",
                    severity="Medium",
                    rule_id="QUAL-DEEP-NESTING",
                    title=f"Deeply nested control flow in '{fn.qualified_name}' (depth {fn.max_nesting_depth})",
                    description=(
                        f"Function '{fn.qualified_name}' reaches nesting depth {fn.max_nesting_depth}, "
                        f"exceeding the threshold of {DEEP_NESTING_THRESHOLD} nested blocks."
                    ),
                    recommendation=(
                        "Use early returns, guard clauses, or extract nested branches into helper functions."
                    ),
                    detected_by="Quality Engine",
                    status="Open",
                )
            )

        if fn.cyclomatic_complexity >= HIGH_COMPLEXITY_THRESHOLD:
            high_complexity.append(fn)
            severity = "High" if fn.cyclomatic_complexity >= 15 else "Medium"
            findings.append(
                FindingResponse(
                    id=str(uuid.uuid4()),
                    file_path=fn.file_path,
                    line_number=fn.line_number,
                    end_line=fn.end_line,
                    category="Maintainability",
                    severity=severity,
                    rule_id="QUAL-HIGH-COMPLEXITY",
                    title=f"High cyclomatic complexity in '{fn.qualified_name}' ({fn.cyclomatic_complexity})",
                    description=(
                        f"Estimated cyclomatic complexity for '{fn.qualified_name}' is "
                        f"{fn.cyclomatic_complexity} (threshold >= {HIGH_COMPLEXITY_THRESHOLD}), "
                        "indicating many conditional branches and higher defect risk."
                    ),
                    recommendation=(
                        "Simplify branching logic via lookup tables, strategy helpers, or smaller functions."
                    ),
                    detected_by="Quality Engine",
                    status="Open",
                )
            )

        if fn.normalized_hash:
            hash_groups[fn.normalized_hash].append(fn)

    duplicate_groups = [group for group in hash_groups.values() if len(group) > 1]
    for group in duplicate_groups:
        locations = ", ".join(f"{item.file_path}:{item.line_number} ({item.qualified_name})" for item in group)
        for item in group:
            others = [
                f"{other.file_path}:{other.line_number} ({other.qualified_name})"
                for other in group
                if other is not item
            ]
            findings.append(
                FindingResponse(
                    id=str(uuid.uuid4()),
                    file_path=item.file_path,
                    line_number=item.line_number,
                    end_line=item.end_line,
                    category="Duplication",
                    severity="Medium",
                    rule_id="QUAL-DUPLICATE-AST",
                    title=f"Duplicate function implementation '{item.qualified_name}'",
                    description=(
                        f"Normalized AST structure of '{item.qualified_name}' matches "
                        f"{'; '.join(others)} (all occurrences: {locations})."
                    ),
                    recommendation=(
                        "Consolidate duplicated logic into a single shared helper function and import it."
                    ),
                    detected_by="Quality Engine",
                    status="Open",
                )
            )

    placeholder_count = sum(1 for fn in parse_output.functions if fn.is_placeholder)

    measured = MeasuredMetrics(
        total_python_files=len(parse_output.python_files),
        parsed_successfully=parse_output.parsed_successfully,
        syntax_error_files=parse_output.syntax_error_files,
        total_lines=parse_output.total_lines,
        code_lines=parse_output.code_lines,
        blank_or_comment_lines=parse_output.blank_or_comment_lines,
        total_functions=parse_output.total_functions,
        total_classes=parse_output.total_classes,
    )

    heuristic = HeuristicMetrics(
        long_functions_count=len(long_functions),
        deeply_nested_functions_count=len(deeply_nested),
        high_complexity_functions_count=len(high_complexity),
        duplicate_function_groups_count=len(duplicate_groups),
        incomplete_placeholder_functions_count=placeholder_count,
        thresholds={
            "long_function_lines": LONG_FUNCTION_LINE_THRESHOLD,
            "deep_nesting_depth": DEEP_NESTING_THRESHOLD,
            "high_cyclomatic_complexity": HIGH_COMPLEXITY_THRESHOLD,
        },
    )

    return measured, heuristic, findings
