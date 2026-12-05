# flowclip flow file: PIPELINE layout (GIF only, no MP4)
# A top-to-bottom chain of stages, with people on the left and systems or tools on the right.
# Each stage is a heading "## Name" (3-5 stages) and can have:
#   desc:   what the stage does
#   out:    what it produces, separated by commas (up to 3)
#   human:  Title | note | label of arrow to the box | label of arrow back | small heading
#   system: same fields (tinted box)     tool: same fields (plain box)
# Leave a label empty to leave that arrow out. Use system or tool in a stage, not both.
# "legend:" renames: agent | human | system | tool | output

title: AI QA Agent
accent: Architecture
subtitle: Claude Code agents take a user story to a closed bug in Azure DevOps or Jira
layout: pipeline
style: classic
theme: light
font: default
columns: People | Claude Code Agents | Systems & Tools
legend: Claude agent | Human step | Azure DevOps / Jira | Tool | What each agent produces
footer: 4 agents. 3 human touchpoints. Story to closed bug.
credit: Azure DevOps / Jira
credit_note: Built with Claude Code

## Requirements Analysis Agent
desc: Reviews the story for gaps, ambiguities and contradictions
out: questions.md
human: Product Team | Answers questions.md | asks | answers
system: User Story | Acceptance criteria | | read | Azure DevOps / Jira

## Test Case Writer Agent
desc: Writes positive, negative and edge cases from the clarified story
out: test cases
human: QA Engineer | Reviews test cases | review | approved

## Playwright Automation Agent
desc: Turns approved test cases into Playwright scripts and runs them
out: Playwright tests, run results
tool: Test Runner | Runs on staging | run | results | Playwright

## Bug Agent
desc: Files failures, re-verifies fixes, comments and closes the ticket
out: bug, re-verify, close
human: Developer | Fixes, marks Resolved | bug | fixed
system: Bugs | Create, comment, close | write | | Azure DevOps / Jira
