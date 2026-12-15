"""AST-based Python source code parser and dependency extractor.

Never executes or imports analyzed source files.
"""

import ast
import copy
import hashlib
import os
import re
import sys
import tomllib
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

from app.schemas.schemas import (
    DependencyItem,
    FindingResponse,
    ParsedSymbol,
)
from app.utils.path_safety import is_ignored_dir

_STDLIB_MODULES = getattr(sys, "stdlib_module_names", set())
_REQ_LINE_RE = re.compile(r"^\s*([A-Za-z0-9_.-]+)\s*(.*)$")


@dataclass
class FunctionMetricsRecord:
    """Measured and heuristic AST metrics for a single Python function."""

    name: str
    qualified_name: str
    kind: str
    file_path: str
    line_number: int
    end_line: int
    args: list[str]
    line_span: int
    statement_count: int
    max_nesting_depth: int
    cyclomatic_complexity: int
    is_placeholder: bool
    normalized_hash: Optional[str] = None


@dataclass
class FileParseResult:
    """AST parsing outcome for one Python file."""

    file_path: str
    total_lines: int
    code_lines: int
    blank_or_comment_lines: int
    parsed_ok: bool
    syntax_error: Optional[str] = None
    syntax_line: Optional[int] = None
    symbols: list[ParsedSymbol] = field(default_factory=list)
    functions: list[FunctionMetricsRecord] = field(default_factory=list)
    classes_count: int = 0
    imported_modules: list[tuple[str, int]] = field(default_factory=list)


@dataclass
class ProjectParseOutput:
    """Aggregated AST parsing output across an entire project workspace."""

    python_files: list[str]
    file_results: list[FileParseResult]
    symbols: list[ParsedSymbol]
    functions: list[FunctionMetricsRecord]
    dependencies: list[DependencyItem]
    findings: list[FindingResponse]
    total_lines: int
    code_lines: int
    blank_or_comment_lines: int
    parsed_successfully: int
    syntax_error_files: int
    total_functions: int
    total_classes: int


def _collect_python_files(workspace_root: Path) -> list[Path]:
    py_files: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(workspace_root, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if not is_ignored_dir(d))
        for fname in sorted(filenames):
            if fname.endswith(".py"):
                fpath = Path(dirpath) / fname
                if not fpath.is_symlink():
                    py_files.append(fpath)
    return py_files


def _discover_internal_modules(workspace_root: Path, py_files: list[Path]) -> set[str]:
    """Identify top-level module/package names belonging to the project itself."""
    internal: set[str] = set()
    root_resolved = workspace_root.resolve()
    for fpath in py_files:
        rel = fpath.resolve().relative_to(root_resolved)
        parts = rel.parts
        if len(parts) == 1:
            internal.add(rel.stem)
        else:
            internal.add(parts[0])
            internal.add(rel.stem)
    # Also support src/ layout
    src_dir = root_resolved / "src"
    if src_dir.is_dir():
        for child in src_dir.iterdir():
            if not child.is_symlink() and not is_ignored_dir(child.name):
                if child.is_dir():
                    internal.add(child.name)
                elif child.suffix == ".py":
                    internal.add(child.stem)
    return internal


def _count_lines_breakdown(source: str) -> tuple[int, int, int]:
    lines = source.splitlines()
    total = len(lines)
    blank_or_comment = 0
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            blank_or_comment += 1
    code = max(0, total - blank_or_comment)
    return total, code, blank_or_comment


def _is_docstring_expr(node: ast.stmt) -> bool:
    return (
        isinstance(node, ast.Expr)
        and isinstance(node.value, ast.Constant)
        and isinstance(node.value.value, str)
    )


