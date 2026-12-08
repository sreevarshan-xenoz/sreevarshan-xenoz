"""Select public repositories for the animated profile preview."""

import datetime as dt


def select_featured(request, login, now):
    """Keep GitHub pin order, then fill open slots by 90-day commit count."""
    query = """
      query($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          pinnedItems(first: 6, types: [REPOSITORY]) {
            nodes { ...FeaturedRepository }
          }
          contributionsCollection(from: $from, to: $to) {
            commitContributionsByRepository(maxRepositories: 50) {
              repository { ...FeaturedRepository }
              contributions(first: 100) { nodes { commitCount } }
            }
          }
        }
      }
      fragment FeaturedRepository on Repository {
        name
        owner { login }
        description
        url
        isPrivate
        isEmpty
      }
    """
    response = request("https://api.github.com/graphql", {
        "query": query,
        "variables": {
            "login": login,
            "from": (now - dt.timedelta(days=90)).isoformat(),
            "to": now.isoformat(),
        },
    })
    if response.get("errors"):
        errors = "; ".join(error["message"] for error in response["errors"])
        raise RuntimeError(f"GitHub could not load featured repositories: {errors}")
    user = response["data"]["user"]
    commits = user["contributionsCollection"]["commitContributionsByRepository"]
    ranked = sorted(commits, key=lambda row: (
        -sum(day["commitCount"] for day in row["contributions"]["nodes"]),
        row["repository"]["url"].lower(),
    ))
    pins = user["pinnedItems"]["nodes"]
    candidates = [(repo, "pinned") for repo in pins]
    candidates += [(row["repository"], "contributions") for row in ranked]
    selected = {}
    for repo, source in candidates:
        if not repo or repo["isPrivate"] or repo["isEmpty"]:
            continue
        key = repo["url"].lower()
        if key not in selected:
            selected[key] = {**repo, "source": source}
    return list(selected.values())
