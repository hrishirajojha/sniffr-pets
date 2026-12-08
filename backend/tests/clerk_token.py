import json
import os
import sys
import urllib.request

from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
SK = os.environ["CLERK_SECRET_KEY"]


def bapi(path, body=None, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def user(email):
    found = bapi(f"/users?email_address={urllib.parse.quote(email)}", method="GET")
    if found:
        return found[0]
    return bapi("/users", {"email_address": [email], "password": "Sniffr-test-12345!", "skip_password_checks": True, "first_name": email.split("+")[0]})


if __name__ == "__main__":
    import urllib.parse  # noqa: F401
    u = user(sys.argv[1])
    if len(sys.argv) > 2 and sys.argv[2] == "ticket":
        print(bapi("/sign_in_tokens", {"user_id": u["id"], "expires_in_seconds": 1800})["token"])
    else:
        s = bapi("/sessions", {"user_id": u["id"]})
        print(bapi(f"/sessions/{s['id']}/tokens", {"expires_in_seconds": 1800})["jwt"])
