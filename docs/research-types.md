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
