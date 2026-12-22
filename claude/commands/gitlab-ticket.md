---
description: Generate a structured GitLab issue from context or a description, review it, then file it via glab
argument-hint: "[description of the feature or change]"
---

# GitLab ticket

Use `$ARGUMENTS` or conversation context; if neither describes a change, ask what the ticket should cover. This command targets the work Angular 20 and C# Web API application.

Show an imperative title under 70 characters and a CMMI issue body with exactly these sections:

- **Requirement:** Inputs, outcomes, and constraints; write "Information Needed" instead of guessing.
- **Technical Design & Rationale:** Name the affected Angular components, C# controllers/services, or both.
- **Acceptance Criteria:** Three to five testable GitLab checkboxes.
- **Priority:** High, Medium, or Low; default Medium.

Wait for the user to approve filing. Derive the GitLab host and project from the remote or ask for the target. Run `glab issue create -R <host>/<project> --title "<title>" --description "<body>"` using the explicit host-qualified repository. Report the issue URL. Offer to add labels once and use the same target for any update.
