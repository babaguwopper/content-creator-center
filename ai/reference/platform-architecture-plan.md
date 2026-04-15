# Platform Architecture Plan

## 1. Database plan

### Primary entities

1. `users`
   - id
   - email
   - display_name
   - role
   - created_at
   - updated_at

2. `sessions`
   - id
   - user_id
   - token_hash
   - expires_at
   - created_at
   - last_seen_at

3. `projects`
   - id
   - user_id
   - title
   - genre
   - bpm
   - musical_key
   - mood
   - notes
   - status
   - created_at
   - updated_at

4. `brand_assets`
   - id
   - user_id
   - type
   - name
   - value
   - description
   - created_at
   - updated_at

5. `content_calendar_events`
   - id
   - user_id
   - title
   - date
   - platform
   - content_type
   - description
   - status
   - project_id
   - created_at
   - updated_at

6. `connections`
   - id
   - user_id
   - name
   - type
   - status
   - auth_method
   - endpoint
   - purpose
   - notes
   - last_sync_at
   - created_at
   - updated_at

7. `business_plans`
   - id
   - user_id
   - title
   - stage
   - executive_summary
   - target_audience
   - revenue_model
   - growth_strategy
   - operations_plan
   - milestone_plan
   - notes
   - latest_ai_draft
   - created_at
   - updated_at

8. `ai_runs`
   - id
   - user_id
   - context
   - prompt
   - output
   - model
   - source_type
   - created_at

9. `ai_documents`
   - id
   - user_id
   - category
   - title
   - path_or_url
   - checksum
   - summary
   - trust_level
   - created_at
   - updated_at

10. `tool_activity_logs`
    - id
    - user_id
    - connection_id
    - action_type
    - request_summary
    - status
    - created_at

### Storage strategy

- Start with PostgreSQL for relational consistency and filtering
- Use object storage for uploaded files and large documents
- Add pgvector or a vector store only after document retrieval becomes important
- Keep AI runs and tool activity append-only for auditability

## 2. AI capabilities roadmap

### Phase 1 — Current product fit
- creator ideation
- business plan generation
- business plan maintenance
- connection inventory review
- prompt history and reusable prompt presets

### Phase 2 — Assisted operations
- document-grounded planning using uploaded references
- connection-aware recommendations based on connected tools
- AI-generated action plans for launches and campaigns
- structured summaries from saved docs and external pages

### Phase 3 — Agentic workflows
- multi-step execution plans with approval gates
- tool routing based on connection type and permissions
- web research with citation capture
- task handoff between planning, content, and operations agents

## 3. How AI should utilize tools and internet access

### Tool model

1. **Read-only tools**
   - docs repositories
   - analytics dashboards
   - planning documents
   - content libraries

2. **Write-capable tools**
   - calendars
   - project systems
   - CRM or outreach tools
   - publishing workflows

3. **Approval-gated tools**
   - financial systems
   - public posting tools
   - destructive actions such as delete/archive

### Internet access model

- Use internet access for:
  - market research
  - competitor scans
  - platform policy checks
  - current trend validation
  - source collection for business planning

- Do **not** use internet access for:
  - unsandboxed direct execution
  - blind posting or account actions
  - actions involving secrets in prompt context

### Execution pattern

1. Load internal references first
2. Check relevant connection metadata
3. Decide whether the task needs web lookup
4. Gather web results with citations and timestamps
5. Draft answer or plan
6. Require approval before any write action to external systems
7. Log the tool usage and resulting artifact

## 4. Recommended next build steps

1. Move in-memory stores to PostgreSQL tables matching the entities above
2. Add per-user ownership to every record
3. Add document upload plus reference indexing
4. Add connection permission levels: read, write, approval_required
5. Add AI run history persistence and citation capture
6. Add connector workers for approved internet-enabled tools
