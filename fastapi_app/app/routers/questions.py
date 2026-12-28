from datetime import date, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from app.auth import require_admin
from app.database.database import get_connection

router = APIRouter()


class QuestionSchema(BaseModel):
    date: Optional[str] = None
    district: Optional[str] = ""
    time: Optional[str] = ""
    question_number: Optional[int] = 1
    title: Optional[str] = "Untitled News"
    category: Optional[str] = "National"
    language: Optional[str] = "en"
    author: Optional[str] = "Question TV News Desk"
    image: Optional[str] = ""
    video: Optional[str] = ""
    description: Optional[str] = ""
    live_video: Optional[str] = ""
    is_premium: Optional[bool] = False


def is_postgres_conn(connection) -> bool:
    return bool(getattr(connection, "postgres", False))


def ensure_columns(connection, cursor):
    if is_postgres_conn(connection):
        cursor.execute("ALTER TABLE questions ADD COLUMN IF NOT EXISTS district TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE questions ADD COLUMN IF NOT EXISTS time TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE questions ADD COLUMN IF NOT EXISTS video TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE questions ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'en'")
        cursor.execute("ALTER TABLE questions ADD COLUMN IF NOT EXISTS author TEXT DEFAULT 'Question TV News Desk'")
        cursor.execute("ALTER TABLE questions ADD COLUMN IF NOT EXISTS live_video TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE questions ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT FALSE")
        cursor.execute("""
            CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_date_num_lang
            ON questions(date, question_number, language)
        """)
        return

    cursor.execute("PRAGMA table_info(questions)")
    columns = [column[1] for column in cursor.fetchall()]
    if "district" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN district TEXT DEFAULT ''")
    if "time" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN time TEXT DEFAULT ''")
    if "video" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN video TEXT DEFAULT ''")
    if "language" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN language TEXT DEFAULT 'en'")
    if "author" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN author TEXT DEFAULT 'Question TV News Desk'")
    if "live_video" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN live_video TEXT DEFAULT ''")
    if "is_premium" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN is_premium BOOLEAN DEFAULT 0")

    cursor.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_date_num_lang
        ON questions(date, question_number, language)
    """)


def normalize_language(lang: Optional[str]) -> str:
    if not lang:
        return "en"
    l_lower = lang.lower()
    if "te" in l_lower or "తెలుగు" in lang:
        return "te"
    if "hi" in l_lower or "हिन्दी" in lang or "hindi" in l_lower:
        return "hi"
    return "en"


def extract_scalar(row, key: str, default=None):
    if row is None:
        return default
    if isinstance(row, dict):
        return row.get(key, default)
    try:
        return row[key]
    except (KeyError, TypeError):
        return row[0] if len(row) > 0 else default


def format_question_row(question) -> dict:
    q_dict = dict(question)
    video_val = q_dict.get("video") or q_dict.get("live_video") or ""
    return {
        "id": q_dict.get("id"),
        "date": q_dict.get("date"),
        "district": q_dict.get("district") or "",
        "time": q_dict.get("time") or "",
        "question_number": q_dict.get("question_number"),
        "title": q_dict.get("title"),
        "category": q_dict.get("category") or "National",
        "language": normalize_language(q_dict.get("language")),
        "author": q_dict.get("author") or "Question TV News Desk",
        "image": q_dict.get("image", ""),
        "video": video_val,
        "description": q_dict.get("description", ""),
        "live_video": q_dict.get("live_video", ""),
        "is_premium": bool(q_dict.get("is_premium", False)),
    }


@router.get("/questions/next-number")
def get_next_question_number(
    selected_date: str = Query(...),
    language: Optional[str] = Query("en")
):
    lang_code = normalize_language(language)
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT MAX(question_number) AS max_num
        FROM questions
        WHERE date = ? AND language = ?
    """, (selected_date, lang_code))

    row = cursor.fetchone()
    connection.close()

    max_num = extract_scalar(row, "max_num", 0)
    return {"next_question_number": (max_num or 0) + 1}


@router.get("/questions/related/{category}")
def get_related_stories(category: str, exclude_id: int = Query(0), language: Optional[str] = Query("en")):
    connection = get_connection()
    cursor = connection.cursor()
    ensure_columns(connection, cursor)
    lang_code = normalize_language(language)

    cursor.execute("""
        SELECT id, date, district, time, question_number, title, category, language, author, image, video, description, live_video, is_premium
        FROM questions
        WHERE category = ? AND language = ? AND id != ?
        ORDER BY id DESC
        LIMIT 4
    """, (category, lang_code, exclude_id))
    rows = cursor.fetchall()

    if not rows:
        cursor.execute("""
            SELECT id, date, district, time, question_number, title, category, language, author, image, video, description, live_video, is_premium
            FROM questions
            WHERE language = ? AND id != ?
            ORDER BY id DESC
            LIMIT 4
        """, (lang_code, exclude_id))
        rows = cursor.fetchall()

    connection.close()
    return [format_question_row(row) for row in rows]


