import argparse
import base64
import getpass
import hashlib
import json
import os
import re
import sys
from pathlib import Path

DEFAULT_ITERATIONS = 200_000
SALT_BYTES = 16
DEFAULT_B64_PATH = Path(__file__).resolve().parent / "users.b64"


def create_user_record(
    name: str,
    password: str,
    role: str = "member",
    badge: str = "",
    disabled: bool = False,
    iterations: int = DEFAULT_ITERATIONS,
) -> dict:
    clean_name = (name or "").strip()
    if not clean_name:
        raise ValueError("User name cannot be empty.")
    if not password:
        raise ValueError("Password cannot be empty.")

    clean_role = (role or "member").strip().lower()
    if clean_role not in ("member", "admin"):
        raise ValueError("Role must be 'member' or 'admin'.")

    iters = max(50_000, int(iterations or DEFAULT_ITERATIONS))
    salt = os.urandom(SALT_BYTES)
    derived = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iters)

    return {
        "name": clean_name,
        "salt": base64.b64encode(salt).decode("ascii"),
        "password_hash": derived.hex(),
        "iterations": iters,
        "role": clean_role,
        "badge": (badge or "").strip(),
        "disabled": bool(disabled),
    }


def encode_users_to_b64(users: list[dict]) -> str:
    payload = json.dumps(users, indent=2).encode("utf-8")
    return base64.b64encode(payload).decode("ascii")


def decode_users_from_b64(b64_text: str) -> list[dict]:
    compact = re.sub(r"\s+", "", b64_text or "")
    if not compact:
        return []
    raw_json = base64.b64decode(compact.encode("ascii")).decode("utf-8")
    data = json.loads(raw_json)
    if not isinstance(data, list):
        raise ValueError("Decoded users payload is not a JSON list.")
    return [item for item in data if isinstance(item, dict) and item.get("name")]


def load_users_file(path: Path) -> list[dict]:
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8").strip()
    if not text:
        return []
    if text.lstrip().startswith("["):
        data = json.loads(text)
        return [item for item in data if isinstance(item, dict) and item.get("name")]
    return decode_users_from_b64(text)


def save_users_b64(path: Path, users: list[dict]) -> str:
    encoded = encode_users_to_b64(users)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(encoded + "\n", encoding="utf-8")
    return encoded


def find_user_index(users: list[dict], name: str) -> int:
    target = (name or "").strip().casefold()
    for idx, user in enumerate(users):
        if str(user.get("name", "")).strip().casefold() == target:
            return idx
    return -1


def prompt_password(prompt_label: str = "Password: ") -> str:
    while True:
        pw1 = getpass.getpass(prompt_label)
        if not pw1:
            print("Password cannot be empty. Try again.")
            continue
        pw2 = getpass.getpass("Confirm password: ")
        if pw1 != pw2:
            print("Passwords did not match. Try again.")
            continue
        return pw1


def list_users(users: list[dict]) -> None:
    if not users:
        print("No users in list.")
        return
    print(f"\nRegistered Users ({len(users)}):")
    print("-" * 64)
    for i, u in enumerate(users, start=1):
        status = "DISABLED" if u.get("disabled") else "ACTIVE"
        role = str(u.get("role") or "member").upper()
        badge = f" [{u['badge']}]" if u.get("badge") else ""
        print(f"  {i}. {u.get('name')} | Role: {role}{badge} | {status}")
    print("-" * 64)


