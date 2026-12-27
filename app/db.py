import os
from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

load_dotenv()
pool = ConnectionPool(os.environ["DATABASE_URL"], min_size=1, max_size=10, open=False,
                      kwargs={"row_factory": dict_row}, check=ConnectionPool.check_connection)

def call(fn, *args, **kw):
    """Run fn(con, ...) in one transaction."""
    with pool.connection() as con:
        return fn(con, *args, **kw)
