
import asyncio
from getpass import getpass

from .database import initialize_db, DATABASE_PATH
from .auth import hash_password
import aiosqlite


async def create_user(username: str, password: str, role: str):
    async with aiosqlite.connect(DATABASE_PATH) as db:
        cursor = await db.execute(
            "SELECT id FROM users WHERE username = ?",
            (username,)
        )

        if await cursor.fetchone():
            print(f"{username} already exists. Skipping.")
            return

        await db.execute(
            """
            INSERT INTO users (username, password_hash, role)
            VALUES (?, ?, ?)
            """,
            (username, hash_password(password), role)
        )

        await db.commit()
        print(f"{role} account created successfully.")


async def main():
    await initialize_db()

    print("=== Triax Account Setup ===")

    receptionist_username = input("Receptionist username: ").strip()
    receptionist_password = getpass("Receptionist password: ")

    radiologist_username = input("Radiologist username: ").strip()
    radiologist_password = getpass("Radiologist password: ")

    if not all([
        receptionist_username,
        receptionist_password,
        radiologist_username,
        radiologist_password
    ]):
        print("All fields are required.")
        return

    if receptionist_username == radiologist_username:
        print("Please use different usernames.")
        return

    if (
        len(receptionist_password) < 12
        or len(radiologist_password) < 12
    ):
        print("Both passwords must contain at least 12 characters.")
        return

    await create_user(
        receptionist_username,
        receptionist_password,
        "RECEPTIONIST"
    )

    await create_user(
        radiologist_username,
        radiologist_password,
        "RADIOLOGIST"
    )


if __name__ == "__main__":
    asyncio.run(main())
