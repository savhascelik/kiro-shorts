/**
 * DEMO_KIRO_FILES: a fictional `.kiro/` File_Map for the built-in Demo_Feed
 * (Requirements 3.2, 3.3, 3.4, 3.7).
 *
 * - Two specs, `todo-sync` and `auth-flow`, each with numbered acceptance
 *   criteria and partly checked tasks. They yield two `spec-to-code` reels
 *   with `requirement` and `task-progress` scenes; the demo commits name
 *   them in their messages, so each reel also gets a linked code scene.
 * - One steering file (`inclusion: fileMatch`) and one agent file. Together
 *   they yield exactly one `steering-brain` reel with `steering` and `agent`
 *   scenes.
 * - One hook file with a command hook and an agent hook. It yields exactly
 *   one `hook-xray` reel.
 *
 * All content is fictional. Hook JSON is built with `JSON.stringify`, so the
 * fixture text stays valid without hand-escaping.
 */
import type { FileMap } from "@kiro-shorts/core-parser";

const TODO_SYNC_REQUIREMENTS = `# Requirements Document

## Introduction

Todo Sync keeps one todo list consistent across every open browser tab.

## Requirements

### Requirement 1: Merge remote changes

**User Story:** As a todo app user, I want edits from my other tabs merged, so that I never lose a change.

#### Acceptance Criteria

1. WHEN a remote todo is newer than the local copy, THE Todo_Store SHALL keep the remote todo.
2. WHEN a remote todo is unknown locally, THE Todo_Store SHALL add the remote todo.
3. THE Todo_Store SHALL keep local todos that are absent from the remote list.

### Requirement 2: Broadcast local edits

**User Story:** As a todo app user, I want my edits to reach my other tabs, so that every tab shows the same list.

#### Acceptance Criteria

1. WHEN the user saves a todo, THE Todo_Store SHALL broadcast the todo to the other tabs.
`;

const TODO_SYNC_TASKS = `# Implementation Plan

- [x] 1. Create the todo store
  - _Requirements: 1.3_
- [x] 2. Implement mergeTodos
  - _Requirements: 1.1, 1.2_
- [ ] 3. Broadcast saved todos over a BroadcastChannel
  - _Requirements: 2.1_
- [ ]* 4. Write merge tests
  - _Requirements: 1.1, 1.2, 1.3_
`;

const AUTH_FLOW_REQUIREMENTS = `# Requirements Document

## Introduction

Auth Flow signs a demo user in with an email address and keeps the session fresh.

## Requirements

### Requirement 1: Sign in with email

**User Story:** As a returning user, I want to sign in with my email, so that I can see my own todos.

#### Acceptance Criteria

1. THE Login_Form SHALL provide an email field and a submit button.
2. WHEN the user submits the Login_Form, THE Auth_Service SHALL start a session for the email.
3. IF the email field is empty, THEN THE Login_Form SHALL keep the submit button disabled.

### Requirement 2: Session expiry

**User Story:** As a security-minded user, I want stale sessions to end, so that a shared device does not stay signed in.

#### Acceptance Criteria

1. WHEN a session is past its expiry time, THE Auth_Service SHALL treat the user as signed out.
`;

const AUTH_FLOW_TASKS = `# Implementation Plan

- [x] 1. Build the LoginForm component
  - _Requirements: 1.1, 1.2_
- [x] 2. Treat expired sessions as signed out
  - _Requirements: 2.1_
- [-] 3. Disable submit for an empty email
  - _Requirements: 1.3_
- [ ] 4. Refresh sessions before they expire
  - _Requirements: 2.1_
- [ ] 5. Add a sign-out button
`;

const DEMO_STYLE_STEERING = `---
inclusion: fileMatch
fileMatchPattern: "src/**/*.tsx"
---

# Demo UI style

Components are named function exports with small typed props, no default exports, and no inline network calls.

- Keep each component under 100 lines.
- Lift shared state into the todo store.
`;

const DEMO_GUIDE_AGENT = `---
name: demo-guide
description: Walks new contributors through the demo todo app.
---

# Demo guide

Explains where todo sync and sign-in live, and points each change at the spec it implements.
`;

const DEMO_HOOKS = JSON.stringify(
  {
    version: "v1",
    hooks: [
      {
        name: "Run tests on save",
        trigger: "PostFileSave",
        matcher: "src/.*\\.tsx?$",
        action: { type: "command", command: "pnpm test" },
      },
      {
        name: "Check style on new components",
        trigger: "PostFileCreate",
        matcher: "src/.*\\.tsx$",
        action: {
          type: "agent",
          prompt: "Review the new component against the demo-style steering and list any fixes.",
        },
      },
    ],
  },
  null,
  2,
);

/** The fictional `.kiro/` files of the Demo_Fixtures. */
export const DEMO_KIRO_FILES: FileMap = [
  { path: ".kiro/specs/todo-sync/requirements.md", content: TODO_SYNC_REQUIREMENTS },
  { path: ".kiro/specs/todo-sync/tasks.md", content: TODO_SYNC_TASKS },
  { path: ".kiro/specs/auth-flow/requirements.md", content: AUTH_FLOW_REQUIREMENTS },
  { path: ".kiro/specs/auth-flow/tasks.md", content: AUTH_FLOW_TASKS },
  { path: ".kiro/steering/demo-style.md", content: DEMO_STYLE_STEERING },
  { path: ".kiro/agents/demo-guide.md", content: DEMO_GUIDE_AGENT },
  { path: ".kiro/hooks/demo-hooks.json", content: DEMO_HOOKS },
];
