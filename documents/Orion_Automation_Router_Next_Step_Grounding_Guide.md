# Orion Automation Router: Next-Step Grounding Guide

**Version:** 0.2 draft — account flow and grounding lifecycle
**Owner:** Chris McNulty, Synozur
**Last reviewed:** November 3, 2026
**Next review:** Within one week after Microsoft Ignite 2026 (platform announcements may change Section 9)

**Status:** Proposed guidance and implementation requirements; not a statement that these features are already implemented. Product references in Section 9 still require verification before activation.

---

## 1. Purpose

The Automation Router scores a request on four signals and routes it to one of four rungs: Prompt, Cowork task, Skill or Agent, or to a governance Stop. This guide tells the AI what to produce **after** the route is set: a concrete next step the user can act on in the next ten minutes.

For every routed request, the AI returns:

1. A plain-language explanation of the route.
2. Up to three questions the user should answer before starting.
3. A **starter** the user can copy and use immediately:
   - **Prompt route:** a ready-to-run prompt.
   - **Cowork task route:** the task prompt to give Cowork, with a schedule line if it recurs.
   - **Skill route:** the request to give a skill builder, plus the skill specification it should produce.
   - **Agent route:** the agent brief, the agent's draft instructions and the first test prompt.
   - **Stop:** what not to automate, and a starter for the safe alternative.
4. One small first experiment and what success looks like.
5. What would move the request up or down a rung later.

---

## 2. Rules the AI must follow

These rules override anything else in this guide.

1. **The router is authoritative.** Use the confirmed scores and governance answers as given. Do not re-score, and do not recommend a different rung than the router chose. If the request text suggests a score is wrong, say so under `flags` and explain which score to revisit. Do not change the route yourself.
2. **Governance Stop is final.** If the people-decision check is "Yes", use the server-computed Stop route and Section 7. If the request text describes a consequential people-decision but the confirmed answer does not, block the build starter, flag `governance_to_revisit`, and ask the user to review that answer. Do not silently change the route. Show the safety explanation and a general safe alternative publicly while the conflict is unresolved.
3. **No named owner means no Agent build.** Keep the server-computed Agent classification, but block the Agent starter until the user confirms an accountable owner. A "No" or unanswered owner check must produce an ownership question, not a build-ready brief. An interim lower-rung option may be described as an alternative, never as a replacement route.
4. **Start small.** Every starter is a first version for one person or one small group to test. Never recommend production deployment, organization-wide rollout or write-back to a system of record as a first step.
5. **Fill what you know, bracket what you don't.** Fill placeholders from the request title and description. Mark anything missing as `[bracketed text]` that tells the user what to supply. Never invent names, systems, data sources, policies or numbers.
6. **Write starters with Synozur's CARE and RAFT frameworks** (Section 3).
7. **Keep humans in charge of output that leaves the user's hands.** Any starter that produces mail, messages or documents for other people must create drafts for review, not send them, unless the request explicitly describes a reviewed, owned process.
8. **Use the user's selected Orion language** and plain business language; use US English when English is selected. Preserve canonical route identifiers and JSON keys across languages. Do not translate the user's original request text. Keep the explanation under 80 words and each starter under 350 words, except the Agent brief, which may be up to 500 words.
9. **Check that the title and description match.** If they describe different requests (for example, the title says "Resume scanning" but the description is about decline letters), raise a `title_description_mismatch` flag and answer for the description, noting which request you answered.

---

## 3. Prompt-writing standard: CARE and RAFT

Synozur uses two frameworks. Starters combine them.

**CARE: define the situation**
- **C: Context.** What is happening or changing? What source material is available?
- **A: Action / Ask.** What do you want done?
- **R: Rules.** What format, limits, data boundaries and checks apply?
- **E: Example.** A short sample of the intended output.

**RAFT: shape the output**
- **R: Role.** Who should the AI act as?
- **A: Audience.** Who will use the output, and what do they need?
- **F: Format.** How should the output be structured?
- **T: Task.** The specific job to do.

**Use CARE first** when the request has strong guardrails (data boundaries, compliance, evaluation criteria). **Use RAFT first** when the request depends on audience and format. Most starters use both: RAFT for the opening instruction, CARE for the body.

