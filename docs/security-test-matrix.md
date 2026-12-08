# Security test matrix

Every database table and Storage bucket must have an explicit policy. Expected access must be tested using real authenticated sessions, not inferred from UI visibility.

| Actor | Own profile | Other profile | Published course | Draft owned course | Other teacher's draft | Own enrollment | Other student's enrollment | Answer key before submit |
|---|---|---|---|---|---|---|---|---|
| Anonymous | Deny | Deny | Deny | Deny | Deny | Deny | Deny | Deny |
| Student A | Read; update name only | Deny | Read | Deny | Deny | Read | Deny | Deny |
| Student B | Read; update name only | Deny | Read | Deny | Deny | Read | Deny | Deny |
| Teacher A | Read; update name only | Deny | Read | Manage own | Deny | Read own course roster | Deny | Never through student endpoints |
| Teacher B | Read; update name only | Deny | Read | Deny | Manage own | Read own course roster | Deny | Never through student endpoints |
| Admin | Read | Read | Read | Manage all | Manage all | Read | Read | Only through trusted grading/review path |

## Required negative tests

- Student cannot update their own role, active flag, scores, attempt status, timestamps or enrollment.
- Student cannot read question_keys, another student's attempts/answers, draft content or non-enrolled private files.
- Teacher cannot edit another teacher's content or view unrelated course analytics.
- Role promotion/demotion is only possible through an admin-authorized server-side function and is audit logged.
- Anonymous requests cannot read application tables or private Storage objects.
- Test start, autosave and submit reject attempts outside their allowed state.
- Repeated submit returns the same persisted result; concurrent submit cannot double-grade.
- Untrusted HTML/script payloads render as inert text.

This matrix is a specification until the corresponding database tests are implemented and executed.
