"""Score English Reading answers for the current lesson session."""

from dataclasses import dataclass
from functools import lru_cache
from hashlib import sha256
import json
import logging
import os
import re
from typing import Annotated, Literal

import requests
from fastapi import HTTPException
from pydantic import BaseModel, Field, StringConstraints, UUID4
from redis import Redis
from redis.exceptions import LockError, RedisError, WatchError

from config.english_reading_writing import (
    COMPARISON_GRADING_INSTRUCTIONS, COMPARISON_PROMPT, COMPARISON_RUBRIC,
    GRADING_INSTRUCTIONS, QUESTION_KEY, RUBRIC_VERSION, WORD_RANGE,
    SCIENTIST_COMPARISON_INSTRUCTIONS, SCIENTIST_COMPARISON_PROMPT,
    SCIENTIST_INTERPRETATION_INSTRUCTIONS, SCIENTIST_INTERPRETATION_PROMPT,
    COURSE_UNITS, comparison_grading_instructions, document_interpretation_instructions,
)


def course_for_access(unlocked: bool, accessible: set[str]):
    course = []
    for unit in COURSE_UNITS:
        locked = not unlocked and unit["number"] != 1
        metadata = {key: unit[key] for key in ("number", "titleKey")} if locked else unit
        course.append({
            **metadata, "locked": locked,
            "lessons": [
                lesson if not locked and lesson["number"] in accessible
                else {key: lesson[key] for key in ("number", "titleKey", "durationA")}
                for lesson in unit["lessons"]
            ],
        })
    return course


OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses"
logger = logging.getLogger(__name__)
REQUEST_LEASE_SECONDS = 120
SESSION_TTL_SECONDS = 3600
MAX_REVISIONS = 2
WORD_SEPARATOR = re.compile(r"[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+")
FeedbackText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)]


class Score(BaseModel):
    points: Literal[0, 1, 2]


class OverallFeedbackParts(BaseModel):
    strength: FeedbackText
    improvement: FeedbackText
    revision_action: FeedbackText
    evidence_connection: FeedbackText
    deeper_insight: FeedbackText


class WritingFeedback(BaseModel):
    overall_feedback_parts: OverallFeedbackParts


class RubricFeedback(WritingFeedback):
    scientific_understanding: Score
    supporting_evidence: Score
    reasoning: Score


class ComparisonFeedback(WritingFeedback):
    comparison_claims: Score
    comparison_evidence: Score
    comparison_reasoning: Score
    reflection: Score


@dataclass(frozen=True)
class WritingRubric:
    question_key: str
    version: str
    word_range: tuple[int, int]
    instructions: str
    feedback_model: type[WritingFeedback]
    minimum_total: int
    minimum_per_criterion: int = 1
    max_revisions: int = MAX_REVISIONS


INTERPRETATION_RUBRIC = WritingRubric(
    QUESTION_KEY, RUBRIC_VERSION, WORD_RANGE, GRADING_INSTRUCTIONS, RubricFeedback, 5,
)
COMPARISON_WRITING_RUBRIC = WritingRubric(
    "1.1:B:comparisonWriting", "1", tuple(COMPARISON_PROMPT["wordRange"]),
    COMPARISON_GRADING_INSTRUCTIONS, ComparisonFeedback,
    COMPARISON_RUBRIC["minimumTotal"], COMPARISON_RUBRIC["minimumPerCriterion"],
)
SCIENTIST_INTERPRETATION_RUBRIC = WritingRubric(
    "1.2:A:interpretationWriting", "1", tuple(SCIENTIST_INTERPRETATION_PROMPT["wordRange"]),
    SCIENTIST_INTERPRETATION_INSTRUCTIONS, RubricFeedback, 5, max_revisions=1,
)
SCIENTIST_COMPARISON_RUBRIC = WritingRubric(
    "1.2:B:comparisonWriting", "1", tuple(SCIENTIST_COMPARISON_PROMPT["wordRange"]),
    SCIENTIST_COMPARISON_INSTRUCTIONS, ComparisonFeedback,
    COMPARISON_RUBRIC["minimumTotal"], COMPARISON_RUBRIC["minimumPerCriterion"],
)