def _is_placeholder_function(node: ast.FunctionDef | ast.AsyncFunctionDef) -> bool:
    """Detect functions whose body contains only pass, Ellipsis (...), or NotImplementedError."""
    body = [stmt for idx, stmt in enumerate(node.body) if not (idx == 0 and _is_docstring_expr(stmt))]
    if not body:
        return True
    if len(body) == 1:
        stmt = body[0]
        if isinstance(stmt, ast.Pass):
            return True
        if isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Constant) and stmt.value.value is Ellipsis:
            return True
        if isinstance(stmt, ast.Raise) and stmt.exc is not None:
            exc_node = stmt.exc
            if isinstance(exc_node, ast.Name) and exc_node.id == "NotImplementedError":
                return True
            if (
                isinstance(exc_node, ast.Call)
                and isinstance(exc_node.func, ast.Name)
                and exc_node.func.id == "NotImplementedError"
            ):
                return True
    return False


def _estimate_cyclomatic_complexity(func_node: ast.FunctionDef | ast.AsyncFunctionDef) -> int:
    """Estimate McCabe cyclomatic complexity using documented AST branch rules.

    Rule: Base complexity = 1.
    +1 for each: If, For, AsyncFor, While, ExceptHandler, IfExp, MatchCase,
                 comprehension (list/set/dict/genexp), and Assert.
    +(len(values)-1) for each BoolOp (and/or).
    Does not descend into nested function/class definitions.
    """
    complexity = 1

    def walk(node: ast.AST) -> None:
        nonlocal complexity
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                continue
            if isinstance(
                child,
                (
                    ast.If,
                    ast.For,
                    ast.AsyncFor,
                    ast.While,
                    ast.ExceptHandler,
                    ast.IfExp,
                    ast.comprehension,
                    ast.Assert,
                ),
            ):
                complexity += 1
            elif hasattr(ast, "match_case") and isinstance(child, ast.match_case):
                complexity += 1
            elif isinstance(child, ast.BoolOp):
                complexity += max(0, len(child.values) - 1)
            walk(child)

    walk(func_node)
    return complexity


def _max_nesting_depth(func_node: ast.FunctionDef | ast.AsyncFunctionDef) -> int:
    """Compute maximum control-flow block nesting depth inside a function."""
    control_nodes = (
        ast.If,
        ast.For,
        ast.AsyncFor,
        ast.While,
        ast.With,
        ast.AsyncWith,
        ast.Try,
    )
    has_match = hasattr(ast, "Match")

    def walk(node: ast.AST, depth: int) -> int:
        max_d = depth
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                continue
            is_control = isinstance(child, control_nodes) or (has_match and isinstance(child, ast.Match))
            next_depth = depth + 1 if is_control else depth
            max_d = max(max_d, walk(child, next_depth))
        return max_d

    return walk(func_node, 0)


def _compute_normalized_ast_hash(func_node: ast.FunctionDef | ast.AsyncFunctionDef) -> Optional[str]:
    """Compute a structural SHA-256 hash of a function AST ignoring names and docstrings.

    Skips trivial placeholder or 1-statement functions to prevent false positives.
    """
    if _is_placeholder_function(func_node):
        return None

    cloned = copy.deepcopy(func_node)
    # Strip docstring
    if cloned.body and _is_docstring_expr(cloned.body[0]):
        cloned.body = cloned.body[1:]

    if len(cloned.body) < 2 and sum(1 for _ in ast.walk(cloned)) < 12:
        return None

    cloned.name = "__normalized_fn__"
    cloned.returns = None
    cloned.decorator_list = []

    local_map: dict[str, str] = {}

    def get_alias(original: str) -> str:
        if original not in local_map:
            local_map[original] = f"var_{len(local_map)}"
        return local_map[original]

    # Collect parameter names
    all_args = (
        list(cloned.args.posonlyargs)
        + list(cloned.args.args)
        + list(cloned.args.kwonlyargs)
    )
    if cloned.args.vararg:
        all_args.append(cloned.args.vararg)
    if cloned.args.kwarg:
        all_args.append(cloned.args.kwarg)

    for arg in all_args:
        arg.arg = get_alias(arg.arg)
        arg.annotation = None

    # Collect locally assigned variable names
    for sub in ast.walk(cloned):
        if isinstance(sub, ast.Name) and isinstance(sub.ctx, ast.Store):
            get_alias(sub.id)
        elif isinstance(sub, ast.AnnAssign) and isinstance(sub.target, ast.Name):
            get_alias(sub.target.id)
            sub.annotation = ast.Name(id="__ann__", ctx=ast.Load())

    # Replace local/parameter Name references consistently
    for sub in ast.walk(cloned):
        if isinstance(sub, ast.Name) and sub.id in local_map:
            sub.id = local_map[sub.id]

    dumped = ast.dump(cloned, annotate_fields=True, include_attributes=False)
    return hashlib.sha256(dumped.encode("utf-8")).hexdigest()


