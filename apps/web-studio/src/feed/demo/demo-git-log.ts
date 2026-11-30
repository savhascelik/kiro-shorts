/**
 * DEMO_GIT_LOG: a fictional `git log -p` text for the built-in Demo_Feed
 * (Requirements 3.2, 3.3, 3.4, 3.7).
 *
 * Seven commits of an imaginary todo app, newest first, tuned so that
 * `buildReelFeed` yields:
 * - two `bugfix-story` reels: the two commits whose subject contains `fix`;
 * - several `commit-magic-move` reels: logic, refactor, test, and config
 *   hunks with neutral subjects;
 * - commit links for the demo specs `todo-sync` and `auth-flow`, named as
 *   whole words in commit messages;
 * - a Redaction_Mask in code scenes: `src/config.ts` holds a fictional
 *   connection string password and `.env.example` a fictional `sk-demo…` key.
 *
 * Every name is fictional and every email uses `example.com`. The secret
 * values are fake and exist only to show redaction. Hunks contain no blank
 * lines, so editors that trim trailing whitespace cannot break the counts.
 */
export const DEMO_GIT_LOG = `commit 7a1c3e5f9b2d4f6a8c0e1a3b5c7d9e1f2a4b6c8d
Author: Ada Demo <ada@example.com>
Date:   Fri Oct 9 16:20:00 2026 +0000

    test: cover negative and overflow frames

diff --git a/src/player/clamp.test.ts b/src/player/clamp.test.ts
index 3c4d5e6..4d5e6f7 100644
--- a/src/player/clamp.test.ts
+++ b/src/player/clamp.test.ts
@@ -4,4 +4,10 @@ describe("clampFrame", () => {
   it("keeps frames inside the reel", () => {
     expect(clampFrame(12, 30)).toBe(12);
   });
+  it("clamps negative frames to zero", () => {
+    expect(clampFrame(-5, 30)).toBe(0);
+  });
+  it("clamps overflow to the last frame", () => {
+    expect(clampFrame(99, 30)).toBe(29);
+  });
 });

commit 6b2d4f6a8c0e1a3b5c7d9e1f2a4b6c8d0e2f4a6b
Author: Lin Sample <lin@example.com>
Date:   Thu Oct 8 11:05:00 2026 +0000

    refactor: rename todo store helpers

    find and save read better next to the merge code.

diff --git a/src/todo/store.ts b/src/todo/store.ts
index 1f2e3d4..2a3b4c5 100644
--- a/src/todo/store.ts
+++ b/src/todo/store.ts
@@ -3,7 +3,7 @@ import type { Todo } from "./types";
 const todos = new Map<string, Todo>();
-export function getTodo(id: string): Todo | undefined {
+export function findTodo(id: string): Todo | undefined {
   return todos.get(id);
 }
-export function putTodo(todo: Todo): void {
+export function saveTodo(todo: Todo): void {
   todos.set(todo.id, todo);
 }

commit 5c3e5f7a9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a
Author: Sam Fixture <sam@example.com>
Date:   Wed Oct 7 09:40:00 2026 +0000

    fix: treat expired sessions as signed out

    Part of the auth-flow spec.

diff --git a/src/auth/session.ts b/src/auth/session.ts
index 4b5c6d7..5c6d7e8 100644
--- a/src/auth/session.ts
+++ b/src/auth/session.ts
@@ -8,3 +8,6 @@ export interface Session {
 export function isSignedIn(session: Session | null, now: number): boolean {
-  return session !== null;
+  if (session === null) {
+    return false;
+  }
+  return session.expiresAt > now;
 }

commit 4d4f6a8c0e2a4c6e8a0c2e4a6c8e0a2c4e6a8c0e
Author: Lin Sample <lin@example.com>
Date:   Tue Oct 6 14:15:00 2026 +0000

    chore: read database settings from config

diff --git a/src/config.ts b/src/config.ts
new file mode 100644
index 0000000..5e6f7a8
--- /dev/null
+++ b/src/config.ts
@@ -0,0 +1,7 @@
+export interface AppConfig {
+  databaseUrl: string;
+}
+export function loadConfig(): AppConfig {
+  const databaseUrl = "postgres://demo:demo-password@db.example.com/app";
+  return { databaseUrl };
+}
diff --git a/.env.example b/.env.example
new file mode 100644
index 0000000..6f7a8b9
--- /dev/null
+++ b/.env.example
@@ -0,0 +1,3 @@
+# Copy to .env and fill in your own values
+API_KEY=sk-demo-4f8a2c9e1b7d3a6f5e0c9b8a
+APP_PORT=5173

commit 3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a
Author: Sam Fixture <sam@example.com>
Date:   Mon Oct 5 10:30:00 2026 +0000

    feat: add the login form for auth-flow

diff --git a/src/auth/LoginForm.tsx b/src/auth/LoginForm.tsx
new file mode 100644
index 0000000..7a8b9c0
--- /dev/null
+++ b/src/auth/LoginForm.tsx
@@ -0,0 +1,9 @@
+import { useState } from "react";
+export function LoginForm({ onSubmit }: { onSubmit: (email: string) => void }) {
+  const [email, setEmail] = useState("");
+  return (
+    <form onSubmit={(event) => { event.preventDefault(); onSubmit(email); }}>
+      <input value={email} onChange={(event) => setEmail(event.target.value)} />
+    </form>
+  );
+}

commit 2f6b8d0f2a4c6e8a0c2e4b6d8f0a2c4e6b8d0f2a
Author: Ada Demo <ada@example.com>
Date:   Sun Oct 4 18:45:00 2026 +0000

    fix: clamp negative frame index

diff --git a/src/player/clamp.ts b/src/player/clamp.ts
index 8b9c0d1..9c0d1e2 100644
--- a/src/player/clamp.ts
+++ b/src/player/clamp.ts
@@ -1,3 +1,4 @@
 export function clampFrame(frame: number, total: number): number {
-  return Math.min(frame, total - 1);
+  const last = Math.max(total - 1, 0);
+  return Math.min(Math.max(frame, 0), last);
 }

commit 1a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c
Author: Ada Demo <ada@example.com>
Date:   Sat Oct 3 12:00:00 2026 +0000

    feat: merge todos across tabs for todo-sync

diff --git a/src/todo/sync.ts b/src/todo/sync.ts
new file mode 100644
index 0000000..0d1e2f3
--- /dev/null
+++ b/src/todo/sync.ts
@@ -0,0 +1,11 @@
+import type { Todo } from "./types";
+export function mergeTodos(local: Todo[], remote: Todo[]): Todo[] {
+  const byId = new Map(local.map((todo) => [todo.id, todo]));
+  for (const todo of remote) {
+    const mine = byId.get(todo.id);
+    if (mine === undefined || todo.updatedAt > mine.updatedAt) {
+      byId.set(todo.id, todo);
+    }
+  }
+  return [...byId.values()];
+}
`;