def _course_rubrics():
    interpretation = {"1.1": INTERPRETATION_RUBRIC, "1.2": SCIENTIST_INTERPRETATION_RUBRIC}
    comparison = {"1.1": COMPARISON_WRITING_RUBRIC, "1.2": SCIENTIST_COMPARISON_RUBRIC}
    for unit in COURSE_UNITS:
        for lesson in unit["lessons"]:
            number = lesson["number"]
            if number in interpretation or "interpretationWritingPrompt" not in lesson:
                continue
            passage = "\n\n".join(
                f"Paragraph {index}: {paragraph}" for index, paragraph in enumerate(lesson["passage"], 1)
            )
            initial = lesson["interpretationWritingPrompt"]
            criterion_ids = [key for key in RubricFeedback.model_fields if key != "overall_feedback_parts"]
            interpretation[number] = WritingRubric(
                f"{number}:A:interpretationWriting", "1", tuple(initial["wordRange"]),
                document_interpretation_instructions(initial, passage, criterion_ids),
                RubricFeedback, 5, max_revisions=1,
            )
            prompt = lesson["pathB"]["comparisonWritingPrompt"]
            example = prompt["feedbackExamples"]
            instructions = comparison_grading_instructions(
                prompt, passage, {"developing": example["Developing Response"], "meets": example["Meets Expectations"]},
                "high-school",
            )
            comparison[number] = WritingRubric(
                f"{number}:B:comparisonWriting", "1", tuple(prompt["wordRange"]), instructions,
                ComparisonFeedback, COMPARISON_RUBRIC["minimumTotal"], COMPARISON_RUBRIC["minimumPerCriterion"],
            )
    return interpretation, comparison


INTERPRETATION_RUBRICS, COMPARISON_RUBRICS = _course_rubrics()


def _format_feedback(graded: WritingFeedback, locale: str, rubric: WritingRubric, scores: list[int]) -> str:
    parts = graded.overall_feedback_parts
    total = sum(scores)
    if rubric.feedback_model is RubricFeedback:
        if total < rubric.minimum_total:
            sentences = (parts.strength, parts.improvement, parts.revision_action)
        elif total == rubric.minimum_total:
            sentences = (parts.strength, parts.evidence_connection)
        else:
            sentences = (parts.strength, parts.evidence_connection, parts.deeper_insight)
    elif total >= rubric.minimum_total and min(scores) >= rubric.minimum_per_criterion:
        sentences = (parts.strength, parts.evidence_connection)
    else:
        sentences = (parts.strength, parts.improvement, parts.revision_action)
    return ("" if locale == "zh" else " ").join(sentences)


class WritingSubmissionRequest(BaseModel):
    path: Literal["A", "B"] | None = None
    session_id: UUID4
    answer: str = Field(min_length=1, max_length=16000)
    locale: Literal["en", "zh"] = "en"


class ComparisonSubmissionRequest(WritingSubmissionRequest):
    original_essay: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=16000)]


@lru_cache(maxsize=1)
def _session_store():
    return Redis.from_url(os.getenv("REDIS_URL") or "redis://127.0.0.1:6379/0", socket_timeout=3, socket_connect_timeout=3)


def _submission_result(
    submission_number: int, answer: str, word_count: int, graded: WritingFeedback,
    locale: str, rubric: WritingRubric,
):
    feedback = graded.model_dump(exclude={"overall_feedback_parts"})
    scores = [score["points"] for score in feedback.values()]
    total = sum(scores)
    feedback["overall_feedback"] = _format_feedback(graded, locale, rubric, scores)
    return {
        "id": submission_number,
        "answer": answer,
        "word_count": word_count,
        "feedback": feedback,
        "total": total,
        "mastered": total >= rubric.minimum_total and min(scores) >= rubric.minimum_per_criterion,
    }


def _session_feedback(submissions: dict[str, dict], max_revisions: int = MAX_REVISIONS):
    if not submissions:
        return {"original": None, "latest": None, "completed": False, "revisions_remaining": max_revisions}
    first_result = next(iter(submissions.values()))
    latest_result = next(reversed(submissions.values()))
    revisions_remaining = max(0, max_revisions + 1 - len(submissions))
    return {
        "original": first_result,
        "latest": latest_result,
        "completed": first_result["mastered"] or latest_result["mastered"] or revisions_remaining == 0,
        "revisions_remaining": revisions_remaining,
    }