def _extract_args(func_node: ast.FunctionDef | ast.AsyncFunctionDef) -> list[str]:
    names = [a.arg for a in func_node.args.posonlyargs] + [a.arg for a in func_node.args.args]
    if func_node.args.vararg:
        names.append(f"*{func_node.args.vararg.arg}")
    names.extend(a.arg for a in func_node.args.kwonlyargs)
    if func_node.args.kwarg:
        names.append(f"**{func_node.args.kwarg.arg}")
    return names


def _parse_requirements_txt(req_path: Path, rel_path: str) -> list[DependencyItem]:
    items: list[DependencyItem] = []
    try:
        content = req_path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return items

    for raw_line in content.splitlines():
        line = raw_line.split("#", 1)[0].strip()
        if not line or line.startswith(("-", "--")):
            continue
        match = _REQ_LINE_RE.match(line)
        if match:
            pkg_name = match.group(1)
            spec = match.group(2).strip() or None
            items.append(
                DependencyItem(
                    name=pkg_name,
                    category="declared",
                    source=rel_path,
                    spec=spec,
                )
            )
    return items


def _parse_pyproject_toml(toml_path: Path, rel_path: str) -> list[DependencyItem]:
    items: list[DependencyItem] = []
    try:
        with toml_path.open("rb") as handle:
            data = tomllib.load(handle)
    except (OSError, tomllib.TOMLDecodeError):
        return items

    project_section = data.get("project", {})
    if isinstance(project_section, dict):
        deps = project_section.get("dependencies", [])
        if isinstance(deps, list):
            for entry in deps:
                if isinstance(entry, str):
                    match = _REQ_LINE_RE.match(entry.strip())
                    if match:
                        items.append(
                            DependencyItem(
                                name=match.group(1),
                                category="declared",
                                source=rel_path,
                                spec=match.group(2).strip() or None,
                            )
                        )

    poetry_deps = data.get("tool", {}).get("poetry", {}).get("dependencies", {})
    if isinstance(poetry_deps, dict):
        for pkg_name, spec in poetry_deps.items():
            if pkg_name.lower() == "python":
                continue
            items.append(
                DependencyItem(
                    name=pkg_name,
                    category="declared",
                    source=rel_path,
                    spec=str(spec) if spec else None,
                )
            )
    return items


