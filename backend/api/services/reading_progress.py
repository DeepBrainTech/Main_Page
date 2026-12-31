"""One versioned record per student and lesson, with a single active path."""

import os
from datetime import datetime
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, defer

from config.english_reading_writing import COURSE_UNITS
from db_models.reading import ReadingProgress
from db_models.accounts import User
from services.rewards import record_daily_activity

LESSONS = {lesson["number"]: lesson for unit in COURSE_UNITS for lesson in unit["lessons"]}
Path = Literal["A", "B"]


class Annotation(BaseModel):
    start: int = Field(ge=0, le=100000)
    end: int = Field(gt=0, le=100000)
    tool: Literal["highlight", "underline", "note"]


class Snapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: Literal[1]
    activity: str = Field(max_length=80)
    furthest: str = Field(max_length=80)
    screen: Literal["wordBank", "first", "second", "third"]
    cover: bool
    intro: Literal[0, -1, -2]
    answers: dict[str, str] = Field(max_length=300)
    annotations: list[Annotation] = Field(max_length=500)
    essayAnnotations: list[Annotation] = Field(max_length=500)
    formatting: str = Field(max_length=100000)
    revising: bool


class Update(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["prefer", "start", "save", "complete"]
    path: Path
    revision: int = Field(ge=0)
    snapshot: Snapshot | None = None


def activity_ids(lesson, path):
    ids = ["beforeReadingChoice", "firstIdea"] if path == "A" else ["initialEssay"]
    ids.append("readPassage")
    ids.extend(f"vocabularyQuestion.{i}" for i in range(len(lesson["vocabularyQuestions"])))
    ids.extend(["vocabularyMatch", "centralIdeaChoice", "centralIdea"])
    ids.extend(f"evidence.{i}" for i in range(len(lesson["evidencePrompts"])))
    ids.extend(["evidenceConnection", "connect.0"])
    ids.extend(f"connect.{i + 1}.choice" for i in range(len(lesson["connectPrompts"])))
    ids.append("interpretation")
    if path == "A":
        ids.extend(["interpretationWriting", "reflection"])
    else:
        ids.extend(("comparisonTable.0 comparisonTable.1 comparisonTable.2 authorPosition.explanation "
                    "authorPosition.evidence compareClaims compareRelationship compareSupportingEvidence "
                    "authorSupportingEvidence compareExamples compareReasoning explainReasoning "
                    "examineOwnReasoning explainOwnReasoning identifyImprovement comparisonWriting "
                    "returnToOriginalPosition explainPositionChoice").split())
    return ids + ["selfAssessment"]


def validate_snapshot(lesson, path, state):
    ids = activity_ids(lesson, path)
    if (state.activity not in ids or state.furthest not in ids
            or any(not k.startswith(path + ".") or len(k) > 128 or len(v) > 32000 for k, v in state.answers.items())
            or any(mark.start >= mark.end for mark in state.annotations + state.essayAnnotations)
            or len(state.model_dump_json()) > 300000):
        raise HTTPException(422, "invalid_reading_snapshot")


def learning_skip_enabled() -> bool:
    return os.getenv("LEARNING_SKIP", "").strip().lower() == "true"


def check_completion(lesson, path, state, grades, *, skip=False):
    def answer(key):
        return state.answers.get(f"{path}.{key}", "").strip()

    def require(valid):
        if not valid:
            raise HTTPException(422, "reading_incomplete")

    require(state.activity == "selfAssessment" and not state.cover and not state.intro)
    if skip:
        return
    require(len(answer("centralIdea").split()) >= 2)
    goals = (lesson["reflectionActivity"]["goals"] if path == "A"
             else lesson["pathB"]["essayComparison"]["selfAssessmentGoals"])
    require(all(answer("selfAssessment." + g["id"]) in ("yes", "almost", "notYet") for g in goals))
    for key in ("connect.0", "interpretation"):
        grade = grades.get(key, {})
        require(grade.get("result", {}).get("passed") and grade["answer"].strip() == answer(key))
    writing = grades.get("writing", {}).get("result", {})
    require(writing.get("completed") and writing["latest"]["answer"].strip() ==
            answer("interpretationWriting" if path == "A" else "comparisonWriting"))
    choices = {"centralIdeaChoice": lesson["centralIdeaQuestion"]["correctIndex"]}
    if path == "A":
        choices["beforeReadingChoice"] = lesson["beforeReading"]["correctIndex"]
        require(answer("firstIdea") and answer("reflection"))
    else:
        require(300 <= len(answer("initialEssay").split()) <= 350)
        choices["comparisonTable.2"] = lesson["pathB"]["authorPosition"]["correctAnswer"]
        choices["compareReasoning"] = lesson["pathB"]["compareReasoning"]["correctAnswer"]
        for key in ("compareClaims", "examineOwnReasoning", "returnToOriginalPosition"):
            require(answer(key) in ("0", "1", "2", "3"))
        for key in ("comparisonTable.0.mine", "comparisonTable.1.mine", "authorPosition.explanation",
                    "authorPosition.evidence", "compareRelationship", "compareSupportingEvidence.mine",
                    "authorSupportingEvidence", "explainReasoning", "explainOwnReasoning",
                    "identifyImprovement", "explainPositionChoice"):
            require(answer(key))
        for row in ("example", "claim", "reasoning"):
            require(all(answer(f"compareExamples.{row}.{side}") for side in ("mine", "author")))
    for i, item in enumerate(lesson["vocabularyQuestions"]):
        choices[f"vocabularyQuestion.{i}"] = item["correctIndex"]
    for i, item in enumerate(lesson["connectPrompts"]):
        choices[f"connect.{i + 1}.choice"] = item["correctAnswer"]
    for key, source in (("vocabularyMatch", "vocabularyMatching"), ("evidenceConnection", "evidenceMatching")):
        for i, value in enumerate(lesson[source]["correctDefinitionIndices"]):
            choices[f"{key}.{i}"] = value
    for key, value in choices.items():
        expected = ",".join(map(str, sorted(value))) if isinstance(value, list) else str(value)
        require(answer(key) == expected)
    for i, item in enumerate(lesson["evidencePrompts"]):
        require(answer(f"evidence.{i}") == item["check"]["expectedAnswer"])


def summary(row):
    return dict(lesson=row.lesson, active=row.active, preferred=row.preferred,
                completed=row.completed, revision=row.revision)


def accessible_lessons(db, user_id):
    rows = db.query(ReadingProgress.lesson, ReadingProgress.completed).filter_by(user_id=user_id)
    completed = {number for number, paths in rows if paths}
    accessible = set()
    for number in LESSONS:
        accessible.add(number)
        if number not in completed:
            break
    return accessible


def overview(db, user_id):
    rows = db.query(ReadingProgress).options(defer(ReadingProgress.sessions), defer(ReadingProgress.grades))
    return [summary(row) for row in rows.filter_by(user_id=user_id).order_by(ReadingProgress.updated_at.desc())]


def details(row):
    grades = {
        path: {key: {k: value for k, value in entry.items() if k != "submissions"}
               for key, entry in results.items()}
        for path, results in row.grades.items()
    }
    return {**summary(row), "sessions": row.sessions, "grades": grades}


def locked_row(db, user_id, number):
    return db.query(ReadingProgress).filter_by(user_id=user_id, lesson=number).with_for_update().one_or_none()


def change(db: Session, user_id, number, body):
    path = body.path
    lesson = LESSONS[number]
    row = locked_row(db, user_id, number)
    if row is None:
        row = ReadingProgress(user_id=user_id, lesson=number, revision=0, completed=[], sessions={}, grades={})
        db.add(row)
    if row.revision != body.revision or row.active and row.active != path:
        raise HTTPException(409, "reading_progress_conflict")
    if body.action in ("start", "prefer"):
        if row.active:
            raise HTTPException(409, "reading_path_locked")
        if body.action == "start" and path not in row.completed:
            row.active = path
    else:
        if row.active != path or not body.snapshot:
            raise HTTPException(409, "reading_path_inactive")
        validate_snapshot(lesson, path, body.snapshot)
        if body.action == "complete":
            check_completion(lesson, path, body.snapshot, row.grades.get(path, {}),
                             skip=learning_skip_enabled())
            row.completed = [*row.completed, path]
            record_daily_activity(db, db.get(User, user_id), "last_learning_activity_at", datetime.utcnow())
            row.active = None
        row.sessions = {**row.sessions, path: body.snapshot.model_dump()}
    row.preferred = path
    row.updated_at = datetime.utcnow()
    row.revision += 1
    result = summary(row)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "reading_progress_conflict") from exc
    return result


def save_grade(db, user_id, lesson, path, key, answer, result, **metadata):
    row = locked_row(db, user_id, lesson)
    if not row or row.active != path:
        raise HTTPException(409, "reading_path_inactive")
    if key == "writing":
        prior = row.grades.get(path, {}).get(key)
        if prior and (prior["session"] != metadata["session"]
                      or prior["result"]["latest"]["id"] > result["latest"]["id"]):
            raise HTTPException(409, "reading_progress_conflict")
    entry = {"answer": answer, "result": result, **metadata}
    row.grades = {**row.grades, path: {**row.grades.get(path, {}), key: entry}}
    db.commit()
    return result
