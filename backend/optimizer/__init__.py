"""Standalone deterministic seating optimizer package.

This package is intentionally independent of FastAPI, AWS, boto3, and persistence.
"""

from .assignment import make_assignment_id
from .engine import generate_seating_arrangement
from .types import (
    OptimizationResult,
    OptimizerConstraints,
    OptimizerGuest,
    OptimizerTable,
    OptimizerViolation,
    ScoringWeights,
    SeatingUnit,
    ValidationResult,
)
from .validation import validate_arrangement

__all__ = [
    "OptimizationResult",
    "OptimizerConstraints",
    "OptimizerGuest",
    "OptimizerTable",
    "OptimizerViolation",
    "ScoringWeights",
    "SeatingUnit",
    "ValidationResult",
    "generate_seating_arrangement",
    "make_assignment_id",
    "validate_arrangement",
]
