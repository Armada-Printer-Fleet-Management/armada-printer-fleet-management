"""Scope, record and check the agent reviews of the current commit: /pr-ddd and /pr-ui-quality.

Each review is an agent's judgement; everything around it is deterministic so the
pre-push hook can rely on it without spending tokens. Every command takes --review
(`ddd`, the default, or `ui-quality`), which picks the files in scope, the verdict
store and the override variable:

    scope    the files in scope changed since the branch's base, as JSON: the nearest pushed
             branch it builds on (the PR below it in a stack), else where it left main
    diff     the unified diff of only those files, which is all the reviewer reads
             (both take --worktree to preview uncommitted work, which is never recorded)
    record   validate a review on stdin and store it as the verdict for HEAD's tree
    check    exit 0 if HEAD needs no review, has a passing verdict, or is overridden
    inherit  give HEAD a reviewed tree's passing verdict, for a PR stack split from that tree
    show     print the stored verdict for HEAD's tree

Verdicts live under the git common directory, so every worktree of a clone shares them,
and are keyed by tree hash: rewording or re-squashing a commit keeps its verdict, while
any change to the code needs a new one.

The verdict is derived here from the findings and score, never taken from the reviewer: a
finding of severity "violation", or a score below MIN_SCORE, fails. A failure is overridden
for one push with the review's override variable set to a reason, which is recorded beside
the verdict.

Standard library only, by design: this runs from git hooks before dependencies exist.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import cast

# Every layer is in scope: the violation to catch is often domain logic in the wrong place.
DDD_SUFFIXES = (".py", ".ts", ".tsx", ".proto")
# Tests and generated code follow from the code under review; reading them only costs tokens.
SKIPPED_PARTS = {
    "tests",
    "test",
    "__tests__",
    "e2e",
    "gen",
    "_gen",
    "migrations",
    "node_modules",
}
SKIPPED_NAME_ENDINGS = (
    ".test.ts",
    ".test.tsx",
    ".spec.ts",
    ".spec.tsx",
    "_test.py",
    ".d.ts",
)

# Markup and styles are always UI. A plain .ts file is UI only in a frontend and only when it
# draws something, so logic modules and generated clients are not reviewed for design.
UI_SUFFIXES = (".tsx", ".css", ".html")
UI_FRONTENDS = (
    "apps/web/",
    "apps/desktop/frontend/",
    "packages/ui-kit/",
    "packages/slicer/",
)
UI_SKIPPED_PARTS = (SKIPPED_PARTS - {"migrations"}) | {"docs", "fonts"}
STYLING_IN_CODE = re.compile(
    r"className|style\b|#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl|oklch)a?\("
)

SEVERITIES = {"violation", "warning"}
# A score below this fails the review even with no violation, so a pile of warnings cannot be
# waved through. Four warnings (80) pass; five (75) fail.
MIN_SCORE = 80


@dataclass(frozen=True)
class Review:
    name: str
    command: str
    store: str
    override_env: str
    # (path, read the file's text) -> whether the review covers this file.
    in_scope: Callable[[str, Callable[[], str]], bool]


def is_ddd_scoped(path: str, _text: Callable[[], str]) -> bool:
    name = Path(path).name
    if not path.endswith(DDD_SUFFIXES) or name.endswith(SKIPPED_NAME_ENDINGS):
        return False
    if name.startswith("test_"):
        return False
    return not any(part in SKIPPED_PARTS for part in Path(path).parts)


def is_ui_scoped(path: str, text: Callable[[], str]) -> bool:
    name = Path(path).name
    if name.endswith(SKIPPED_NAME_ENDINGS) or name.startswith("test_"):
        return False
    if any(part in UI_SKIPPED_PARTS for part in Path(path).parts):
        return False
    if path.endswith(UI_SUFFIXES):
        return True
    if path.endswith(".ts") and path.startswith(UI_FRONTENDS):
        return STYLING_IN_CODE.search(text()) is not None
    return False


REVIEWS = {
    "ddd": Review("ddd", "/pr-ddd", "pr-ddd", "ARMADA_DDD_OVERRIDE", is_ddd_scoped),
    "ui-quality": Review(
        "ui-quality",
        "/pr-ui-quality",
        "pr-ui-quality",
        "ARMADA_UI_QUALITY_OVERRIDE",
        is_ui_scoped,
    ),
}


class InvalidReview(ValueError):
    """The reviewer's JSON does not match the verdict contract."""


