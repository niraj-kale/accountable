# Improve the harness

Run this at Deploy, after the review fixes and before the merge. Merge only once CI has passed on the branch's latest commit, and run this again if anything had to be fixed after it.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Record them in docs/STATUS.md, including any left open and any test that failed and then passed (git doesn't show these, so look through the session history too), so that the next round can count them.
2. For a mistake that has happened twice, counting the earlier ones in docs/STATUS.md, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead.
3. Remove anything out of date. Check claims about CI against the latest runs on the person's own repository, naming it with `gh run list --repo <owner>/<name>`, because `gh` may pick the repository it was forked from.
4. Improve this file, so that the next round makes a better change. Keep this as the last step.