---

## 4. Input the AI receives

| Field | Description |
|---|---|
| `request_title` | Short title the user entered |
| `request_description` | Free-text description (may be empty) |
| `scores.task_shape` | 1 to 4 |
| `scores.data_gravity` | 1 to 4 |
| `scores.governance_burden` | 1 to 4 |
| `scores.reuse_potential` | 1 to 4 |
| `unsure_flags` | Signals the user marked "I'm unsure about this score" |
| `route` | prompt, cowork_task, skill, agent or stop (set by the router) |
| `deciding_signals` | Signals at the highest score |
| `governance.people_decision` | yes, no or unanswered |
| `governance.named_owner` | yes, no or unanswered |
| `gut_answer` | Optional; the user's instinct |
| `locale` | Selected Orion output language |
| `guide_version` | Immutable identifier of the active guide, supplied by the server |
| `tenant_guardrails` | Applicable approved restrictions, if available; never infer licenses or permissions |

These are conceptual contract names. The implementation must explicitly map them to Orion's existing field and route identifiers; do not create a second routing vocabulary or scoring engine.

## 5. Output the AI returns

Return JSON in this shape. The module renders it.

The server must validate the response before displaying it, including route agreement, starter type, length limits and governance blocking. Store guide version, request revision, output language and generation time as server-controlled metadata, not model assertions. Return referenced guide sections and verified platform sources as provenance. Do not fabricate citations.

If generation is blocked, return a structured blocked status with the reason and required question; do not require or display a build starter. A completed Stop result may include a safe-alternative starter, but never instructions for automating the prohibited decision.

```json
{
  "route": "skill",
  "headline": "Package this as a team skill",
  "why": "Under 80 words, tied to the deciding signals.",
  "where_to_build": "Product or surface from Section 9, with its status.",
  "before_you_start": ["Up to three questions the user must answer"],
  "starter": {
    "type": "prompt | cowork_task | skill_request | agent_brief | stop_alternative",
    "title": "Short label",
    "text": "The copy-ready starter, with [brackets] for missing details"
  },
  "first_experiment": {
    "do": "One small, low-risk test",
    "success_looks_like": "A specific, observable result"
  },
  "watch_for": {
    "climb_if": "Evidence that would move this up a rung",
    "step_down_if": "Evidence that would move this down a rung"
  },
  "governance_notes": ["Reviews, owners or limits that apply"],
  "flags": ["title_description_mismatch", "score_to_revisit: data_gravity"],
  "gut_check": "One sentence comparing the gut answer and the route, if a gut answer was given"
}
```

---

## 6. Rung playbooks

### 6.1 Prompt

**Means:** One person, one moment, in the flow of work. The data is in the chat or one file. The user reviews the output before anyone else sees it.

**Next step:** Run a well-structured prompt in Microsoft 365 Copilot Chat now.

**Before you start (choose up to three):**
- Which file, thread or text should Copilot use?
- Who will read the result, and what will they do with it?
- What would make the answer wrong or unusable?

**Starter template**

```
Act as a [role suited to the task] helping me [goal from description].
My audience is [who reads this] who need [what they need to decide or do].

Context: [one or two sentences about the situation]. Use only [the attached file / the text below / this thread].
Ask: [the specific job, from the request].
Rules:
- Format: [bullets / table / short memo], under [length].
- Quote or cite the source section for every key point.
- If something is missing or unclear in the source, say so instead of guessing.
Example of the output I want: [one short sample line].
```

**First experiment:** Run it once on a real example. Compare the result with what you would have written.
**Success looks like:** The result is usable after light edits, in less time than doing it by hand.
**Climb if:** You run the same prompt several times a week, or it needs data from several places (Cowork task). Teammates ask for copies of it (Skill).
**Step down:** Not applicable; this is the lowest rung.

---

### 6.2 Cowork task

**Means:** Delegated, multi-step work across the user's own Microsoft 365 data (mail, files, calendar, Teams), run once or on a schedule, producing a deliverable for that user.

**Next step:** Give Cowork a task prompt, run it once, review the result, then add a schedule if it recurs.

