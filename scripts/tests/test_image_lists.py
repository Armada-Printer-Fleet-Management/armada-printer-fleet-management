"""Every image the deploy stack runs is published and promoted with the others.

The workflows push and promote images by name in shell loops. An image added to
infra/deploy/compose.yaml but left out of one loop would be missing from a track, and installs
would fail to pull it. Standard library only:

    python -m unittest discover -s scripts/tests
"""

from __future__ import annotations

import re
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
COMPOSE = REPO / "infra" / "deploy" / "compose.yaml"
DEPLOY = REPO / ".github" / "workflows" / "deploy.yml"
RELEASE = REPO / ".github" / "workflows" / "release.yml"


def stack_images() -> set[str]:
    """The armada-* images compose.yaml runs, without registry, suffix or tag."""
    text = COMPOSE.read_text(encoding="utf-8")
    return set(re.findall(r"image: .*/(armada-[a-z]+)\$\{IMAGE_SUFFIX", text))


def name_loops(text: str) -> list[set[str]]:
    """The names in each `for name in ...; do` loop over images; loops over tags are left out."""
    loops = [
        set(names.split()) for names in re.findall(r"for name in ([^;]+); do", text)
    ]
    return [names for names in loops if any(n.startswith("armada-") for n in names)]


def image_arrays(text: str) -> list[set[str]]:
    """The names in each `images=("name=$VAR" ...)` array."""
    return [
        set(re.findall(r'"(armada-[a-z]+)=', array))
        for array in re.findall(r"images=\(([^)]*)\)", text)
    ]


class ImageListTests(unittest.TestCase):
    def test_compose_names_the_stack_images(self) -> None:
        self.assertGreaterEqual(
            stack_images(), {"armada-server", "armada-web", "armada-mail"}
        )

    def test_deploy_pushes_and_moves_every_stack_image(self) -> None:
        loops = name_loops(DEPLOY.read_text(encoding="utf-8"))
        self.assertEqual(len(loops), 2, "expected deploy.yml's push and pointer loops")
        for loop in loops:
            self.assertLessEqual(stack_images(), loop)

    def test_release_finds_and_promotes_every_stack_image(self) -> None:
        text = RELEASE.read_text(encoding="utf-8")
        loops = name_loops(text)
        arrays = image_arrays(text)
        self.assertEqual(len(loops), 1, "expected release.yml's source loop")
        self.assertEqual(
            len(arrays), 2, "expected release.yml's production and preview arrays"
        )
        for names in [*loops, *arrays]:
            self.assertLessEqual(stack_images(), names)


if __name__ == "__main__":
    unittest.main()