def git(*args: str) -> str:
    return subprocess.run(
        ["git", *args], check=True, capture_output=True, text=True, encoding="utf-8"
    ).stdout.strip()


def merge_base() -> str:
    """Where this branch's own changes start: the nearest pushed branch it builds on, such as the
    pull request below it in a stack, or else where it left main."""
    head = git("rev-parse", "HEAD")
    bases = [
        commit
        for commit in (git("rev-parse", ref) for ref in pushed_ancestors())
        # A branch already at HEAD holds this work, so measuring from it would hide every change.
        if commit != head
    ]
    for ref in ("origin/main", "main"):
        try:
            bases.append(git("merge-base", "HEAD", ref))
            break
        except subprocess.CalledProcessError:
            continue
    if not bases:
        raise SystemExit("Cannot find main or origin/main to compare against.")
    return min(sorted(set(bases)), key=commits_since)


def pushed_ancestors() -> list[str]:
    """Remote branches HEAD builds on, other than this branch's own. Matched by name, never by
    upstream: a branch made from the one below it in a stack tracks that one as its upstream."""
    own = {"origin/HEAD", "origin"}
    branch = git("rev-parse", "--abbrev-ref", "HEAD")
    if branch != "HEAD":
        own.add(f"origin/{branch}")
    merged = git(
        "for-each-ref",
        "--merged",
        "HEAD",
        "--format=%(refname:short)",
        "refs/remotes/origin",
    ).splitlines()
    return [ref for ref in merged if ref not in own]


def commits_since(commit: str) -> int:
    return int(git("rev-list", "--count", f"{commit}..HEAD"))


def head_tree() -> str:
    return git("rev-parse", "HEAD^{tree}")


def committed_text(path: str) -> str:
    return git("show", f"HEAD:{path}")


def working_text(path: str) -> str:
    return Path(path).read_text(encoding="utf-8", errors="replace")


def scoped_files(review: Review, base: str) -> list[str]:
    changed = git(
        "diff", "--name-only", "--diff-filter=ACMR", base, "HEAD"
    ).splitlines()
    return [
        path
        for path in changed
        if review.in_scope(path, lambda path=path: committed_text(path))
    ]


def working_scoped(review: Review, paths: list[str]) -> list[str]:
    return [
        path
        for path in paths
        if Path(path).is_file()
        and review.in_scope(path, lambda path=path: working_text(path))
    ]


def worktree_files(review: Review, base: str) -> tuple[list[str], list[str]]:
    """Scoped files differing from the base in the working tree: (tracked, untracked)."""
    tracked = git("diff", "--name-only", "--diff-filter=ACMR", base).splitlines()
    untracked = git("ls-files", "--others", "--exclude-standard").splitlines()
    return working_scoped(review, tracked), working_scoped(review, untracked)


def verdict_dir(review: Review) -> Path:
    common = Path(git("rev-parse", "--git-common-dir"))
    if not common.is_absolute():
        common = Path(git("rev-parse", "--show-toplevel")) / common
    return common / "armada" / review.store


def verdict_path(review: Review, tree: str) -> Path:
    return verdict_dir(review) / f"{tree}.json"


