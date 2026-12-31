import importlib.util
import json
import unittest
from pathlib import Path


def load_grading_config():
    backend_config = Path(__file__).resolve().parents[1] / "config" / "english_reading_writing.py"
    spec = importlib.util.spec_from_file_location("reading_grading_config", backend_config)
    config = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(config)
    return config


class EnglishReadingPassageTest(unittest.TestCase):
    def test_grading_uses_course_passage(self):
        config = load_grading_config()

        course_path = Path(config.__file__).with_name("english_reading_course.json")
        course = json.loads(course_path.read_text(encoding="utf-8"))
        displayed = next(lesson["passage"] for unit in course for lesson in unit["lessons"] if lesson["number"] == "1.1")
        self.assertEqual(config.PASSAGE, displayed)
        for index, paragraph in enumerate(displayed, 1):
            self.assertIn(f"Paragraph {index}: {paragraph}", config.GRADING_INSTRUCTIONS)
        self.assertIn("Use the full passage as the authority", config.GRADING_INSTRUCTIONS)

    def test_added_lessons_use_their_own_passage_for_evidence_and_grading(self):
        config = load_grading_config()
        lessons = {
            lesson["number"]: lesson
            for unit in config.COURSE_UNITS
            for lesson in unit["lessons"]
        }
        for number in ("1.3", "2.1", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7"):
            with self.subTest(lesson=number):
                lesson = lessons[number]
                passage = lesson["passage"]
                evidence_sentences = [
                    exercise["check"]["expectedAnswer"] for exercise in lesson["evidencePrompts"]
                ]
                evidence_sentences.extend(lesson["pathB"].get("authorEvidenceSentences", []))
                for sentence in evidence_sentences:
                    self.assertTrue(any(sentence in paragraph for paragraph in passage), sentence)

                numbered = "\n\n".join(
                    f"Paragraph {index}: {paragraph}" for index, paragraph in enumerate(passage, 1)
                )
                interpretation = lesson["interpretationWritingPrompt"]
                comparison = lesson["pathB"]["comparisonWritingPrompt"]
                comparison_examples = comparison["feedbackExamples"]
                instructions_a = config.document_interpretation_instructions(
                    interpretation, numbered, ("scientific_understanding", "supporting_evidence", "reasoning"),
                )
                instructions_b = config.comparison_grading_instructions(
                    comparison,
                    numbered,
                    {"developing": comparison_examples["Developing Response"], "meets": comparison_examples["Meets Expectations"]},
                    "high-school",
                )
                for prompt, instructions in ((interpretation, instructions_a), (comparison, instructions_b)):
                    self.assertIn(numbered, instructions)
                    self.assertIn(prompt["question"], instructions)
                    self.assertTrue(prompt["feedbackEndpoint"].endswith(f"?lesson={number}"))
                    for criterion in prompt["rubric"]:
                        self.assertIn(criterion["meets"], instructions)


if __name__ == "__main__":
    unittest.main()