def parse_project_workspace(workspace_root: Path) -> ProjectParseOutput:
    """Parse all Python source files and dependency manifests in workspace_root."""
    root_resolved = workspace_root.resolve()
    py_files = _collect_python_files(root_resolved)
    internal_modules = _discover_internal_modules(root_resolved, py_files)

    file_results: list[FileParseResult] = []
    all_symbols: list[ParsedSymbol] = []
    all_functions: list[FunctionMetricsRecord] = []
    findings: list[FindingResponse] = []
    import_registry: dict[tuple[str, str], DependencyItem] = {}

    total_lines = 0
    code_lines = 0
    blank_or_comment_lines = 0
    parsed_successfully = 0
    syntax_error_files = 0
    total_classes = 0

    for fpath in py_files:
        rel_path = fpath.resolve().relative_to(root_resolved).as_posix()
        try:
            source = fpath.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            findings.append(
                FindingResponse(
                    id=str(uuid.uuid4()),
                    file_path=rel_path,
                    line_number=1,
                    end_line=None,
                    category="Syntax",
                    severity="High",
                    rule_id="AST-READ-ERROR",
                    title="Unable to read Python source file",
                    description=f"Failed to read file {rel_path}: {exc}",
                    recommendation="Verify file permissions and UTF-8 encoding.",
                    detected_by="AST",
                    status="Open",
                )
            )
            continue

        t_lines, c_lines, b_lines = _count_lines_breakdown(source)
        total_lines += t_lines
        code_lines += c_lines
        blank_or_comment_lines += b_lines

        try:
            tree = ast.parse(source, filename=rel_path)
            parsed_successfully += 1
        except SyntaxError as exc:
            syntax_error_files += 1
            err_line = exc.lineno or 1
            msg = exc.msg or "Invalid Python syntax"
            file_results.append(
                FileParseResult(
                    file_path=rel_path,
                    total_lines=t_lines,
                    code_lines=c_lines,
                    blank_or_comment_lines=b_lines,
                    parsed_ok=False,
                    syntax_error=msg,
                    syntax_line=err_line,
                )
            )
            findings.append(
                FindingResponse(
                    id=str(uuid.uuid4()),
                    file_path=rel_path,
                    line_number=err_line,
                    end_line=exc.end_lineno or err_line,
                    category="Syntax",
                    severity="Critical",
                    rule_id="AST-SYNTAX-ERROR",
                    title="Python syntax error",
                    description=f"SyntaxError at line {err_line}: {msg}",
                    recommendation="Fix the invalid Python syntax so the module can be parsed and analyzed.",
                    detected_by="AST",
                    status="Open",
                )
            )
            continue

        file_symbols: list[ParsedSymbol] = []
        file_functions: list[FunctionMetricsRecord] = []
        file_imports: list[tuple[str, int]] = []
        file_classes = 0

        def visit_scope(body: list[ast.stmt], class_prefix: Optional[str] = None) -> None:
            nonlocal file_classes
            for stmt in body:
                if isinstance(stmt, ast.Import):
                    for alias in stmt.names:
                        top_mod = alias.name.split(".")[0]
                        file_imports.append((top_mod, stmt.lineno))
                elif isinstance(stmt, ast.ImportFrom):
                    if stmt.level > 0:
                        if stmt.module:
                            top_mod = stmt.module.split(".")[0]
                            file_imports.append((top_mod, stmt.lineno))
                        else:
                            file_imports.append((".", stmt.lineno))
                    elif stmt.module:
                        top_mod = stmt.module.split(".")[0]
                        file_imports.append((top_mod, stmt.lineno))
                elif isinstance(stmt, ast.ClassDef):
                    file_classes += 1
                    end_l = getattr(stmt, "end_lineno", stmt.lineno) or stmt.lineno
                    sym = ParsedSymbol(
                        name=stmt.name,
                        kind="class",
                        file_path=rel_path,
                        line_number=stmt.lineno,
                        end_line=end_l,
                    )
                    file_symbols.append(sym)
                    visit_scope(stmt.body, class_prefix=stmt.name)
                elif isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    is_async = isinstance(stmt, ast.AsyncFunctionDef)
                    kind = "async_function" if is_async else "function"
                    end_l = getattr(stmt, "end_lineno", stmt.lineno) or stmt.lineno
                    args = _extract_args(stmt)
                    is_placeholder = _is_placeholder_function(stmt)
                    complexity = _estimate_cyclomatic_complexity(stmt)
                    nesting = _max_nesting_depth(stmt)
                    span = max(1, end_l - stmt.lineno + 1)
                    norm_hash = _compute_normalized_ast_hash(stmt)
                    qname = f"{class_prefix}.{stmt.name}" if class_prefix else stmt.name

                    file_symbols.append(
                        ParsedSymbol(
                            name=qname,
                            kind=kind,
                            file_path=rel_path,
                            line_number=stmt.lineno,
                            end_line=end_l,
                            args=args,
                            is_placeholder=is_placeholder,
                            estimated_complexity=complexity,
                            max_nesting_depth=nesting,
                        )
                    )
                    file_functions.append(
                        FunctionMetricsRecord(
                            name=stmt.name,
                            qualified_name=qname,
                            kind=kind,
                            file_path=rel_path,
                            line_number=stmt.lineno,
                            end_line=end_l,
                            args=args,
                            line_span=span,
                            statement_count=len(stmt.body),
                            max_nesting_depth=nesting,
                            cyclomatic_complexity=complexity,
                            is_placeholder=is_placeholder,
                            normalized_hash=norm_hash,
                        )
                    )
                    if is_placeholder:
                        findings.append(
                            FindingResponse(
                                id=str(uuid.uuid4()),
                                file_path=rel_path,
                                line_number=stmt.lineno,
                                end_line=end_l,
                                category="Maintainability",
                                severity="Low",
                                rule_id="AST-PLACEHOLDER-FUNC",
                                title=f"Incomplete placeholder function '{qname}'",
                                description=(
                                    f"Function '{qname}' contains only a placeholder body "
                                    "(pass, Ellipsis, or NotImplementedError)."
                                ),
                                recommendation=(
                                    f"Implement the intended logic for '{qname}' or remove it if unused."
                                ),
                                detected_by="AST",
                                status="Open",
                            )
                        )
                    # Also visit nested functions if any
                    visit_scope(stmt.body, class_prefix=qname)

        visit_scope(tree.body)

        # Also catch any conditional/nested imports anywhere in the file
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    top_mod = alias.name.split(".")[0]
                    if (top_mod, node.lineno) not in file_imports:
                        file_imports.append((top_mod, node.lineno))
            elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                top_mod = node.module.split(".")[0]
                if (top_mod, node.lineno) not in file_imports:
                    file_imports.append((top_mod, node.lineno))

        for mod_name, _lineno in file_imports:
            if mod_name == ".":
                continue
            if mod_name in internal_modules:
                dep_cat = "internal"
            elif mod_name in _STDLIB_MODULES:
                dep_cat = "stdlib"
            else:
                dep_cat = "external"
            key = (mod_name, dep_cat)
            if key not in import_registry:
                import_registry[key] = DependencyItem(
                    name=mod_name,
                    category=dep_cat,
                    source=rel_path,
                    spec=None,
                )

        total_classes += file_classes
        all_symbols.extend(file_symbols)
        all_functions.extend(file_functions)
        file_results.append(
            FileParseResult(
                file_path=rel_path,
                total_lines=t_lines,
                code_lines=c_lines,
                blank_or_comment_lines=b_lines,
                parsed_ok=True,
                symbols=file_symbols,
                functions=file_functions,
                classes_count=file_classes,
                imported_modules=file_imports,
            )
        )

    # Safely parse requirements.txt and pyproject.toml manifests
    declared_deps: list[DependencyItem] = []
    for dirpath, dirnames, filenames in os.walk(root_resolved, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if not is_ignored_dir(d))
        for fname in sorted(filenames):
            fpath = Path(dirpath) / fname
            if fpath.is_symlink():
                continue
            rel = fpath.resolve().relative_to(root_resolved).as_posix()
            if fname == "requirements.txt":
                declared_deps.extend(_parse_requirements_txt(fpath, rel))
            elif fname == "pyproject.toml":
                declared_deps.extend(_parse_pyproject_toml(fpath, rel))

    dependencies = list(import_registry.values()) + declared_deps
    dependencies.sort(key=lambda d: (d.category, d.name.lower(), d.source))

    rel_py_files = [p.resolve().relative_to(root_resolved).as_posix() for p in py_files]

    return ProjectParseOutput(
        python_files=rel_py_files,
        file_results=file_results,
        symbols=all_symbols,
        functions=all_functions,
        dependencies=dependencies,
        findings=findings,
        total_lines=total_lines,
        code_lines=code_lines,
        blank_or_comment_lines=blank_or_comment_lines,
        parsed_successfully=parsed_successfully,
        syntax_error_files=syntax_error_files,
        total_functions=len(all_functions),
        total_classes=total_classes,
    )
