"""Read-only migration preflight for the currently configured portal database."""

from sqlalchemy import inspect

from database import Base, engine
import models  # noqa: F401 - register ORM tables


def missing_columns(connection):
    """Report absent ORM tables and columns without running database initialization."""
    inspector = inspect(connection)
    tables = set(inspector.get_table_names())
    missing = {}
    for name, table in Base.metadata.tables.items():
        if name not in tables:
            missing[name] = None
            continue
        columns = {column["name"] for column in inspector.get_columns(name)}
        absent = sorted(set(table.columns.keys()) - columns)
        if absent:
            missing[name] = absent
    return missing


def main():
    with engine.connect() as connection:
        if connection.dialect.name == "postgresql":
            connection.exec_driver_sql("SET TRANSACTION READ ONLY")
        missing = missing_columns(connection)
    for name, absent in sorted(missing.items()):
        print(name, "missing table" if absent is None else "missing columns: " + ", ".join(absent))
    if missing:
        raise SystemExit(1)
    print("All mapped tables and columns are present.")


if __name__ == "__main__":
    main()
