import os
import sqlite3

BASE_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "..")
)
DATABASE_NAME = os.path.join(BASE_DIR, "question_tv.db")


def get_connection():
    connection = sqlite3.connect(DATABASE_NAME, timeout=30.0)
    connection.row_factory = sqlite3.Row
    return connection


def create_questions_table():
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='questions'")
    row = cursor.fetchone()

    if row and row["sql"] and "UNIQUE(date, question_number)" in row["sql"]:
        cursor.execute("ALTER TABLE questions RENAME TO old_questions")
        cursor.execute("""
            CREATE TABLE questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT NOT NULL,
                question_number INTEGER NOT NULL,
                title TEXT,
                category TEXT DEFAULT 'National',
                language TEXT DEFAULT 'en',
                author TEXT DEFAULT 'Question TV News Desk',
                image TEXT,
                description TEXT,
                live_video TEXT DEFAULT ''
            )
        """)
        cursor.execute("""
            INSERT INTO questions (id, date, question_number, title, category, language, author, image, description, live_video)
            SELECT id, date, question_number, title, category, COALESCE(language, 'en'), COALESCE(author, 'Question TV News Desk'), image, description, ''
            FROM old_questions
        """)
        cursor.execute("DROP TABLE old_questions")
    else:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT NOT NULL,
                question_number INTEGER NOT NULL,
                title TEXT,
                category TEXT DEFAULT 'National',
                language TEXT DEFAULT 'en',
                author TEXT DEFAULT 'Question TV News Desk',
                image TEXT,
                description TEXT,
                live_video TEXT DEFAULT ''
            )
        """)

    cursor.execute("PRAGMA table_info(questions)")
    columns = [column[1] for column in cursor.fetchall()]
    if "live_video" not in columns:
        cursor.execute("ALTER TABLE questions ADD COLUMN live_video TEXT DEFAULT ''")

    cursor.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_date_num_lang 
        ON questions(date, question_number, language)
    """)

    connection.commit()
    connection.close()


def create_admin_login_codes_table():
    connection = get_connection()
    cursor = connection.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS admin_login_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL,
            code TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )
    """)

    connection.commit()
    connection.close()


def insert_sample_questions():
    pass


def insert_previous_month_questions():
    connection = get_connection()
    cursor = connection.cursor()

    previous_questions = [
        (
            "2026-09-25", 1,
            "TECH & AI: OpenAI Unveils Agentic AI Framework for Enterprise Automation",
            "Tech", "en", "Question TV News Desk",
            "https://images.pexels.com/photos/433308/pexels-photo-433308.jpeg",
            "SAN FRANCISCO — OpenAI has officially released its next-generation agentic artificial intelligence tools aimed at enterprise users.",
            ""
        ),
        (
            "2026-09-25", 2,
            "MARKETS: Global Markets Rally as Central Banks Signal Interest Rate Pause",
            "National", "en", "Question TV News Desk",
            "https://images.pexels.com/photos/590022/pexels-photo-590022.jpeg",
            "MUMBAI — Benchmark stock indices surged in early trade following global cues after key central banks signaled an upcoming pause on rate hikes.",
            ""
        )
    ]

    cursor.executemany("""
        INSERT OR REPLACE INTO questions
        (date, question_number, title, category, language, author, image, description, live_video)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, previous_questions)

    connection.commit()
    connection.close()


def init_db():
    create_questions_table()
    create_admin_login_codes_table()
    insert_sample_questions()
    insert_previous_month_questions()