# Pull request checks

- Pullfrog installs and manages `pullfrog.yml`. Its console controls review instructions, approvals and GitHub auto-merge.
- `verify.yml` runs the reader, Kokoro and local account checks with disposable storage and synthetic provider responses. The runner uses the Hugging Face CLI for pinned model downloads without credentials.
- `risk.yml` reads reviews from the Pullfrog bot (GitHub ID 226033991) without checking out the branch. A single score line such as `Risk: 3/10 Medium` must agree with the approval on the current commit. Only edheltzel and Atlas-Key qualify.
- Require `pullfrog`, `pullfrog-approval`, `Selah verification` and `Selah risk` on the base branch. Scores 6 through 10 and ambiguous reviews go to `Needs:Human`. Adding or removing a hold triggers a new risk check. A maintainer must resolve the hold, remove the label and request a new review.
