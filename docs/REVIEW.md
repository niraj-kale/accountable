# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
  - Flag any test whose result depends on how fast the machine is.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what those documents say, with nothing missing and nothing extra. The spec is `docs/spec.md` and the area files in `docs/specs/`. Check the area files the change touches.
  - Flag any code that the spec doesn't describe.
  - Flag any area file, or the summary or index in `docs/spec.md`, that the change affects but leaves out of date.
- **Follows STANDARDS.md:** the change meets the coding guidelines in `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