def interactive_menu(target_path: Path) -> None:
    users = load_users_file(target_path)
    print(f"Loaded {len(users)} user(s) from {target_path}")

    while True:
        print("\n=== CODEX-RETURNS USER MANAGER ===")
        print("1. List users")
        print("2. Add or overwrite user")
        print("3. Reset user password")
        print("4. Toggle disabled status")
        print("5. Update role or badge")
        print("6. Remove user")
        print("7. Export / print Base64 block & save file")
        print("8. Import Base64 string from clipboard/paste")
        print("0. Exit")

        choice = input("Select option: ").strip()
        try:
            if choice == "1":
                list_users(users)
            elif choice == "2":
                name = input("Name: ").strip()
                pw = prompt_password("New password: ")
                role = (input("Role [member/admin] (default: member): ").strip() or "member").lower()
                badge = input("Badge (optional, e.g. FOUNDER): ").strip()
                disabled_ans = input("Disabled? [y/N]: ").strip().lower() == "y"
                rec = create_user_record(name, pw, role=role, badge=badge, disabled=disabled_ans)
                idx = find_user_index(users, name)
                if idx >= 0:
                    users[idx] = rec
                    print(f"Updated existing user '{rec['name']}'.")
                else:
                    users.append(rec)
                    print(f"Added user '{rec['name']}'.")
            elif choice == "3":
                name = input("Name to reset password: ").strip()
                idx = find_user_index(users, name)
                if idx < 0:
                    print(f"User '{name}' not found.")
                    continue
                pw = prompt_password("New password: ")
                existing = users[idx]
                users[idx] = create_user_record(
                    name=str(existing["name"]),
                    password=pw,
                    role=str(existing.get("role") or "member"),
                    badge=str(existing.get("badge") or ""),
                    disabled=bool(existing.get("disabled", False)),
                    iterations=int(existing.get("iterations") or DEFAULT_ITERATIONS),
                )
                print(f"Password updated for '{existing['name']}'.")
            elif choice == "4":
                name = input("Name to toggle disabled: ").strip()
                idx = find_user_index(users, name)
                if idx < 0:
                    print(f"User '{name}' not found.")
                    continue
                users[idx]["disabled"] = not bool(users[idx].get("disabled", False))
                state_str = "DISABLED" if users[idx]["disabled"] else "ACTIVE"
                print(f"'{users[idx]['name']}' is now {state_str}.")
            elif choice == "5":
                name = input("Name to update: ").strip()
                idx = find_user_index(users, name)
                if idx < 0:
                    print(f"User '{name}' not found.")
                    continue
                cur_role = str(users[idx].get("role") or "member")
                cur_badge = str(users[idx].get("badge") or "")
                new_role = (input(f"Role [member/admin] ({cur_role}): ").strip() or cur_role).lower()
                if new_role not in ("member", "admin"):
                    print("Invalid role.")
                    continue
                new_badge = input(f"Badge ({cur_badge or 'none'}, '-' to clear): ").strip()
                users[idx]["role"] = new_role
                if new_badge == "-":
                    users[idx]["badge"] = ""
                elif new_badge:
                    users[idx]["badge"] = new_badge
                print(f"Updated '{users[idx]['name']}'.")
            elif choice == "6":
                name = input("Name to remove: ").strip()
                idx = find_user_index(users, name)
                if idx < 0:
                    print(f"User '{name}' not found.")
                    continue
                removed = users.pop(idx)
                print(f"Removed '{removed.get('name')}'.")
            elif choice == "7":
                b64_out = save_users_b64(target_path, users)
                print(f"\nSaved Base64 to: {target_path}")
                print("\n--- COPY BELOW INTO users.b64 IN YOUR ASSETS REPO ---")
                print(b64_out)
                print("--- END BASE64 ---")
            elif choice == "8":
                print("Paste Base64 string, then press Enter twice:")
                lines = []
                while True:
                    line = input()
                    if not line.strip():
                        break
                    lines.append(line.strip())
                imported = decode_users_from_b64("".join(lines))
                users = imported
                save_users_b64(target_path, users)
                print(f"Imported {len(users)} user(s) and saved to {target_path}.")
            elif choice == "0":
                break
            else:
                print("Invalid choice.")
        except Exception as exc:
            print(f"Error: {exc}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Manage salted PBKDF2 Base64 user entries for CodeX-Returns."
    )
    parser.add_argument(
        "-f",
        "--file",
        default=str(DEFAULT_B64_PATH),
        help="Path to users.b64 file (default: ./users.b64)",
    )
    parser.add_argument("--name", help="Quick-add or update a user non-interactively")
    parser.add_argument("--password", help="Password for --name (or omit to be prompted)")
    parser.add_argument("--role", default="member", choices=["member", "admin"], help="User role")
    parser.add_argument("--badge", default="", help="Optional display badge")
    parser.add_argument("--disabled", action="store_true", help="Create user as disabled")
    parser.add_argument("--list", action="store_true", help="List existing users and exit")
    parser.add_argument("--print-b64", action="store_true", help="Print encoded Base64 and exit")

    args = parser.parse_args()
    target_path = Path(args.file).expanduser().resolve()

    if args.name:
        users = load_users_file(target_path)
        pw = args.password if args.password is not None else prompt_password(f"Password for {args.name}: ")
        rec = create_user_record(
            name=args.name,
            password=pw,
            role=args.role,
            badge=args.badge,
            disabled=args.disabled,
        )
        idx = find_user_index(users, args.name)
        if idx >= 0:
            users[idx] = rec
        else:
            users.append(rec)
        b64_out = save_users_b64(target_path, users)
        print(f"Saved {len(users)} user(s) to {target_path}\n")
        print(b64_out)
        return

    if args.list:
        list_users(load_users_file(target_path))
        return

    if args.print_b64:
        print(encode_users_to_b64(load_users_file(target_path)))
        return

    interactive_menu(target_path)


if __name__ == "__main__":
    main()
