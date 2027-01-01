#!/usr/bin/env python3
"""
Opens a GitHub issue when AES Ohio's feed has a new utility message.

None had ever been seen when this was written (see quirk #1 in docs/schema.md),
so the point is that somebody notices. Run by fetch-data.yml after each fetch,
with the status.json from before it and the one from after. If the issue is
still open when the text changes, this comments on it instead.

Without GITHUB_TOKEN, it only prints what it would post.
"""
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

TITLE = "AES Ohio posted a utility message"


def read_status(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}


def describe(status, repo_url):
    message = status["utility_message"]
    # In a code block longer than any run of backticks in the message, so
    # nothing in it is treated as formatting, a link or an @mention.
    fence = "`" * max(3, 1 + max(map(len, re.findall("`+", message)), default=0))
    return (
        f"The feed's `UMessage` in the update from {status.get('updated_at')} (Eastern):\n\n"
        f"{fence}text\n{message}\n{fence}\n\n"
        f"Its time (`UMTime`): `{status.get('utility_message_time')}`\n\n"
        f"Every version is kept in the [history of status.json]({repo_url}/commits/data/current/status.json). "
        "See quirk #1 in docs/schema.md for what we know about these.\n"
    )


def call_api(path, body=None):
    base = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    request = urllib.request.Request(
        f"{base}/repos/{os.environ['GITHUB_REPOSITORY']}/{path}",
        data=None if body is None else json.dumps(body).encode(),
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def main():
    before, after = map(read_status, sys.argv[1:3])
    message = after.get("utility_message")
    if not message or message == before.get("utility_message"):
        print("No new utility message.")
        return

    server = os.environ.get("GITHUB_SERVER_URL", "https://github.com")
    body = describe(after, f"{server}/{os.environ.get('GITHUB_REPOSITORY', 'OWNER/REPO')}")
    if not os.environ.get("GITHUB_TOKEN"):
        print(f"{TITLE}\n\n{body}")
        return

    issues = call_api("issues?state=open&per_page=100")
    number = next((issue["number"] for issue in issues if issue["title"] == TITLE), None)
    if number is None:
        posted = call_api("issues", {"title": TITLE, "body": body})
    else:
        posted = call_api(f"issues/{number}/comments", {"body": body})
    print(f"::notice::New utility message: {posted['html_url']}")


if __name__ == "__main__":
    main()
