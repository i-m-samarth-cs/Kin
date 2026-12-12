# Kin architecture

This document describes the planned implementation. Meko capabilities and input schemas remain pending authenticated discovery.

```mermaid
flowchart LR
    Browser["Mobile chat"] --> API["Kin API"]
    API --> Auth["Session and membership checks"]
    Auth --> Router["Orchestrator"]
    Router <--> Meko["Meko MCP"]
    Router --> Specialist["Medication · appointments · wellbeing · family coordination"]
    Specialist --> Safety["Safety check"]
    Safety --> API
    API --> Meko
```

## Datapacks and access

A shared family datapack holds conversations, confirmed facts, uploaded knowledge, structured care records, report versions, and answer audit records. Each member has a private datapack for private conversations and notes. The server selects the authorized datapack from the authenticated identity and requested scope. It applies the same authorization to retrieval, writes, document upload, audit views, and digest generation.

| Kin role | Shared access |
| --- | --- |
| Owner | Read, write, and manage membership |
| Family member | Read, log, confirm, and maintain care records |
| Read-only | Read chat answers, sources, and reports |

## Request flow

1. Authenticate the caller and select the family or private scope.
2. Call Meko context search and check each source's availability. Urgent guidance can proceed while retrieval runs.
3. Route the retrieved evidence to the appropriate specialist. Medication handles schedules and documented reactions. Appointments handles visits and follow-ups. Wellbeing handles symptom and routine observations. Family coordination handles task status and ownership.
4. Ask for confirmation before writing a durable fact. Record the subject, event time, author, source, confirmation time, and status. If the candidate contradicts an active fact, open a conflict for review and retain both assertions until resolved.
5. Apply the safety check before responding. Use dated citations for statements drawn from family records. Identify missing evidence, defer medication decisions to a clinician or pharmacist, and direct urgent cases to emergency services.
6. Save the verbatim exchange and record an answer audit. Log automatic or unconfirmed observations as such if they are available through retrieval. Verify whether Meko can disable automatic extraction to enforce confirmation at write time.

## Audit and reports

An answer audit links the answer and conversation to its evidence. Each candidate records the source type, source ID, retrieval score when available, and disposition with a short reason. Record measured model input tokens, retrieval coverage, and any independently measured datapack token count. Keep the audit in the same authorized datapack as the answer. Render the evidence decisions as short user-facing explanations.

Each digest or visit-prep artifact has a report identifier, version, coverage window, generation timestamp, and supporting care record references. The shared digest reads from the family datapack. Structured schedules, appointments, and tasks are planned for Meko's SQL integration. The initial integration milestone must verify access and isolation for these records.

## First milestone acceptance

- Capture the authenticated tool catalog and input schemas for the operations Kin uses.
- Seed 60 days of synthetic records into the Rao family demo datapack.
- Retrieve a confirmed observation in two distinct sessions and check that the private datapack is excluded from family retrieval.
- Verify conversation extraction behavior, shared memory visibility, SQL access, and trace capabilities before committing to the corresponding write paths.
