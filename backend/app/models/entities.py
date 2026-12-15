"""SQLAlchemy ORM entities for projects, static analysis runs, AI reasoning, and generated tests."""

from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Project(Base):
    """Imported or loaded Python project workspace."""

    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), nullable=False)  # zip | github | demo
    source_url: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    workspace_path: Mapped[str] = mapped_column(String(1024), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="imported", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    analysis_runs: Mapped[list["AnalysisRun"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    ai_analyses: Mapped[list["AIAnalysis"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    ai_findings: Mapped[list["AIFinding"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    generated_tests: Mapped[list["GeneratedTest"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )


class AnalysisRun(Base):
    """Single Phase 1 static analysis execution run for a project."""

    __tablename__ = "analysis_runs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    project_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    run_type: Mapped[str] = mapped_column(String(32), default="phase1_static", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="running", nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    summary_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    project: Mapped["Project"] = relationship(back_populates="analysis_runs")
    findings: Mapped[list["Finding"]] = relationship(
        back_populates="analysis_run", cascade="all, delete-orphan"
    )


class Finding(Base):
    """Normalized Phase 1 defect, security, duplication, or maintainability finding."""

    __tablename__ = "findings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    analysis_run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("analysis_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    project_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_path: Mapped[str] = mapped_column(String(1024), nullable=False)
    line_number: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    severity: Mapped[str] = mapped_column(String(32), nullable=False)
    rule_id: Mapped[str] = mapped_column(String(128), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    recommendation: Mapped[str] = mapped_column(Text, nullable=False)
    detected_by: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="Open", nullable=False)
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    analysis_run: Mapped["AnalysisRun"] = relationship(back_populates="findings")
    project: Mapped["Project"] = relationship(back_populates="findings")


class AIAnalysis(Base):
    """Phase 2 Groq AI semantic defect reasoning run for a project."""

    __tablename__ = "ai_analyses"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    project_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    analysis_run_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("analysis_runs.id", ondelete="SET NULL"), nullable=True
    )
    model_used: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="running", nullable=False)
    summary_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    raw_metrics_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    project: Mapped["Project"] = relationship(back_populates="ai_analyses")
    ai_findings: Mapped[list["AIFinding"]] = relationship(
        back_populates="ai_analysis", cascade="all, delete-orphan"
    )


class AIFinding(Base):
    """Structured Phase 2 AI bug diagnosis and read-only fix suggestion."""

    __tablename__ = "ai_findings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    ai_analysis_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("ai_analyses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    project_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    linked_finding_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    file_path: Mapped[str] = mapped_column(String(1024), nullable=False)
    line_number: Mapped[int] = mapped_column(Integer, nullable=False)
    end_line: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    issue_type: Mapped[str] = mapped_column(String(64), nullable=False)
    severity: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    root_cause: Mapped[str] = mapped_column(Text, nullable=False)
    impact: Mapped[str] = mapped_column(Text, nullable=False)
    fix_suggestion: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_patch: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    confidence: Mapped[str] = mapped_column(String(32), default="Medium", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="Open", nullable=False)

    ai_analysis: Mapped["AIAnalysis"] = relationship(back_populates="ai_findings")
    project: Mapped["Project"] = relationship(back_populates="ai_findings")


class GeneratedTest(Base):
    """Phase 2 AST-validated Pytest test module generated by Groq AI (unexecuted in Phase 2)."""

    __tablename__ = "generated_tests"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    ai_analysis_id: Mapped[Optional[str]] = mapped_column(
        String(64), ForeignKey("ai_analyses.id", ondelete="SET NULL"), nullable=True
    )
    project_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_file: Mapped[str] = mapped_column(String(1024), nullable=False)
    test_file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    framework: Mapped[str] = mapped_column(String(32), default="pytest", nullable=False)
    model_used: Mapped[str] = mapped_column(String(128), nullable=False)
    test_code: Mapped[str] = mapped_column(Text, nullable=False)
    test_cases_json: Mapped[str] = mapped_column(Text, nullable=False)
    syntax_valid: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    syntax_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    project: Mapped["Project"] = relationship(back_populates="generated_tests")