@router.get("/questions")
def get_questions(selected_date: Optional[str] = Query(None)):
    connection = get_connection()
    cursor = connection.cursor()
    ensure_columns(connection, cursor)

    target_date = selected_date if selected_date else date.today().isoformat()

    cursor.execute("""
        SELECT
            id, date, district, time, question_number, title, category, language, author, image, video, description, live_video, is_premium
        FROM questions
        WHERE date = ?
        ORDER BY question_number ASC
    """, (target_date,))

    questions = cursor.fetchall()

    if not questions and not selected_date:
        cursor.execute("""
            SELECT DISTINCT date FROM questions ORDER BY date DESC LIMIT 1
        """)
        latest_date_row = cursor.fetchone()
        if latest_date_row:
            target_date = extract_scalar(latest_date_row, "date")
            cursor.execute("""
                SELECT
                    id, date, district, time, question_number, title, category, language, author, image, video, description, live_video, is_premium
                FROM questions
                WHERE date = ?
                ORDER BY question_number ASC
            """, (target_date,))
            questions = cursor.fetchall()

    connection.close()

    return [format_question_row(question) for question in questions]


@router.get("/questions/previous-month")
def get_previous_month_questions(target_month: Optional[str] = Query(None)):
    connection = get_connection()
    cursor = connection.cursor()
    ensure_columns(connection, cursor)

    if not target_month:
        today = date.today()
        first_day_current_month = today.replace(day=1)
        last_day_prev_month = first_day_current_month - timedelta(days=1)
        target_month = last_day_prev_month.strftime("%Y-%m")

    cursor.execute("""
        SELECT
            id, date, district, time, question_number, title, category, language, author, image, video, description, live_video, is_premium
        FROM questions
        WHERE date LIKE ?
        ORDER BY date DESC, question_number ASC
    """, (target_month + "%",))

    questions = cursor.fetchall()
    connection.close()

    return [format_question_row(question) for question in questions]


@router.post("/questions")
def create_question(payload: QuestionSchema, _admin=Depends(require_admin)):
    connection = get_connection()
    cursor = connection.cursor()
    ensure_columns(connection, cursor)

    story_date = payload.date or date.today().isoformat()
    lang_code = normalize_language(payload.language)
    video_val = payload.video or payload.live_video or ""
    is_pg = is_postgres_conn(connection)
    placeholder = "%s" if is_pg else "?"
    premium_val = bool(payload.is_premium) if is_pg else (1 if payload.is_premium else 0)

    try:
        cursor.execute(
            f"""
            SELECT COALESCE(MAX(question_number), 0) + 1 AS next_num
            FROM questions
            WHERE date = {placeholder} AND language = {placeholder}
            """,
            (story_date, lang_code),
        )
        next_row = cursor.fetchone()
        next_q_num = extract_scalar(next_row, "next_num", 1) or 1

        params = (
            story_date,
            payload.district,
            payload.time,
            next_q_num,
            payload.title,
            payload.category,
            lang_code,
            payload.author,
            payload.image,
            video_val,
            payload.description,
            payload.live_video,
            premium_val,
        )

        sql = f"""
            INSERT INTO questions (
                date, district, time, question_number, title, category,
                language, author, image, video, description, live_video, is_premium
            )
            VALUES ({", ".join([placeholder] * 13)})
        """
        if is_pg:
            sql += " RETURNING id"

        cursor.execute(sql, params)
        row = cursor.fetchone() if is_pg else None
        connection.commit()
        new_id = extract_scalar(row, "id") if is_pg else getattr(cursor._cursor, "lastrowid", None)
    except Exception as e:
        if hasattr(connection, "rollback"):
            connection.rollback()
        raise HTTPException(status_code=400, detail=f"Database error: {str(e)}")
    finally:
        connection.close()

    return {"message": "Question saved successfully", "id": new_id, "question_number": next_q_num}


@router.put("/questions/{question_id}")
def update_question(question_id: int, payload: QuestionSchema, _admin=Depends(require_admin)):
    connection = get_connection()
    cursor = connection.cursor()
    ensure_columns(connection, cursor)

    story_date = payload.date or date.today().isoformat()
    lang_code = normalize_language(payload.language)
    video_val = payload.video or payload.live_video or ""
    is_pg = is_postgres_conn(connection)
    premium_val = bool(payload.is_premium) if is_pg else (1 if payload.is_premium else 0)

    try:
        cursor.execute("""
            UPDATE questions
            SET date = ?,
                district = ?,
                time = ?,
                title = ?,
                category = ?,
                language = ?,
                author = ?,
                image = ?,
                video = ?,
                description = ?,
                live_video = ?,
                is_premium = ?
            WHERE id = ?
        """, (
            story_date,
            payload.district,
            payload.time,
            payload.title,
            payload.category,
            lang_code,
            payload.author,
            payload.image,
            video_val,
            payload.description,
            payload.live_video,
            premium_val,
            question_id,
        ))
        connection.commit()
        rows_affected = cursor.rowcount
    except Exception as e:
        if hasattr(connection, "rollback"):
            connection.rollback()
        raise HTTPException(status_code=400, detail=f"Database error: {str(e)}")
    finally:
        connection.close()

    if rows_affected == 0:
        raise HTTPException(status_code=404, detail="Question not found")

    return {"message": "Question updated successfully", "id": question_id}


@router.delete("/questions/{question_id}")
def delete_question(question_id: int, _admin=Depends(require_admin)):
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("DELETE FROM questions WHERE id = ?", (question_id,))
    connection.commit()
    rows_affected = cursor.rowcount
    connection.close()

    if rows_affected == 0:
        raise HTTPException(status_code=404, detail="Question not found")

    return {"message": "Question deleted successfully"}