def validate_findings(raw: object) -> list[dict[str, object]]:
    if not isinstance(raw, list):
        raise InvalidReview("findings must be a list")
    findings: list[dict[str, object]] = []
    for index, item in enumerate(cast(list[object], raw)):
        if not isinstance(item, dict):
            raise InvalidReview(f"findings[{index}] must be an object")
        finding = cast(dict[str, object], item)
        for key in ("rule", "file", "explanation"):
            if not isinstance(finding.get(key), str) or not finding[key]:
                raise InvalidReview(
                    f"findings[{index}].{key} must be a non-empty string"
                )
        if finding.get("severity") not in SEVERITIES:
            raise InvalidReview(
                f"findings[{index}].severity must be one of {sorted(SEVERITIES)}"
            )
        line = finding.get("line")
        if line is not None and (not isinstance(line, int) or isinstance(line, bool)):
            raise InvalidReview(f"findings[{index}].line must be an integer or null")
        findings.append(finding)
    return findings


def validate_review(raw: object) -> dict[str, object]:
    """Check a reviewer's JSON and derive the verdict from its findings."""
    if not isinstance(raw, dict):
        raise InvalidReview("the review must be a JSON object")
    review = cast(dict[str, object], raw)

    score = review.get("score")
    if not isinstance(score, int) or isinstance(score, bool) or not 0 <= score <= 100:
        raise InvalidReview("score must be an integer from 0 to 100")
    confidence = review.get("confidence")
    if isinstance(confidence, bool) or not isinstance(confidence, (int, float)):
        raise InvalidReview("confidence must be a number from 0 to 1")
    if not 0 <= confidence <= 1:
        raise InvalidReview("confidence must be a number from 0 to 1")
    model = review.get("model")
    if not isinstance(model, str) or not model:
        raise InvalidReview("model must name the reviewing model")

    findings = validate_findings(review.get("findings"))
    failed = score < MIN_SCORE or any(
        finding["severity"] == "violation" for finding in findings
    )
    return {
        "verdict": "fail" if failed else "pass",
        "score": score,
        "confidence": float(confidence),
        "model": model,
        "findings": findings,
    }


def load_verdict(review: Review, tree: str) -> dict[str, object] | None:
    path = verdict_path(review, tree)
    if not path.is_file():
        return None
    return cast(dict[str, object], json.loads(path.read_text(encoding="utf-8")))


def command_scope(args: argparse.Namespace) -> int:
    review: Review = args.review
    base = merge_base()
    if args.worktree:
        tracked, untracked = worktree_files(review, base)
        preview = {"base": base, "preview": True, "files": tracked + untracked}
        print(json.dumps(preview, indent=2))
        return 0
    files = scoped_files(review, base)
    edited = git("diff", "--name-only", "HEAD").splitlines()
    untracked = git("ls-files", "--others", "--exclude-standard").splitlines()
    dirty = working_scoped(review, edited + untracked)
    print(
        json.dumps(
            {"base": base, "tree": head_tree(), "files": files, "uncommitted": dirty},
            indent=2,
        )
    )
    return 0


def command_diff(args: argparse.Namespace) -> int:
    review: Review = args.review
    base = merge_base()
    if args.worktree:
        tracked, untracked = worktree_files(review, base)
        if tracked:
            print(git("diff", "--unified=3", base, "--", *tracked))
        for path in untracked:
            print(f"=== new file, not yet tracked: {path}")
            print(Path(path).read_text(encoding="utf-8"))
        return 0
    files = scoped_files(review, base)
    if files:
        print(git("diff", "--unified=3", base, "HEAD", "--", *files))
    return 0


def command_record(args: argparse.Namespace) -> int:
    review: Review = args.review
    try:
        verdict = validate_review(json.loads(sys.stdin.read()))
    except (InvalidReview, json.JSONDecodeError) as error:
        print(f"Review rejected: {error}", file=sys.stderr)
        return 2

    tree = head_tree()
    verdict["tree"] = tree
    verdict["base"] = merge_base()
    verdict["recorded_at"] = datetime.now(UTC).isoformat(timespec="seconds")

    path = verdict_path(review, tree)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(verdict, indent=2) + "\n", encoding="utf-8")
    print(
        f"{verdict['verdict']} (score {verdict['score']}) recorded for tree {tree[:12]}"
    )
    return 0