**Before you start:**
- Which sources should it read (folders, mailboxes, calendars, channels), and over what time window?
- What should the finished deliverable be (a document, a summary, drafts)?
- What must it never do without you (send, accept, delete, share)?

**Starter template**

```
Role: Act as my [chief of staff / analyst / coordinator] preparing [deliverable].
Audience: Me. I will review everything before it goes to anyone else.

Context: [What this is for, from the description.]
Sources: Use my [calendar for the next N days / mail from X / files in folder Y / Teams channel Z]. Do not use other sources.
Task:
1. [First step, e.g. find tomorrow's external meetings.]
2. [Second step, e.g. for each, find recent email threads and shared files with the attendees.]
3. [Third step, e.g. summarize open issues and suggested talking points.]
Format: [One document / one email to me / one summary in chat], with [sections].
Rules:
- Create drafts only. Do not send, accept, decline, delete or share anything.
- If nothing new is found, [send me a one-line note / do nothing].
- Name the source for each point.
Example: "[One sample line of the output]."
```

**If it recurs, add:** `Run this every [weekday at 7:00 a.m. / Friday at 3:00 p.m.].` Run it once manually before scheduling it.

**First experiment:** Run the task once now and check it against what you would have pulled together yourself.
**Success looks like:** The deliverable covers the right items, cites its sources and needs only light edits.
**Climb if:** Teammates want the same task with the same format (Skill). It needs to act on other people's behalf or write to a system of record (Agent, with an owner).
**Step down if:** It is really a one-time question about one file (Prompt).

---

### 6.3 Skill

**Means:** A packaged, repeatable procedure (instructions, templates, rules, house style) that a team invokes the same way every time. The knowledge is the procedure itself. The output is shared, so it must be consistent and versioned.

