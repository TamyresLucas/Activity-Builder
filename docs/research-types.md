# Research types: Use Cases table (copied from the design project, Oct 19, 2026)

Source: "AI Interviews - Definitions, Structure, and Research Type Reference", section "Use Cases: Best-Fit Question Types and Capabilities" (captured in the Claude project as `sources/AI Interviews - Definitions, Structure, and Research Type Reference.md`). This is the data for build-list item 7 (`researchTypes.ts`). Copy, do not edit here; if the reference changes, update this file from the project.

"Research type" means the kind of study inside an AI interview. It is not the choice of live interview, self-paced survey or AI interview (that is the Method).

| Use Case | Device Restrictions | Suited Question Types | Excluded Question Types | Useful Features |
|---|---|---|---|---|
| Message, Naming or Concept Testing | N/A | Open-ended, Closed-ended | Screen Record | Stimuli |
| Ad Testing | N/A | Open-ended, Closed-ended | Screen Record | Stimuli |
| Packaging Testing | Mobile only | Open-ended, Closed-ended | Screen Record | Stimuli, Camera Flip |
| Usability / Prototype Testing | Desktop only | Screen Recording, Open-ended, Closed-ended | none | Stimuli, URL |
| Website / Digital Journeys | Desktop only | Screen Recording, Open-ended, Closed-ended | none | Stimuli, URL |
| Digital Shop-a-long | Desktop only | Screen Recording, Open-ended, Closed-ended | none | Stimuli, URL |
| Ethnography Shop-a-longs | Mobile only | Open-ended, Closed-ended | Screen Record | Stimuli, Camera Flip |
| In-Home Usage Testing | Mobile only | Open-ended, Closed-ended | Screen Record | Stimuli, Camera Flip |
| Consumer Empathy | N/A | Open-ended, Closed-ended | Screen Record | none |
| Taste / Sensory Testing | N/A | Open-ended, Closed-ended | Screen Record | Camera Flip |
| Onboarding / First-Use | N/A | Open-ended, Closed-ended | Screen Record | Stimuli |
| Churn / Exit Interviews | N/A | Open-ended, Closed-ended | Screen Record | Stimuli |
| Unboxing | Mobile only | Open-ended, Closed-ended | Screen Record | Stimuli, Camera Flip |
| Unknown / Can't Identify | N/A | Open-ended | Screen Record | none |

## Known gaps (open with Zolin)
- Jobs to be done is in the reference guide's list of types but has no row in this table, so its device and question-type rules are not defined.
- The table has no "required inputs" column. What the builder asks for next (a URL and how many URLs, prototypes or tasks for the Desktop-only screen types; stimulus count and format for concept, ad and packaging) comes from the PRD and the Inputs and Outputs reference, not from this table.
- The phrases the builder should listen for per type are not listed in the PRD or the references.
- The reference guide lists thirteen types; this table adds Unboxing and the unknown case.

## Method fit (draft, pending Zolin)
How well each method suits each type (build-list item 13; desk research plus inference, not client-evidenced). `researchTypes.ts` holds the same data (`methodFit`). Only the AI interview column is used by the app so far. Available = selectable; Note = selectable with a one-line warning; Unavailable = shown disabled with the reason.

| Use Case | AI interview | Self-paced | Live interview |
|---|---|---|---|
| Message, Naming or Concept Testing | Available | Note: No AI probing | Available |
| Ad Testing | Available | Note: No AI probing | Available |
| Packaging Testing | Available | Note: Photo capture, no AI probing | Available |
| Usability / Prototype Testing | Available | Unavailable: Self-Paced has no screen recording | Available |
| Website / Digital Journeys | Available | Note: No screen recording, so a recalled journey only | Available |
| Digital Shop-a-long | Note: Not real-time observation | Unavailable: Self-Paced has no screen recording and no live probing | Available |
| Ethnography Shop-a-longs | Note: Not in person | Note: Photo and video capture only | Note: Depends on in-person support (to confirm) |
| In-Home Usage Testing | Note: Single session only | Note: No scheduled check-ins documented | Note: Repeat sessions are heavy to schedule |
| Consumer Empathy | Available | Note: No AI probing | Available |
| Taste / Sensory Testing | Note: Samples must be shipped | Note: Rate and rank fit, no AI probing | Available |
| Onboarding / First-Use | Available | Note: Capture only, no AI probing | Available |
| Churn / Exit Interviews | Available | Note: No AI probing | Available |
| Unboxing | Note: Single session, mobile only | Note: Photo and video capture only | Note: Scheduling |
| Unknown / Can't Identify | Always available | Always available | Always available |