def _grade(answer: str, locale: str, api_key: str, model: str, rubric: WritingRubric) -> WritingFeedback:
    score_schema = {
        "type": "object",
        "properties": {"points": {"type": "integer", "enum": [0, 1, 2]}},
        "required": ["points"],
        "additionalProperties": False,
    }
    properties = {
        **{key: score_schema for key in rubric.feedback_model.model_fields if key != "overall_feedback_parts"},
        "overall_feedback_parts": {
            "type": "object",
            "properties": {key: {"type": "string"} for key in OverallFeedbackParts.model_fields},
            "required": list(OverallFeedbackParts.model_fields),
            "additionalProperties": False,
        },
    }
    language = "Simplified Chinese" if locale == "zh" else "English"
    instructions = f"{rubric.instructions}\nWrite all feedback in {language}."
    result = request_rubric_json(answer, instructions, properties, api_key, model)
    return rubric.feedback_model.model_validate_json(result)


def request_rubric_json(answer, instructions, properties, api_key, model, timeout=45):
    response = requests.post(
        OPENAI_RESPONSES_URL,
        headers={"Authorization": f"Bearer {api_key}"},
        json={
            "model": model,
            "store": False,
            "input": [
                {"role": "developer", "content": instructions},
                {"role": "user", "content": answer},
            ],
            "text": {"format": {
                "type": "json_schema", "name": "english_reading_rubric", "strict": True,
                "schema": {
                    "type": "object", "properties": properties,
                    "required": list(properties), "additionalProperties": False,
                },
            }},
        },
        timeout=(5, timeout),
    )
    response.raise_for_status()
    payload = response.json()
    if payload.get("status") != "completed":
        raise ValueError("Incomplete scoring response")
    for item in payload.get("output", []):
        if item.get("type") == "message":
            for content in item.get("content", []):
                if content.get("type") == "output_text":
                    return content["text"]
    raise ValueError("Missing scoring feedback")


def submit_for_feedback(
    user_id: int, body: WritingSubmissionRequest, rubric: WritingRubric = INTERPRETATION_RUBRIC,
    previous: dict | None = None,
):
    words = [word for word in WORD_SEPARATOR.split(body.answer) if word]
    word_count = len(words)
    minimum, maximum = rubric.word_range
    if not minimum <= word_count <= maximum:
        raise HTTPException(422, detail="writing_word_range")

    answer = body.answer.strip()
    normalized = " ".join(words)
    grading_input = answer
    if isinstance(body, ComparisonSubmissionRequest):
        normalized = json.dumps([normalized, body.original_essay], ensure_ascii=False)
        grading_input = json.dumps({"response": answer, "original_essay": body.original_essay}, ensure_ascii=False)
    answer_hash = sha256(normalized.encode("utf-8")).hexdigest()
    key_prefix = f"learning:writing:{rubric.question_key}:{user_id}"
    session_key = f"{key_prefix}:v{rubric.version}:session:{body.session_id}"
    lock_key = f"{key_prefix}:lock"
    store = _session_store()
    try:
        with store.lock(lock_key, timeout=REQUEST_LEASE_SECONDS, blocking=False) as lock:
            raw = store.get(session_key)
            submissions = json.loads(raw) if raw else {}
            # The durable history uses the same answer keys as the Redis session.
            if previous is not None:
                previous.update(submissions)
                submissions = previous
            history = _session_feedback(submissions, rubric.max_revisions)
            if history["completed"] or answer_hash in submissions:
                return history

            api_key = os.getenv("LEARNING_OPENAI_API_KEY", "").strip()
            model = os.getenv("LEARNING_OPENAI_MODEL", "").strip()
            if not api_key or not model:
                raise HTTPException(503, detail="writing_feedback_unavailable")

            feedback = _grade(grading_input, body.locale, api_key, model, rubric)
            submissions[answer_hash] = _submission_result(
                len(submissions) + 1, answer, word_count, feedback, body.locale, rubric,
            )
            with store.pipeline() as transaction:
                transaction.watch(lock_key)
                if not lock.owned():
                    raise LockError("Writing feedback lease expired")
                transaction.multi()
                transaction.set(session_key, json.dumps(submissions), ex=SESSION_TTL_SECONDS)
                transaction.execute()
            return _session_feedback(submissions, rubric.max_revisions)
    except (LockError, WatchError) as error:
        raise HTTPException(409, detail="writing_feedback_pending") from error
    except RedisError as error:
        logger.warning("Learning writing session unavailable (%s)", type(error).__name__)
        raise HTTPException(503, detail="writing_feedback_unavailable") from error
    except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError) as error:
        provider_status = error.response.status_code if isinstance(error, requests.HTTPError) and error.response is not None else None
        logger.warning("Learning writing feedback failed (%s, provider status %s)", type(error).__name__, provider_status)
        raise HTTPException(502, detail="writing_feedback_unavailable") from error