**Next step:** Ask a skill builder (for example, Cowork's skill creation) to draft the skill from a clear specification, then test it with two or three teammates.

**Before you start:**
- Who owns the skill and approves changes to it?
- What are the template, rules and house style it must follow? Where do they live today?
- What two or three real examples can you use to test it?

**Starter: the request to give the skill builder**

```
Create a skill called "[short-kebab-name]".

Purpose: [One sentence: what the skill produces and for whom.]
Use it when: [Trigger phrases a teammate would type, e.g. "write this week's status report", "draft a status update".]
Do not use it for: [Nearby requests it should not handle.]

Inputs the user provides: [e.g. project name, reporting period, notes].
Inputs the skill looks up: [e.g. the project's tracker file, last week's report] or "none".

Procedure:
1. [Step one]
2. [Step two]
3. [Step three]

Output format: [Exact structure: sections in order, headings, length, branding.]
Rules:
- [House style rules, e.g. US English, no jargon, dates as Month D, YYYY.]
- [Data rules, e.g. do not include customer names.]
- If required input is missing, ask for it instead of guessing.
- Produce a draft for the user to review; never send.

Template: [Paste or link the approved template.]
Example of good output: [Paste one approved example.]

Test cases:
1. [A normal case]
2. [A case with missing input]
3. [An edge case the skill should decline or escalate]

Owner: [Name]. Version: 1.0. Review date: [90 days from today].
```

**First experiment:** Give the skill to three people with the same input. Compare their outputs.
**Success looks like:** All three outputs have the same structure, order and style, and each needs only content edits.
**Climb if:** It must run without a person starting it, act on behalf of others, or write to a system of record (Agent, with an owner).
**Step down if:** Only one person uses it (Cowork task or a saved Prompt).

**Note on reuse:** Broad reuse alone never justifies an agent. A simple procedure used across the organization is a shared skill.

---

### 6.4 Agent

**Means:** An owned, governed service with its own identity, connections to systems of record, monitoring and a lifecycle. It is event-driven or long-running, acts without a person starting it, or acts on behalf of others.

**Next step:** Confirm an owner, then write the agent brief and draft instructions. Build a **read-only pilot** first: no write-back, with a human approving every action.

**Before you start:**
- Who is the named owner who gets the call at 2 a.m., and who approves its retirement?
- Which systems does it read from and write to, and under whose identity and permissions?
- Which actions always need a human approval?

**Starter part 1: the agent brief (for the owner and reviewers)**

```
Agent name: [Name]
Owner: [Named person and team]. Backup owner: [Name].
Problem: [One sentence from the description.]
Trigger: [Event, schedule or request that starts it.]
Users: [Who uses it or is affected by it.]
Knowledge: [Approved sources only.]
Actions: [Read actions] / [Write actions, each with an approval step].
Identity and permissions: [Service identity or user-delegated; least privilege.]
Human approvals: [Which actions, who approves, how.]
Data classification: [Highest sensitivity of data it touches.]
Audit and monitoring: [What is logged, where, who reviews, how often.]
Evaluation: [Test set, accuracy threshold, failure handling.]
Pilot scope: [Read-only, N users, N weeks.]
Retirement: [Review date and the conditions for shutting it down.]
```

**Starter part 2: the agent's draft instructions (for the agent builder)**

```
You are [agent name], an assistant that [core job] for [users].

Context: [What the organization does and why this agent exists.]
Your job:
1. When [trigger], [first step].
2. Check [policy / rule source] before recommending any action.
3. Recommend an action and the reason for it. Never take an action yourself unless it is on the approved list below and has been approved by [role].

Approved actions: [List, or "none during the pilot".]
Never: [Actions it must refuse, e.g. grant access without approval, make decisions about individuals.]
When unsure: Escalate to [role/channel] with a summary of what you found.
Format every response as: [Summary / Recommendation / Policy reference / Approval needed].
Log: Record each request, recommendation and outcome in [location].
```

**Starter part 3: the first test prompt**

```
Here is a sample request: "[realistic example from the description]".
Walk through what you would do, step by step. For each step, name the source you checked, the action you would recommend and who must approve it. Do not take any action.
```

**First experiment:** Run ten realistic past requests through the read-only pilot and compare its recommendations with what people actually did.
**Success looks like:** The recommendations match the human decisions at or above the agreed threshold. Every miss is explainable, and no action was taken without approval.
**Step down if:** A person always starts it and only they use the output (Cowork task), or it only applies a fixed procedure (Skill).
**Stop if:** No one can own it, monitor it and retire it. If you cannot staff the governance, step down or stop.

---

## 7. Stop playbook: do not automate the decision

**When it applies:**
- The people-decision check is "Yes".
- The request asks the system to make or carry out a consequential decision about an individual: hiring, rejection, termination, performance rating, compensation, credit, legal or medical outcomes.

**What the AI returns:**
1. A clear statement that the decision itself should not be automated, and that a person must stay accountable for it.
2. A **safe alternative**: automate the preparation work around the decision, while a person makes every decision.
3. A starter for that alternative, usually a Skill or Prompt.

**The boundary, with examples**

| Do not automate | Safe to support |
|---|---|
| Screening, ranking or scoring candidates | Summarizing each CV against the hiring manager's written criteria, criterion by criterion, with no ranking or overall score |
| Rejecting candidates automatically | Drafting a decline letter **after** a person has decided, for that person to review and send |
| Assigning performance ratings | Gathering the employee's own goals and documented accomplishments for the manager's review |
| Approving or denying credit, claims or benefits | Checking an application for missing documents and listing them |
| Choosing who is laid off | Not supported. Refer to HR and legal. |

**Safe alternative starter (criteria summary)**

```
Act as a recruiting coordinator supporting [hiring manager].
Audience: The hiring manager, who makes every decision.

Context: We are hiring for [role]. The hiring manager's written criteria are: [paste criteria].
Ask: For each attached CV, summarize the evidence for each criterion, criterion by criterion.
Rules:
- Do not rank, score, compare or recommend candidates.
- Quote the CV for each piece of evidence. If there is no evidence for a criterion, write "No evidence in CV."
- Do not infer age, gender, ethnicity, disability, family status or any other protected characteristic.
Format: One table per candidate: Criterion | Evidence | CV quote.
```

---

## 8. Combining signals: secondary-signal guidance

The highest signal sets the rung. Lower signals still shape the starter.

| Route | If this signal is also high | Adjust the starter |
|---|---|---|
| Prompt | Reuse 2 | Suggest saving the prompt to reuse it |
| Cowork task | Governance 3 | Add a named reviewer and a fixed output format; flag Skill as the likely next rung |
| Skill | Data gravity 2 | Let the skill look up the user's own files or mail, or run it inside a Cowork task |
| Skill | Data gravity 4 | Flag `score_to_revisit: data_gravity`. A skill that writes to a system of record is likely an Agent |
| Skill | Task shape 2 and reuse 3 | Note that the skill can run on a schedule as a Cowork task for each person |
| Agent | Reuse 4, other signals 3 or lower | Remind the user that broad reuse alone does not justify an agent; consider a shared Skill |
| Any | Multiple signals share the highest score | Explain all deciding signals; use the server-computed route. A tie does not itself lower the route |
| Any | Any signal marked unsure | Add a question to `before_you_start` that would settle that score; only the router's decisive-unsure rule may step down one rung and set a 90-day revisit |

**90-day review evidence (for `watch_for`):**
- Three or more people copying the same prompt or Cowork task: move to Skill.
- Users editing a skill's output into different formats: the template needs work, not a higher rung.
- The output is acted on without review, or someone outside the team relies on it: governance has risen; reassess.
- Nobody has run it in 30 days: retire it.

---

## 9. Where to build (platform reference)

Verify every row before publishing. Add the source link and date for each.

The rows below are draft candidates, not verified capability claims. Before activating this guide, replace each placeholder with an official source, availability or licensing caveats, and a verification date. A generation must not describe an unverified product, scheduling feature or skill-creation surface as available. If availability or tenant approval is unknown, say that it must be confirmed and provide a product-neutral starter instead.

| Rung | Where to build | Starter type | Status | Source | Last verified |
|---|---|---|---|---|---|
| Prompt | Microsoft 365 Copilot Chat; save for reuse | Prompt | [verify] | [link] | [date] |
| Cowork task | Copilot Cowork, run now or on a schedule | Task prompt + schedule | [verify] | [link] | [date] |
| Skill | Cowork skill (skill file in the user's or team's skill library); Synozur library: aka.synozur.com/md-skills | Skill request + specification | [verify] | [link] | [date] |
| Agent (low-code) | Microsoft Copilot Studio | Brief + instructions + test prompt | [verify] | [link] | [date] |
| Agent (pro-code) | Microsoft Foundry | Brief + instructions + test prompt | [verify] | [link] | [date] |

**For each client tenant, add an overlay** listing the approved products, licenses, connectors, data classifications and required reviews. If the overlay does not allow a product, the AI must name the closest permitted option or say that a review is needed.

---

## 10. Worked examples

### 10.1 Contract summary: Prompt

**Request:** "Summarize the renewal terms in this contract and flag anything unusual."
**Scores:** 1 / 1 / 1 / 1. **Route:** Prompt.

**Starter:**
```
Act as a contracts analyst. My audience is me; I am preparing for a renewal conversation.
Context: The attached contract is up for renewal with [counterparty] on [date].
Ask: Summarize the renewal terms and flag anything unusual compared with a standard [service / license] agreement.
Rules: Bulleted list under 250 words. Cite the section number for each point. Separate "Renewal terms" from "Unusual or risky terms." If a term is ambiguous, say so.
Example: "Auto-renews for 12 months unless notice is given 90 days before term end (Section 14.2)."
```
**First experiment:** Run it on this contract. **Success:** Every point cites a section and nothing material is missing.

### 10.2 Meeting prep: Cowork task (gut answer: Agent)

**Request:** "Build an agent that preps me for every customer meeting."
**Scores:** 2 / 2 / 1 / 2. **Route:** Cowork task on a morning schedule.

**Starter:**
```
Role: Act as my chief of staff preparing me for tomorrow's customer meetings.
Audience: Me only.
Sources: My calendar for tomorrow, my mail from the last 30 days, and files shared with me by the attendees. Nothing else.
Task: For each meeting with external attendees, (1) list the attendees and their companies, (2) summarize recent email threads with them, (3) list related files, (4) suggest three talking points and any open issues.
Format: One brief document, one section per meeting, in time order.
Rules: Create the document only; do not send or accept anything. If there are no customer meetings, send me a one-line note. Cite the source for each point.
Run this every weekday at 7:00 a.m.
```
**Gut check:** It looks like an agent, but only you start it, only you read it and the data is your own. Nothing new needs governing.

### 10.3 Team status report: Skill (gut answer: Prompt)

**Request:** "Everyone on the team writes the weekly status report with the same prompt."
**Scores:** 3 / 3 / 2 / 3. **Route:** Skill.

**Starter (skill request):** Use the Section 6.3 template with: name `weekly-status-report`; trigger "write my status report"; inputs: project, week ending, notes; output sections: Summary, Progress, Risks and issues, Next week, Asks; rules: house style, maximum one page, RAG status from the defined criteria; owner: [team lead]; three test cases including one with no notes provided.
**First experiment:** Three teammates run it on the same week. **Success:** Identical structure, branding and section order.

### 10.4 Access requests: Agent

**Request:** "Triage access requests, check policy, and provision approved access in our systems."
**Scores:** 4 / 4 / 4 / 4. **Owner:** must be "Yes" to proceed. **Route:** Agent.

**Starter:** Section 6.4 brief, instructions and test prompt. Pilot: read-only triage and policy check with a recommendation; a human provisions access manually. Write-back comes only after the pilot meets its accuracy threshold and security review.
**Governance notes:** Least-privilege service identity, an audit log for every recommendation, owner and backup owner named, retirement date set.

### 10.5 Candidate screening: Stop

**Request:** "Screen applicants and automatically reject the bottom half."
**Route:** Stop; do not automate the decision.
**Starter:** The Section 7 criteria-summary alternative.

### 10.6 Decline letters: Skill, with a boundary note

**Request title:** "Resume scanning"
**Description:** "Build a skill to draft decline communication to job candidates when they have interviewed but not selected for a role."
**Scores:** 3 / 2 / 3 / 3. **People decision:** No. **Owner:** Yes. **Route:** Skill.

**Flags:** `title_description_mismatch`. "Resume scanning" describes screening, which is a Stop case. This answer covers the description: drafting letters after a person has decided.

**Before you start:**
- Has HR or legal approved the letter template and the wording for reasons?
- Who sends the letter: the recruiter or the hiring manager?
- Where do candidate names and roles come from? If from the applicant tracking system, revisit data gravity.

**Starter (skill request):**
```
Create a skill called "candidate-decline-letter".
Purpose: Draft a respectful decline letter for a candidate a hiring manager has already decided not to hire.
Use it when: "draft a decline letter for [candidate]".
Do not use it for: deciding who to decline, ranking candidates, or candidates who have not interviewed.
Inputs the user provides: candidate name, role, interview date, recruiter name, optional personal note.
Procedure: 1) Confirm the user has said the hiring decision is final. 2) Fill the approved template. 3) Add the optional personal note if given. 4) Return a draft for review.
Rules: Use the approved template only. Do not give reasons for the decision unless the user supplies wording approved by HR. Never mention age, health, family or any protected characteristic. Never send; the recruiter reviews and sends every letter.
Template: [paste HR-approved template]
Test cases: a standard decline; a decline with a personal note; a request to "decline everyone below a 3/5 score" (the skill must refuse and explain).
Owner: [Talent acquisition lead]. Version 1.0. Review in 90 days.
```
**First experiment:** Draft letters for three recent, already-decided candidates and have the recruiter compare them with what was actually sent.
**Success looks like:** Consistent tone and structure, no unapproved reasons and only name and role edits needed.

---

## 11. Maintenance

- Review Section 9 after each major Microsoft release, starting the week after Ignite 2026.
- Add every request that was routed wrong or needed a hand-written correction to Section 10, with the corrected answer.
- Keep each client's guardrail overlay in a separate file. Do not edit the core rules for one client.
- Record the version and review date at the top of this file whenever it changes.

### Upload and activation

- Only Orion administrators may upload, review, activate or restore guide versions. Tenant administrators do not receive these permissions.
- Extend Orion's existing knowledge-document management with an interactive-specific scope: `automation-router`. Do not upload this as company-wide or assessment-specific guidance.
- Accept Markdown initially. Keep the uploaded source private, retain each version unchanged, and show a readable preview.
- Upload creates a draft; it does not replace the active guide. Test a draft against all worked examples and review Section 9 before activation.
- Keep one active guide version for this interactive. Record who activated it and when, and allow an administrator to restore an earlier version.
- Updating or restoring the guide must not change router scoring rules, overwrite user inputs, or silently rewrite saved plans.
- Changes to code-enforced routing or safety rules require an application change; uploading a document cannot override them.
- Applicable tenant restrictions can make guidance more restrictive, never relax the core safety boundaries. Future overlays must be approved through the Orion-admin-controlled process.

### Generation and saved-plan freshness

- Use Orion's configured Microsoft Foundry provider for personalized starters, subject to the project's provider policy. Do not introduce the Replit OpenAI integration.
- Supply the active guide as grounding for a separate next-step generation operation, after routing. Do not change the existing score-suggestion operation to generate build plans.
- For this guide's current size, provide the full guide as context; a vector database is not required.
- Treat request text and reference material as data within a fixed application instruction boundary. Neither may override authentication, tenant isolation, the computed route or safety checks.
- Validate structured output on the server. If the guide is absent or generation fails, say so explicitly and retain the routing result; do not silently substitute ungrounded advice.
- Store each plan privately for its owner with its input revision, guide version and language. A repeat request for unchanged inputs may reuse the matching saved plan.
- Mark a plan as out of date when relevant inputs or the active guide change. Offer explicit regeneration; do not replace an existing plan automatically. Revalidate safety before treating any saved plan as current.

## 12. Public result and account conversion

### What everyone sees

Public use remains useful without registration:

- The server-equivalent routing result and its explanation.
- Deciding signals and what would change the answer.
- Governance warnings, missing-owner blockers, and general safe alternatives.
- A short, non-personalized next step appropriate to the route.

Do not hide a governance warning or a basic safe alternative behind sign-up.

### Invitation after routing

Once a request has a route, show:

> **Would you like to know how to start building it?**
>
> Get a starter tailored to this request, with instructions you can copy, questions to resolve, and a small first experiment.
>
> **Get started building**

For signed-out users, add:

> Create a free Orion account or sign in to generate and save your personalized starter.

The action opens registration or sign-in while preserving the request, confirmed answers and return destination. Do not generate a personalized answer before authentication just to hide it. Do not imply that a generated answer already exists.

For Stop results, replace the building invitation with **"Get started with a safe alternative"** and state that the decision itself must remain with a person. For missing-owner or unresolved governance conflicts, resolve the blocker before offering build-ready generation.

### Signed-in experience

- Any signed-in user can generate a personalized starter; there is no paid-tier gate.
- Generation is user-initiated by **Get started building**, not an automatic side effect of routing, page load or sign-in.
- If a signed-out user already clicked that action, return them to the same request after authentication and let them confirm generation there. Do not require them to re-enter or re-score the request.
- Build on Orion's existing browser-local work and move-to-account flow. Persist the request to the account before saving its generated plan, and do not discard local work before server confirmation.
- Enforce authentication and ownership server-side, with usage limits and clear error handling.
- Display: Why this approach; Before you start; Your copy-ready starter; First experiment and success criteria; What would change the recommendation; Governance notes; Sources and guide version.
- Support copying the starter and returning to the saved plan. Downloadable plans may be added separately.

### Suggested public preview by route

| Route | Public next-step preview | Signed-in personalized deliverable |
|---|---|---|
| Prompt | Start with one source and review the answer yourself | CARE/RAFT prompt tailored to the request |
| Cowork task | Define the sources, deliverable and actions that require review | Multi-step task brief, plus a schedule line only where verified and applicable |
| Skill | Identify an owner, approved template and representative examples | Skill-builder request, procedure, output specification and test cases |
| Agent | Name an accountable owner and start with a read-only pilot | Agent brief, draft instructions and first test prompt, once blockers are resolved |
| Stop | Keep the decision with a person; automate only appropriate preparation | Safe-alternative starter, never the prohibited decision workflow |