def command_check(args: argparse.Namespace) -> int:
    review: Review = args.review
    if not scoped_files(review, merge_base()):
        print("not applicable: no code changes in this review's scope")
        return 0

    tree = head_tree()
    verdict = load_verdict(review, tree)
    if verdict is not None and verdict.get("verdict") == "pass":
        print(f"pass, score {verdict.get('score')}, for tree {tree[:12]}")
        return 0

    reason = os.environ.get(review.override_env, "").strip()
    if reason:
        record = {
            "tree": tree,
            "reason": reason,
            "verdict": verdict and verdict.get("verdict"),
        }
        path = verdict_dir(review) / f"{tree}.override.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        print(f"OVERRIDDEN: {reason}")
        print("Put this reason in the pull request description.")
        return 0

    if verdict is None:
        print(f"No {review.command} review for this commit (tree {tree[:12]}).")
        print(f"Run {review.command}, or /pr-precheck which runs it.")
    else:
        violations = [
            finding
            for finding in cast(list[dict[str, object]], verdict.get("findings", []))
            if finding.get("severity") == "violation"
        ]
        score = cast(int, verdict.get("score"))
        print(
            f"{review.command} failed: score {score} (minimum {MIN_SCORE}), "
            f"{len(violations)} violation(s):"
        )
        for finding in violations:
            location = f"{finding.get('file')}:{finding.get('line') or ''}".rstrip(":")
            print(f"  {location}  {finding.get('rule')}: {finding.get('explanation')}")
    print(
        f'To push anyway: {review.override_env}="<why the review is wrong>" git push'
    )
    return 1


def command_inherit(args: argparse.Namespace) -> int:
    review: Review = args.review
    source = load_verdict(review, args.tree)
    if source is None or source.get("verdict") != "pass":
        print(
            f"Tree {args.tree[:12]} has no passing verdict to inherit.", file=sys.stderr
        )
        return 1
    reviewed = cast(str, source.get("base"))
    if git("merge-base", "HEAD", reviewed) != reviewed:
        print(
            f"HEAD does not build on the reviewed base; run {review.command} instead.",
            file=sys.stderr,
        )
        return 1

    tree = head_tree()
    inherited = {**source, "tree": tree, "inherited_from": args.tree}
    inherited["recorded_at"] = datetime.now(UTC).isoformat(timespec="seconds")
    verdict_path(review, tree).write_text(
        json.dumps(inherited, indent=2) + "\n", encoding="utf-8"
    )
    print(f"pass inherited from tree {args.tree[:12]} for tree {tree[:12]}")
    return 0


def command_show(args: argparse.Namespace) -> int:
    verdict = load_verdict(args.review, head_tree())
    if verdict is None:
        print("No verdict recorded for this commit.")
        return 1
    print(json.dumps(verdict, indent=2))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Scope, record and check /pr-ddd and /pr-ui-quality verdicts."
    )
    parser.add_argument(
        "--review",
        choices=sorted(REVIEWS),
        default="ddd",
        help="which review to work on (default: ddd); give it before the command",
    )
    parser.add_argument(
        "--repo",
        type=Path,
        help="checkout to work on, such as a /review-branch worktree; defaults to the current one",
    )
    commands = parser.add_subparsers(dest="command", required=True)
    for name, handler in (
        ("scope", command_scope),
        ("diff", command_diff),
        ("record", command_record),
        ("check", command_check),
        ("show", command_show),
    ):
        command = commands.add_parser(name)
        command.set_defaults(handler=handler)
        if name in ("scope", "diff"):
            command.add_argument(
                "--worktree",
                action="store_true",
                help="preview uncommitted work; a preview is never recorded as a verdict",
            )
    inherit = commands.add_parser("inherit")
    inherit.add_argument(
        "tree", help="the reviewed tree whose passing verdict the split stack shares"
    )
    inherit.set_defaults(handler=command_inherit)
    args = parser.parse_args(argv)
    args.review = REVIEWS[args.review]
    if args.repo is not None:
        os.chdir(args.repo)
    return cast(int, args.handler(args))


if __name__ == "__main__":
    sys.exit(main())
