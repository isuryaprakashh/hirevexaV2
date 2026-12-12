"""Built-in screening questions for when no language model is reachable.

``job_draft_service`` uses these to assemble a usable assessment offline:
multiple-choice questions for the skills detected in the job description
(keys are canonical names from ``nlp/skill_taxonomy.json``), general
questions to fill the gaps, and templates for written answers. Recruiters are
expected to review and edit the draft either way.

Each multiple-choice entry is ``(prompt, [4 options], index of the correct one)``.
"""
from __future__ import annotations

McqEntry = tuple[str, list[str], int]

SKILL_QUESTIONS: dict[str, McqEntry] = {
    "python": (
        "In Python, which built-in type is immutable?",
        ["list", "dict", "tuple", "set"], 2,
    ),
    "javascript": (
        "In JavaScript, what does `===` compare that `==` does not?",
        ["Only the value", "Value and type, without type coercion", "Object references only", "String length"], 1,
    ),
    "typescript": (
        "What is the main thing TypeScript adds to JavaScript?",
        ["A faster runtime", "Static type checking at compile time", "A new browser engine", "Automatic memory management"], 1,
    ),
    "java": (
        "In Java, which keyword prevents a class from being subclassed?",
        ["static", "private", "abstract", "final"], 3,
    ),
    "sql": (
        "Which SQL clause filters groups after aggregation?",
        ["WHERE", "ORDER BY", "HAVING", "DISTINCT"], 2,
    ),
    "postgresql": (
        "In PostgreSQL, what is an index mainly used for?",
        ["Encrypting a table", "Speeding up lookups on the indexed columns", "Backing up data", "Enforcing column types"], 1,
    ),
    "react": (
        "In React, what triggers a component to re-render?",
        ["A change to its state or props", "Any console.log call", "Editing the CSS file", "A change to a local variable"], 0,
    ),
    "node.js": (
        "How does Node.js handle many concurrent I/O operations?",
        ["One thread per request", "A non-blocking event loop", "Forking a process per request", "Blocking calls with a global lock"], 1,
    ),
    "git": (
        "Which Git command creates a new commit that undoes an earlier commit without rewriting history?",
        ["git reset --hard", "git rebase", "git revert", "git stash"], 2,
    ),
    "docker": (
        "What is a Docker image?",
        ["A running process", "A read-only template that containers are started from", "A virtual machine disk", "A network between containers"], 1,
    ),
    "kubernetes": (
        "In Kubernetes, what is the smallest deployable unit?",
        ["Node", "Deployment", "Pod", "Namespace"], 2,
    ),
    "aws": (
        "Which AWS service is designed for object storage?",
        ["EC2", "S3", "RDS", "Lambda"], 1,
    ),
    "rest api": (
        "Which HTTP method should be idempotent and is used to replace a resource?",
        ["POST", "PUT", "CONNECT", "PATCH"], 1,
    ),
    "machine learning": (
        "What does overfitting mean in machine learning?",
        [
            "The model performs well on training data but poorly on new data",
            "The model is too small to learn the training data",
            "Training takes longer than expected",
            "The dataset has too many rows",
        ], 0,
    ),
}

GENERAL_QUESTIONS: list[McqEntry] = [
    (
        "A release you shipped is causing errors for customers. What is the best first step?",
        [
            "Wait to see whether the errors stop",
            "Reduce the impact (for example roll back), then find the cause",
            "Start rewriting the affected feature",
            "Ask customers to stop using the product",
        ], 1,
    ),
    (
        "You have more work than fits before a deadline. What is the most professional response?",
        [
            "Work silently and deliver whatever is finished",
            "Skip testing to save time",
            "Raise it early and agree priorities with the people depending on you",
            "Miss the deadline and explain afterwards",
        ], 2,
    ),
    (
        "What is the main purpose of reviewing a colleague's work before it ships?",
        [
            "To catch problems early and share knowledge",
            "To decide who is the better professional",
            "To slow down risky changes on purpose",
            "To transfer responsibility to the reviewer",
        ], 0,
    ),
    (
        "A requirement you were given is ambiguous. What should you do first?",
        [
            "Pick the interpretation that is easiest to deliver",
            "Deliver two versions",
            "Wait until someone notices",
            "Ask clarifying questions and confirm your understanding",
        ], 3,
    ),
]

SKILL_SHORT_PROMPT = (
    "Describe a piece of work where you used {skill}. What was the goal, what did you "
    "personally do, and what would you do differently today?"
)
SKILL_SHORT_GUIDANCE = (
    "A specific, real example; a clear personal contribution; sound use of {skill}; "
    "awareness of trade-offs and lessons learned."
)
GENERAL_SHORT_QUESTIONS: list[tuple[str, str]] = [
    (
        "Tell us about the piece of work you are most proud of. What was your role and what was the outcome?",
        "A concrete example, a clear personal contribution, a measurable or observable outcome.",
    ),
    (
        "Why are you a good fit for the {title} role? Refer to the main responsibilities.",
        "Connects real experience to the responsibilities of the role; specific rather than generic.",
    ),
]
