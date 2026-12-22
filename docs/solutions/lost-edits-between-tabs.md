# A save fails with 404 or 409

**Cause:** another tab created or deleted the same page or widget, or the answer to an earlier save was lost.

**Fix:** ids are made in the browser, so a retry is safe. `WorkspaceSync.put` turns a 409 on create into an update, and a 404 on update into a create. Whatever fails stays marked as unsaved and goes out with the next save. Tested in `workspaceService.test.ts`.
