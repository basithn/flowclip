# flowclip flow file: TREE layout (a folder/topic tree on the left, cards on the right)
# Lines starting with "# " before the first "##" are comments and are ignored.
# Header lines are "key: value". Each "## " heading starts one item (3-8 items).
# Add [start] after a heading to give it a START HERE badge.

title: Playwright Framework
accent: Structure
subtitle: Folders, fixtures and Claude Code rules, with a QA check for each
layout: tree
chips: 7 areas | 3 to start with | 1 CLAUDE.md
root: playwright-framework/
tip_label: QA
footer: Claude Code reads the rules. CI still enforces them.
credit: Your Name
credit_note: Save this for your next framework

## tests/ [start]
children: ui/, api/, e2e/
desc: Specs by journey: ui, api and e2e
tip: keep logic out of specs, tag @smoke

## pages/ [start]
desc: Page objects hold locators and actions
tip: role-first locators, assert in the test

## fixtures/ [start]
desc: Auth, setup and teardown per test
tip: every test cleans up after itself

## data/
desc: Factories and seeds that make unique IDs
tip: no two tests share one record

## api/
children: clients/, schemas/
desc: Request clients, schemas, endpoints
tip: assert status, body and schema

## config/
desc: Env URLs, projects, playwright.config.ts
tip: secrets live in env, not in Git

## .claude/
title: .claude/ + CLAUDE.md
desc: Rules, skills and hooks for Claude Code
tip: guidance only, CI is the real gate
