import os
import sqlite3
from urllib.parse import urlparse

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
except ImportError:
    psycopg2 = None
    RealDictCursor = None

BASE_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "..")
)
DATABASE_NAME = os.path.join(BASE_DIR, "question_tv.db")
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()


def is_postgres() -> bool:
    return DATABASE_URL.startswith(("postgres://", "postgresql://"))


class DbConnectionWrapper:
    def __init__(self, conn, postgres: bool):
        self._conn = conn
        self.postgres = postgres

    def cursor(self):
        if self.postgres:
            return DbCursorWrapper(self._conn.cursor(cursor_factory=RealDictCursor), True)
        return DbCursorWrapper(self._conn.cursor(), False)

    def commit(self):
        self._conn.commit()

    def rollback(self):
        self._conn.rollback()

    def close(self):
        self._conn.close()


class DbCursorWrapper:
    def __init__(self, cursor, postgres: bool):
        self._cursor = cursor
        self.postgres = postgres

    def execute(self, query, params=None):
        sql = query.replace("?", "%s") if self.postgres else query
        if params is None:
            self._cursor.execute(sql)
        else:
            self._cursor.execute(sql, params)
        return self

    def executemany(self, query, seq_of_params):
        sql = query.replace("?", "%s") if self.postgres else query
        self._cursor.executemany(sql, seq_of_params)
        return self

    def fetchone(self):
        return self._cursor.fetchone()

    def fetchall(self):
        return self._cursor.fetchall()


def get_connection():
    if is_postgres():
        if psycopg2 is None:
            raise RuntimeError("psycopg2-binary is required for PostgreSQL connections.")
        parsed = urlparse(DATABASE_URL)
        conn = psycopg2.connect(
            dbname=parsed.path.lstrip("/") or "defaultdb",
            user=parsed.username,
            password=parsed.password,
            host=parsed.hostname,
            port=parsed.port or 5432,
            sslmode="require",
            connect_timeout=15,
        )
        return DbConnectionWrapper(conn, True)

    connection = sqlite3.connect(DATABASE_NAME, timeout=30.0)
    connection.row_factory = sqlite3.Row
    return DbConnectionWrapper(connection, False)


def create_questions_table():
    connection = get_connection()
    cursor = connection.cursor()

    if connection.postgres:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS questions (
                id SERIAL PRIMARY KEY,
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
            ALTER TABLE questions
            ADD COLUMN IF NOT EXISTS live_video TEXT DEFAULT ''
        """)
        cursor.execute("""
            CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_date_num_lang
            ON questions(date, question_number, language)
        """)
    else:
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

    if connection.postgres:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admin_login_codes (
                id SERIAL PRIMARY KEY,
                email TEXT NOT NULL,
                code TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
        """)
    else:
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

    if connection.postgres:
        cursor.executemany("""
            INSERT INTO questions
            (date, question_number, title, category, language, author, image, description, live_video)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (date, question_number, language) DO UPDATE SET
                title = EXCLUDED.title,
                category = EXCLUDED.category,
                author = EXCLUDED.author,
                image = EXCLUDED.image,
                description = EXCLUDED.description,
                live_video = EXCLUDED.live_video
        """, previous_questions)
    else:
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